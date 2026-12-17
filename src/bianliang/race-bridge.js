import * as T from 'three/webgpu';
import {joinery,signs,half,STONE,PAINT,METAL,red,ink,gum,jade,brass} from '../world/landmark-joinery.js';
import {registerWalkableRamp} from '../walkable-surfaces.js';
import {raceBridge,raceDeck,raceKnots,plankPitch} from './western-lakes.js';
import {hippedRoof} from './palace-roofs.js';

const {max,min,ceil,atan2,hypot}=Math;
const {x0,x1,w,z}=raceBridge;
const middle=(x0+x1)*.5;
const pivot=-1620;
const cream=0xaca48c,ochre=0x986432,blue=0x315453,oxide=0x773322;
const lead=0x374845;
const finial=new T.LatheGeometry([[.052,0],[.092,.04],[.068,.092],[.081,.136],
  [.043,.183],[.009,.217]].map(p=>new T.Vector2(...p)),8);
const pile=new T.CylinderGeometry(1,1,1,9);
const shoe=new T.CylinderGeometry(.86,1,1,8,1,false,Math.PI/8);
const boards=[0x875a3c,0x896143,0x926849,0x946447,0x836047,0x81553c,0x895d42];

// Keep two unobstructed timber spans above the two racing lanes.
// A sill above the splash zone and crossed braces carry the outer stringers.
export const bents=[-1674.5,-1666.1,-1657.8,-1649,-1630.8,-1612.2,-1601,-1591,-1581,
  -1571,-1561,-1551,-1541.4,-1533];
function bent(m,index){
  const {part,box,strut}=m;
  const at=bents[index],x=at-middle,level=raceDeck(at)-.724;
  m.frame(x,0,0);
  for(const side of signs){
    for(const off of [1.103,3.113]){
      const lateral=side*off;
      part(shoe,0x555448,0,-1.126,lateral,.539,2.612,.539,0,0,0,STONE);
      part(pile,0x483729,0,level*.5,lateral,.268,level,.268);
      part(pile,0x342921,0,.441,lateral,.28,.536,.28);
      for(const y of [.772,level-.294])part(pile,0x403a32,0,y,lateral,.285,.11,.285,0,0,0,METAL);
      const next=bents[index+side];
      if(!next)continue;
      const arm=side*min(3.611,level*.68);
      const top=raceDeck(at+arm)-.534;
      strut([0,level*.496,lateral],[arm,top,lateral],.242,.296,0x523323);
      box(gum,arm,top-.035,lateral,.765,.251,.499);
    }
    strut([side*.271,.584,-3.113],[side*.271,level-.239,3.113],.162,.221,gum);
    strut([side*.459,.584,3.113],[side*.459,level-.239,-3.113],.182,.193,gum);
  }
  box(ink,0,.537,0,.618,.284,7.216);
  box(0x693c28,0,level-.081,0,.878,.423,8.43);
  box(oxide,0,level+.187,0,.767,.161,8.713,PAINT);
  for(const side of signs){
    box(blue,0,level-.109,side*4.215,.808,.286,.061,PAINT);
    box(ochre,0,level-.103,side*4.252,.381,.159,.027,PAINT);
  }
  m.solid(0,-2.58,0,.941,level+2.681,6.894,'goose-posts');
  m.reset();
}

