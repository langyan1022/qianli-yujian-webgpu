import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {Box3,Group,Vector3} from 'three/webgpu';
import {sampleAnimalPath} from '../src/world/home-animals.js';
import {prepareBuffalo,buffaloHerd} from '../src/world/lake-buffalo.js';
import {createAnimalEncounters} from '../src/world/doorstep-animals.js';
import {actorContact} from '../src/world/actor-contact.js';

const raw=await readFile(new URL('../public/assets/creatures/lake-buffalo.glb',import.meta.url));
const glb=await new GLTFLoader().parseAsync(Uint8Array.from(raw).buffer,'');
const pack=await prepareBuffalo(glb);

const animal=(scale=1)=>({mode:'orbit',cx:5,cz:22,rx:3.9,rz:2.829,
  browse:true,forage:true,phase:1.117,speed:.58,scale});

test('滨湖水牛在平地、坡面转弯、低头和起步时保持蹄底接触',()=>{
  for(const slope of [0,.15,-.22,.3]){
    const {obj,pose,legs}=pack(),skin=obj.getObjectByProperty('isSkinnedMesh',true);
    assert.equal(skin.skeleton.bones.length,26);
    const a=animal(slope===0?1:.89);
    const yAt=(x,z)=>2.24+x*slope+z*slope*.213;
    const soles=[[],[],[],[]],point=new Vector3(),nose=[];
    const positions=skin.geometry.attributes.position;
    for(let i=0;i<positions.count;i++){
      point.fromBufferAttribute(positions,i);
      if(point.y<.0001)soles[(point.x<0?2:0)+(point.z>0?1:0)].push(i);
      if(point.y<.69&&point.z>1.24)nose.push(i);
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
    assert.ok(nosedive>.012 && nosedive<.038);
  }
});

test('田头和村边的水牛遇到主角会停下，放行后继续前进',()=>{
  for(const hz of [16,30,60]){
    const a=animal(),dt=1/hz;
    const near=createAnimalEncounters({buffalo:[a]},()=>1);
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

test('镜头离开后收回蒙皮实例，切远景时简模接管且近景不重复创建',async()=>{
  const parent=new Group(),a=animal();
  const herd=buffaloHerd(parent,[a],()=>1,async()=>pack);
  const eye=new Vector3(3,1,22);
  assert.equal(herd.update(eye,0).size,0);
  await Promise.resolve();
  assert.ok(herd.update(eye,1).has(0));
  const skin=herd.pool[0].obj.getObjectByProperty('isSkinnedMesh',true);
  assert.ok(skin.geometry.index.count/3>=30000);
  assert.ok(herd.update(eye.set(3,1,55),3).has(0));
  assert.ok(skin.geometry.index.count/3<13000);
  assert.equal(herd.update(eye.set(3,1,222),5).size,0);
  assert.equal(herd.root.visible,false);
  assert.ok(herd.update(eye.set(3,1,22),7).has(0));
  assert.equal(herd.pool.length,1);
});
