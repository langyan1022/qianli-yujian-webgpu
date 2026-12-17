import * as T from 'three/webgpu';
import {joinery,signs,half,brass,ink,cedar,gum,METAL,STONE,PAINT}
  from '../world/landmark-joinery.js';
import {registerWalkableRamp} from '../walkable-surfaces.js';
import {groundY,bridgeRise,residence as g} from './estate-plan.js';
import {hang} from './music-gate.js';

const {abs,cos,PI}=Math;
const rock=[0x82796b,0x867c69,0x796f63,0x8d8071,0x93846f,0x827b6e];
const paving=[0x9c907a,0x938975,0x938369,0x8b816f];
const timber=[0x734026,0x874b34,0x905431,0x77412a];
const knob=new T.LatheGeometry([[0,.138],[.073,.091],[.083,.047],[.072,.01],[.041,0],
  [.038,-.023],[.09,-.038],[.092,-.071],[0,-.071]].map(v=>new T.Vector2(...v)),12);

// The bridge is a continuous parabolic span in Z, turned across the
// pool after building. Stop every pier at the bank rather than filling
// the channel. The arch and the height probes share both springings.
function crossing(p){
  const m=joinery(true),{strut,box}=m;
  const timbered=p.variant===1,open=p.variant===2;
  const wall=g.bank-.107;
  const w=2*g.bank,len=p.span,n=16,step=len*2/n;
  const y=v=>bridgeRise(p,v);
  const soffit=v=>y(v)-.471-.558*(v/len)**4;
  const span=(x,a,b,f,rise,width,depth,hue,surface=STONE)=>{
    strut([x,f(a)+rise,a],[x,f(b)+rise,b],width,depth,hue,surface);
  };
  for(const s of signs){
    const at=len*s*.921;
    box(0x797264,0,-.309,at,w+.369,.531,len*.16,STONE);
    for(const t of signs){
      const x=t*wall;
      box(0x968774,x,.068,at,.359,.397,len*.161,STONE);
    }
  }
  for(let i=0;i<=n;i++){
    const a=-len+i*step,h=y(a);
    for(const s of signs){
      const x=s*wall;
      const shade=timbered?gum:rock[(i+4)%6],finish=timbered?0:STONE;
      if(!open||i%2===0){
        box(shade,x,h+.548,a,.171,1.249,.185,finish);
        box(timbered?ink:0x746957,x,h+1.128,a,.218,.112,.219,finish);
        m.part(knob,timbered?brass:0x988975,x,h+1.251,a,1.171,1.042,1.171,0,0,0,timbered?METAL:STONE);
        if(!timbered)box(0x91826f,x,h+.117,a,.282,.263,.269,STONE);
      }
      if(timbered&&(i===2||i===n-2)){
        box(p.tone.wood,x,h+1.556,a,.133,2.921,.137);
        box(ink,x+s*.265,h+3.005,a,.844,.126,.127);
        strut([x,h+2.479,a],[x+s*.446,h+3.004,a],.079,.088,cedar);
        hang(m,x+s*.563,h+2.982,a,.173,.122);
      }
    }
    if(i===n)break;
    const b=a+step,c=(a+b)*.5;
    const low=Math.min(h,y(b)),high=Math.max(h,y(c),y(b));
    // No upright collision volume under the vault.
    m.solid(0,low-.518,c,w,high-low+.449,step+.003,'estate-bridge-deck');
    m.site.blocks.at(-1).deck=true;
    const count=timbered?6:3;
    for(let k=0;k<count;k++){
      const r=a+k*step/count,t=r+step/count;
      const top=timbered?timber[(i*3+k)%4]:paving[(i*3+k)%4];
      span(0,r+.003,t-.003,y,-.063,w,.126,top,timbered?0:STONE);
      if(!timbered){
        span(0,r,t,soffit,.116,w+.132,.238,rock[(k+i*5)%6]);
        for(const s of signs){
          const d=soffit((r+t)/2)-y((r+t)/2);
          span(s*(g.bank-.103),r,t,y,d*.5,.289,-d-.061,0x686052);
        }
      }else{
        for(const x of [-1.36,-.463,.463,1.36]){
          span(x,r-.007,t+.007,y,-.235,.185,.267,gum,0);
        }
      }
    }
    if(timbered)box(ink,0,y(c)-.359,c,w+.467,.167,.195);
    for(const s of signs){
      const x=s*wall;
      m.solid(x,low-.055,c,.184,high-low+1.241,step+.016,'bridge-rail');
      if(timbered){
        span(x,a,b,y,1.041,.127,.114,p.tone.red,PAINT);
        span(x,a,b,y,.189,.122,.123,cedar,0);
        span(x,a,b,y,.884,.089,.066,ink,0);
        for(const q of signs){
          strut([x,h+.544+q*.297,a],[x,y(b)+.544-q*.297,b],.068,.069,cedar);
        }
        box(brass,x,y(c)+.547,c,.095,.135,.135,METAL);
      }else{
        span(x,a,b,y,1.022,.17,.124,0x978975);
        span(x,a,b,y,.181,.184,.157,0x756a5f);
        if(open){
          span(x,a,b,y,.768,.122,.081,0x847663);
          for(let j=0;j<4;j++){
            const z=a+(j+.5)*step/4;
            box(0x908576,x,y(z)+.494,z,.093,.533,.093,STONE);
          }
        }else{
          span(x,a,b,y,.582,.108,.698,rock[i%6]);
          for(const t of signs){
            const u=x+t*.062;
            for(const off of [.323,.824])span(u,a+.132,b-.132,y,off,.052,.049,0x978979);
            for(let j=0;j<=6;j++){
              const z=c+(j-3)*.146;
              const height=.103+.062*cos(j*PI/3);
              box(0x92846d,u,y(z)+.582,z,.029,height,.121,STONE,.521);
            }
          }
        }
      }
    }
  }
  return {geometry:m.finish(),site:m.site};
}

export function gardenBridge(kit,p){
  const {x,z}=p.pond;
  const entry=kit.landmark(x,groundY,z,half,p.span+1,'estate-garden-bridge',()=>crossing(p));
  const treadHeight=(u,v)=>abs(u)<=g.bank&&abs(v)<=p.span?bridgeRise(p,v):null;
  for(const s of signs){
    registerWalkableRamp(entry,{width:g.bank*2,zStart:s<0?-p.span:0,zEnd:s<0?0:p.span,
      yStart:s<0?0:p.arch,yEnd:s<0?p.arch:0,stepPad:0,treadHeight});
  }
}
