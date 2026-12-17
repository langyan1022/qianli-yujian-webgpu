import * as THREE from 'three/webgpu';
import {architecturalMesh} from './architectural-mesh.js';
import {getCurvedXieshanRoofGeometries,xieshanProfile,distantRidge} from './xieshan-roof.js';
import {getCurvedXuanshanRoofGeometries,xuanshanProfile} from './xuanshan-roof.js';
import {coarse,lip,topEaves} from './roof-parts.js';
import {reedRoof} from './reed-thatch.js';

export const WOOD=0,STONE=3,LIME=4,STRAW=5,PAINT=6,METAL=7,CLOTH=8,LIGHT=9,PAVING=11,BRICK=13;
export const ash=0x867f70, slate=0x485154, chalk=0xd8ceb4, lime=0xc8b798;
export const ink=0x39261c,cedar=0x74432c,oak=0x916745,gum=0x5a3423;
export const red=0x893323,jade=0x39615b,brass=0xbd924e, paper=0xac8f61;
export const PI=Math.PI,half=PI/2,signs=[-1,1];
const {sin,cos,ceil,max,hypot}=Math;
const round=new THREE.CylinderGeometry(1,1,1,10);
const shaft=new THREE.CylinderGeometry(.882,1,1,12);
const cube=new THREE.BoxGeometry();
const orb=new THREE.SphereGeometry(1,12,8);
const stud=new THREE.SphereGeometry(1,7,5);

