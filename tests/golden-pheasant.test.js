import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Box3,Group,Vector3} from 'three/webgpu';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {sampleAnimalPath} from '../src/world/home-animals.js';
import {preparePheasant,pheasantFlock} from '../src/world/golden-pheasant.js';

const raw=await readFile(new URL('../public/assets/creatures/golden-pheasant.glb',import.meta.url));
const glb=await new GLTFLoader().parseAsync(Uint8Array.from(raw).buffer,'');
const pack=await preparePheasant(glb);
const bird={mode:'orbit',cx:5,cz:22,rx:1.9,rz:1.421,peck:true,forage:true,phase:.95,speed:.47,scale:1};

test('锦鸡沿椭圆转身、停步和啄食，脚爪不打滑，尾羽及喙尖离地',()=>{
  for(const slope of [0,.15,-.22,.30]){
    const {obj,pose,legs}=pack(),skin=obj.getObjectByProperty('isSkinnedMesh',true);
    const a={...bird,hen:slope<0,scale:slope===0?1:.863};
    const at=(x,z)=>2+x*slope+z*slope*.213;
    const point=new Vector3(),soles=[[],[]],beak=[],tail=[],all=[];
    const positions=skin.geometry.attributes.position;
    for(let i=0;i<positions.count;i++){
      point.fromBufferAttribute(positions,i);
      if(point.y<.001)soles[point.x<0?1:0].push(i);
      if(point.z>.233)beak.push(i);
      if(point.z<-.344)tail.push(i);
      if(point.y<.064)all.push(i);
    }
    let lowest=1,maxAir=0,slip=0,tip=1,train=1,locked=0,under=1,feet=[];
    const box=new Box3();
    for(let j=0;j<510;j++){
      const t=j/30,p=sampleAnimalPath(a,t);
      pose(a,p,t,0,at);
      obj.updateMatrixWorld(true);
      const gap=k=>{point.fromBufferAttribute(positions,k);skin.applyBoneTransform(k,point).applyMatrix4(skin.matrixWorld);return point.y-at(point.x,point.z)};
      let floor=1;
      for(let k=0;k<2;k++){
        box.makeEmpty();
        for(let id of soles[k]){floor=Math.min(floor,gap(id));box.expandByPoint(point)}
        const here=box.getCenter(new Vector3()),held=legs.feet[k].held;
        if(feet[k]&&held){slip=Math.max(slip,here.distanceTo(feet[k]));locked++}
        feet[k]=held?here:null;
      }
      lowest=Math.min(lowest,floor);maxAir=Math.max(maxAir,floor);
      for(let id of beak)tip=Math.min(tip,gap(id));
      for(let id of tail)train=Math.min(train,gap(id));
      for(let id of all)under=Math.min(under,gap(id));
    }
    assert.equal(skin.skeleton.bones.length,15);
    assert.ok(beak.length>=20&&soles.every(s=>s.length>=30)&&tail.length>1500);
    assert.ok(under>-.001&&lowest>-.001&&maxAir<.001&&slip<.001&&locked>600);
    assert.ok(tip>.005&&tip<.018&&train>.048);
  }
});

test('高速接近锦鸡时提前准备动作，104 米外不增加绘制',async()=>{
  const group=pheasantFlock(new Group(),[bird],()=>1,async()=>pack);
  const eye=new Vector3(5,1,22);
  const approach=(distance,time)=>group.update(eye.setX(5+distance),time);
  assert.equal(approach(124,1).size,0);
  await Promise.resolve();
  const batch=group.root.getObjectByName('golden-pheasant-flock-0');
  assert.equal(batch?.count,0);
  assert.equal(approach(112,1.1).size,0);
  assert.ok(!group.root.visible);
  assert.equal(approach(101,1.3).size,1);
  assert.equal(batch.count,1);
});

test('雄雌两套羽色、冠羽和长尾随骨架实例更替，中远景保留性别与步态',async()=>{
  const hen={...bird,cx:65,hen:true,scale:.85};
  const group=pheasantFlock(new Group(),[bird,hen],()=>2,async()=>pack);
  const eye=new Vector3(5,2,22);
  assert.equal(group.update(eye,0).size,0);
  await Promise.resolve();
  assert.equal(group.update(eye,1).size,2);
  assert.equal(group.pool.length,1);
  const actor=group.pool[0],skin=actor.obj.getObjectByProperty('isSkinnedMesh',true);
  const plumage=skin.geometry.attributes.color,train=actor.obj.getObjectByName('Train');
  const crest=actor.obj.getObjectByName('Crest');
  const far=i=>group.root.getObjectByName('golden-pheasant-flock-'+i);
  assert.equal(skin.geometry.index.count/3,36644);
  assert.equal(far(0).count,0);
  assert.equal(far(1).count,1);
  assert.equal(far(1).geometry.index.count/3,4398);
  const sample=far(1).geometry.attributes.flockState;
  const cycle=sample.getX(0);
  group.update(eye,1.17);
  assert.notEqual(cycle,sample.getX(0));
  group.update(eye.set(94,2,22),2);
  assert.equal(group.pool.length,1);
  assert.equal(actor.ref,hen);
  assert.ok(train.scale.x<.7&&crest.scale.x<.5);
  assert.notEqual(skin.geometry.attributes.color,plumage);
  assert.equal(skin.geometry.index.count/3,12800);
  assert.equal(far(0).count,1);
  assert.equal(far(1).count,0);
  const medium=skin.geometry;
  skin.onBeforeShadow();
  assert.equal(skin.geometry.index.count/3,4398);
  skin.onAfterShadow();
  assert.equal(skin.geometry,medium);
  group.update(eye.set(5,2,22),4);
  assert.equal(skin.geometry.attributes.color,plumage);
  assert.ok(train.scale.x>.99&&crest.scale.x>.99);
  assert.equal(group.update(null,6).size,0);
  assert.equal(group.root.visible,false);
});
