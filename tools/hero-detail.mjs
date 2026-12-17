// Append two camera-distance index buffers to Blender's skinned GLB.
// Keep its positions, bone weights, 4K maps and animations untouched.
import { readFileSync, writeFileSync } from 'node:fs';
import { MeshoptSimplifier as simplify } from 'three/addons/libs/meshopt_simplifier.module.js';

const [input, output] = process.argv.slice(2);
if (!input || !output) throw new Error('Usage: node tools/hero-detail.mjs rigged.glb output.glb');
const glb = readFileSync(input);
const end = 20 + glb.readUInt32LE(12);
const doc = JSON.parse(glb.subarray(20, end).toString());
const bin = glb.subarray(end + 8);
const primitive = doc.meshes[0].primitives[0];
function read(index, Type, width, componentType) {
  const a = doc.accessors[index], view = doc.bufferViews[a.bufferView];
  if (a.componentType !== componentType || view.byteStride || a.sparse) throw new Error('Unexpected Blender layout');
  return new Type(bin.buffer, bin.byteOffset + (view.byteOffset || 0) + (a.byteOffset || 0), a.count * width);
}
// The skin atlas has dark gutters. Sample just inside the UV islands so
// bilinear filtering doesn't draw a line down the chin, nose and neck.
// Limit each shift to preserve winding and leave small triangles usable.
function insetSkinUV(p, uv, tris, pixels = 1.5) {
  const count=p.length/3, edges=new Map(), move=new Map();
  function skin(i) {
    const x=Math.abs(p[3*i]),y=p[3*i+1],z=p[3*i+2];
    return x<.072 && y>1.332 && y<1.67 && z>(y>1.49 ? .072 : .023);
  }
  const faces=[];
  for (let j=0;j<tris.length;j+=3) {
    if (!skin(tris[j])&&!skin(tris[j+1])&&!skin(tris[j+2])) continue;
    faces.push(j);
    for (let k=0;k<3;k++) {
      const a=tris[j+k],b=tris[j+(k+1)%3],c=tris[j+(k+2)%3];
      const key=Math.min(a,b)*count+Math.max(a,b);
      if(!edges.delete(key)) edges.set(key,[a,b,c]);
    }
  }
  const area=(buf,a,b,c)=>(buf[2*b]-buf[2*a])*(buf[2*c+1]-buf[2*a+1])-(buf[2*b+1]-buf[2*a+1])*(buf[2*c]-buf[2*a]);
  for(const [a,b,c] of edges.values()){
    const dx=uv[2*b]-uv[2*a],dy=uv[2*b+1]-uv[2*a+1];
    const s=Math.sign(area(uv,a,b,c))/(Math.hypot(dx,dy)||1);
    for(const i of [a,b]){
      if(!skin(i))continue;
      const d=move.get(i)||[0,0];d[0]-=s*dy;d[1]+=s*dx;move.set(i,d);
    }
  }
  const orig=uv.slice();
  for(const [i,[dx,dy]] of move){
    const factor=pixels/4096/Math.max(1,Math.hypot(dx,dy));
    uv[2*i]+=factor*dx;uv[2*i+1]+=factor*dy;
  }
  for(let pass=0;pass<16;pass++){
    let adjusted=0;
    for (const j of faces){
      const a=tris[j],b=tris[j+1],c=tris[j+2];
      if(area(uv,a,b,c)/area(orig,a,b,c)>.22) continue;
      for(const i of [a,b,c]) for(const k of [i*2,i*2+1]) uv[k]=(uv[k]+orig[k])/2;
      adjusted++;
    }
    if(!adjusted) return;
    if(pass===15) throw new Error("Unresolved UV fold");
  }
}

const positions = read(primitive.attributes.POSITION, Float32Array, 3, 5126);
const normals = read(primitive.attributes.NORMAL, Float32Array, 3, 5126);
const original = read(primitive.indices, Uint32Array, 1, 5125);
if (original.length !== 434388 * 3 || bin.length % 4) throw new Error('Use rig-hero-glb.py --restore-hd first');
insetSkinUV(positions, read(primitive.attributes.TEXCOORD_0, Float32Array, 2, 5126), original);
await simplify.ready;
const locked = new Uint8Array(positions.length / 3);
for (let i = 0; i < locked.length; ++i) {
  const x = positions[3*i], y = positions[3*i+1], z = positions[3*i+2];
  // Preserve every facial sample even in the follow camera. Leave the
  // movable silhouette of the ponytail out of the protected face region.
  if (y > 1.48 && y < 1.69 && z > .072 && Math.abs(x) < .073) locked[i] = 1;
}
const chunks = [bin];
function level(from, target, limit) {
  const [indices, error] = simplify.simplifyWithAttributes(from, positions, 3,
    normals, 3, [.0005,.0005,.0005], locked, target * 3, limit, ['LockBorder', 'ErrorAbsolute']);
  const buffer = doc.buffers[0], byteLength = indices.byteLength;
  const bufferView = doc.bufferViews.push({ buffer:0, byteOffset:buffer.byteLength, byteLength, target:34963 }) - 1;
  buffer.byteLength += byteLength;
  chunks.push(Buffer.from(indices.buffer, indices.byteOffset, indices.byteLength));
  const id = doc.accessors.push({ bufferView, type:'SCALAR', componentType:5125, count:indices.length }) - 1;
  console.log(indices.length / 3, 'tris, estimated error', (error * 1000).toFixed(3), 'mm');
  return { id, indices };
}
const follow = level(original, 130000, .002);
locked.fill(0);
const distant = level(follow.indices, 58000, .005);
doc.extras = { ...doc.extras, heroLevels: [follow.id, distant.id] };
const json = Buffer.from(JSON.stringify(doc));
const padded = Buffer.alloc(Math.ceil(json.length / 4) * 4, 32);
json.copy(padded);
const header = Buffer.from(glb.subarray(0, 20));
const data = Buffer.from(glb.subarray(end, end + 8));
header.writeUInt32LE(28 + padded.length + doc.buffers[0].byteLength, 8);
header.writeUInt32LE(padded.length, 12);
data.writeUInt32LE(doc.buffers[0].byteLength, 0);
writeFileSync(output, Buffer.concat([header, padded, data, ...chunks]));
