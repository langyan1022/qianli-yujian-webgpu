import {paperLights} from './paper-lights.js';
import {pushAlignedOrObbCollider} from '../song-metrics.js';
import {carve,stonework,solid,paintedStone,paintedWood} from './river-craft.js';

const {abs,min,max,ceil,floor,cos,sin,hypot}=Math;
const mix=(a,b,t)=>a+(b-a)*t;
const granite=[0x73736a,0x85877f,0x817e72,0x8d8b81,0x848576,0x77786f,0x7f7d71];
const courses=[0x77776b,0x62645a,0x666457,0x6d6c5e,0x656755,0x56584c,0x635f58];
const damp=[0x474834,0x444633,0x4f4f39,0x404339];
const cap=[0x989383,0xa19c8f,0x928f80];
// The banks below these four doors fall 4–8 m into the moat. Build out
// from the toe of each stair, stopping at the original line of the water.
const plans=[
  ['courtyard-gate-wall',318,865,0,7.844,10.325,11.887,15.436,6.96,2],
  ['opera-stage',318,921,0,4.999,10.478,12.214,15.021,6.519,2],
  ['two-story-shop',316,821,1.35,4.778,7.329,10.839,12.974,5.929,2],
  ['corridor-hall',43,919,0,4.021,4.718,6.723,9.496,7.514,1],
];

function survey(p,ox,oz,yaw,inner,crest,edge,outer,half,count,ground){
  const c=cos(yaw),s=sin(yaw);
  const site=(u,v)=>[ox+u*c+v*s,oz-u*s+v*c];
  // Continue the forecourt out from solid ground. On a cliff, projecting
  // each stone separately onto the slope cuts seams through the nosing.
  const level=(u,v)=>ground(...site(u,min(v,crest)))+.094;
  const divs=ceil(2*half/.73);
  const rows=[];
  const head=u=>level(u,edge);
  const run=.524;
  for(let n=0;n<3;n++){
    const first=n===0?inner:n===1?edge:edge+count*run;
    const last=n===0?edge:n===1?edge+count*run:outer;
    const N=n===1?count:ceil((last-first)/.606);
    for(let i=0;i<N;i++){
      const a=mix(first,last,i/N),b=mix(first,last,(i+1)/N);
      function row(v){
        return Array.from({length:divs+1},(_,j)=>{
          const u=mix(-half,half,j/divs);
          if(!n)return level(u,v);
          const drop=.147*(n===1?i+1:count)+max(v-edge-run*count,0)*.009;
          return head(u)-drop;
        });
      }
      const lo=row(a),hi=row(b);
      function y(u,t){
        const k=min(divs,max(0,(u+half)*divs/(half*2)));
        const c=min(divs-1,floor(k));
        return mix(mix(lo[c],lo[c+1],k-c),mix(hi[c],hi[c+1],k-c),t);
      }
      rows.push({a,b,y,stair:n===1});
    }
  }
  const at=(u,v)=>{
    const r=rows.find(q=>q.b>=v)||rows[rows.length-1];
    return r.y(u,min(1,max(0,(v-r.a)/(r.b-r.a))));
  };
  const sample=(x,z)=>{
    if(abs(x-ox)>21||abs(z-oz)>21)return -Infinity;
    const dx=x-ox,dz=z-oz;
    const u=dx*c-dz*s,v=dx*s+dz*c;
    if(v<inner||v>outer||abs(u)>half)return -Infinity;
    return at(u,v);
  };
  for(let v=inner+.22;v<outer+.87;v+=1.448){
    const a=site(-half,v),b=site(half,v);
    ground.addPavedZone?.(min(a[0],b[0])-.948,max(a[0],b[0])+.948,min(a[1],b[1])-.948,max(a[1],b[1])+.948);
  }
  return {id:p.id,ox,oz,yaw,half,inner,edge,outer,rows,sample,at,site,crest};
}

function masonry(plan,rand){
  const {inner,outer,half,rows,at}=plan;
  const pick=tones=>tones[floor(rand()*tones.length)];
  return stonework((quad,relief)=>{
    for(const [index,r] of rows.entries()){
      let x0=-half;
      while(x0<half-.001){
        const curb=min(half,x0===-half?-half+.319:half-.319);
        const step=index%2&&x0<-half+.32?.651:1.114;
        let x1=x0===-half?curb:x0>=half-.32?half:min(curb,x0+step+rand()*.198);
        if(x1<curb&&curb-x1<.216)x1=curb;
        const left=abs(x0+half)<.01,right=abs(x1-half)<.01;
        const tone=pick(left||right||r.stair?cap:granite);
        const pt=(x,t)=>[x,r.y(x,t)-.016,mix(r.a,r.b,t)];
        const corners=[pt(x0,0),pt(x0,1),pt(x1,1),pt(x1,0)];
        relief(corners,tone,[0,.016,0],.013);
        for(const j of [1,3,...(left?[0]:[]),...(right?[2]:[])]){
          const a=corners[j],b=corners[(j+1)%4];
          quad([a,[a[0],a[1]-.287,a[2]],[b[0],b[1]-.287,b[2]],b],tone,.74);
        }
        x0=x1;
      }
    }

    // Tapered courses in running bond. The lowest stones stay dark
    // just above the water. Return the brickwork along both banks.
    function face(ax,az,bx,bz,nx,nz){
      const length=hypot(bx-ax,bz-az);
      const atEnd=t=>at(mix(ax,bx,t),mix(az,bz,t))-.228;
      const n=ceil((max(atEnd(0),atEnd(1))+.491)/.381);
      function pt(t,k){
        const u=k/n,inset=.075-(1-u)*.248;
        return [mix(ax,bx,t)-nx*inset,mix(-.491,atEnd(t),u),mix(az,bz,t)-nz*inset];
      }
      for(let k=0;k<n;k++){
        let t=0;
        while(t<1){
          const e=t+(t===0&&k%2?.561:.953+rand()*.353)/length;
          const u=e>1-.283/length?1:e;
          const d=.022+rand()*.018;
          relief([pt(t,k),pt(u,k),pt(u,k+1),pt(t,k+1)],pick(k<3?damp:courses),[nx*d,0,nz*d],.024);
          t=u;
        }
      }
    }
    face(-half,outer,half,outer,0,1);
    face(half,outer,half,inner,1,0);
    face(-half,inner,-half,outer,-1,0);
  });
}

