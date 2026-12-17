import * as T from 'three/webgpu';
import {joinery,PI,signs,STONE,PAINT,METAL,ink,gum} from '../world/landmark-joinery.js';
import {mountSongSculptedStatue} from '../song-statue-assets.js';
import {pushAlignedOrObbCollider} from '../song-metrics.js';
import {lotusNimbus} from '../lotus-nimbus.js';
import {pagodaLayout} from './pagoda-profile.js';
import {brickPanels,glazedBricks} from './pagoda-glaze.js';
import {bay,innerFace} from './pagoda-bays.js';
import {fixCourse,tiledCourse,finial} from './pagoda-roofs.js';

const {cos,sin}=Math;
const round=new T.CylinderGeometry(1,1,1,12);
const collar=new T.TorusGeometry(1,.076,5,24);

// A central shrine leaves a continuous circumambulatory passage between
// its screen and the inside of the polygon. The entrance is at local +Z.
function chamber(m,detail,p,layout,drum){
  const {angle,tiers:[{eave,halfWidth}]}=layout;
  const h=eave-.284;
  const iron=p.sides===8;
  const R=innerFace(p)/cos(angle*.5);
  m.reset();
  function lid(r,t,depth,tone){
    m.part(drum,tone,0,h+t,0,r,depth,r,0,angle*.5,0,PAINT);
  }
  lid(R+.123,.069,.191,0x462318);
  lid(R*.842,-.143,.254,0x713022);
  lid(R*.74,-.296,.068,0x39322b);
  lid(R*.63,-.352,.095,0x30534d);
  for(let i=0;i<p.sides;i++){
    const turn=i*angle,k=halfWidth*innerFace(p)/p.radius;
    m.frame(0,0,0,turn);
    const d=innerFace(p);
    m.box(gum,0,h-.221,d-.212,2*k,.464,.561);
    m.box(0xa07842,0,h-.446,d-.271,2*k,.077,.624,PAINT);
    m.part(round,0x702e20,k*.932,h*.5,d-.311,.239,h,.239,0,0,0,PAINT);
    m.part(round,0x89806f,k*.932,.148,d-.311,.397,.291,.397,0,0,0,STONE);
    m.box(ink,0,h-.309,d*.695,2*k*.693,.216,.222);
    for(const s of signs)m.box(p.bronze,k*.46*s,h-.308,d*.838,.125,.18,d*.283,PAINT);
    detail.face(0,0,0,turn);
    const lampR=.46,lp=d-.968,ly=h-1.794;
    if(i){
      detail.add('lantern',0,ly,lp,lampR);
      m.box(ink,0,h-.396,lp,.038,.815,.038);
      m.site.lights.push([lp*sin(turn),ly,lp*cos(turn),lampR]);
    }
  }
  m.reset();
  for(const r of [1.03,1.452,1.704,2.689]){
    m.part(collar,p.bronze,0,h-.457,0,r,r,.991,PI/2,0,0,METAL);
  }
  // Solid support below the upper storeys and an inlaid altar.
  const z=iron?-.439:-.913,span=iron?4.327:5.63;
  const altarH=iron?.751:.91,figureH=iron?3.397:4.121;
  const depth=figureH*(iron?.8524:.795)+.272;
  const back=z-.5*depth;
  m.box(p.post,0,h*.5,back-.36,span,h,.72,STONE);
  m.box(0x71291e,0,h*.462,back-.004,span-.267,h*.924,.087,PAINT);
  for(const side of signs){
    m.part(round,0x8a3824,side*(span*.5-.175),h*.5,back,.227,h,.227,0,0,0,PAINT);
    m.box(p.bronze,side*(span*.5-.444),h*.489,back+.051,.039,h*.855,.042,METAL);
    m.box(gum,0,h*(.5+.431*side),back,span+.168,.294,.651);
  }
  m.solid(0,0,back-.25,span+.11,h,1.024,'altar-wall');
  for(const [low,high,trim,tone] of [
    [0,.21,.1,0x837761],[.21,.343,.05,0xa09786],[.343,.78,-.168,0x66291b],
    [.78,.869,-.085,p.bronze],[.869,1,.031,0xb1a992],
  ])m.box(tone,0,altarH*(low+high)*.5,z,span+trim,(high-low)*altarH,depth+trim,STONE);
  m.solid(0,0,z,span+.064,figureH+altarH,depth+.091,'altar');
  lotusNimbus(0,altarH+figureH*.812,back+.053,figureH*.342,
    (g,[x,y,v],color)=>m.part(g,color,x,y,v,1,1,1,0,0,0,METAL));
  return {key:iron?'shakyamuni-solo':'shakyamuni-triad',pos:[0,altarH,z],
    targetHeight:figureH,maxWidth:span-.324,maxDepth:depth-.203};
}

