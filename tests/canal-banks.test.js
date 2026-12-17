import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import {copingProfile,carvedCanalBanks} from '../src/bianliang/canal-banks.js';
import {lotusBeds,createImperialLotusDrifts} from '../src/bianliang/lotus-water.js';
import {wornAprons} from '../src/bianliang/verge-earth.js';
import {createWardVisibility} from '../src/bianliang/ward-visibility.js';
import {AVENUE_SPANS,DITCH_CROSSINGS} from '../src/bianliang/bridge-profile.js';
import {createBianliangGroundAt} from '../src/bianliang-terrain-water.js';
import {roadGates} from '../src/bianliang/gate-transit.js';
import {riverKoi} from '../src/world/river-koi.js';
import {boatsClear} from '../src/bianliang/water-habitat.js';
import {ditchOpenings,channelOpenings,canals} from '../src/bianliang/water-gardens.js';
import {poolCarp,pools,inPool} from '../src/bianliang/court-pool-plan.js';
import {inspectKoi} from '../scripts/check-carp.mjs';
import {gardenCarp,carpStep} from '../src/bianliang/garden-carp.js';

test('院内泥地按街区切换，近处纹理和飞行视野跟随院墙',()=>{
  const group=new THREE.Group();
  const groundAt={meshGroundAt:()=>2.6,isWater:()=>false};
  wornAprons({groundAt,instancedGroup:group},[0,44,980].map(x=>({x,z:8,w:15,d:9})));
  const [near,far]=group.children;
  assert.equal(group.children.length,2);
  assert.equal(near.material,far.material);
  // The edge erosion depends on world coordinates. The lattice is
  // constant, but the last row of triangles changes between lots.
  assert.equal(near.geometry.attributes.position.count,2*far.geometry.attributes.position.count);
  assert.ok(near.geometry.index.count>far.geometry.index.count&&far.geometry.index.count>0);
  assert.ok(near.geometry.boundingBox.max.x<60&&far.geometry.boundingBox.min.x>960);
  const view=createWardVisibility(group,null);
  view.refresh({x:0,y:4,z:8});
  assert.ok(near.visible&&!far.visible);
  view.refresh({x:502,y:69,z:8});
  assert.ok(near.visible&&far.visible);
  view.refresh({x:980,y:4,z:8});
  assert.ok(!near.visible&&far.visible);
  view.restore();
  assert.ok(near.visible&&far.visible);
});

test('青石压顶边缘磨损后仍封口，石面朝外，堤身连续，栏柱不越桥头',()=>{
  for(const i of [-1,0,1,2,3]){
    const g=copingProfile(i),{normal,position}=g.attributes;
    assert.ok(g.index.count/3>=60);
    for(let j=0;j<normal.count;j++){
      const n=new THREE.Vector3().fromBufferAttribute(normal,j);
      const p=new THREE.Vector3().fromBufferAttribute(position,j);
      p.y+=.5;
      assert.ok(Math.abs(n.length()-1)<1e-5);
      assert.ok(p.dot(n)>-.012);
    }
  }
  const cores=[],parent=new THREE.Group();
  const banks=carvedCanalBanks({parent,addBox:(_,size,at)=>{
    cores.push({size,at});
    return {};
  }});
  banks.edge(8.98,324,true,56,2.62,3.26,.46);
  banks.rail(8.92,296,352);
  const stats=banks.finish();
  assert.equal(cores.length,1);
  assert.equal(cores[0].size[2],56);
  assert.ok(stats.posts>=20&&stats.chipped>6);
  let top=0;
  const dims=new THREE.Box3(),m=new THREE.Matrix4();
  for(const mesh of parent.children){
    mesh.geometry.computeBoundingBox();
    for(let i=0;i<mesh.count;i++){
      mesh.getMatrixAt(i,m);
      dims.copy(mesh.geometry.boundingBox).applyMatrix4(m);
      assert.ok(dims.min.z>=295.96&&dims.max.z<=352.04);
      top=Math.max(top,dims.max.y);
    }
  }
  assert.ok(top>3.78&&top<3.81);
});

test('荷丛避开石岸、桥头与露台，远近切换只有一层实例',()=>{
  const groundAt=createBianliangGroundAt();
  const beds=lotusBeds({groundAt});
  let court=0,canal=0;
  for(const plant of Object.values(beds).flat()){
    const {x,z,water,scale}=plant;
    if(water===2.96&&x>300){
      assert.ok(Math.hypot(x-335,z+4)>9.175);
      assert.ok(Math.abs(x-335)>3.17);
      court++;
    }else if(water===2.96){
      assert.ok(Math.abs(Math.abs(x)-11.2)<1.93);
      assert.ok(AVENUE_SPANS.some(([a,b])=>z>a+1&&z<b-1));
      assert.ok([...DITCH_CROSSINGS,[740,10]].every(([a,b])=>Math.abs(z-a)>b+1));
      canal++;
    }else if(water===0){
      assert.ok(groundAt(x,z)<-.31);
      assert.ok(groundAt.meshGroundAt(x,z)<-.281);
      assert.ok(boatsClear(x,z,.35));
    }
    assert.ok(scale>=.55&&scale<1.19);
  }
  assert.ok(court>49&&canal>1400);
  const parent=new THREE.Group();
  const {group}=createImperialLotusDrifts({parent,groundAt});
  const lod=createWardVisibility(parent,null);
  for(const c of [{x:15.1,y:3.9,z:805},{x:350,y:7,z:-3},{x:9.34,y:84,z:805}]){
    lod.refresh(c);
    const visible=new Set();
    for(const o of group.children){
      if(!o.visible)continue;
      for(let i=0;i<o.count;i++){
        const a=o.instanceMatrix.array,j=i*16;
        const id=a[j+12]+'/'+a[j+14];
        assert.ok(!visible.has(id));
        visible.add(id);
      }
    }
    assert.ok(visible.size>32);
  }
});

