import * as T from 'three/webgpu';
import { createSongGLTFLoader } from '../gltf-loader-factory.js';
import { dressSpirit } from '../tsl/lizhu-gown.js';
import { resetGreeting } from '../hero-gesture.js';
import { precompileObjectAsync } from '../tsl/webgpu-core.js';
import { manifestation } from '../tsl/lizhu-apparition.js';
import { loadFabrics,releaseFabrics } from '../tsl/lizhu-textiles.js';
import { lizhu } from './lizhu-plan.js';
import { spiritLight } from './lizhu-glimmer.js';
import { home,traveller,immortal,stageYaw,canMeet,bindTraveller,frameMeeting,words,chimes,meetingLength,streamMix } from './lizhu-score.js';

const {sin,cos,atan2,exp}=Math;
const shortAngle=(a,b)=>atan2(sin(b-a),cos(b-a));
const {smoothstep:sm}=T.MathUtils;

function captions(signal,interact,skip){
  const prompt=document.createElement('button');
  prompt.type='button';
  prompt.className='lizhu-ask';
  prompt.innerHTML='<kbd>X</kbd><span>与剑仙子听溪</span>';
  prompt.hidden=true;
  prompt.addEventListener('click',interact,{signal});
  const panel=document.createElement('section');
  panel.className='lizhu-cinema';
  panel.ariaLabel='廊桥听剑';
  panel.hidden=true;
  panel.innerHTML='<button type="button" aria-label="跳过廊桥对话">跳过 <kbd>Esc</kbd></button>'+
    '<p aria-live="polite"><b></b><span></span></p><i></i>';
  panel.querySelector('button').addEventListener('click',skip,{signal});
  const text=panel.querySelector('p'),speaker=text.firstChild,phrase=text.lastChild,veil=panel.lastChild;
  document.body.append(prompt,panel);
  signal.addEventListener('abort',()=>{prompt.remove();panel.remove();document.body.classList.remove('lizhu-story');},{once:true});
  let line=null;
  function open(){
    document.body.classList.add('lizhu-story');
    prompt.hidden=true;
    panel.hidden=false;
    text.style.opacity='0';veil.style.opacity='1';
  }
  function reveal(t){
    const next=words.find(([a,b])=>t>=a&&t<b);
    if(line!==next){
      line=next;
      speaker.textContent=next?.[2]||'';
      phrase.textContent=next?.[3]||'';
    }
    text.style.opacity=line?String(sm(t,line[0],line[0]+.191)*(1-sm(t,line[1]-.193,line[1]))):'0';
    veil.style.opacity=String(1-sm(t,.029,.282)+sm(t,meetingLength-.383,meetingLength));
  }
  function close(){
    document.body.classList.remove('lizhu-story');
    panel.hidden=true;
  }
  return {prompt,open,reveal,close};
}

// The private GLB has embedded images, including maps referenced by TSL
// nodes after their glTF materials have been replaced. Track them before
// dressing so leaving the glen also releases the skin, iris and hair.
function ownVisitor(root){
  const inputs=new Set();
  root.traverse(obj=>{
    if(!obj.isSkinnedMesh)return;
    for(const value of Object.values(obj.material))if(value?.isTexture)inputs.add(value);
  });
  return ()=>{
    const resources=new Set();
    root.traverse(obj=>{
      if(!obj.isSkinnedMesh)return;
      resources.add(obj.geometry);
      resources.add(obj.material);
      resources.add(obj.skeleton);
    });
    for(const resource of resources)resource.dispose();
    for(const map of inputs){
      map.dispose();
      map.image?.close?.();
    }
    root.removeFromParent();
  };
}

async function loadVisitor(signal){
  const path=new URL('./assets/humans/lizhu-immortal.glb',document.baseURI);
  const response=await fetch(path,{signal});
  if(!response.ok)throw new Error('Lizhu model '+response.status);
  const bytes=await response.arrayBuffer();
  signal.throwIfAborted();
  return createSongGLTFLoader().parseAsync(bytes,new URL('./',path).href);
}

