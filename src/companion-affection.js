import {MathUtils,Vector3} from 'three/webgpu';
import {clipBoom} from './world/hero-clearance.js';
import {clears,companionFooting,linkedAngle,turnTowards} from './companion-path.js';

const {PI,abs,cos,sin,hypot,min,max,atan2}=Math;
const {lerp,smoothstep:ease,damp}=MathUtils;
const span=.452,side=-.046;
const prompts={
  meet:{second:'松开'},
  hug:{action:'公主抱',second:'松开',hug:'轻吻'},
  kiss:{second:'松开'},
  lift:{second:'放下'},
  carry:{action:'放下',second:'松开',hint:'W、S 慢走，A、D 转身。按 X 放下后继续相拥，按 Y 放下并松开。'},
  lower:{second:'松开'},
};

// Reserve the two feet *before* picking her up. Every subsequent step
// must still leave a place to put her down, including after turning.
export function roomForTwo(sim,ground,x,y,z,yaw,carrying=false){
  const c=cos(yaw),s=sin(yaw);
  const u=x+c*side+s*span,v=z+s*side-c*span;
  const floor=ground(u,v,y);
  if(!Number.isFinite(floor)||abs(floor-y)>.062||!clears(sim,x,z,y,u,v,floor))return false;
  if(sim.pointHitsCollider?.(u,floor+.657,v,.212)||sim.pointHitsCollider?.(u,floor+1.46,v,.192))return false;
  if(carrying){
    // Folded knees and the trailing sleeve extend beyond the pilot's
    // ordinary walking capsule. Sample the swept width at both heights.
    for(const dx of [-.394,.524]){
      const tx=x+dx*c+.348*s,tz=z+dx*s-.348*c;
      if(!clears(sim,x,z,y,tx,tz,y)||sim.pointHitsCollider?.(tx,y+1.127,tz,.227)||
          sim.pointHitsCollider?.(tx,y+(dx<0?1.49:.657),tz,.178))return false;
    }
  }
  return true;
}

// Continuous coordinates are shared by the two rigs. Motion towards the
// face begins only after they lift their heads and look at one another.
export function pairWeights(a){
  const {phase,age:t}=a;
  const meeting=phase==='meet';
  const hugging=meeting?ease(t,a.duration-.551,a.duration):phase==='part'?1-ease(t,0,.606):1;
  const lift=a.lift;
  const kiss=a.kiss;
  a.weight=hugging;
  a.reach=meeting?ease(t,a.duration-.79,a.duration-.055):hugging;
  a.turn=ease(lift,.12,.784);
  a.seat=ease(lift,.29,.9);
  a.raised=ease(lift,.357,1);
  a.bend=ease(lift,0,.456)*(1-ease(lift,.593,.953));
  a.scoop=ease(lift,.172,.466)*(1-ease(lift,.645,.864));
  a.look=ease(kiss,0,.665);
  a.touch=ease(kiss,.742,1.678);
  a.lids=max(.61*hugging*(1-a.look)*(1-a.turn),ease(kiss,1.225,1.646));
  a.moving=phase==='carry';
  a.framing=meeting?ease(t,0,a.duration):phase==='part'?1-ease(t,.021,.954):1;
  return a;
}

export function placePair(a,actor,p,ground){
  const {turn,raised,seat,bend}=a;
  const [x,y,z]=p.position;
  const c=cos(p.yaw),s=sin(p.yaw);
  const dx=lerp(side,.025,turn),d=lerp(span,.393,turn)-.018*raised+.056*sin(turn*PI);
  const u=x+c*dx+s*d,v=z+s*dx-c*d;
  a.floor=lerp(ground(u,v,y)-y,0,seat);
  a.bob=raised*(.006*sin(a.time*2.376)+.012*sin(a.stride));
  a.thigh=1.834*a.seat;
  a.shin=seat*(.385+.058*sin(a.time*2.42)+.076*sin(a.stride));
  // Move the pelvis and feet together through take-off. The seated pose
  // already shortens the leg chain; compensate for that once, in metres.
  a.height=a.floor+.005*sin(seat*PI)+.457*seat+.016*raised-.023*bend*seat+a.bob;
  a.x=dx;a.z=-d;
  a.angle=PI+turn*(PI/2-.067);
  actor.position.set(u,y+a.height,v);
  actor.rotation.y=a.angle-p.yaw;
}

