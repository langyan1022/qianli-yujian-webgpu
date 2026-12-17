import * as T from 'three/webgpu';
import {ink,cedar,oak,gum,brass,half,signs,STONE,PAINT,METAL,CLOTH} from '../world/landmark-joinery.js';
import {vats} from './dye-plan.js';
import {pigments} from './dye-pattern.js';

const {PI,sin,cos}=Math;
const wood=0x975730,iron=0x3f3932;
const pipe=new T.CylinderGeometry(1,1,1,12);
const rim=new T.TorusGeometry(1,.034,8,40).rotateX(half);
const hoop=new T.CylinderGeometry(1,1,1,40,1,true);
const curve=points=>new T.LatheGeometry(points.map(([x,y])=>new T.Vector2(x,y)),40);
const pot=curve([[.001,.013],[.502,.013],[.564,.044],[.581,.117],[.688,.677],
  [.718,.798],[.734,.843],[.718,.882],[.684,.89],[.654,.862],[.631,.764],[.514,.097],[.001,.097]]);
const jar=curve([[.001,0],[.208,0],[.213,.045],[.247,.068],[.301,.223],[.319,.46],[.303,.588],
  [.268,.627],[.165,.67],[.157,.695],[.188,.712],[.185,.756],[.143,.743],[.127,.686]]);
const bigHoop=new T.TorusGeometry(.15,.021,7,20);
const stains=[0x37394d,0x6f352b,0xa46f2e,0x334a45,0x865448,0x553643];

export const liquor=.759,vatReach=1.059;

export function dyeJar(m,u,v,k,scale=1,y=0){
  const {part}=m;
  if(!m.near){
    part(pipe,0x75543d,u,y+.356*scale,v,.288*scale,.702*scale,.288*scale,0,0,0,STONE);
    return;
  }
  const c=[0x5b3929,0x896642,0x525441,0x774029][k%4];
  part(jar,c,u,y-.006*scale,v,scale,scale,scale,0,0,0,STONE);
  part(pipe,0xb4945e,u,y+.774*scale,v,.21*scale,.042*scale,.21*scale,0,0,0,CLOTH);
  part(pipe,0x4c3723,u,y+.811*scale,v,.058*scale,.044*scale,.058*scale);
  for(const h of [.649,.757]){
    part(rim,0xaa8152,u,y+h*scale,v,.211*scale,.341*scale,.211*scale,0,0,0,CLOTH);
  }
  m.box(0xcbad76,u,y+.446*scale,v+.308*scale,.151*scale,.151*scale,.023*scale,CLOTH,0,0,PI/4);
  m.box(stains[k%6],u,y+.447*scale,v+.323*scale,.079*scale,.079*scale,.021*scale,PAINT,0,0,PI/4);
}

function tub(m,u,v,dye){
  const {part,box}=m;
  m.frame(u,0,v);
  m.solid(0,0,0,1.366,.885,1.36,'dye-vat');
  if(!m.near){
    part(pipe,0x70452e,0,.431,0,.702,.871,.702);
    part(pipe,stains[dye],0,.867,0,.652,.015,.652,0,0,0,PAINT);
    m.reset();
    return;
  }
  part(pot,wood);
  for(let i=0;i<32;i++){
    const a=i*PI/16,x=sin(a),z=cos(a);
    m.strut([x*.568,.064,z*.568],[x*.708,.791,z*.708],.014,.014,0x4a291b);
  }
  for(const [h,r,w] of [[.132,.605,.064],[.36,.645,.045],[.698,.711,.063],[.794,.729,.041]]){
    part(hoop,iron,0,h,0,r,w,r,0,0,0,METAL);
    for(let j=0;j<8;j++){
      const a=j*PI/4;
      box(0x82643d,sin(a)*r,h,cos(a)*r,.033,.023,.037,METAL,0,a);
    }
  }
  part(rim,0x7c4a2b,0,.87,0,.694,.656,.694);
  for(const s of signs){
    box(iron,0,.711,s*.714,.168,.118,.061,METAL);
    part(bigHoop,0x795831,0,.618,s*.764,.842,.842,.842,0,0,0,METAL);
    box(brass,0,.718,s*.756,.048,.054,.056,METAL);
    for(let j=0;j<5;j++){
      const a=.197*j+dye+1.69*s,x=sin(a),z=cos(a);
      const length=.045+.182*((j*7+dye)%9)/9;
      m.strut([x*.728,.831,z*.728],[x*(.728-length*.17),.831-length,z*(.728-length*.17)],
        j%2?.018:.027,.017,stains[dye],PAINT);
    }
  }
  m.reset();
}