function deck(m){
  const {box,strut}=m;
  // Rotate about the centre of each upper surface. The walking curve
  // passes through the corners of the actual boards, even on a steep bay.
  for(let i=0;i<raceKnots.length-1;i++){
    const x=x0+(i+.5)*plankPitch-middle;
    const a=raceKnots[i],b=raceKnots[i+1],rise=b-a,y=(a+b)*.5;
    const theta=atan2(rise,plankPitch),length=hypot(plankPitch,rise);
    const c=Math.cos(theta),s=Math.sin(theta);
    const tone=boards[(i*151+Math.floor(i/11))%boards.length];
    box(tone,x+s*.086,y-c*.086,0,length-.004,.172,w*2,0,0,0,theta);
    if(i%3===0){
      box(ink,x,y-.243,0,.194,.148,w*2+.26,0,0,0,theta);
      for(const f of signs)box(oxide,x,y-.26,(w+.125)*f,.175,.094,.044,PAINT);
    }
  }
  const count=ceil((x1-x0)/1.287);
  for(let i=0;i<count;i++){
    const a=x0+(x1-x0)*i/count,b=x0+(x1-x0)*(i+1)/count;
    const l=a-middle,r=b-middle,u=raceDeck(a),v=raceDeck(b);
    strut([l,u-.174,0],[r,v-.174,0],.123,w*2-.119,ink);
    for(const side of signs){
      for(const p of [1.103,3.113]){
        strut([l,u-.439,p*side],[r,v-.439,p*side],.453,.441,gum);
      }
      strut([l,u-.276,(w-.092)*side],[r,v-.276,(w-.092)*side],.411,.211,oxide,PAINT);
      strut([l,u-.461,(w-.053)*side],[r,v-.461,(w-.053)*side],.097,.226,ink);
    }
    // Separate the overhead deck from the rails. Neither wall projects
    // the uphill end of a long box into the walking lane below it.
    m.site.blocks.push({x:(l+r)*.5,y:min(u,v)-.567,z:0,w:b-a,h:.559,d:2*w,tag:'rainbow-floor',deck:true});
  }
}

function rails(m,detail){
  const {box,part,strut}=m;
  const count=ceil((x1-x0)/2.676),step=(x1-x0)/count;
  const near=w-.17;
  for(const sign of signs)for(let i=0;i<=count;i++){
    const x=x0+i*step,y=raceDeck(x),u=x-middle,v=near*sign;
    const lamp=i%6===3&&Math.abs(x-pivot)>7;
    box(ink,u,y+.137,v,.298,.318,.29);
    box(red,u,y+.614,v,.191,1.239,.194,PAINT);
    box(gum,u,y+1.199,v,.238,.115,.227);
    box(ochre,u,y+1.286,v,.192,.062,.219,PAINT);
    if(lamp){
      box(red,u,y+1.815,v,.147,1.09,.154,PAINT);
      box(ink,u,y+2.337,v+.327*sign,.182,.159,1.098);
      box(ochre,u,y+2.426,v+.327*sign,.196,.038,1.098);
      strut([u,y+1.865,v],[u,y+2.338,v+.473*sign],.085,.085,gum);
      part(finial,brass,u,y+2.446,v,1.242,1.319,1.242,0,0,0,METAL);
      const at=v+.672*sign;
      detail.add('lantern',u,y+1.701,at,.274,.343,.274);
      m.site.lights.push([u,y+1.701,at,.274]);
    }else part(finial,brass,u,y+1.316,v,1,1,1,0,0,0,METAL);
    if(i===count)continue;
    const end=raceDeck(x+step);
    const up=(t,h)=>[u+t*step,y+(end-y)*t+h,v];
    const rail=(t,b,h,th,d,c)=>strut(up(t,h),up(b,h),th,d,c,PAINT);
    rail(0,1,.122,.218,.245,0x653723);
    rail(0,1,.283,.104,.16,red);
    rail(0,1,.822,.093,.123,red);
    rail(0,1,1.037,.131,.155,oxide);
    rail(0,1,1.108,.058,.179,0x975336);
    for(let j=1;j<8;j++) {
      if(j===4)continue;
      const t=j/8;
      const [at,h]=up(t,.55);
      box(red,at,h,v,.079,.546,.079,PAINT);
      if(j%3===0){
        box(ochre,at,h+.222,v,.142,.072,.105,PAINT);
        box(gum,at,h+.372,v,.104,.221,.109);
      }
    }
    for(const s of signs)for(const f of signs){
      strut(up(.5,.55+s*.223),up(.5+f*.113,.55),.053,.075,0xaa5936,PAINT);
    }
    m.solid(u+step*.5,min(y,end)-.109,v,step+.017,1.432+Math.abs(y-end),.243,'red-rail');
  }
}