test('三处亭池的锦鲤与荷叶均留在切角岸内，游动一周不擦水底',()=>{
  const {min,max}=riverKoi().boundingBox;
  const school=poolCarp(),beds=lotusBeds({groundAt:createBianliangGroundAt()});
  for(const pool of pools){
    const fish=school.filter(p=>p.cx===pool.x&&p.cz===pool.z);
    const lotus=Object.values(beds).flat().filter(p=>inPool(pool,p.x,p.z));
    assert.ok(lotus.length>=18);
    assert.equal(fish.length,7);
    for(const l of lotus)assert.equal(l.water,pool.water);
    for(const p of fish){
      assert.ok(p.y+p.scale*(max.y+.014)<pool.water);
      assert.ok(p.y+p.scale*(min.y-.014)>pool.bed);
      for(let i=0;i<100;i++){
        const a=i*Math.PI/50;
        assert.ok(inPool(pool,p.cx+p.rx*Math.cos(a),p.cz+p.rz*Math.sin(a),-.59));
      }
    }
  }
});

test('锦鲤尾鳍保持入水，最低点在沟床以上',()=>{
  const {min,max}=riverKoi().boundingBox;
  assert.ok(2.821+1.153*(max.y+.014)<2.96);
  assert.ok(2.821+1.153*(min.y-.014)>2.64);
  assert.ok(max.z-min.z>.59);
  const ground=createBianliangGroundAt();
  for(const small of [false,true]){
    const fish=gardenCarp(ground,small);
    assert.equal(fish.length,small?140:280);
    for(const [i,p] of fish.entries()){
      assert.ok(p.y+p.scale*(max.y+.014)<p.water);
      assert.ok(Math.sign(carpStep(p,1/60))===Math.sign(p.angSpeed));
      if(p.water===0){
        for(let k=0;k<80;k++){
          const a=2*Math.PI*k/80,x=p.cx+p.rx*Math.cos(a),z=p.cz+p.rz*Math.sin(a);
          assert.ok(ground.meshGroundAt(x,z)<p.y-.128);
          assert.ok(boatsClear(x,z,.52));
        }
      }else if(i<75){
        assert.ok(ditchOpenings.some(([a,b])=>p.cz-p.rz>a+1&&p.cz+p.rz<b-1));
        assert.ok(p.y+p.scale*(min.y-.014)>2.64);
      }else{
        const j=(i-75)%canals.length;
        const [axis,base,,,width,water]=canals[j];
        const [t,r,u,w]=axis==='z'?[p.cz,p.rz,p.cx,p.rx]:[p.cx,p.rx,p.cz,p.rz];
        assert.ok(channelOpenings[j].some(([a,b])=>t-r>a+1&&t+r<b-1));
        assert.ok(Math.abs(u-base)+w<width-.52);
        assert.equal(p.water,water);
        assert.ok(p.y+p.scale*(min.y-.014)>water-.27);
      }
    }
  }
});

test('整圈复核锦鲤头尾的水深、桥墩和岸线，深水不会被误报为悬空',()=>{
  const ground=createBianliangGroundAt(),bounds=riverKoi().boundingBox;
  const school=gardenCarp(ground).concat(poolCarp());
  const {routes,samples,issues}=inspectKoi(ground,school,bounds);
  assert.equal(routes,school.length);
  assert.ok(samples>=routes*64*3);
  assert.deepEqual(issues.slice(0,3),[]);
  const fish=school[0];
  const invalid=[{...fish,y:3},{...fish,y:2.65},{...fish,cx:fish.cx+4}];
  assert.deepEqual(inspectKoi(ground,invalid,bounds).issues.map(a=>a.issue),['above','bed','bank']);
});

test('闭门先停来车，已进门洞的行人和车尾退出前不能落闩',()=>{
  const graph={edges:[{gateIds:['through']}]};
  const g={id:'through',gx:0,gz:0,alongX:true,gateD:13,clearHalf:10.5,
    currentOpen:1,applyOpen(f){this.currentOpen=f;}};
  const wagon={curX:1.75,curZ:-3,halfLen:3.4};
  const walker={curX:7.15,curZ:4,isGraph:true};
  const waiting={curX:-1.75,curZ:18,halfLen:3.4};
  const update=roadGates(graph,[wagon,waiting],[walker],[]);
  update(g,0,0);
  assert.ok(g.roadStop);
  assert.equal(g.currentOpen,1);
  assert.equal(g.crossing.size,2);
  assert.ok(!g.crossing.has(waiting));
  walker.curZ=14;
  wagon.curZ=10;
  update(g,0,0);
  assert.equal(g.currentOpen,1);
  assert.ok(g.crossing.has(wagon));
  wagon.curZ=16;
  update(g,0,0);
  assert.equal(g.currentOpen,0);
  update(g,1,1);
  assert.ok(!g.roadStop);
});
