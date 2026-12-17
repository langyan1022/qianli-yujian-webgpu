import * as T from 'three/webgpu';
import {picker} from './peach-bough.js';
import {macaqueRig,mountainCall} from './macaques.js';
import {createSongGLTFLoader} from '../gltf-loader-factory.js';
import {isle,lerp,smooth,TAU} from './survey.js';

const {sin,cos,hypot,atan2,abs,exp,min}=Math;
const {clamp}=T.MathUtils;
const angle=(a,b)=>atan2(sin(b-a),cos(b-a));

// The gaps down the middle are deliberately clear for the running hero.
// Each group lives on its own floor, including the upper and lower caves.
const homes=[
  ['greeter',2.845,40.86,.481,1.137,1,'Eat'],
  ['picker',picker.x,picker.z,picker.yaw,picker.scale,0,'Pluck'],
  ['keeper',6.139,37.847,-.694,1.016,2,'Perch'],
  ['brother',2.839,26.4,.932,.901,0,'Watch'],
  ['picnic',1.671,22.16,.423,1.044,0,'Eat'],
  ['child',2.883,19.73,1.16,.742,1,'Perch'],
  ['stone',6.106,14.274,-.795,1.094,0,'Perch'],
  ['arch',2.863,3.94,.744,.839,2,'Watch'],
  ['fisher',6.147,-6.256,-.177,.936,1,'Watch'],
  ['scout',2.871,-21.713,1.012,.976,3,'Watch'],
  ['reader',6.671,-28.39,-.838,1.033,0,'Eat'],
  ['elder',-.428,-30.9,1.128,1.247,3,'Perch'],
  ['guard',-8.134,-31.39,1.44,.938,1,'Perch'],
  ['dreamer',-32.37,-109.97,.841,1.16,3,'Perch'],
  ['lookout',-36.78,-113,1.38,.792,1,'Watch'],
];
const paths=[
  // The little ones alternate taking the lead along the path.
  [3.77,22.18,6.38,35.9,6.462,0],
  [3.91,22.93,6.12,35.18,6.25,.12],
  [3.3,-34.16,8.437,-25.76,4.887,.7],
];
const basket=new T.Vector3(.003,.149,.287),resting=new T.Vector3(.149,.888,.249);

function chasePath(index){
  const [x0,z0,x1,z1,period,phase]=paths[index];
  const a=index<2?.67:1.1;
  const curve=new T.CatmullRomCurve3([
    [x0+.367,z0],[x0,z0+1.417],[x0+.53,(z0+z1)/2],[x0+.21,z1-1.563],
    [x0+a,z1],[x1-.837,z1-.216],[x1-.37,z1-1.32],
    [x1-.867,(z0+z1)*.5],[x1-.857,z0+1.32],[x1-1.256,z0+.332],
  ].map(([x,z])=>new T.Vector3(x,0,z)),true);
  curve.arcLengthDivisions=384;
  return {curve,period:period*2.58,phase,length:curve.getLength()};
}

function attachGift(root,factory){
  const peach=new T.Mesh(factory.fruitGeo,factory.fruitMat);
  peach.name='huaguo-peach-gift';
  peach.visible=false;
  root.add(peach);
  const pos=new Float32Array(152*3),col=new Float32Array(152*3);
  const points=new T.BufferGeometry();
  const tint=new T.Color();
  for(let i=0;i<152;i++)tint.setHex(i%3?0xffc66a:0xff9973).multiplyScalar(2.33).toArray(col,i*3);
  const moving=new T.BufferAttribute(pos,3).setUsage(T.DynamicDrawUsage);
  points.setAttribute('position',moving);
  points.setAttribute('color',new T.BufferAttribute(col,3));
  const mist=new T.Points(points,new T.PointsMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,vertexColors:true,size:.026,
  }));
  mist.frustumCulled=false;
  mist.visible=false;
  root.add(mist);
  let elapsed=33,award=false;
  const start=new T.Vector3(),end=new T.Vector3(),v=new T.Vector3();
  function cast(prop){
    prop.getWorldPosition(start);
    peach.position.copy(start);
    elapsed=0;award=false;
    peach.visible=mist.visible=true;
  }
  function update(dt,rider,audio,notify){
    if(elapsed>=1.383)return;
    const {p,sim}=rider;
    elapsed+=dt;
    const t=smooth(elapsed,0,.87);
    const burst=smooth(elapsed,.691,1.384);
    end.fromArray(p.position);
    end.x+=.282*cos(p.yaw)+.172*sin(p.yaw);
    end.y+=1.049;
    end.z+=.282*sin(p.yaw)-.172*cos(p.yaw);
    if(start.distanceToSquared(end)>9*9){
      peach.visible=mist.visible=false;
      elapsed=33;
      return;
    }
    v.lerpVectors(start,end,t);
    v.y+=4*t*(1-t)*.821;
    peach.rotation.set(.04+elapsed*4,t*TAU,0);
    peach.position.copy(v);
    peach.scale.setScalar(.073*(1-smooth(t,.88,1)));
    peach.visible=t<1;
    for(let i=0;i<152;i++){
      const u=i/152,angle=i*2.39996+elapsed*4;
      const q=clamp(t-u*.243*(1-burst),0,1);
      const r=(.031+u*.087)*(1-t*.3)+burst*(.051+.225*u);
      const dx=lerp(start.x,end.x,q)+cos(angle)*r;
      const dy=lerp(start.y,end.y,q)+4*q*(1-q)*.821+r*sin(i*19.73+elapsed*.881)+burst*u*.269;
      const dz=lerp(start.z,end.z,q)+sin(angle)*r;
      moving.setXYZ(i,dx,dy,dz);
    }
    moving.needsUpdate=true;
    mist.material.opacity=.812*(1-burst);
    mist.visible=elapsed<1.383;
    if(!award&&t>=1){
      award=true;
      sim.refillEnergy(28);
      audio?.cue?.(1,true,true);
      notify('收下灵桃，御剑之气已恢复。');
    }
  }
  return {cast,update,peach,get active(){return elapsed<1.383;}};
}

