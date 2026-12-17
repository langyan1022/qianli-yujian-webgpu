import * as T from 'three/webgpu';
import {joinery,cedar,gum,ink,brass,signs,PAINT,CLOTH,LIME,METAL}
  from '../world/landmark-joinery.js';
import {desk,shelf,footed} from './court-cabinetry.js';
import {manuscripts,paperTop} from './manuscript.js';
import {feastSetting} from './wine-tables.js';
import {inn,innTables,ledger} from './wayside-plan.js';

const vessel=(pts,n)=>new T.LatheGeometry(pts.map(([x,y])=>new T.Vector2(x,y)),n);
const jar=vessel([[0,0],[.163,0],[.179,.031],[.183,.096],[.236,.237],[.269,.418],
  [.268,.48],[.241,.562],[.182,.63],[.129,.668],[.124,.696],[.157,.719],[.154,.746],[0,.747]],22);
const seal=vessel([[0,.79],[.133,.777],[.168,.732],[.143,.69],[.159,.654],[.204,.64],[.19,.625],[.147,.626]],22);
const rope=new T.TorusGeometry(.154,.013,6,22);
const porcelain=vessel([[0,0],[.056,0],[.061,.016],[.056,.027],[.119,.053],[.155,.107],
  [.162,.132],[.151,.131],[.139,.101],[.11,.064],[.053,.033],[0,.031]],21);
const coins=new T.TorusGeometry(.037,.009,6,11);
const wood=[0x503024,0x6f4628,0x674b38],ceramic=[0x6a7656,0x504133,0x423d32,0x70411e];
const {PI,cos,sin}=Math;

function jug(m,x,y,z,k,r){
  const {part}=m;
  part(jar,ceramic[k%4],x,y,z,r,r,r,0,0,0,LIME);
  part(seal,k%3===1?0x987049:0x873021,x,y,z,r,r,r,0,0,0,CLOTH);
  for(let i=0;i<2;i++)part(rope,0xb59962,x,y+r*(.681+i*.023),z,r,r,r,.5*PI,0,0);
  // Two crossed strips of paper carry a small red seal.
  for(const side of signs)m.box(0xd6b67d,x,y+r*.79,z,r*.34,.01,.039,CLOTH,0,side*.614);
  m.box(0x882d22,x,y+r*.797,z,.049,.008,.048,PAINT);
}

function provisions(m,site){
  const {box,part}=m;
  const y=inn.low;
  const x=-3.139,z=-2.176;
  shelf(m,x,y,-4.149,3.443,site.id==='ford'?17:2,true);
  desk(m,ledger.x,ledger.y,ledger.z,4);
  footed(m,x,z,y,3.381,.983,.965,true);
  for(let j=0;j<18;j++)box(wood[j%3],x+(j-8.5)*.18,y+.436,z+.394,.173,.803,.071);
  for(const h of [.113,.816]){
    box(ink,x,y+h,z+.432,3.289,.084,.071);
    for(let j=-2;j<=2;j++)box(brass,x+j*.664,y+h,z+.474,.035,.039,.012,METAL);
  }
  const a=y+.973;
  for(let j=0;j<3;j++)jug(m,x-1.328+j*.419,a,z-.157,j+2,.672+j*.053);
  for(let j=0;j<4;j++)for(let i=0;i<4+j%3;i++){
    const u=x+.589+.423*(j%2),v=z-.195+Math.floor(j*.5)*.425;
    part(porcelain,j%2?0x8ca096:0xc4b899,u,a+i*.048,v,1,1,1,0,0,0,LIME);
  }
  for(let i=0;i<18;i++){
    const angle=i*2.4;
    part(coins,0x927349,x+.041+.095*cos(angle),a+.017+Math.floor(i/6)*.015,
      z+.137+.082*sin(angle),1,1,1,.5*PI,angle,0,METAL);
  }
  for(let i=0;i<4;i++){
    const u=x-.344+(i-1.5)*.703;
    jug(m,u,y,-1.173,i,1.08+.085*sin(i*1.432));
    m.solid(u,y,-1.173,.579,.918,.579,'wine-jar');
  }
  const tone=site.cloth;
  for(const s of signs){
    box(tone,s*.938,y+.009,0,.11,.016,8.953,CLOTH);
    box(0xb69762,s*.919,y+.018,0,.017,.006,8.936,CLOTH);
    for(let j=-8;j<=8;j++)box(0xc8a872,s*.982,y+.019,j*.517,.057,.006,.057,PAINT,0,.7854);
  }
  box(0x665139,0,y+.006,0,1.848,.011,8.961,CLOTH);
}

export function furnishInn(kit,site,origin,light){
  const sheet=manuscripts(light);
  const {x,y,z}=origin;
  kit.landmark(x,y,z,site.yaw,10,'wayside-pantry',()=>{
    const m=joinery(true);
    provisions(m,site);
    for(const [i,[u,h,v]] of innTables.entries()){
      m.frame(u,h,v);
      feastSetting(m,(i+(site.id==='ford'?1:0))%3);
      m.reset();
    }
    const entry=new T.Matrix4().makeTranslation(ledger.x,ledger.y+paperTop+.003,ledger.z);
    return {geometry:m.finish(),site:m.site,bind(root){
      sheet(root,[entry],site.id);
      return eye=>{
        root.visible=(eye.x-x)**2+(eye.z-z)**2<69**2;
      };
    }};
  });
}
