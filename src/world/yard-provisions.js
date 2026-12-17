import * as THREE from 'three/webgpu';
import {clamp,diffuseColor,dot,instanceIndex,positionGeometry,sin,smoothstep,vec2,vec3} from 'three/tsl';
import {GLOBAL_WIND_UNIFORMS} from '../wind-field.js';
import {SongStandardNodeMaterial} from '../tsl/material-base.js';
import {scan} from '../tsl/surface-maps.js';
import {millBase} from './yard-mill.js';
import {part} from './painted-part.js';

function stoneFinish() {
  const mat=new SongStandardNodeMaterial({roughness:.87,side:THREE.DoubleSide,vertexColors:true});
  mat.name='hand-chiselled-granite';
  // Stone speckles follow the rotating upper stone, including the mill eye.
  const p=positionGeometry;
  const grit=scan('aerial_rocks_02',vec2(p.x.add(p.y.mul(.783)),p.z.sub(p.y.mul(.617))).mul(1.42));
  const grain=clamp(dot(grit.albedo,vec3(1.77,2.03,1.58)).add(.31),.42,1.48);
  mat.postDiffuseColorNode=()=>diffuseColor.rgb.mul(grain);
  mat.roughnessNode=grit.roughness.mul(.31).add(.546);
  return mat;
}

