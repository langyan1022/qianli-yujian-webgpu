import * as T from 'three/webgpu';

// A ward can have dozens of draw parts. A roof and its walls must be
// compacted with the same set of matrices on the same frame, including on
// a fast jump across the river. One immutable source per spatial batch.
const STREET = 236;
const FLIGHT = 540;
const TREE = [265,420];

function bounds(name) {
  if (name.startsWith('local-doorways-')) return [78, 98];
  if (name.includes('tree')) return TREE;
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

// The distant wards have no shadow or water pass. Cull whole streets
// against the main lens, then clip individual lots at exactly the same
// horizontal distance used by their walkable counterparts.
function distantWards(group){
  const batches=new Map(),matrix=new T.Matrix4(),box=new T.Box3();
  for(const mesh of group.children){
    const attr=mesh.instanceMatrix;
    let batch=batches.get(attr);
    if(!batch){
      const cells=new Map();
      batch={cells,tree:mesh.userData.distantTree,meshes:[],source:attr.array.slice(),slots:new Uint32Array(mesh.count),
        version:-1,count:-1};
      batches.set(attr,batch);
      for(let j=0;j<mesh.count;j++){
        const x=batch.source[16*j+12],z=batch.source[16*j+14];
        const key=Math.floor(x/128)*65536+Math.floor(z/128);
        if(!cells.has(key))cells.set(key,{box:new T.Box3(),ids:[],shown:false});
        cells.get(key).ids.push(j);
      }
    }
    batch.meshes.push(mesh);
    if(!mesh.geometry.boundingBox)mesh.geometry.computeBoundingBox();
    for(const cell of batch.cells.values()){
      for(const i of cell.ids){
        mesh.getMatrixAt(i,matrix);
        cell.box.union(box.copy(mesh.geometry.boundingBox).applyMatrix4(matrix));
      }
    }
    mesh.visible=false;
    mesh.count=0;
  }
  let x,z,wardSq,treeSq,outerSq,revision=0,viewDriven=false;
  function select(visible){
    if(!group.visible)return;
    for(const [attr,batch] of batches){
      const {cells,source,slots}=batch;
      const innerSq=batch.tree?treeSq:wardSq;
      let changed=batch.version!==revision;
      for(const cell of cells.values()){
        const shown=!visible||visible(cell.box);
        if(shown!==cell.shown){
          cell.shown=shown;
          changed=true;
        }
      }
      if(!changed)continue;
      batch.version=revision;
      let total=0,dirty=false;
      for(const cell of cells.values()){
        if(!cell.shown)continue;
        for(const i of cell.ids){
          const dx=source[i*16+12]-x,dz=source[i*16+14]-z;
          const d2=dx*dx+dz*dz;
          if(d2<=innerSq||d2>outerSq)continue;
          if(slots[total]!==i+1){
            slots[total]=i+1;
            copyRecord(source,attr.array,i,total,16);
            dirty=true;
          }
          total++;
        }
      }
      if(dirty||total!==batch.count)upload(attr,total);
      batch.count=total;
      for(const m of batch.meshes){
        m.count=total;
        m.visible=total>0;
      }
    }
  }
  function refresh(cx,cz,mode,altitudeSq,outer){
    x=cx;z=cz;
    wardSq=(mode?FLIGHT:STREET)**2-altitudeSq;
    treeSq=TREE[mode]**2-altitudeSq;
    outerSq=outer*outer;
    revision++;
    group.visible=true;
    if(!viewDriven)select();
  }
  function restore(){
    group.visible=false;
    for(const batch of batches.values())for(const mesh of batch.meshes){
      mesh.count=0;
      mesh.visible=false;
    }
  }
  return {refresh,restore,select(visible){viewDriven=true;select(visible);}};
}

export function createWardVisibility(group, far, detailed = null) {
  const batches = new Map(),aprons=[];
  const apronRange=bounds('bianliang-sculpted-pads-earth');
  let lastX = Infinity, lastY = Infinity, lastZ = Infinity, lastMode = -1;
  let lastShift=null;
  const skyline=far?distantWards(far):null;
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
        ward:mesh.name.startsWith('bianliang-ward-inst-'),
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
    // At street and rooftop height keep the full horizontal draw distance.
    // At altitude use the same slant range on both sides of the handoff.
    const altitudeSq=Math.max(0,y-96)**2;
    for (const [matrix, batch] of batches) {
      const range = batch.ranges[mode];
      const limit = range*range - (batch.insert ? y*y : batch.ward ? altitudeSq : 0);
      const { source, channels, level } = batch;
      // Coarse roofs reach the same boundary as their supporting walls.
      const split = batch.splitDistance ?? (batch.roof ? 132 : (mode ? 78 : 103));
      const closeSq = split*split-y*y;
      // A ten-metre camera step rarely changes most ward batches. Keep
      // the uploaded rows when the original instance IDs are identical.
      let active = 0,changed=false;
      for (let j = 0; j < source.length; j += 16) {
        const dx = source[j + 12] - x, dz = source[j + 14] - z;
        const d2 = dx * dx + dz * dz;
        if (d2 > limit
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
    const horizon=mode?Math.min(5400,2850+Math.max(0,y-110)*7):1750;
    skyline?.refresh(x,z,mode,altitudeSq,horizon);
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
    skyline?.restore();
  }
  return {refresh,restore,selectSkyline:skyline?.select,batchCount:batches.size};
}
