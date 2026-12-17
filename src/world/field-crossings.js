import * as THREE from 'three/webgpu';
import {carve,paintedWood,paintedStone,solid,granite,grey,warm,cedar,dark,bark} from './river-craft.js';
import {fieldGeometry,cultivatedSoil} from './field-surfaces.js';
import {pushAlignedOrObbCollider} from '../song-metrics.js';

const {hypot,sin,abs,max,min,atan2}=Math;
const half=1.71,radius=.78;
const hemp=0xb39763,oak=0x86603f,light=0xa47950;
let wood,stone,store;

function pieces(){
  if(store)return store;
  wood=paintedWood();
  stone=paintedStone();
  const support=carve(({block})=>{
    for(const side of [-1,1]){
      for(let i=-1;i<=1;i++){
        block(.687,.372,.605,[0x5d5c51,grey,0x777467][i+1],1.371*side,-.611,i*.594,.034,0,sin(i+side)*.027);
      }
      for(const j of [-1,1])block(.586,.225,.891,j*side>0?granite:grey,1.368*side,-.338,j*.448,.037,0,.024*j);
    }
  });
  const lintels=carve(({block})=>{
    const tones=[0x928a75,0x898577,0x979489];
    for(let i=-1;i<=1;i++){
      block(half*2+.025*i,.231,.517,tones[i+1],.014*i,-.1155-.006*i*i,.523*i,.023,0,i*.0025);
    }
    for(const side of [-1,1]){
      for(let j=-1;j<=1;j++){
        block(.978,.091,.117,j===0?grey:warm,j*.99,.034,side*.747,.016,0,side*(j+1)*.004);
      }
    }
  });
  const planks=carve(({block,post,span})=>{
    const colours=[0x795034,0x866043,0x946e4c,0x835635,0x775235,0x906343];
    for(const z of [-.523,0,.523]){
      block(3.348,.151,.142,bark,0,-.164,z,.013);
    }
    const n=16,gap=half*2/n;
    for(let i=0;i<n;i++){
      const x=-half+gap*(i+.5);
      block(gap-.009,.091,1.583+.048*sin(i*14.43),colours[(i*5+3)%6],x,-.0455+.0031*sin(i*2.16),
        .011*sin(3*i),.011,0,.004*sin(i*72.4));
      for(const z of [-.523,.523])post(.014,.014,dark,x-.032*sin(i*8.77),-.001,z,6);
    }
    for(const x of [-1.36,0,1.36]){
      block(.081,1.131,.091,cedar,x,.367,.731,.008);
      block(.123,.125,.368,bark,x,-.149,.625,.01);
      for(let j=0;j<5;j++)post(.069,.016,j%2===0?hemp:0x896844,x,.711+j*.017,.731,9);
      span([x-.056,.752,.652],[x+.043,.87,.669],.014,.014,hemp,6);
    }
    span([-1.554,.833,.675],[1.57,.845,.675],.042,.048,light,10);
    span([-1.414,.429,.71],[1.428,.431,.71],.026,.029,oak,9);
    for(const side of [-1,1]){
      span([side*1.341,.634,.73],[side*.818,-.056,.73],.051,.047,oak);
    }
  });
  const shutter=carve(({block,span,post})=>{
    for(const side of [-1,1]){
      const x=.627*side;
      for(const j of [-1,1])block(.124,1.277,.112,j<0?bark:oak,x,.288,.114*j,.017);
      block(.08,.216,.398,bark,x,.316,0,.009);
      for(let k=0;k<4;k++)block(.147,.018,.363,k%2?oak:hemp,x,.681+k*.021,0,.006);
      span([x,.527,.118],[x,-.135,.672],.076,.071,cedar);
    }
    for(let i=0;i<4;i++)block(1.225,.137,.103,i%2===0?0x704626:0x885a38,0,.077+.136*i,0,.009);
    for(const side of [-1,1])block(.072,.56,.073,bark,side*.351,.284,.079,.007);
    block(1.654,.119,.175,light,0,.763,0,.017);
    block(.096,.921,.092,oak,0,.646,0,.012);
    block(.463,.072,.071,cedar,0,1.074,0,.018);
    for(let i=-2;i<=2;i++)post(.09,.013,hemp,0,.594+i*.016,0,9);
  });
  const sill=carve(({block})=>{
    for(const side of [-1,1]){
      block(.455,.444,.636,grey,side*.691,-.115,0,.032);
      block(.412,.164,.524,granite,side*.712,.139,0,.023);
    }
  });
  return store={support,lintels,planks,shutter,sill};
}

// U is across the water, V follows it. This frame is shared by the
// planks, abutments, foot support, sloping approaches and the rail.
function siteAt({x,z,tx,tz,level},kind,groundAt){
  const point=(u,v)=>[x+tz*u+tx*v,z-tx*u+tz*v];
  const ground=(u,v)=>{
    const [a,b]=point(u,v);
    return max(groundAt(a,b),groundAt.fields?.sample(a,b)??-Infinity);
  };
  let high=level,low=level+1;
  for(const sign of [-1,1])for(const v of [-.78,-.31,.31,.78]){
    for(const u of [.879,1.084,1.298,1.558,half])high=max(high,ground(sign*u,v));
    low=min(low,ground(sign*2.48,v));
  }
  const y=max(level+.332,high+.058);
  return {x,y,z,c:tz,s:tx,level,yaw:atan2(tx,tz),kind,point,ground,rise:y-low};
}

