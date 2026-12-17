// node tools/measure-dance.mjs [samples per beat]
// Sample every variant in its own stage coordinates. A radial ray through
// each boot and trouser vertex must leave the skirt beyond that point.
// Open space under the cut hem is allowed.
import * as T from 'three/webgpu';
import assert from 'node:assert/strict';
import {loadRig} from './measure-rig.mjs';
import {indoorActor} from '../src/bianliang/indoor-cast.js';
import {dancePose,beatSeconds} from '../src/bianliang/water-dance.js';
import {outsideDance,danceCostumes} from '../src/bianliang/silk-troupe.js';

const samples=Number(process.argv[2]??7);
assert.ok(Number.isInteger(samples)&&samples>0);
const point=new T.Vector3(),ray=new T.Ray(),contact=new T.Vector3();

function garments(g){
  const a=g.attributes.position,groups=Array.from({length:a.count},(_,i)=>i);
  function parent(i){
    if(groups[i]!==i)groups[i]=parent(groups[i]);
    return groups[i];
  }
  const index=g.index.array;
  for(let j=0;j<index.length;j+=3){
    const head=parent(index[j]);
    groups[parent(index[j+1])]=head;
    groups[parent(index[j+2])]=head;
  }
  // Weld UV seams for membership only. Keep the actual decoded vertices.
  const at=new Map();
  for(let j=0;j<a.count;j++){
    const key=point.fromBufferAttribute(a,j).toArray().map(n=>n.toFixed(4)).join(',');
    if(at.has(key))groups[parent(j)]=parent(at.get(key));
    at.set(key,j);
  }
  const pieces=new Map();
  for(let j=0;j<a.count;j++){
    const id=parent(j);
    if(!pieces.has(id))pieces.set(id,{id,lo:Infinity,hi:-Infinity,r:0,verts:[]});
    const p=pieces.get(id);
    p.verts.push(j);
    p.lo=Math.min(p.lo,a.getY(j));
    p.hi=Math.max(p.hi,a.getY(j));
    p.r=Math.max(p.r,Math.hypot(a.getX(j),a.getZ(j)));
  }
  const all=[...pieces.values()];
  const panels=all.filter(p=>p.lo<.11&&p.hi>.8&&p.r>.26);
  assert.equal(panels.length,1);
  const panel=panels[0];
  const inner=all.filter(p=>p!==panel&&p.lo<.22&&p.hi<.97).flatMap(p=>p.verts);
  assert.ok(inner.length>1500&&panel.verts.length>1400);
  const verts=Array(a.count),faces=[];
  for(const j of panel.verts)verts[j]=new T.Vector3();
  for(let j=0;j<index.length;j+=3){
    if(!verts[index[j]])continue;
    faces.push([verts[index[j]],verts[index[j+1]],verts[index[j+2]]]);
  }
  return {verts,faces,panel,inner};
}

async function measure(spec){
  const role=danceCostumes[spec.index];
  const url=new URL('../public/assets/humans/music/song-'+role+'.glb',import.meta.url);
  const actor=indoorActor(0,role,await loadRig(url),new T.Group(),{name:role});
  const skin=actor.skin,m=new T.Matrix4();
  const {verts,faces,panel,inner}=garments(skin.geometry);
  const bins=Array.from({length:120},()=>[]);
  let floor=Infinity,hits=0,checks=0,worst=0;
  for(let i=0;i<=32*samples;i++){
    dancePose(actor,i/samples*beatSeconds,spec);
    actor.actor.updateMatrixWorld(true);
    m.copy(actor.actor.matrixWorld).invert().multiply(skin.matrixWorld);
    for(const j of panel.verts){
      skin.getVertexPosition(j,verts[j]).applyMatrix4(m);
      floor=Math.min(floor,verts[j].y);
    }
    for(const bin of bins)bin.length=0;
    for(const tr of faces){
      const [a,b,c]=tr;
      const low=Math.floor(Math.min(a.y,b.y,c.y)*100);
      const high=Math.floor(Math.max(a.y,b.y,c.y)*100);
      for(let h=Math.max(0,low);h<=high;h++)bins[h].push(tr);
    }
    for(const j of inner){
      skin.getVertexPosition(j,point).applyMatrix4(m);
      const {x,y,z}=point;
      assert.ok(y>-.001,'shoe below stage');
      if(y>.758||y<.03)continue;
      const radius=Math.hypot(x,z);
      ray.origin.set(0,y,0);
      ray.direction.set(x/radius,0,z/radius);
      let exit=0;
      for(const [a,b,c] of bins[Math.floor(y*100)]){
        if(ray.intersectTriangle(a,b,c,false,contact))
          exit=Math.max(exit,Math.hypot(contact.x,contact.z));
      }
      if(exit===0)continue;
      checks++;
      if(radius>exit+.0001){
        hits++;
        worst=Math.max(worst,radius-exit);
      }
    }
  }
  console.log(role,{frames:32*samples+1,checks,hits,hemCm:+(floor*100).toFixed(2),protrusionMm:+(worst*1000).toFixed(3)});
  assert.ok(checks>32*samples*850);
  assert.ok(floor>.025);
  assert.equal(hits,0);
}

for(const spec of outsideDance)await measure(spec);
