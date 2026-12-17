import * as THREE from 'three/webgpu';
import { patch } from './garden-surface.js';

const {sin, cos, PI}=Math;

// The base fence and gate are still present on the far bank. These near
// sections share their centrelines, including the skew of the wicket.
function culm(y0,y1,r,interval,hue,seed,sides=10){
  const rings=[[y0,.97,.48]], color=new THREE.Color(hue);
  for(let y=y0+interval*.71;y<y1-.046;y+=interval*(1+.13*sin(y*51+seed))) {
    rings.push([y-.023,.974,.87],[y-.009,1.028,.57],[y,1.112,1.21],[y+.012,1.024,1.13]);
  }
  // Rolled edge, pale cut and the dark hollow inside the cane.
  rings.push([y1-.011,1,.96],[y1,1,1.09],[y1,.707,1.18],[y1-.068,.704,.22]);
  const pos=[], rgb=[], uv=[], idx=[];
  for(let j=0;j<rings.length;j++){
    const [y,k,f]=rings[j],t=(y-y0)/(y1-y0);
    const lip=j>=rings.length-3;
    for(let i=0;i<=sides;i++) {
      const u=i/sides,a=2*PI*u;
      const d=r*k*(1+.033*cos(a*3+seed)+.013*sin(a*4-9*y));
      const cut=lip?.008*(cos(a+seed)+.53*sin(3*a-seed)):0;
      pos.push(d*sin(a),y+cut,d*cos(a));
      const h=(.8+.17*sin(a*3+seed)+.21*t+.065*cos(8*a-y*.94)) * f;
      const tan=lip ? .86 : .37*sin(a-seed)**8;
      rgb.push((color.r+tan*.28)*h,(color.g+tan*.127)*h,(color.b+tan*.079)*h);
      uv.push(u,t);
      if(j && i<sides){
        const b=j*(sides+1)+i,p=b-sides-1;
        idx.push(p,p+1,b,b,p+1,b+1);
      }
    }
  }
  const g=new THREE.BufferGeometry();
  for(const [key,data,dim] of [['position',pos,3],['uv',uv,2],['color',rgb,3]]) {
    g.setAttribute(key,new THREE.Float32BufferAttribute(data,dim));
  }
  g.setIndex(idx);
  g.computeVertexNormals();
  return patch(g);
}

export function lashGate(place) {
  place(culm(-1.324,1.324,.052,.356,0x8c944c,4,12),0xffffff,0,-.06,0,0,0,-PI*.5);
  place(culm(-1.253,1.253,.039,.334,0xb1965f,3,12),0xffffff,0,-.26,0,0,0,-PI*.5);
  for(const s of [-1,1]){
    const x=s*1.148;
    place(culm(-2.672,.029+.027*s,.062,.343,s<0?0x879745:0x788544,s,14),0xffffff,x,0,0);
    for(const [y,reach] of [[-.06,.054],[-.26,.041]]){
      // Two opposing hitches cross at the face of the upright. The flat
      // turns wrap the post just underneath the rail, taking its weight.
      for(const k of [-1,1]) {
        for(let i=0;i<2;i++) {
          const ring=new THREE.TorusGeometry(.071,.007,5,18);
          ring.scale(1.32,1,.91);
          place(patch(ring),i?0xb69963:0x95683f,x,y+(i-.5)*.0136,0,PI/2,0,k*.806);
        }
      }
      for(let j=0;j<3;j++){
        const ring=new THREE.TorusGeometry(.064,.006,5,16);
        place(patch(ring),j===1?0xc3995b:0x8c6141,x,y-reach-.012*j,0,PI/2,.08*s,.03*s);
      }
      const tail=new THREE.CatmullRomCurve3([
        new THREE.Vector3(x,y-reach-.013,.061),
        new THREE.Vector3(x+.026*s,y-reach-.017,.064),
        new THREE.Vector3(x+.044*s,y-reach-.061,.055),
        new THREE.Vector3(x+.032*s,y-reach-.098,.068),
      ]);
      place(patch(new THREE.TubeGeometry(tail,7,.006,4)),0x997445,0,0,0);
    }
  }
}

export function fenceDetails(part,item) {
  const cane=item('cane',part((box,place)=>{
    place(culm(-.154,1.025,.041,.368,0x9fa05b,7,8),0xffffff,0,0,0);
  }));
  // One binding mesh per stake, independent of the varying cut height.
  const lash=item('lash',part((box,place)=>{
    for(const y of [.26,.62,.98]){
      for(const s of [-1,1]){
        const hoop=new THREE.TorusGeometry(.044,.008,3,8);
        hoop.scale(1.25,1,.72);
        place(patch(hoop),s>0?0xae8553:0x966d43,0,y+.003*s,0,PI/2,0,s*.682);
      }
    }
  }));
  return [cane,lash];
}
