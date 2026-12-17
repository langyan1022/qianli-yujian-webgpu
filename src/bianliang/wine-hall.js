import * as T from 'three/webgpu';
import {joinery,ink,gum,brass,signs,half,METAL,CLOTH,PAINT} from '../world/landmark-joinery.js';
import {registerWalkablePlatform} from '../walkable-surfaces.js';
import {structureMaterial} from '../tsl/structure-node.js';
import {palaceFloor} from '../tsl/palace-floor-node.js';
import {canopy,carpet} from './royal-seat.js';
import {furnishingKit} from './furnishing-kit.js';
import {foldingScreen} from './landscape-screen.js';
import {footed,scroll,tea} from './court-cabinetry.js';
import {dining,tables,feastSetting,musicTable} from './wine-tables.js';
import {swag} from './wine-drapery.js';
import {wineCourt as f,lodges} from './fanlou-plan.js';

const red=0x84321f,ash=0x443025,jade=0x2e5c56;
const p=lodges[0];
export const wineFloor=f.base+f.plinth+.056;
const inventory={
  first:m=>feastSetting(m,0),second:m=>feastSetting(m,1),third:m=>feastSetting(m,2),
};

function rafters(m,detail){
  const {box}=m;
  const h=4.381;
  box(0x613c27,0,h+.089,0,21.23,.182,18.179);
  for(let i=-8;i<=8;i++)box(ash,i*1.186,h-.037,0,.101,.142,18.062);
  for(let i=-7;i<=7;i++)box(gum,0,h-.042,i*1.156,20.98,.13,.114);
  for(const s of signs){
    box(jade,0,h-.268,s*4.706,21.015,.355,.312,PAINT);
    box(gum,0,h-.467,s*4.706,21.017,.118,.419);
    for(const x of [-7.85,-3.216,3.216,7.85]){
      const z=s*4.706;
      m.post(x,z,0,h-.331,.183,red);
      box(ash,x,h-.618,z,.735,.266,.717);
      box(brass,x,h-.759,z,.561,.037,.581,METAL);
      box(0x774128,x,h-.196,0,.312,.358,18.114);
      box(red,x,h-.394,0,.402,.123,18.138,PAINT);
      for(const k of signs)m.strut([x,h-1.388,z],[x+k*1.074,h-.432,z],.149,.16,gum);
    }
    for(let i=-1;i<=1;i++){
      const x=s*5.442,z=1.135+4.228*i,r=.398,y=2.746;
      box(ink,x,h-.329,z,.117,1.106,.121);
      detail.add('lantern',x,y,z,r);
      m.site.lights.push([x,y,z,r]);
    }
    for(const z of [-2.113,2.914]){
      box(jade,s*3.216,h-.333,z,5.345,.479,.311,PAINT);
      detail.add('beam',s*3.216,h-.333,z+.177,.811,.749,.736);
    }
  }
  for(let i=0;i<5;i++){
    const w=5.641-i*.476,y=h-.103-i*.091,tone=[red,jade,brass,red,ink][i];
    for(const k of signs){
      box(tone,k*w*.5,y,.387,.237,.198,w+.239,i===2?METAL:PAINT);
      box(tone,0,y,.387+k*w*.5,w,.198,.237,i===2?METAL:PAINT);
    }
  }
  box(ink,0,h-.261,.387,.142,.911,.121);
  detail.add('lantern',0,2.896,.387,.503);
  m.site.lights.push([0,2.896,.387,.503]);
}

