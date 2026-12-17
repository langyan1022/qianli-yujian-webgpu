import * as THREE from 'three/webgpu';
import { dock } from './harbor-plan.js';
import { carve, bark, brass, cedar, cinnabar, dark, rightAngle } from '../world/river-craft.js';

const {gangX,gangWidth,beam}=dock;
const rope=0xbca06b,pitch=0x362823,ink=0x252321,patina=0x344843,trim=0xc29354;
const plank=[0x956448,0x8f5f41,0x806044,0x70503b,0x6e4029,0x724831,0x875339];
const squash=x=>Math.max(0,Math.min(1,x));
const prow=x=>squash((x-5.89)/3.19);
const transom=x=>squash((-x-5.502)/3.434);
const flare=x=>.72*prow(x)**2.72+.47*transom(x)**2.47;
const breadth=x=>beam*.5-1.62*prow(x)**1.68-1.058*transom(x)**1.792;
// Longitudinal strakes curve both in plan and in elevation. At the keel the
// ends draw in, so the stems lean forward and aft instead of being vertical.
function station(x,t,s){
  const y=flare(x)-1.778*t;
  const f=1-.044*t-.38*t**3.3;
  return [x+(transom(x)*.78-prow(x)*1.198)*t,y,s*breadth(x)*f];
}
export function hull(distant=false){
  return carve(({box,block,post,put,span,strand,panel})=>{
    const x=f=>-8.936+f*18.016;
    const courses=[0,.108,.229,.355,.47,.527,.678,.83,1];
    const hues=[0x754229,0x955734,0x71432c,0x825139,patina,pitch,0x352d28,ink];
    for(const side of [-1,1]){
      for(let i=1;i<courses.length;i++){
        const v0=courses[i-1],v1=courses[i];
        panel(distant?18:32,distant?1:2,(u,v)=>station(x(u),v0+(v1-v0)*v,side),hues[i-1]);
        if(!distant&&i<6){
          const a=Array.from({length:28},(_,j)=>station(x(j/27),v1,side));
          strand(a,i===4?.061:.014,i===4?ink:dark,5,47);
        }
      }
      for(const [y,r,tint] of [[.031,.096,dark],[-.079,.028,trim],[-.298,.045,pitch]]){
        if(distant&&y<0)continue;
        const spans=side<0&&y>0?[[-8.936,gangX-.857],[gangX+.857,9.08]]:[[-8.936,9.08]];
        for(const [from,to] of spans){
          const n=Math.ceil((to-from)*2);
          const path=Array.from({length:n+1},(_,i)=>{
            const a=from+(to-from)*i/n;
            return [a,flare(a)+y,side*(breadth(a)+.01)];
          });
          strand(path,r,tint,distant?4:8,distant?n:n*2);
        }
      }
      if(!distant)for(let i=0;i<30;i++){
        const u=x((i+.5)/30),v=side*breadth(u);
        span([u,flare(u)-.195,v-side*.018],[u,flare(u)-.195,v+side*.043],.026,.033,i%3===1?trim:pitch,6);
      }
      if(distant){
        for(const [a,b] of side>0?[[-8.928,9.076]]:[[-8.928,gangX-.808],[gangX+.808,9.076]]){
          const n=Math.ceil((b-a)/1.47);
          const pts=[];
          for(let j=0;j<=n;j++){
            const u=a+(b-a)*j/n,z=side*(breadth(u)-.069);
            post(.055,.727,cedar,u,flare(u)+.361,z,5);
            pts.push([u,flare(u)+.721,z]);
          }
          strand(pts,.031,rope,4,n);
          panel(n,1,(s,t)=>{const u=a+(b-a)*s;return [u,flare(u)+.275*t,side*breadth(u)]},cinnabar);
        }
        continue;
      }
      for(const [a,b] of side>0?[[-8.928,9.076]]:[[-8.928,gangX-gangWidth*.5],[gangX+gangWidth*.5,9.076]]){
        const n=Math.ceil((b-a)/.72);
        for(let j=0;j<=n;j++){
          const u=a+(b-a)*j/n;
          const z=side*(breadth(u)-.061);
          const rx=u>6.35||u< -6.91;
          post(.047,rx?.618:.863,bark,u,flare(u)+(rx?.297:.408),z,8,.055);
          post(.062,.047,trim,u,flare(u)+(rx?.616:.839),z,8);
        }
        const rim=(v,h)=>[v,flare(v)+h,side*(breadth(v)-.062)];
        const path=Array.from({length:n+1},(_,i)=>rim(a+i*(b-a)/n,.274));
        strand(path,.058,cedar,6,n*2);
        panel(n,1,(u,t)=>rim(a+u*(b-a),t*.245),cinnabar);
        for(let i=1;i<path.length;i++){
          const a=path[i-1],b=path[i];
          const ht=p=>p[0]>6.35||p[0]< -6.91?.31:.548;
          span([a[0],a[1]+ht(a),a[2]],[b[0],b[1]+ht(b),b[2]],.035,.035,rope,7);
        }
      }
    }
    panel(32,1,(u,v)=>station(x(u),1,v*2-1),ink);
    for(const end of [-8.936,9.08]){
      panel(2,8,(u,v)=>station(end,v,u*2-1),bark);
      const y=flare(end),w=breadth(end);
      block(.177,.302,w*2+.201,bark,end,y+.099,0,.029);
      block(.216,.071,w*2+.258,trim,end,y+.271,0,.017);
    }
    if(distant)panel(26,1,(u,v)=>[x(u),flare(x(u)),(2*v-1)*breadth(x(u))],0x80563d);
    else for(let i=0;i<17;i++){
      panel(43,1,(u,v)=>{const a=x(u);return [a,flare(a),(2*(i+.036+.928*v)/17-1)*breadth(a)]},plank[i%plank.length]);
    }
    panel(40,1,(u,v)=>[x(u),flare(x(u))-.02,(v*2-1)*breadth(x(u))],ink);
    // Both hawse posts bear several turns of the mooring line. The slack
    // touches the piles on the jetty as the boat moves with the water.
    for(const s of [-1,1]){
      const u=s>0?6.897:-7.443;
      const h=flare(u);
      const z=s>0?-1.062:-.963;
      post(.101,.879,dark,u,h+.427,z,10,.126);
      post(.163,.071,cinnabar,u,h+.842,z,10);
      for(let j=0;j<5;j++)post(.129,.032,rope,u,h+.517+j*.035,z,10);
      const x1=s>0?7.37:-9.56;
      strand([[u,h+.618,z],[u+s*.347,h+.48,z-.359],[(u+x1)*.5,.336,-1.93],[x1,.739,5.484-dock.vesselZ]],.025,rope,6,16);
      const rear=s<0;
      const oar=rear?-8.582:7.551;
      span([oar,flare(oar)+.466,1.044],[oar+s*.993,flare(oar)+.685,-.619],.043,.054,cedar,8);
    }
    // Coiled spare line and a spare tiller on the after deck.
    if(!distant)for(let j=0;j<8;j++)put(new THREE.TorusGeometry(.251+j*.016,.016,5,25),rope,-7.614,.191+.006*j,.317,rightAngle);
    span([-8.903,1.074,0],[-9.551,-1.622,.106],.084,.107,bark,9);
    block(.574,1.502,.147,patina,-9.707,-.841,.074,.035,0,0,-.246);
    span([-9.025,.986,0],[-7.296,1.671,.128],.052,.061,cedar,8);
    span([8.18,.334,0],[9.488,1.498,0],.145,.159,bark);
    span([9.371,1.283,0],[9.591,1.523,0],.119,.129,trim,8);
  });
}
// The passenger cabin has sliding lattice shutters. Cargo boats use a
// lower cane frame bound to the deck and overlapped by reed mats.
const beams=[-6.63,-4.782,-2.934,-1.086,.762];

