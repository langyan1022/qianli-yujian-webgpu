import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {palaceHalls} from '../src/bianliang/palace-halls.js';
import {stairAt} from '../src/bianliang/stone-approach.js';
import {kaibao,tianqing,pagodaLayout,tilePoint} from '../src/bianliang/pagoda-profile.js';
import {raisePagoda} from '../src/bianliang/pagoda-frame.js';
import {pagodaSteps} from '../src/bianliang/pagoda-steps.js';
import {
  resetStairAuditLog,sampleWalkableArchitectureY,treadPatchAt,hitsWalkablePlinthWall,
} from '../src/walkable-surfaces.js';

const {sin,cos,PI}=Math;
const towers=[kaibao,tianqing];
function close(a,b,epsilon=.0001){
  assert.ok(Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<epsilon,a+' != '+b);
}

test('八角十三层与六角九层的每条垂脊收在相邻两坡的交线',()=>{
  assert.deepEqual(towers.map(p=>[p.sides,p.count]),[[8,13],[6,9]]);
  for(const p of towers){
    const {tiers,angle,top}=pagodaLayout(p);
    for(const l of tiers){
      const inner=tilePoint(l,0,0);
      close(l.y+l.eave+inner[1],tiers[l.i+1]?.y??top-p.spire);
      close(inner[2],tiers[l.i+1]?.radius??.22);
      assert.ok(l.spring+l.doorway*.5+.321*l.unit<l.eave-l.bracketH);
      for(let i=0;i<=24;i++){
        const [x,y,z]=tilePoint(l,i/24,1);
        const [a,b,c]=tilePoint(l,i/24,-1);
        close(x,a*cos(angle)+c*sin(angle));
        close(z,c*cos(angle)-a*sin(angle));
        close(y,b);
      }
    }
  }
});

test('塔院的每一级踏步、侧向进院和多边台基边界与实际石面吻合',()=>{
  resetStairAuditLog();
  const root=new T.Group(),colliders=[];
  const palaces=palaceHalls(root,null,colliders);
  const groundAt={meshGroundAt:(x,z)=>5.53+.12*sin(x)+.11*cos(z)};
  const ray=new T.Raycaster();
  for(const p of towers){
    const deck=pagodaSteps({palaces,colliders,groundAt},p);
    deck.updateWorldMatrix(true,true);
    const {stairs}=palaces.landmarks.at(-1).plan;
    assert.equal(stairs.length,p.sides===6?6:5);
    for(const row of stairs){
      const {yaw,ox,oz,w,start,step,n}=row;
      for(let i=0;i<n;i++)for(const u of [-.416*w,0,.416*w]){
        const v=(i+.507)*step;
        const x=p.x+ox+u*cos(yaw)+(start+v)*sin(yaw);
        const z=p.z+oz-u*sin(yaw)+(start+v)*cos(yaw);
        const y=p.viewing+stairAt(row,v);
        close(sampleWalkableArchitectureY(x,z),y);
        close(treadPatchAt(x,y,z)?.(x,z),y);
        assert.ok(!hitsWalkablePlinthWall(x,z,y,.42));
        ray.set(new T.Vector3(x,y+.276,z),new T.Vector3(0,-1,0));
        close(ray.intersectObject(deck,false)[0]?.point.y,y);
      }
    }
    // Distinguish the face normals of a hexagon from those of an octagon.
    for(let j=0;j<p.sides;j++){
      const t=j*2*PI/p.sides;
      for(const sign of [-1,1]){
        const d=p.apron+sign*.05;
        const x=p.x+d*sin(t)+cos(t)*4.26,z=p.z+d*cos(t)-sin(t)*4.26;
        close(sampleWalkableArchitectureY(x,z),p.viewing+(sign<0?p.lift:0));
      }
    }
  }
});

test('砖拱可进入，塔心及外墙保持封闭，风铎实例数量与檐角相同',()=>{
  const root=new T.Group(),colliders=[];
  const palaces=palaceHalls(root,null,colliders);
  const towersNear=towers.map(p=>raisePagoda({palaces,colliders},p));
  palaces.finish();
  root.updateMatrixWorld(true);
  const bells=palaces.details.batches.find(b=>b.key==='windBell').mesh;
  assert.equal(bells.instanceMatrix.count,8*13+6*9);
  for(const [i,p] of towers.entries()){
    const mesh=towersNear[i],skin=mesh.getObjectByName(p.id+'-votive-bricks');
    assert.ok(skin.material.normalMap&&skin.material.map);
    const origin=new T.Vector3(p.x,p.viewing+p.lift+1.67,p.z+p.radius+1.497);
    const ray=new T.Raycaster(origin,new T.Vector3(0,0,-1));
    const first=()=>ray.intersectObject(skin,false)[0]?.distance;
    assert.ok(first()>p.radius+2);
    ray.ray.origin.x+=p.firstDoor*.5+.247;
    close(first(),1.497);
    ray.ray.origin.x=p.x;
    ray.ray.origin.y=p.viewing+p.lift+4.96;
    close(first(),1.497);
    palaces.update({x:p.x,z:p.z},0);
    const near=mesh.geometry;
    palaces.update({x:p.x+602,z:p.z},0);
    assert.ok(!skin.visible&&mesh.geometry.index.count<near.index.count*.33);
    palaces.update({x:p.x,z:p.z},0);
    assert.ok(skin.visible&&mesh.geometry===near);
    assert.equal(bells.count,p.sides*p.count);
  }
});
