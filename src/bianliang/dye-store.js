import * as T from 'three/webgpu';
import {ink,gum,oak,brass,cedar,half,signs,PAINT,METAL,CLOTH}
  from '../world/landmark-joinery.js';
import {SongStandardNodeMaterial} from '../tsl/material-base.js';
import {pigments,fabricUV} from './dye-pattern.js';
import {dyeCourt as g} from './dye-plan.js';

const {cos,sin}=Math;
const bolt=new T.CylinderGeometry(1,1,1,18),cord=new T.TorusGeometry(1,.061,5,16);
const curtain={y:2.069,z:-3.789,w:11.963,h:11.963*299/3400};

export function loomScroll(m){
  const {part,box}=m,{y,z,w,h}=curtain;
  box(0x663728,0,y,z-.168,w+.706,h+.528,.254);
  box(0xb29162,0,y,z-.04,w+.419,h+.312,.054,CLOTH);
  if(!m.near)return;
  for(const s of signs){
    const x=(w*.5+.236)*s;
    box(ink,0,y+s*(h*.5+.174),z-.013,w+.543,.056,.067);
    box(brass,0,y+s*(h*.5+.092),z-.026,w+.321,.017,.047,METAL);
    part(bolt,ink,x,y,z,.05,h+.725,.05);
    for(const k of signs)part(bolt,brass,x,y+k*(h*.5+.327),z,.059,.084,.059,0,0,0,METAL);
    for(const a of signs)m.strut([s*3.411+a*1.181,y+h*.5+.211,z-.071],[s*3.411,4.134,z-.203],.022,.019,oak);
  }
  m.solid(0,y-h*.5-.246,z-.121,w+.734,h+.492,.279,'loom-scroll');
}

export function hangScroll(parent,light){
  const {w,h,y,z}=curtain;
  const mat=new SongStandardNodeMaterial({color:0xfff7e9,roughness:.907});
  if(typeof document!=='undefined'){
    const map=new T.TextureLoader().load('/assets/surfaces/sericulture.webp');
    map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
    mat.map=map;
  }
  light?.light(mat,{shade:.24,spill:1.406});
  const painting=new T.Mesh(new T.PlaneGeometry(w,h),mat);
  painting.receiveShadow=true;
  painting.name='sericulture-1977-5';painting.position.set(0,y,z);
  parent.add(painting);
  return painting;
}

export function roll(m,x,y,z,r,length,dye,angle=half){
  const {part}=m;
  part(bolt,pigments[dye],x,y,z,r,length,r,angle,0,0,CLOTH);
  if(!m.near)return;
  for(const s of signs){
    part(cord,0xe0bc79,x,y+cos(angle)*length*.292*s,z+sin(angle)*length*.292*s,
      r,r,r,angle-half,0,0,CLOTH);
    part(bolt,oak,x,y+cos(angle)*length*.5*s,z+sin(angle)*length*.5*s,
      r*.319,.083,r*.319,angle,0,0);
  }
}

function stock(m,z,kind){
  const {box}=m;
  const w=5.876,x=25.308;
  m.solid(x,0,z,1.277,2.96,w,'bolt-case');
  for(const k of [-1,-.333,.333,1]){
    const a=z+k*w*.5;
    for(const s of signs)box(gum,x+s*.551,1.516,a,.127,3.016,.103);
    box(cedar,x,1.512,a,1.196,3.019,.082);
  }
  for(let j=0;j<=4;j++){
    const y=.151+.716*j;
    box(j===4?gum:oak,x,y-.043,z,1.287,.088,w+.146);
    if(j===4)break;
    for(let b=0;b<3;b++){
      const v=z+(b-1)*w/3,id=kind*23+j*5+b;
      if(!m.near){
        box(pigments[id%6],x,y+.216,v,.936,.432,1.477,CLOTH);
        continue;
      }
      if(id%3===1){
        for(let l=0;l<3;l++){
          const len=1.443+.177*sin(id*2+l);
          const q=x-.087+.083*sin(l+id);
          box(pigments[(id+l)%6],q,y+.082+l*.167,v,.933,.166,len,CLOTH);
          box(0xc8a062,q-.468,y+.096+l*.167,v,.011,.025,len-.054,CLOTH);
          box(0x6e4e35,q,y+.089+l*.167,v+.296,.958,.173,.041,CLOTH);
        }
      }else{
        for(let l=0;l<5;l++){
          const a=v+(l-2)*.339,r=.151+.01*sin(b+l);
          const y0=y+r,k=(id+l)%6;
          m.frame(x,y0,a,-half);
          roll(m,0,0,0,r,1.206+.173*cos(l+id),k);
          if(l<4&&id%2===0)roll(m,.1685,.276,0,.155,1.131,(k+5)%6);
          m.reset();
        }
      }
    }
    box(ink,x-.649,y-.017,z,.102,.109,w+.178);
    box(0xaa7549,x-.701,y+.026,z,.019,.024,w+.138,PAINT);
  }
}

