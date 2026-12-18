import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {Box3,Group,Vector3,Texture} from 'three/webgpu';
import {sampleAnimalPath} from '../src/world/home-animals.js';
import {prepareSika,sikaHerd} from '../src/world/garden-sika.js';
import {createAnimalEncounters} from '../src/world/doorstep-animals.js';
import {actorContact} from '../src/world/actor-contact.js';

const raw=await readFile(new URL('../public/assets/creatures/garden-sika.glb',import.meta.url));
const loader=new GLTFLoader().register(()=>({name:'test-embedded-png',loadTexture:()=>Promise.resolve(new Texture())}));
const glb=await loader.parseAsync(Uint8Array.from(raw).buffer,'');
const pack=await prepareSika(glb);

const animal=(scale=1)=>({mode:'orbit',cx:5,cz:22,rx:3.9,rz:2.829,
  browse:true,forage:true,phase:1.117,speed:.58,scale});

test('梅花鹿在平地、坡面转弯、低头和起步时保持蹄底接触',()=>{
  for(const slope of [0,.15,-.22,.3]){
    const {obj,pose,legs}=pack(),skin=obj.getObjectByProperty('isSkinnedMesh',true);
    assert.equal(skin.skeleton.bones.length,27);
    const a=animal(slope===0?1:.78);
    a.stag=true;
    const yAt=(x,z)=>2.24+x*slope+z*slope*.213;
    const soles=[[],[],[],[]],point=new Vector3(),nose=[];
    const positions=skin.geometry.attributes.position;
    for(let i=0;i<positions.count;i++){
      point.fromBufferAttribute(positions,i);
      if(point.y<.0001)soles[(point.x<0?2:0)+(point.z>0?1:0)].push(i);
      if(point.y<1.18&&point.z>.82)nose.push(i);
    }
    assert.ok(soles.every(foot=>foot.length===24)&&nose.length>32);
    const box=new Box3(),ref=[];
    let lowest=1,drift=0,nosedive=2,maxAir=0,locked=0;
    for(let i=0;i<960;i++){
      const t=i/30, p=sampleAnimalPath(a,t);
      pose(a,p,t,0,yAt);
      obj.updateMatrixWorld(true);
      function gap(k){
        point.fromBufferAttribute(positions,k);
        skin.applyBoneTransform(k,point).applyMatrix4(skin.matrixWorld);
        return point.y-yAt(point.x,point.z);
      }
      let floor=1;
      for(let j=0;j<4;j++) {
        box.makeEmpty();
        for(const k of soles[j]){
          floor=Math.min(floor,gap(k));
          box.expandByPoint(point);
        }
        const here=box.getCenter(new Vector3());
        const held=legs.feet[j].held;
        if(held&&ref[j]){
          drift=Math.max(drift,here.distanceTo(ref[j]));
          locked++;
        }
        ref[j]=held?here:null;
      }
      lowest=Math.min(lowest,floor);
      maxAir=Math.max(maxAir,floor);
      for(const k of nose)nosedive=Math.min(nosedive,gap(k));
    }
    assert.ok(lowest>-.001 && maxAir<.001 && drift<.001 && locked>960);
    assert.ok(nosedive>.006 && nosedive<.026);
  }
});

