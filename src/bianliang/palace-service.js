import * as T from 'three/webgpu';
import {loadRealSongHumanPack,palaceHumanManifest} from '../instanced-morph-pipeline.js';
import {createGroundShade} from '../ground-shade.js';
import {dressForDistance,pose} from '../world/citizen-pose.js';
import {indoorActor} from './indoor-cast.js';
import {hold} from '../world/hand-prop.js';
import {marketSteam} from '../world/market-steam.js';
import {coveredTray,writingBrush,brushLength} from './palace-props.js';
import {deskOffset,paperTop,columnSpacing,rowSpacing} from './manuscript.js';
import {mealAt,mealShift,kitchen} from './meal-route.js';
import {weiqiPlayers} from './weiqi-players.js';
import {palaceGreetings} from './palace-greetings.js';
import {gardenStaff} from './outer-life.js';
import {waysideLife} from './wayside-life.js';
import {wineLife} from './wine-life.js';
import {musicOrchestra} from './music-orchestra.js';
import {theatrePatrons} from './theatre-patrons.js';
import {estateLife} from './estate-life.js';
import {patrolLife} from './patrol-life.js';
import {dyerLife} from './dyer-life.js';
import {riverHouseLife} from './river-house-life.js';
import {washeLife} from './washe-life.js';
import {silkTroupe} from './silk-troupe.js';
import {hallAudience} from './hall-audience.js';
import {prefecture} from './prefecture-plan.js';
import {petitionWatch} from './petition-watch.js';

const {sin,cos,PI,max,min,sqrt}=Math;
const outfits=['registrar','commoner','woman-tan','registrar','commoner','woman'];
const sitters=['office','school','books','audience','throne'];

// Derive the seat from the actual instanced desk so rotation or moving a
// writing table moves both the occupant and the tip of the brush with it.
export function writingSeats(halls,civic=false){
  const seats=[];
  const matrix=new T.Matrix4(),point=new T.Vector3();
  for(const {plan:p,inside} of halls){
    if(!inside||!civic&&!sitters.includes(p.room))continue;
    const desks=inside.getObjectByName('palace-furniture-writing');
    if(!desks)continue;
    const official=civic||['office','audience','throne'].includes(p.room);
    for(let j=0;j<desks.count;j++){
      desks.getMatrixAt(j,matrix);
      matrix.premultiply(inside.matrix);
      point.set(0,0,-deskOffset).applyMatrix4(matrix);
      seats.push({x:point.x,y:point.y,z:point.z,yaw:Math.atan2(matrix.elements[8],matrix.elements[10]),
        label:p.label,official,index:j,job:civic?(p.room==='judgment'&&!j?'prefect':p.room==='records'?'archive':'clerk'):null,
        role:official&&j%2===0?'registrar':j%3===1?'reader':'copyist'});
    }
  }
  return seats;
}

export function presentMeal(p,time,sample){
  const {i,prop}=p,{stride,walk,greet}=sample;
  const a=4*PI*stride;
  const glance=.111*sin(time*.737+i*3.61);
  const pivot=sample.pivot??0;
  pose(p,time,walk+pivot*.263,pivot>0?2.414*sample.turn%1:stride,.027+greet*.172,glance,.077+greet*.164,0);
  // Hands support the horizontal handles of the same rigid tray. The
  // body can bow or stride without rolling the covered bowl through it.
  const y=1.026+.014*sin(a-.36)*walk+.056*greet+.005*sin(time*2.455+i);
  const z=.388+.007*cos(a)*walk+.047*greet;
  prop.position.set(0,y,z);
  for(let k=0;k<2;k++){
    const f=k===0?1:-1;
    hold(p,k,.297*f,y+.033,z,f,0,0,null,.034);
  }
}

