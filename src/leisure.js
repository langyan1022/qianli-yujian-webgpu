import { MathUtils,Vector3 } from 'three/webgpu';
import { openJournal } from './retreat-journal.js';
import { flowers } from './world/retreat-bloom.js';
import { bedPrompt,restAction,restStep,bedsideView } from './bed-rest.js';
import { home } from './world/retreat-plan.js';
import { clipBoom } from './world/hero-clearance.js';
import { resetGreeting } from './hero-gesture.js';
import { course,pickCourse } from './world/retreat-zheng.js';

const {smoothstep,clamp,lerp}=MathUtils;
const {sin,cos,abs,hypot,PI}=Math;
const lens=new Vector3(),pivot=new Vector3(),sight=new Vector3();
const dip=(t,a,b,c,d)=>smoothstep(t,a,b)*(1-smoothstep(t,c,d));
const notes=[10,11,13,14,15,14,13,11,10,8,9,10];

export function nearbySeat(sim,spots){
  const {position:[x,y,z],walkAirborne,yaw}=sim.state.player;
  if(walkAirborne)return;
  let best=Infinity,selected;
  for(const p of spots){
    const dx=p.x-x,dz=p.z-z,r=p.radius??1.99;
    if(abs(dx)>r||abs(dz)>r||abs(y-p.y)>.51)continue;
    const d=hypot(dx,dz);
    if(d>r)continue;
    const front=dx*sin(yaw)-dz*cos(yaw);
    if(p.kind==='sleep'&&(dz<.58||abs(dx)>1.584))continue;
    if(p.public&&front<d*.56)continue;
    const score=d-front*.27;
    if(score>=best)continue;
    // Never sit or water through the partition behind a seat.
    const eye=Math.max(y,p.y)+1.17;
    sight.set(p.x,eye,p.z);
    clipBoom(sim,x,eye,z,sight,.046);
    if(hypot(sight.x-p.x,sight.z-p.z)>.025)continue;
    selected=p;best=score;
  }
  return selected;
}

// Waiting has no deadline. The float dips until the player chooses to lift
// the rod. A catch swims away, even if the player never makes another cast.
export function startCast(s,random=Math.random){
  s.cast='cast';
  s.castTime=0;
  s.wait=4.1+random()*5.76;
  s.size=.65+.414*random();
}
export function fishingStep(s,dt,sound){
  s.castTime+=dt;
  if(s.cast==='cast'&&s.castTime>1){
    s.cast='wait';s.castTime=0;sound?.('splash');
  }else if(s.cast==='wait'&&s.castTime>s.wait){
    s.cast='bite';s.castTime=0;sound?.('bite');
  }else if(s.cast==='lift'&&s.castTime>1.64){
    s.cast='release';s.castTime=0;sound?.('splash');
  }else if(s.cast==='release'&&s.castTime>1.56){
    s.cast='idle';s.castTime=0;
  }
  const t=s.castTime;
  s.pull=s.cast==='cast'?1-smoothstep(t,0,.85):
    s.cast==='bite'?.06*sin(t*11):s.cast==='lift'?dip(t,0,.636,.932,1.64):0;
}

