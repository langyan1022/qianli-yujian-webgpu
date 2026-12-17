import {loadRealSongHumanPack} from '../instanced-morph-pipeline.js';
import {dressForDistance} from '../world/citizen-pose.js';
import {indoorActor} from './indoor-cast.js';
import {indoorStage as hall} from './liyuan-chamber.js';
import {waterSleeves,drapeSleeves} from './water-sleeves.js';
import {dancePose} from './water-dance.js';
import {musicCourt as court} from './music-plan.js';

export const danceCostumes=['red-lotus','spring-pine','moon-silk','blue-iris'];
const pattern=[
  [-1.868,2.136,.109,1,0,0],[1.868,2.136,-.109,-1,0,1],
  [-3.318,-1.071,.334,-1,1.5,2],[3.318,-1.071,-.334,1,1.5,3],
];
export const outsideDance=pattern.map(([x,z,heading,turn,phase,index])=>({
  x:court.x+x,z:court.stageZ+z,y:court.stageFloor+.028,turn,phase,heading,index,
}));
export const insideDance=[
  {x:hall.x-3.277,z:hall.z-3.472,y:hall.top,turn:-1,heading:.26,phase:1,index:1},
  {x:hall.x,z:hall.z-3.876,y:hall.top+.019,turn:1,heading:0,phase:.235,index:2},
  {x:hall.x+3.277,z:hall.z-3.472,y:hall.top,turn:1,heading:-.26,phase:1,index:0},
];
const dancers=outsideDance.concat(insideDance);
const musicManifest='./assets/humans/music/manifest.json';

export function silkTroupe(root){
  const cast=[],stats={indoor:0,pond:0};
  let load=typeof document!=='undefined';
  function update(t,hour,cam,pack,actors,shade){
    stats.indoor=stats.pond=0;
    const distance=(cam.x-court.x)**2+(cam.z-court.z)**2;
    if(distance>128**2&&!cast.length)return;
    if(load){
      load=false;
      loadRealSongHumanPack({manifestUrl:musicManifest,onBatch:batch=>Object.assign(pack,batch)});
    }
    for(const [i,s] of dancers.entries()){
      const indoors=i>=outsideDance.length;
      const d2=(s.x-cam.x)**2+(s.z-cam.z)**2+((cam.y??5)-s.y)**2;
      let p=cast[i];
      const curtain=indoors?22.63:23.36;
      const scheduled=hour>=(indoors?8.26:7.41)&&hour<curtain;
      const encore=hour>=curtain&&hour<curtain+.124&&d2<18**2&&p?.actor.visible;
      if(d2>(indoors?49**2:98**2)||!scheduled&&!encore){
        if(p)p.actor.visible=false;
        continue;
      }
      if(!p){
        const role=danceCostumes[s.index];
        p=indoorActor(i,role,pack['song-'+role],root,{name:indoors?'liyuan-soloist':'pond-soloist',
          tintStrength:0});
        if(!p)continue;
        p.actor.userData.sweep=.786;
        p.sleeves=waterSleeves(p.actor,s.index,indoors);
        cast[i]=p;
      }
      const {actor,skin}=p;
      const refresh=!actor.visible||t<p.last||d2<32**2||t>=p.last+(d2>64**2?.076:.039);
      actor.visible=true;
      if(indoors)stats.indoor++;
      else stats.pond++;
      dressForDistance(p,d2);
      skin.castShadow=d2<24**2;
      if(refresh){
        dancePose(p,t,s);
        drapeSleeves(p,t);
        p.last=t;
      }
      actors.push(actor);
      shade?.person(actor.position.x,s.y,actor.position.z,.98);
      for(const f of p.dance.feet)if(f.lift<.47)shade?.add(f.pin.x+.069*Math.sin(f.yaw),
        s.y,f.pin.z+.069*Math.cos(f.yaw),.267,.418);
    }
  }
  return {cast,stats,update};
}
