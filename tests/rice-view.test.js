import test from 'node:test';
import assert from 'node:assert/strict';
import { Color, Group, InstancedMesh, Matrix4, MeshBasicMaterial, PerspectiveCamera, Vector3 } from 'three/webgpu';
import { riceCluster, pairRiceShoots } from '../src/world/rice-shoots.js';
import { createFoliageView, updateNearbyInstances } from '../src/world/foliage-view.js';

function coverage(g) {
  const p=g.attributes.position,c=g.attributes.color;
  const sum=new Vector3(), color=new Vector3();
  const pos=(i,attr=p)=>new Vector3().fromBufferAttribute(attr,g.index.getX(i));
  let total=0;
  for(let i=0;i<g.index.count;i+=3){
    const d=pos(i+1).sub(pos(i)).cross(pos(i+2).sub(pos(i))).multiplyScalar(.5);
    sum.add(new Vector3(Math.abs(d.x),Math.abs(d.y),Math.abs(d.z)));
    const area=d.length();
    assert.ok(area>0);
    total+=area;
    color.addScaledVector(pos(i,c).add(pos(i+1,c)).add(pos(i+2,c)),area/3);
  }
  g.computeBoundingBox();
  return [...g.boundingBox.getSize(new Vector3()),...sum,...color.divideScalar(total)];
}

test('远田保留四簇秧苗的尺寸、三向投影覆盖和平均叶色',()=>{
  const near=riceCluster(),far=riceCluster(true);
  assert.equal(near.index.count/3,144);
  assert.ok(far.index.count<=near.index.count*.30);
  const reference=coverage(near);
  for(const [i,value] of coverage(far).entries()) {
    assert.ok(Math.abs(value/reference[i]-1)<(i<6?.05:.02),i+' '+value+' vs '+reference[i]);
  }
  const roots=g=>{
    const r=new Set(),p=g.attributes.position;
    for(let i=0;i<p.count;i++)if(p.getY(i)<0)r.add([p.getX(i),p.getY(i),p.getZ(i)].join(','));
    return r;
  };
  assert.equal(roots(near).size,4);
  assert.deepEqual(roots(far),roots(near));
});

test('同一片梯田只绘制一次每株秧苗，转身、变焦、传送回来都保留原阵列和颜色',()=>{
  const z=[-18,-108,-37,32,122,-177],n=z.length;
  const root=new Group(), obj=new InstancedMesh(riceCluster(),new MeshBasicMaterial(),n);
  root.position.x=17;
  obj.position.x=-17;
  root.add(obj);
  root.updateMatrixWorld(true);
  obj.matrixAutoUpdate=obj.matrixWorldAutoUpdate=false;
  obj.receiveShadow=true;
  obj.layers.enable(3);
  for(let i=0;i<n;i++) {
    obj.setMatrixAt(i,new Matrix4().makeRotationY(i*.39).setPosition(0,0,z[i]));
    obj.setColorAt(i,new Color(.13,i/10,.37));
  }
  const b={obj,total:n,xs:new Float32Array(n),ys:new Float32Array(n),zs:Float32Array.from(z),
    radii:new Float32Array(n).fill(.74),instAttrs:[],near:new Uint32Array(0),
    cx:0,cz:0,outerR2:360**2,cullR2:220**2,
    baseMat:obj.instanceMatrix.array.slice(),baseCol:obj.instanceColor.array.slice()};
  const far=pairRiceShoots(b), cam=new PerspectiveCamera(60,1,.1,800), view=createFoliageView();
  assert.equal(far.material,obj.material);
  assert.equal(far.visible,false);
  assert.equal(far.receiveShadow,true);
  assert.equal(far.layers.mask,obj.layers.mask);
  assert.ok(far.userData.reflectionDetail);
  assert.ok(far.matrix.equals(obj.matrix)&&far.matrixWorld.equals(obj.matrixWorld));
  const check=(close,away,camera=cam)=>{
    view([b],camera);
    for(const [mesh,chosen] of [[obj,close],[far,away]]) {
      assert.equal(mesh.count,chosen.length);
      assert.equal(mesh.visible,chosen.length>0);
      for(const [i,j] of chosen.entries()) {
        assert.deepEqual(mesh.instanceMatrix.array.slice(i*16,i*16+16),b.baseMat.slice(j*16,j*16+16));
        assert.deepEqual(mesh.instanceColor.array.slice(i*3,i*3+3),b.baseCol.slice(j*3,j*3+3));
      }
    }
  };
  updateNearbyInstances(b,0,0,b.cullR2);
  check([0,2],[1,5]);
  const version=far.instanceMatrix.version;
  cam.rotation.y=.08;
  check([0,2],[1,5]);
  assert.equal(far.instanceMatrix.version,version);
  cam.rotation.y=0;
  cam.zoom=5;
  cam.updateProjectionMatrix();
  check([0,1,2,5],[]);
  cam.zoom=1;
  cam.updateProjectionMatrix();
  cam.rotation.y=Math.PI;
  check([3],[4]);
  updateNearbyInstances(b,500,500,b.cullR2);
  check([],[]);
  updateNearbyInstances(b,0,0,b.cullR2);
  cam.rotation.y=0;
  cam.position.z=-90;
  check([1],[5]);
  check([0,1,2,3,4,5],[],null);
});
