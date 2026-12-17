import * as THREE from 'three/webgpu';
import {carve,solid,cedar,bark,dark,brass} from './river-craft.js';
import {SongStandardNodeMaterial} from '../tsl/material-base.js';

const {sin,cos,PI}=Math;
const TAU=PI*2;
const wicker=0xb8834d,peach=0xce935d,grain=0xae7648;
export const seat=.349,seatZ=.149,tubZ=.837,water=.437;
export const clothHalf=.156;

export function washBench(){
  return carve(({block,span,post,put,turn,box})=>{
    // Uneven boards end on bearers. Wet piles and a tied end rail mark
    // the water's edge without closing the central part of the landing.
    for(let n=0;n<9;n++){
      const z=n*.161-.091;
      block(1.506-.017*sin(3*n),.071,.153,[0x73513d,0x664537,0x745540,0x775541][n%4],0,-.036,z,.006);
      for(const s of [-1,1])post(.009,.006,0x493e30,s*.598,.001,z,6);
    }
    for(const s of [-1,1]){
      block(.112,.106,1.47,dark,s*.598,-.113,.547,.008);
      for(const z of [.055,1.156]){
        post(.062,.876,0x52392d,s*.682,-.384,z,11,.072);
        post(.069,.493,0x3e4132,s*.682,-.631,z,11,.075);
        for(let j=0;j<4;j++)put(new THREE.TorusGeometry(.064,.008,4,11),wicker,s*.682,.009+.014*j,z,PI/2);
      }
    }
    // Mortised low stool, raised rest for the basin and copper hoops.
    block(.432,.051,.335,grain,0,seat-.025,seatZ,.009);
    for(const s of [-1,1]){
      for(const a of [-1,1]){
        span([s*.175,.006,seatZ+a*.129],[s*.156,.31,seatZ+a*.101],.038,.044,bark);
        box(.043,.162,.046,bark,.169*s,.084,tubZ+.114*a);
      }
      box(.316,.028,.034,cedar,0,.157,seatZ+s*.113);
      box(.048,.034,.316,cedar,s*.17,.158,tubZ);
    }
    turn([[0,.173],[.218,.173],[.279,.464],[.267,.468],[.214,.187],[0,.187]],bark,0,0,tubZ,30);
    for(let n=0;n<30;n++){
      const a=TAU*n/30;
      box(.057,.303,.026,[grain,cedar,0x996043,0x915434][n%4],
        .254*sin(a),.32,tubZ+.254*cos(a),.184,a);
    }
    for(const [h,r] of [[.211,.252],[.408,.287],[.467,.292]]){
      put(new THREE.TorusGeometry(r,.011,6,30),h>.44?peach:0x624637,0,h,tubZ,PI/2);
    }
    // Wicker basket beside the stool with a stack of folded, dry cloth.
    const x=-.503,z=.432;
    turn([[.004,0],[.157,.004],[.196,.288],[.19,.293],[.16,.198],[0,.156]],0x985c2c,x,0,z,15);
    for(let n=0;n<13;n++){
      const a=TAU*n/13;
      span([x+.157*sin(a),0,z+.157*cos(a)],[x+.202*sin(a),.294,z+.202*cos(a)],.007,.006,peach,5);
    }
    for(let n=0;n<12;n++){
      put(new THREE.TorusGeometry(.162+.0035*n,.012,5,15),n%2?grain:wicker,x,.016+.024*n,z,PI/2);
    }
    for(let n=0;n<3;n++){
      block(.29,.059,.213,[0x7d5448,0xe5d0ad,0x497178][n],x,.249+.055*n,z,.012,0,n*.105);
    }
    put(new THREE.TorusGeometry(.204,.012,5,19,PI),peach,x,.279,z,0,.84);
  });
}