function approach(root,groundAt,site){
  const {point,ground,y}=site;
  const p=[],c=[],idx=[];
  const core=new THREE.Color(0x937853),edge=new THREE.Color(0x6f713c);
  for(const sign of [-1,1]){
    for(const [i,run] of [half-.093,half+.014,1.819,2.014,2.304].entries()){
      const wide=1.09+.073*sin(run*7.4+site.z);
      for(const [j,t] of [-1,-.727,-.51,0,.53,.742,1].entries()){
        const n=p.length/3,u=sign*run,v=t*wide;
        const [x,z]=point(u,v);
        const base=ground(u,v);
        const target=ground(sign*2.232,v);
        const f=min(1,max(0,(run-half)*1.823));
        const h=y-.016+(target-y)*f;
        p.push(x,j===0||j===6||i===4?base-.09:h,z);
        c.push(...(abs(t)>.71?edge:core).toArray());
        if(i&&j)idx.push(n-8,n-1,n,n-8,n,n-7);
      }
    }
  }
  solid(root,'canal-approach',fieldGeometry(groundAt,p,c,idx),cultivatedSoil(),false);
  // The walk plane spans the seams between individual boards.
  const walk=[];
  for(const side of [-1,1])for(const v of [-radius,radius]){
    const [x,z]=point(half*side,v);
    walk.push(x,y,z);
  }
  fieldGeometry(groundAt,walk,new Float32Array(12),[0,1,2,1,3,2]);
}

function install(root,groundAt,site){
  const {x,y,z,c,s,level,yaw,kind}=site;
  const kit=pieces();
  const mount=(name,geometry,material)=>{
    const mesh=solid(root,name,geometry,material);
    mesh.position.set(x,y,z);
    mesh.rotation.y=yaw;
  };
  if(kind==='sluice'){
    mount('sluice-sill',kit.sill,stone);
    mount('sluice-board',kit.shutter,wood);
  }else{
    mount('canal-abutments',kit.support,stone);
    if(kind==='timber')mount('cedar-footbridge',kit.planks,wood);
    else mount('field-lintels',kit.lintels,stone);
    approach(root,groundAt,site);
  }
  (groundAt.fieldCrossings??=[]).push({x,y,z,c,s,yaw,kind,level});
}

export function fieldCrossings(root,groundAt,{trunks,laterals},obstructed=()=>false,paths=[]){
  const spans=groundAt.fieldCrossings??=[];
  const free=(x,z,d)=>spans.every(a=>hypot(a.x-x,a.z-z)>d)&&!obstructed(x,z,d);
  const longest=trunks.reduce((best,run)=>run.length>(best?.length??0)?run:best,null);
  if(!longest)return;
  for(const [fraction,kind] of (longest.length>=14?[[.32,'stone'],[.707,'timber']]:[[.5,'timber']])){
    let score=Infinity,best;
    for(const station of longest.stations){
      const {x,z,d}=station;
      if(d<2.6||d>longest.length-2.6||!free(x,z,5.736))continue;
      if(laterals.some(r=>r.stations.some(p=>hypot(p.x-x,p.z-z)<3.12)))continue;
      const site=siteAt(station,kind,groundAt);
      if(site.rise>.61||site.y-site.level>.622)continue;
      // Favour the joint between two plots. Where the land only
      // permits an offset, step onto the long bank, never into the crop.
      let deviation=0;
      for(const direction of [-1,1]){
        const [u,v]=site.point(direction*1.875,0);
        let gap=4.36;
        for(const p of paths)for(const end of [p[0],p.at(-1)]){
          const d=hypot(end[0]-u,end[1]-v);
          if(d<gap)gap=d;
        }
        deviation+=gap;
      }
      const cost=abs(d-longest.length*fraction)*.41+site.rise*5+deviation;
      if(cost<score){score=cost;best=site;}
    }
    if(best)install(root,groundAt,best);
  }
  for(const run of laterals){
    let best,score=Infinity;
    for(const p of run.stations){
      if(p.d<1.58||p.d>run.length-1.58)continue;
      for(const t of trunks){
        for(const a of t.stations){
          const distance=hypot(p.x-a.x,p.z-a.z);
          if(distance>4.877||distance<2.256||distance>=score)continue;
          if(!free(p.x,p.z,2.93))continue;
          const span=siteAt(p,'sluice',groundAt);
          if(span.ground(0,0)>p.level+.036)continue;
          best=span;score=distance;
        }
      }
    }
    if(best)install(root,groundAt,{...best,y:best.level});
  }
}

export function crossingColliders(groundAt,colliders){
  for(const {x,y,z,yaw,kind} of groundAt.fieldCrossings??[]){
    if(kind==='stone')continue;
    const gate=kind==='sluice';
    pushAlignedOrObbCollider(colliders,{
      ox:x,oz:z,baseY:y,yaw,ly0:-.12,lz:gate?0:.706,
      w:gate?1.54:3.087,h:gate?1.148:1.009,d:gate?.371:.133,tag:gate?'sluice':'canal-rail',
    });
  }
}
