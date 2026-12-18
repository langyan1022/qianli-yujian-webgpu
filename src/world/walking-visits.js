import {quayPoint} from './fishing-plan.js';
import {stop} from './relay-plan.js';
import {lizhu} from './lizhu-plan.js';
import {home} from './retreat-plan.js';

// Local walks stay in the current scroll. For buildings, use the surveyed entrance.
export const walkingVisits = [
  {id:'retreat',name:'归家小院',x:home.x,z:home.z-5.627,yaw:Math.PI},
  {id:'ferry',name:'清溪渡口',x:178,z:763.25,yaw:0},
  {id:'lizhu',name:'骊珠廊桥',x:lizhu.x-16.14,z:lizhu.z,yaw:Math.PI/2},
  {id:'longxu',name:'龙须溪畔',x:lizhu.x+5.17,z:lizhu.z+17.67,yaw:0},
  {id:'court',name:'临水宅院',site:'song-courtyard-gate-wall',x:318,z:865,distance:12.784},
  {id:'thatch',name:'田边农舍',site:'song-thatch-homestead',x:-52,z:985,distance:10.36},
  {id:'well',name:'桑村古井',x:377.24,z:960.01,yaw:0},
  {id:'rice',name:'桑村水田',x:422.4,z:955.1,yaw:-.526},
  {id:'pond',name:'桑塘渔舍',pond:75},
  {id:'wharf',name:'水村晒网'},
  {id:'jetty',name:'桃岸候渡'},
  {id:'gallery',name:'临江水榭'},
  {id:'relay',name:'官道茶驿'},
  {id:'cuiwei',name:'翠微九曲桥',x:79.034,z:931,yaw:Math.PI/2},
  {id:'west',name:'西门廊桥',x:4096,z:926,yaw:Math.PI/2},
  {id:'east',name:'锦溪石桥',x:4624,z:926,yaw:-Math.PI/2},
];

export function walkingVisit(world,id){
  const v=walkingVisits.find(item=>item.id===id);
  if(!v)return null;
  let {x,z,yaw}=v;
  if(id==='jetty'){
    const ferries=world.transportSystem?.ferryRoutes;
    const p=(ferries?.find(r=>r.startDock.seed===20)??ferries?.[0])?.startDock;
    if(!p)return null;
    ({x,z}=quayPoint(p,0,p.foot-.897));
    yaw=Math.PI-p.yaw;
  }else if(id==='gallery'){
    const p=world.landscape.scroll.galleries?.[0];
    if(!p)return null;
    ({x,z}=quayPoint(p,0,p.d-6.94));
    yaw=Math.PI-p.yaw;
  }else if(id==='relay'){
    const sites=world.transportSystem?.postStations;
    const p=sites?.find(p=>p.seed===3)??sites?.[0];
    if(!p)return null;
    ({x,z}=quayPoint(p,stop.door,6.767));
    yaw=-p.yaw;
  }else if(id==='wharf'){
    const p=world.fishingVillages?.sites.find(p=>p.houses>=6);
    if(!p)return null;
    ({x,z}=quayPoint(p,0,9.52));
    yaw=-p.yaw;
  }else if(v.pond){
    const stage=world.landscape.groundAt.mulberryPonds.find(p=>p.seed===v.pond)?.stage;
    if(!stage)return null;
    const run=stage.kit.end+.997;
    x=stage.x-run*stage.s;
    z=stage.z-run*stage.c;
    yaw=Math.PI-stage.yaw;
  }else if(v.site){
    const p=world.songBuildingInstancer.placements.find(a=>a.id===v.site&&Math.hypot(a.x-x,a.z-z)<48);
    if(!p)return null;
    x=p.x+Math.sin(p.yaw)*v.distance*p.scaleZ;
    z=p.z+Math.cos(p.yaw)*v.distance*p.scaleZ;
    yaw=-p.yaw;
  }
  return {position:[x,world.surfaceYAt(x,z),z],yaw,name:v.name};
}
