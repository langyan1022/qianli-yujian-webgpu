import * as T from 'three/webgpu';
import {asset,createWardrobe,dressFor,residentPriority} from './companion-wardrobe.js';
import {createAffection} from './companion-affection.js';
import {atHome,nearestHomePoint,faces,nextRoom,homeRoute,turnTowards,companionFooting,clears} from './companion-path.js';
import {restTogether} from './companion-rest.js';
import {openJournal} from './retreat-journal.js';
import {court,hallSeats,home,teaTable} from './world/retreat-plan.js';
import {teaSet} from './world/leisure-props.js';
import {setPassenger} from './shared-flight.js';
import {createGroundShade} from './ground-shade.js';

const {sin,cos,hypot,abs,PI}=Math;
const {clamp,damp,smoothstep}=T.MathUtils;
const rooms={bed:'tea',reception:'lounge',daybed:'guestDoor',teahouse:'visitor',library:'study',supper:'meal',window:'tea',pier:'fishing',strings:'strings',bask:'shade'};
const card={
  reception:[hallSeats.x,home.floor,hallSeats.second,-PI/2,.451],
  teahouse:[teaTable.x,home.wing,teaTable.z-teaTable.step,PI,.443],
  daybed:[-10.331,home.wing,10.138,-2.189,0],
  supper:[court.dining,home.wing,3.178,PI,.442],
  window:[3.86,home.floor,3.87,0,.442],
  pier:[.354,home.pier,-24.86,0,.433],
  strings:[-4.694,home.floor,4.119,.582,.446],
  bask:[-2.456,home.y,-3.49,-1.421,0],
  library:[-12.845,home.wing,3.247,.97,0],
};
const name='安妙依';
const festivalWords={
  元日:'新岁安好。头一程，想和你一道走。',
  上元:'夜里去汴河看灯吧。我想挑一盏小荷花的。',
  花朝:'又到花朝了。你猜，院里哪枝花先开？',
  上巳:'今日宜临水。咱们带一壶茶，找个有浅滩的地方吧。',
  端午:'菖蒲已经挂上了。等回去，我剥个粽子给你。',
  七夕:'要是今晚有星星，你指给我看，哪两颗隔着天河。',
  中元:'河上有灯。咱们沿着岸，送它们一程吧。',
  中秋:'入夜找一处水边，可好？天上一个月亮，水里还有一个。',
  重阳:'今日重阳。咱们慢慢往山上走，我想看看远处的江。',
  腊八:'早上那碗粥，我给你多放了两枚枣。',
  除夕:'今年最后一晚了。回草堂去，咱们一起守岁吧。',
};
const roaming='tinglan-travel-together-v1';
const localPreference={
  getItem(key){try{return window.localStorage.getItem(key);}catch{return null;}},
  setItem(key,value){try{window.localStorage.setItem(key,value);}catch{/* session only */}},
};

