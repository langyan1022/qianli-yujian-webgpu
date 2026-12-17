import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {stoneSpanGeometry} from '../src/bianliang/canal-bridges.js';
import {lakeCrossings,lakeBridgeYAt} from '../src/bianliang/lake-walks.js';
import {stoneDeck} from '../src/bianliang/creek-crossings.js';
import {gardenPaths,byGardenPath} from '../src/bianliang/garden-paths.js';
import {gardenPaving} from '../src/bianliang/garden-paving.js';
import {gardenHills,byHillSteps,mountainRise} from '../src/bianliang/garden-hills.js';
import {hillStairs,stepAt} from '../src/bianliang/garden-stairs.js';
import {spillwayGeometry} from '../src/bianliang/garden-sluice.js';
import {rushGeometry} from '../src/bianliang/garden-reeds.js';
import {gardenStone} from '../src/bianliang/garden-stone.js';
import {createBianliangGroundAt} from '../src/bianliang-terrain-water.js';
import {waterHabitat} from '../src/bianliang/water-habitat.js';
import {fishPose} from '../src/world/fishing-egrets.js';

const ground=createBianliangGroundAt();
const face=new T.MeshBasicMaterial({side:T.DoubleSide});
const ray=new T.Raycaster(new T.Vector3(),new T.Vector3(0,-1,0));

test('八道苑桥的二十六孔石拱逐段衔接，桥冠、坡脚和两侧桥面符合地面采样',()=>{
  let count=0;
  for(const b of lakeCrossings){
    let last=b.y0;
    for(const p of b.spans){
      assert.ok(Math.abs(last-stoneDeck(p,-p.half))<1e-6);
      last=stoneDeck(p,p.half);
      const span=new T.Mesh(stoneSpanGeometry(p),face);
      for(let j=-20;j<=20;j++){
        const u=p.half*j/20,y=stoneDeck(p,u);
        const x=p.x+(p.alongZ?0:u),z=p.z+(p.alongZ?u:0);
        assert.ok(Math.abs(y-lakeBridgeYAt(x,z))<1e-6,b.name+' '+[x,z]);
        ray.ray.origin.set(u*.99999,10,j%2?.871:-1.061);
        const hits=ray.intersectObject(span);
        assert.ok(hits.length>1&&Math.abs(y-hits[0].point.y)<.00012,b.name+' '+u);
        if(!j)assert.ok(hits.at(-1).point.y>1.5);
      }
      span.geometry.dispose();
      count++;
    }
    assert.ok(Math.abs(last-b.y1)<1e-6);
  }
  assert.equal(count,26);
});

test('登山道每个踏面按渲染网格取高，地表不穿石阶，园路与叠石范围互斥',()=>{
  for(const h of gardenHills){
    assert.ok(Math.abs(mountainRise(h.x,h.z)-h.height)<.0001);
    const stairs=new T.Mesh(hillStairs(h).geometry,face);
    for(const f of h.flights){
      assert.ok(f.riser<=.157&&f.tread>.21);
      for(let i=0;i<=f.steps;i++){
        const v=(i+.5)*f.tread,y=stepAt(f,v);
        const x=f.u+v*f.ux,z=f.v+v*f.uz;
        assert.ok(byHillSteps(x,z,0));
        ray.ray.origin.set(x-h.x,y+.22,z-h.z);
        const step=ray.intersectObject(stairs)[0];
        assert.ok(step&&Math.abs(step.point.y-y)<.0002,h.name+' '+[x,z,y]);
        assert.ok(ground.meshGroundAt(x,z)<y+.001);
      }
    }
    stairs.geometry.dispose();
  }
  for(const p of gardenPaths){
    for(const side of [-.257,0,.257]){
      let last;
      for(const q of p.points){
        const x=q.x+side*q.nx*q.w,z=q.z+side*q.nz*q.w;
        assert.ok(byGardenPath(x,z));
        const y=ground.meshGroundAt(x,z);
        assert.ok(Math.abs(y-(last??y))<.187,p.name+' '+[x,z,y,last]);
        last=y;
      }
    }
  }
});

test('路口接到桥台，石径坡面中线和左右脚下不露草',()=>{
  const group=gardenPaving(new T.Group(),ground);
  group.updateMatrixWorld(true);
  function paved(x,z){
    // Avoid flagstone joints without masking holes wider than a shoe.
    for(const [u,v] of [[0,0],[.035,-.021],[-.026,.044],[.043,.022],[-.052,-.034]]){
      ray.ray.origin.set(x+u,9,z+v);
      const [hit]=ray.intersectObjects(group.children,false);
      if(hit&&hit.point.y>ground.meshGroundAt(x+u,z+v)+.002)return true;
    }
    return false;
  }
  for(const {points,name} of gardenPaths)for(let i=1;i<points.length;i++){
    const p=points[i-1],q=points[i];
    for(const s of [-.33,0,.33]){
      const x=(p.x+q.x+s*(p.w*p.nx+q.w*q.nx))*.5;
      const z=(p.z+q.z+s*(p.w*p.nz+q.w*q.nz))*.5;
      assert.ok(paved(x,z),name+' '+[x,z]);
    }
  }
  for(const m of group.children)m.geometry.dispose();
  group.children[0].material.dispose();
});

test('水闸三道落水越过堰唇，随落差加速并落入池面，苇丛与太湖石的法线无缺失',()=>{
  const g=spillwayGeometry();
  const {position:p,uv}=g.attributes;
  let ends=0,submerged=false;
  for(let i=0;i<p.count;i++){
    const t=uv.getX(i);
    if(t<=0){submerged=false;continue;}
    assert.ok(Math.abs(3.681-4.905*t*t-p.getY(i))<.024);
    if(uv.getY(i)===0&&p.getY(i)<0&&!submerged){submerged=true;ends++;}
  }
  assert.equal(ends,3);
  const near=rushGeometry(118),far=rushGeometry(118,true);
  assert.ok(near.index.count>far.index.count);
  for(const mesh of [near,far,gardenStone('bank'),gardenStone('ridge'),gardenStone('scholar')]){
    const {position,normal,color}=mesh.attributes;
    assert.equal(position.count,color.count);
    assert.equal(position.count,normal.count);
    assert.ok(position.array.every(Number.isFinite)&&normal.array.every(Number.isFinite));
    mesh.computeBoundingBox();
    assert.ok(mesh.boundingBox.max.y>0);
  }
});

test('白鹭双足沿湖滩着地，伸颈时喙尖刚刚入水，直岸只有游鸭',()=>{
  const {waders,sites}=waterHabitat(ground,ground.meshGroundAt);
  assert.equal(new Set(waders.map(p=>p.pond)).size,6);
  assert.ok(sites.some(p=>p.name==='bian')&&waders.length>65);
  const pose=Array.from({length:4},()=>new T.Matrix4());
  for(const b of waders){
    const {x,y,z,size,yaw}=b;
    for(const s of [-1,1]){
      const u=x+s*.043*size*Math.cos(yaw),v=z-s*.043*size*Math.sin(yaw);
      assert.ok(Math.abs(ground.meshGroundAt(u,v)-y)<.01);
    }
    const tip=new T.Vector3();
    for(const reach of [0,1]){
      fishPose(b,.2,pose,reach);
      tip.set(0,-.026,.224).applyMatrix4(pose[3]);
      if(reach)assert.ok(tip.y<-.012&&tip.y>-.043);
      else assert.ok(tip.y>.25);
      assert.ok(ground.meshGroundAt(tip.x,tip.z)<tip.y);
    }
  }
});