const across=36,down=20;
export function wetLinen(parent,material,index){
  const cloth=new THREE.PlaneGeometry(1,1,across,down);
  const color=new THREE.BufferAttribute(new Float32Array((down+1)*(across+1)*3),3);
  const hues=[0x7c999a,0xccaa84,0x867486];
  for(let y=0;y<=down;y++)for(let x=0;x<=across;x++){
    const edge=Math.min(x,across-x);
    const shade=new THREE.Color(edge===1||edge===3||y===down-1?0xe2d2ab:hues[index]);
    shade.multiplyScalar((.978+.063*sin(x*1.36))*(1-.38*y/down));
    color.setXYZ(x+y*(across+1),shade.r,shade.g,shade.b);
  }
  cloth.setAttribute('color',color);
  cloth.attributes.position.setUsage(THREE.DynamicDrawUsage);
  cloth.attributes.normal.setUsage(THREE.DynamicDrawUsage);
  cloth.boundingSphere=new THREE.Sphere(new THREE.Vector3(0,-.242,.118),.52);
  const linen=solid(parent,'rinsed-linen',cloth,material,false);
  return linen;
}

// The two upper corners follow the palms. Excess length gathers in the
// basin. Keep the wet lower edge below the water even at full extension.
export function drape(linen,t,top,pull){
  const g=linen.geometry,attr=g.attributes.position;
  for(let j=0;j<=down;j++){
    const v=j/down;
    for(let i=0;i<=across;i++){
      const u=i/across*2-1;
      const roll=sin(8.7*v+u*2+t*3);
      const gather=(1-pull)*sin(v*PI);
      const width=clothHalf*(1-.136*v-.13*gather+.041*v*sin(3*u+5*v+t));
      const x=width*u+.01*sin(v*PI)*cos(v*2.34+t*2);
      const wet=(water-.036-top-x*sin(linen.rotation.z))/cos(linen.rotation.z);
      const y=wet*v-.046*(1-u*u)*(1-v)-.012*roll*gather;
      const pleat=sin(u*7.84+v*1.26+sin(1.4*t+v))+.351*sin(12.1*u-3.1*v+t);
      const z=(tubZ-linen.position.z)*v+.054*v+.016*pleat*(v+.48*(1-u*u))+.048*gather*roll;
      attr.setXYZ(j*(across+1)+i,x,y,z);
    }
  }
  attr.needsUpdate=true;
  g.computeVertexNormals();
}

export function basinWater(){
  const waterMat=new SongStandardNodeMaterial({vertexColors:true,roughness:.316,metalness:.119});
  const g=new THREE.RingGeometry(0,.264,44,11).rotateX(-PI/2);
  const pos=g.attributes.position,tint=new THREE.Color(0x354f4b);
  const colors=new THREE.BufferAttribute(new Float32Array(pos.count*3),3);
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),z=pos.getZ(i),d=Math.hypot(x,z);
    const ripples=.0019*cos(57*d+.361*sin(z*28))+.001*sin(x*42-15*z);
    const value=(.863+.15*cos(z*92+x*62))*(1-.724*(d/.264)**4);
    pos.setY(i,ripples);
    colors.setXYZ(i,tint.r*value,tint.g*value,tint.b*value);
  }
  g.setAttribute('color',colors);
  g.computeVertexNormals();
  return {g,waterMat};
}

export function travelerBaggage(){
  return carve(({oval,block,span,strand,post})=>{
    oval(.214,.172,.164,0x485f65,.003,.19,.007,-.149,16);
    block(.417,.071,.265,0x906044,0,.049,0,.014);
    for(const s of [-1,1]){
      strand([[s*.147,.079,-.108],[s*.133,.22,-.128],[s*.088,.315,-.077],[s*.022,.348,0],
        [s*.089,.315,.072],[s*.117,.227,.127],[s*.154,.083,.094]],.014,0xd1ae76,6,19);
      oval(.042,.026,.073,0x496572,s*.038,.365,.018,s*.354);
    }
    span([.031,.344,0],[.131,.359,.052],.004,.004,brass,6);
    post(.032,.024,wicker,.216,.049,.005);
  });
}
