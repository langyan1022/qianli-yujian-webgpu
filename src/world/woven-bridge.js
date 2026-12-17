import * as THREE from 'three/webgpu';
import {carve,hewn,paintedWood,paintedStone,solid} from './river-craft.js';
import {oakBridgeDeck} from '../tsl/settlement-node.js';

const pi=Math.PI;
const warm=[0x976849,0x90664d,0x956b4b,0x996c4b,0x886141,0x946747,0x7e5941,0x956747];
const lacquer=0x81331f,red=0xa6452e,brown=0x603e28,pale=0xb78d5e,old=0x422922;
const iron=0x423d33,gold=0xcb9550,green=0x3d5854;

export function rainbowGrade({span,ay,by,archRise}) {
  return x=>{
    const t=x/span;
    return ay+(by-ay)*t+Math.sin(pi*t)*archRise+.075;
  };
}

// Each cross plank terminates on a stringer. Alternate the butt joints
// so none of the three plank seams run the length of the bridge.
export function bridgeBoards(spec){
  const {span,width}=spec;
  const grade=rainbowGrade(spec);
  const cells=Math.ceil(span/.274);
  const lip=width*.5+.096;
  const step=span/cells;
  return carve(({put})=>{
    for(let i=0;i<cells;i++){
      const x=(i+.5)*step;
      const y0=grade(i*step),y1=grade((i+1)*step);
      const angle=Math.atan2(y1-y0,step);
      const run=Math.hypot(step,y1-y0)-.009;
      const seams=[-lip,-1.164*(1+(i%2)),1.164*(1+((i+1)%2)),lip];
      for(let k=0;k<3;k++){
        const z0=seams[k],z1=seams[k+1],z=(z0+z1)*.5;
        const board=hewn(run,.132,z1-z0-.011,.009);
        const {uv,position:p,normal}=board.attributes;
        const seed=(i*17+k*5)%14;
        for(let j=0;j<p.count;j++){
          const u=(seed+.51+p.getX(j)/run*.886)/14;
          uv.setXY(j,u,-(z+p.getZ(j))/3.08+i*.37+k*.25);
          if(j>=24)normal.setXYZ(j,0,1,0);
        }
        const tint=warm[(i*331+k*13+Math.floor(i/3)*7)%warm.length];
        const h=.066+Math.sin(i*12+k*3)*.0017;
        put(board,tint,x+h*Math.sin(angle),(y0+y1)*.5-h*Math.cos(angle),z,0,0,angle);
      }
    }
  });
}

function bridgeTruss(spec) {
  const {width,span}=spec,lip=width*.5;
  const grade=rainbowGrade(spec);
  return carve(({block,post,put,span:beam,box})=>{
    // Stagger the two sets of woven ribs. The outermost timbers finish
    // with an iron strap and hardwood dowel at every cross tie.
    for(let r=-4;r<=4;r++){
      const z=r*width/8.3;
      const even=!(r%2);
      const stops=even?[.02,.249,.5,.751,.98]:[.038,.34,.66,.962];
      const wood=Math.abs(r)===4?lacquer:(even?brown:old);
      const point=t=>[span*t,t<.05||t>.95?.68:grade(t*span)-(even?.38:.54),z];
      for(let k=1;k<stops.length;k++){
        const a=point(stops[k-1]),b=point(stops[k]);
        beam(a,b,.163,.17,wood,10);
      }
    }
    for(const t of [.119,.237,.347,.5,.653,.763,.881]){
      const x=t*span,y=grade(x)-.509;
      beam([x,y,-lip-.52],[x,y,lip+.52],.147,.147,brown,12);
      for(const s of [-1,1]){
        for(const offset of [.16,.401]){
          put(new THREE.CylinderGeometry(.162,.162,.088,12),iron,x,y,s*(lip+offset),pi/2);
        }
        put(new THREE.CylinderGeometry(.134,.134,.014,12),pale,x,y,s*(lip+.522),pi/2);
        post(.045,.56,old,x,y,s*(lip+.256),8);
      }
    }
    for(let i=0;i<32;i++) {
      const x0=span*i/32,x1=span*(i+1)/32, x=(x0+x1)*.5;
      const y0=grade(x0),y1=grade(x1),y=(y0+y1)*.5;
      const angle=Math.atan2(y1-y0,x1-x0),len=Math.hypot(x1-x0,y1-y0);
      box(len+.023,.097,width+.122,old,x,y-.186,0,0,0,angle);
      for(const s of [-1,1]){
        block(len+.01,.237,.22,brown,x,y-.26,s*(lip-.013),.014,0,0,angle);
        block(len+.01,.109,.192,lacquer,x,y+.06,s*(lip-.111),.012,0,0,angle);
      }
      for(const z of [-2.328,-1.164,0,1.164,2.328]){
        box(len+.016,.252,.202,brown,x,y-.287,z,0,0,angle);
      }
    }
    const count=Math.ceil(span/.274);
    for(let i=0;i<count;i++){
      const x=span*(i+.5)/count,y=grade(x);
      for(const s of [-1,1]){
        post(.023,.019,iron,x,y-.005,(lip-.353)*s,7);
        post(.018,.018,old,x,y-.004,(s*((i%2?1.164:2.328)+.078)),7);
      }
    }
  });
}