export function createLeisure({sim,hero,retreat,spots=retreat.seats,storage,photos,notify,
  audio,clear,timeline,shade=()=>{},journal=openJournal(storage),random=Math.random}){
  const {book}=retreat;
  const together=()=>hero.userData.hero.companion?.available===true;
  const player=()=>sim.state.player;
  let current=null,played=0;
  const selectedPhoto='qianli-tinglan-picture';
  let wall=storage?.getItem(selectedPhoto)??'';
  function refreshPicture(){
    const print=photos().find(o=>o.id===wall);
    if(!print&&wall){wall='';storage?.setItem(selectedPhoto,'');}
    retreat.hang?.(print?.thumb);
  }
  function changePicture(original){
    const list=photos();
    const entry=original?null:list[list.findIndex(o=>o.id===wall)+1];
    if(!original&&!list.length){
      notify('按 O 取景，存入取景册的风景可以挂在这里。');return;
    }
    wall=entry?.id??'';
    if(wall)journal.record('scroll',sim.state.dayNight?.hour,sim.state.dayNight?.day);
    storage?.setItem(selectedPhoto,wall);
    refreshPicture();
    notify(entry?'已挂上「'+entry.title+'」':'挂回《千里江山图》');
  }
  function prompt(weather,hour){
    const s=current;
    if(s){
      if(s.kind==='garden')return null;
      if(s.kind==='sleep')return bedPrompt(s,hour);
      let action;
      if(s.kind==='tea')action=s.spot.id==='supper'?'再尝一口':'再饮一口';
      if(s.kind==='read')action='翻页';
      if(s.kind==='qin')return {action:'拨弦',second:'起身',hint:'点弦或拖过琴弦，也可以用数字键 1 到 0 弹奏，按住 Shift 升高八度'};
      if(s.kind==='rest')action=s.lie?'坐看江水':'躺下';
      if(s.kind==='fish'){
        if(s.cast==='bite')action='提竿';
        if(s.cast==='idle')action='再抛一竿';
      }
      return {action,second:s.kind==='fish'?'收竿':'起身'};
    }
    const p=nearbySeat(sim,spots);
    if(!p)return;
    const rain=weather.rain>.14,snow=weather.snow>.1;
    switch(p.kind){
      case 'tea':return {action:p.id==='teahouse'?'临窗品茗':p.id==='supper'?'坐下用膳':rain?'听雨品茶':snow?'品茶赏雪':'坐下喝茶'};
      case 'read':return {action:p.id==='reception'?'坐读游记':'临窗读书'};
      case 'sleep':return p.id==='daybed'?{action:'卧榻小憩'}:together()?{action:'与妙依歇下',second:'独自休息'}:{action:'躺下休息'};
      case 'rest':return {action:rain?'坐听雨声':snow?'坐看落雪':hour>=18||hour<6?'坐赏月色':'坐晒太阳'};
      case 'garden':return {action:'浇水 · '+flowers[book.rows[p.bed].type].name,second:'换种'};
      case 'fish':return {action:'坐下垂钓'};
      case 'qin':return {action:'弹筝'};
      case 'painting':return {action:'换挂画',second:wall?'挂回原画':null};
    }
  }

  function playKey(code,high=false){
    if(current?.kind!=='qin'||!/^Digit[0-9]$/.test(code))return false;
    const key=Number(code[5])||10;
    note(current,(high?9:4)+key);
    return true;
  }
  function strum(event,camera,canvas){
    const s=current;
    if(s?.kind!=='qin'||s.weight<.7)return false;
    const start=event.type==='pointerdown';
    if(start)s.strum=null;
    if(!start&&event.pointerId!==s.strum)return false;
    if(!start&&!(event.buttons&1)){s.strum=null;return false;}
    const i=pickCourse(camera,canvas.getBoundingClientRect(),s.spot,event.clientX,event.clientY);
    if(i<0)return !start;
    if(start||i!==s.string?.index)note(s,i);
    if(start){
      s.strum=event.pointerId;
      try{canvas.setPointerCapture?.(event.pointerId);}catch{/* Pointer already released. */}
    }
    return true;
  }
  function note(s,index=notes[played++%notes.length]){
    s.pluckedAt=s.elapsed;
    const {x,y,z}=s.spot;
    // Consecutive strings can be a third of a metre apart. Start a
    // glissando from the actual hand position, including mid-stroke.
    const from=s.approach=s.playing?{...s.playing}:course(10);
    const q=s.string=course(index);
    s.playing??={...from};
    s.crossing=.029+abs(q.z-from.z)*.396;
    const force=MathUtils.clamp(.78+(s.elapsed-(s.lastNote??-1))*.85,.83,1.23);
    s.lastNote=s.elapsed;
    audio.zheng(x+q.bridge,y+q.y,z+q.z,q.frequency,force,player());
  }
  function interact(second=false){
    const s=current;
    if(s){
      if(s.kind==='sleep'){
        restAction(s,second,timeline.sample());
        if(second)shade(0);
        return true;
      }
      if(second){leave();return true;}
      if(s.elapsed<.544)return true;
      if(s.kind==='rest')s.lie=!s.lie;
      if(s.kind==='tea'&&s.elapsed-s.lastTea>2.52){s.lastTea=s.elapsed;s.setDown=false;}
      if(s.kind==='read'&&s.elapsed-s.pluckedAt>.81){s.pluckedAt=s.elapsed;s.page++;}
      if(s.kind==='qin'&&s.elapsed-s.pluckedAt>.142)note(s);
      if(s.kind==='fish'){
        if(s.cast==='bite'){s.cast='lift';s.castTime=0;audio.triggerOarSplash();}
        else if(s.cast==='idle')startCast(s,random);
      }
      return true;
    }
    const p=player(),spot=nearbySeat(sim,spots);
    if(!spot)return false;
    const {kind,x,y,z,yaw,bed}=spot;
    if(kind==='painting'){changePicture(second);return true;}
    if(kind==='garden'&&second){
      book.plant(bed);
      notify('换种了'+flowers[book.rows[bed].type].name+'，浇水或等一场雨就会开花。',2.7);
      return true;
    }
    if(second&&(spot.id!=='bed'||!together()))return false;
    if(!hero.userData.hero.motion){notify('正在准备人物动作，请稍候。');return true;}
    resetGreeting(hero);
    clear();
    const garden=kind==='garden';
    const pos=p.position;
    const state=current={spot,kind,elapsed:0,weight:0,seatHeight:spot.height??.442,
      sip:0,tilt:0,pour:0,recline:0,lie:kind==='rest',pluck:0,pull:0,pluckedAt:-9,lastTea:.694,
      turn:0,look:0,page:0,origin:[...pos],yaw:p.yaw,pitch:p.pitch};
    if(kind==='sleep'){
      state.shared=!second&&spot.id==='bed'&&together();
      state.progress=state.cover=state.legs=state.lids=0;
    }
    if(kind==='fish')startCast(state,random);
    if(kind==='read')state.pages=journal.entries();
    if(garden){
      p.yaw=Math.atan2(x-pos[0],pos[2]-z);
      state.reach=hypot(x-pos[0],z-pos[2]);
    }else if(kind!=='sleep'){
      p.position=[x,y,z];
      p.yaw=yaw;
    }
    p.leisure=state;
    p.speed=0;p.bank=0;p.pitch=0;p.velocity=[0,0,0];
    p.walkAirborne=false;
    if(!garden&&kind!=='read')journal.remember(spot,sim.state);
    return true;
  }
  function leave(restore=true){
    if(!current)return;
    const p=player();
    if(p.leisure===current&&restore){
      p.position=current.origin;
      p.pitch=current.pitch;p.yaw=current.yaw;
      p.speed=0;p.velocity=[0,0,0];
    }
    if(current.kind==='sleep')shade(0);
    delete p.leisure;current=null;
  }
  function advance(dt,input){
    if(!current)return false;
    const s=current;
    if(player().leisure!==s){leave(false);return false;}
    if(Math.abs(input.forward)>.12||input.jump){
      if(s.kind!=='sleep'){leave();return false;}
      if(!s.rising){restAction(s,true);shade(0);}
    }
    s.elapsed+=dt;
    s.turn+=dt*(input.turn||0)*1.48;
    s.look=clamp(s.look+(input.pitch||0)*dt,-.59,.764);
    const t=s.elapsed;
    s.weight=smoothstep(t,0,.592);
    switch(s.kind){
      case 'sleep':
        if(!restStep(s,player(),dt,timeline,shade,notify))leave();
        break;
      case 'garden':
        s.weight*=1-smoothstep(t,1.883,2.421);
        s.pour=dip(t,.49,.897,1.563,1.96);
        if(!s.watered&&t>=1.08){
          book.water(s.spot.bed);s.watered=true;
          audio.triggerOarSplash();journal.remember(s.spot,sim.state);
        }
        if(t>2.421)leave();
        break;
      case 'rest':
        s.recline=MathUtils.damp(s.recline,s.lie&&t>.518?1:0,4.18,dt);
        break;
      case 'tea':{
        const sip=t-s.lastTea;
        s.sip=dip(sip,0,.927,1.651,2.576);
        s.tilt=dip(sip,.754,1.273,1.441,1.931);
        if(sip>2.553&&!s.setDown){audio.cup?.(s.spot,player());s.setDown=true;}
        if(sip>=10.8){s.lastTea=t;s.setDown=false;}
        break;
      }
      case 'read':
        s.pluck=dip(t-s.pluckedAt,0,.34,.37,.775);
        break;
      case 'qin':
        if(t>.64&&s.pluckedAt<0)note(s);
        if(s.playing){
          const age=t-s.pluckedAt,travel=smoothstep(age,0,s.crossing);
          for(const k of ['z','y','bridge'])s.playing[k]=lerp(s.approach[k],s.string[k],travel);
          const raise=Math.min(1,abs(s.string.z-s.approach.z)*10);
          const recoil=dip(age-s.crossing,0,.061,.083,.23);
          s.pluck=raise*4*travel*(1-travel)+recoil;
        }
        break;
      case 'fish':
        fishingStep(s,dt,event=>{
          audio.triggerOarSplash();
          if(event==='bite')audio.floatBell?.(s.spot,player());
          if(s.cast==='release')journal.record('release',sim.state.dayNight?.hour,sim.state.dayNight?.day);
        });
        break;
    }
    return true;
  }
  function turn(dx,dy){
    if(!current)return;
    current.turn+=dx*.006;
    current.look=clamp(current.look+dy*.004,-.59,.764);
  }
  function camera(cam,mode,dt,settled){
    const s=current;if(!s)return false;
    const {kind}=s,p=player(),fish=kind==='fish',garden=kind==='garden',rest=kind==='rest';
    const first=mode==='first',meal=s.spot.id==='supper';
    if(kind==='sleep')return bedsideView(s,cam,mode,p,dt,settled,sim);
    if(kind==='read'&&mode==='follow'){
      // A close overhead view of the open spread. Keep the camera in
      // front of the reader's hair and use the same drag as other seats.
      const a=s.turn+p.yaw-.023,tilt=clamp(1.177+s.look,.741,1.468);
      const reach=.683;
      pivot.fromArray(p.position);
      pivot.x+=sin(p.yaw)*reach;pivot.z-=cos(p.yaw)*reach;pivot.y+=.825;
      lens.set(-sin(a)*cos(tilt),sin(tilt),cos(a)*cos(tilt)).multiplyScalar(.934).add(pivot);
      cam.position.copy(lens);
      cam.up.set(0,1,0);cam.lookAt(pivot);
      cam.fov=37.86;cam.updateProjectionMatrix();
      return true;
    }
    const base=fish?-.86:rest?-1.532:garden?-.776:meal?2.272:kind==='tea'?2.237:kind==='qin'?-2.226:-1.921;
    const yaw=p.yaw+s.turn+(first?0:base+(mode==='side'?1.71:0));
    const range=fish?4.626:rest?3.415:garden?3.397:meal?3.294:kind==='qin'?3.13:2.774;
    const pitch=s.look+(mode==='aerial'?.878:rest?.402:fish?.274:garden?.31:meal?.255:kind==='qin'?.349:.176);
    const eye=rest?1.142-.188*s.recline:garden?1.498:1.139;
    pivot.fromArray(p.position);
    pivot.y+=first?eye:rest?.941:garden?.642:fish?.974:1.07;
    if(!first&&meal)pivot.z-=.742;
    if(!first&&s.spot.id==='window')pivot.x+=.317;
    if(!first&&s.spot.id==='teahouse')pivot.z-=.568;
    if(first){
      lens.copy(pivot);
      const a=(rest?s.recline*.779:fish?-.26:garden?-.56:kind==='read'?-.609:kind==='qin'?-.632:-.109)-s.look;
      sight.set(sin(yaw)*cos(a),sin(a),-cos(yaw)*cos(a)).add(pivot);
    }else{
      lens.set(-sin(yaw)*range*cos(pitch),sin(pitch)*range,cos(yaw)*range*cos(pitch)).add(pivot);
      lens.y=Math.max(p.position[1]+.583,lens.y);
      clipBoom(sim,pivot.x,pivot.y,pivot.z,lens,.119);
      // Keep the view clear of backrests, pillars and the adjacent table.
      if(lens.distanceToSquared(pivot)<1.75**2){
        for(const offset of [.48,-.48,1,-1,1.72,-1.72]){
          const a=yaw+offset;
          sight.set(-sin(a)*range*cos(pitch),sin(pitch)*range,cos(a)*range*cos(pitch)).add(pivot);
          sight.y=Math.max(sight.y,p.position[1]+.732);
          clipBoom(sim,pivot.x,pivot.y,pivot.z,sight,.118);
          if(sight.distanceToSquared(pivot)>lens.distanceToSquared(pivot))lens.copy(sight);
          if(lens.distanceToSquared(pivot)>2.3**2)break;
        }
      }
      const reach=fish?1.64:garden?.65:meal?0:rest?.088:.279;
      sight.set(sin(p.yaw)*reach,fish?-.242:rest?-.196:-.129,-cos(p.yaw)*reach).add(pivot);
    }
    const approach=settled||first||s.elapsed<.054?1:1-Math.exp(-dt*10);
    cam.position.lerp(lens,approach);
    if(!first)clipBoom(sim,pivot.x,pivot.y,pivot.z,cam.position,.096);
    cam.up.set(0,1,0);
    cam.lookAt(sight);
    cam.fov=lerp(cam.fov,first?66:fish?53:45,approach);
    cam.updateProjectionMatrix();
    return true;
  }
  return {get active(){return !!current;},get state(){return current;},playKey,strum,prompt,interact,leave,advance,turn,camera,refreshPicture};
}
