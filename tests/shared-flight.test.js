import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Group,Matrix4,MeshStandardMaterial,Vector3} from 'three/webgpu';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {residentMotion} from '../src/companion-motion.js';
import {supportAt} from '../src/hero-flight.js';
import {flightWrist,sharedGlance,sharedBladeZ,setPassenger} from '../src/shared-flight.js';
import {SONG_METRICS} from '../src/song-metrics.js';

test('两人的回眸有先后，加速时都把视线转回前路',()=>{
  const beat={time:1.84,speed:2};
  assert.ok(sharedGlance(beat)>.99);
  assert.ok(sharedGlance(beat,.374)<sharedGlance(beat));
  assert.ok(sharedGlance({...beat,speed:58})<.13);
});

const files=['tinglan','tinglan-garden','tinglan-voyage'].map(id=>new URL('../src/local-residents/'+id+'.glb',import.meta.url));
async function load(url){
  const data=readFileSync(url);
  const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).register(()=>({
    name:'no-textures',loadMaterial:async()=>new MeshStandardMaterial(),
  }));
  return (await loader.parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.length),'')).scene;
}

test('安妙依三套装束能共用骨架，换上青竹后独立和随剑挂载时都不拖脚或松手',async()=>{
  const [shape,garden,outfit]=await Promise.all(files.map(load));
  const passenger=new Group(),actor=new Group(),world=new Group();
  world.add(actor);
  passenger.add(shape);
  const model=residentMotion(shape,()=>{});
  model.fit(garden,'garden')();
  model.fit(outfit,'voyage')();
  for(const key of ['garden','blossom','voyage']){
    assert.ok(model.wear(key));
    assert.equal(garden.visible,key==='garden');
    assert.equal(model.meshes.Blossom.visible,key==='blossom');
    assert.equal(outfit.visible,key==='voyage');
  }
  assert.equal(SONG_METRICS.HERO_HEIGHT_M,1.78);
  assert.ok(Math.abs(model.scale*1.75-1.68)<1e-6);
  const shoes=outfit.getObjectByName('Jade');
  const ankle=[],point=new Vector3(),inv=new Matrix4(),pose=new Matrix4();
  for(const mounted of [false,true]){
    (mounted?actor:world).add(passenger);
    model.pose({seat:1,height:.448,time:0},.2);
    for(const time of [.1,1.84,3.2,5.41]){
      actor.position.set(720,23,-91);
      actor.rotation.set(.42*Math.sin(time),time,.45*Math.cos(time),'YXZ');
      const embrace={time,speed:time*11};
      setPassenger(passenger,actor,mounted);
      model.pose({time,flight:1,wind:1,embrace},.16);
      world.updateMatrixWorld(true);
      inv.copy(actor.matrixWorld).invert();
      for(const [i,s] of ['l','r'].entries()){
        const leg=model.bones['calf_'+s];
        assert.ok(Math.abs(leg.rotation.x)<.34);
        pose.multiplyMatrices(inv,model.bones['foot_'+s].matrixWorld);
        ankle[i]??=pose.clone();
        assert.ok(pose.elements.every((a,j)=>Math.abs(a-ankle[i].elements[j])<1e-6));
        const wrist=flightWrist(point,i?1:-1,embrace,true);
        assert.ok(passenger.localToWorld(wrist).distanceTo(model.bones['hand_'+s].getWorldPosition(new Vector3()))<.002);
      }
    }
  }
  const gaps=[Infinity,Infinity];
  let toe=Infinity;
  pose.multiplyMatrices(inv,shoes.matrixWorld);
  for(let i=0;i<shoes.geometry.attributes.position.count;i++){
    shoes.getVertexPosition(i,point).applyMatrix4(pose);
    const side=point.x<0?0:1;
    gaps[side]=Math.min(gaps[side],point.y-supportAt(point.x,point.z-sharedBladeZ));
    toe=Math.min(toe,point.z);
  }
  assert.ok(gaps.every(gap=>gap>=0&&gap<.001),'鞋底离剑面应在 1 mm 以内，实测 '+gaps);
  assert.ok(Math.abs(toe-(sharedBladeZ-2.92)-1.40)<.012);
});
