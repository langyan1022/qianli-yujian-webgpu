import * as THREE from 'three/webgpu';
import { carve, cedar, bark, dark, brass, cinnabar } from '../world/river-craft.js';

const {sin,cos,PI}=Math;
const rope=0xb09060;
const ends=x=>Math.min(1,Math.max(0,(Math.abs(x)-1.21)/(x>0?2.636:2.441)));
const beam=x=>.895-.673*ends(x)**1.584;
const sheer=x=>(x>0?.448:.315)*ends(x)**2.47;
const along=f=>-3.65+7.496*f;
function plank(x,t,s){
  const u=x-.124*t*t*x;
  return [u,sheer(x)-.762*t,s*beam(x)*(1.035-.061*t-.558*t*t)];
}
const boards=[0x664234,0x936043,0x7e4b30,0x674536,0x563728,0x413228];
const curved=(start,stop,num,fn)=>Array.from({length:num+1},(_,i)=>fn(start+(stop-start)*i/num));

export function skiff(){
  return carve(({panel,strand,span,post,box,put})=>{
    for(const s of [-1,1]){
      for(let i=0;i<6;i++){
        panel(30,2,(u,v)=>plank(along(u),(i+v)/6,s),boards[i]);
        const seam=curved(0,1,30,u=>plank(along(u),i/6,s));
        strand(seam,i===0?.043:.012,i===0?cedar:dark,5,32);
      }
      for(let j=0;j<11;j++){
        const x=(j-5)*.614;
        span([x,.024+sheer(x),s*beam(x)],[x,-.232+sheer(x),s*beam(x)*.872],.066,.076,bark);
      }
      const lip=curved(0,1,28,u=>plank(along(u),-.063,s));
      strand(lip,.026,0xb18962,5,30);
    }
    for(const x of [along(0),along(1)]){
      panel(1,5,(u,t)=>plank(x,t,2*u-1),bark);
      const b=beam(x);
      span([x,sheer(x),-b],[x,sheer(x),b],.093,.126,cedar);
    }
    for(let i=0;i<23;i++){
      const x=(i-11)*.271;
      box(.265,.045,1.861*beam(x),boards[i%4],x,sheer(x)-.189,0,0,0,(sheer(x+.136)-sheer(x-.136))/.272);
    }
    for(const x of [-2.275,2.606,3.056]){
      box(.266,.072,beam(x)*2.063,0xad7547,x,sheer(x)+.022,0);
      if(x!==2.606)post(.068,.351,bark,x,sheer(x)+.157,0);
    }
    const a=[1.989,.202,-.662],b=[-2.828,.219,-.831];
    span(a,b,.032,.049,0xba8c58,7);
    box(.774,.038,.127,0x9a6336,-2.619,.227,-.818,0,-.033);
    for(let i=0;i<4;i++)put(new THREE.TorusGeometry(.197+i*.018,.012,4,18),rope,1.357,-.147+i*.018,.253,PI/2);
  });
}

export function skiffAwning(){
  return carve(({panel,strand,box})=>{
    const arch=(x,t,b=.786)=>{
      const a=PI*(t-.5);
      return [x,.102+1.057*cos(a),b*sin(a)];
    };
    const colors=[0x726049,0x9e845b,0x816347,0x9e8056,0x80633f];
    for(let j=0;j<5;j++){
      const a=-1.765+j*.529;
      panel(4,19,(u,v)=>arch(a+.53*u,v,.785+.018*sin(u*PI)),colors[j]);
    }
    for(let j=0;j<6;j++){
      const x=-1.761+j*.529;
      strand(curved(0,1,15,t=>arch(x,t,.807)),.029,j%2?bark:dark,5,17);
      if(j===0||j===5)strand(curved(0,1,16,t=>arch(x,t,.771)),.018,brass,5,18);
    }
    for(const s of [-1,1]){
      box(2.846,.101,.081,bark,-.419,.08,s*.796);
      box(2.74,.038,.091,cinnabar,-.419,.118,s*.798);
    }
  });
}

// Leave headroom for a topknot beneath the tassel on the first tread.
export const quayArmY=5.747;

export function quayFittings(){
  return carve(({block,span,strand,put,post,box,turn})=>{
    for(let i=0;i<=5;i++){
      const x=.017+i*2.387;
      block(.283,.172,.283,0x938579,x,2.717,-.19,.032);
      post(.074,.927,bark,x,3.207,-.19,8,.095);
      post(.087,.051,brass,x,3.651,-.19);
      post(.091,.07,cedar,x,3.69,-.19,8,.098);
      if(i<5){
        box(2.39,.091,.097,cedar,x+1.192,3.538,-.19);
        box(2.39,.078,.08,dark,x+1.192,2.945,-.19);
        for(let j=0;j<4;j++){
          const u=x+j*.596;
          span([u,2.945,-.19],[u+.297,3.535,-.19],.037,.052,bark);
          span([u+.297,3.535,-.19],[u+.593,2.945,-.19],.037,.052,bark);
        }
      }
    }
    for(const [x,a,z] of [[4.789,5.766,3.346],[11.472,11.097,3.346]]){
      post(.101,1.837,bark,x,.226,1.978,9,.11);
      for(let i=0;i<4;i++){
        put(new THREE.TorusGeometry(.112,.017,4,12),rope,x,1.039+i*.025,1.978,PI/2);
      }
      strand([[x,1.082,1.978],[(x+a)/2,.763,2.586],[a,.859,z]],.019,rope);
    }
    // A pivoting pole and lantern arm above the top step.
    const u=-.132,v=1.949;
    block(.432,.223,.432,0x8b8272,u,2.753,v,.03);
    const y=quayArmY,foot=2.849,tip=y+.245;
    post(.102,tip-foot,bark,u,(tip+foot)/2,v,10,.126);
    span([u,y,v],[u,y,v-1.192],.088,.085,cedar);
    span([u,y-.54,v],[u,y+.013,v-.654],.076,.066,cedar);
    turn([[.193,0],[.143,.102],[.137,.246],[.186,.287],[.124,.364]],0x716658,u,2.849,v);
    for(const ring of [3.456,y-.142,y+.177])post(.127,.059,brass,u,ring,v);
  });
}
