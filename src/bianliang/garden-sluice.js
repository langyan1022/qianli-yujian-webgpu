import * as T from 'three/webgpu';
import {joinery,signs,half,STONE,METAL,gum,ink,brass,red} from '../world/landmark-joinery.js';
import {spillwayWater} from '../tsl/spillway-node.js';
import {createSeededRng} from './bianliang-static-merge.js';

const axle=new T.CylinderGeometry(1,1,1,16);
const crown=new T.LatheGeometry([[.16,0],[.239,.073],[.214,.132],[.139,.169],
  [.165,.256],[.143,.324],[.019,.396],[0,.407]].map(v=>new T.Vector2(...v)),14);
const {sin,cos,sqrt,PI}=Math;
const outlets=[[-2.36,1.819],[0,1.943],[2.36,1.658]];
const drop=3.681;

const lip=.783;
function headworks(m){
  const {box,part}=m;
  // A full-depth retaining structure under the raised canal, stepping
  // into the sloping shore. All wet footings extend below the lake bed.
  box(0x625e51,0,.74,9.461,8.978,5.14,19.392,STONE);
  m.solid(0,-1.844,9.461,9.11,5.898,19.392,'aqueduct');
  for(const s of signs){
    for(let j=0;j<4;j++){
      const z=1.679+j*4.91;
      box(0x726a58,4.54*s,.811,z,.576,4.927,1.061,STONE);
      box(0x8d8773,4.51*s,2.867,z,.763,.229,1.286,STONE);
    }
    box(0x585744,4.493*s,.118,8.804,.195,.677,18.349,STONE);
    box(0x9c9685,4.492*s,3.179,9.132,.234,.218,19.084,STONE);
  }
  for(let i=0;i<8;i++){
    const y=-.206+i*.446;
    const n=6+(i%2),w=9.215/n;
    for(let j=0;j<n;j++){
      const tone=i<2?0x494a3d:(i+j)%3?0x6e6b5c:0x666454;
      box(tone,w*(j-(n-1)*.5),y,-.247,w-.012,.435,.507,STONE);
    }
  }
  for(const [i,x] of [-3.54,-1.18,1.18,3.54].entries()){
    const end=i===0||i===3,width=end?.989:.536;
    box(0x837863,x,.556,-.438,width,4.653,1.361,STONE);
    box(0x615e4f,x,-.241,-.452,width+.224,1.17,1.566,STONE);
    box(0x736e5d,x,2.876,-.418,width+.161,.371,1.527,STONE);
    box(0xada78f,x,3.176,-.399,width+.227,.244,1.569,STONE);
    box(0x897f6d,x,3.925,-.139,width,1.421,1.014,STONE);
    box(0xb5ab93,x,4.584,-.134,width+.147,.243,1.109,STONE);
    if(end){
      part(crown,0xaca187,x+Math.sign(x)*.926,4.45,-.452,1.289,1.289,1.289,0,0,0,STONE);
      box(0x827b6b,x+Math.sign(x)*.855,3.686,-.407,.89,1.634,1.384,STONE);
    }
    for(const s of signs){
      m.post(x,.126+s*.597,4.563,2.569,.136,red);
      box(gum,x,6.812,.143,.186,.174,2.293);
      box(ink,x,6.667,.143,.206,.112,2.022);
      if(end)m.light(x,.12+5.714,s*1.037,.228);
    }
    part(axle,ink,x,5.852,.112,.187,1.211,.187,half);
  }
  for(const [x] of outlets){
    box(0x665f4f,x,3.289,-.311,2.112,.179,.949,STONE);
    // Lowered stop logs hang from the drum. Water runs beneath them.
    for(let i=0;i<6;i++)box(i%2?0x633921:0x714329,x,3.883+i*.223,-.265,2.072,.216,.163);
    for(const s of signs){
      const u=x+s*.554;
      box(ink,u,4.527,-.376,.102,1.098,.062);
      box(0x403728,u,5.496,-.229,.036,.797,.046,METAL);
      for(let j=0;j<4;j++){
        part(axle,0x9a7540,u+.043*j-.051,5.734,-.095,.184,.037,.184,0,0,half);
      }
      part(axle,brass,x+s*.768,5.734,-.095,.246,.089,.246,0,0,half,METAL);
    }
    part(axle,0x644326,x,5.734,-.095,.141,2.532,.141,0,0,half);
  }
  for(const s of signs){
    box(gum,0,6.995,.126+s*.615,8.254,.233,.198);
    box(ink,0,7.136,.126+s*.735,8.699,.089,.169);
  }
  m.roof(0,7.066,.129,10.736,3.517,1.539,{tone:0x364b48,trim:0x586866});
}