function wovenMat() {
  const g=new THREE.BufferGeometry();
  const p=[],idx=[],uv=[],colors=[],tint=new THREE.Color();
  // Weave thin strips over and under alternate warp threads. The edge
  // enters the bound double bamboo rim. All rows terminate inside it.
  const stride=.034;
  for (let side=0;side<2;side++) for(let i=-23;i<=23;i++) {
    const a=i*stride;
    const span=Math.sqrt(.793**2-a*a);
    const n=Math.ceil(span/stride);
    for(let j=-n;j<=n;j++) {
      const v=Math.max(-span,Math.min(span,j*stride));
      const h=.039+(((i+j+side)&1)?.003:-.003);
      const k=p.length/3;
      tint.setHex([0xc99855,0xc09557,0xa87d43,0xb98444,0xdaa661][Math.abs(17*i+3*side)%5]);
      tint.multiplyScalar(.92+.084*Math.sin(15*i+3*j));
      for(const sign of [-1,1]){
        const u=a+sign*stride*.479;
        if(side)p.push(u,h,v);
        else p.push(v,h,u);
        colors.push(tint.r,tint.g,tint.b);
        uv.push(u,v);
      }
      if(j===-n)continue;
      if (side)idx.push(k-2,k,k-1,k-1,k,k+1);
      else idx.push(k-2,k-1,k,k-1,k+1,k);
    }
  }
  g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function harvest() {
  return part((box,place)=>{
    place(new THREE.CylinderGeometry(.807,.797,.067,52),0x8a673e,0,-.003,0);
    place(wovenMat(),0xcd8c44,0,0,0);
    for(const [h,r,color] of [[.059,.803,0x915b2c],[.084,.804,0xbc8742],[.11,.804,0xc28c45]]){
      place(new THREE.TorusGeometry(r,.019,5,56),color,0,h,0,Math.PI*.5);
    }
    for(let i=0;i<32;i++){
      const a=i*Math.PI/16;
      box(.023,.085,.044,0x8a6035,.806*Math.sin(a),.085,.806*Math.cos(a),0,a);
    }
    // The open side takes a basket. Split apricots dry in the sun.
    for(let i=0;i<76;i++) {
      const a=i*2.39996,r=Math.sqrt(i)*.076;
      const x=r*Math.cos(a)-.044,z=r*Math.sin(a)+.029;
      if(Math.hypot(x-.24,z+.116)<.307)continue;
      const tone=[0xc88737,0xb37231,0xbb4d20,0xe5a842][i%4];
      const rad=.049+.009*Math.sin(i*5.1);
      const flesh=new THREE.SphereGeometry(rad,7,4).scale(1,.624,.887);
      place(flesh,tone,x,.069,z,.123,a);
      place(new THREE.CircleGeometry(.019,7),0x854021,x,.099+.005*Math.sin(i*5.1),z,-Math.PI*.5);
    }
  });
}

function clothesline() {
  return part((box,place)=>{
    const cane=0x8d844b, knots=0x74502e;
    for(const side of [-1,1]){
      const x=.8*side;
      for(const k of [-1,1]) {
        const tilt=-k*.166;
        place(new THREE.CylinderGeometry(.023,.034,2.135,8),cane,x,.835,k*.129,tilt);
        for(let j=0;j<5;j++){
          const y=.33+j*.338;
          place(new THREE.CylinderGeometry(.032,.034,.026,8),0x655c34,x,y,k*(.129-(y-.835)*.167),tilt);
        }
      }
      for(let i=0;i<5;i++)
        place(new THREE.TorusGeometry(.069,.012,5,13),knots,x,1.648+i*.019,0,Math.PI*.5,0,.09);
    }
    place(new THREE.CylinderGeometry(.026,.028,1.969,9),cane,0,1.728,0,0,0,Math.PI*.5);
    for(const x of [-.66,-.22,.173,.589])box(.023,.092,.095,knots,x,1.754,0,0,0,x*.24);
  });
}

function fabric() {
  return part((box,place)=>{
    for (const [u,w,l,col] of [[-.437,.507,.85,0x587b84],[.369,.61,1.113,0xcab58d]]) {
      for(const side of [-1,1]){
        const g=new THREE.PlaneGeometry(w,l,19,15);
        const p=g.attributes.position, tint=new THREE.Color(), colors=[];
        for(let j=0;j<p.count;j++) {
          const t=.5-p.getY(j)/l, x=p.getX(j);
          const folds=.034*Math.cos(x*39+u*17+t*.88)+.013*Math.sin(61*x+2*t)+.032*Math.cos(x*9+t*3.54);
          const fall=t*(l+(side<0?-.229:0)+.027*Math.sin(25*x+u*4.1));
          p.setXYZ(j,x+t*.034*Math.sin(8*x+9*u),1.759-fall,side*(.034+t*.036)+t*folds);
          tint.setHex(((j/20|0)===14||j%20===0||j%20===19)?0x594937:col);
          tint.multiplyScalar(1.022+.154*Math.cos(39*x+t*.88));
          colors.push(tint.r,tint.g,tint.b);
        }
        g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
        g.computeVertexNormals();
        place(g,col,u,0,0);
      }
      box(w,.019,.073,col,u,1.754,0);
    }
  });
}

function clothSurface() {
  const m=new SongStandardNodeMaterial({roughness:.91,vertexColors:true,side:THREE.DoubleSide});
  const {uWindTime:t,uWindStrength:strength}=GLOBAL_WIND_UNIFORMS;
  const p=positionGeometry;
  const weight=smoothstep(.09,1.16,p.y.negate().add(1.76));
  const angle=t.mul(1.87).add(p.x.mul(4.82)).add(p.y.mul(3.73)).add(instanceIndex.toFloat().mul(1.867));
  const breeze=sin(angle).mul(.077).add(.12).mul(strength.add(.19)).mul(weight);
  m.localPositionNode=p.add(vec3(breeze.mul(.22),breeze.mul(breeze).mul(.76),breeze));
  return m;
}

export function workTools(item) {
  const quern=item('mill',millBase());
  quern.material=stoneFinish();
  const mat=item('sun-drying',harvest());
  const rack=item('bamboo-crossbar',clothesline());
  const cloth=item('washing',fabric());
  cloth.material=clothSurface();
  return function dress(place,d){
    if(d.mill)place(quern,d.mill.u,d.mill.y,d.mill.v);
    if(d.tray) {
      const [x,y,z,s,tip,roll]=d.tray;
      place(mat,x,y,z,0,s,1,s,tip,roll);
    }
    if(d.wash) {
      place(rack,...d.wash);
      place(cloth,...d.wash);
    }
  };
}
