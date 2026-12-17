// A ward can have dozens of draw parts. A roof and its walls must be
// compacted with the same set of matrices on the same frame, including on
// a fast jump across the river. One immutable source per spatial batch.
const STREET = 236;
const FLIGHT = 540;

function bounds(name) {
  if (name.startsWith('local-doorways-')) return [78, 98];
  if (name.includes('tree')) return [265, 420];
  if (name.includes('sculpted-pads')) return [390, 650];
  if (name.startsWith('bianliang-ward-inst-')) return [STREET, FLIGHT];
  if (/urban-(flower|grass|bamboo)/.test(name)) return [145, 215];
  return [155, 220];
}

function upload(attribute, count) {
  if (!attribute || !count) return;
  attribute.clearUpdateRanges();
  attribute.addUpdateRange(0, count * attribute.itemSize);
  attribute.needsUpdate = true;
}

function copyRecord(src, dst, from, to, stride) {
  for (let i = 0; i < stride; i++) dst[to * stride + i] = src[from * stride + i];
}

export function createWardVisibility(group, far, detailed = null) {
  const batches = new Map(),aprons=[];
  const apronRange=bounds('bianliang-sculpted-pads-earth');
  let lastX = Infinity, lastY = Infinity, lastZ = Infinity, lastMode = -1;
  let lastShift=null;
  const farSlots=far?new Uint32Array(far.total):null;
  let farCount=-1;
  function register(mesh) {
    if(mesh.name==='bianliang-sculpted-pads-earth'&&mesh.geometry?.boundingBox){
      aprons.push(mesh);
      return;
    }
    if (!mesh.isInstancedMesh || !mesh.count || mesh.name.startsWith('bianliang-sculpted-bldg')) return;
    const matrix = mesh.instanceMatrix;
    let batch = batches.get(matrix);
    if (!batch) {
      batch = {
        slots:new Uint32Array(mesh.count),active:-1,
        source: matrix.array.slice(0, mesh.count * 16), ranges: mesh.userData.wardRange ?? bounds(mesh.name),
        channels: [],
        level: mesh.userData.treeLevel ?? mesh.userData.roofLevel ?? mesh.userData.wardLevel,
        splitDistance: mesh.userData.splitDistance,
        roof: Boolean(mesh.userData.roofLevel),
        insert: mesh.userData.detail || mesh.name.startsWith('local-doorways-'), parts: [],
      };
      batches.set(matrix, batch);
    }
    // A facade can share its matrices with another draw part but keep
    // its own tint or atlas slots. Move every matching record together.
    const keep = attr => {
      if (!attr?.isInstancedBufferAttribute || batch.channels.some(c => c.attr === attr)) return;
      if (attr.meshPerAttribute !== 1 || attr.count < mesh.count) {
        throw new Error('Expected one attribute record per ward instance in ' + mesh.name);
      }
      batch.channels.push({attr, original: attr.array.slice(0, mesh.count * attr.itemSize)});
    };
    keep(mesh.instanceColor);
    for (const attr of Object.values(mesh.geometry.attributes)) keep(attr);
    if (!mesh.boundingSphere) mesh.computeBoundingSphere();
    batch.parts.push({ mesh, sphere: mesh.boundingSphere.clone() });
    if (batch.level==='near' || batch.insert) {
      mesh.visible = false;
      mesh.count = 0;
    }
  }
  group.traverse(register);
  detailed?.traverse(register);

  function refresh(camera,closed=false) {
    const shift=closed?'night':'day';
    const mode = camera.y < 24 ? 0 : 1;
    const x = camera.x, z = camera.z, y=Math.max(0,(camera.y??0)-12);
    const step = mode ? 21 : 10;
    if (shift===lastShift && mode === lastMode && (x-lastX)**2+(y-lastY)**2+(z-lastZ)**2 < step*step) return;
    lastMode = mode;
    lastShift=shift;
    lastX = x;
    lastY = y;
    lastZ = z;
    for(const mesh of aprons){
      const {min,max}=mesh.geometry.boundingBox;
      const dx=Math.max(0,min.x-x,x-max.x),dz=Math.max(0,min.z-z,z-max.z);
      mesh.visible=dx*dx+dz*dz<apronRange[mode]**2;
    }
    for (const [matrix, batch] of batches) {
      const range = batch.ranges[mode], limit = range * range;
      const { source, channels, level } = batch;
      // Both distance levels use the same 3D cutoff. Keep the coarse
      // roofs out to the same horizontal radius as the supporting walls.
      const split = batch.splitDistance ?? (batch.roof ? 132 : (mode ? 78 : 103));
      const closeSq = split*split-y*y;
      // A ten-metre camera step rarely changes most ward batches. Keep
      // the uploaded rows when the original instance IDs are identical.
      let active = 0,changed=false;
      for (let j = 0; j < source.length; j += 16) {
        const dx = source[j + 12] - x, dz = source[j + 14] - z;
        const d2 = dx * dx + dz * dz;
        if (d2 > limit || (batch.insert && d2+y*y > limit)
          || (level && (level==='near') !== (d2 <= closeSq))) continue;
        const id=j/16+1;
        if(batch.slots[active]===id){active++;continue;}
        batch.slots[active]=id;
        changed=true;
        copyRecord(source, matrix.array, j / 16, active, 16);
        for (let k = 0; k < channels.length; k++) {
          const {attr, original} = channels[k];
          copyRecord(original, attr.array, j / 16, active, attr.itemSize);
        }
        active++;
      }
      changed=changed||active!==batch.active;
      batch.active=active;
      if(changed){
        upload(matrix, active);
        for (const {attr} of channels) upload(attr, active);
      }
      for (const { mesh } of batch.parts) {
        mesh.count = active;
        mesh.visible = active>0&&(!mesh.userData.shift||mesh.userData.shift===shift);
        // The compacted set is often just one storefront behind the eye.
        // Bound the surviving instances at a ward change, not every frame.
        // Let each camera (including shadow and water) test its own view.
        if(changed&&active&&mesh.frustumCulled){
          mesh.computeBoundingSphere();
          mesh.boundingSphere.radius+=3.75; // wind and swinging shop signs
        }
      }
    }
    if (!far) return;
    const inner = mode ? FLIGHT : STREET;
    const outer = mode ? 2850 : 1750;
    const walls = far.wallInst.instanceMatrix, roofs = far.roofInst.instanceMatrix;
    let total=0,changed=false;
    for (let i = 0; i < far.total; i++) {
      const dx = far.xs[i] - x, dz = far.zs[i] - z;
      const d2 = dx * dx + dz * dz;
      if (d2 <= inner * inner || d2 > outer * outer) continue;
      if(farSlots[total]===i+1){total++;continue;}
      farSlots[total]=i+1;
      changed=true;
      copyRecord(far.baseMat, walls.array, i, total, 16);
      if (roofs !== walls) copyRecord(far.baseMat, roofs.array, i, total, 16);
      total++;
    }
    far.wallInst.count = far.roofInst.count = total;
    far.wallInst.visible = far.roofInst.visible = total > 0;
    if(changed||total!==farCount){
      upload(walls, total);
      if(walls!==roofs)upload(roofs,total);
      farCount=total;
    }
  }

  function restore() {
    lastMode = -1;
    for(const mesh of aprons)mesh.visible=true;
    for (const [matrix, batch] of batches) {
      batch.slots.fill(0);
      batch.active=-1;
      const count = batch.source.length / 16;
      matrix.array.set(batch.source);
      upload(matrix, count);
      for (const {attr, original} of batch.channels) {
        attr.array.set(original);
        upload(attr, count);
      }
      for (const { mesh, sphere } of batch.parts) {
        mesh.visible = batch.level!=='near' && !batch.insert;
        mesh.count = mesh.visible ? count : 0;
        mesh.boundingSphere.copy(sphere);
      }
    }
    if (far) {
      farSlots.fill(0);
      farCount=-1;
      far.wallInst.count = far.roofInst.count = 0;
      far.wallInst.visible = far.roofInst.visible = false;
    }
  }
  return { refresh, restore, batchCount: batches.size };
}
