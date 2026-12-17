import test from 'node:test';
import assert from 'node:assert/strict';
import {Group,Matrix4,Vector3} from 'three/webgpu';
import {random,resetWorldSeed} from '../src/world/world-terrain-merge.js';
import {pine} from '../src/world/world-builders.js';
import {pineModel,pinePlacements,moveFieldPines,scrollPines} from '../src/world/scroll-pines.js';

test('five tapering forms have bark, intact needle atlas cells and lighter distant copies',()=>{
  for(let form=0;form<5;form++){
    const near=pineModel(form),far=pineModel(form,true);
    for(const kind of ['trunk','crown']){
      assert.ok(near[kind].index.count>4*far[kind].index.count);
      for(const geo of [near[kind],far[kind]]){
        for(const a of Object.values(geo.attributes))assert.ok(a.array.every(Number.isFinite));
        const {position,normal,uv}=geo.attributes;
        assert.equal(normal.count,position.count);
        assert.equal(uv.count,position.count);
        if(kind==='crown'){
          assert.ok(uv.array.every((v,k)=>k%2?v>.004&&v<.999:v>.25&&v<.75));
          for(let i=0;i<geo.index.count;i+=3){
            for(const axis of ['getX','getY']){
              const cells=[0,1,2].map(j=>Math.floor(uv[axis](geo.index.getX(i+j))*(axis==='getX'?4:2)));
              assert.ok(cells.every(n=>n===cells[0]));
            }
          }
        }
        geo.computeBoundingBox();
        if(kind==='trunk')assert.ok(geo.boundingBox.min.y<-.28);
      }
      const a=near[kind].boundingBox,b=far[kind].boundingBox;
      assert.ok(a.getCenter(new Vector3()).distanceTo(b.getCenter(new Vector3()))<.49);
      assert.ok(Math.abs(a.max.y-b.max.y)<.33);
    }
  }
});

test('anchors preserve the seed, pruned trees disappear and transformed stems survive detail changes',()=>{
  const root=new Group(),court=new Group(),trees=[];
  resetWorldSeed(1349);
  random();random();random();random();
  const expected=random();
  resetWorldSeed(1349);
  root.add(court);
  root.position.set(15,1,24);
  court.position.set(-21,5,15);
  court.rotation.y=Math.PI/2;
  pine(court,2,3,-4,1,null,trees);
  pine(root,-42,2,9,.9,null,trees);
  assert.equal(expected,random());
  trees[1].removeFromParent();
  const pos=new Vector3(-25,8,13);
  const stands=pinePlacements(root,trees);
  assert.equal(trees.length,0);
  assert.equal(court.children.length,0);
  const forest=scrollPines(root,stands);
  forest.update(null);
  let indexed=0;
  forest.indexTrunks((m,profile)=>{
    indexed++;
    assert.ok(profile.radius>.055&&profile.height>2);
    assert.ok(new Vector3().setFromMatrixPosition(m).distanceTo(pos)<1e-6);
  });
  assert.equal(indexed,1);
  for(const [d,level] of [[0,'close'],[100,'far'],[585,null],[120,'far'],[4,'close']]){
    forest.update(pos.clone().addScalar(d));
    const visible=root.children.filter(m=>m.isInstancedMesh&&m.visible);
    assert.equal(visible.length,level?2:0);
    for(const m of visible){
      assert.ok(m.name.includes(level));
      assert.equal(m.count,1);
      const matrix=new Matrix4();
      m.getMatrixAt(0,matrix);
      assert.ok(new Vector3().setFromMatrixPosition(matrix).distanceTo(pos)<1e-6);
      assert.equal(m.castShadow,level==='close');
    }
  }
});

test('pine anchors in the rice plots move with their trunk collider or stay out of the scene',()=>{
  const soil=Object.assign(()=>4,{
    isInPaddy:(x,z)=>Math.hypot(x,z)<5,
    isInPavedZone:(x,z)=>x<0||z<0,
    collisionGuard:{pointNearRoad:x=>x<1,pointInObstacle:(x,z)=>z<1},
    fields:{sample:x=>x<1.4?4.5:-Infinity},
  });
  const p={x:0,y:4,z:0,pose:new Matrix4().makeScale(1.6,1.3,1.17)};
  const stands=[[p]];
  assert.deepEqual(moveFieldPines(stands,soil),{moved:1,removed:0});
  assert.ok(!soil.isInPaddy(p.x,p.z)&&p.x>=1.4&&p.z>=1);
  assert.deepEqual(p.pose.elements.slice(12,15),[p.x,p.y,p.z]);
  assert.equal(p.pose.elements[5],1.3);
  soil.isInPaddy=()=>true;
  assert.deepEqual(moveFieldPines(stands,soil),{moved:0,removed:1});
  assert.equal(stands[0].length,0);
});
