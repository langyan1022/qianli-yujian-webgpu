import { BufferAttribute } from 'three/webgpu';

// The cart body and the rotating wheels were simplified independently.
// All three index ranges point to the same authored surface attributes.
export function carriageRanges(packed, ranges, geometry) {
  if (!packed || !geometry.index || ranges?.length !== 2) return;
  const levels=[];
  let last=geometry.index.count;
  for (const [offset,count] of ranges) {
    if (!Number.isInteger(offset) || !Number.isInteger(count) || offset<0 ||
        count<3 || count%3 || count>=last || offset+count>packed.length) return;
    const level=packed.subarray(offset,offset+count);
    for (let i=0;i<count;i++) if (level[i]>=geometry.attributes.position.count) return;
    levels.push(level);
    last=count;
  }
  return levels;
}

export function carriageDetail(mesh,levels) {
  const g=mesh.geometry;
  const original=g.index?.array;
  const ranges=[];
  let current=0;
  if (levels && original) {
    const indices=new original.constructor(original.length+levels[0].length+levels[1].length);
    let offset=0;
    for (const list of [original,...levels]) {
      indices.set(list,offset);
      ranges.push([offset,list.length]);
      offset+=list.length;
    }
    g.setIndex(new BufferAttribute(indices,1));
    g.setDrawRange(...ranges[0]);
  }
  return function update(viewer) {
    if (!mesh.visible || !mesh.count) return;
    // A compacted list changes every frame. The cached sphere from before
    // the first write was centred at (0,0,0). Keep the sun and reflection
    // frusta accurate after a change of road, including wheel travel.
    mesh.computeBoundingSphere();
    mesh.boundingSphere.radius+=.32;
    mesh.frustumCulled=true;
    if (!ranges.length) return;
    // Draw once at the level required by the closest carriage in this batch,
    // leaving extra room for the follow camera and for changes of direction.
    let nearest=viewer ? Infinity : 0;
    if (viewer) {
      const matrices=mesh.instanceMatrix.array;
      for(let i=0;i<mesh.count;i++){
        const x=matrices[16*i+12]-viewer.x,z=matrices[16*i+14]-viewer.z;
        nearest=Math.min(nearest,x*x+z*z);
      }
    }
    const level=nearest>(current===2?136:149)**2 ? 2 :
      nearest>(current>0?59:68)**2 ? 1 : 0;
    if (level!==current) {
      current=level;
      g.setDrawRange(...ranges[level]);
    }
  };
}
