import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {BoxGeometry, InstancedMesh, Matrix4, PerspectiveCamera} from 'three/webgpu';
import {runInNewContext} from 'node:vm';
import {frameStats,surveyFrames} from '../scripts/frame-sampling.mjs';
import {carriageDetail,carriageRanges} from '../src/world/carriage-detail.js';

test('Use wall time for FPS and retain every slow frame in the tail',()=>{
  const times=[...Array(198).fill(20),50,450],raw=times.slice();
  const stats=frameStats(times);
  assert.equal(stats.fps,44.84);
  assert.equal(stats.low1,4);
  assert.equal(stats.duration,4460);
  assert.equal(stats.p99,20);
  assert.equal(stats.over50,1);
  assert.equal(stats.over100,1);
  assert.equal(stats.over250,1);
  assert.equal(stats.longest,450);
  assert.deepEqual(times,raw);
  assert.throws(()=>frameStats([5,0]),RangeError);
  assert.throws(()=>frameStats([]),RangeError);
});

test('转场实测保留慢帧，区分独立穿云绘制与空闲回调',async()=>{
  const info={frame:0,render:{drawCalls:630,triangles:2100000}};
  const game={cloudFrames:0,camera:new PerspectiveCamera(),sim:{state:{player:{position:[0,0,0]}}},
    renderer:{info,domElement:{width:3840,height:2160}},
    getTeleportRitual:()=>({phaseKey:'rainbow',progress:.498})};
  let next;
  const result=runInNewContext('('+surveyFrames.toString()+')({duration:300,destination:"qingxi"})',{
    window:{__game:game},document:{hidden:false,querySelector:()=>({click(){}})},
    innerWidth:3840,innerHeight:2160,devicePixelRatio:1,
    performance,PerformanceObserver:{supportedEntryTypes:[]},
    requestAnimationFrame:callback=>{next=callback;},
  });
  const send=(time,scene,cloud)=>{
    info.frame=scene;
    game.cloudFrames=cloud;
    next(time);
  };
  send(0,1,0);
  send(10,1,0);
  game.camera.rotation.y=.5*Math.PI;
  send(30,2,1);
  info.render.drawCalls=0;
  send(58,3,2);
  send(110,3,2);
  send(143,3,3);
  info.render.drawCalls=630;
  send(300,4,4);
  const {frames}=await result;
  assert.deepEqual(Array.from(frames,f=>f.ms),[30,28,85,157]);
  assert.deepEqual(Array.from(frames,f=>f.draw),[630,0,0,630]);
  assert.equal(frames[2].cloudOnly,true);
  assert.deepEqual(Array.from(frames,f=>f.turnDegrees),[90,0,0,0]);
  assert.equal(frames[1].cloudOnly,true);
  assert.equal(frames[1].tri,0);
});

test('Each carriage has two independent distance levels retaining the wheel mask',()=>{
  const root=new URL('../public/',import.meta.url);
  const manifest=JSON.parse(readFileSync(new URL('assets/carriages/manifest.json',root),'utf8'));
  const packed=readFileSync(new URL(manifest.distanceUrl,root));
  const index=new Uint16Array(packed.buffer,packed.byteOffset,packed.byteLength/2);
  let cursor=0;
  for(const spec of Object.values(manifest.carriages)){
    const raw=readFileSync(new URL(spec.url,root));
    const end=20+raw.readUInt32LE(12);
    const gltf=JSON.parse(raw.subarray(20,end).toString('utf8'));
    const p=gltf.meshes[0].primitives[0];
    const a=gltf.accessors[p.attributes._WHEEL],v=gltf.bufferViews[a.bufferView];
    const mask=new Float32Array(raw.buffer,raw.byteOffset+end+8+v.byteOffset+(a.byteOffset||0),a.count);
    const geo={index:gltf.accessors[p.indices],attributes:{position:gltf.accessors[p.attributes.POSITION]}};
    const levels=carriageRanges(index,spec.distanceRanges,geo);
    for (const [i,level] of levels.entries()){
      assert.equal(spec.distanceRanges[i][0],cursor);
      assert.ok(level.length < geo.index.count*(i===0?.35:.15));
      let wheels=0;
      for (let j=0;j<level.length;j+=3) {
        const tag=mask[level[j]];
        assert.equal(tag,mask[level[j+1]]);
        assert.equal(tag,mask[level[j+2]]);
        if (tag>.5) wheels++;
      }
      assert.ok(wheels>12 && wheels<level.length/3);
      cursor+=level.length;
    }
  }
  assert.equal(cursor,index.length);
});

test('Nearest cart selects one draw range for its entire batch and moves the bounds',()=>{
  const g=new BoxGeometry(2,2,4),src=g.index.array.slice();
  const fixed=g.attributes.position;
  const mesh=new InstancedMesh(g,undefined,2);
  const eye={x:4,y:2,z:0};
  const update=carriageDetail(mesh,[src.slice(0,21),src.slice(0,12)]);
  const place=(x,i=0)=>mesh.setMatrixAt(i,new Matrix4().makeTranslation(x,0,0));
  place(178,1);place(25);
  update(eye);
  assert.deepEqual(g.drawRange,{start:0,count:36});
  assert.ok(mesh.boundingSphere.center.x>95);
  assert.ok(mesh.frustumCulled);
  place(89);
  update(eye);
  assert.deepEqual(g.drawRange,{start:36,count:21});
  place(65);
  update(eye);
  assert.equal(g.drawRange.count,21);
  place(165);
  update(eye);
  assert.deepEqual(g.drawRange,{start:57,count:12});
  assert.ok(mesh.boundingSphere.center.x>160 && mesh.boundingSphere.radius<12);
  place(3,1);
  update(eye);
  assert.equal(g.drawRange.count,36);
  assert.equal(g.attributes.position,fixed);
  assert.deepEqual(g.index.array.slice(0,36),src);
  assert.equal(carriageRanges(src,[[0,6],[93,3]],g),undefined);
});