export function transcribe(p,time){
  const t=(time+p.i*3.878)%9.714;
  const check=sin(PI*max(0,t-7.322)/(9.714-7.322))**2;
  const cycle=min(3.999,t/1.83),col=Math.floor(cycle);
  const row=(cycle-col)*3;
  const step=Math.floor(row),f=row-step;
  // Keep the nib on the last three characters of a column. Lift to
  // cross the gap between characters and again when starting a new line.
  const u=max(0,(f-.76)/.24),slide=u*u*(3-2*u),turn=step===2?slide:0;
  const home=max(0,(t-7.321)/(9.714-7.321));
  const next=(col+turn)*(1-home*home*(3-2*home));
  const a=(cycle*3)*2*PI,b=a*3;
  const lift=.009*max(0,sin(b-.72))+(step===2?.064:.023)*sin(PI*u)+.106*check;
  pose(p,time,0,0,.16-.107*check,.053*sin(a*.17)+.248*check,.367-.278*check,.931,
    .267,.952,.434,0);
  const x=(next-4)*columnSpacing+.013*cos(b)+.066*check;
  const z=deskOffset-(1+step+slide-turn*3)*rowSpacing+.012*sin(b*2)-.081*check;
  const dy=.193+.014*sin(a+.831),dx=.012*sin(a)-.024;
  const dz=sqrt(brushLength**2-dx*dx-dy*dy);
  // Rest the other palm on the near edge of the writing table.
  hold(p,0,.242+.017*check,.906,deskOffset-.413,-1,0,-.188,null,-.133);
  hold(p,1,x-dx,paperTop+dy+lift,z-dz,dx,-dy,dz,p.prop,-.424,-.387);
}

