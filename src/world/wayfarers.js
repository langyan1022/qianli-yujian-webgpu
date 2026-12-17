import {pathsForTravelers,onTrack} from './wayfarer-path.js';
import {rightOfWay} from './road-priority.js';

const {sin,cos,PI,min,max,hypot,atan2}=Math;
const tau=PI*2;
const hooves=[0,PI,PI*.476,PI*1.476];
const baskets=[.741,-.741],body=[.972,-.624];
const ease=t=>t*t*(3-2*t);

const phrases={
  load:['脚夫','赶早挑的这一担，到了渡口还能搭上头班船。','要是箩筐晃起来，肩头可就吃不消了。'],
  island:['洲上人家','我从水边绕一圈，瞧瞧今儿谁家收的鱼多。','你留神脚下，背阴处的石头滑。'],
  road:['行路人','前头要是见了茶棚，替我占个靠窗的座吧。','走了大半日，才知道这山路拐了多少弯。'],
  bank:['江边乡人','顺着水声找路，走到岸头就看得见船。','这儿风小，晚些时候常有人放牛。'],
};

function talk(list,{position:[x,y,z],yaw},wave,preview){
  let found,dist=wave?5.793:3.976;
  for(const w of list){
    if(!w.route||w.isQuadruped||!w.group.visible)continue;
    const p=w.group.position;
    const dx=p.x-x,dz=p.z-z,d=hypot(dx,dz);
    if(d>dist||Math.abs(p.y-y)>1.335||dx*sin(yaw)-dz*cos(yaw)<d*.734)continue;
    found=w;
    dist=d;
  }
  if(!found)return;
  if(preview)return true;
  const p=found.group.position;
  const angle=atan2(x-p.x,z-p.z);
  const delta=angle-found.yaw;
  const look=min(1.172,max(-1.172,atan2(sin(delta),cos(delta))));
  const motion=wave&&!found.loaded?'wave-back':'porter-nod';
  found.group.userData.welcome={motion,look,elapsed:0,until:wave?2.458:3.861};
  const [name,first,next]=phrases[found.loaded?'load':found.center?'island':found.samples?'road':'bank'];
  if(wave)return name+(found.loaded?'扶稳扁担，向你点点头。':'停下脚步，朝你挥了挥手。');
  found.visits=(found.visits??0)+1;
  return name+'　「'+(found.visits%2?first:next)+'」';
}

function start(w){
  const route=w.route;
  if(!route){w.group.visible=false;return;}
  const {length,closed}=route;
  w.drift=0;
  w.yaw=null;
  w.dir=closed?1:w.samples?w.lane>0?1:-1:cos(w.phase)<0?-1:1;
  w.walkDist=w.walkDist??0;
  w.speed=w.speed??w.linearSpeed;
  w.distance=closed?length*(w.phase%tau)/tau:
    w.samples?length*w.index/(w.samples.length-1):
    1.14+(.5+.5*sin(w.phase))*(length-2.28);
}

// Slow before the end, pivot with short steps, then accelerate. The turn
// takes longer for a loaded carrier and longer still for a grazing ox.
function advance(w,dt){
  const {length,closed}=w.route;
  if(closed){
    w.distance=(w.distance+w.speed*dt)%length;
    return;
  }
  const time=w.isQuadruped?3.742:w.loaded?2.195:1.661;
  const end=w.isQuadruped?1.572:w.loaded?1.218:.557;
  if(w.turn){
    w.turn=min(1,w.turn+dt/time);
    if(w.turn===1){w.turn=0;w.dir=-w.dir;w.drift=0;}
    return;
  }
  const remain=w.dir>0?length-end-w.distance:w.distance-end;
  const gap=w.limit??Infinity;
  w.drift=min(w.speed,w.drift+dt*1.66,Math.sqrt(max(0,2.47*min(remain,gap))));
  if(gap<remain&&gap<=w.drift*dt+.001){
    w.distance+=w.dir*gap;
    w.drift=0;
  }else if(remain<=w.drift*dt+.001){
    w.distance=w.dir>0?length-end:end;
    w.turn=.001;
  }else w.distance+=w.dir*w.drift*dt;
}