function visitor(glb,fabric){
  const root=glb.scene,gown=dressSpirit(root,fabric);
  root.name='lizhu-sword-immortal';
  const mixer=new T.AnimationMixer(root);
  function action(name){
    const clip=T.AnimationClip.findByName(glb.animations,name);
    if(!clip)throw new Error('Missing bridge clip '+name);
    return mixer.clipAction(clip);
  }
  const idle=action('Listen'),scene=action('Resonance');
  const palm=new T.Vector3();
  const wrist=root.getObjectByName('Wrist_R');
  const finger=root.getObjectByName('MiddleFinger1_R');
  const tip=new T.Vector3();
  if(!wrist||!finger)throw new Error('Missing original G hand');
  let yaw=home.yaw,detail=-1;
  function showDetail(d2){
    const next=d2<8.8**2?2:d2<18.9**2?1:0;
    if(detail===next)return;
    detail=next;
    for(const [id,obj] of gown.parts){
      switch(id){
        case 'Tear':case 'TearLine':case 'Cornea':case 'Teeth':case 'SilverThreads':case 'BrowSign':
          obj.visible=next===2;break;
        case 'Lashes':case 'Brows':case 'GiltEmbroidery':case 'JadeRice':case 'Silver':case 'Moonstone':
          obj.visible=next>0;break;
        default:obj.visible=true;
      }
      obj.castShadow=obj.receiveShadow=false;
    }
  }
  function reset(){
    scene.stop();
    idle.reset().play();
    root.position.set(home.x,home.y,home.z);
    root.rotation.y=yaw;
    mixer.update(0);
  }
  function perform(){
    idle.stop();
    scene.reset().play();
    root.position.fromArray(immortal);
    root.rotation.y=-stageYaw;
    showDetail(0);
  }
  function update(dt,p,dist,t){
    if(t<0){
      const x=p.position[0]-home.x,z=p.position[2]-home.z;
      const nearby=Math.abs(p.position[1]-home.y)<1.443&&x*x+z*z<33.91;
      const to=nearby?atan2(x,z):home.yaw;
      yaw+=shortAngle(yaw,to)*(1-exp(-dt*3.541));
      root.rotation.y=yaw;
      mixer.update(dt);
      showDetail(dist);
      return;
    }
    // During the first few beats she turns from the stream towards the visitor.
    root.rotation.y=-stageYaw+.684*(1-sm(t,.419,1.651))+.227*sm(t,13.017,14.788);
    mixer.setTime(t);
    wrist.getWorldPosition(palm);
    finger.getWorldPosition(tip);
    palm.lerp(tip,.838);
    palm.y+=.09+.026*sin(t*3.142);
  }
  reset();
  showDetail(0);
  return {root,gown,mixer,palm,reset,perform,update};
}

