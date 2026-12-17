import * as T from 'three/webgpu';
import {SongStandardNodeMaterial} from '../tsl/material-base.js';
import {dressQuarryStone} from '../tsl/settlement-node.js';
import {createSeededRng} from './bianliang-static-merge.js';
import {musicCourt} from './music-plan.js';

const {PI,cos,sin,abs,round,max,min}=Math;
const {smoothstep}=T.MathUtils;
const grey=[0x817e72,0x848075,0x797970,0x76776d,0x87847c,0x81817a];
const buff=[0xb1a68e,0xa89e88,0xb5ac99,0xaaa18f,0xbdb4a1];
const deep=[0x625f55,0x565b56,0x54554b,0x67665d];
const mid=[0x888879,0x7a8378,0x918775,0x838474];
const stem=0x56605b,leaf=0x586862,pale=0xb8ac8a,dark=0x544f45;

// Worn slabs rather than a second plane floating above the pavement.
// The only continuous box underneath is the recessed mortar bed.
function floorSheet(){
  const random=createSeededRng(31719);
  const p=[],shades=[],indices=[],tone=new T.Color();
  const pick=a=>a[Math.floor(random()*a.length)];
  function corner(x,y,z,f=1){
    shades.push(tone.r*f,tone.g*f,tone.b*f);
    p.push(x,y,z);
    return p.length/3-1;
  }
  function quad(i,j,k,l){indices.push(i,j,k,i,k,l);}
  function slab(x,z,w,d,y,color,mosaic=false){
    // Do not lay paving under the north terrace or the lower gallery
    // foundations. Keep the edge cuts which abut their vertical risers.
    const outer=abs(x)+w*.5;
    if(outer<27.1&&abs(z+28.5)+d*.5<12.31)return;
    if(abs(abs(x)-40.5)+w*.5<6.137&&abs(z-4)+d*.5<23.335)return;
    const gap=mosaic?.0028:.005+random()*.0029;
    const u=w*.5-gap,v=d*.5-gap;
    if(u<.005||v<.005)return;
    const salt=.046*cos(.53*x-.176*z)+.031*sin(.625*z+.164*x);
    // Higher damp and moss near the coping and below the drip line.
    const h=max(abs(x)-15,abs(z-6)-13);
    const water=1-smoothstep(h,.15,2.393);
    const eave=1-smoothstep(abs(abs(x)-33.16),.12,1.218);
    const shade=1-smoothstep(abs(x),2.178,6.21);
    const moss=max(eave*.614,water)*(.511+.21*sin(x+z)+.236*random());
    tone.setHex(color).multiplyScalar((mosaic?.989:.923+.13*random())+salt+.033*shade);
    tone.r*=1-.37*moss;tone.g*=1-.175*moss;tone.b*=1-.314*moss;
    const level=y-.00237*random();
    const bevel=min(.017,u*.13,v*.13);
    const ring=(u,v,height,brightness)=>{
      const k=corner(x-u,height,z-v,brightness);
      corner(x-u,height,z+v,brightness);
      corner(x+u,height,z+v,brightness);
      corner(x+u,height,z-v,brightness);
      return k;
    };
    const i=ring(u-bevel,v-bevel,level,1);
    quad(i,i+1,i+2,i+3);
    const j=ring(u,v,y-.021,.524);
    for(let k=0;k<4;k++)quad(i+k,j+k,j+(k+1)%4,i+(k+1)%4);
  }
  // Stagger the long joints. Exact end cuts keep every border straight.
  function panel(left,right,north,south,w,d,y,palette,offset=true){
    const n=max(1,round((south-north)/d)),cols=max(1,round((right-left)/w));
    const pitch=(right-left)/cols,step=(south-north)/n;
    for(let j=0;j<n;j++)for(let i=-1;i<cols;i++){
      const x0=left+(i+(j%2&&offset?.5:0))*pitch;
      const x1=max(left,x0),x2=min(right,x0+pitch);
      if(x2<=x1+.052)continue;
      slab((x1+x2)*.5,north+(j+.5)*step,x2-x1,step,y,pick(palette));
    }
  }
  // Court dimensions are local to the centre of the enclosure.
  for(const s of [-1,1]){
    const wing=(a,b,n,h,w,d,pal=grey)=>panel(s<0?-b:a,s<0?-a:b,n,h,w,d,.14,pal);
    wing(34.37,53,-45,45,1.716,.942);
    wing(33.218,34.37,-45,45,.563,1.064,deep);
    wing(32.991,33.218,-45,45,.23,.748,buff);
    for(const [n,h] of [[-45,-12.43],[-9.57,2.567],[5.433,17.57],[20.43,45]]){
      wing(15.819,32.991,n,h,1.044,.491);
    }
    for(const t of [-11,4,19]){
      const d=t===4?1.433:1.43;
      const n=t-d,h=t+d;
      wing(15.819,32.991,n,n+.246,1.177,.246,deep);
      wing(15.819,32.991,h-.246,h,1.177,.246,deep);
      wing(15.819,32.991,n+.246,h-.246,.752,1.122,mid);
    }
    for(const [n,h] of [[-45,-7.528],[19.528,45]])wing(6,15.819,n,h,1.044,.491);
    wing(14.901,15.819,-7.528,19.528,.978,.454,deep);
  }
  panel(-6,6,-45,-42,1.306,.808,.14,grey);
  panel(-6,6,42,45,1.306,.808,.14,grey);
  for(const s of [-1,1]){
    const left=s>0?6:-14.901,right=s>0?14.901:-6;
    panel(left,right,-7.528,-7,1.084,.528,.14,deep);
    panel(left,right,19,19.528,1.084,.528,.14,deep);
  }
  // A flush, radial mosaic. The outer square is part of the same mesh
  // as its eight-petal centre, so even a high flying camera sees no flicker.
  function lotus(x,z,half){
    const steps=128,tau=2*PI/steps;
    const ring=(j,r,color,f=1)=>{
      const a=j*tau;
      tone.setHex(color);
      return corner(x+sin(a)*r*half,.259,z+cos(a)*r*half,f);
    };
    for(let i=0;i<steps;i++){
      const boundary=j=>.997/max(abs(cos(j*tau)),abs(sin(j*tau)));
      const cut=j=>.218+.512*Math.sqrt(max(0,1-abs(j%16-8)/8));
      const layers=[
        [()=>.002,()=>.138,pale],[()=>.139,()=>.184,dark],
        [()=>.186,cut,i%32<16?leaf:stem],[cut,()=>.762,buff[(i>>4)%5]],
        [()=>.764,()=>.799,leaf],[()=>.802,()=>.863,i%8<4?dark:pale],
        [()=>.865,()=>.913,stem],[()=>.916,boundary,mid[(i>>4)%4]],
      ];
      for(const [inner,outer,c] of layers){
        quad(ring(i,inner(i),c,.895),ring(i,outer(i),c),ring(i+1,outer(i+1),c),ring(i+1,inner(i+1),c,.895));
      }
    }
  }
  // Chancel steps cover the rest of the north run. Borders separate
  // the broad axial slabs from the darker brickwork underneath the roofs.
  function axis(a,b,centres){
    for(const s of [-1,1]){
      const strip=(l,r,w,d,pal)=>panel(s<0?-r:l,s<0?-l:r,a,b,w,d,.26,pal,false);
      strip(1.606,4.954,1.116,.824,buff);
      strip(4.954,5.087,.134,1.056,deep);
      strip(5.087,5.587,.5,.309,mid);
      strip(5.587,5.711,.125,1.056,deep);
      strip(5.711,6,.291,.612,buff);
    }
    let start=a;
    for(const z of centres){
      panel(-1.606,1.606,start,z-1.606,1.606,.942,.26,buff,false);
      lotus(0,z,1.606);
      start=z+1.606;
    }
    panel(-1.606,1.606,start,b,1.606,.942,.26,buff,false);
  }
  axis(-42,-7,[-9.86]);
  axis(19,42,[22.826,32.739]);
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(p,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(shades,3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

export function musicPaving(parent,light){
  const mat=dressQuarryStone(new SongStandardNodeMaterial({vertexColors:true,roughness:.887}));
  mat.name='教坊青砖与嵌石';
  light?.light(mat,{shade:.548,spill:.93});
  const pavement=new T.Mesh(floorSheet(),mat);
  pavement.name='music-court-paving';
  pavement.receiveShadow=true;
  pavement.position.set(musicCourt.x,musicCourt.y,musicCourt.z);
  pavement.userData.wardRange=[224,316];
  parent.add(pavement);
  return pavement;
}