function animate(w,dy,pace,dx){
  const {group,legs,arms,isQuadruped}=w;
  if(isQuadruped){
    // Sample the four hoof contacts instead of keeping a rigid horizontal
    // platform halfway through an incline.
    group.rotation.order='YXZ';
    group.rotation.x=-atan2(dy,1.1);
    group.rotation.z=atan2(dx,.49);
    const stride=w.walkDist*tau/1.549;
    for(let j=0;j<4;j++){
      const a=stride+hooves[j];
      legs[j].rotation.x=sin(a)*.232*pace;
      legs[j].position.y=(j<2?.86:.90)+max(0,cos(a))*.049*pace;
    }
  }else if(legs&&arms){
    // During streaming the local soft rig follows the same path and pace.
    const t=sin(w.walkDist*tau/1.21)*.328*pace;
    legs[0].rotation.x=t;
    legs[1].rotation.x=-t;
    arms[0].rotation.x=w.loaded?-.357:-t*.74;
    arms[1].rotation.x=t*.74;
  }
}

function contacts(w,query){
  const {x,y,z}=w.group.position;
  const r=w.isQuadruped?.524:.34;
  query.add(x,y,z,r);
  if(!(w.loaded||w.isQuadruped))return;
  const side=w.loaded?-.153:0;
  const s=sin(w.yaw),c=cos(w.yaw);
  for(const d of w.loaded?baskets:body){
    query.add(x+side*c+d*s,y,z-side*s+d*c,w.loaded?.289:.427,w.loaded?1.39:1.352);
  }
}

export function travelingParty(actors,ground,colliders,passing,surface=ground){
  // The sampled floor includes field crossings and footbridges. Never
  // borrow an upper deck whose doorstep cannot be reached from this lane.
  function floor(x,z){
    const base=ground(x,z);
    const y=surface(x,z,base+.389);
    return y-base>.389?NaN:y;
  }
  pathsForTravelers(actors,floor,colliders);
  const list=[...actors.river,...actors.shore,...actors.road];
  const p={},a={},b={};
  const foot=(x,z)=>surface(x,z,p.y);
  function pose(w,dt){
    const {route,distance,group}=w;
    onTrack(route,distance,p);
    onTrack(route,distance-.535,a);
    onTrack(route,distance+.535,b);
    const welcome=group.userData.welcome;
    let target=atan2(w.dir*(b.x-a.x),w.dir*(b.z-a.z))+(w.turn?PI*ease(w.turn):0);
    if(welcome){
      const k=ease(min(1,welcome.elapsed/.513,(welcome.until-welcome.elapsed)/.521));
      target+=welcome.look*k;
    }
    if(w.yaw===null)w.yaw=target;
    const diff=target-w.yaw;
    const turn=atan2(sin(diff),cos(diff))*min(1,dt*12.4);
    const rate=(w.loaded?2.53:3.156)*dt;
    w.yaw+=min(rate,max(-rate,turn));
    w.waiting=!!(w.turn||welcome);
    const move=passing.pass(w,p.x,p.y,p.z,w.yaw,w.loaded||w.isQuadruped);
    const {x,y,z}=move||p;
    const dist=hypot(group.position.x-x,group.position.z-z);
    const pace=dt>0?min(1,dist/(dt*w.speed)):0;
    if(dt>0)w.walkDist+=dist;
    group.position.set(x,y,z);
    group.rotation.y=w.yaw;
    let dy=0,dx=0;
    if(w.isQuadruped){
      const s=sin(w.yaw),c=cos(w.yaw);
      const front=foot(x+.52*s,z+.52*c),back=foot(x-.58*s,z-.58*c);
      const left=foot(x-.245*c,z+.245*s),right=foot(x+.245*c,z-.245*s);
      dy=front-back;
      dx=right-left;
      group.position.y=(front+back)*.5;
    }
    animate(w,dy,pace,dx);
  }
  for(const w of list){
    start(w);
    if(w.route)pose(w,0);
  }
  const traffic=rightOfWay(actors.road);
  function update(dt,eye){
    traffic();
    for(const w of list){
      if(!w.route)continue;
      const p=w.group.position;
      if(eye&&(p.x-eye.x)**2+(p.z-eye.z)**2>820**2)continue;
      const state=w.group.userData;
      if(state.welcome){
        state.welcome.elapsed+=dt;
        w.drift=0;
        if(state.welcome.elapsed>=state.welcome.until)state.welcome=null;
      }else advance(w,dt);
      pose(w,dt);
    }
  }
  function collectActors(query){
    for(const w of list)if(w.route&&w.group.visible)contacts(w,query);
  }
  return {list,update,collectActors,greet:(player,wave,preview)=>talk(list,player,wave,preview)};
}