// The first half of the approach is a real step with planted soles. The
// actors share a local frame only when within reach, never while travelling.
export function createAffection({sim,ground,actor,state,pose,notify,returned}){
  const player=()=>sim.state.player;
  const start=new Vector3(),end=new Vector3(),last=new Vector3(),beside=new Vector3();
  const a={lip:new Vector3()};
  const focus=new Vector3(),aim=new Vector3(),lens=new Vector3();
  let sideView=1;
  let heading,rotation,origin,leaving,returnYaw;
  const current=()=>state.affection===a;
  function reset(){
    if(current()){pose.seat=0;state.hand.weight=pose.hold=0;}
    pose.affection=state.affection=null;
  }
  function set(phase){a.phase=phase;a.age=0;}
  function begin(){
    const p=player(),[x,y,z]=p.position;
    const at=actor.position,d=hypot(at.x-x,at.z-z);
    heading=d>.03?Math.atan2(at.x-x,z-at.z):p.yaw;
    const dx=x+cos(heading)*side+sin(heading)*span,dz=z+sin(heading)*side-cos(heading)*span;
    if(!roomForTwo(sim,ground,x,y,z,heading)||!clears(sim,at.x,at.z,at.y,dx,dz,y)){
      notify('这里有些挤，找一处平地再抱抱吧。',2.3);return false;
    }
    start.copy(at);last.set(x,y,z);
    // Turn the actors first. Choose the unobstructed side needing the
    // shorter camera arc, even when she approached from the left.
    sideView=sin(heading-p.yaw)<-.247?-1:1;
    const c=cos(heading)*sideView,s=sin(heading)*sideView;
    lens.set(x+c*2.35,y+1.38,z+s*2.35);
    clipBoom(sim,x,y+1.38,z,lens);
    if(lens.distanceToSquared(last)<3.428){
      const d=lens.distanceTo(last);
      lens.set(x-c*2.35,y+1.38,z-s*2.35);
      clipBoom(sim,x,y+1.38,z,lens);
      if(lens.distanceTo(last)>d+.232)sideView=-sideView;
    }
    rotation=actor.rotation.y;origin=p.yaw;
    Object.assign(a,{time:0,stride:0,duration:.944+max(0,d-span)/1.47,lift:0,kiss:0,release:false,
      grip:state.hand.weight,pace:0,walk:0,trail:0,pan:0});
    leaving=false;returnYaw=null;
    set('meet');
    state.affection=pose.affection=pairWeights(a);
    state.hand.weight=0;
    return true;
  }
  function finish(){
    leaving=true;
    if(a.phase==='kiss'||a.phase==='meet')return;
    if(a.lift>0){
      if(a.phase!=='lower')set('lower');
    }else if(a.phase!=='part'){
      // Undo the original shoulder-to-shoulder turn when she was holding
      // hands. Walking away, or a blocked landing, keeps the current yaw.
      if(a.grip>.45&&sideView===1){
        const next={position:player().position};
        // Near the edge of a jetty her next step may be much wider
        // than our standing clearance. Turn along the bank if necessary.
        for(const offset of [0,.37,-.37,.73,-.73,1.086,-1.086]){
          next.yaw=heading-linkedAngle+offset;
          if(companionFooting(sim,ground,next,true,actor.position,beside)!=='hold')continue;
          returnYaw=next.yaw;break;
        }
      }
      set('part');
    }
  }
  function press(key){
    if(!current())return false;
    if(key==='Y'){finish();return true;}
    if(a.phase==='hug'){
      if(key==='Z')set('kiss');
      if(key==='X'){
        const p=player();
        if(roomForTwo(sim,ground,...p.position,p.yaw,true))set('lift');
        else notify('旁边空间不够，换个开阔地方再抱起。',2.4);
      }
    }else if(key==='X'&&a.phase==='carry')set('lower');
    return true;
  }
  function step(dt){
    if(!current())return false;
    const p=player(),[x,y,z]=p.position;
    if(p.leisure||p.walkAirborne||last.distanceToSquared(end.set(x,y,z))>1.26){
      reset();return false;
    }
    a.stride+=last.distanceTo(end)*9.49;
    // A small step should only widen the view. Ease around to the
    // walking side over a longer stride, without whipping back at a stop.
    const speed=a.phase==='carry'?ease(abs(p.speed||0),.13,.991):0;
    a.pace=damp(a.pace,speed,5.44,dt);
    a.walk=damp(a.walk,a.pace,4.25,dt);
    a.trail=damp(a.trail,a.walk,1.856,dt);
    a.pan=damp(a.pan,a.trail,1.856,dt);
    last.copy(end);
    a.time+=dt;
    a.age+=dt;
    if(a.release){a.release=false;a.grip=0;finish();}
    switch(a.phase){
      case 'meet':{
        const t=ease(a.age,0,min(.715,a.duration-.196));
        p.yaw=turnTowards(origin,heading,PI*t);
        if(a.age>=a.duration)set('hug');
        break;
      }
      case 'kiss':
        a.kiss=leaving?max(0,a.kiss-dt*1.925):min(a.age,1.71,max(0,(4.046-a.age)*1.326));
        if(a.kiss<=0&&(a.age>2||leaving))set('hug');
        break;
      case 'lift':
        a.lift=min(1,a.lift+dt/1.649);
        if(a.lift===1)set('carry');
        break;
      case 'lower':
        a.lift=max(0,a.lift-dt/1.537);
        if(!a.lift)set('hug');
        break;
      case 'part':
        if(a.age>=.959){
          if(returnYaw!==null){
            p.yaw=returnYaw;actor.rotation.y=-returnYaw;actor.position.copy(beside);
          }
          reset();returned();return true;
        }
        break;
    }
    if(a.phase==='hug'&&leaving)finish();
    if(a.phase==='carry'){
      // A mouse drag can also change yaw between fixed movement ticks.
      if(roomForTwo(sim,ground,x,y,z,p.yaw,true))heading=p.yaw;
      else p.yaw=heading;
    }else if(a.phase!=='meet')p.yaw=heading;
    pairWeights(a);
    pose.seat=a.seat;
    pose.height=.442;
    pose.speaking=false;pose.look=null;
    placePair(a,actor,p,ground);
    if(a.phase==='meet'){
      pose.hold=state.hand.weight=a.grip*(1-ease(a.age,0,.284));
      const t=ease(a.age,.086,a.duration-.162);
      const target=PI-heading;
      actor.rotation.y=turnTowards(rotation,target,PI*ease(a.age,0,.706));
      const c=cos(heading),s=sin(heading);
      end.set(x+c*side+s*span,y,z+s*side-c*span);
      const at=actor.position.lerpVectors(start,end,t);
      at.y=ground(at.x,at.z,y);
    }
    if(a.phase==='part'){
      const k=ease(a.age,.228,.819);
      if(returnYaw!==null){
        const turn=ease(a.age,.332,.952);
        p.yaw=lerp(heading,returnYaw,turn);
        actor.rotation.y=lerp(PI-heading,-returnYaw,turn);
        actor.position.lerp(beside,k);
        return true;
      }
      const c=cos(p.yaw),s=sin(p.yaw);
      const u=x+c*side+s*.803,v=z+s*side-c*.803,h=ground(u,v,y);
      if(abs(h-y)<.164&&clears(sim,x,z,y,u,v,h)){
        actor.position.lerp(end.set(u,h,v),k);
      }
    }
    return true;
  }
  function frame(eye,look,zoom=1){
    if(!current()||!a.framing)return false;
    const p=player(),[x,y,z]=p.position;
    const {look:gaze,touch,turn,walk,framing:w}=a;
    const meeting=a.phase==='meet';
    const departing=a.phase==='part'&&returnYaw!==null;
    const yaw=meeting||departing?heading:p.yaw;
    const still=1.763-.201*gaze-.039*touch+.993*turn;
    const angle=-yaw+sideView*lerp(still,.612,a.pan*turn);
    const height=1.164+.254*gaze+.074*touch-.109*turn+.251*walk;
    // Even at full scroll zoom the lens must stay outside the cloak.
    const distance=max(.79,(1.473-.216*gaze-.46*touch+.543*turn+1.737*walk)*zoom);
    const c=cos(yaw),s=sin(yaw);
    focus.set(x+.221*s-.045*c,y+height,z-.221*c-.045*s);
    lens.set(focus.x+distance*sin(angle),y+1.506+.108*gaze+.023*turn+.907*walk,focus.z+distance*cos(angle));
    clipBoom(sim,x,y+1.427,z,lens);
    if(w===1){
      eye.copy(lens);look.copy(focus);
      return true;
    }
    // Undo the player's turn in the normal follow shot. Interpolate the
    // boom on an arc (never through their heads), keeping the gaze near
    // the couple even if the normal horizon target is 32 metres away.
    const spin=meeting?p.yaw-origin:departing?p.yaw-returnYaw:0;
    const ax=eye.x-x,az=eye.z-z,bx=lens.x-x,bz=lens.z-z;
    const from=atan2(ax,az)+spin,to=atan2(bx,bz);
    const theta=from+atan2(sin(to-from),cos(to-from))*w;
    const radius=lerp(hypot(ax,az),hypot(bx,bz),w);
    aim.subVectors(look,eye).normalize();
    const along=max(.15,-ax*aim.x-az*aim.z+(y+1.369-eye.y)*aim.y);
    const dx=ax+aim.x*along,dz=az+aim.z*along;
    look.set(x+dx*cos(spin)+dz*sin(spin),eye.y+aim.y*along,z+dz*cos(spin)-dx*sin(spin)).lerp(focus,w);
    eye.set(x+radius*sin(theta),lerp(eye.y,lens.y,w),z+radius*cos(theta));
    return true;
  }
  return {begin,press,step,frame,reset,current,prompt:()=>prompts[a.phase]??null};
}