export function palaceService(group,palaces,surfaceYAt,humanPack){
  const root=new T.Group(),actors=[],cast=[],samples=[];
  root.name='palace-service';
  group.add(root);
  const seats=writingSeats(palaces.halls);
  const greeting=palaceGreetings(root,actors);
  const gardens=palaces.outer?gardenStaff(root,palaces.outer.grounds,greeting):null;
  const clerks=writingSeats(palaces.offices??[],true),desks=seats.concat(clerks,gardens?.clerks??[]);
  const games=weiqiPlayers(root,[...palaces.pavilions??[],...palaces.homeBoards??[]],greeting);
  const pack=humanPack??{};
  const browser=typeof document!=='undefined';
  let loadCast=!humanPack&&browser;
  const shade=browser?createGroundShade(root,(12+desks.length+2*games.boards.length)*4+16,'palace-contact'):null;
  const steam=browser?marketSteam(root,'palace-steam',3):null;
  const tray=coveredTray(),cinnabar=coveredTray(true),brush=writingBrush();
  const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.674,side:T.DoubleSide});
  const inn=palaces.wine?wineLife(root,palaces.wine,greeting,material,tray,presentMeal):null;
  const wayside=palaces.wayside?waysideLife(root,palaces.wayside,greeting,material,brush,transcribe,tray,presentMeal):null;
  const listeners=palaces.liyuan?hallAudience(root,greeting):null;
  const theatre=palaces.liyuan?new T.Group():null;
  if(theatre){
    theatre.name='jiaofangsi-stage-performance';
    root.add(theatre);
  }
  const troupe=theatre?silkTroupe(theatre):null;
  const band=theatre?musicOrchestra(theatre):null;
  const patrons=theatre?theatrePatrons(root,greeting,material):null;
  const posts=palaces.firePosts?.length?patrolLife(root,palaces.firePosts,greeting,material,brush,transcribe):null;
  const dyer=palaces.dyer?dyerLife(root,palaces.dyer,greeting):null;
  const homes=palaces.estates?.length?estateLife(root,palaces.estates,greeting,material,brush,transcribe):null;
  const shops=palaces.riverHouses?.length?riverHouseLife(root,palaces.riverHouses,greeting,material,brush,transcribe):null;
  const plays=palaces.playhouses?.length?washeLife(root,palaces.playhouses,greeting,material,humanPack):null;
  const watch=palaces.offices?.length?petitionWatch(root,material):null;
  const foot=new T.Vector3();
  const stats={writers:0,bearers:0};
  const kitchenY=surfaceYAt(kitchen.x,kitchen.z);
  function update(t,hour,cam,hero){
    actors.length=0;
    stats.writers=stats.bearers=0;
    const cityHall=clerks.length&&cam&&Math.abs(cam.x-prefecture.x)<79&&Math.abs(cam.z-prefecture.z)<89;
    if(!cam||cam.y>151||!cityHall&&!gardens?.near(cam)&&!wayside?.near(cam)&&!posts?.near(cam)&&!dyer?.near(cam)&&!homes?.near(cam)&&!plays?.near(cam)&&!shops?.near(cam)&&(cam.x<-406||cam.x>413||cam.z<-513||cam.z>199)){
      // A close reader may finish a shift while the camera is still in the
      // room. Leaving the district ends that grace period, even on a fast
      // jump back to the same desk at a different time of day.
      if(root.visible)for(const p of cast)if(p)p.actor.visible=false;
      root.visible=false;
      if(plays)plays.update(t,hour,null,pack,actors);
      shops?.clear();
      wayside?.clear();
      gardens?.clear();
      homes?.clear();
      dyer?.clear();
      posts?.clear();
      games.clear();
      greeting.tick(t,hero);
      return;
    }
    if(loadCast){
      loadCast=false;
      const onBatch=batch=>Object.assign(pack,batch);
      loadRealSongHumanPack({onBatch});
      loadRealSongHumanPack({manifestUrl:palaceHumanManifest,onBatch});
    }
    root.visible=true;
    greeting.tick(t,hero);
    if(steam&&hour>=5&&hour<21.57&&(cam.x-kitchen.x)**2+(cam.z-kitchen.z)**2<78**2){
      for(const i of [0,2]){
        steam.rise(cam,t,kitchen.x+3.637+1.936*i,kitchenY+1.889,kitchen.z-1.211,i,.826,.383);
      }
      steam.rise(cam,t,kitchen.x+5.573,kitchenY+9.413,kitchen.z-2.359,5,2.799,.238);
    }
    steam?.commit();
    for(let i=0;i<12+desks.length;i++){
      const chair=i>=12?desks[i-12]:null;
      const role=chair?.role??outfits[i%6],entry=pack['song-'+role];
      const loc=chair??mealAt(t,i,samples[i]??={},entry?.strideMeters);
      const {x,z,yaw}=loc;
      const d2=(x-cam.x)**2+(z-cam.z)**2+((cam.y??7)-(chair?.y??5))**2;
      let person=cast[i];
      const working=chair?hour>=6+chair.index*.16&&hour<(i%3===1?21.476:18.388):mealShift(hour,i);
      const active=d2<(chair?46:91)**2&&(working||d2<25**2&&person?.actor.visible);
      if(!active){
        if(person)person.actor.visible=false;
        continue;
      }
      if(!person){
        if(!entry?.sourceScene||!entry.idleClip||!entry.walkClip)continue;
        const geo=chair?brush:i%6===0?cinnabar:tray;
        person=cast[i]=indoorActor(i,role,entry,root,{material,geo,height:chair?.525:0,
          name:chair?'palace-copyist':'palace-tray-bearer',prop:chair?'writing-brush':'covered-tray'});
        if(!person)continue;
        const job=chair?.job??(!chair?'tray':role==='reader'?'reader':'scribe');
        greeting.introduce(person,job,chair?.label);
      }
      const {actor,skin}=person;
      const y=chair?.y??surfaceYAt(x,z);
      actor.position.set(x,y,z);
      actor.rotation.y=yaw;
      const hidden=!actor.visible;
      actor.visible=true;
      actors.push(actor);
      if(chair)stats.writers++;else stats.bearers++;
      actor.userData.bearer=!chair;
      if(skin)skin.castShadow=d2<24**2;
      person.prop.castShadow=d2<17**2;
      dressForDistance(person,d2);
      if(hidden||t<person.last||t>person.last+.071||d2<31**2){
        if(chair)transcribe(person,t);
        else presentMeal(person,t,loc);
        person.last=t;
      }
      if(shade){
        shade.person(x,y,z,1.04);
        for(const bone of [person.rig.nodes.footL,person.rig.nodes.footR]){
          bone.getWorldPosition(foot);
          shade.add(foot.x+.074*sin(yaw),y,foot.z+.074*cos(yaw),.349,.414);
        }
      }
    }
    games.update(t,hour,cam,pack,actors,shade);
    gardens?.update(t,hour,cam,pack,actors,shade);
    inn?.update(t,hour,cam,pack,actors,shade);
    wayside?.update(t,hour,cam,pack,actors,shade,hero);
    listeners?.update(t,hour,cam,pack,actors,shade);
    troupe?.update(t,hour,cam,pack,actors,shade);
    band?.update(t,hour,cam,pack,actors,shade);
    patrons?.update(t,hour,cam,pack,actors,shade);
    plays?.update(t,hour,cam,pack,actors,shade);
    shops?.update(t,hour,cam,pack,actors,shade);
    homes?.update(t,hour,cam,pack,actors,shade);
    dyer?.update(t,hour,cam,pack,actors,shade,hero);
    posts?.update(t,hour,cam,pack,actors,shade,hero);
    watch?.update(t,hour,cam,pack,actors,shade);
    shade?.commit();
  }
  function nearby(player){return greeting.nearby(player)??watch?.nearby(player);}
  return {actors,root,stats,cast,seats,clerks,games,inn,wayside,gardens,listeners,troupe,band,patrons,plays,shops,homes,dyer,posts,watch,update,nearby,answerWave:greeting.answerWave};
}