// Three water sheets, one mesh. Use elapsed flight time both for
// the vertex positions and for the motion of foam within the shader.
export function spillwayGeometry(){
  const p=[],uv=[],indices=[];
  const n=27,lanes=23;
  for(const [x,speed] of outlets){
    for(let i=0;i<=n;i++)for(let j=0;j<=lanes;j++){
      const u=j/lanes,t=Math.max(0,(i-1)/(n-1))*.903,edge=u-.5;
      const r=sin(u*36.42+x)+.527*cos(u*56.1+x*4.129);
      const w=(x?1.625:1.93)*(1-.146*sin(3.442*t)+t*.153);
      const z=i===0?.027:-lip-t*(speed+.094*r);
      p.push(x+edge*w+.059*r*t,drop-4.905*t*t+.013*r,z);
      uv.push(i===0?-.29:t,u);
      const k=p.length/3-1;
      if(i&&j)indices.push(k-lanes-2,k-lanes-1,k,k-lanes-2,k,k-1);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setIndex(indices);
  return g;
}

function spray(){
  const rng=createSeededRng(73983);
  const p=[],splash=[];
  for(const [x,v] of outlets)for(let i=0;i<214;i++){
    const u=x+(rng()-.5)*1.477,z=-lip-v*sqrt(drop/4.905)+.379*(rng()-.5);
    const a=rng()*2*PI,speed=.19+rng()*1.73,phase=rng();
    const lifespan=.147+.717*rng()**2;
    const r=.006+.013*rng(),y=.013;
    p.push(u-r,y,z,u+r,y,z,u,y+r*2.51,z+.324*r);
    for(let j=0;j<3;j++)splash.push(speed*cos(a),lifespan,speed*sin(a)-.348,phase);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  g.setAttribute('splash',new T.Float32BufferAttribute(splash,4));
  g.boundingSphere=new T.Sphere(new T.Vector3(0,.53,-2),5.979);
  return g;
}

export function gardenSluice(kit){
  const m=joinery(true);
  headworks(m);
  const base=kit.landmark(-214,0,-445,0,19,'garden-sluice',()=>({geometry:m.finish(),site:m.site}));
  const stream=spillwayWater();
  function sheet(geo,material,name,order){
    const o=new T.Mesh(geo,material);
    o.name=name;o.renderOrder=order;base.add(o);
    return o;
  }
  const falls=sheet(spillwayGeometry(),stream.curtain,'garden-spillway',3);
  const drops=sheet(spray(),stream.beads,'garden-spray',5);
  const foam=[];
  for(const [x,v] of outlets){
    const f=sheet(new T.PlaneGeometry(4.87,4.377),stream.pool,'garden-eddy',4);
    f.rotation.x=-half;
    f.position.set(x,.077,-lip-.219-v*sqrt(drop/4.905));
    foam.push(f);
  }
  return (cam,nf,t,rain)=>{
    const r=cam?(cam.x+214)**2+(cam.z+445)**2:0;
    falls.visible=r<439**2;
    drops.visible=r<99**2;
    for(const f of foam)f.visible=r<271**2;
    if(falls.visible)stream.update(t,nf,rain);
  };
}
