import * as T from 'three/webgpu';
import {SongStandardNodeMaterial} from '../tsl/material-base.js';

const {sqrt,pow,min,max,hypot,sin,cos,round,abs,atan2}=Math;
const clamp=v=>max(0,min(1,v));
const smooth=v=>{v=clamp(v);return v*v*(3-2*v);};
const cache=new Map();

// Sculpted dies in local coordinates. The height field supplies the
// changing specular highlight, recess shadow and worn clay at each lip.
function dome(x,y,a,b){
  const t=1-x*x/(a*a)-y*y/(b*b);
  return t<=0?0:sqrt(t);
}
function bead(d,r,w){
  return sqrt(max(0,1-((d-r)/w)**2));
}
function figure(x,y,pose){
  const u=abs(x),a=hypot(x,y-.341);
  const chest=dome(x,y-.01,.266,.346);
  const forearm=dome(x+(y+.122)*.446,y+.128,.24,.081);
  const other=dome(x-(y+.122)*.446,y+.128,.24,.081);
  let h=max(.577*chest,
    .398*dome(u-.245+y*.319,y-.014,.076,.218),
    .633*dome(x,y+.274,.451,.136),
    .662*dome(x,y+.356,.344,.083));
  if(pose%2)h=max(h,.691*forearm,.712*dome(x-.092,y+.122,.102,.066));
  else h=max(h,.714*other,.576*dome(x-.287,y,.062,.116));
  // Halo, crown and side lobes. The small folds stop at the robe hem.
  h=max(h,.201*bead(a,.248,.025),.154*bead(a,.337,.021),.142*dome(x,y-.341,.25,.25));
  h=max(h,.952*dome(x,y-.341,.146,.175),.748*dome(x,y-.466,.149,.112),
    .581*dome(x,y-.571,.077,.077),.444*dome(u-.135,y-.31,.037,.077));
  h=max(h,.514*dome(x,y+.48,.463,.054),
    (.474+.163*cos(x*51))*dome(x,y+.578,.414,.105));
  if(y<.199&&y>-.241)h+=.05*chest*cos((y+.87*x-.298*u)*42);
  if(y>.279&&y<.427&&u<.112)h+=.074*dome(x,y-.327,.046,.058)-.11*dome(u-.061,y-.362,.041,.02);
  return h;
}
function relief(x,y,kind,iron){
  const d=max(abs(x),abs(y)),r=hypot(x,y);
  const edge=smooth((.992-d)*20);
  const rim=.193*bead(d,.886,.046);
  if(iron&&kind%3!==1){
    const t=atan2(y,x);
    const petals=dome(r-.496,0,.122+.156*(.5+.5*cos(t*(kind%2?10:8))),1);
    const h=max(bead(r,.773,.038)*.355,.506*petals,.783*dome(x,y,.226,.226),
      .442*bead(r,.283,.038));
    return (.242+rim+.604*h)*edge;
  }
  const cell=.33-.257*smooth((.782-r)*23);
  let buddha=figure(x,y,kind);
  if(iron){
    buddha=max(buddha,.663*figure((abs(x)-.521)*2.279,(y+.069)*1.94,kind+1));
  }
  return (cell+rim+.163*bead(r,.796,.034)+.635*buddha)*edge;
}

function mapped(data,w){
  const map=new T.DataTexture(data,w,w);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.generateMipmaps=true;
  map.anisotropy=4;
  map.minFilter=T.LinearMipmapLinearFilter;
  map.magFilter=T.LinearFilter;
  map.needsUpdate=true;
  return map;
}