function sign(m,detail){
  const {box}=m;
  for(const f of signs)for(const x of [f*1.979,f*3.644]){
    const h=Math.abs(x)<2?5.556:4.112;
    m.post(x,0,0,h,.184,red);
    detail.add('columnBase',x,0,0,.209);
    detail.add('corbel',x,h,0,.59);
    box(jade,x,h-.221,0,.485,.431,.404,PAINT);
    if(h>5){
      box(ink,x,1.337,0,.695,.088,.668);
      box(cream,x,.617,0,.559,1.237,.532,STONE);
      box(cream,x,.173,0,.776,.367,.776,STONE);
      m.solid(x,0,0,.701,1.42,.625,'bridge-shoe');
    }
  }
  for(const side of signs){
    const x=side*2.805;
    box(oxide,x,3.83,0,1.875,.384,.316,PAINT);
    box(jade,x,4.254,0,1.989,.568,.289,PAINT);
    box(gum,x,4.645,0,2.192,.219,.573);
    box(ochre,x,4.106,0,2.028,.075,.318,PAINT);
    box(ink,x,3.942,0,.098,.14,1.956);
    for(const s of signs){
      detail.add('lantern',x,3.232,s*.836,.316,.384,.316);
      m.site.lights.push([x,3.232,s*.836,.312]);
    }
  }
  box(oxide,0,4.177,0,4.285,.298,.333,PAINT);
  box(ink,0,4.02,0,4.47,.07,.373);
  box(jade,0,5.365,0,4.416,.45,.33,PAINT);
  box(ochre,0,5.598,0,4.559,.097,.358,PAINT);
  box(blue,0,5.845,0,4.516,.457,.28,PAINT);
  box(ink,0,4.795,0,3.803,1.369,.305);
  for(const f of signs){
    box(ochre,0,4.795+f*.617,0,3.769,.143,.39);
    box(ochre,f*1.813,4.795,0,.154,1.361,.368);
    box(gum,0,6.142,f*.522,5.5,.287,.241);
    box(brass,0,4.795+f*.531,0,3.512,.037,.393,METAL);
  }
  m.solid(0,3.861,0,8.102,4.156,1.707,'roof');
  hippedRoof(m,detail,6.453,5.653,3.335,1.619,lead,jade);
  return {label:'駱駝虹',board:{width:2.982,height:1.006,localY:4.795,localZ:.215,reverse:true}};
}

export function raceCrossing(kit){
  const bridge=kit.landmark(middle,0,z,0,(x1-x0)*.5,'jinming-trestle',detail=>{
    const m=joinery(true);
    deck(m);
    for(let i=0;i<bents.length;i++)bent(m,i);
    rails(m,detail);
    return {geometry:m.finish(),site:m.site};
  });
  const anchor=new T.Object3D();
  anchor.rotation.y=half;
  bridge.add(anchor);
  registerWalkableRamp(anchor,{width:w*2,zStart:x0-middle,zEnd:x1-middle,
    yStart:raceDeck(x0),yEnd:raceDeck(x1),stepPad:0,
    treadHeight(u,v){
      if(Math.abs(u)>w||v<x0-middle-.0001||v>x1-middle+.0001)return null;
      return raceDeck(middle+v);
    }
  });
  const y=raceDeck(pivot);
  kit.landmark(pivot,y,z,half,5.34,'jinming-arch',detail=>{
    const m=joinery(true),plan=sign(m,detail);
    return {geometry:m.finish(),site:m.site,plan};
  });
  for(const side of signs)kit.landmark(pivot,y,z+side*3.117,half,3,'jinming-side-eave',detail=>{
    const m=joinery(true);
    hippedRoof(m,detail,4.832,2.861,2.514,1.031,0x324e43,0x345e4a);
    return {geometry:m.finish(),site:m.site};
  });
  kit.raceBridge=bridge;
}
