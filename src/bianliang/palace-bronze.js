import * as T from 'three/webgpu';
import {joinery,PI,half,signs,STONE,PAINT,LIGHT,METAL} from '../world/landmark-joinery.js';

const {sin,cos}=Math;
const bronze=12,patina=0x61604c,glint=0x957749,tin=0x75684e,dark=0x423c2c;
const lathe=(p,n=40)=>new T.LatheGeometry(p.map(([r,y])=>new T.Vector2(r,y)),n);
const pot=lathe([[0,1.319],[.426,1.344],[.716,1.396],[.953,1.543],[1.119,1.733],
  [1.19,1.883],[1.216,2.013],[1.205,2.149],[1.179,2.271],[1.062,2.411],
  [.998,2.456],[1.009,2.539],[1.186,2.586],[1.244,2.64],[1.243,2.708],[1.191,2.737],
  [1.06,2.736],[1.006,2.68],[.967,2.582],[.922,2.463],[.877,2.376],[0,2.371]],56);
const hoof=lathe([[.202,0],[.236,.043],[.218,.146],[.175,.211],[.143,.408],[.141,.608],
  [.191,.722],[.223,.776],[.212,.925],[.155,1.055],[0,1.108]],14);
const rim=new T.TorusGeometry(1,.031,6,48);
const eye=new T.SphereGeometry(1,9,5);
const curl=new T.TorusGeometry(.211,.072,8,22,PI);
const pin=new T.CylinderGeometry(1,1,1,12);
const pedestal=lathe([[1.598,-.126],[1.598,.147],[1.547,.198],[1.438,.198],
 [1.459,.258],[1.327,.292],[1.326,.426],[1.417,.463],[1.496,.52],
 [1.496,.621],[1.432,.672],[0,.672]],12);

export function castCenser(scale){
  const m=joinery(true);
  const {box,part}=m;
  const slab=0xaea690;
  box(0x898574,0,-.015,0,3.191,.194,3.191,STONE);
  part(pedestal,slab,0,.016,0,1,1,1,0,PI/12,0,STONE);
  part(pot,patina,0,0,0,1,1,1,0,0,0,bronze);
  const band=(y,r,h,c)=>part(rim,c,0,y,0,r,r,h,half,0,0,bronze);
  for(const [y,r,h,c] of [[.239,1.416,.743,tin],[.607,1.421,.864,0x81745e],
      [1.625,1.034,.883,tin],[1.926,1.214,.513,glint],[2.252,1.187,.772,glint],
      [2.443,1.029,.77,tin],[2.541,1.042,.677,glint],[2.66,1.241,.833,glint]])band(y,r,h,c);
  // Recessed lappets on the stone base and upright reliefs at the
  // shoulders of the three cast legs.
  for(let j=0;j<24;j++){
    const a=j*PI/12;
    m.frame(0,0,0,a);
    part(eye,0x948976,0,.391,1.264,.114,.098,.097,0,0,0,STONE);
    if(j%8===0){
      part(hoof,patina,0,.677,.914,1,1,1,-.214,0,0,bronze);
      part(eye,tin,0,1.494,.947,.201,.247,.105,.159,0,0,bronze);
      part(eye,glint,0,1.517,1.036,.071,.081,.049,0,0,0,bronze);
      part(pin,dark,0,.771,.905,.225,.04,.225,-.104,0,0,bronze);
    }
  }
  // Paired C-scrolls, bosses and ridges wrap the vessel. Face the
  // relief outwards instead of balancing a row of pegs on its side.
  for(let j=0;j<18;j++){
    const a=PI*j/9;
    m.frame(0,0,0,a);
    part(eye,tin,0,2.094,1.214,.141,.139,.068,0,0,0,bronze);
    part(eye,glint,0,2.103,1.257,.069,.074,.054,0,0,0,METAL);
    for(const s of signs){
      box(tin,s*.179,2.081,1.199,.026,.253,.067,bronze,0,.149*s);
      box(glint,s*.107,2.183,1.203,.159,.022,.067,bronze,0,0,-s*.347);
      box(patina,s*.117,2.016,1.199,.158,.021,.071,bronze,0,0,s*.424);
    }
    part(eye,tin,0,1.797,1.137,.089,.131,.038,.425,0,0,bronze);
  }
  m.reset();
  for(const side of signs){
    const x=side*1.113;
    for(const u of signs){
      const a=x+.211*u;
      part(pin,patina,a,2.924,0,.069,.459,.093,0,0,0,bronze);
      box(tin,a,2.725,0,.191,.161,.243,bronze);
      box(glint,a,3.053,0,.147,.048,.184,bronze);
    }
    part(curl,patina,x,3.137,0,1,1,1.296,0,0,0,bronze);
    box(dark,x,2.734,0,.596,.141,.204,bronze);
    box(glint,x,2.776,0,.634,.058,.272,bronze);
  }
  part(pin,0x584a3d,0,2.448,0,.954,.094,.954,0,0,0,STONE);
  for(let i=0;i<37;i++){
    const r=.078*Math.sqrt(i),a=2.39996*i;
    part(eye,i%7?0x504336:0x903b1d,r*cos(a),2.497,r*sin(a),.118,.052,.097,0,a,0,i%7?STONE:LIGHT);
  }
  for(let j=-1;j<=1;j++){
    const y=3.392-.112*j*j;
    const x=.193*j,z=j?-.119:.115;
    part(pin,0x61271e,x,(y+2.476)*.5,z,.02,y-2.476,.02,0,0,0,PAINT);
    part(pin,0xaf4121,x,y,z,.021,.043,.021,0,0,0,LIGHT);
    part(pin,0x89827b,x,y+.033,z,.022,.045,.022,0,0,0,STONE);
  }
  const geometry=m.finish();
  geometry.scale(scale,scale,scale);
  m.solid(0,-.091,0,3.21*scale,3.51*scale,3.21*scale,'censer');
  m.site.lights.push([0,2.66*scale,0,.091]);
  return {geometry,site:m.site};
}
