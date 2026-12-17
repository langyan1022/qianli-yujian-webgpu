// Add an intermediate camera range and a silhouette for sun shadows to the
// original Blender rig. Keep all positions, coat colours and skin weights.
import { readFileSync, writeFileSync } from 'node:fs';
import { MeshoptSimplifier as simplify } from 'three/addons/libs/meshopt_simplifier.module.js';

const [input, output] = process.argv.slice(2);
if (!input || !output) throw new Error('Usage: node tools/horse-detail.mjs rigged.glb output.glb');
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
if (doc.extras?.horseLevels || doc.extras?.herdLevels) throw new Error('Use the Blender export as input.');
const chunks = [bin];
const positions = read(primitive.attributes.POSITION, Float32Array, 3, 5126);
const normals = read(primitive.attributes.NORMAL, Float32Array, 3, 5126);
const original = read(primitive.indices, Uint16Array, 1, 5123);
const locked = new Uint8Array(positions.length / 3);
await simplify.ready;
// Preserve contact with the ground and sharply articulated hoof rims.
for (let i = 0; i < locked.length; ++i) {
  if (positions[i * 3 + 1] < .021) locked[i] = 1;
}
function level(from, target, limit) {
  const [indices, error] = simplify.simplifyWithAttributes(from, positions, 3,
    normals, 3, [.0005,.0005,.0005], locked, target * 3, limit, ['LockBorder', 'ErrorAbsolute']);
  if (!(indices instanceof Uint16Array) || indices.byteLength % 4) throw new Error('Unexpected index type or alignment');
  const buffer = doc.buffers[0], byteLength = indices.byteLength;
  const bufferView = doc.bufferViews.push({ buffer:0, byteOffset:buffer.byteLength, byteLength, target:34963 }) - 1;
  buffer.byteLength += byteLength;
  chunks.push(Buffer.from(indices.buffer, indices.byteOffset, indices.byteLength));
  const id = doc.accessors.push({ bufferView, type:'SCALAR', componentType:5123, count:indices.length }) - 1;
  console.log(indices.length / 3, 'tris, estimated error', (error * 1000).toFixed(3), 'mm');
  return { id, indices };
}
const mid = level(original, 12800, .0045);
const shadow = level(mid.indices, 4400, .016);
const levelsKey=doc.meshes[0].name==='River horse'?'horseLevels':'herdLevels';
doc.extras = { ...doc.extras, [levelsKey]: [mid.id, shadow.id] };
const json = Buffer.from(JSON.stringify(doc));
const padded = Buffer.alloc(Math.ceil(json.length / 4) * 4, 32);
json.copy(padded);
const header = Buffer.from(glb.subarray(0, 20));
const data = Buffer.from(glb.subarray(end, end + 8));
header.writeUInt32LE(28 + padded.length + doc.buffers[0].byteLength, 8);
header.writeUInt32LE(padded.length, 12);
data.writeUInt32LE(doc.buffers[0].byteLength, 0);
writeFileSync(output, Buffer.concat([header, padded, data, ...chunks]));