// A local frame faces +Z. The roof profiles run along Z and are turned
// through 90° so the principal ridge follows the front of the building.
export function joinery(near){
  const m=architecturalMesh(null,true);
  const {part,surface,strut}=m;
  const site={floors:[],stairs:[],blocks:[],roofs:[],lights:[]};
  let ox=0,oy=0,oz=0,c=1,s=0;
  function frame(x,y,z,turn=0){
    ox=x;oy=y;oz=z;c=cos(turn);s=sin(turn);
    m.frame(x,y,z,turn);
  }
  function solid(x,y,z,w,h,d,tag='wall'){
    if(!near)return;
    // Structural frames use quarter-turns, except for octagonal tower
    // ornaments. Keep post extents square and don't collide with trims.
    const swap=Math.abs(s)>.9;
    site.blocks.push({x:ox+x*c+z*s,y:oy+y,z:oz+z*c-x*s,w:swap?d:w,d:swap?w:d,h,tag});
  }
  function floor(x,y,z,w,d){
    if(near)site.floors.push({x,y,z,w,d});
  }
  const reset=()=>frame(0,0,0,0);
  const box=(color,x,y,z,w,h,d,finish=WOOD,rx=0,ry=0,rz=0)=>
    part(cube,color,x,y,z,w,h,d,rx,ry,rz,finish);
  function post(x,z,y,h,r,tone=cedar){
    solid(x,y,z,r*2.08,h,r*2.08,'post');
    if(!near){box(tone,x,y+h*.5,z,2*r,h,2*r);return;}
    part(shaft,tone,x,y+h*.5,z,r,h,r);
    part(round,0x656254,x,y+.091,z,1.487*r,.213,r*1.487,0,0,0,STONE);
    part(round,ash,x,y+.218,z,1.247*r,.062,r*1.247,0,0,0,STONE);
    part(round,ink,x,y+h-.141,z,1.116*r,.14,1.116*r);
    box(tone,x,y+h-.036,z,2.65*r,.148,2.65*r);
  }
  function bracket(x,y,z,tone=cedar,lacquer=gum){
    if(!near)return;
    box(tone,x,y-.263,z,.333,.177,.303);
    box(lacquer,x,y-.147,z+.111,.755,.133,.203,PAINT);
    box(tone,x,y-.098,z+.137,.157,.169,.702);
    for(const s of signs){
      box(tone,x+s*.292,y-.036,z+.193,.186,.125,.472);
      box(lacquer,x+s*.282,y+.059,z+.303,.283,.087,.136,PAINT);
    }
    box(tone,x,y+.05,z+.373,.806,.111,.157);
    box(lacquer,x,y+.139,z+.303,.155,.105,.59,PAINT);
  }
  function rail(x,y,z,length,tone=gum,height=.861){
    solid(x,y,z,length,height+.067,.114,'rail');
    box(tone,x,y+height,z,length,.093,.098);
    box(tone,x,y+.14,z,length,.119,.104);
    if(!near)return;
    box(cedar,x,y+height-.146,z,length,.054,.082);
    const count=ceil(length/.315);
    for(let i=0;i<count;i++){
      const u=x+length*((i+.5)/count-.5);
      box(i%3?cedar:tone,u,y+height*.5+.026,z,.048,height-.196,.046);
    }
  }
  function source(x,y,z,r){
    if(near)site.lights.push([ox+x*c+z*s,oy+y,oz+z*c-x*s,r]);
  }
  function light(x,y,z,r=.172){
    if(!near)return;
    source(x,y,z,r);
    part(orb,0xb84922,x,y,z,r,r*1.38,r,0,0,0,LIGHT);
    for(const s of signs)part(round,ink,x,y+s*r*1.28,z,r*.639,.073,r*.639);
    box(gum,x,y+r*1.885,z,.019,r*1.15,.019);
    box(red,x,y-r*2.049,z,.028,r*1.384,.028,PAINT);
    part(round,brass,x,y-r*1.648,z,.039,.064,.039,0,0,0,METAL);
  }
  function portal(x,y,z,w,h,tone=gum,redDoors=false){
    box(ink,x,y+h*.5,z-.094,w+.073,h+.12,.171);
    for(const s of signs){
      box(tone,x+s*w*.504,y+h*.5,z+.018,.179,h+.223,.183);
      box(redDoors?0x70291b:cedar,x+s*w*.251,y+h*.499,z+.002,w*.49,h-.066,.081,redDoors?PAINT:WOOD);
      if(!near)continue;
      const u=x+s*w*.251;
      for(const dx of signs)box(gum,u+dx*w*.206,y+h*.496,z+.065,.076,h-.131,.063);
      for(let j=0;j<4;j++){
        const v=y+h*[.073,.383,.789,.931][j];
        box(tone,u,v,z+.068,w*.459,.094,.064);
        if(redDoors)for(let i=-1;i<=1;i++)
          part(stud,brass,u+i*w*.144,v,z+.105,.037,.037,.03,0,0,0,METAL);
      }
      const u2=x+s*w*.089,v2=y+h*.47;
      part(round,0x623e23,u2,v2,z+.092,.106,.073,.106,half,0,0,METAL);
      part(orb,brass,u2,v2,z+.137,.061,.064,.041,0,0,0,METAL);
    }
    box(tone,x,y+h+.012,z+.066,w+.373,.182,.217);
    box(ash,x,y+.051,z+.08,w+.416,.134,.402,STONE);
  }
  function screen(x,y,z,w,h,tone,gap=.07){
    m.panel(tone,x,y,z,w,h,.075,max(3,Math.round(w/.173)));
    for(const s of signs){
      box(ink,x,y+s*h*.5,z+.034,w+.113,.091,.116);
      if(near)box(gum,x+s*w*.5,y,z+.039,gap,h,.097);
    }
    if(!near)return;
    const count=ceil(w/.952);
    for(let j=1;j<count;j++)box(cedar,x+w*(j/count-.5),y,z+.051,.065,h,.091);
    box(gum,x,y-h*.501,z+.074,w+.137,.086,.14);
  }
  function wall({x=0,z=0,y=0,turn=0,w,h,bays=3,door=false,open=false,blank=false,tone=chalk,
    beams=gum,trim=cedar,redDoors=false,windows=paper,stilts=0}){
    frame(x,y,z,turn);
    const spacing=w/bays;
    if(!open){
      box(tone,0,h*.5,-.108,w,h,.201,LIME);
      box(0x7e7665,0,.214,-.067,w,.43,.198,STONE);
      if(near)box(ash,0,.431,-.042,w+.043,.084,.235,STONE);
    }
    box(beams,0,h-.13,.015,w+.128,.235,.223);
    if(near)box(trim,0,h-.417,.03,w+.196,.104,.186,PAINT);
    if(open)solid(0,h-.471,.019,w+.145,.465,.226,'lintel');
    for(let i=0;i<=bays;i++){
      const u=w*(i/bays-.5);
      if(open||stilts)post(u,open?0:stilts,0,h-.13,open?.144:.131,beams);
      else if(!blank)box(beams,u,h*.5,.018,.136,h,.143);
      if(!blank)bracket(u,h-.351,stilts||0,beams,trim);
      if(i===bays)break;
      const mid=u+spacing*.5;
      if(open||blank)continue;
      if(door&&i===Math.floor(bays*.5)){
        portal(mid,.018,.069,Math.min(2.226,spacing*.83),Math.min(2.793,h-.513),beams,redDoors);
      }else{
        const ht=Math.min(h*.53,1.813),wd=Math.min(spacing*.813,2.78);
        const top=h-.652;
        screen(mid,top-ht*.5,.037,wd,ht,i%2?windows:0x8d724e);
        if(near){
          box(trim,mid,top+.088,.131,wd+.32,.081,.338);
          box(beams,mid,Math.max(.241,(top-ht)/2),.045,wd+.062,.11,.071);
        }
      }
    }
    reset();
  }
  function room(x,z,y,w,d,h,bays=3,options={}){
    const {turn=0,door=true,sides=2,back=false,plain=false,...rest}=options;
    if(!options.open)solid(x,y-.33,z,turn?d:w,h+.344,turn?w:d);
    for(let j=0;j<4;j++){
      const yaw=turn+half*j,span=j%2?d:w,offset=(j%2?w:d)/2;
      wall({x:x+sin(yaw)*offset,y,z:z+cos(yaw)*offset,w:span,h,turn:yaw,
        bays:j%2?sides:bays,door:!j&&door,blank:j!==0&&(plain||(back&&j===2)),...rest});
    }
  }
  function dais(x,y,z,w,d,tone=ash){
    floor(x,y,z,w,d);
    const h=y+2.167;
    // The .148 m cap carries the walking surface. Stop the buried
    // core inside that cap instead of duplicating its full footprint
    // fifteen millimetres below the dressed stone.
    const inset=.125;
    box(0x6f6b5e,x,y-(h+inset)*.5,z,w-.117,h-inset,d-.117,STONE);
    box(tone,x,y-.074,z,w,.148,d,PAVING);
    if(!near)return;
    box(0x676458,x,y-.263,z,w-.038,.09,d-.038,STONE);
    const pieces=ceil(w/1.17);
    for(let i=0;i<pieces;i++)for(const s of signs)
      box(i%2?0x817b6c:0x8d887a,x+w*((i+.5)/pieces-.5),y-.384,z+s*(d*.5-.061),
        w/pieces-.015,.193,.034,STONE);
  }
  function steps(x,y,z,w,n=4,run=.308,turn=0){
    frame(x,0,z,turn);
    const rise=y/n,depth=n*run;
    if(near)site.stairs.push({x,y,z,w,n,run,turn});
    for(let i=0;i<n;i++){
      const top=y-i*rise-.036;
      box(i%2?ash:0x979083,0,(top-.659)*.5,run*(i+.437),w,top+.659,run+.012,STONE);
      if(near)box(0x8d897c,0,top-.053,run*(i+.898),w+.018,.083,.081,STONE);
    }
    if(near)for(const s of signs)
      box(ash,s*(w*.5+.039),y*.5+.034,depth*.5,.158,.177,hypot(depth,y)+.132,STONE,Math.atan2(y,depth));
    reset();
  }
  function roof(x,y,z,w,d,h,{turn=0,gable=false,straw=false,tone=slate,trim=0x3e413e,
    edge=true,end=.884}={}){
    gable=gable||straw;
    const args=gable?[d-.36,w-.68,h,end]:[d-.88,w-.96,h];
    const profile=gable?xuanshanProfile(...args):xieshanProfile(...args);
    const plan={profile,gable};
    // The fascia and rafters sit below the mass of the roof. Cover the
    // eave edge as well as the ridge for vertical jumps and near cameras.
    solid(x,y-(straw?.114:.006),z,(turn?d:w)*.958,h*.876,(turn?w:d)*.954,'roof');
    if(near)site.roofs.push([x,z,(turn?d:w)*.976,(turn?w:d)*.976,y+.029,h*.914]);
    frame(x,y,z,turn+half);
    if(straw){
      reedRoof(m,profile,near);
      reset();
      return;
    }
    const skin=near?(gable?getCurvedXuanshanRoofGeometries(...args):getCurvedXieshanRoofGeometries(...args)):coarse(plan);
    surface(skin.tileGeom,tone,true);
    surface(skin.trimGeom,trim,false,1,STONE);
    if(skin.gableGeom)surface(skin.gableGeom,0xc2ac85,false,1,LIME);
    if(!near&&!gable&&Math.max(w,d)>18)surface(distantRidge(profile),trim,false,1,STONE);
    else if(!near)box(trim,0,h+.06,0,.202,.152,(gable?profile.half:profile.r)*2,STONE);
    else if(edge)topEaves(m,plan);
    reset();
  }
  function canopy(x,y,z,w,d,over,tone=slate,turn=0){
    const skin=lip(w,d,over,over,near);
    if(near)site.roofs.push([x,z,w+over*1.93,d+over*1.93,y,.385,turn]);
    solid(x,y-.056,z,turn?d+over*1.89:w+over*1.89,.288,turn?w+over*1.89:d+over*1.89,'canopy');
    frame(x,y,z,turn);
    surface(skin.tileGeom,tone,true);
    surface(skin.trimGeom,0x482f22);
    box(ink,0,.017,0,w+.03,.137,d+.03);
    reset();
  }
  return {site,solid,floor,frame,reset,box,wall,screen,room,post,portal,rail,roof,canopy,
    bracket,light,source,steps,dais,part,surface,strut,finish:m.finish,near};
}
