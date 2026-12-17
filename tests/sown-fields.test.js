import test from 'node:test';
import assert from 'node:assert/strict';
import {Group,Matrix4,Vector3} from 'three/webgpu';
import {earthenRidge,fieldGeometry,fieldSurfaces,riceRidge} from '../src/world/field-surfaces.js';
import {makePlanting,plantCrops} from '../src/world/sown-fields.js';
import {riceCluster,paddyPane} from '../src/world/rice-shoots.js';

const soil=(x,z)=>3.7+.134*x+.038*z;

test('涉水靴底落到田泥，水位采样不变，走上踏板恢复干地高度',()=>{
  const g={fields:fieldSurfaces()};
  function patch(x,y,z,l,wet,depth){
    fieldGeometry(g,[x,y,z,x+l,y,z,x+l,y,z+l,x,y,z+l],new Float32Array(12),
      [0,1,2,0,2,3],wet,depth);
  }
  patch(-3,4,1,7,true);
  patch(0,3.957,3,1.5,false);
  patch(0,4.19,2,.714,false);
  patch(0,4,8,2,true,.122);
  for(const [x,z,h] of [[-1,2,3.927],[.411,3.3,3.957],[.36,2.36,4.19],[1,9,3.878]]){
    assert.equal(g.fields.sample(x,z,true),4);
    assert.ok(Math.abs(g.fields.footing(x,z)-h)<1e-5);
    assert.equal(g.fields.flooded(x,z),h<4);
  }
  assert.equal(g.fields.footing(-8,2),-Infinity);
});

test('the two little irrigation triangles stay lit and the walking plane follows their actual slope',()=>{
  const g=Object.assign((x,z)=>soil(x,z),{fields:fieldSurfaces()});
  const x=-31,z=19;
  const points=[[x,z],[x+6,z],[x,z+4],[x+6,z+4]];
  const geo=fieldGeometry(g,points.flatMap(([x,z])=>[x,soil(x,z),z]),new Float32Array(12),[0,1,2,2,3,1]);
  for(let i=0;i<4;i++)assert.ok(geo.attributes.normal.getY(i)>.98);
  for(let i=0;i<35;i++)for(let j=0;j<20;j++){
    const a=x+6*i/35,b=z+4*j/20;
    assert.ok(Math.abs(g.fields.sample(a,b)-soil(a,b))<.00001);
  }
  assert.equal(g.fields.sample(x-1,z),-Infinity);
  const dyke=earthenRidge([[x,soil(x,z+2)+.135,z+2],[x+6,soil(x+6,z+2)+.135,z+2]],1,.135,g,true);
  assert.ok(dyke.attributes.normal.array.every(Number.isFinite));
  assert.ok(g.fields.sample(x+3,z+2)>soil(x+3,z+2)+.11);
});

test('a raised rice terrace runs down to the next paddy and closes both ends on dry land',()=>{
  const groundAt=Object.assign(()=>2,{fields:fieldSurfaces()});
  const geometry={pos:[],col:[],idx:[]};
  riceRidge(geometry,[[-9,0],[0,0],[9,0]],{
    hasNegPaddy:true,hasPosPaddy:true,negWaterY:2.668,posWaterY:2.163,
    crownBaseY:2.668,crownWidth:.25,groundAt,seed:713,
  });
  const geo=fieldGeometry(groundAt,geometry.pos,geometry.col,geometry.idx);
  assert.ok(geo.attributes.normal.array.every(Number.isFinite));
  assert.ok(groundAt.fields.sample(0,0)>2.746);
  for(let i=0;i<=16;i++){
    const a=i*Math.PI/16-Math.PI*.5;
    for(const sign of [-1,1]){
      let last=groundAt.fields.sample(sign*9,0);
      for(let k=1;k<=42;k++){
        const x=sign*(9+.079*k*Math.cos(a)),z=.079*k*Math.sin(a);
        const y=Math.max(groundAt(x,z),groundAt.fields.sample(x,z));
        assert.ok(Math.abs(y-last)<.23,[i,sign,k,y,last].join());
        last=y;
      }
    }
  }
});

