import {registerWalkablePlatform} from '../walkable-surfaces.js';
import {signs,oak,gum,ink,cedar,PAVING,STONE,PAINT,CLOTH} from '../world/landmark-joinery.js';
import {workshop} from './workshop.js';
import {gardenHouse} from './garden-pavilions.js';
import {flowerBench,measure,sheaf} from './outer-furnish.js';
import {plaque} from './estate-joinery.js';
import {shelf} from './court-cabinetry.js';
import {yard,gardenPoint} from './outer-plan.js';

const {cos,sin}=Math;
const w=10.23,d=9.776,high=.124;

function racks(m,s){
  const {box}=m;
  // Thin slatted trays sit in a pegged drying rack. Alternate sun and
  // shadow across the grain instead of a solid block at the back wall.
  for(const side of signs){
    const u=side*2.871,z=-3.036;
    for(const a of signs)for(const b of signs){
      box(gum,u+a*1.316,1.25,z+b*.597,.102,2.498,.113);
    }
    m.solid(u,0,z,2.762,2.514,1.351,'drying-rack');
    for(let j=0;j<5;j++){
      const y=.318+j*.493;
      box(cedar,u,y,z,2.764,.072,1.222);
      for(const a of signs){
        box(oak,u,y+.054,z+a*.521,2.546,.103,.065);
        box(gum,u+1.246*a,y+.054,z,.066,.103,1.064);
      }
      if(m.near){
        if((side+j+s)%3)box(0xbc9358,u,y+.074,z,2.416,.065,.969,CLOTH);
        for(let i=0;i<14;i++)box(0xb38e54,u+.176*(i-6.5),y-.043,z,.068,.025,1.236);
      }
    }
  }
}

function shelter(m,p,s){
  const flower=p.id==='yichun',thatch=!flower&&s<0;
  const plan={label:flower?'理花':'',d:0,red:p.red};
  const {box}=m,h=flower?3.713:3.364;
  box(0x796f5b,0,-.315,0,w-.087,.71,d-.083,STONE);
  box(0x958975,0,high-.078,0,w,.156,d,PAVING);
  m.frame(0,high,0);
  for(const side of signs){
    const z=side*4.283;
    for(let j=0;j<4;j++){
      const u=3.027*(j-1.5);
      m.post(u,z,0,h,.144,p.wood);
      for(const t of signs)if(j+t>=0&&j+t<4){
        m.strut([u,h-.914,z],[u+t*.861,h-.248,z],.138,.16,p.wood);
      }
    }
    box(ink,0,h-.164,z,9.956,.245,.271);
    box(p.trim,0,h-.086,z,10.059,.124,.291,PAINT);
    for(const t of signs)box(cedar,side*4.542,h-.111,t*2.147,.216,.304,4.335);
    m.post(side*4.542,0,0,h,.144,p.wood);
    for(const row of [-1,1])m.rail(side*3.103,0,row*4.283,2.644,p.wood,.822);
  }
  for(let i=0;i<23;i++){
    const u=(i-11)*.435;
    box(gum,u,h+.043,0,.109,.147,10.48);
    box(0x9e8353,u,h+.043,5.245,.09,.109,.052);
  }
  if(flower){
    if(m.near)for(const t of signs){
      flowerBench(m,2.84*t,0,.721,p.seed+t);
      shelf(m,2.64*t,0,-3.381,2.974,p.seed+t,true);
    }
    for(let j=-3;j<=3;j++){
      const x=1.375*j,y=h-.042,z=-1.297;
      const dy=.365+.172*cos(j*7.31);
      box(0x735735,x,y-dy*.5,z,.029,dy,.031);
      for(let i=-2;i<=2;i++){
        const a=i*.156;
        m.strut([x,y-dy,z],[x+.234*sin(a*3),y-dy-.587,z+.07*cos(i*3)],.024,.022,0x587046);
        box(i%2?0xae6658:0xe2bd87,x+.243*sin(a*3),y-dy-.577,z+.07*cos(i*3),
          .136,.178,.113,CLOTH,.184,0,a);
      }
    }
    box(gum,0,h,-1.297,9.694,.173,.186);
  }else{
    racks(m,s);
    for(const side of signs){
      for(let j=0;j<3;j++){
        const u=(2.145+j*.927)*side;
        measure(m,u,0,1.789,p.seed+j,side!==s||j!==2);
        sheaf(m,u,0,-.63+.139*cos(j),p.seed+j+side);
      }
      box(oak,side*3.159,.016,.724,2.86,.033,1.169,CLOTH);
      if(m.near)for(let i=0;i<40;i++){
        const a=side*3.159+.069*(i-19.5);
        box(i%2?0xc09b5c:0xaf7b3b,a,.05,.724,.045,.019,1.179,CLOTH);
      }
    }
  }
  m.reset();
  if(flower)plaque(m,plan,h+high-.362,4.493,1.896,.744);
  m.roof(0,high+h+.131,0,12.217,11.466,flower?2.936:2.608,
    {gable:true,straw:thatch,tone:p.roof,trim:p.trim});
  return plan;
}

export function sideHouses(ctx,p){
  const {palaces:kit,groundAt,groundChecks}=ctx;
  for(const s of signs){
    const {x,z}=gardenPoint(p,s*yard.side,yard.wing);
    if(p.id==='yujin'||s<0&&p.id==='yichun'){
      const tall=p.id==='yujin'&&s>0;
      const label=p.id==='yichun'?'惜春':tall?'看荷':'聽泉';
      gardenHouse(kit,groundAt,groundChecks,x,z,{label,green:!tall,size:8.846,yaw:p.yaw,
        stories:tall?2:1,schedule:[tall?'reader':'copyist','registrar',8+s,19+s,p.seed+23*s]});
      continue;
    }
    const entry=workshop(kit,p.id+'-shelter',{x,z,y:yard.y},p.yaw,
      m=>shelter(m,p,s),64);
    registerWalkablePlatform(entry,{width:w,depth:d,topY:high,baseY:-.314,exact:true});
  }
}
