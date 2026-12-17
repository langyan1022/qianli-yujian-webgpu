import * as T from 'three/webgpu';
import {signs,ink,gum,brass,half,PAINT,CLOTH,METAL,LIME} from '../world/landmark-joinery.js';
import {qinBoard,strings} from '../world/qin.js';
import {footed} from './court-cabinetry.js';

const {cos,sin}=Math;
const cylinder=new T.CylinderGeometry(1,1,1,12),orb=new T.SphereGeometry(1,9,5);
const vessel=points=>new T.LatheGeometry(points.map(p=>new T.Vector2(...p)),16);
const pot=vessel([[0,0],[.058,0],[.061,.013],[.049,.022],[.075,.041],[.104,.102],
  [.099,.146],[.076,.201],[.048,.224],[.039,.283],[.046,.299],[.039,.302]]);
const dish=vessel([[0,0],[.093,0],[.091,.014],[.123,.021],[.177,.066],[.178,.074],
  [.171,.075],[.152,.057],[.105,.029],[0,.029]]);
const handle=new T.TorusGeometry(.079,.009,6,18);
const bun=vessel([[0,0],[.042,0],[.053,.022],[.054,.042],[.041,.069],[.018,.076],[0,.069]]);
const teaColors=[0x98afa0,0xc7b091,0x507b74];
export const dining={table:.846,seat:.471,space:.922,dais:.341,stageZ:-6.983,rest:.46};
export const tables=signs.flatMap(s=>[-2.84,1.178,5.534].map((z,j)=>({x:s*(j===1?6.193:5.294),z})));
export const lute={...strings,z:dining.stageZ+strings.z};

export function musicSeat(m,x,y,z,back){
  footed(m,x,z,y,.576,.513,dining.seat-.052);
  m.box(0x466456,x,y+dining.seat-.022,z,.528,.044,.482,CLOTH);
  if(!back)return;
  const v=z+.241*back;
  for(const s of signs){
    m.box(gum,x+s*.247,y+.841,v,.051,.908,.056);
    m.box(ink,x+s*.247,y+1.209,v,.078,.055,.073);
  }
  m.box(0x754322,x,y+1.213,v,.629,.108,.076);
  m.box(0x8d5929,x,y+.853,v,.13,.624,.061);
  m.box(0x4f2b1c,x,y+.51,v,.541,.051,.068);
}

function ewer(m,x,y,z,color){
  const {part}=m;
  part(pot,color,x,y,z,1,1,1,0,0,0,LIME);
  part(orb,brass,x,y+.305,z,.051,.016,.051,0,0,0,METAL);
  part(orb,0x907747,x,y+.329,z,.021,.019,.021,0,0,0,METAL);
  part(handle,color,x+.086,y+.181,z,.851,1.123,1,0,0,0,LIME);
  part(cylinder,color,x-.109,y+.186,z,.024,.199,.025,0,0,.572,LIME);
  part(cylinder,color,x-.163,y+.275,z,.017,.068,.018,0,0,.402,LIME);
}

export function feastSetting(m,variant){
  const {table:h,space}=dining;
  const {part,box}=m;
  footed(m,0,0,0,1.726,1.159,h-.008,true,true,'both');
  for(const side of signs){
    musicSeat(m,0,0,side*space,side);
    const x=-side*.354;
    part(dish,teaColors[(variant+1)%3],x,h,.363*side,.519,.663,.519,0,0,0,LIME);
    part(cylinder,0x703117,x,h+.024,.363*side,.06,.009,.059);
    for(const a of signs){
      box(0x3e2317,x-.182*side+.013*a,h+.012,.357*side,.009,.009,.234);
      box(brass,x-.182*side+.013*a,h+.012,.44*side,.01,.01,.011,METAL);
    }
  }
  const colors=[0xab482a,0xcf9639,0xb78c37];
  for(let j=0;j<3;j++){
    const x=(j-1)*.389,z=.031*cos(j*9.18+variant*3.818);
    part(dish,teaColors[(j+variant)%3],x,h,z,1,1,1,0,0,0,LIME);
    const type=(j+variant)%3;
    if(type===1){
      for(let a=0;a<4;a++){
        const u=x+.077*sin(a*half),v=z+.077*cos(a*half);
        part(bun,0xe0c792,u,h+.045,v,1,1,1);
        for(let k=0;k<6;k++){
          part(orb,0xd7bd8b,u+.02*sin(k*1.047),h+.112,v+.02*cos(k*1.047),.012,.013,.016,0,k*1.047,0);
        }
      }
      continue;
    }
    for(let a=0;a<9;a++){
      const theta=2.399*a,r=Math.sqrt(a)*.039;
      const u=x+r*sin(theta),v=z+r*cos(theta),w=h+.081+.024*cos(theta*3);
      part(orb,colors[(a+type)%3],u,w,v,.039,.037,.043,0,theta,0);
      if(a%2===0)part(orb,0x506331,u,w+.032,v,.029,.006,.066,.197,theta,0);
    }
  }
  ewer(m,.674,h,-.133,teaColors[variant]);
}

export function musicTable(m){
  const {stageZ}=dining;
  const y=dining.dais,z=lute.z,h=y+lute.high;
  musicSeat(m,0,y,stageZ-.064,0);
  footed(m,0,z,y,1.592,.438,.754,true,true,'both');
  qinBoard(m,z,h);
}
