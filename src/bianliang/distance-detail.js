import {BufferGeometry,BufferAttribute,InterleavedBuffer,InterleavedBufferAttribute,StaticDrawUsage} from 'three/webgpu';
import {wallRuns} from './wall-runs.js';
import {partEnds} from '../world/architectural-mesh.js';

// Projected size at a 62 degree vertical field of view. Keep all the
// original near-view thresholds. At distance, take account of the second
// largest dimension too: a pinstripe and a square tile read differently.
const limit=[.051,.087,.132,.176,.372,.53,.732,.94,1.17,1.43,1.78,2.18,2.61,3.27];
const range=[54,82,124,166,323,426,548,694,843,1039,1281,1569,1886,2290];

function size(xyz,start,end){
  let ax=Infinity,ay=Infinity,az=Infinity,bx=-Infinity,by=-Infinity,bz=-Infinity;
  for(let k=start;k<end;k+=3){
    const x=xyz[k],y=xyz[k+1],z=xyz[k+2];
    ax=Math.min(ax,x);ay=Math.min(ay,y);az=Math.min(az,z);
    bx=Math.max(bx,x);by=Math.max(by,y);bz=Math.max(bz,z);
  }
  const x=bx-ax,y=by-ay,z=bz-az;
  const length=Math.max(x,y,z);
  if(length<=.372)return length;
  const width=x+y+z-length-Math.min(x,y,z);
  // Never classify a long ridge as a speck just because it's narrow.
  return Math.max(.373,.34*length,Math.sqrt(length*width));
}

// Count triangles by complete original component, never by individual
// faces. Reorder the one opaque index buffer once, keeping every original
// vertex and every triangle in the close-up. No new GPU buffers per LOD.
export function distanceIndex(geometry){
  const parts=partEnds.get(geometry);
  const {index,drawRange}=geometry;
  if(!parts||!index||index.count<960||drawRange.start!==0||Number.isFinite(drawRange.count))return;
  if(parts.at(-1)!==index.count)return;
  const coords=geometry.attributes.position.array;
  const count=limit.length;
  const classes=new Uint8Array(parts.length/2);
  const offsets=new Uint32Array(count+1);
  let pos=0,last=0;
  for(let i=0;i<parts.length;i+=2){
    const extent=size(coords,pos,parts[i]);
    let grade=0;
    while(grade<count&&extent>limit[grade])grade++;
    classes[i/2]=grade;
    offsets[grade]+=parts[i+1]-last;
    pos=parts[i];last=parts[i+1];
  }
  if(offsets[count]>index.count*.916)return;
  const end=new Uint32Array(count);
  let written=0;
  for(let j=count;j>=0;j--){
    const n=offsets[j];
    offsets[j]=written;
    if(j<count)end[j]=written;
    written+=n;
  }
  const src=index.array,copy=src.slice();
  last=0;
  for(let i=0;i<parts.length;i+=2){
    const tag=classes[i/2],next=parts[i+1];
    src.set(copy.subarray(last,next),offsets[tag]);
    offsets[tag]+=next-last;
    last=next;
  }
  index.needsUpdate=true;
  partEnds.delete(geometry);
  return function visibleIndices(metres){
    let i=count-1;
    while(i>=0&&metres<range[i])i--;
    return i<0?index.count:end[i];
  };
}

// A shorter draw range alone still uploads every hidden column, bracket
// and rail. Remap a prefix of whole components once, with identical vertex
// values and triangle order. The close view and physical mesh stay intact.
function distantCopy(g,choose){
  const vertices=g.attributes.position.count;
  if(vertices<1536 || g.groups.length || !g.attributes.finishId)return;
  const attrs=Object.entries(g.attributes);
  if(attrs.some(([,a])=>!a.isBufferAttribute||a.isInstancedBufferAttribute||a.count!==vertices))return;
  let n;
  for(let i=4;i<range.length;i++){
    const k=choose(range[i]);
    if(!k)break;
    if(k<=g.index.count*.425){n=k;break;}
  }
  if(!n)return;
  const src=g.index.array;
  const remap=new Uint32Array(vertices);
  const reverse=new Uint32Array(Math.min(vertices,n));
  let count=0;
  for(let i=0;i<n;i++){
    const v=src[i];
    if(!remap[v]){
      reverse[count]=v;
      remap[v]=++count;
    }
  }
  if(count>vertices*.54)return;
  const ids=count>=65535?new Uint32Array(n):new Uint16Array(n);
  for(let i=0;i<n;i++)ids[i]=remap[src[i]]-1;
  const far=new BufferGeometry();
  far.setIndex(new BufferAttribute(ids,1));
  for(const [name,a] of attrs){
    const {array,itemSize:w,normalized}=a;
    const data=new array.constructor(count*w);
    for(let i=0;i<count;i++){
      const j=reverse[i]*w;
      for(let c=0;c<w;c++)data[i*w+c]=array[j+c];
    }
    far.setAttribute(name,new BufferAttribute(data,w,normalized));
  }
  far.boundingBox=g.boundingBox?.clone()??null;
  far.boundingSphere=g.boundingSphere?.clone()??null;
  return far;
}

