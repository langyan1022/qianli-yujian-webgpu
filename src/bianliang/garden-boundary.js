import * as T from 'three/webgpu';
import {joinery,signs,half,STONE,LIME,PAINT} from '../world/landmark-joinery.js';
import {skyline} from './distance-detail.js';
import {abutments} from './jinglong-deck.js';

// Each coping has its own metre-based UVs. The tile shader supplies the
// barrel and pan courses without a separate mesh for every ceramic piece.
export function coping(m,len,z,y,drop){
  const shoulder=y-drop,g=new T.BufferGeometry(),pts=[],uv=[],indices=[];
  for(const s of signs){
    const start=pts.length/3;
    for(const t of [0,.61,1])for(const k of signs){
      pts.push(k*len*.5,y-drop*t*(1.278-.278*t),s*z*t);
      uv.push(k*len*.5/(48*.236),t*z/(16*.344));
    }
    for(let j=0;j<2;j++){
      const i=start+2*j;
      if(s>0)indices.push(i,i+2,i+3,i,i+3,i+1);
      else indices.push(i,i+3,i+2,i,i+1,i+3);
    }
    m.box(0x3e4541,0,shoulder-.044,s*(z-.062),len,.135,.141,STONE);
  }
  g.setAttribute('position',new T.Float32BufferAttribute(pts,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setIndex(indices);
  g.computeVertexNormals();
  m.surface(g,0x424e4b,true);
  m.box(0x39413b,0,y+.061,0,len+.043,.166,.221,STONE);
  m.box(0x717264,0,y+.165,0,len+.082,.058,.137,STONE);
}
function curtain(len,h,thin,near=true){
  const m=joinery(near),{box}=m,w=thin?.894:2.436;
  const e=h-(thin?.457:.617),base=thin?.917:1.528,face=w*.5;
  box(0x575348,0,(base-1.413)*.5,0,len,base+1.413,w+.163,STONE);
  box(0x84786a,0,base,0,len+.031,.193,w+.258,STONE);
  box(0xa1957f,0,base+.137,0,len+.012,.083,w+.334,STONE);
  box(thin?0xcebda0:0xb69572,0,(e+base)*.5,0,len,e-base,w,LIME);
  box(0x763728,0,e-.299,0,len,.238,w+.108,PAINT);
  box(0x4a3430,0,e-.121,0,len+.019,.191,w+.394);
  const tip=face+.394;
  box(0x4b443a,0,e-.025,0,len+.032,.17,tip*2-.102,STONE);
  box(0x646152,0,(e+h)*.5-.087,0,len,.186+h-e,.31,STONE);
  coping(m,len+.081,tip,h,h-e);
  const count=Math.max(1,Math.round(len/(thin?6.145:8.18)));
  const pitch=len/count;
  if(near)for(let i=0;i<=count;i++){
    const x=(i-count/2)*pitch;
    box(thin?0xb4a489:0xa78b69,x,e*.5,0,.446,e-.195,w+.137,LIME);
    box(0x655d53,x,base*.5,0,.572,base+.138,w+.283,STONE);
    box(0x938371,x,base+.141,0,.648,.157,w+.359,STONE);
    box(0x703125,x,e-.488,0,.532,.139,w+.209,PAINT);
    box(0x53281b,x,e-.316,0,.685,.202,w+.288);
    if(i===count)continue;
    for(const k of signs){
      const v=k*(face+.104);
      for(let j=0;j<4;j++){
        const tone=[0x807461,0x746758,0x796d5e,0x706659][(i*5+j)%4];
        box(tone,x+(j+.5)*pitch/4,base-.268,v,pitch/4-.024,.313,.063,STONE);
      }
      box(0x8f866f,x+.5*pitch,base+.307,k*(face+.014),pitch-.552,.069,.071,STONE);
    }
  }
  m.solid(0,-1,0,len,h+1.091,w+.166,'courtyard-wall');
  return {geometry:m.finish(),site:m.site};
}

export function gardenBoundary(kit,x,z,y,alongX,len,h,thin=false){
  const entry=kit.landmark(x,y,z,alongX?0:half,len*.5,'garden-boundary',()=>curtain(len,h,thin));
  skyline(entry.geometry,441,()=>curtain(len,h,thin,false).geometry);
  return entry;
}
export function outerGardens(kit,y){
  const run=(x,z0,z1,h)=>gardenBoundary(kit,x,(z0+z1)*.5,y,false,z1-z0,h);
  run(-340,-725,-551,5.2);
  for(const a of abutments){
    const east=a.sign>0,h=east?5.4:5.2;
    run(a.x,-721,a.z-a.depth*.5+.221,h);
    run(a.x,a.z+a.depth*.5-.221,east?-599:-553,h);
  }
  run(155,-563,-545.6,5.4);
  run(425,-726,-420,5.4);
  gardenBoundary(kit,329.9,-420,y,true,189.8,5.4);
}
