import * as THREE from 'three/webgpu';
import { dock, riser, tread, lampsAt, fendersAt } from './harbor-plan.js';
import { carve, bark, dark, cedar, cinnabar, grey, granite, pale, brass, rightAngle } from '../world/river-craft.js';

const {rim,deck,depth,length,stairX,run,clear,steps,gangX,gangWidth}=dock;
const line=0xb79657, flax=0xd3b783;
const oak=[0x925f43,0x73513a,0x956449,0xa97654,0x896143,0x876449,0x855b3c,0x86654e];
const trim=0x31504d;

// Individual granite treads, rounded nosings and worn, stepped cheeks.
export function stairs(){
  return carve(({block,box})=>{
    box(clear+.312,.476,run,grey,stairX,deck-.27,run*.5);
    for(let i=0;i<steps;i++){
      const z=(i+.5)*tread,y=rim-riser*(i+1);
      const h=y-deck+.248;
      block(clear+.184,h,tread+.01,grey,stairX,y-h/2-.062,z,.016);
      block(clear+.128,.106,tread+.037,i%3===1?0x948c7d:granite,stairX,y-.053,z+.012,.019);
      for(const side of [-1,1]){
        const u=stairX+side*(clear*.5+.092);
        block(.177,h+.209,tread+.008,grey,u,y-.5*h+.048,z,.014);
        block(.207,.08,tread+.01,pale,u,y+.176,z,.019);
      }
    }
    for(let i=0;i<12;i++){
      const u=(i-5.5)*1.8;
      if(Math.abs(u-stairX)<clear*.5+1)continue;
      block(1.781,1.089,.122,i%3===0?0x706857:grey,u,deck+.675,.055,.022);
      block(1.796,.548,.104,granite,u,deck+1.49,.052,.029);
    }
  });
}

export function gangway(){
  return carve(({block,post})=>{
    const L=dock.end-dock.start;
    for(let i=0;i<6;i++){
      const z=(i+.5)*L/6;
      block(gangWidth-.011,.063,L/6-.004,oak[i],0,-.0315,z,.006);
      for(const s of [-1,1])post(.012,.009,dark,s*.686,-.002,z,7);
    }
    for(const s of [-1,1])block(.089,.067,L-.085,bark,s*.686,-.09,L*.5,.014);
  });
}