// Keep full-precision metre UVs and material codes. Native half floats
// can share a second aligned stream for the unit normals and linear tint.
function packFinish(g,compact){
  const keys=['normal','color','uv','finishId'];
  const {position}=g.attributes, widths=[3,3,2,1];
  if(!position||keys.some((name,i)=>{
    const a=g.attributes[name];
    return a?.itemSize!==widths[i]||a.isInterleavedBufferAttribute||a.isInstancedBufferAttribute||
      a.usage!==StaticDrawUsage||a.normalized||a.count!==position.count||!(a.array instanceof Float32Array);
  }))return;
  function pack(start,end,stride,Type){
    const values=new Type(position.count*stride);
    const buffer=new InterleavedBuffer(values,stride);
    let offset=0;
    for(let k=start;k<end;k++){
      const key=keys[k],{array,itemSize:w}=g.attributes[key];
      for(let src=0,dst=offset;src<array.length;src+=w,dst+=stride){
        for(let j=0;j<w;j++)values[dst+j]=array[src+j];
      }
      g.setAttribute(key,new InterleavedBufferAttribute(buffer,w,offset));
      // Each float16x3 input occupies a float16x4 slot on WebGPU.
      offset+=Type.BYTES_PER_ELEMENT===2?4:w;
    }
  }
  if(compact&&globalThis.Float16Array){
    pack(0,2,8,globalThis.Float16Array);
    pack(2,4,3,Float32Array);
  }else pack(0,4,9,Float32Array);
}

// Some roofs and arcades still retain most of their vertices at long
// range. Let their builders reuse the exact plan, with a lighter profile
// for the skyline. Never put a second set of colliders into the world.
const silhouettes=new WeakMap();
// Skip detail placement when reusing a building plan for its skyline.
export const distantDetails=Object.freeze({add(){},face(){}});
export function skyline(geometry,reach,build){
  silhouettes.set(geometry,{reach,build});
}

export function distanceDetail(fixed,{pack=false,compact=false}={}){
  const targets=[],changed=[];
  const references=new Map();
  for(const {m} of fixed)references.set(m.geometry,1+(references.get(m.geometry)??0));
  for(const {m,box} of fixed){
    if(references.get(m.geometry)!==1||m.material?.transparent)continue;
    const g=m.geometry,staticFrame=partEnds.has(g);
    const choose=distanceIndex(g);
    const shell=silhouettes.get(g);
    const far=shell?shell.build():choose&&distantCopy(g,choose);
    if(shell)partEnds.delete(far);
    if(pack&&staticFrame&&!m.isSkinnedMesh&&!m.morphTargetInfluences){
      packFinish(g,compact);
      if(far&&!shell)packFinish(far,compact);
    }
    if(choose||shell)targets.push({mesh:m,geometry:g,far,box,choose,reach:shell?.reach,scale:m.matrixWorld.getMaxScaleOnAxis()});
  }
  const walls=wallRuns(targets);
  if(pack){
    for(const target of targets)if(target.reach)packFinish(target.far,compact);
    for(const {m} of walls.runs)packFinish(m.geometry,compact);
  }
  function apply(camera,skip,combine=true){
    const zoom=Math.max(.067,camera.projectionMatrix.elements[5]/1.664);
    for(const target of targets){
      const {mesh,box,geometry,far,choose,scale}=target;
      if(!mesh.visible||mesh.geometry!==geometry||!(mesh.layers.mask&1))continue;
      const distance=box.distanceToPoint(camera.position)/(zoom*scale);
      if(target.reach!==undefined){
        if(distance>=target.reach){
          mesh.geometry=far;
          changed.push(target);
          continue;
        }
        if(!choose)continue;
      }
      const n=choose(distance);
      if(n===geometry.index.count)continue;
      if(!n){skip(mesh);continue;}
      if(target.reach===undefined&&far&&n<=far.index.count)mesh.geometry=far;
      mesh.geometry.setDrawRange(0,n);
      changed.push(target);
    }
    if(combine)walls.combine(skip);
    return changed.length;
  }
  function restore(){
    walls.restore();
    for(const {mesh,geometry} of changed){
      mesh.geometry.setDrawRange(0,Infinity);
      mesh.geometry=geometry;
    }
    changed.length=0;
  }
  function dispose(){
    restore();
    walls.dispose();
    for(const {far} of targets)far?.dispose();
    targets.length=0;
  }
  return {apply,restore,dispose,runs:walls.runs};
}
