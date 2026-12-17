import * as T from 'three/webgpu';

// The street simulation runs before the chase camera has cleared the
// walls. Cull only after the final camera is known. On return to the
// simulation all instance rows, including the morph atlas, are intact.
function rows(mesh){
  const attrs=[mesh.instanceMatrix];
  if(mesh.instanceColor)attrs.push(mesh.instanceColor);
  for(const a of Object.values(mesh.geometry.attributes)){
    if(a.isInstancedBufferAttribute)attrs.push(a);
  }
  if(attrs.some(a=>a.meshPerAttribute!==1||a.count<mesh.instanceMatrix.count))return;
  const channels=attrs.map(a=>({a,width:a.itemSize,values:a.array}));
  const texture=mesh.morphTexture;
  if(texture){
    const {width,height,data}=texture.image;
    if(!data||height<mesh.instanceMatrix.count||width*height!==data.length)return;
    channels.push({a:texture,width,values:data});
  }
  for(const ch of channels)ch.source=new ch.values.constructor(ch.values.length);
  return {mesh,channels,slots:new Uint32Array(mesh.instanceMatrix.count)};
}

function upload(a,n){
  if(!n)return;
  if(a.isInstancedBufferAttribute){
    a.clearUpdateRanges();
    a.addUpdateRange(0,n*a.itemSize);
  }
  a.needsUpdate=true;
}

const bodies=/^bianliang-blender-human-/;
const trains=/^bianliang-(?:blender-carriage-|carriage-horses-morph|carriage-coachmen|sculpted-rider-|rider-horses-morph)/;
export function streetActors(group,sun){
  const cache=new WeakMap(),changed=[];
  const p=new T.Vector3(),box=new T.Box3();
  let count=0;

  function select(view){
    count=0;
    if(!group?.visible)return count;
    for(const mesh of group.children){
      if(!mesh.visible||!mesh.isInstancedMesh||!mesh.count||!(mesh.layers.mask&1))continue;
      if(mesh.castShadow&&(!sun||sun.shadow.autoUpdate||sun.shadow.needsUpdate))continue;
      const radius=bodies.test(mesh.name)?3.87:trains.test(mesh.name)?8.32:0;
      if(!radius)continue;
      if(!cache.has(mesh))cache.set(mesh,rows(mesh));
      const set=cache.get(mesh);
      if(!set)continue;
      const {channels,slots}=set,n=mesh.count,matrices=mesh.instanceMatrix.array;
      let keep=0;
      for(let i=0;i<n;i++){
        p.fromArray(matrices,i*16+12).applyMatrix4(mesh.matrixWorld);
        box.min.copy(p).addScalar(-radius);box.max.copy(p).addScalar(radius);
        if(view.visible(box,false))slots[keep++]=i;
      }
      if(keep===n)continue;
      set.count=n;
      count+=n-keep;
      // A removed suffix needs no writes. Otherwise all channels use the
      // same slot map, so coats, facial poses and wheels stay on the right
      // character or coach through turns and abrupt changes of camera.
      set.moved=keep>0&&slots[keep-1]!==keep-1;
      if(set.moved){
        for(const {a,width,values,source} of channels){
          source.set(values.subarray(0,n*width));
          for(let i=0;i<keep;i++){
            if(slots[i]===i)continue;
            const j=slots[i]*width;
            values.copyWithin(i*width,j,j+width);
          }
          upload(a,keep);
        }
      }
      mesh.count=keep;
      changed.push(set);
    }
    return count;
  }

  function restore(){
    for(const {mesh,count,channels,moved} of changed){
      mesh.count=count;
      if(moved){
        for(const {a,width,values,source} of channels){
          values.set(source.subarray(0,count*width));
          upload(a,count);
        }
      }
    }
    changed.length=0;
  }
  return {select,restore};
}