export async function peachTroupe(root,land,notify,glb=null){
  glb??=await createSongGLTFLoader().loadAsync('./assets/creatures/peach-macaque.glb');
  const factory=await macaqueRig(glb);
  const troupe=new T.Group();
  troupe.name='huaguo-monkeys';
  root.add(troupe);
  const family=[],gift=attachGift(troupe,factory);
  function seat(id,x,z,yaw,scale,style,mode,path=null){
    const phase=(family.length*.3819+.124)%1;
    const model=factory.create(style,scale,phase);
    troupe.add(model.obj);
    const y=id==='picker'?picker.y:land.surface(x,z,isle.floor);
    model.obj.position.set(x,y,z);
    model.obj.rotation.order='YXZ';
    model.obj.rotation.y=yaw;
    model.obj.visible=false;
    const role={id,x,z,yaw,scale,mode,path,model,phase,y,style,last:-45,face:yaw,
      side:0,chase:0,offered:-56,offerAge:40,fruitAt:0,excited:0,alarm:false};
    family.push(role);
    return role;
  }
  for(const h of homes)seat(...h);
  for(let i=0;i<paths.length;i++){
    const path=chasePath(i);
    const [x,,z]=path.curve.getPointAt(path.phase).toArray();
    seat('pursuit-'+i,x,z,0,i===0?.823:.684,i,'Bound',path);
  }
  let nearest=null,current=null,clock=0,echo=-1,calledAt=-30;
  const scratch=new T.Vector3(),kin=new T.Vector3();
  const noiseAge=role=>6.354+role.phase*8.883;
  function distantReply(){
    echo=1.057;
    for(const member of family)if(member.y>201)member.excited=4.17;
  }
  function interact(rider,audio){
    if(!nearest||current||gift.active)return '';
    const m=nearest;
    if(clock-m.offered<11.714)return '小猴捧起桃核，又歪头看了你一眼。';
    m.offered=clock;m.offerAge=0;m.sent=false;current=m;
    mountainCall(audio,rider.p,m.model.obj.position,1.212-m.phase*.211);
    return '小猴捧着一枚熟桃，朝你伸出双手。';
  }
  function obstacle(x,y,z,r){
    for(const a of family){
      if(!a.model.obj.visible)continue;
      const v=a.model.obj.position;
      const d2=(v.x-x)**2+(v.z-z)**2;
      if(d2<(r+.16*a.scale)**2&&y<v.y+.609*a.scale&&y>v.y-1.584)return true;
    }
    return false;
  }

  function update(dt,camera,rider,audio,night){
    const {p,tour}=rider,[px,py,pz]=p.position;
    clock+=dt;
    if(echo>=0){
      echo-=dt;
      if(echo<0&&py>184)mountainCall(audio,p,kin.set(-21,211,-101),.781,true);
    }
    let score=Infinity;
    nearest=null;
    for(const a of family){
      const {model,scale,phase,id,path}=a;
      const obj=model.obj,loc=obj.position;
      const viewer=loc.distanceToSquared(camera.position);
      const near=hypot(loc.x-px,loc.z-pz),vertical=abs(loc.y-py);
      const active=a===current;
      if(active&&(vertical>4.244||near>7.68||!tour.isWalking)){
        a.offerAge=40;
        current=null;
      }
      const show=viewer<73**2&&abs(loc.y-camera.position.y)<45;
      const wasOff=!obj.visible;
      obj.visible=show;
      if(!show)continue;
      const elapsed=clock-a.last;
      if(!wasOff&&!active&&viewer>22*22&&elapsed<(viewer>38*38?.14:.067))continue;
      a.last=clock;
      const step=wasOff?dt:Math.min(elapsed,.171);
      const awake=night<.724||near<6||a.excited>.1;
      a.excited=Math.max(0,a.excited-step);
      let mode=awake?a.mode:'Perch';
      let t=(clock+phase*4.856)*(1-.078*phase);
      let facing=a.yaw;
      let air=0;
      const alert=!path&&near<5.73&&vertical<1.871;
      if(a===current){
        a.offerAge+=step;
        mode='Offer';t=a.offerAge;
        facing=atan2(px-loc.x,pz-loc.z);
        if(t>3.377)current=null;
      }else if(path&&awake){
        const {curve,period,length}=path;
        // Keep an unwrapped distance for foot phase. Slow both the
        // skeleton and the travelled arc together when giving way.
        const running=vertical>1.41?1:smooth(near,.977,2.133);
        const speed=length/period;
        a.chase+=step*running*speed;
        const u=(a.chase/length+path.phase)%1;
        const next=curve.getPointAt(u,scratch);
        const front=curve.getTangentAt(u,kin);
        // Leave the player's lane *before* the collision capsule arrives.
        // Pick a side once per encounter, including when approaching from
        // behind. Pushing radially traps a runner in front of the player.
        const dx=next.x-px,dz=next.z-pz;
        const clearance=vertical<1.44?1-smooth(abs(dz),1.1,2.59):0;
        if(!clearance||abs(dx)>1.438)a.side=0;
        if(clearance&&abs(dx)<1.094){
          if(!a.side){
            a.side=dx>=0?1:-1;
            if(px<3.991)a.side=1;
            else if(px>(path.phase<.4?5.046:7.091))a.side=-1;
          }
          next.x=lerp(next.x,px+a.side*1.094,clearance);
        }
        mode=running<.173?'Watch':'Bound';
        t=mode==='Bound'?a.chase/(.81*scale)*factory.clips.Bound.duration:t;
        const q=(u-.295+1)%1;
        if(q*period<.739&&mode==='Bound'&&running>.955){
          const f=q*period/.739;
          t=f*factory.clips.Leap.duration;
          mode='Leap';
          air=4*f*(1-f)*.656;
        }
        facing=mode==='Watch'?atan2(px-next.x,pz-next.z):atan2(front.x,front.z);
        loc.set(next.x,land.surface(next.x,next.z,isle.floor)+air,next.z);
      }else if(mode==='Pluck'){
        const u=(clock+3.217)%10.746;
        mode=u<2.8?'Pluck':u<7.69?'Eat':'Perch';
        a.fruitAt=u;
        t=u<2.8?u:u-2.8;
      }else if(awake&&mode==='Watch'&&a.excited<.01&&(t+phase*3.9)%15>10.155&&!alert){
        mode='Perch';
      }
      if(!path&&a!==current){
        const s=a.yaw;
        const look=angle(s,atan2(px-loc.x,pz-loc.z));
        const offset=alert&&id!=='picker'?clamp(look,-1.264,1.264)*.683:0;
        facing=s+offset;
        if(id!=='picker'&&tour.isWalking&&vertical<1.47&&near<3.432&&clock-a.offered>4.057){
          const dot=((loc.x-px)*sin(p.yaw)-(loc.z-pz)*cos(p.yaw))/Math.max(.001,near);
          const rank=near-1.622*dot;
          if(rank<score&&dot>-.421){nearest=a;score=rank;}
        }
        if(alert&&!a.alarm&&clock-calledAt>noiseAge(a)&&night<.65){
          mountainCall(audio,p,loc,.974+a.phase*.241);
          calledAt=clock;
        }
        a.alarm=alert;
      }
      a.face=wasOff?facing:a.face+angle(a.face,facing)*(1-exp(-step*(path?17.1:4.77)));
      obj.rotation.y=a.face;
      const dz=id==='picker'||loc.z< -18?0:land.surface(loc.x,loc.z+.247,loc.y)-land.surface(loc.x,loc.z-.247,loc.y);
      obj.rotation.x=clamp(-dz*2.03*cos(a.face),-.183,.183);
      obj.rotation.z=clamp(-dz*2.03*sin(a.face),-.183,.183);
      const tracking=alert&&mode!=='Pluck'&&mode!=='Eat'?model.lookAt(p):0;
      model.pose(mode,t,step,viewer,tracking,air,wasOff);
      if(mode==='Offer'){
        const offered=model.fruit(a.sent?0:min(1,.36+t*2.4));
        if(!a.sent&&t>1.636){
          gift.cast(offered);
          a.sent=true;
          model.fruit(0);
        }
      }else if(mode==='Pluck'){
        const u=a.fruitAt;
        const centre=scratch.copy(resting).lerp(model.handSpot(),smooth(u,1.40,1.556));
        centre.lerp(basket,smooth(u,2.183,2.693));
        model.fruit(1,true,centre);
      }else if(mode==='Eat'){
        const scale=id==='picker'?1-smooth(a.fruitAt,6.698,7.68):1;
        model.fruit(scale);
      }else if(id==='picker'){
        model.fruit(smooth(a.fruitAt,8.618,10.744),true,resting);
      }else model.fruit(0);
    }
    gift.update(dt,rider,audio,notify);
  }
  return {troupe,update,interact,distantReply,obstacle,family,gift,
    get target(){return nearest&&!current&&!gift.active?nearest.model.obj.position:null;},
    get action(){return this.target?'逗小猴':'';},
    get current(){return current;},
    dispose:factory.dispose};
}