export function createCompanion({scene,sim,world,touring,storage=localPreference,notify=()=>{},control=()=>{},signal,away='',finish,prepare,
  journal=openJournal(storage)}){
  const hero=world.player,player=()=>sim.state.player;
  const state={riding:false,hand:{weight:0},boat:{kind:'boat',elapsed:0,weight:1,seatHeight:.448,recline:0,tilt:0}};
  const embrace={time:0,speed:0};
  const pose={seat:0,time:0,walk:0,run:0,phase:0,wind:0,wrist:new T.Vector3(),wave:0,hold:0};
  const actor=new T.Group();
  actor.name='tinglan-miaoyi';
  actor.visible=false;
  const cup=new T.Group();
  let drink;
  const target=new T.Vector3(),prev=new T.Vector3(),face=new T.Vector3(),palm=new T.Vector3();
  const ground=(x,z,y)=>world.surfaceYAt(x,z,y);
  const enabled=Boolean(asset);
  const mounted=scene===hero;
  const wardrobe=createWardrobe({actor,prepare,finish,signal});
  let attire;
  const sleep=restTogether(actor,pose,sim,ground,advanceTo);
  const affection=createAffection({sim,ground,actor,state,pose,notify,returned(){
    if(joined)return;
    resumeAt(nearestHomePoint(actor.position));
    wait=elapsed+2.74;
  }});
  function outfit(){
    if(state.affection&&attire)return attire;
    if(!away&&player().leisure?.kind==='sleep'&&attire&&attire!=='voyage')return attire;
    return attire=dressFor(away,joined,touring.isWaterWalking?'flight':touring.mode,
      player().position,sim.state.dayNight?.hour,attire);
  }
  const shade=enabled&&!mounted?createGroundShade(scene,2,'tinglan-footfall',{walker:true}):null;
  let model,loading,priority,joined=false,hand=true,elapsed=0,failed=false;
  let wave=-20,talking=-20,lastMode='',wait=0,cursor=0;
  let diningStep=0;
  let room='garden',destination='garden',visits=[],anchored=false;
  let age=0,modeChanged=false,paused=false,ready=false;
  let pairedTime=0,journey='',observed=false;
  if(enabled){
    state.available=true;
    hero.userData.hero.companion=state;
    scene.add(actor);
    recall();
    signal?.addEventListener('abort',()=>{
      if(shade){
        const {mesh}=shade;
        mesh.removeFromParent();
        mesh.material.map.dispose();mesh.material.dispose();mesh.geometry.dispose();mesh.dispose();
      }
      if(hero.userData.hero?.companion===state)delete hero.userData.hero.companion;
    },{once:true});
  }
  function recall(){
    if(!enabled)return;
    affection.reset();
    journal.reload();
    const saved=storage?.getItem(roaming);
    if(saved==null)return;
    joined=saved==='together'||saved==='along';
    hand=saved!=='along';
    state.hand.weight=0;
    ready=false;
    control(enabled,joined,hand,!!model);
  }
  function write(){
    storage?.setItem(roaming,joined?(hand?'together':'along'):'home');
    control(enabled,joined,hand,!!model);
  }
  control(enabled,joined,hand,false);
  function load(){
    if(!enabled||model||signal?.aborted)return;
    if(!loading){
      failed=false;
      loading=wardrobe.load(outfit()).then(fitted=>{
        if(!fitted||signal?.aborted)return;
        model=fitted;state.available=true;
        control(enabled,joined,hand,true);
      }).catch(error=>{
        if(signal?.aborted)return;
        console.warn('安妙依加载未完成',error);
        if(player().leisure?.kind==='sleep')player().leisure.shared=false;
        state.available=false;joined=false;loading=null;failed=true;write();
        notify('妙依还没能赴约。可在「游历」里重试。',3.4);
      });
      priority=residentPriority(loading).finally(()=>{priority=null;});
    }
    return loading;
  }
  function greet(line){
    talking=elapsed;
    notify('妙依　'+line,3.65);
  }
  function toggle(){
    if(!enabled)return false;
    if(affection.current())return affection.press('Y');
    joined=!joined;
    hand=true;ready=false;
    state.hand.weight=0;
    if(joined){
      load();
      greet('等我把书合上。今日想往哪儿去？');
    }else{
      greet('我先回草堂了，等你回来喝茶。');
      anchored=false;
    }
    write();
    return true;
  }
  function near(){
    if(!actor.visible||!model||paused||touring.mode!=='walk'||touring.isWaterWalking)return false;
    const [x,y,z]=player().position,dx=actor.position.x-x,dz=actor.position.z-z;
    if(hypot(dx,dz)>2.72||abs(actor.position.y-y)>.66)return false;
    return clears(sim,x,z,y,actor.position.x,actor.position.z,actor.position.y);
  }
  function grounded(){
    const p=player();
    return !!hero.userData.hero?.motion&&!p.leisure&&!p.walkAirborne&&Math.abs(p.speed||0)<.84&&pose.seat<.05;
  }
  function hug(){
    if(affection.press('Z'))return true;
    if(!near()||!grounded()){
      if(enabled)notify('在妙依身边停下脚步，按 Z 拥抱。',2.4);
      return false;
    }
    if(!affection.begin())return false;
    wave=talking=-20;
    return true;
  }
  function prompt(){
    if(affection.current())return affection.prompt();
    if(!near())return null;
    return {action:'与妙依说话',hug:grounded()?'拥抱':null,second:joined?(hand?'松手':'牵手'):'邀她同游'};
  }
  let greetedDay;
  function interact(second){
    if(affection.press(second?'Y':'X'))return true;
    if(!near())return false;
    if(second){
      if(!joined)return toggle();
      hand=!hand;
      if(!hand)greet('就在前面等你。');
      else if(player().walkAirborne)greet('上了岸，咱们慢慢走。');
      else greet('走吧。');
      write();
      return true;
    }
    const {weather:w={},dayNight:day={}}=sim.state;
    const greeting=day.calendar&&greetedDay!==day.day?festivalWords[day.calendar.festival]:null;
    if(greeting){greetedDay=day.day;wave=elapsed;greet(greeting);return true;}
    const line=w.snow>.16?'等雪停了，一起去看看梅花可好？':w.rain>.15?
      '你听，雨落在茅檐和芭蕉上的声音，还真不一样。':day.hour>=18||day.hour<5?
      '天上有星，水里也有。再陪我坐一会儿吧。':!joined&&room==='kitchen'?
      '灶上还温着粥。去那边坐，我给你盛一碗。':[
        '上回你挂的那幅画，我看了好久。下回带我也去瞧瞧吧。',
        '我在花架边留了本书。风翻到哪儿，咱们就读到哪儿。',
        '沿着水走，总能遇见一座没见过的桥。',
        '有你在，哪怕只在这院里走走也好。'
      ][cursor++%4];
    wave=elapsed;greet(line);
    return true;
  }

  function headFor(id){
    destination=id;
    visits=homeRoute(room,id);
  }
  function station(id){
    atHome(id,actor.position);
    actor.position.y=ground(actor.position.x,actor.position.z,home.y);
    actor.rotation.set(0,-(faces[id]??0),0);
    room=destination=id;visits=[];
    anchored=true;
  }
  function resumeAt(id){
    room=destination=id;visits=[];anchored=true;wait=0;
  }
  function advanceTo(point,dt,speed,force=false){
    const a=actor.position,dx=point.x-a.x,dz=point.z-a.z;
    const d=hypot(dx,dz);
    if(force||d>13){
      a.copy(point);return 0;
    }
    const k=d<.0001?1:Math.min(1,dt*speed/d);
    a.x+=k*dx;a.z+=k*dz;
    a.y=damp(a.y,point.y,23,dt);
    if(d>.044)actor.rotation.y=turnTowards(actor.rotation.y,Math.atan2(-dx,-dz),dt*6.127);
    return d*(1-k);
  }
  function domestic(dt,p,weather,hour){
    const spot=p.leisure?.spot;
    const activity=spot?.id;
    const requested=rooms[activity]??nextRoom(hour,weather.rain,weather.snow);
    if(!anchored){
      station(requested==='landing'?'gate':requested);
      wave=elapsed;
    }
    const distance=actor.position.distanceTo(face);
    const greeting=distance<3.81&&elapsed-wave<3.7;
    if(!greeting&&destination!==requested&&elapsed>wait){
      headFor(requested);
      wait=elapsed+1.5;
    }
    if(visits.length){
      atHome(visits[0],target);
      target.y=ground(target.x,target.z,home.y);
      const remains=advanceTo(target,dt,1.285);
      if(remains<.038){room=visits.shift();wait=elapsed+1.36;}
    }else if(room===requested&&card[activity]){
      settle(dt,p,card[activity]);
    }else{
      const watching=distance<4.329&&Math.abs(face.y-actor.position.y)<2.34;
      const yaw=watching?Math.atan2(face.x-actor.position.x,actor.position.z-face.z):faces[room]??0;
      actor.rotation.y=turnTowards(actor.rotation.y,-yaw,dt*2.51);
      if(!watching){
        pose.look=null;
        if(room==='garden'||room==='kitchen')pose.bend=.49*smoothstep(sin(elapsed*.831),-.626,.716);
      }
    }
  }
  function settle(dt,p,seat){
    const [x,y,z,yaw,height]=seat;
    const meal=p.leisure.spot.id==='supper',salon=p.leisure.spot.id==='teahouse';
    const table=meal||salon;
    // Approach the opposite stool by the open edge of each table.
    // Walking directly from one seat to the other crosses the tabletop.
    if(table&&!modeChanged){
      const a=actor.position,dx=a.x-home.x,dz=a.z-home.z;
      if(!diningStep&&dz>z+.277)diningStep=dx>=x?1:-1;
      if(diningStep){
        const side=x+diningStep*(salon?1.326:1.193);
        const pastEdge=dz<z+.165;
        if(pastEdge)diningStep=0;
        else{
          target.set(home.x+side,y,home.z+z+(Math.abs(dx-side)>.135&&dz>z+1.027?1.616:-.135));
          advanceTo(target,dt,2.052);return;
        }
      }
    }
    target.set(home.x+x,y,home.z+z);
    const remain=advanceTo(target,dt,1.557,modeChanged);
    if(remain>.078)return;
    actor.rotation.y=turnTowards(actor.rotation.y,-yaw,dt*4.77);
    if(height){
      pose.height=height;
      pose.seat=damp(pose.seat,1,6.856,dt);
      if(p.leisure.kind==='tea'&&pose.seat>.883){
        pose.drink=true;
        pose.meal=meal;
        pose.tea=smoothstep(sin(p.leisure.elapsed*1.381-1.916),.042,.924);
      }
    }
    if(p.leisure.kind==='fish'&&p.leisure.cast!=='lift')pose.look=null;
    if(p.leisure.kind==='qin'){
      pose.listen=Math.exp(-Math.max(0,p.leisure.elapsed-p.leisure.pluckedAt)*2.17);
      face.y=p.position[1]+.862;face.z-=.523;
    }
  }
  function together(dt,p){
    const activity=p.leisure?.spot?.id;
    if(card[activity]){
      settle(dt,p,card[activity]);
      return;
    }
    const condition=companionFooting(sim,ground,p,hand,modeChanged?null:actor.position,target);
    if(condition==='wait'){
      if(modeChanged)actor.visible=false;
      return;
    }
    const a=actor.position,nearby=a.distanceTo(target);
    const casting=condition==='hold';
    const limit=Math.max(1.92,abs(p.speed??0)+.82,nearby*5.4);
    const d=advanceTo(target,dt,limit,modeChanged||nearby>6.53);
    if(d<.094){
      actor.rotation.y=turnTowards(actor.rotation.y,-p.yaw,dt*8.99);
      pose.look=abs(p.speed)<.16&&sin(elapsed*.68)>.027?face:null;
    }
    // Let go through a sharp about-face, before either shoulder would
    // have to reach across the other torso.
    if(casting&&d<.091&&cos(p.yaw+actor.rotation.y)>.847){
      const weight=state.hand.weight=damp(state.hand.weight,1,11,dt);
      const side=(a.x-p.position[0])*cos(p.yaw)+(a.z-p.position[2])*sin(p.yaw);
      const sway=.027*sin(6.283*pose.phase);
      // The taller partner runs out of reach on the uphill side first.
      const rise=a.y-p.position[1];
      Object.assign(state.hand,{x:side*.496,y:.959+Math.max(.925*rise,.29*rise)+sway*.419,z:-.122+sway});
      pose.hold=weight;
      palm.set(state.hand.x+.0445,state.hand.y+.072,state.hand.z+.017).applyAxisAngle(axis,-p.yaw);
      pose.handYaw=-p.yaw-actor.rotation.y;
      palm.x+=p.position[0];palm.y+=p.position[1];palm.z+=p.position[2];
      actor.worldToLocal(pose.wrist.copy(palm));
    }
  }
  const axis=new T.Vector3(0,1,0);
  function update(dt,blocked=false){
    if(!enabled||signal?.aborted)return;
    const p=player(),[x,y,z]=p.position;
    const close=!away&&(x-home.x)**2+(z-home.z)**2<93**2&&y<84;
    paused=blocked;
    if(shade)shade.mesh.visible=false;
    actor.visible=false;
    state.riding=state.skimming=false;
    state.embrace=pose.embrace=null;
    state.seatedPartner=false;
    if(!joined){pairedTime=0;journey='';observed=false;}
    if(blocked||!close||touring.mode!=='walk'){
      sleep.reset();pose.repose=null;
    }
    // Leaving the domestic simulation radius must not despawn a
    // passenger while she is still in the player's arms.
    if(blocked||touring.mode!=='walk'||touring.isWaterWalking)affection.reset();
    if(blocked||(!joined&&!close&&!affection.current())){
      state.hand.weight=0;ready=false;
      return;
    }
    if(!model){if(!failed)load();return;}
    actor.visible=true;
    if(dt>0)wardrobe.select(outfit());
    // Keep the existing water controls and the wake. Only the hero can
    // skim a river, so carry the passenger just above it on the same blade.
    state.skimming=joined&&!!touring.isWaterWalking;
    const mode=state.skimming?'flight':touring.mode;
    state.riding=joined&&mode!=='walk';
    modeChanged=!ready||mode!==lastMode;
    if(modeChanged&&mode==='walk')actor.rotation.set(0,-p.yaw,0);
    ready=true;lastMode=mode;
    elapsed+=dt;
    prev.copy(actor.position);
    pose.time=elapsed;
    pose.wind=sim.state.weather?.wind?.strength??.1;
    pose.flight=pose.hold=pose.bend=pose.tea=pose.listen=0;
    pose.drink=false;
    pose.speaking=elapsed-talking<2.683;
    face.set(x,y+(p.leisure?1.199:1.664),z);
    pose.look=face;
    if(!card[p.leisure?.spot?.id]?.[4])pose.seat=0;
    if(p.leisure?.kind!=='tea')diningStep=0;
    const gardening=p.leisure?.kind==='garden'&&mode==='walk';
    const nearby=hypot(actor.position.x-x,actor.position.z-z);
    const giveRoom=!joined&&!modeChanged&&mode==='walk'&&!card[p.leisure?.spot?.id]&&
      nearby<(gardening?1.472:.668)&&Math.abs(actor.position.y-p.position[1])<.587;
    if(affection.step(dt)){
      pose.look=null;
    }else if(close&&mode==='walk'&&sleep.step(p.leisure,dt,joined,resumeAt)){
      anchored=false;
    }else if(giveRoom||joined&&gardening){
      // Stand on the other side of the watering can, out of the arc of
      // the spout and the user's over-the-shoulder camera.
      if(companionFooting(sim,ground,p,false,actor.position,target,-1)!=='wait'){
        advanceTo(target,dt,1.965,modeChanged);
        actor.rotation.y=turnTowards(actor.rotation.y,-p.yaw+.328,dt*3.843);
      }
    }else if(!joined){
      domestic(dt,p,sim.state.weather??{},sim.state.dayNight?.hour??10);
    }else if(mode==='walk'){
      anchored=false;
      together(dt,p);
    }else if(mode==='flight'){
      pose.flight=1;
      pose.look=null;
      pose.wind=clamp(.259+(p.speed||0)*.018,.22,1);
      embrace.time=elapsed;
      embrace.speed=p.speed||0;
      state.embrace=pose.embrace=embrace;
      if(state.skimming)touring.applyHeroPose();
      setPassenger(actor,hero,mounted);
      anchored=false;
    }else{
      pose.seat=1;pose.height=mode==='boat'?.448:.443;
      state.boat.elapsed=elapsed;
      touring.sharedRide(actor);
      pose.look=sin(elapsed*.594)>.64?face:null;
      anchored=false;
    }
    if(!actor.visible){ready=false;state.hand.weight=0;return;}
    state.seatedPartner=joined&&!!p.leisure&&pose.seat>.5;
    cup.visible=pose.drink;
    if(cup.visible){
      if(!drink){actor.add(cup);drink=teaSet(cup,true);}
      drink({sip:pose.tea,tilt:smoothstep(pose.tea,.869,1),spot:p.leisure.spot},false);
    }
    if(!pose.hold)state.hand.weight=0;
    if(joined){
      const subject=pose.drink?'company':pose.hold>.91?'stand':state.riding?mode:'';
      if(subject!==journey){journey=subject;pairedTime=0;observed=false;}
      pairedTime+=dt;
      if(!observed&&pairedTime>1.42){
        observed=true;
        const {hour,day}=sim.state.dayNight??{};
        if(journey)journal.record(journey,hour,day);
        if(away)journal.record(away,hour,day);
      }
    }
    if(shade&&!(pose.affection?.seat>.09)&&!state.riding&&!pose.flight&&!pose.repose&&!(p.walkAirborne&&joined)){
      const light=world.actorGround;
      shade.setSun(light?.direction,light?.sunlight);
      const foot=actor.position;
      shade.person(foot.x,foot.y,foot.z,1,ground);
      shade.commit();
    }
    const inArms=pose.affection&&pose.affection.phase!=='meet'&&pose.affection.phase!=='part';
    const d=inArms||modeChanged||state.riding?0:hypot(actor.position.x-prev.x,actor.position.z-prev.z);
    const speed=dt>.00001?clamp(d/dt,0,5):0;
    pose.phase=(pose.phase+d/((1.27+.196*pose.run)*model.scale))%1;
    pose.walk=state.riding||pose.repose?0:damp(pose.walk,smoothstep(speed,.052,.953),17,dt);
    pose.run=pose.repose?0:damp(pose.run,smoothstep(speed,1.935,4.144),9,dt);
    pose.wave=pose.affection||pose.repose||state.riding||pose.walk>.22||pose.seat>.2||pose.hold>.01?0:
      smoothstep(elapsed-wave,0,.426)*(1-smoothstep(elapsed-wave,1.514,2.052));
    age+=dt;
    if(!modeChanged&&!joined&&actor.position.distanceToSquared(face)>30**2&&age<.091)return;
    model.pose(pose,age);age=0;
  }
  return {enabled,get joined(){return joined;},get holding(){return pose.hold>.91;},get ready(){return !!model;},
    get preparing(){return priority;},
    get look(){return wardrobe.look;},
    get embracing(){return affection.current();},
    // A head-mounted lens would be inside her hair. Preserve the selected
    // mode so the normal point of view returns as soon as they part.
    viewMode(mode){return mode==='first'&&affection.current()?'follow':mode;},
    actor,pose,update,prompt,hug,framePair:affection.frame,interact,toggle,load,recall};
}
