import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PlaneGeometry} from 'three/webgpu';
import {buildTerrainLevels, prepareTerrainLevels, terrainLocks} from '../src/world/terrain-levels.js';
import {applyTerrainLevels, selectTerrainLevel, createTerrainLOD} from '../src/world/terrain-lod.js';

function grid() {
  const g = new PlaneGeometry(800, 400, 128, 64).rotateX(-Math.PI/2);
  const p = g.attributes.position;
  for (let i=0; i<p.count; i++) {
    p.setY(i, Math.max(.2, 3 + .02*p.getZ(i) + .25*Math.sin(.08*p.getX(i))));
  }
  return g;
}

function perimeter(indices) {
  const edges = new Set();
  for (let i = 0; i < indices.length; i += 3) {
    for (let j=0; j<3; j++) {
      const a = indices[i+j], b = indices[i+(j+1)%3];
      const edge = Math.min(a,b)*65536 + Math.max(a,b);
      if (!edges.delete(edge)) edges.add(edge);
    }
  }
  return edges;
}

test('不同精度的地块保持同一圈边界，水线顶点与高度网格不丢失', async () => {
  await prepareTerrainLevels();
  const g = grid(), p = g.attributes.position;
  const parts = buildTerrainLevels(p.array, g.index.array, 200);
  assert.equal(parts.length, 8);
  let total = 0;
  for (const {levels:[fine, mid, far]} of parts) {
    const border = perimeter(fine);
    assert.deepEqual(perimeter(mid), border);
    assert.deepEqual(perimeter(far), border);
    const keep = new Set(far);
    for (const vertex of fine) if (p.getY(vertex) <= .36) assert.ok(keep.has(vertex));
    total += far.length;
  }
  assert.ok(total < g.index.count*.51);
});

test('远处换用简化索引，近处恢复全部三角面。停留与调头不会反复上传', async () => {
  await prepareTerrainLevels();
  const g = grid();
  const coords = g.attributes.position.array.slice();
  const original = g.index.array.slice();
  const parts = buildTerrainLevels(coords, original, 200);
  assert.equal(applyTerrainLevels(g, parts, 2300, 1300), true);
  assert.ok(g.drawRange.count < original.length*.51);
  const v = g.index.version;
  assert.equal(applyTerrainLevels(g, parts, 2350, 1250), false);
  assert.equal(g.index.version, v);
  assert.equal(applyTerrainLevels(g, parts, 0, 0), true);
  assert.deepEqual(g.attributes.position.array, coords);
  assert.equal(g.drawRange.count, original.length);
  const faces = a => Array.from({length: a.length/3}, (_,i)=>a.slice(i*3,i*3+3).join(',')).sort();
  assert.deepEqual(faces(g.index.array),faces(original));
});

test('按距离区间保留上一档，跨过阈值才更换地形', () => {
  const patch = { minX: 10, maxX: 110, minZ: -25, maxZ: 25, level: 0 };
  for (const [d, expected] of [[300,0],[350,1],[320,1],[1100,2],[970,2],[900,1],[240,0]]) {
    patch.level = selectTerrainLevel(patch, 110+d, 0);
    assert.equal(patch.level,expected);
  }
});

test('共用高程网格时只传输一次顶点，收回后丢弃延迟到达的结果',t=>{
  const requests=[];
  let worker;
  const saved=globalThis.Worker;
  t.after(()=>{
    if(saved===undefined)delete globalThis.Worker;
    else globalThis.Worker=saved;
  });
  globalThis.Worker=class {
    constructor(){worker=this;}
    postMessage(message,transfer){
      requests.push(structuredClone(message,{transfer}));
    }
    terminate(){this.closed=true;}
  };
  const a=grid(),b=grid(),c=grid();
  b.setAttribute('position',a.attributes.position);
  const meshes=[a,b,c].map(geometry=>({geometry}));
  const tracker=createTerrainLOD(meshes,{protectedHalf:127});
  assert.equal(requests.length,1);
  function finish(id){
    const input=requests[id].indices;
    worker.onmessage({data:{id,parts:[{minX:0,maxX:800,minZ:0,maxZ:800,levels:[input,input,input]}]}});
  }
  tracker.update(44,300);
  finish(0);
  assert.equal(requests[1].positions,null);
  assert.equal(requests[1].protectedHalf,127);
  finish(1);
  assert.deepEqual(requests[0].positions,a.attributes.position.array);
  assert.deepEqual(requests[2].positions,c.attributes.position.array);
  tracker.dispose();
  finish(2);
  assert.equal(worker.closed,true);
  assert.equal(tracker.stats.ready,2);
});

test('外城远景简化不会移动内城网格或裁掉驳岸干侧，变焦可单独恢复原地面',async()=>{
  await prepareTerrainLevels();
  const g=grid(),p=g.attributes.position;
  const locked=terrainLocks(p.array,107);
  const parts=buildTerrainLevels(p.array,g.index.array,100,107,locked);
  let less=0;
  for(const part of parts){
    const [full,,far]=part.levels;
    const keep=new Set(far);
    less+=full.length-far.length;
    assert.deepEqual(perimeter(full),perimeter(far));
    for(let i=0;i<full.length;i+=3){
      const face=[full[i],full[i+1],full[i+2]];
      if(face.some(v=>p.getY(v)<=.36))assert.ok(face.every(v=>keep.has(v)));
      for(const v of face)if(Math.max(Math.abs(p.getX(v)),Math.abs(p.getZ(v)))<=107)assert.ok(keep.has(v));
    }
  }
  assert.ok(less>0);
  applyTerrainLevels(g,parts,1300,0);
  assert.ok(g.drawRange.count<g.index.count);
  applyTerrainLevels(g,parts,1300,0,7);
  assert.equal(g.drawRange.count,g.index.count);
});
