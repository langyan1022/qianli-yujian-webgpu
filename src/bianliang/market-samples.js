import * as THREE from 'three/webgpu';
import { architecturalMesh } from './ward-mesh.js';
import {posy} from './flower-seller.js';
import {samplesForTemple} from './market-wares.js';

const lamp=0xcf9143,light=0xd2b17b,dark=0x562e21;
const disc=new THREE.CylinderGeometry(1,1,1,20);
const oval=new THREE.SphereGeometry(1,15,9);
const pi=Math.PI;
const turn=profile=>new THREE.LatheGeometry(profile.map(r=>new THREE.Vector2(...r)),24);

function fruit(m){
  const stem=new THREE.CylinderGeometry(.003,.004,.042,6);
  m.part(oval,0xdd8034,0,.076,0,.063,.058,.062);
  m.part(stem,0x5b4928,.004,.141,0,1,1,1,0,0,-.334);
  m.part(oval,0x52703a,.047,.155,0,.041,.006,.016,0,0,.266);
}

function cup(m){
  m.part(turn([[0,0],[.098,.01],[.116,.038],[.111,.044],[.064,.027],[0,.018]]),0x769486);
  m.part(turn([[.043,0],[.049,.021],[.064,.03],[.085,.092],[.081,.102],[.076,.094],[.059,.035],[0,.029]]),
    0xb0c2a7,0,.022);
  m.part(disc,0x79422a,0,.109,0,.076,.002,.076);
  m.part(disc,lamp,0,.119,0,.084,.005,.084);
}

function sweet(m){
  m.part(new THREE.CylinderGeometry(.131,.104,.063,24),light,0,.041);
  m.part(disc,dark,0,.037,0,.124,.014,.124);
  m.part(disc,0x8d532e,0,.076,0,.114,.004,.114);
  m.part(turn([[.072,0],[.082,.043],[.055,.079],[.029,.089],[.026,.106],[0,.099]]),0xf2deaf,0,.073);
  for(let i=0;i<8;i++){
    const a=i*pi/4;
    m.part(oval,0xf0d7a2,.042*Math.sin(a),.148,.042*Math.cos(a),.017,.009,.036,.647,a);
  }
}

function silk(m){
  const ring=new THREE.CylinderGeometry(1,1,1,16,1,true);
  for(const sign of [-1,1]){
    const z=sign*.053;
    m.part(disc,sign>0?0x883b34:0x355f5c,0,.064,z,.054,.393,.054,0,0,pi/2);
    for(const side of [-1,1]){
      m.part(ring,lamp,side*.117,.064,z,.055,.01,.055,0,0,pi/2);
      m.part(disc,dark,side*.194,.064,z,.017,.038,.017,0,0,pi/2);
    }
  }
}

export function counterGoods(){
  const shapes={};
  for(const [key,build] of Object.entries({fruit,tea:cup,silk,steam:sweet,flower:posy,...samplesForTemple})){
    const m=architecturalMesh();
    build(m);
    shapes[key]=m.finish();
  }
  return shapes;
}