// Facing the street the workers stand to the east of each vat.
// Small jars and the decanting table sit against the shaded back wall.
export function dyeTools(m){
  for(const {u,v,dye} of vats)tub(m,u,v,dye);
  const {box}=m;
  for(let j=-1;j<=1;j++){
    const x=-25.332,z=j*7.869;
    m.solid(x,0,z,1.122,1.899,6.785,'pigment-rack');
    for(const s of signs)for(const k of signs){
      box(gum,x+.447*s,.868,z+3.249*k,.126,1.727,.125);
    }
    for(const h of [.128,1.178]){
      box(oak,x,h-.043,z,1.112,.09,6.817);
      if(!m.near)continue;
      for(let k=0;k<7;k++){
        const v=z+(k-3)*.932,n=(j+2)*7+k;
        if(h>1&&n%5===0)continue;
        dyeJar(m,x+.1*sin(k*4.32),v,n,.817+.263*sin(n*1.732+h*2),h);
      }
    }
    box(cedar,x+.482,1.092,z,.134,.148,6.647);
    if(m.near){
      box(ink,x-.618,2.53,z,.213,.142,6.612);
      for(const k of signs)box(gum,x-.443,2.53,z+k*3.061,.522,.097,.159);
      box(gum,x-.26,2.557,z,.086,.146,6.612);
      for(let i=0;i<7;i++){
        const v=z+(i-3)*.816,h=1.272+.29*sin(i+j);
        m.strut([x-.29,2.578,v],[x+.187,2.578+h*.076,v],.073,.071,cedar);
        m.part(pipe,0xddbb81,x+.175,2.478,v,.071,.319,.071,0,0,half,CLOTH);
        box(pigments[(i+6+j)%6],x+.319,2.373,v,.037,.536,.382,CLOTH);
      }
    }
  }
}

// All six surfaces use a single draw. Only the circle underneath a
// moving length of silk needs its positions and normals updated.
export function dyeLiquid(parent){
  const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.237,metalness:.259});
  const geo=new T.BufferGeometry();
  const p=[],n=[],colors=[],indices=[],patches=new Map();
  const shade=new T.Color(),edge=.637;
  for(const [i,{u,v,dye,worker}] of vats.entries()){
    const start=p.length/3,steps=worker?38:5,sides=worker?94:44;
    function point(x,z,f){
      const wall=f**9;
      p.push(u+x,liquor+wall*.007,v+z);
      n.push(-.145*wall*x,1,-.145*wall*z);
      shade.setHex(pigments[dye]).multiplyScalar(.419-.258*f**4+.014*sin(29*x+17*z));
      colors.push(shade.r,shade.g,shade.b);
    }
    point(0,0,0);
    for(let j=1;j<=steps;j++){
      const f=j/steps;
      for(let k=0;k<sides;k++){
        const a=k*PI*2/sides,here=p.length/3,next=k+1===sides?here-k:here+1;
        point(sin(a)*edge*f,cos(a)*edge*f,f);
        if(j===1)indices.push(start,here,next);
        else indices.push(here-sides,here,next,here-sides,next,next-sides);
      }
    }
    if(worker)patches.set(i,{u,v,start:start*3,end:p.length,moving:false});
  }
  const a=new T.Float32BufferAttribute(p,3).setUsage(T.DynamicDrawUsage);
  const b=new T.Float32BufferAttribute(n,3).setUsage(T.DynamicDrawUsage);
  geo.setAttribute('position',a);geo.setAttribute('normal',b);
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));geo.setIndex(indices);
  const surface=new T.Mesh(geo,material);
  surface.name='indigo-baths';surface.receiveShadow=true;
  parent.add(surface);

  function stir(id,dx,dz,t){
    const patch=patches.get(id);
    if(!patch||t==null&&!patch.moving)return;
    const {start,end,u,v}=patch;
    patch.moving=t!=null;
    const y=a.array,normal=b.array;
    for(let j=start;j<end;j+=3){
      if(t==null){
        y[j+1]=p[j+1];normal[j]=n[j];normal[j+2]=n[j+2];
        continue;
      }
      const x=p[j]-u-dx,z=p[j+2]-v-dz;
      const distance=Math.sqrt(x*x+z*z+.0021);
      const phase=distance*39.473-t*8.494;
      const fall=.0061/(1+distance*4.14);
      const wave=sin(phase)+.307*sin(phase*1.896+t);
      const slope=fall*(39.473*cos(phase)+22.969*cos(phase*1.896+t)-wave*4.14/(1+distance*4.14));
      y[j+1]=p[j+1]+fall*wave;
      normal[j]=n[j]-slope*x/distance;
      normal[j+2]=n[j+2]-slope*z/distance;
    }
    a.needsUpdate=b.needsUpdate=true;
  }
  return {surface,stir};
}