export function wheelhouse(passenger){
  return carve(({box,block,post,span,strand})=>{
    const h=passenger?2.185:1.346;
    const stone=passenger?cinnabar:cedar;
    for(const x of beams){
      for(const side of [-1,1]){
        const z=side*1.429;
        const p=passenger?.071:.046;
        post(p,h,stone,x,h*.5,z,9,p+.014);
        post(p*1.24,.106,dark,x,.294,z,9);
        post(p*1.26,.066,brass,x,h-.184,z,9);
        span([x,h-.588,z],[x,h-.119,z-side*.369],.067,.07,stone);
      }
      block(.116,.122,3.699,bark,x,h-.064,0,.021);
      if(passenger){
        span([x,h-.024,-1.381],[x,h+.69,0],.083,.095,dark);
        span([x,h-.024,1.381],[x,h+.69,0],.083,.095,dark);
      }else{
        strand(Array.from({length:15},(_,j)=>[x,h+Math.sin(j*Math.PI/14)*1.014,1.564*Math.cos(j*Math.PI/14)]),.055,dark,6,20);
      }
    }
    for(const s of [-1,1]){
      const z=s*1.433;
      for(const y of [.578,h-.164,h-.029])box(7.812,.116,.135,stone,-2.932,y,z);
      for(let j=0;j<3;j++)box(7.421,.178,.093,plank[j],-2.932,.095+j*.183,z);
      for(let i=0;i<4;i++){
        const x=beams[i]+.924;
        if(passenger){
          const y1=1.329,z1=z+s*.049;
          box(1.718,.988,.058,0xcaa36c,x,y1,z);
          for(const g of [-1,1]){
            box(.083,1.101,.083,cedar,x+g*.821,y1,z1);
            box(1.686,.084,.087,cedar,x,y1+g*.511,z1);
            box(1.719,.049,.061,bark,x,y1+g*.308,z1);
          }
          for(let k=-4;k<=4;k++)box(k===0?.059:.027,1.011,.056,stone,x+k*.187,y1,z1);
          for(let k=-3;k<=3;k+=2){
            span([x+(k-1)*.187,y1,z1],[x+k*.187,y1+.301,z1],.026,.037,dark);
            span([x+k*.187,y1+.301,z1],[x+(k+1)*.187,y1,z1],.026,.037,dark);
          }
          block(1.70,.19,.118,patina,x,.72,z,.028);
          block(1.679,.032,.132,trim,x,.719,z,.008);
          box(1.743,.169,.113,cinnabar,x,1.921,z);
        }else{
          span([x-.868,.615,z],[x+.86,1.225,z],.058,.074,bark);
          for(let k=0;k<3;k++)box(.528,.561,.336,plank[(i+2*k)%7],x-.552+.553*k,.871,z*.77);
        }
      }
      const x=s>0?.725:-6.595;
      for(let j=0;j<6;j++)box(.092,h-.193,.477,plank[j],x,(h-.173)*.5,(j-2.5)*.481);
      for(const y of [.196,h-.224])box(.138,.123,2.862,stone,x,y,0);
      for(const j of [-1,1]){
        span([x+s*.093,.328,j*.159],[x+s*.093,h-.276,j*1.247],.071,.053,dark);
        box(.119,h,.087,patina,x+s*.052,h*.5,j*.639);
      }
      if(passenger){
        box(.153,1.76,1.113,0x82412a,x,.904,0);
        for(let k=-2;k<=2;k++)box(.041,1.58,.04,dark,x+s*.087,.94,k*.213);
        for(const j of [-1,1])post(.056,.149,brass,x+s*.14,1.017,j*.177,9);
        box(7.998,.114,.114,cinnabar,-2.938,h+.025,s*1.766);
      }
    }
    // A light removable shade on the foredeck. Keep centre headroom for
    // a standing passenger and both edges open at the gangboard.
    for(const x of [2.59,5.985]){
      for(const z of [-1.536,1.536]){
        post(.056,2.788,bark,x,1.371,z,8,.065);
        post(.069,.115,rope,x,2.583,z);
        span([x,2.099,z],[x,2.652,z*.679],.059,.049,cedar);
      }
      box(.098,.081,3.772,bark,x,2.661,0);
    }
    for(const z of [-1.526,1.526])box(4.097,.061,.077,bark,4.263,2.704,z);
  });
}