function bridgeRail(spec,lamps){
  const {width,span}=spec;
  const grade=rainbowGrade(spec);
  const bays=12;
  return carve(({post,block,turn,box,span:beam,put})=>{
    for(const s of [-1,1]){
      const z=s*(width*.5-.137);
      for(let i=0;i<=bays;i++){
        const x=i*span/bays,y=grade(x);
        const tall=i===2||i===6||i===10;
        const h=tall?3.78:1.143;
        const radius=tall?.113:.091;
        block(.307,.197,.314,brown,x,y+.139,z,.029);
        post(radius,h,red,x,y+h/2,z,12,radius+.014);
        for(const top of [.299,.762,1.05])post(radius+.021,.054,iron,x,y+top,z);
        turn([[radius,h-.035],[.15,h],[.137,h+.037],[.083,h+.056],[.125,h+.116],
          [.086,h+.191],[.033,h+.223],[.002,h+.247]],gold,x,y,z,12);
        if(tall){
          // Outboard crane with knee brace, two bindings and a suspended silk lantern.
          block(.14,.123,1.372,lacquer,x,y+3.566,z+s*.315,.018);
          beam([x,y+2.695,z],[x,y+3.51,z+s*.717],.069,.09,brown);
          for(const top of [2.716,3.435,3.687])post(.14,.067,brown,x,y+top,z);
          for(let j=0;j<6;j++)post(.123,.02,pale,x,y+1.389+j*.022,z,12);
          const scale=i===6?1.36:1.12;
          lamps.push([x,y+3.52-.68*scale,z+s*.844,scale,i!==6]);
        }
      }
      for(let i=0;i<bays;i++){
        const x0=i*span/bays,x1=x0+span/bays,y0=grade(x0),y1=grade(x1);
        const x=(x0+x1)*.5,y=(y0+y1)*.5;
        const run=Math.hypot(x1-x0,y1-y0),theta=Math.atan2(y1-y0,x1-x0);
        const at=(u,h)=>[x0+(x1-x0)*u,y0+(y1-y0)*u+h,z];
        beam(at(0,.968),at(1,.968),.076,.082,red,10);
        for(const h of [.174,.628,.739]){
          block(run-.095,h>.7?.053:.088,.114,h>.7?red:brown,x,y+h,z,.011,0,0,theta);
        }
        for(let j=0;j<4;j++){
          const t=.13+j*.247;
          box(.044,.451,.051,lacquer,...at(t,.409));
          box(.044,.142,.062,green,...at(t,.656));
          const p=at(t+.125,.403);
          if(j<3)put(new THREE.TorusGeometry(.142,.027,4,4,2*pi),red,...p);
        }
      }
    }
  });
}

function abutments({span,width,ay,by}){
  return carve(({put,box,block})=>{
    const stones=[0x8a8070,0x756f64,0x8e8b7b,0x79766d];
    const w=width+.89;
    for(const s of [-1,1]){
      const base=s===1?ay:by;
      const x=t=>s===1?t:span-t;
      box(4.215,base+.763,w-.34,0x574e46,x(1.636),(base-.856)/2,0);
      for(const dir of [-1,1]){
        const z=dir*(w/2-.164);
        for(let k=0;k<7;k++){
          const dh=(base+.153)/7;
          const step=k<3?1.197:1.09;
          for(let j=0;j<4;j++){
            block(step-.008,dh-.007,.44,stones[(k*7+j)%4],x((j+.5)*step-.573),dh*(k+.5)-.162,z,.026);
          }
        }
        const u=x(-.438);
        block(.977,.232,.478,0x827568,u,base+.11,z,.046);
        block(.828,.148,.418,0x987d62,u,base+.293,z,.027);
        put(new THREE.CylinderGeometry(.372,.372,.318,24),0xa59880,u,base+.611,z,pi/2);
        for(const j of [-1,1]){
          const v=z+j*.166;
          put(new THREE.TorusGeometry(.304,.037,6,24),0xbeb395,u,base+.611,v);
          put(new THREE.CylinderGeometry(.127,.168,.069,14),0x857766,u,base+.611,v,pi/2);
          for(let k=0;k<10;k++){
            const a=k*pi*.2;
            put(new THREE.SphereGeometry(.032,6,4),0xbab19c,u+Math.sin(a)*.228,base+.611+Math.cos(a)*.228,v);
          }
        }
      }
      for(let j=0;j<9;j++){
        const z=(j-4)*w/9;
        block(.811,.658,w/9-.015,0x55574e,x(4.226),.177,z,.037);
        block(.629,base-.632,w/9-.017,stones[j%4],x(4.201),(base+.39)/2,z,.032);
        block(.711,.247,w/9-.018,0x8a8579,x(4.202),base-.093,z,.016);
      }
    }
  });
}

export function makeRainbowBridge(parent,spec,lanterns){
  const {start,end,span}=spec;
  const frame=new THREE.Group();
  frame.name='woven-timber-arch';
  frame.position.set(start[0],0,start[1]);
  frame.rotation.y=-Math.atan2(end[1]-start[1],end[0]-start[0]);
  frame.userData.noConsolidate=true;
  parent.add(frame);
  const wood=paintedWood();
  const deck=solid(frame,'qingxi-rainbow-bridge-deck',bridgeBoards(spec),oakBridgeDeck());
  solid(frame,'woven-ribs-and-stringers',bridgeTruss(spec),wood);
  solid(frame,'qingxi-rainbow-bearings',abutments(spec),paintedStone());
  const lights=[];
  solid(frame,'lacquered-rails',bridgeRail(spec,lights),wood);
  const ux=(end[0]-start[0])/span,uz=(end[1]-start[1])/span;
  for(const [x,y,z,k,amber] of lights){
    lanterns.push([start[0]+ux*x-uz*z,y,start[1]+uz*x+ux*z,k,amber]);
  }
  return deck;
}
