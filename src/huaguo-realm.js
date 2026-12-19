import { worldTime } from './world-time.js';
import * as T from 'three/webgpu';
import {createCompanion} from './companion.js';
import {displayOptions,fitDisplay,watchScreen} from './display-mode.js';
import {prepareSurfaceMaps} from './tsl/surface-maps.js';
import {prepareOutdoor} from './tsl/outdoor-blocks.js';
import {createSongWebGPURenderer,precompileSceneMaterialsAsync,precompileObjectAsync,registerActiveWebGPUContext} from './tsl/webgpu-core.js';
import {SONG_TERRAIN_TIME_UNIFORM as clock} from './tsl/terrain-foliage-node.js';
import {createRendering} from './rendering.js';
import {createHero,updateHero} from './hero.js';
import {createDayNightSystem} from './day-night-system.js';
import {createRealmPortal} from './realm-portal.js';
import { createRealmInscription } from './portal/cloud-flight.js';
import {updateGlobalWind} from './wind-field.js';
import {setCanopyFocus} from './tsl/canopy-sight.js';
import {AudioSystem} from './audio.js';
import {isle} from './huaguo/survey.js';
import {mountainPath} from './huaguo/ascent.js';
import {surveyIsland} from './huaguo/terrain.js';
import {footing} from './huaguo/footing.js';
import {cliffs} from './huaguo/minerals.js';
import {buildStoneTrail} from './huaguo/stone-path.js';
import {waterCurtainCave} from './huaguo/grotto.js';
import {peachGroves} from './huaguo/orchard.js';
import {peachTroupe} from './huaguo/troupe.js';
import {ladenBough} from './huaguo/peach-bough.js';
import {celestialStone} from './huaguo/peak.js';
import {greatFalls} from './huaguo/cascade.js';
import {islandWaters} from './huaguo/tide.js';
import {islandClouds,ridgeClouds,cloudSea} from './huaguo/mists.js';
import {createExcursion,followRider,islandAction} from './huaguo/excursion.js';
import {islandInterface} from './huaguo/controls.js';

const scene=new T.Scene(),camera=new T.PerspectiveCamera(62,1,.072,4296);
const events=new AbortController(),{signal}=events;
const audio=new AudioSystem();
const loading=document.getElementById('loading');
const progress=document.getElementById('progress');
let renderer,rendering,waters,monkeys,frameId,cleaned=false;
function cleanup(){
  if(cleaned||!renderer)return;
  cleaned=true;
  const resources=new Set();
  scene.traverse(o=>{
    if(o.geometry)resources.add(o.geometry);
    if(o.isInstancedMesh)resources.add(o);
    if(o.skeleton)resources.add(o.skeleton);
    for(const m of Array.isArray(o.material)?o.material:[o.material]){
      if(!m)continue;
      resources.add(m);
      for(const t of [m.map,m.normalMap,m.emissiveMap,m.alphaMap,m.roughnessMap])if(t)resources.add(t);
    }
  });
  monkeys?.dispose();
  waters?.mirror.dispose();
  rendering?.dispose();
  for(const obj of resources)obj.dispose?.();
  scene.clear();
  renderer.dispose();
}
function dispose({deferRenderer=false}={}){
  if(!signal.aborted){
    events.abort();
    cancelAnimationFrame(frameId);
    audio.context?.close().catch(()=>{});
    window.__huaguo=null;
  }
  if(!deferRenderer){cleanup();return;}
  const pending=renderer?.backend?.device?.queue?.onSubmittedWorkDone?.();
  if(pending)pending.then(cleanup,cleanup);else setTimeout(cleanup,32);
}
window.__disposeHuaguoRealm=dispose;
addEventListener('pagehide',()=>dispose({deferRenderer:true}),{once:true});
async function stage(label){
  progress.textContent=label;
  await new Promise(r=>requestAnimationFrame(r));
  if(signal.aborted)throw signal.reason;
}
function fail(e){
  if(signal.aborted)return;
  console.error(e);
  loading.hidden=false;
  progress.textContent='山路暂未打开，请重新进入';
  const link=loading.querySelector('a');
  link.hidden=false;
  if(window.parent!==window)link.onclick=event=>{
    event.preventDefault();
    parent.postMessage({type:'exit-huaguo-realm'},location.origin);
  };
  dispose({deferRenderer:true});
}

