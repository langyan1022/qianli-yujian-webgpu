import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import {createBoat,createBoatMaterials} from '../src/boat.js';
import {canalFleet} from '../src/world/canal-fleet.js';
import {buildJiangnanWupengBoat} from '../src/song-water-city.js';
import {buildJiangnanPleasureBarge} from '../src/song-treasure-ships.js';
import {distantFishingFleet,skiffSilhouette} from '../src/world/distant-fleet.js';
import {towerBase,buildVault} from '../src/world/tower-vault.js';
import {buildQuays} from '../src/world/canal-quay.js';
import {qingxiCanal,canalRuns,sailCanal,ferryAt,assignCanalFerry} from '../src/world/canal-runs.js';

test('sampans lead with the prow and lift the pole during both turns',()=>{
  const channel=qingxiCanal(),runs=canalRuns(channel);
  const p=new THREE.Vector3(),v=p.clone();
  assert.equal(runs.length,4);
  for(const run of runs){
    let prev;
    for(let i=0;i<run.half*2*24;i++){
      const t=i/24;
      const {yaw,travelled,velocity}=ferryAt(run,t,p);
      if(prev){
        const da=yaw-prev.yaw;
        assert.ok(Math.abs(Math.atan2(Math.sin(da),Math.cos(da)))<.028);
        assert.ok(travelled>=prev.travelled-1e-8);
        if(velocity>.1){
          v.subVectors(p,prev.p).normalize();
          assert.ok(-v.x*Math.sin(yaw)-v.z*Math.cos(yaw)>.999);
        }
      }
      prev={p:p.clone(),yaw,travelled};
    }
    const boat=createBoat(createBoatMaterials(),{canopy:true,action:'pole'});
    boat.scale.setScalar(.86);
    assignCanalFerry(run,boat);
    const end=run.half*2-run.offset+run.move+run.stop;
    let wet=false;
    const ring=boat.getObjectByName('pole-surface-ripple');
    for(let i=1;i<35;i++){
      sailCanal(run,end-run.stop-i*.13);
      if(ring.visible)wet=true;
    }
    assert.ok(wet);
    for(const t of [end,end+run.half]){
      sailCanal(run,t);
      const start=boat.position.clone();
      assert.equal(ring.visible,false);
      sailCanal(run,t+run.turn*.52);
      assert.equal(ring.visible,false);
      assert.ok(Math.hypot(start.x-boat.position.x,start.z-boat.position.z)<1e-6);
    }
  }
});

test('the canal keeps its raised walk and all five flights at the waterline',()=>{
  const root=new THREE.Group(),lamps=[],colliders=[];
  const interiorCanalCurve=qingxiCanal();
  const terrain=(x,z)=>Math.min(3.65,Math.max(2.13,2.7+.018*(x-162)+.091*Math.cos(z/10)));
  const {steps,banks,sample}=buildQuays(root,interiorCanalCurve,terrain,()=>-Infinity,lamps,colliders);
  assert.equal(steps.length,5);
  assert.equal(lamps.length,colliders.filter(c=>c.tag==='canal-lamp').length);
  assert.ok(colliders.some(c=>c.type==='obb'));
  for(const bank of banks){
    const {side,station,spot}=bank;
    for(let i=1;i<station.length;i++){
      assert.ok(Math.abs(station[i].y-station[i-1].y)<.15);
      const [x,y,z]=spot(i-.5,6.472);
      if(side===-1&&i>=28&&i<=41)assert.equal(sample(x,z),-Infinity);
      else assert.ok(Math.abs(sample(x,z)-y)<.005);
    }
    for(const step of steps.filter(p=>p.side===side)){
      let y=step.pose[1];
      for(let j=0;j<=138;j++){
        const [x,,z]=spot(step.i+.021,6-j*.02);
        const next=sample(x,z);
        assert.ok(Number.isFinite(next)&&next<=y+.004&&next>y-.252);
        y=next;
      }
      assert.ok(y>.18&&y<.47);
    }
  }
});

test('four arched approaches share the same open crossing and sidewalk clearance',()=>{
  const root=new THREE.Group(),detail=new THREE.Group();
  root.add(detail);
  buildVault(root,detail,new THREE.MeshBasicMaterial({side:THREE.DoubleSide}));
  root.updateMatrixWorld(true);
  const arch=root.getObjectByName('qingxi-groin-vaults');
  assert.equal(arch.count,4);
  const ray=new THREE.Raycaster();
  for(let i=0;i<4;i++){
    const angle=i*Math.PI/2;
    for(const d of [-4.1,-1.75,.011,1.79,4.1]){
      const at=new THREE.Vector3(d,0,6.171).applyAxisAngle(new THREE.Vector3(0,1,0),angle);
      ray.set(at,new THREE.Vector3(0,1,0));
      const hit=ray.intersectObject(arch)[0];
      const expected=towerBase.spring+towerBase.rise*Math.sqrt(1-(d/towerBase.clear)**2);
      assert.ok(hit&&Math.abs(hit.distance-expected)<.062);
      assert.ok(hit.distance>3.98);
    }
  }
});

