import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { cityTerrain } from '../src/bianliang/city-terrain.js';
import {ponds,shoreDistance} from '../src/bianliang/lake-shores.js';
import {bankProfile} from '../src/bianliang/lake-grid.js';
import { createBianliangGroundAt } from '../src/bianliang-terrain-water.js';

test('行人和车辙复用格点高度，仍逐点贴合三角网、岸线和水道',()=>{
  const g=createBianliangGroundAt(),h=g.terrainSize/2,n=g.terrainSegs,step=h*2/n;
  function reference(x,z){
    const lake=g.lakeGrid.at(x,z);
    if(lake!=null)return lake;
    if(g.channelMargin(x,z)<0)return -2.8;
    const u=THREE.MathUtils.clamp((x+h)/step,0,n-.001);
    const v=THREE.MathUtils.clamp((z+h)/step,0,n-.001);
    const i=Math.floor(u),j=Math.floor(v);
    const a=u-i,b=v-j,l=i*step-h,t=j*step-h;
    const y00=g(l,t),y10=g(l+step,t),y01=g(l,t+step),y11=g(l+step,t+step);
    if(a+b<=1)return y00+a*(y10-y00)+b*(y01-y00);
    return y11+(1-a)*(y01-y11)+(1-b)*(y10-y11);
  }
  for(const [x,z] of [[0,0],[-h,-h],[h,h],[103,612],[320,-610],[3,370],[-276,-35],[-890,1380],[-1245,46]]){
    for(let i=-45;i<=45;i++)for(let j=0;j<3;j++){
      const a=x+i*2.84,b=z+j*1.8-i*1.392;
      const expected=reference(a,b);
      assert.equal(g.meshGroundAt(a,b),expected);
      assert.equal(g.meshGroundAt(a,b),expected);
    }
  }
});

test('四河驳岸沿石墙收口，水中不露三角土坡，纤道外侧与碰撞高度一致',()=>{
  const g=createBianliangGroundAt(),tint=new THREE.Color();
  const root=cityTerrain(g,new THREE.MeshBasicMaterial(),()=>tint);
  const meshes=root.children;
  assert.ok(root.userData.cuts>1000);
  assert.ok(meshes.length>1);
  assert.equal(new Set(meshes.map(o=>o.geometry.attributes.normal)).size,1);
  const routes=[
    ['汴河',-1850,1950,g.bianRiverCenterZ,g.bianRiverHalfWAt,true],
    ['蔡河',-459,468,()=>860,()=>17.5,true],
    ['蔡河西',890,2095,g.caiWestCenterX,()=>17.5,false],
    ['蔡河东',890,2095,g.caiEastCenterX,()=>17.5,false],
    ['五丈河北',-1839,825,g.wuzhangNorthCenterZ,()=>17.5,true],
    ['五丈河东',881,1900,g.wuzhangEastCenterZ,()=>17.5,true],
    ['金水河',-1840,-880,g.jinshuiWestCenterZ,()=>16.5,true],
  ];
  const ray=new THREE.Raycaster(new THREE.Vector3(0,50,0),new THREE.Vector3(0,-1,0),0,75);
  function sample(x,z) {
    ray.ray.origin.set(x,50,z);
    const hits=ray.intersectObjects(meshes,false);
    assert.ok(hits.length,'地形缺口 '+[x,z]);
    return hits[0].point.y;
  }
  // A shared row of indices joins each side of the map to the outer
  // foothills. Sample both sides away from the cuts through the river.
  ray.ray.origin.y=680;ray.far=720;
  for(let j=-2400;j<=2400;j+=191){
    for(const side of [-1,1])for(const swap of [true,false]){
      const y=[];
      for(const d of [-.013,.013]){
        const r=side*(2800+d);
        ray.ray.origin.set(swap?r:j,680,swap?j:r);
        const hit=ray.intersectObjects(meshes,false)[0];
        assert.ok(hit);
        y.push(hit.point.y);
      }
      assert.ok(Math.abs(y[0]-y[1])<.2,'山地接缝 '+[j,side,swap,y]);
    }
  }
  ray.far=75;
  for(const pond of ponds){
    const [x0,z0,x1,z1]=pond.box;
    let hits=0;
    for(const {x,z} of g.lakeGrid.patches.values()){
      const u=10*x+3.462,v=10*z+6.851;
      if(u<x0||u>x1||v<z0||v>z1||Math.abs(shoreDistance(u,v))>5.92)continue;
      if((hits++%5)===0)assert.ok(Math.abs(sample(u,v)-g.meshGroundAt(u,v))<.0012,pond.name+' '+[u,v]);
    }
    assert.ok(hits>29,pond.name);
  }
  for(const [x,z] of [[-256,-487],[-1710,260],[-1669,422],[263,-464],[804,-1025]]){
    for(const side of [-1,1]){
      let last=0;
      for(let i=0;i<=80;i++){
        const t=bankProfile(x,z,side*i*.1);
        assert.ok(t>=last-1e-10&&t<=1);
        last=t;
      }
      assert.equal(last,1);
    }
  }
  assert.ok(bankProfile(263,-464,.5)<.069);
  assert.ok(bankProfile(-1710,260,-1)>.45);
  // Beside the first berth a 14.7 m render grid used to leave 2 m of air.
  assert.ok(Math.abs(sample(-57.41,418.05)-2.6)<.001);
  for(const [name,min,max,center,half,alongX] of routes){
    for(let u=min;u<max;u+=101.673)for(const sign of [-1,1]){
      for(const d of [-.18,-4,4.72,14.6,19.44]){
        const v=center(u)+(half(u)+d)*sign;
        const x=alongX?u:v,z=alongX?v:u;
        const y=sample(x,z);
        const where=name+' '+[x,z];
        assert.ok(Math.abs(y-g.meshGroundAt(x,z))<.012,where);
        if(d<0)assert.ok(y<-.1,where);
      }
    }
  }
});