function stage(m,set){
  const {box}=m;
  const height=dining.dais;
  const z=-6.893;
  box(0x674127,0,height*.5,z,8.548,height,3.893);
  box(ink,0,height-.109,z,8.663,.112,3.976);
  box(0x997346,0,height-.061,z,8.641,.038,3.975,METAL);
  box(gum,0,.084,-4.747,4.044,.168,.418);
  m.floor(0,height,z,8.548,3.893);
  m.floor(0,.168,-4.747,4.044,.418);
  canopy(m,z,3.893,8.21,3.416,0x7f2922);
  m.frame(0,height,0);
  carpet(m,0,z,4.18,2.97,0x525743);
  m.reset();
  const picture=foldingScreen(m,0,height,-8.287,8,3.311,.38);
  for(const s of signs){
    set.put('lamp',s*3.413,height,z+.512);
    box(0x894b33,s*2.763,height+.144,z,.464,.27,.502);
    box(0x644c31,s*2.763,height+.275,z,.489,.058,.546);
    tea(m,s*2.763,.651,z,1);
  }
  musicTable(m);
  return picture;
}

export function wineHall({palaces:kit,settlementLight:light}){
  // Daylight bounced from the paper windows, shuttered at dusk. Use
  // the existing four movable light slots instead of new realtime lights.
  kit.openings??=[];
  for(const side of signs)for(const z of [-4.121,4.331]){
    kit.openings.push({pos:new T.Vector3(f.x+side*6.734,wineFloor+3.211,f.z+z),
      color:new T.Color(0xffe5c6),power:17.436,range:10.37,decay:1.56});
  }
  kit.openings.push({pos:new T.Vector3(f.x,wineFloor+3.35,f.z-4.321),
    color:new T.Color(0xffe1bf),power:13.684,range:7.148,decay:1.62});
  const material=structureMaterial(kit.night,true,true,true);
  light?.light(material,{shade:.259,spill:1.621});
  const m=joinery(true),{box}=m;
  const set=furnishingKit(light,inventory)(m,1);
  const span=Math.hypot(p.roomX,p.roomZ);
  const plan={w:p.roomX*2+.32,d:p.roomZ*2+.32,walk:0,room:'wine',opening:5.236};
  return kit.landmark(f.x,wineFloor,f.z,0,span,'fanlou-grand-wine-hall-interior',detail=>{
    rafters(m,detail);
    carpet(m,0,2.013,3.161,13.52,0x7f3020);
    for(const s of signs){
      for(const z of [-5.866,-1.721,2.425,6.556]){
        set.put('crockery',9.827*s,0,z,-half*s);
      }
      set.put('lamp',s*3.524,0,8.235);
      set.put('lamp',s*8.436,0,-3.263);
      footed(m,s*6.643,-7.262,0,3.405,1.128,.978,true);
      tea(m,s*7.381,.986,-7.363,2);
      for(let j=0;j<4;j++)scroll(m,s*(5.497+.094*j),1.053,-7.291,.499,.133*j);
      box(ink,s*6.903,3.433,-7.894,4.752,.182,.167);
      swag(m,s*6.903,3.393,-7.894,4.624,.942,s>0?0x95382b:0x365451);
      box(red,s*6.903,3.716,-7.894,.114,.671,.114);
      box(0x874528,s*6.293,.91,8.735,5.687,1.818,.152);
      for(let j=0;j<6;j++)box(0x463127,s*(3.831+.97*j),1.077,8.633,.082,2.215,.062);
      box(gum,s*6.293,2.169,8.724,5.797,.147,.34);
      box(0x8e3727,s*6.293,1.934,8.72,5.823,.217,.219,CLOTH);
      m.solid(s*6.293,0,8.735,5.738,2.229,.279,'screen');
    }
    for(const [i,{x,z}] of tables.entries())set.put(['first','second','third'][i%3],x,0,z);
    const picture=stage(m,set);
    function bind(entry,material){
      picture(entry,kit.paint);
      set.mount(entry,material);
      const {mesh,width,depth}=palaceFloor(plan,m.site,kit.night);
      entry.add(mesh);
      registerWalkablePlatform(entry,{width,depth,topY:0,baseY:-.069,exact:true});
      for(const {x,y,z,w,d} of m.site.floors){
        registerWalkablePlatform(entry,{x,z,width:w,depth:d,topY:y,baseY:y-.217,exact:true});
      }
    }
    return {geometry:m.finish(),material,site:m.site,bind};
  });
}