test('站立、低头和抬头期间，鹿角避开前腿和草地',()=>{
  const actor=pack(),{obj,pose}=actor;
  const skin=obj.getObjectByProperty('isSkinnedMesh',true),points=skin.geometry.attributes.position;
  const ind=skin.geometry.attributes.skinIndex,beams=[],fore=[],f=new Vector3();
  const bone=skin.skeleton.bones.findIndex(b=>b.name==='Antlers');
  for(let i=0;i<points.count;i++){
    f.fromBufferAttribute(points,i);
    if(ind.getX(i)===bone)beams.push(i);else if(f.y<.742&&f.z>.13)fore.push(i);
  }
  const pre=new Box3(),crown=new Box3(),a={scale:1,phase:0,stag:true},p={x:0,z:0,yaw:0};
  function posed(i){f.fromBufferAttribute(points,i);return skin.applyBoneTransform(i,f).applyMatrix4(skin.matrixWorld);}
  let nearest=3,antlerClear=4;
  const spot=new Vector3();
  for(let i=0;i<=30*17;i++){
    pose(a,p,i/30,0,()=>0);
    obj.updateMatrixWorld(true);
    pre.makeEmpty();crown.makeEmpty();
    for(const k of fore)pre.expandByPoint(posed(k));
    for(const k of beams)crown.expandByPoint(posed(k));
    const near=pre.distanceToPoint(crown.clampPoint(pre.getCenter(spot),spot));
    antlerClear=Math.min(antlerClear,crown.min.y);
    nearest=Math.min(near,nearest);
  }
  assert.ok(beams.length>1200&&fore.length>2400);
  assert.ok(antlerClear>.34&&nearest>.11);
});

test('高速接近鹿群时提前准备动作，152 米外不增加绘制',async()=>{
  const group=sikaHerd(new Group(),[animal()],()=>1,async()=>pack);
  const eye=new Vector3(5,1,22);
  const approach=(distance,time)=>group.update(eye.setX(5+distance),time);
  assert.equal(approach(178,1).size,0);
  await Promise.resolve();
  const batch=group.root.getObjectByName('sika-beyond-the-path');
  assert.equal(batch?.count,0);
  assert.equal(approach(160,1.1).size,0);
  assert.ok(!group.root.visible);
  assert.equal(approach(146,1.3).size,1);
  assert.equal(batch.count,1);
});

test('母鹿、幼鹿和公鹿轮用骨骼，切远处仍保持各自的姿势',async()=>{
  const a={...animal(),stag:true};
  const b={...animal(.728),cx:88,stag:false};
  const herd=sikaHerd(new Group(),[a,b],()=>1,async()=>pack);
  const eye=new Vector3(5,1,22);
  assert.equal(herd.update(eye,0).size,0);
  await Promise.resolve();
  assert.equal(herd.update(eye,1).size,2);
  const far=herd.root.getObjectByName('sika-beyond-the-path');
  const first=herd.pool[0],antlers=first.obj.getObjectByName('Antlers');
  const skin=first.obj.getObjectByProperty('isSkinnedMesh',true);
  assert.equal(skin.geometry.index.count/3,37920);
  assert.ok(antlers.scale.x>.99);
  assert.equal(far.count,1);
  assert.equal(far.geometry.attributes.sikaState.getW(0),1);
  herd.update(eye.set(88,1,22),3);
  assert.equal(herd.pool.length,1);
  assert.equal(first.ref,b);
  assert.ok(antlers.scale.x<.0001);
  assert.equal(far.geometry.attributes.sikaState.getW(0),0);
  herd.update(eye.set(115,1,22),5);
  assert.ok(skin.geometry.index.count/3<13000);
  herd.update(eye.set(219,1,22),9);
  assert.equal(first.obj.visible,false);
  assert.equal(far.count,1);
  assert.equal(herd.update(null,10).size,0);
  assert.equal(herd.root.visible,false);
});

test('路人挡在鹿群前方时先停蹄，离开后继续沿原来的路径行走',()=>{
  for(const hz of [16,30,60]){
    const a={...animal(),isWilderness:true},dt=1/hz;
    const near=createAnimalEncounters({deer:[a]},()=>1);
    const p=sampleAnimalPath(a,6);
    const hero={x:p.x,y:1,z:p.z};
    let paused=0,release;
    for(let i=0;i<36*hz;i++){
      const t=i*dt;
      if(i===hz*18){release=sampleAnimalPath(a,t);hero.x+=8;}
      near.update(t,dt,hero);
      const query=actorContact(hero.x,hero.y,hero.z,.34);
      near.collect(query,t+dt);
      assert.equal(query.solve().hit,false);
      if(a.yield>.995)paused++;
    }
    const next=sampleAnimalPath(a,36);
    assert.ok(paused>hz*4&&Math.hypot(release.x-next.x,release.z-next.z)>.69);
  }
});