test('field plants share roots across detail levels, clear on departure and recover on return',()=>{
  const root=new Group(),g=Object.assign(()=>2.81,{fields:{sample:()=>3.24}});
  const plots=['wheat','rape','greens'].map(kind=>makePlanting(kind,g));
  for(const row of plots){
    for(let i=0;i<144;i++)row.plant({x:(i%12)-6,y:2.81,z:Math.floor(i/12)-6,angle:i*.52,scale:1.12});
    assert.equal(row.length,144);
  }
  const {meshes,update}=plantCrops(root,plots);
  update(null);
  const eye=new Vector3(0,4.2,0);
  update(eye);
  assert.equal(meshes.length,6);
  const m=new Matrix4();
  for(let i=0;i<6;i+=2){
    const a=meshes[i],b=meshes[i+1];
    assert.equal(a.count,144);
    assert.deepEqual(a.instanceMatrix.array,b.instanceMatrix.array);
    a.getMatrixAt(92,m);
    assert.ok(m.elements[13]>3.16&&m.elements[13]<3.24);
    assert.ok(a.castShadow&&!b.castShadow);
  }
  update(eye.set(27,4,26));
  assert.ok(meshes.every((o,i)=>o.count===(i%2?144:0)));
  update(eye.set(212,4,0));
  assert.ok(meshes.every(o=>!o.count&&!o.visible));
  update(eye.set(0,4.2,0));
  assert.ok(meshes.every(o=>o.visible&&o.count===144));
});

test('转身补回视线外的庄稼，近处背光麦穗仍能投影，图块不变时不重传',()=>{
  const root=new Group(),plot=makePlanting('wheat',()=>0);
  for(const x of [-66,-3,2,66]) for(let i=0;i<48;i++){
    plot.plant({x,y:3.43,z:i*.1,scale:1.41,angle:i*.8});
  }
  const {update,meshes:[ears,leaves]}=plantCrops(root,[plot]);
  const eye=new Vector3(0,5,0);
  let side=1;
  const view={changed:true,sees:x=>x*side>0};
  update(eye,view);
  const count=leaves.count,revision=leaves.instanceMatrix.version;
  assert.equal(ears.count,96);
  assert.ok(count>96 && count<=144);
  update(eye,view);
  assert.equal(leaves.instanceMatrix.version,revision);
  const check=()=>{
    const m=new Matrix4(),p=new Vector3(),g=leaves.geometry;
    for(let i=0;i<leaves.count;i++){
      leaves.getMatrixAt(i,m);
      assert.ok(m.elements[12]*side>=-3);
      assert.equal(m.elements[15],1);
      for(let j=0;j<g.attributes.position.count;j++){
        p.fromBufferAttribute(g.attributes.position,j).applyMatrix4(m);
        assert.ok(leaves.boundingSphere.containsPoint(p));
      }
    }
  };
  check();
  side=-1;
  update(eye,view);
  assert.equal(ears.count,96);
  assert.ok(leaves.count>96);
  assert.equal(leaves.instanceMatrix.version,revision+1);
  check();
  const first=leaves.count;
  update(eye);
  assert.equal(leaves.count,first+count-96);
});

test('rice fans have slender arched leaves, sunk roots and unit length normals',()=>{
  const geo=riceCluster(),p=geo.attributes.position,n=geo.attributes.normal;
  assert.ok(p.count>120&&geo.index.count/3<=150);
  const roots=new Set();
  let hanging=0;
  for(let i=0;i<p.count;i+=6){
    roots.add([p.getX(i),p.getZ(i)].join());
    assert.ok(p.getY(i)<0&&p.getY(i+5)>.116);
    const width=Math.hypot(p.getX(i+1)-p.getX(i+2),p.getZ(i+1)-p.getZ(i+2));
    assert.ok(width>.012&&width<.032);
    if(p.getY(i+4)>p.getY(i+5))hanging++;
    for(let j=i;j<i+6;j++){
      assert.ok(Math.abs(new Vector3().fromBufferAttribute(n,j).length()-1)<.00001);
    }
  }
  assert.equal(roots.size,4);
  assert.ok(hanging>=12);
});

test('rice on different terraces uses separate density tiles even at matching XZ',()=>{
  const soil={};
  const base={},mats=[],coords=[];
  for(let i=0;i<17;i++){
    const g=fieldGeometry(soil,[0,i,0,0,i,12,12,i,12],[1,.4,.7,1,.4,.7,1,.4,.7],[0,1,2]);
    const m=paddyPane(g,[[2,i,4,1,1,Math.PI/3]],base,null);
    const a=g.attributes.shoots;
    assert.ok(a.getZ(0)>0);
    assert.ok(Math.abs(a.getX(2)-a.getX(0)-12*a.getZ(0))<1e-5);
    coords.push([a.getX(0),a.getY(0)].join());
    mats.push(m);
  }
  assert.equal(new Set(mats).size,2);
  assert.equal(new Set(coords).size,16);
  assert.equal(mats[0],mats[15]);
  assert.notEqual(mats[0],mats[16]);
});