export function createBridgeMeeting({scene,camera,renderer,player,hero,bridge,audio,signal,notify,release,snap,allowed}){
  const group=new T.Group();
  group.name='lizhu-resonance';
  group.visible=false;
  scene.add(group);
  const anchor=new T.Vector3(home.x,home.y,home.z);
  const overlay=captions(signal,interact,skip);
  let actor,spirit,show,light,request,failedAt=-Infinity,shot=-1,waiting=false,completed=false;
  let clock=0,idleTime=0;
  const {prompt}=overlay;

  // Separate arrival and departure radii keep the cast warm for a walk
  // along the river. A teleport or a long flight gives the memory back.
  function depart(){
    if(show)skip();
    request?.load.abort();
    request=null;
    prompt.hidden=true;
    waiting=false;
    group.visible=false;
    idleTime=0;
    spirit?.dispose();
    spirit=null;
    if(actor){
      actor.mixer.stopAllAction();
      actor.mixer.uncacheRoot(actor.root);
      releaseFabrics(actor.gown.roll);
      actor.dispose();
      actor=null;
    }
  }

  function prepare(){
    if(request)return request.ready;
    if(actor||clock-failedAt<6||signal.aborted)return;
    const load=new AbortController();
    request={load,ready:build(load)};
    return request.ready;
  }

  async function build(load){
    let fabric,dispose,reflection;
    try{
      const textiles=loadFabrics(renderer,load.signal).then(m=>{fabric=m;});
      const loading=loadVisitor(load.signal).then(glb=>{
        dispose=ownVisitor(glb.scene);
        return glb;
      });
      const [result,maps]=await Promise.allSettled([loading,textiles]);
      if(load.signal.aborted)return;
      if(result.status==='rejected')throw result.reason;
      if(maps.status==='rejected')throw maps.reason;
      const guest=visitor(result.value,fabric);
      light??=spiritLight(group);
      reflection=manifestation({scene,camera,renderer,root:guest.root,parent:group});
      try{
        await reflection.prepare();
        if(load.signal.aborted)return;
        await precompileObjectAsync(group);
      }catch(error){
        if(!load.signal.aborted)console.warn('Lizhu will finish preparing on first draw',error);
      }
      if(load.signal.aborted)return;
      spirit=reflection;
      reflection=null;
      actor={...guest,dispose};
      dispose=fabric=null;
    }catch(error){
      if(load.signal.aborted)return;
      failedAt=clock;
      if(waiting)notify('溪声渐远，稍后再来桥上听剑。',2.71);
      waiting=false;
      console.warn('Lizhu cast unavailable',error);
    }finally{
      reflection?.dispose();
      dispose?.();
      releaseFabrics(fabric);
      if(request?.load===load)request=null;
    }
  }
  function open(){
    const partner=bindTraveller(hero);
    if(!partner)return false;
    resetGreeting(hero);
    release();
    show={partner,age:0,cue:0,
      pos:player.position.slice(),yaw:player.yaw,pitch:player.pitch,bank:player.bank,
      fov:camera.fov,company:bridge.company.root.visible};
    player.position.splice(0,3,...traveller);
    player.yaw=stageYaw;player.pitch=0;player.bank=0;player.speed=0;
    player.velocity.fill(0);
    actor.perform();
    overlay.open();
    audio.unlock();
    waiting=false;
    return true;
  }
  function interact(){
    if(show||!allowed()||!canMeet(player))return false;
    if(!actor)prepare();
    if(actor&&open())return true;
    waiting=!!request||!!actor;
    notify(waiting?'桥下有微光，且听片刻。':'山雾深了，稍后再试。',1.69);
    return true;
  }
  function finish(ended){
    if(!show)return;
    const restore=show;
    show=null;
    shot=-1;
    if(ended)completed=true;
    player.position.splice(0,3,...restore.pos);
    player.yaw=restore.yaw;player.pitch=restore.pitch;player.bank=restore.bank;
    player.speed=0;
    player.velocity.fill(0);
    camera.fov=restore.fov;
    camera.updateProjectionMatrix();
    bridge.company.root.visible=restore.company;
    actor.reset();
    actor.gown.pulse.value=0;
    light.paint(clock,anchor,-1);
    overlay.close();
    release();
    snap();
  }
  function skip(){finish(false);}
  signal.addEventListener('abort',()=>{
    depart();
    group.removeFromParent();
  },{once:true});
  function advance(dt,playing){
    clock+=dt;
    if(show){
      if(!playing){skip();return;}
      const t=show.age+=dt;
      if(t>=meetingLength){finish(true);return;}
      shot=frameMeeting(camera,t);
      while(show.cue<chimes.length&&t>=chimes[show.cue][0]){
        const [,freq,strength]=chimes[show.cue++];
        if(!freq){
          bridge.relic.ring();
          audio.streamEcho(lizhu.x,14.7,lizhu.z,player);
        }else audio.lakeQin(lizhu.x,lizhu.deck+1.3,lizhu.z,freq,strength,player);
      }
      overlay.reveal(t);
      return;
    }
    const [x,y,z]=player.position;
    const near=(x-home.x)**2+(y-home.y)**2+(z-home.z)**2;
    if(near>217**2&&(actor||request))depart();
    if(near<158**2&&Math.abs(y-lizhu.deck)<43&&!actor&&!request)prepare();
    const invite=near<25&&playing&&allowed()&&canMeet(player);
    prompt.hidden=!invite||!actor;
    if(!invite)waiting=false;
    else if(waiting&&actor&&open()){shot=frameMeeting(camera,0);}
  }
  function after(dt,night){
    if(!actor)return;
    const dist=camera.position.distanceToSquared(anchor);
    group.visible=!!show||dist<44**2;
    if(!group.visible)return;
    const t=show?.age??-1;
    if(!show){
      idleTime+=dt;
      if(dist>22**2&&idleTime<.074)return;
    }
    const elapsed=show?dt:idleTime;
    actor.root.position.y=home.y+.051+.019*sin((show?t:clock)*1.843);
    actor.update(elapsed,player,dist,t);
    idleTime=0;
    if(show)bridge.company.root.visible=false;
    const receiving=show?.partner.pose(t);
    const pulse=light.paint(clock,actor.root.position,t,actor.palm,receiving);
    actor.gown.light(pulse,night,t);
    const [x,y,z]=player.position;
    spirit.tune(show?t:clock,elapsed,pulse,night,t,dist,Math.hypot(x-home.x,y-home.y,z-home.z));
  }
  return {advance,after,interact,skip,prepare,depart,group,
    draw:()=>spirit?.draw(),
    get opacity(){return spirit?.opacity??0;},
    get invited(){return !prompt.hidden;},get active(){return !!show;},get shot(){return shot;},get time(){return show?.age??-1;},
    get brook(){return show?streamMix(show.age):1;},
    get fabrics(){return actor?.gown.roll;},
    get preparing(){return request?.ready;},
    get ready(){return !!actor;},get completed(){return completed;},
    get hands(){return show?[actor.palm,show.partner.palm,light.centre]:null;}};
}