export function cabinCover(passenger,distant=false){
  return carve(({panel,strand,box,span})=>{
    if(passenger){
      const pt=(u,t,s)=>[-7.043+u*8.224,
        2.939-1.109*t+.345*t*t+.172*t*(2*u-1)**8,s*t*1.936];
      for(const s of [-1,1]){
        if(distant){
          panel(10,6,(u,t)=>pt(u,t,s),0x3f4645);
          strand(Array.from({length:13},(_,k)=>pt(k/12,1,s)),.076,cinnabar,4,13);
          continue;
        }
        for(let i=0;i<29;i++){
          panel(3,11,(u,t)=>pt((i+u)/29,t,s),i%3===1?0x363e3d:0x404746);
          strand(Array.from({length:11},(_,k)=>pt(i/29,k/10,s)),.047,0x596061,6,12);
        }
        strand(Array.from({length:19},(_,k)=>pt(k/18,1,s)),.076,cinnabar,6,23);
        for(const v of [0,1])
          strand(Array.from({length:17},(_,k)=>pt(v,k/16,s)),.085,patina,7,19);
      }
      box(8.379,.136,.218,patina,-2.932,2.958,0);
      for(const s of [-1,1])span([-2.932+s*4.071,2.959,0],[-2.932+s*4.313,3.187,0],.069,.112,brass,7);
    }else{
      for(let k=0;k<8;k++){
        const coord=(u,t)=>{
          const a=t*Math.PI;
          const r=1.61+.03*Math.sin(u*Math.PI*2)+.015*(k%2);
          return [-6.862+(.989*k+1.003*u),1.27+1.18*Math.sin(a),r*Math.cos(a)];
        };
        panel(distant?2:5,distant?9:18,coord,k%2===1?0xaf8850:0xb99564);
        if(!distant)for(let j=0;j<7;j++){
          const a=Array.from({length:13},(_,i)=>coord((j+.436)/7,i/12));
          strand(a,j===2?.026:.009,j===2?dark:rope,5,19);
        }
      }
    }
  });
}

export function shade(){
  return carve(({panel,strand})=>{
    const p=(u,v)=>{
      const x=2.198+u*4.163;
      const z=3.765*(v-.5);
      return [x,2.749+.196*Math.cos(z*.987)-.161*Math.sin(u*Math.PI)+.03*Math.sin(u*26.41),z];
    };
    for(let j=0;j<8;j++){
      const fabric=j%2?0xe7e1d6:0xffffff;
      panel(5,12,(u,v)=>p((j+u)/8,v),fabric);
      for(const s of [-1,1]){
        panel(6,3,(u,v)=>{
          const [x,y,z]=p((j+.012+.976*u)/8,s<0?0:1);
          return [x,y-(.196+.048*Math.sin(Math.PI*u))*v,z+.064*v*Math.cos(u*6.23+j)];
        },fabric);
      }
    }
    for(const u of [.09,.92])strand(Array.from({length:17},(_,j)=>p(u,j/16)),.021,0xe1d1b7);
  });
}