function dies(iron){
  if(cache.has(iron))return cache.get(iron);
  const unit=128,w=4*unit,size=w*w;
  const heights=new Float32Array(size),tint=new Float32Array(size);
  const colour=new Uint8Array(size*4),normal=new Uint8Array(size*4);
  let seed=iron?9760:9539;
  const noise=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  for(let j=0;j<w;j++)for(let i=0;i<w;i++){
    const k=i+j*w,s=(i>>7)+4*(j>>7);
    const x=(i%unit+.5)*2/unit-1,y=(j%unit+.5)*2/unit-1;
    const fleck=noise(),grain=sin(37*x-58*y+7*sin(19*x+41*y));
    const chip=max(0,sin(x*26+y*17+s)*cos(x*12-y*24)-.744);
    const h=relief(x,y,s,iron);
    heights[k]=max(0,h+.021*(fleck-.5)+.006*grain-.411*chip);
    tint[k]=(.936+.076*sin(s*2.81))*(.943+.042*grain+.101*fleck-.53*chip);
  }
  const at=(x,y)=>heights[((y+w)%w)*w+(x+w)%w];
  for(let j=0;j<w;j++)for(let i=0;i<w;i++){
    const k=i+j*w,v=4*k,h=heights[k];
    const a=at(i-1,j),b=at(i+1,j),c=at(i,j-1),d=at(i,j+1);
    const occlusion=max(0,(at(i-4,j)+at(i+4,j)+at(i,j-4)+at(i,j+4))*.25-h);
    const patina=tint[k]*(.561+.778*h)*(1-min(.47,occlusion*1.28));
    const boundary=1-smooth(h*11);
    const base=iron?[151,94,61]:[202,184,153];
    for(let n=0;n<3;n++)colour[v+n]=min(255,round(base[n]*patina+boundary*(iron?14:5)));
    colour[v+3]=255;
    const dx=(a-b)*6.1,dy=(c-d)*6.1,scale=127/hypot(dx,dy,1);
    normal[v]=round(128+dx*scale);
    normal[v+1]=round(128+dy*scale);
    normal[v+2]=round(128+scale);
    normal[v+3]=255;
  }
  const map=mapped(colour,w),normalMap=mapped(normal,w);
  map.colorSpace=T.SRGBColorSpace;
  const result={map,normalMap};
  cache.set(iron,result);
  return result;
}

export function glazedBricks(iron){
  const mat=new SongStandardNodeMaterial({...dies(iron),vertexColors:true,side:T.DoubleSide,
    roughness:iron?.467:.722,metalness:iron?.148:.055});
  mat.normalScale.setScalar(iron?.812:.944);
  mat.name=iron?'brown-glazed-lotus':'fan-votive-tile';
  return mat;
}

// One skin for the whole tower. Face coordinates follow the corner
// posts, so an integer number of bricks always fits between two posts.
export function brickPanels(p){
  const positions=[],uv=[],indices=[],colors=[];
  function face(a,level,apothem,opening,inside=false){
    const {spring,doorway,halfWidth,radius,y,i}=level;
    const h=level.eave;
    const half=halfWidth*apothem/radius,c=cos(a),s=sin(a);
    const span=opening?doorway*.5:0;
    const size=p.sides===8?.487:.413;
    const count=round(2*half/size);
    const rows=round(h/size);
    const salt=.953+.063*cos(i*4.57+a*3.51);
    function vertex(x,t){
      const u=(x/half+1)*.5,v=t/h;
      const shade=(1-.378*pow(v,3.66)-.28*pow(1-v,12)-.106*pow(abs(u*2-1),7))*salt;
      positions.push(c*x+s*apothem,y+t,c*apothem-s*x);
      uv.push((u*count+i)*.25,v*rows*.25);
      colors.push(shade,shade*(.96+.04*s),shade*.946);
    }
    function strip(left,right,n,low){
      for(let layer=0;layer<4;layer++){
        const start=positions.length/3;
        for(let j=0;j<=n;j++){
          const x=left+(right-left)*j/n,b=low(x);
          const at=k=>b+(h-b)*[0,.19,.665,.823,1][k];
          vertex(x,at(layer));
          vertex(x,at(layer+1));
          if(j===n)continue;
          const k=start+2*j;
          if(inside)indices.push(k,k+1,k+2,k+1,k+3,k+2);
          else indices.push(k,k+2,k+1,k+1,k+2,k+3);
        }
      }
    }
    if(!opening)strip(-half,half,6,()=>0);
    else{
      strip(-half,-span,3,()=>0);
      strip(span,half,3,()=>0);
      strip(-span,span,18,x=>spring+sqrt(max(0,span*span-x*x)));
    }
  }
  function finish(){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    g.setIndex(indices);
    g.computeVertexNormals();
    g.computeBoundingBox();g.computeBoundingSphere();
    return g;
  }
  return {face,finish};
}