export function plankLanding(distant=false){
  return carve(({box,block,post,span,turn,strand,put})=>{
    const supports=[-10.57,-8.12,-5.79,-3.22,-.61,1.92,4.55,7.37,10.57];
    box(length,.074,depth-.038,dark,0,deck-.151,depth/2);
    for(const [i,x] of supports.entries()){
      for(const z of distant?[.57,5.47]:[.57,3.024,5.47]){
        post(.157,3.32,i%2===0?dark:bark,x,-.748,z,10,.209);
        if(!distant){
          post(.181,1.42,0x382e26,x,-.381,z,10,.206);
          post(.179,.083,0x43413a,x,.389,z);
        }
      }
      block(.264,.235,depth+.067,bark,x,deck-.234,depth/2,.027);
      if(i===0)continue;
      const a=supports[i-1];
      span([a,.04,5.479],[x,.818,5.479],.168,.147,bark);
      span([a,.818,5.51],[x,.04,5.51],.157,.132,cedar);
    }
    for(const z of [.169,1.97,3.87,5.552])
      box(length+.188,.242,.191,dark,0,deck-.436,z);
    for(let i=0;i<72;i++){
      const x=(i-35.5)*.3;
      const end=depth+.027*Math.sin(i*6.48);
      const cut=i%3===1?3.91:2.003;
      const tint=oak[(i*7+Math.floor(i/7))%8];
      if(distant)box(.3,.131,end,tint,x,deck-.0655,end*.5);
      else{
        for(const [z,w] of [[cut*.5,cut-.013],[(end+cut)*.5,end-cut-.013]])
          block(.293,.131,w,tint,x,deck-.0655,z,.009);
        for(const z of [cut-.073,cut+.07,5.537])post(.015,.012,dark,x,deck-.004,z,6);
      }
    }
    for(const side of [-1,1]){
      const x=stairX+(clear*.5+.089)*side;
      for(let i=0;i<3;i++){
        const z=.5*i*run,y=rim-(rim-deck)*i*.5;
        block(.149,1.17,.15,bark,x,y+.466,z,.015);
        block(.185,.041,.186,brass,x,y+1.026,z,.009);
        post(.069,.056,dark,x,y+1.086,z,8,.107);
      }
      for(const h of [.469,.921])span([x,rim+h,0],[x,deck+h,run],.089,.115,cedar);
      const end=side*10.57;
      const n=side===1?3:8;
      for(const h of [rim+.338,rim+.836])
        block(Math.abs(end-x),.098,.131,bark,(x+end)/2,h,.004,.016);
      for(let j=1;j<=n;j++){
        const u=x+(end-x)*j/n;
        block(.141,.976,.143,cedar,u,rim+.449,.004,.021);
        block(.172,.074,.174,dark,u,rim+.943,.004,.019);
      }
      for(const h of [.252,.811])box(.11,.098,5.569,bark,end,deck+h,2.794);
      for(let j=0;j<4;j++)post(.085,.932,bark,end,deck+.451,.161+j*1.808);
      const postX=gangX+side*(gangWidth*.5+.056);
      block(.107,1.039,.12,bark,postX,deck+.479,5.567,.013);
      turn([[.073,.918],[.079,1.014],[.054,1.066],[0,1.098]],brass,postX,deck,5.567,8);
      box(.071,.075,.801,cedar,postX,deck+.825,5.927);
      span([postX,deck+.263,5.586],[postX,deck+.827,6.301],.045,.051,dark);
      const xs=[postX,...fendersAt.filter(a=>side*(a-postX)>0).sort((a,b)=>side*(a-b)),end];
      for(let i=1;i<xs.length;i++){
        const x1=xs[i-1],x2=xs[i];
        const dip=Math.min(.21,Math.abs(x2-x1)*.057);
        strand([[x1,deck+.783,5.548],[(x1+x2)/2,deck+.78-dip,5.54],[x2,deck+.783,5.548]],.027,flax,6,9);
      }
    }
    for(const x of fendersAt){
      post(.148,3.547,bark,x,.282,5.484,10,.211);
      post(.17,.088,dark,x,deck+.955,5.484,10);
      for(let j=0;j<4;j++)
        post(.173,.031,line,x,deck+.702+j*.039,5.484,10);
    }
    if(!distant)for(const x of [-7.774,1.063,8.412]){
      for(let j=0;j<7;j++){
        const g=new THREE.TorusGeometry(.249+j*.017,.017,5,23);
        g.scale(1,.81,1);
        put(g,j%2===1?flax:line,x+j*.009,deck+.022+j*.007,5.016,rightAngle,.38);
      }
    }
    for(const x of lampsAt){
      const h=x>2?5.843:6.515;
      post(.097,h-deck,bark,x,(deck+h)/2,.717,10,.144);
      post(.165,.238,dark,x,deck+.128,.717);
      for(const y of [1.611,4.781,h-.232])
        post(.114,.093,trim,x,y,.717);
      box(.109,.131,2.129,cedar,x,4.987,1.607);
      span([x,4.25,.717],[x,4.968,1.536],.094,.101,cinnabar);
      post(.156,.078,brass,x,h-.123,.717);
      post(.079,.279,dark,x,h+.116,.717,8,.149);
      post(.006,.183,brass,x,5.039,2.182);
      if(x>2){
        box(.129,.163,2.588,cinnabar,x,h-.19,-.41);
        span([x,h-1.23,.717],[x,h-.236,-.312],.077,.094,bark);
      }
    }
    // Counter, ledger and runners under the awning.
    for(const x of [-4.914,-3.06,-1.178])for(const z of [.852,1.527])
      block(.103,1.011,.103,cedar,x,deck+.496,z,.012);
    for(let j=0;j<4;j++){
      block(4.112,.186,.043,oak[j],-2.988,deck+.236+j*.202,1.559,.009);
      block(4.211,.075,.211,oak[4+j],-2.988,deck+1.028,.906+j*.212,.009);
    }
    for(let j=0;j<3;j++)box(.359,.034,.252,j===2?0x405464:0xdfc68a,-1.828,2.157+.034*j,1.238,0,-.213);
    turn([[.083,0],[.089,.046],[.084,.238],[.09,.246],[.072,.258],[.073,.071]],0x8b4e29,-2.241,2.143,1.117,12);
    for(let i=0;i<6;i++)
      span([-2.24,2.18,1.116],[-2.27+Math.cos(i)*.115,2.481+i*.011,1.114+.09*Math.sin(i)],.007,.011,line,6);
    const ridge=(z)=>6.423-.293*(z-.689)-.328*Math.sin((z-.689)*1.105);
    for(let j=0;j<5;j++){
      const x=-9.798+j*2.68;
      for(let k=0;k<5;k++){
        const z=.68+.536*k;
        span([x,ridge(z),z],[x,ridge(z+.536),z+.536],.074,.099,bark);
      }
      if(j===0||j===4)span([x,5.343,.717],[x,ridge(2.618),2.618],.104,.118,cedar);
    }
    for(const z of [.611,3.239])
      box(10.998,.132,.125,bark,-4.43,ridge(z)-.039,z);
    for(const z of [-.102,3.269]){
      for(const x of [-5.592,-3.27])
        span([x,6.411,.666],[x,z<0?6.028:5.62,z],.083,.078,cinnabar);
      if(z>0)for(const x of [-5.592,-3.27])post(.022,.709,brass,x,5.322,z);
      const y=z<0?5.777:4.547;
      block(3.778,.998,.144,dark,-4.43,y,z,.027);
      for(const s of [-1,1]){
        block(3.843,.085,.197,cedar,-4.43,y+s*.458,z,.021);
        block(3.786,.028,.204,brass,-4.43,y+s*.407,z,.008);
        block(.091,.861,.197,cedar,-4.43+s*1.842,y,z,.018);
        block(.032,.809,.201,brass,-4.43+s*1.78,y,z,.007);
      }
    }
  });
}