async function boot(){
  const font=document.fonts.load('48px Brush');
  const engine=await createSongWebGPURenderer({canvas:document.getElementById('island'),
    maxPixelRatio:1.25,antialias:true,denseComposite:true,powerPreference:'high-performance'});
  renderer=engine.renderer;
  if(!signal.aborted)await Promise.all([prepareSurfaceMaps(renderer,'island'),prepareOutdoor(renderer,'island')]);
  if(signal.aborted){cleanup();return;}
  const nativePixels=displayOptions(location.search).native&&engine.gpu.isDiscrete;
  const cap=engine.gpu.isSoftware?.8:engine.gpu.isIntegrated?1:1.25;
  const resize=()=>{
    camera.aspect=innerWidth/Math.max(1,innerHeight);
    camera.updateProjectionMatrix();
    fitDisplay(renderer,innerWidth,innerHeight,cap,nativePixels);
    rendering?.resize();
  };
  resize();
  const checkDensity=watchScreen(resize,signal);
  registerActiveWebGPUContext(renderer,scene,camera);
  scene.fog=new T.Fog(0xc4dbd6,74,643);
  scene.userData.fogBounds={near:28,far:493};
  rendering=createRendering(renderer,scene,camera,{webgpu:engine.isWebGPU,quality:'high'});
  const day=createDayNightSystem({scene,renderer,camera,rendering,timeline:worldTime()});
  day.nightWorldGroup.visible=false;
  const skyColour=new T.Color(0x9cc8d1);
  const root=new T.Group();
  root.name='huaguo-island';
  scene.add(root);
  const hero=createHero('high');
  scene.add(hero);
  const colliders=[];
  await stage('沿山势铺开登云石径');
  const trail=mountainPath(),relief=surveyIsland(trail),land=footing(relief,trail);
  const slabs=cliffs('slabs');
  relief.mesh(root,cliffs('terrain'));
  buildStoneTrail(root,trail,slabs,colliders);
  await font;
  await stage('水帘深处，别有洞天');
  const cave=waterCurtainCave(root,cliffs('cave'),slabs,colliders);
  const peak=celestialStone(root,land,trail,colliders);
  const falls=greatFalls(root);
  waters=islandWaters(root,relief);
  ridgeClouds(root,islandClouds,.619);
  const cloudBank=cloudSea(root);
  const orchard=peachGroves(root,land,trail,cliffs('rocks'),colliders);
  const bough=ladenBough(root,colliders);
  await stage('桃林深处，猿声渐近');
  monkeys=await peachTroupe(root,land,(...args)=>ui.note(...args));
  if(signal.aborted){monkeys.dispose();return;}
  const rider=createExcursion(scene,land,colliders,hero,(...args)=>ui.note(...args),monkeys.obstacle);
  const {p,tour,sim}=rider;
  const companion=createCompanion({
    prepare:precompileObjectAsync,
    scene,sim,touring:tour,signal,away:'huaguo',notify:(...args)=>ui.note(...args),
    world:{player:hero,surfaceYAt:(x,z,h)=>land.surface(x,z,h)},
  });
  rider.companion=companion;
  const follow=followRider(camera,land,rider);
  const tablet=cave.tablet;
  function read(){
    const action=islandAction(p,monkeys,peak,tablet);
    if(action==='逗小猴')return monkeys.interact(rider,audio);
    if(action==='听石'){
      peak.listen(p,audio);
      monkeys.distantReply();
      return '石中一响，桃林深处传来一声长啸。';
    }
    if(action==='叩神针'){
      if(cave.staff.knock(p,audio)){
        monkeys.distantReply();
        return '如意金箍棒　重一万三千五百斤';
      }
      return '';
    }
    if(action==='读碑'){
      if(cave.listen(p))audio.streamEcho(tablet.x,tablet.y+1.78,tablet.z,p);
      return '花果山福地　水簾洞洞天';
    }
    if(monkeys.current||monkeys.gift.active||companion.interact(false))return '';
    if(rider.locationName().startsWith('水帘洞'))return '沿碑右的石脊往里走，潭中立着定海神针。';
    return '沿石径穿过水帘，往洞里寻一方古碑。';
  }
  const ui=islandInterface({rider,follow,hero,day,read,dispose,signal,audio});
  const gate=createRealmPortal({
    realmId:'huaguo', scene, position:isle.gate, onEnter:ui.openPicker, onComplete:ui.complete,
    onInscription:createRealmInscription(document.body,renderer.backend?.device,signal),
  });
  ui.bind(gate);
  rider.arrive(3.71,51.9,103,-.038,.209);
  let time=0,prev=0;
  function draw(dt,wall){
    checkDensity();
    if(signal.aborted)return;
    time+=dt;
    const snap=day.update(dt,p.position);
    day.nightWorldGroup.visible=false;
    const moon=snap.nightFactor;
    scene.fog.color.lerp(skyColour,.39*(1-moon));
    rendering.hemisphere.intensity*=1.24+moon*.394;
    renderer.toneMappingExposure*=1.057+moon*.137;
    if(!gate.active&&dt)rider.advance(dt,time,ui.keys,snap.nightFactor);
    clock.value=time;
    if(rendering.skyUniforms.uTime)rendering.skyUniforms.uTime.value=time;
    updateGlobalWind(dt,{targetStrength:.208});
    cave.update(time,dt);
    peak.update(dt,camera,p,audio);
    waters.update(p);
    falls.update(dt,p);
    gate.update(wall,p,camera,!ui.paused);
    sim.state.dayNight=snap;
    if(!gate.active)follow.frame();
    cave.light(camera.position,scene.fog,rendering,moon);
    cloudBank.visible=camera.position.y>104;
    if(tour.isWalking)tour.applyHeroPose();
    else{
      hero.position.fromArray(p.position);
      hero.rotation.set(p.pitch*.4,-p.yaw,p.bank*.35,'YXZ');
    }
    companion.update(dt,gate.active);
    hero.visible=!follow.hideRider||gate.active;
    setCanopyFocus(hero.position,true);
    updateHero(hero,dt,time,{player:p,touringMode:tour.mode,waterWalking:tour.isWaterWalking},tour.isWalking);
    hero.userData.hero.selectDetail?.(camera,hero);
    monkeys.update(dt,camera,rider,audio,moon);
    ui.paint(dt,snap,islandAction(p,monkeys,peak,tablet));
    const [x,y,z]=p.position;
    audio.update({player:p,paused:ui.paused,touringMode:tour.mode,waterWalking:tour.isWaterWalking,
      waterDistance:y-land.waterLevel(x,z,y),nearFall:1-T.MathUtils.smoothstep(Math.hypot(x+1,z+11,y-14),3,49)});
    rendering.update(p,tour.isWalking);
    orchard.update(camera,rendering.sun);
    rendering.render();
  }
  function animate(now){
    try{
      if(signal.aborted)return;
      const wall=Math.max(0,(now-prev)*.001);
      prev=now;
      if(!ui.paused)draw(Math.min(.075,wall),gate.active?wall:Math.min(.1,wall));
      if(!signal.aborted)frameId=requestAnimationFrame(animate);
    }catch(e){fail(e);}
  }
  // The island overview hides the troupe. Warm the walking camera's
  // animated fur, fruit, footprints and spray before the player can visit.
  await stage('山猿摘桃，水帘初开');
  await hero.userData.hero.glbReadyPromise;
  if(signal.aborted)return;
  follow.frame();
  const basinVisible=waters.basin.visible;
  waters.basin.visible=false;
  try{
    await precompileSceneMaterialsAsync(renderer,scene,camera,[
      hero.userData.hero.glbHolder||hero,monkeys.troupe,falls.water,cave.chamber,
    ]);
  }finally{
    waters.basin.visible=basinVisible;
  }
  if(signal.aborted)return;
  await stage('桃花随水，山门将开');
  draw(.016,0);
  await renderer.backend.device?.queue.onSubmittedWorkDone();
  if(signal.aborted)return;
  window.__huaguo={scene,camera,renderer,rendering,day,hero,rider,companion,sim,tour,follow,gate,land,trail,
    orchard,waters,cave,falls,peak,monkeys,bough,ui,visit:rider.visit,get time(){return time;}};
  loading.hidden=true;
  document.getElementById('hud').hidden=false;
  renderer.domElement.focus({preventScroll:true});
  prev=performance.now();
  frameId=requestAnimationFrame(animate);
}

boot().catch(fail);