// Split the lower ring at the entrance. Above the vault, crossed prisms
// reach all faces of each storey without square corners in empty air.
function solids(colliders,p,layout){
  const {angle,tiers,height}=layout;
  const add=(yaw,ly0,w,h,d,lx=0,lz=0)=>pushAlignedOrObbCollider(colliders,{
    ox:p.x,oz:p.z,baseY:p.viewing+p.lift,yaw,lx,ly0,lz,w,h,d,tag:'pagoda-'+p.id,
  });
  const ceiling=tiers[0].eave-.681;
  const {halfWidth:w,doorway,spring}=tiers[0];
  const wallZ=innerFace(p)+.415;
  for(let j=1;j<p.sides;j++)add(j*angle,0,w*2+.266,ceiling,1.743,0,wallZ);
  const pass=doorway*.5-.043;
  for(const side of signs)add(0,0,w-pass+.133,ceiling,1.743,side*(w+pass+.133)*.5,wallZ);
  add(0,spring,doorway,ceiling-spring,1.052,0,wallZ);
  for(const l of tiers){
    const base=l.i?l.y:ceiling;
    const lip=l.y+l.eave-.337;
    for(let j=0;j<p.sides/2;j++){
      add(j*angle,base,2*l.halfWidth,lip-base,2*l.radius);
      const r=l.radius+l.reach;
      add(j*angle,lip,2*r*layout.half,l.y+l.h-lip,2*r);
    }
  }
  add(0,height,2.049,p.spire,2.049);
}

function skyline(far,p,level,angle){
  const {radius:r,reach:out,y,eave:h,pitch,innerRadius}=level;
  const d=1/cos(angle*.5);
  function shell(bottom,top,low,high,tone){
    const g=new T.CylinderGeometry(top*d,bottom*d,high-low,p.sides);
    far.part(g,tone,0,y+(low+high)*.5,0,1,1,1,0,angle*.5,0,STONE);
  }
  shell(r,r,0,h-.162,p.sides===8?0x69412a:0x978364);
  shell(r+.113,r+out,h-.722,h-.053,p.post);
  shell(r+out,innerRadius,h-.053,h+pitch,p.tile);
}

export function raisePagoda({palaces,colliders},p){
  const layout=pagodaLayout(p);
  solids(colliders,p,layout);
  const {tiers,angle,height}=layout;
  return palaces.landmark(p.x,p.viewing+p.lift,p.z,0,23,'pagoda-'+p.id,detail=>{
    const m=joinery(true),far=joinery(false),skin=brickPanels(p);
    for(const level of tiers){
      const course=tiledCourse(level);
      for(let i=0;i<p.sides;i++){
        bay(m,skin,p,level,angle*i,i);
        fixCourse(m,detail,p,level,angle*i,course);
      }
      skyline(far,p,level,angle);
    }
    const drum=new T.CylinderGeometry(1,1,1,p.sides);
    const statue=chamber(m,detail,p,layout,drum);
    finial(m,p,height);
    finial(far,p,height);
    const geometry=m.finish(),distant=far.finish();
    return {geometry,site:m.site,plan:{pagoda:p,layout},
      bind(entry){
        const brick=new T.Mesh(skin.finish(),glazedBricks(p.sides===8));
        brick.name=p.id+'-votive-bricks';
        brick.receiveShadow=true;
        entry.add(brick);
        mountSongSculptedStatue(entry,statue);
        const light=new T.PointLight(0xffd594,10.473,8.617,1.683);
        light.position.set(-.986,3.174,1.738);
        entry.add(light);
        return viewer=>{
          const dist2=(viewer.x-p.x)**2+(viewer.z-p.z)**2;
          brick.castShadow=dist2<155**2;
          brick.visible=dist2<(brick.visible?397:346)**2;
          entry.geometry=brick.visible?geometry:distant;
        };
      },
    };
  });
}