// Cut the hem into separate sewn panels with forward-sloping folds. The
// squared ends drop a little lower than the centre between battens.
export function dockAwning(){
  return carve(({panel,strand})=>{
    const from=-10.073,to=1.211;
    const edge=(u,t)=>{
      const x=from+(to-from)*u;
      const z=.452+3.051*t;
      const y=6.517-.293*(z-.689)-.328*Math.sin((z-.689)*1.105)
        -.132*Math.sin(4*Math.PI*u)**2+.017*Math.sin(37*Math.PI*u+t*4.18);
      return [x,y,z];
    };
    for(let j=0;j<12;j++){
      panel(8,15,(u,v)=>edge((u+j)/12,v),j%2?0xffffff:0xe8e4dc);
      for(const [a,b,color] of [[0,.108,0xe6dab0],[.108,.139,0xb88741],[.139,1,j%2?0xf2efe1:0xe7e9e4]]){
        panel(8,5,(u,v)=>{
          const q=a+(b-a)*v;
          const [x,y,z]=edge((j+.006+.988*u)/12,1);
          return [x,y-q*(.414+.069*Math.sin(u*Math.PI)),z+.048*q+.041*q*Math.sin(u*9.726+j)];
        },color);
      }
      const path=Array.from({length:9},(_,i)=>edge(j/12,i/8));
      strand(path,.016,0xf0dcba,4,15);
    }
  });
}
