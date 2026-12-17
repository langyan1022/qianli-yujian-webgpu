import * as THREE from 'three/webgpu';
import { diffuseColor, mix, positionGeometry, smoothstep, renderGroup, uniform, vec3, abs } from 'three/tsl';
import { SongStandardNodeMaterial } from '../tsl/material-base.js';
import { carve, copies, nearbyCopies, dark, brass, rightAngle } from './river-craft.js';

// Coordinates refer to the glowing centre. Keep the frame out of the
// emissive pass, so the black rings and tassels break up the silk at night.
const profile=[[.128,-.353],[.199,-.315],[.251,-.219],[.277,-.072],[.277,.063],
  [.259,.198],[.213,.305],[.137,.354]];

function frame(parts='all'){
  return carve(({put,post,span})=>{
    if(parts!=='cords'){
      for(const s of [-1,1]){
        post(.154,.068,dark,0,s*.356,0,14);
        post(.16,.016,brass,0,s*.369,0,14);
        post(.083,.043,dark,0,s*.407,0,10);
        put(new THREE.TorusGeometry(.226,.009,4,18),0xb16b27,0,s*.277,0,rightAngle);
      }
      for(let i=0;i<8;i++){
        const a=i*Math.PI/4;
        const pt=([r,y])=>[(r+.003)*Math.cos(a),y,(r+.003)*Math.sin(a)];
        for(let j=1;j<profile.length;j++){
          span(pt(profile[j-1]),pt(profile[j]),.005,.005,0x9f4520,4);
        }
      }
    }
    if(parts==='frame')return;
    post(.008,.268,dark,0,.552,0,6);
    post(.009,.114,brass,0,-.461,0,6);
    post(.027,.064,0x992610,0,-.521,0,7);
    post(.024,.199,0x9d2517,0,-.627,0,9,.054);
  });
}

export function lanternKit(split=false){
  const glow=uniform(.035).setGroup(renderGroup);
  const base=new SongStandardNodeMaterial({roughness:.791,side:THREE.DoubleSide});
  base.name='bian-lit-silk';
  const hot=smoothstep(-.37,-.013,abs(positionGeometry.y).negate());
  base.emissiveNode=mix(diffuseColor.rgb,vec3(1,.401,.079),hot.mul(.46))
    .mul(hot.mul(1.41).add(.632)).mul(glow);
  const skin=new THREE.LatheGeometry(profile.map(p=>new THREE.Vector2(...p)),16);
  return {skin,base,glow,frame:frame(split?'frame':'all')};
}

export function paperLights(parent,entries,wood,light,lanterns=[],options={}){
  if(!entries.length)return ()=>{};
  const mounts=[],silk=[];
  const kit=options.kit??lanternKit(!!options.detailRadius);
  const {glow,base,skin}=kit;
  const m=new THREE.Matrix4();
  for(const [x,y,z,s=1,amber=false] of entries){
    mounts.push([x,y,z,0,s]);
    silk.push([x,y,z,0,s,amber?0xffab42:0xdf3615]);
    if(options.moving)continue;
    lanterns.push(new THREE.Vector3(x,y,z));
    light?.add(m.makeTranslation(x,y,z),[{channel:1,x:0,z:0,r:Math.max(3.61,6.1*s),value:.814}]);
  }
  const cage=copies(parent,'bian-lantern-rims',kit.frame,wood,mounts,false);
  cage.userData.reflectionDetail=true;
  const filter=options.detailRadius?nearbyCopies(cage,options.detailRadius):null;
  if(filter){
    // Static street cords and tassels still connect the silk to distant eaves.
    const ties=copies(parent,'hanging-cords',frame('cords'),wood,mounts,false);
    ties.userData.reflectionDetail=true;
  }
  copies(parent,'bian-lantern-silk',skin,base,silk,false);
  return (t,night,dist=0,viewer=null)=>{
    glow.value=.068+night*(1.968+.083*Math.sin(5*t)+.047*Math.cos(9.67*t));
    if(filter)filter(viewer);
    else cage.visible=dist<194;
  };
}
