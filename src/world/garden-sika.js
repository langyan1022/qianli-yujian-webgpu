import * as THREE from 'three/webgpu';
import {Fn,attribute,diffuseColor,float,mix,positionLocal,select,smoothstep,vec3,sin,cos,max} from 'three/tsl';
import {SONG_MOUNTAIN_LIGHT_UNIFORMS} from '../tsl/terrain-foliage-node.js';
import {SongStandardNodeMaterial} from '../tsl/material-base.js';
import {precompileObjectAsync} from '../tsl/webgpu-core.js';
import {createSongGLTFLoader} from '../gltf-loader-factory.js';
import {herdLevels,herdSkin} from './herd-skin.js';
import {grazerRig,grazingHerd} from './grazing-herd.js';
import {yieldToPaintFrame} from './build-sections.js';

const {euclideanModulo:mod,smoothstep:ease}=THREE.MathUtils;
const stride=.81;
const claw={heel:.094,rim:[[-.024,.006],[.024,.006],[-.024,.086],[.024,.086]]};
let pack;

function coat(map) {
  const mat=new SongStandardNodeMaterial({map,vertexColors:true,roughness:.655});
  mat.name='summer-sika-coat';
  const sun=SONG_MOUNTAIN_LIGHT_UNIFORMS.uNightFactor.mul(-.95).add(1);
  mat.emissiveNode=diffuseColor.rgb.mul(vec3(.176,.163,.14)).mul(sun);
  return mat;
}

// Bake a feeding pose from the very same armature. At distance one
// instanced draw can show stags, hinds and calves, even during a meal.
function farCoat(skin,shadow,create) {
  const {position,normal,uv,color,skinIndex}=skin.geometry.attributes;
  const antler=skin.skeleton.bones.findIndex(b=>b.name==='Antlers');
  const feed=new THREE.BufferAttribute(new Float32Array(position.count*4),4);
  const actor=create(),p=new THREE.Vector3();
  actor.pose({scale:1,phase:0,stag:true},{x:0,z:0,yaw:0},4,0,()=>0);
  actor.obj.updateMatrixWorld(true);
  const low=actor.obj.getObjectByProperty('isSkinnedMesh',true);
  for(const i of new Set(shadow.array)){
    low.getVertexAttribute('position',i,p).applyMatrix4(low.matrixWorld);
    feed.setXYZW(i,p.x,p.y,p.z,skinIndex.getX(i)===antler?1:0);
  }
  const mat=coat(skin.material.map);
  mat.name='summer-sika-distance';
  mat.localPositionNode=Fn(()=>{
    const at=attribute('sikaState','vec4');
    const grazed=attribute('sikaGraze','vec4');
    const q=positionLocal.toVar();
    const leg=float(1).sub(smoothstep(.048,.58,q.y));
    const phase=at.x.add(select(q.x.lessThan(0),float(Math.PI),float(0)))
      .add(select(q.z.greaterThan(0),float(1.508),float(0)));
    q.z.addAssign(sin(phase).mul(leg).mul(at.y).mul(.214));
    q.y.addAssign(max(0,cos(phase)).mul(leg).mul(at.y).mul(.093));
    const body=mix(q,grazed.xyz,at.z);
    return mix(body,vec3(0,.78,0),grazed.w.mul(at.w));
  })();
  return (parent,count)=>{
    const geo=new THREE.BufferGeometry();
    const state=new THREE.InstancedBufferAttribute(new Float32Array(count*4),4);
    state.setUsage(THREE.DynamicDrawUsage);
    Object.assign(geo.attributes,{position,normal,uv,color,sikaGraze:feed,sikaState:state});
    geo.setIndex(shadow);
    const mesh=new THREE.InstancedMesh(geo,mat,count);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.name='sika-beyond-the-path';
    mesh.frustumCulled=false;
    mesh.count=0;
    mesh.receiveShadow=true;
    mesh.visible=false;
    parent.add(mesh);
    const ready=typeof window==='undefined'?null:precompileObjectAsync(mesh);
    const transform=new THREE.Matrix4();
    return {
      ready,
      begin(){mesh.count=0;},
      set(a,p,y,time){
        const s=a.scale, i=mesh.count++;
        transform.makeRotationY(p.yaw).scale({x:s,y:s,z:s}).setPosition(p.x,y,p.z);
        mesh.setMatrixAt(i,transform);
        const motion=p.motion??0;
        const grazing=p.feed??mod(time+a.phase*5,17)/8;
        const nod=ease(grazing,.053,.229)*(1-ease(grazing,.77,.95));
        state.setXYZW(i,(p.distance??0)*Math.PI*2/(s*stride),motion,nod*(1-motion),a.stag?0:1);
      },
      commit(){
        mesh.visible=mesh.count>0;
        if(mesh.visible)mesh.instanceMatrix.needsUpdate=state.needsUpdate=true;
      }
    };
  };
}

export async function prepareSika(gltf) {
  const skin=gltf.scene.getObjectByProperty('isSkinnedMesh',true);
  const [mid,shadow]=await herdLevels(gltf);
  skin.material=coat(skin.material.map);
  const rigs=herdSkin(gltf,[skin.geometry],mid,shadow);
  const create=grazerRig(rigs,{
    name:'sika-deer',stride,stance:.64,lead:.24,claw,
    fore:.336,aft:.42,width:.112,reach:.838,
    decorate(obj){
      // Every antler vertex has 100% weight on this child of Head.
      // For a hind or calf fold both beams inside the skull.
      const antlers=obj.getObjectByName('Antlers');
      return a=>antlers.scale.setScalar(a.stag?1:.00001);
    }
  });
  await yieldToPaintFrame();
  create.distant=farCoat(skin,shadow,create);
  return create;
}

function loadSika(){
  return pack??=createSongGLTFLoader().loadAsync('./assets/creatures/garden-sika.glb')
    .then(prepareSika).catch(error=>{
      console.warn('梅花鹿加载失败，保留远景模型',error);
      return null;
    });
}

export function sikaHerd(parent,list,heightAt,load=loadSika) {
  return grazingHerd(parent,list,heightAt,load,{
    name:'sika-herd',slots:12,reach:56,preload:186,farRange:152
  });
}
