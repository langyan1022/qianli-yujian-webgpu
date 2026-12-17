import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import {createBianliangBridgeSpecs,createBianliangGroundAt} from '../src/bianliang-terrain-water.js';
import {bridgeHeight,courses} from '../src/bianliang/bridge-profile.js';
import {deckSurface} from '../src/bianliang/bridge-deck.js';
import {archPlan,stoneVault} from '../src/bianliang/bridge-vault.js';
import {createSolidArchitectureGrounder} from '../src/world-solid-grounding.js';

const specs=createBianliangBridgeSpecs(createBianliangGroundAt());

test('River paving follows the walking profile through both curves and the crown',()=>{
  for(const s of specs){
    const geometry=deckSurface(s);
    const {position:p,normal}=geometry.attributes;
    const stride=p.count/courses(s).length;
    for(let col=3;col<=stride-4;col++){
      for(let i=col;i<p.count-stride;i+=stride){
        assert.ok(normal.getY(i)>.91);
        for(let j=0;j<10;j++){
          const t=j*.1;
          const z=p.getZ(i)*(1-t)+t*p.getZ(i+stride);
          const y=p.getY(i)*(1-t)+t*p.getY(i+stride);
          const gap=bridgeHeight(s,z,p.getX(i))-y;
          assert.ok(gap>=0&&gap<.006);
        }
      }
    }
    geometry.dispose();
  }
});

test('Stone vaults leave the deck and the centre fairway clear',()=>{
  const bridges=specs.filter(s=>s.style!=='rainbow'&&!(s.bx===0&&s.bz===460));
  assert.equal(bridges.length,50);
  for(const s of bridges){
    const plan=archPlan(s);
    const vault=stoneVault(s);
    const {position,normal}=vault.attributes;
    for(let i=0;i<position.count;i++){
      const x=position.getX(i),y=position.getY(i),z=position.getZ(i);
      assert.ok(Number.isFinite(x+y+z));
      assert.ok(normal.getX(i)**2+normal.getY(i)**2+normal.getZ(i)**2>.9);
      if(Math.abs(x)<s.width/2+.215)assert.ok(y<bridgeHeight(s,z,x)-.02);
      if(!plan.creek&&Math.abs(z)<6.2)assert.ok(y>2.57);
    }
    vault.dispose();
  }
});

test('A diagonal timber obstructs the chest only where it reaches that height',()=>{
  const scene=new THREE.Group();
  const beam=new THREE.Mesh(new THREE.BoxGeometry(.35,.44,12),new THREE.MeshBasicMaterial());
  beam.rotation.x=-.32;
  scene.add(beam);
  const deck={type:'box',min:[-5,-1,-5],max:[5,2,5],isBridgeDeck:true};
  const post={type:'box',min:[2,-1,-.2],max:[2.3,1.2,.2]};
  const g=createSolidArchitectureGrounder(scene,{colliders:[deck,post]});
  assert.equal(g.hitsSolidWall(.18,0,-4,.26),null);
  assert.ok(g.hitsSolidWall(.18,0,3,.26));
  assert.equal(g.hitsColliderAtChest(0,0,1.7,.2),null);
  assert.equal(g.hitsColliderAtChest(2,0,0,.2),post);
});