function balustrade(plan,colliders,lights){
  const {ox,oz,yaw,half,crest,outer,at,site}=plan;
  const bar=0x623622,oak=0x78422b,iron=0x443933;
  const rim=outer-.204,w=half-.207;
  const wall=(lx,ly0,lz,w,h,d,tag)=>
    pushAlignedOrObbCollider(colliders,{ox,oz,yaw,lx,ly0,lz,w,h,d,tag});
  const stoneTop=min(at(-w,rim),at(w,rim),at(0,rim))-.093;
  const fill=wall(0,-.48,(crest+outer)*.5,half*2-.138,stoneTop+.48,outer-crest-.06,'riverside-wall');
  // Do not let the wall's horizontal cap override the individual steps.
  fill.isBridgeDeck=true;
  return carve(({box,block,span,post})=>{
    function run(ax,az,bx,bz,main){
      const length=hypot(bx-ax,bz-az),n=ceil(length/1.869);
      let prev;
      for(let i=0;i<=n;i++){
        const x=mix(ax,bx,i/n),z=mix(az,bz,i/n),y=at(x,z);
        if(main||i>0){
          const lit=main&&(i===0||i===n);
          block(.292,.226,.292,0x858177,x,y+.073,z,.016);
          block(.231,.064,.231,0x999383,x,y+.203,z,.009);
          block(.151,lit?2.442:.864,.151,oak,x,y+(lit?1.43:.641),z,.009);
          block(.193,.069,.193,iron,x,y+1.043,z,.012);
          if(lit){
            const sign=i>0?1:-1;
            block(.202,.099,.202,iron,x,y+2.613,z,.015);
            box(.096,.091,.847,bar,x,y+2.502,z-.263);
            span([x,y+1.975,z],[x,y+2.514,z-.474],.061,.065,bar);
            const [xx,zz]=site(x,z-.565);
            lights.push([xx,y+2.168,zz,.586,sign<0]);
          }else post(.129,.091,bar,x,y+1.129,z,4,.088);
        }
        if(i>0){
          const [u,h,v]=prev;
          for(const [y0,d] of [[.265,.082],[.793,.114],[.904,.068]]){
            span([u,h+y0,v],[x,y+y0,z],d,d,y0>.82?oak:bar);
          }
          for(let k=1;k<8;k++){
            const t=k/8;
            box(.047,.489,.047,bar,mix(u,x,t),mix(h,y,t)+.539,mix(v,z,t));
          }
          wall((u+x)/2,min(y,h)-.036,(v+z)/2,abs(x-u)+.151,1.13+abs(y-h),abs(v-z)+.151,'riverside-rail');
        }
        prev=[x,y,z];
      }
    }
    run(-w,rim,w,rim,true);
    for(const s of [-1,1])run(w*s,rim,w*s,crest+.054,false);
  });
}

export function riverTerraces(parent,placements,ground,colliders,streetLights){
  const lights=[];
  const stone=paintedStone(),wood=paintedWood(),terraces=[];
  let seed=3819;
  const rand=()=>((seed=Math.imul(1664525,seed)+1013904223)>>>0)/4294967296;
  for(const [name,x,z,dx,...layout] of plans){
    const p=placements.find(o=>o.id==='song-'+name&&hypot(o.x-x,o.z-z)<.6);
    if(!p)continue;
    const ox=p.x+dx*p.scaleX*cos(p.yaw),oz=p.z-dx*p.scaleX*sin(p.yaw);
    const plan=survey(p,ox,oz,p.yaw,...layout,ground);
    const wall=solid(parent,'riverside-stone-'+name,masonry(plan,rand),stone,false);
    const rail=solid(parent,'riverside-rail-'+name,balustrade(plan,colliders,lights),wood);
    for(const m of [wall,rail]){
      m.position.set(ox,0,oz);
      m.rotation.y=p.yaw;
    }
    terraces.push(plan);
  }
  streetLights.push(...lights);
  return {
    terraces,
    light:paperLights(parent,lights,wood,null,[],{detailRadius:38}),
    sample(x,z){
      if((x>68&&x<284)||z<809||z>937)return -Infinity;
      let y=-Infinity;
      for(const plan of terraces)y=max(y,plan.sample(x,z));
      return y;
    },
  };
}
