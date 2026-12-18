import * as THREE from 'three/webgpu';
import {Fn,attribute,mix,positionLocal} from 'three/tsl';
import {precompileObjectAsync} from '../tsl/webgpu-core.js';
import {yieldToPaintFrame} from './build-sections.js';

const {euclideanModulo:mod,smoothstep}=THREE.MathUtils;
const flat=()=>0;

// Only keep the vertices referenced by the shadow index. Bake a few poses
// once per plumage, so the distant birds continue their own stride and peck
// without keeping a mixer or a skeleton alive for every member of the flock.
function sample(create,index,variant,stride,peak){
  const {obj,pose}=create();
  const surface=obj.getObjectByProperty('isSkinnedMesh',true);
  const a={...variant,mode:'orbit',scale:1,phase:0};
  const order=[...new Set(index.array)],v=new THREE.Vector3();
  const map=new Map(order.map((k,i)=>[k,i]));
  const elements=new THREE.BufferAttribute(index.array.map(i=>map.get(i)),1);
  function frame(motion,distance,feed) {
    pose(a,{x:0,z:0,yaw:0,motion,distance,feed},0,0,flat,null,true);
    obj.updateMatrixWorld(true);
    const out=new THREE.BufferAttribute(new Float32Array(order.length*3),3);
    for(let j=0;j<order.length;j++){
      const id=order[j];
      surface.getVertexAttribute('position',id,v).applyMatrix4(surface.matrixWorld);
      out.setXYZ(j,v.x,v.y,v.z);
    }
    return out;
  }
  const position=frame(0,0,0);
  const attributes={position,feedPose:frame(0,0,peak),
    firstStep:frame(1,stride*.046,0),secondStep:frame(1,stride*.546,0)};
  for(const key of ['normal','uv','color']){
    const attr=surface.geometry.attributes[key];
    const out=new THREE.BufferAttribute(new Float32Array(order.length*attr.itemSize),attr.itemSize);
    for(let i=0;i<order.length;i++)out.copyAt(i,attr,order[i]);
    attributes[key]=out;
  }
  const mat=surface.material.clone();
  mat.localPositionNode=Fn(()=>{
    const motion=attribute('flockState','vec3');
    const step=mix(attribute('firstStep','vec3'),attribute('secondStep','vec3'),motion.x);
    const rest=mix(positionLocal,attribute('feedPose','vec3'),motion.z);
    return mix(rest,step,motion.y);
  })();
  return {attributes,elements,mat};
}

export async function distantFlock(create,index,{
  name,stride,duration,gap,variants,variant,tap,peak=.393
}){
  // Each coat skins four poses. Separate these from the GLB decode and
  // from one another so passing a flock at speed does not stall the camera.
  const samples=[];
  for(const a of variants){
    await yieldToPaintFrame();
    samples.push(sample(create,index,a,stride,peak));
  }
  return (parent,count)=>{
    const transform=new THREE.Matrix4();
    const flocks=samples.map(({attributes,elements,mat},i)=>{
      const geo=new THREE.BufferGeometry();
      const state=new THREE.InstancedBufferAttribute(new Float32Array(count*3),3);
      state.setUsage(THREE.DynamicDrawUsage);
      Object.assign(geo.attributes,attributes,{flockState:state});
      geo.setIndex(elements);
      const mesh=new THREE.InstancedMesh(geo,mat,count);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.name=name+'-flock-'+i;
      mesh.frustumCulled=false;
      mesh.count=0;
      mesh.receiveShadow=true;
      mesh.visible=false;
      parent.add(mesh);
      return {mesh,state};
    });
    return {
      ready:typeof window==='undefined'?null:Promise.all(flocks.map(({mesh})=>precompileObjectAsync(mesh))),
      begin(){for(const {mesh} of flocks)mesh.count=0;},
      set(a,p,y,time){
        const {mesh,state}=flocks[variant(a)];
        const s=a.scale,i=mesh.count++;
        transform.makeRotationY(p.yaw).scale({x:s,y:s,z:s}).setPosition(p.x,y,p.z);
        mesh.setMatrixAt(i,transform);
        const cycle=(p.distance??0)/(s*stride)-.046;
        const u=p.feed??mod(time+a.phase*5,duration+gap)/duration;
        state.setXYZ(i,.5-.5*Math.cos(cycle*2*Math.PI),smoothstep(p.motion??0,0,1),tap(u));
      },
      commit(){
        for(const {mesh,state} of flocks){
          mesh.visible=mesh.count>0;
          if(mesh.visible)mesh.instanceMatrix.needsUpdate=state.needsUpdate=true;
        }
      }
    };
  };
}
