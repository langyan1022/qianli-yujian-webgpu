import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { createBianliangGroundAt } from '../src/bianliang-terrain-water.js';
import { dock, landingSites, landingProfile, landingColliders, tread, vesselMotion, restGangway } from '../src/bianliang/harbor-plan.js';
import { plankLanding, stairs, gangway } from '../src/bianliang/timber-quay.js';
import { hull } from '../src/bianliang/river-vessels.js';

const groundAt=createBianliangGroundAt();
const sites=landingSites(groundAt);
const {stairX,gangX,vesselZ,deck}=dock;

test('fourteen wharves fit the stone chords and leave the navigation channel unobstructed',()=>{
  assert.equal(sites.length,14);
  assert.equal(sites.filter(s=>s.area==='州桥'&&s.id<8).length,8);
  assert.equal(new Set(sites.map(s=>s.sign)).size,14);
  for(const site of sites){
    for(let u=-10;u<=10;u+=.25){
      const [x,z]=site.fromLocal(u,vesselZ+dock.beam/2+.13);
      const {centre,halfWidth,area}=site;
      const narrow=area==='蔡河'||area==='五丈河';
      assert.ok(Math.abs(z-centre(x))>(narrow?7.32:12.6));
      assert.equal(landingProfile(sites,x,centre(x)),undefined);
      const [a,b]=site.fromLocal(u,0);
      // The coping follows a chord; the north bend above Hongqiao is
      // the steepest turning point, with a half-metre sagitta.
      assert.ok(Math.abs(Math.abs(b-centre(a))-halfWidth(a))<(site.segment===136?.52:.48));
      for(const other of sites)if(other!==site){
        const dx=x-other.ox,dz=z-other.oz;
        assert.ok(Math.abs(dx*other.c-dz*other.s)>10.854||Math.abs(dx*other.s+dz*other.c)>10);
      }
    }
  }
});

test('outward and return passage from the towpath to the bow has full body clearance',()=>{
  for(const site of sites){
    const walls=[];
    landingColliders(site,walls);
    function clear(u,v){
      const [x,z]=site.fromLocal(u,v);
      const p=landingProfile(sites,x,z);
      assert.equal(p?.isWalkWater,false);
      const y=p.surfaceY;
      for(const w of walls){
        if(w.type==='box'){
          if(y+.36<w.max[1]&&y+1.68>w.min[1])
            assert.ok(x<w.min[0]-.48||x>w.max[0]+.48||z<w.min[2]-.48||z>w.max[2]+.48,w.tag);
          continue;
        }
        const a=x-w.cx, b=z-w.cz;
        const c=Math.cos(site.yaw),s=Math.sin(site.yaw);
        const du=a*c-b*s,dv=a*s+b*c;
        if(y+.36<w.maxY&&y+1.68>w.minY)
          assert.ok(Math.abs(du)>=w.hx+.48||Math.abs(dv)>=w.hz+.48,
            [site.id,w.tag,u,v].join(' '));
      }
      return y;
    }
    const path=[...[...Array(103)].map((_,i)=>[stairX,-.996+i*.051]),
      ...[...Array(21)].map((_,i)=>[stairX+(gangX-stairX)*(i+1)/21,4.24]),
      ...[...Array(82)].map((_,i)=>[gangX,4.26+i*.05])];
    for(const t of [0,2.7,7.4,19.08]){
      site.motion=vesselMotion(site,t);
      let prior;
      for(const coords of path){
        const y=clear(...coords);
        if(prior!=null)assert.ok(Math.abs(y-prior)<.18);
        prior=y;
      }
      path.reverse();
    }
  }
});

test('rendered treads and board tops match the dry floor even as the boat rolls',()=>{
  const material=new THREE.MeshBasicMaterial({side:THREE.DoubleSide});
  const objects=[stairs,plankLanding,gangway,hull].map(f=>new THREE.Mesh(f(),material));
  const ray=new THREE.Raycaster();
  const site=sites[0],boat=objects.at(-1);
  function check(u,v){
    const [x,z]=site.fromLocal(u,v);
    const floor=landingProfile(sites,x,z);
    ray.set(new THREE.Vector3(u,4.3,v),new THREE.Vector3(0,-1,0));
    const y=ray.intersectObjects(objects,false)[0]?.point.y;
    assert.ok(Math.abs(floor.surfaceY-.018-y)<.011,[u,v,y,floor.surfaceY].join(' '));
  }
  for(let t=0;t<37;t+=1.42){
    const {lift,pitch,roll}=site.motion=vesselMotion(site,t);
    restGangway(site,objects[2]);
    objects[2].updateMatrixWorld(true);
    boat.position.set(0,deck+lift,vesselZ);
    boat.rotation.set(roll,0,pitch,'XYZ');
    boat.updateMatrixWorld(true);
    if(!t)for(let k=0;k<18;k++)check(stairX,(k+.5)*tread);
    for(const v of [5.842,6.204,6.78,7.34,8.78])check(gangX,v);
  }
  for(const obj of objects)obj.geometry.dispose();
  material.dispose();
});
