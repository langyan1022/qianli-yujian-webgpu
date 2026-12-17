import * as T from 'three/webgpu';
import {registerWalkablePlatform} from '../walkable-surfaces.js';
import {manger} from '../world/manger.js';
import {CLOTH,STONE,METAL,PAVING,cedar,ink,gum,signs,brass} from '../world/landmark-joinery.js';
import {hang} from './music-gate.js';
import {workshop} from './workshop.js';
import {innPoint,waysideInns} from './wayside-plan.js';
import {lanePath} from './verge-life.js';

const ring=new T.TorusGeometry(.081,.014,6,12);
const {PI}=Math;
const bay=1.703,y=2.314,muzzle=1.37;
const shed={u:-14.549,v:-2.812,w:7.812,d:5.876};
const rope=0xb6996a;

function horseBay(m,p){
  const {box,part,strut}=m;
  const side=3.462,z=2.349;
  box(0x716754,0,-.277,0,shed.w-.123,.394,shed.d-.087,STONE);
  box(0x887963,0,-.083,0,shed.w,.166,shed.d,PAVING);
  for(const f of signs){
    for(const x of [-side,0,side]){
      m.post(x,z*f,0,3.006,.139,cedar);
      box(ink,x,.18,z*f,.354,.36,.354);
      box(brass,x,.349,z*f,.372,.031,.374,METAL);
    }
    box(ink,0,2.863,f*z,7.081,.338,.284);
    box(gum,side*f,2.913,0,.263,.261,z*2+.313);
    box(cedar,side*f,1.184,0,.177,.212,z*2);
    box(gum,side*f,.58,0,.133,.137,z*2);
    m.solid(side*f,0,0,.183,1.312,z*2,'shed-rail');
    const x=f*bay;
    strut([f*side,1.913,-z],[f*side,2.795,-.831],.127,.136,gum);
    strut([f*side,1.913,z],[f*side,2.795,.831],.127,.136,gum);
    if(m.near){
      part(ring,brass,x,2.593,z+.035,1,1,1);
      for(let j=0;j<4;j++)part(ring,rope,side*f,.823+j*.027,z,2.053,.196,2.173,PI*.5,0,0);
      for(let j=0;j<15;j++){
        const a=f*side+.05*f,b=(j-7)*.297;
        box(j%2?0x82603a:0x714731,a,.464,b,.067,.836,.252);
      }
    }
    manger(m,x,0,muzzle,1.881);
  }
  box(ink,0,2.933,0,.212,.274,5.117);
  box(gum,0,2.976,0,7.023,.117,4.971);
  box(0x9e8a6c,0,1.197,-z,side*2,2.394,.216,STONE);
  for(let i=-18;i<=18;i++){
    box(i%3?0x704229:0x57301d,i*.183,1.158,-z+.132,.172,2.232,.074);
    box(gum,i*.183,2.601,-z,.053,.538,.073);
  }
  for(const a of [.173,2.146])box(ink,0,a,-z+.157,side*2,.146,.144);
  m.solid(0,0,-z,side*2,2.976,.246,'shed-back');
  box(ink,0,.397,0,.151,.158,4.79);
  box(cedar,0,1.161,0,.186,.169,4.79);
  m.solid(0,0,0,.182,1.23,4.79,'shed-rail');
  if(m.near){
    for(const f of signs){
      box(gum,f*2.634,2.799,2.751,.072,.107,1.293);
      hang(m,f*2.634,2.748,3.222,.177,.346);
      for(let i=0;i<6;i++){
        const x=f*(2.68+.046*i);
        box(i%2?0x6e5841:p.cloth,x,1.308,1.415,.061,.056,1.132,CLOTH);
        box(p.cloth,x,.98,1.973,.063,.684,.03,CLOTH);
      }
      box(gum,f*2.782,1.23,1.416,.112,.141,1.338);
      for(const z of [.822,2.071])box(gum,f*2.782,.566,z,.144,1.151,.144);
      m.solid(f*2.782,0,1.408,.339,1.335,1.381,'blanket-rail');
    }
  }
  m.roof(0,3.201,0,8.625,6.892,2.196,{gable:true,tone:p.roof,trim:p.trim});
}

export function horseStops(kit){
  const animals=[];
  for(const site of waysideInns){
    const origin=innPoint(site,shed.u,shed.v);
    const entry=workshop(kit,'wayside-shed',{...origin,y},site.yaw,m=>horseBay(m,site),62);
    registerWalkablePlatform(entry,{width:shed.w,depth:shed.d,topY:0,baseY:-.402,exact:true});
    for(const f of signs){
      const loc=innPoint(site,shed.u+f*bay,shed.v+muzzle-1.046);
      animals.push({...loc,y,yaw:site.yaw,posture:f===site.sign?'Feed':'Rest',
        size:1,phase:(site.sign+f*3.733+6)%6.28});
    }
  }
  return animals;
}

export function waysideVisitors(){
  return waysideInns.map(site=>{
    const plans=[],p=site.sign===1;
    function visit(kind,speed,night,...points){
      const loc=points.map(([u,v])=>innPoint(site,u,v));
      const [a,b]=loc,dx=b.x-a.x,dz=b.z-a.z,n=Math.hypot(dx,dz);
      const path=speed?lanePath(loc.map(q=>[q.x,q.z])):{...a,ux:dx/n,uz:dz/n,length:0};
      plans.push({kind,path,speed,night,phase:(plans.length*.419+.391)%1,pause:3.41+plans.length*.211});
    }
    // Two handlers stand clear of the troughs, while another guest
    // walks between the bays. A pair on the street face each other.
    visit('townsfolk',0,true,[-16.119,.889],[-16.25,-1.8]);
    visit('merchant',0,false,[-12.718,1.134],[-12.85,-1.9]);
    if(p){
      visit('porter',.871,true,[-16.592,2.935],[-13.17,3.173],[-9.273,3.978],[-8.439,6.779]);
      visit('child',1.219,false,[-9.401,2.622],[-9.244,-2.172],[-9.08,-6.867]);
    }else{
      visit('porter',.871,true,[-18.317,2.933],[-15.771,2.523],[-11.491,3.176]);
      visit('child',1.219,false,[-19.71,3.919],[-20.61,-1.744],[-19.933,-6.743]);
    }
    visit('cat',.486,true,[-13.83,-6.681],[-11.544,-6.52],[-10.243,-4.952]);
    visit('lady',0,true,[3.468,9.995],[4.747,10.231]);
    visit('scholar',0,true,[4.788,10.314],[3.413,9.883]);
    if(p)visit('hawker',1.037,false,[12.116,2.378],[15.926,4.566],[17.647,6.833],[19.562,8.521]);
    else visit('hawker',.938,false,[11.617,2.446],[14.126,1.332],[17.345,2.384],[19.562,7.912]);
    visit('merchant',.872,true,[2.527,12.385],[6.134,12.386],[9.267,12.938],[12.238,13.1]);
    visit('townsfolk',.944,false,[-5.438,8.838],[-3.672,9.147],[-1.591,9.615]);
    if(!p){
      visit('porter',1.176,true,[-3.1,12.134],[-8.922,13.043],[-13.617,12.452],[-16.729,9.118]);
      visit('lady',0,false,[-11.408,5.928],[-12.144,6.744]);
      visit('child',0,false,[-12.312,6.864],[-11.397,5.829]);
      visit('dog',.872,true,[-17.763,5.261],[-15.612,8.847],[-14.263,11.26]);
    }
    return {x:site.x,z:site.z,plans};
  });
}
