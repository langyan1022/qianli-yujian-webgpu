import {joinery,half,signs,STONE,PAVING} from '../world/landmark-joinery.js';
import {registerWalkablePlatform,registerWalkableRamp} from '../walkable-surfaces.js';
import {palaceProfile,palaceTimber} from './palace-timber.js';

const {cos,sin,ceil,abs,floor}=Math;
const ash=0x827c6e,blue=0x948d7d,pale=0xb4ab97,edge=0xc2b9a3,deep=0x686456;

function terrace(m,detail,plan){
  const {w,d,y,opening,through,wing}=plan,{box}=m;
  const n=plan.steps,run=plan.step*n;
  const course=(z0,z1,c,widen)=>box(c,0,(z0+z1)*.5,0,w+widen,z1-z0,d+widen,STONE);
  const waist=Math.min(y*.252,y*.304-.066);
  course(-.276,waist,deep,.145);
  course(waist,y*.304,blue,.116);
  course(y*.304,y-.204,ash,-.22);
  course(y-.204,y-.094,pale,.022);
  box(0xa59d8c,0,y-.051,0,w,.094,d,PAVING);
  m.solid(0,-.36,0,w-.236,y+.089,d-.236,'sanctuary-base');
  for(let i=0;i<4;i++){
    const side=i%2,angle=i*half,len=side?d:w,offset=side?w:d;
    const a=sin(angle)*offset*.5,b=cos(angle)*offset*.5;
    m.frame(a,0,b,angle);
    detail.face(a,0,b,angle);
    const pieces=ceil(len/1.57),unit=len/pieces;
    for(let j=0;j<pieces;j++){
      const u=unit*(j+.5)-len*.5;
      box(j%3?blue:0xa19785,u,y-.117,.026,unit-.017,.203,.135,STONE);
      if(!wing){
        box(j%2?0x8a826f:0x898071,u,y*.598,-.083,unit-.034,y*.601-.185,.164,STONE);
        box(blue,u,y*.516,-.001,unit*.82,y*.248,.071,STONE);
      }
    }
    const front=i===0||i===2&&through;
    const v=opening*.5;
    if(!wing){
      const low=-.164;
      const rail=(left,right)=>{
        const L=right-left,x=(right+left)*.5,n=ceil(L/2.986);
        box(edge,x,y+.898,low,L,.134,.159,STONE);
        box(blue,x,y+.167,low,L,.25,.219,STONE);
        m.solid(x,y,low,L,.943,.229,'balustrade');
        for(let k=0;k<n;k++){
          const u=left+k*L/n;
          box(pale,u,y+.507,low,.224,1.089,.235,STONE);
          detail.add('pierCap',u,y+1.038,low,.668);
          detail.add('fret',u+L/(2*n),y+.545,low,(L/n-.176)/2.928,.982,1);
        }
      };
      if(front){
        rail(-len*.5+.164,-v);
        rail(v,len*.5-.164);
      }else rail(-len*.5+.164,len*.5-.164);
    }
    if(!front)continue;
    for(let j=0;j<n;j++){
      const t=y*(1-j/n),z=(j+.5)*plan.step;
      box(j%3?0x9f9581:0xa59e8c,0,t*.5-.156,z,opening,t+.302,plan.step+.002,STONE);
      box(pale,0,t-.057,z+.456*plan.step,opening+.016,.086,.058,STONE);
    }
    for(const f of signs){
      const u=f*v;
      for(const [lift,height,width,tone] of [[.046,.203,.296,blue],[.183,.093,.352,pale],[.897,.139,.164,edge]]){
        if(wing&&lift>.5)continue;
        m.strut([u,y+lift,0],[u,lift,run],width,height,tone,STONE);
      }
      const posts=ceil(run/1.333);
      for(let j=0;j<=posts;j++){
        const t=y*(1-j/posts),h=wing?.409:1.061,z=run*j/posts;
        box(pale,u,t+h*.45,z,.239,h+.092,.263,STONE);
        if(!wing)detail.add('pierCap',u,t+1.013,z,.691);
        if(j<posts)m.solid(u,t-y/posts-.169,z+run/(posts*2),.264,h+y/posts+.245,run/posts+.073,'stair-cheek');
      }
    }
  }
  m.reset();
}

export function sanctuaryHall(kit,base,spec){
  const {x,z,yaw=0,width,depth,terraceH:y,through=false,wing=false}=spec;
  const step=.336,steps=Math.round(y*6);
  const w=width+(wing?1.673:4.448),d=depth+(wing?1.474:4.448);
  const opening=spec.stairWidth??(wing?4.542:through?9.18:8.154);
  const layout={w,d,y,opening,step,steps,through,wing};
  const plan=palaceProfile({...spec,role:wing?'wing':'inner',verdant:true,x});
  if(!wing){
    // The walls follow the furnished room. The outer columns stand beyond
    // them on the stone apron, leaving a clear covered aisle on all sides.
    const walk=through?1.611:1.737;
    Object.assign(plan,{sanctum:true,through,walk,w:width+2*walk-.914,d:depth+2*walk-.584,
      setBack:2.234,jade:0x264e51,red:0x823b2c,glaze:0x2d6a60,tile:0x35504c});
  }
  if(spec.finish)Object.assign(plan,spec.finish);
  const entry=kit.landmark(x,base,z,yaw,Math.hypot(w,d)*.5+1,(spec.precinct??'shangqing')+'-'+spec.label,detail=>{
    const m=joinery(true);
    terrace(m,detail,layout);
    return {...palaceTimber(plan,detail,m),plan};
  });
  registerWalkablePlatform(entry,{width:w,depth:d,topY:y+.009,baseY:-.236,exact:true});
  for(const k of through?signs:[1]){
    registerWalkableRamp(entry,{
      width:opening,zStart:k*d*.5,zEnd:k*(d*.5+step*steps),yStart:y,yEnd:.013,stepPad:0,
      treadHeight(u,v){
        const t=k*v-d*.5;
        if(abs(u)>opening*.5||t<-.001||t>step*steps+.001)return null;
        return y*(1-Math.max(0,floor((t-.019)/step))/steps);
      },
    });
  }
  return plan;
}