test('the distant boat keeps the live hull, canopy and sail without a second mannequin',()=>{
  for(const action of ['idle','row','pole']){
    const cover=action!=='row';
    const g=skiffSilhouette({cover,action,sail:action==='idle'});
    g.computeBoundingBox();
    const {min,max}=g.boundingBox;
    assert.ok(Math.abs(min.z+4.05)<.001&&Math.abs(max.z-3.25)<.001);
    assert.ok(min.y<-.458);
    if(action==='idle')assert.ok(max.y>4.78);
    else if(cover)assert.ok(max.y>1.01&&max.y<1.1);
    else assert.ok(max.y>.59&&max.y<.63);
    assert.ok(g.index.count<3000);
  }
});

test('a visible boat is drawn exactly once across detail changes, including after re-entry',()=>{
  const root=new THREE.Group(),dock=new THREE.Group();
  dock.position.set(96,0,-34);
  root.add(dock);
  const boat=createBoat(createBoatMaterials(),{action:'pole'});
  dock.add(boat);
  boat.position.set(3,.25,0);
  root.updateMatrixWorld(true);
  const fleet=distantFishingFleet(root,[boat]);
  const high=boat.children[0],crew=boat.getObjectByName('boat-crew');
  const batch=fleet.batches[0].mesh;
  function change(x,proxy){
    fleet.update(new THREE.Vector3(x+99,1,-34));
    assert.equal(batch.visible,proxy);
    assert.equal(batch.count,Number(proxy));
    assert.equal(high.visible,!proxy);
    assert.equal(crew.visible,!proxy);
    if(proxy){
      const m=new THREE.Matrix4();
      batch.getMatrixAt(0,m);
      assert.deepEqual(m.elements,boat.matrixWorld.elements);
    }
  }
  change(1,false);
  change(130,true);
  boat.position.z+=4;
  root.updateMatrixWorld(true);
  change(73,true);
  dock.visible=false;
  fleet.update(new THREE.Vector3(400,1,0));
  assert.equal(batch.visible,false);
  dock.visible=true;
  change(43,false);
  change(54,false);
  change(63,true);
  change(54,true);
  change(42,false);
});

test('the batched Jinxi fleet follows every live hull and scull after hiding and returning',()=>{
  const city=new THREE.Group();
  city.position.set(-232,4,37);
  city.rotation.y=.47;
  const boats=[1,2].map(seed=>buildJiangnanWupengBoat({seed}));
  const barges=[1,2,3,4].map(seed=>buildJiangnanPleasureBarge(.8+seed*.02,seed));
  boats.push(...barges);
  city.add(...boats);
  for(const boat of boats)boat.traverse(o=>{o.castShadow=false;});
  const fleet=canalFleet(city,boats);
  const roof='song-ship-part-celadonRoof';
  const parts=fleet.batches.filter(b=>b.mesh.name.endsWith(roof));
  assert.equal(parts.length,2);
  assert.notDeepEqual(parts[0].mesh.geometry.attributes.color.array,parts[1].mesh.geometry.attributes.color.array);
  assert.equal(fleet.batches.find(b=>b.mesh.name.endsWith('song-ship-part-wood')).sources.length,4);
  assert.notEqual(barges[0].getObjectByName('boat-crew'),barges[1].getObjectByName('boat-crew'));
  assert.equal(fleet.batches.filter(b=>b.mesh.name.endsWith('wupeng')).length,6);
  function check(time){
    boats.forEach((b,i)=>{
      b.position.set(4194+i*13,Math.sin(time+i)*.22,855+18*time);
      b.rotation.y=i*time;
      b.userData.animate(time);
    });
    fleet.update();
    city.updateMatrixWorld(true);
    const m=new THREE.Matrix4();
    for(const {mesh,sources} of fleet.batches){
      assert.equal(mesh.parent,city);
      let count=0;
      for(const {boat,parent,part} of sources){
        assert.equal(part.layers.isEnabled(0),false);
        if(!boat.visible||!parent.visible||!part.visible)continue;
        mesh.getMatrixAt(count++,m);
        m.premultiply(mesh.matrixWorld);
        assert.ok(m.elements.every((x,i)=>Math.abs(x-part.matrixWorld.elements[i])<.0006));
      }
      assert.equal(mesh.count,count);
      assert.equal(mesh.visible,count>0);
    }
  }
  check(0);
  boats[0].visible=false;
  barges[2].visible=false;
  boats[1].userData.scullPivot.visible=false;
  check(.71);
  boats[1].visible=false;
  check(1.2);
  for(const b of boats)b.visible=true;
  boats[1].userData.scullPivot.visible=true;
  check(2.3);
});
