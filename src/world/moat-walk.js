import {stonework,paintedStone,solid} from './river-craft.js';
import {pavingSurface} from './paving-surface.js';

const stone=[0x716e63,0x79786d,0x6d716b,0x747573,0x65675f,0x716f69,0x77786d];
const splash=[0x515449,0x484e42,0x4f514a,0x545648,0x444c42];
const coping=[0x959184,0x918f86,0x949288,0xa4a396,0x87877e];
const apron=[0x77766c,0x7a7770,0x736e61,0x868372];
const mix=(a,b,t)=>a+(b-a)*t;
const blend=(a,b,t)=>[mix(a[0],b[0],t),mix(a[1],b[1],t),mix(a[2],b[2],t)];

// Clockwise around the inner bank. The two gaps are the navigable
// mouths of the canal. Both cheeks run into a pier, never across water.
const nw=[59,787,1,1],ne=[297,787,-1,1],se=[297,985,-1,-1],sw=[59,985,1,-1];
const plan=[
  [[138,970.26,-1,0],[138,985,-1,-1],sw,nw,ne,[297,842,-1,-1],[282.27,842,0,-1]],
  [[282.27,842,0,1],[297,842,-1,1],se,[138,985,1,-1],[138,970.26,1,0]],
];

function node([x,z,nx,nz],isEnd){
  const reach=d=>[x+nx*d,z+nz*d];
  return {base:reach(isEnd?5.21:4.98),rim:reach(isEnd?5.394:6.961),back:reach(10.103)};
}

function bankRuns(ground){
  const runs=[];
  for(const points of plan){
    const corners=points.map((p,i)=>node(p,i===0||i===points.length-1));
    const stations=[];
    let last;
    for(const corner of corners){
      if(last){
        const dx=corner.rim[0]-last.rim[0],dz=corner.rim[1]-last.rim[1];
        const distance=Math.hypot(dx,dz),segments=Math.round(distance/1.326);
        const pts=[];
        for(let j=0;j<=segments;j++){
          if(!j&&stations.length){
            pts.push(stations.at(-1));
            continue;
          }
          const t=j/segments;
          const at=k=>last[k].map((v,i)=>mix(v,corner[k][i],t));
          const base=at('base'),rim=at('rim'),back=at('back');
          const land=u=>ground(mix(rim[0],back[0],u),mix(rim[1],back[1],u));
          const soil=land(1);
          const height=Math.max(1.58,soil+.063,land(.797)+.071,land(.54)+.021);
          const p={base,rim,back,height,soil};
          pts.push(p);
          stations.push(p);
        }
        runs.push({pts,nx:dz/distance,nz:-dx/distance});
      }
      last=corner;
    }
    // Avoid teeth in the coping beside the abutments and around steep bends.
    for(let i=1;i<stations.length;i++)stations[i].height=Math.max(stations[i].height,stations[i-1].height-.239);
    for(let i=stations.length-1;i>0;i--)stations[i-1].height=Math.max(stations[i-1].height,stations[i].height-.239);
    for(const p of stations){
      p.low=[p.base[0],-.641,p.base[1]];
      p.high=[p.rim[0],p.height-.257,p.rim[1]];
      p.lip=[p.rim[0],p.height,p.rim[1]];
      p.tail=[p.back[0],p.soil-.076,p.back[1]];
    }
  }
  return runs;
}

function revetment({pts,nx,nz},from,end,surface,quad,relief){
  const up=(q,dy)=>[q[0],q[1]+dy,q[2]];
  const push=(q,d)=>[q[0]+nx*d,q[1],q[2]+nz*d];
  const at=(i,u)=>{
    const p=pts[i];
    if(u===0)return p.lip;
    const pt=blend(p.lip,p.tail,u);
    if(u<1)pt[1]=mix(p.height,p.soil+.021,Math.max(0,u-.263)/.737);
    return pt;
  };
  function walk(i,a,b,tone,edge=.032){
    const face=[at(i,a),at(i,b),at(i+1,b),at(i+1,a)];
    surface.register(face);
    relief(face.map(q=>up(q,-.018)),tone,[0,.018,0],edge);
  }
  const tallest=Math.max(...pts.slice(from,end+1).map(p=>p.height));
  const courses=Math.max(6,Math.ceil((tallest-.21)/.526));
  // Keep the tidal stain level throughout. Shorter portions use
  // shallower blocks instead of letting the high-water line tilt uphill.
  function stoneAt(i,j){
    const p=pts[i];
    const v=j===0?-.641:j===1?.095:j===2?.436:mix(.436,p.high[1],(j-2)/(courses-2));
    return blend(p.low,p.high,(v-p.low[1])/(p.high[1]-p.low[1]));
  }
  for(let j=0;j<courses;j++){
    const wet=j<=1,tones=wet?splash:stone;
    const project=wet?.074:j===2?.057:.035;
    let l=stoneAt(from,j),h=stoneAt(from,j+1);
    for(let i=from;i<=end;i++){
      const stop=i===end;
      if(stop&&!(j%2))break;
      const gap=j%2&&!stop?.43+.095*Math.sin(j*6.23+i*1.101):1;
      const a=stop?stoneAt(i,j):blend(stoneAt(i,j),stoneAt(i+1,j),gap);
      const b=stop?stoneAt(i,j+1):blend(stoneAt(i,j+1),stoneAt(i+1,j+1),gap);
      relief([a,l,h,b],tones[(j*11+i*17+(i%4))%tones.length],[nx*project,0,nz*project],.032);
      l=a;h=b;
    }
  }
  for(let i=from;i<end;i++){
    const a=pts[i],b=pts[i+1];
    for(const [y0,y1,d,tone] of [[-.257,-.184,.097,stone[i%7]],[-.184,-.003,.15,coping[(i+3)%5]]]){
      const low=up(a.lip,y0),high=up(a.lip,y1),far=up(b.lip,y0),head=up(b.lip,y1);
      relief([far,low,high,head],tone,[nx*d,0,nz*d],.059);
      if(y1>-.01)quad([push(high,d*.759),high,head,push(head,d*.759)],tone);
    }
    walk(i,0,.254,coping[i%5]);
    walk(i,.254,.601,apron[(i*3)%4]);
    walk(i,.601,1,apron[(i+2)%4]);
  }
}

export function moatWalk(parent,ground){
  const runs=bankRuns(ground),surface=pavingSurface(),mat=paintedStone();
  let count=0;
  for(const run of runs){
    const length=run.pts.length-1;
    // Local bounds keep distant banks out of the main and shadow passes.
    // Group three contiguous sections without changing course heights
    // or the walkable faces. Break at each bridge or canal mouth.
    for(let base=0;base<length;base+=114){
      const wall=stonework((quad,relief)=>{
        for(let i=base;i<Math.min(base+114,length);i+=38){
          revetment(run,i,Math.min(i+38,length),surface,quad,relief);
        }
      });
      solid(parent,'qingxi-moat-coping-'+count++,wall,mat,false);
    }
  }
  return {sample:surface.sample,runs};
}