export const sales=[-7.61,.03,7.633];

function table(m,z,k){
  const {box}=m,x=21.484;
  box(cedar,x,.833,z,1.374,.108,5.963);
  m.solid(x,0,z,1.392,.903,5.974,'silk-counter');
  for(const s of signs){
    box(gum,x+.599*s,.706,z,.089,.147,5.793);
    for(const a of signs){
      box(gum,x+.561*s,.419,z+2.761*a,.138,.833,.149);
    }
    for(let j=0;j<3;j++)roll(m,x+.394-.4*j,1.041,z+s*1.961,.154,1.342,(k*5+j+(s+1)*2)%6);
    if(m.near){
      box(0x8a5730,x+.61*s,.31,z,.066,.09,5.557);
      box(0xcf9d5a,x+.647*s,.687,z,.016,.029,5.71,METAL);
    }
  }
  if(m.near){
    for(let j=-13;j<=13;j++){
      box(0xaa8457,x-.697,.843,z+.093*j,.014,j%5?.032:.069,.009,METAL);
    }
  }
}

// An open sample bends over the counter, with its last band hanging
// free. Samples on all three counters share one texture and draw call.
export function showSamples(parent,material){
  const pos=[],uv=[],color=[],index=[];
  for(let i=0;i<sales.length;i++){
    const z=sales[i];
    const rows=[[22.097,.897],[20.914,.897],[20.83,.893],[20.787,.861],[20.779,.799],[20.747,.533],[20.724,.211]];
    const start=pos.length/3;
    for(let j=0;j<rows.length;j++){
      const [x,y]=rows[j],free=j>=5;
      for(let k=0;k<=24;k++){
        const a=k/24,bend=free?sin(a*26+i)*.03:0;
        pos.push(x+bend,y+bend*.54,z+(a-.5)*2.092);
        fabricUV(uv,i+1,a,[.414,.761,.783,.797,.818,.902,1][j]);
        color.push(1,.985,.961);
        if(k>0&&j>0){
          const n=start+j*25+k;
          index.push(n-26,n,n-25,n,n-26,n-1);
        }
      }
    }
  }
  const geo=new T.BufferGeometry();
  for(const [key,a,n] of [['position',pos,3],['uv',uv,2],['color',color,3]]){
    geo.setAttribute(key,new T.Float32BufferAttribute(a,n));
  }
  geo.setIndex(index);geo.computeVertexNormals();
  const panel=new T.Mesh(geo,material);
  panel.name='samples-of-silk';panel.receiveShadow=true;
  parent.add(panel);
  return panel;
}

export function clothStore(m){
  for(let j=0;j<3;j++){
    stock(m,sales[j],j);
    table(m,sales[j],j);
  }
  if(!m.near)return;
  for(let j=0;j<16;j++){
    const x=g.wing-2.019,z=(j-7.5)*1.437;
    m.part(bolt,0xb59151,x,3.661,z,.03,1.247,.03,half);
    m.box(pigments[(5*j)%6],x,3.139,z,.056,1.098,1.148,CLOTH);
    for(const h of [2.646,2.711]){
      m.box(0xc4a16b,x-.032,h,z,.018,.023,1.142,CLOTH);
    }
  }
  m.box(cedar,g.wing-2.019,3.744,0,.12,.124,23.021);
}
