import * as THREE from 'three/webgpu';
import {diffuseColor,vec3} from 'three/tsl';
import {SONG_MOUNTAIN_LIGHT_UNIFORMS} from '../tsl/terrain-foliage-node.js';
import {SongStandardNodeMaterial} from '../tsl/material-base.js';
import {createSongGLTFLoader} from '../gltf-loader-factory.js';
import {herdLevels,herdSkin} from './herd-skin.js';
import {grazerRig,grazingHerd} from './grazing-herd.js';
import {distantFlock} from './distant-flock.js';
import {yieldToPaintFrame} from './build-sections.js';

const claw={feet:['LFoot','RFoot'],heel:.016,mark:.136,
  rim:[[-.034,.069],[.034,.069],[.034,-.031],[-.034,-.031]]};
const stride=.252,gap=3.6;
let pack;

// Buff and umber barring follows the contour of each feather. The eyes,
// feet and horn-coloured bill keep the original paint.
function barred(skin){
  const base=skin.geometry;
  const {position:p,skinIndex}=base.attributes;
  const hen=new THREE.BufferGeometry();
  Object.assign(hen.attributes,base.attributes);
  hen.setIndex(base.index);
  hen.boundingBox=base.boundingBox;
  hen.boundingSphere=base.boundingSphere;
  const c=base.attributes.color.clone();
  hen.setAttribute('color',c);
  const {sin,cos,abs}=Math;
  for(let i=0;i<p.count;i++){
    const x=abs(p.getX(i)),y=p.getY(i),z=p.getZ(i);
    const part=skin.skeleton.bones[skinIndex.getX(i)].name;
    if(y<.097||z>.205||part==='Beak'||(part==='Head'&&x>.034&&y>.391&&y<.421))continue;
    const dark=c.getX(i)<.04&&c.getY(i)<.027;
    const down=y<.214||z>.11&&y<.393;
    const side=part==='WingL'||part==='WingR';
    const band=cos(z*(part==='Train'?106:61)+y*113+x*64+.83*sin(z*71+x*166));
    const fleck=.92+.113*sin(y*432+x*389-z*214);
    const field=down?.296:side?.179:.213;
    const dye=(dark?.281:.811+.392*band)*field*fleck;
    c.setXYZ(i,dye,dye*(down?.663:.577),dye*(down?.362:.258));
  }
  return hen;
}

export async function preparePheasant(gltf){
  const skin=gltf.scene.getObjectByProperty('isSkinnedMesh',true);
  const [mid,shadow]=await herdLevels(gltf);
  await yieldToPaintFrame();
  const silk=skin.material=new SongStandardNodeMaterial({vertexColors:true});
  silk.name='golden-pheasant-plumage';
  const sun=SONG_MOUNTAIN_LIGHT_UNIFORMS.uNightFactor.mul(-.95).add(1);
  silk.emissiveNode=diffuseColor.rgb.mul(vec3(.162,.156,.134)).mul(sun);
  const rigs=herdSkin(gltf,[skin.geometry,barred(skin)],mid,shadow,.614);
  const create=grazerRig(rigs,{
    name:'golden-pheasant',stride,stance:.601,offset:[0,.5],claw,gap,
    fore:.124,aft:.169,width:.074,reach:.258,coat:a=>a.hen?1:0,
    decorate(obj){
      const train=obj.getObjectByName('Train'),crest=obj.getObjectByName('Crest');
      const ruff=obj.getObjectByName('Ruff');
      return a=>{
        train.scale.setScalar(a.hen?.687:1);
        crest.scale.setScalar(a.hen?.361:1);
        ruff.scale.setScalar(a.hen?.828:1);
      };
    }
  });
  create.distant=await distantFlock(create,shadow,{
    name:'golden-pheasant',stride,duration:rigs.clips.Graze.duration,gap,
    variants:[{hen:false},{hen:true}],variant:a=>a.hen?1:0,
    tap:u=>THREE.MathUtils.smoothstep(u,.052,.264)*(1-THREE.MathUtils.smoothstep(u,.753,.957))*
      (.83+.17*Math.sin(u*6*Math.PI+.45))
  });
  return create;
}

function loadPheasant(){
  return pack??=createSongGLTFLoader().loadAsync('./assets/creatures/golden-pheasant.glb')
    .then(preparePheasant).catch(error=>{
      console.warn('锦鸡加载失败，保留远景模型',error);
      return null;
    });
}

export function pheasantFlock(parent,list,heightAt,load=loadPheasant){
  // Allow time for both plumage variants to bake before reaching the original draw range.
  return grazingHerd(parent,list,heightAt,load,{
    name:'golden-pheasants',slots:7,reach:39,preload:132,farRange:104
  });
}
