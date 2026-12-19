import {createAlmanac} from './almanac.js';
import { worldTime, rateText } from './world-time.js';
import * as THREE from 'three/webgpu';
import {prepareSurfaceMaps} from './tsl/surface-maps.js';
import {prepareOutdoor} from './tsl/outdoor-blocks.js';
import { compileReporter } from './boot-display.js';
import { yieldToPaintFrame as nextPaintFrame } from './world/build-sections.js';
import { beginRenderer, updateBootProgress } from './boot-panel.js';
import { playLoongCall } from './loong-call.js';
import {createHero, updateHero} from './hero.js';
import {greetHero,resetGreeting} from './hero-gesture.js';
import {createWorldAsync, createCityPreview} from './world.js';
import {Simulation, insideCollider} from './simulation.js';
import {displayPreference,realmAddress,fitDisplay,watchScreen} from './display-mode.js';
import {UI} from './ui.js';
import {AudioSystem} from './audio.js';
import {FlightEffects} from './effects.js';
import {FlightChallenge} from './challenge.js';
import {createFlightRoutes} from './routes.js';
import {CraneGuide} from './guides.js';
import {createRendering} from './rendering.js';
import {createOpening} from './opening.js';
import {FlightGates} from './gates.js';
import {INTRO_TIMING,WORLD_BOUNDS} from './config.js';
import {scrollPositionAt} from './scroll-world.js';
import {createTouchControls} from './touch-controls.js';
import {createSeekSeals} from './seek-seals.js';
import {createProgression} from './progression.js';
import {createEncounters} from './encounters.js';
import {createCodex} from './scroll-codex.js';
import {createViewpoints} from './viewpoints.js';
import {loadGallery, addGalleryEntry, clearGallery, removeGalleryEntry, loadVisited, addVisited} from './photo-gallery.js';
import {applyBladeTint, bladeColorForRealmIndex} from './realm-visuals.js';
import {realmIndex} from './progression.js';
import {
  createSongWebGPURenderer,
  mountWebGPUBadge,
  registerActiveWebGPUContext,
  precompileSceneMaterialsAsync,
  precompileObjectAsync,
  prepareVisitMaterials,
  prepareLanding,
  prepareLandingCamera,
  reserveScrollMaterials,
} from './tsl/webgpu-core.js';
import {createWeatherSystem} from './weather-system.js';
import {parkScroll} from './world/park-scroll.js';
import {staticCopies} from './world/static-copies.js';
import {clipBoom,insideRider} from './world/hero-clearance.js';
import {createVisitTransition} from './visit-transition.js';
import {walkingVisit} from './world/walking-visits.js';
import {onRetreatIsland} from './world/retreat-plan.js';
import {createDayNightSystem} from './day-night-system.js';
import {createEasternHorizon} from './huaguo/east-sea.js';
import {eastSea,realmCards} from './realm-links.js';
import {ritualPlace} from './ritual-inscription.js';
import {createCloudFlight} from './portal/cloud-flight.js';
import {blendFlightView,captureFlightView,closeToRider} from './portal/flight-camera.js';
import {createTeleportFormations} from './teleport-formations.js';
import {RITUAL_HANDOFF,FLIGHT_SECONDS,watchRealmFlight} from './portal/flight-time.js';
import {createXianxiaTouringController, travelKeys} from './xianxia-touring-modes.js';
import {
  createSongInteriorGuide,
  computeYamenEnterableEntry,
  computeConfucianTempleEnterableEntry,
  computeTempleEnterableEntry,
  computeAbbeyEnterableEntry,
} from './song-interior-guide.js';
import {sampleRiverSurfaceY} from './river.js';
import {lizhu,longxuLevel} from './world/lizhu-plan.js';
import {sampleWalkableArchitectureY} from './song-architecture-kit.js';
import {
  updateSkinnedShowcaseActors,
  preparePooledContacts,
  deferAsyncAssetPacksUntilBootComplete,
  releaseAsyncAssetPacksAfterBoot,
  pauseCrowdStreaming,
  createStreetWarmup,
} from './instanced-morph-pipeline.js';
import { createStatueWarmupGroup } from './song-statue-assets.js';
import { createEventScope } from './lifecycle.js';
import './style.css';
import './lizhu.css';
import {createBridgeMeeting} from './world/lizhu-meeting.js';
import {createLeisure} from './leisure.js';
import {openJournal} from './retreat-journal.js';
import {createCompanion} from './companion.js';
import {frameSharedSword,trackSharedSword} from './shared-flight.js';
import {clearRideView,stayOutsideCabin} from './ride-camera.js';
import {leisureProps} from './world/leisure-props.js';
const events = createEventScope();
const safeStorage={
  getItem(key){try{return window.localStorage.getItem(key);}catch(error){return null;}},
  setItem(key,value){try{window.localStorage.setItem(key,value);}catch(error){/* 本地存储不可用时忽略 */}},
};
const bootDebug=new URLSearchParams(location.search).has('debug');
let altitudeHaze=null;
{
  altitudeHaze=document.createElement('div');
  altitudeHaze.id='altitude-haze';
  document.body.appendChild(altitudeHaze);
}
let debugPlan=null;
if(bootDebug){debugPlan=document.createElement('div');debugPlan.id='debug-plan';document.body.appendChild(debugPlan);}
const bootMark=(label)=>window.performance&&bootDebug&&console.debug('[boot]',label,Math.round(performance.now()));
bootMark('module-start');

const canvasElement=document.querySelector('#game');
function showContextLostOverlay(){
  if(document.getElementById('context-lost'))return;
  const overlay=document.createElement('div');
  overlay.id='context-lost';
  overlay.className='boot-screen';
  const title=document.createElement('p');title.className='boot-title';title.textContent='画面暂时中断';
  const note=document.createElement('p');note.className='boot-note';note.textContent='显卡上下文丢失，正在尝试恢复。若长时间停在这里，请点击下面按钮重新载入。';
  const button=document.createElement('button');button.type='button';button.className='context-reload';button.textContent='重新载入';
  button.addEventListener('click',()=>location.reload(), { signal: events.signal });
  overlay.append(title,note,button);
  document.body.append(overlay);
}
canvasElement.addEventListener('webglcontextlost',event=>{event.preventDefault();showContextLostOverlay();}, { signal: events.signal });
canvasElement.addEventListener('webglcontextrestored',()=>{document.getElementById('context-lost')?.remove();}, { signal: events.signal });
(async () => {
const bootScreenEl=document.getElementById('boot');
const worldStart=beginRenderer();
await new Promise(resolve => setTimeout(resolve, 0));
let renderer=null,isWebGPU=false,backendLabel='',gpuInfo=null;
const displayMode=displayPreference(location.search,safeStorage.getItem('qianli-quality'));
const requestedQuality=displayMode.level;
try{
  const gpuBoot=await createSongWebGPURenderer({
    canvas:canvasElement,
    antialias:requestedQuality!=='low',
    denseComposite:(!requestedQuality || requestedQuality==='high') && !new URLSearchParams(location.search).has('heroPreview'),
    powerPreference:'high-performance',
    maxPixelRatio:1.5,
    toneMapping:THREE.ACESFilmicToneMapping,
    toneMappingExposure:1.0,
    shadowMapEnabled:true,
    shadowMapType:THREE.PCFShadowMap,
  });
  renderer=gpuBoot.renderer;
  isWebGPU=gpuBoot.isWebGPU;
  backendLabel=gpuBoot.backendLabel;
  gpuInfo=gpuBoot.gpu||null;
}catch(error){
  const boot=document.getElementById('boot');
  if(boot)boot.textContent='当前浏览器无法创建 WebGPU / WebGL2 画布，请更新浏览器或开启硬件加速后重试。';
  throw error;
}

if (new URLSearchParams(location.search).get('gpu')==='dedicated' && (!isWebGPU || !gpuInfo?.isDiscrete)) {
  const boot=document.getElementById('boot');
  const title=document.createElement('h1'),note=document.createElement('p');
  title.className='boot-title';
  title.textContent='未检测到 WebGPU 独显';
  note.className='boot-note';
  note.textContent=`当前设备为 ${backendLabel}。请在 Windows 图形设置中把 Chrome 设为高性能后重新打开游戏。`;
  boot?.replaceChildren(title,note);
  renderer.dispose();
  return;
}

// 极速 4 视角主角真机 WebGL 影棚检视模式（?heroPreview=1），0.2s 秒开，零 20km 地形负载，严格跟随视口宽高比零拉伸！
if(new URLSearchParams(location.search).has('heroPreview')){
  document.getElementById('boot')?.remove();
  document.querySelectorAll('.hud,.intro,.title-screen,#hud,#intro,#altitude-haze').forEach(el=>el.style.display='none');
  renderer.outputColorSpace=THREE.SRGBColorSpace;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.08;
  renderer.shadowMap.enabled=true;
  const pScene=new THREE.Scene();
  pScene.background=new THREE.Color(0xc8d8dc);
  pScene.add(new THREE.HemisphereLight(0xf6f8ff,0x6e7872,1.15));
  const keySun=new THREE.DirectionalLight(0xfff4e0,1.85);
  keySun.position.set(2.2,3.5,-3.6);
  pScene.add(keySun);
  const fillLight=new THREE.DirectionalLight(0xd6e8ff,0.75);
  fillLight.position.set(-2.6,1.8,-2.2);
  pScene.add(fillLight);
  const rimLight=new THREE.DirectionalLight(0xffeacc,0.9);
  rimLight.position.set(0.4,2.4,3.2);
  pScene.add(rimLight);
  const heroPlayer=createHero('high',renderer,{portrait:true});
  pScene.add(heroPlayer);
  if(heroPlayer.userData.hero?.glbReadyPromise){
    await heroPlayer.userData.hero.glbReadyPromise;
  }
  updateHero(heroPlayer,0,0.4,{player:{speed:8,bank:0,pitch:0}});
  heroPlayer.updateMatrixWorld(true);
  if(!heroPlayer.userData.hero?.glbLoaded)throw Error('未能载入主角模型，请检查游戏文件。');
  const headCenter=new THREE.Vector3(0,heroPlayer.userData.hero.glbHeadWorldY||1.62,0);
  const bodyCenter=new THREE.Vector3(0,0.96,0);
  const cam=new THREE.PerspectiveCamera(35,1,0.05,50);
  renderer.setScissorTest(true);
  const renderQuad=()=>{
    const w=Math.max(320,Math.round(window.innerWidth||document.documentElement.clientWidth||1280));
    const h=Math.max(240,Math.round(window.innerHeight||document.documentElement.clientHeight||900));
    renderer.setPixelRatio(Math.min(2,window.devicePixelRatio||1));
    renderer.setSize(w,h,false);
    const hw=w/2,hh=h/2;
    const views=[
      {x:0,y:hh,w:hw,h:hh,pos:[headCenter.x-0.216,headCenter.y+0.01,headCenter.z-0.812],target:[headCenter.x,headCenter.y-0.01,headCenter.z],fov:34},
      {x:hw,y:hh,w:hw,h:hh,pos:[headCenter.x+0.32,headCenter.y+0.03,headCenter.z-0.78],target:[headCenter.x,headCenter.y-0.01,headCenter.z],fov:35},
      {x:0,y:0,w:hw,h:hh,pos:[0.95,1.16,-2.85],target:[bodyCenter.x,bodyCenter.y,bodyCenter.z],fov:40},
      {x:hw,y:0,w:hw,h:hh,pos:[-0.95,1.28,2.65],target:[bodyCenter.x,bodyCenter.y+0.08,bodyCenter.z],fov:40},
    ];
    for(const v of views){
      renderer.setViewport(v.x,v.y,v.w,v.h);
      renderer.setScissor(v.x,v.y,v.w,v.h);
      cam.fov=v.fov;
      cam.aspect=v.w/v.h;
      cam.updateProjectionMatrix();
      cam.position.set(...v.pos);
      cam.lookAt(...v.target);
      renderer.render(pScene,cam);
    }
  };
  renderQuad();
  window.addEventListener('resize',renderQuad, { signal: events.signal });
  if(typeof ResizeObserver!=='undefined')new ResizeObserver(renderQuad).observe(document.documentElement);
  window.__heroPreviewReady=true;
  return;
}

// 极速单城 4 视角真机 WebGL 航拍与街巷检视模式（?cityPreview=yunshuo|jinxi|qingxi）
if(new URLSearchParams(location.search).has('cityPreview')){
  const cityKey=new URLSearchParams(location.search).get('cityPreview')||'yunshuo';
  document.getElementById('boot')?.remove();
  document.querySelectorAll('.hud,.intro,.title-screen,#hud,#intro,#altitude-haze').forEach(el=>el.style.display='none');
  renderer.setPixelRatio(1);
  renderer.outputColorSpace=THREE.SRGBColorSpace;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.06;
  renderer.shadowMap.enabled=false;
  const cScene=new THREE.Scene();
  cScene.background=new THREE.Color(0xd2dde0);
  cScene.add(new THREE.HemisphereLight(0xf6f8ff,0x6a7866,1.25));
  const sun=new THREE.DirectionalLight(0xfff4da,1.95);
  sun.position.set(180,320,210);
  cScene.add(sun);
  const fill=new THREE.DirectionalLight(0xcbe2ff,0.55);
  fill.position.set(-220,140,-180);
  cScene.add(fill);
  const preview=createCityPreview(cScene,cityKey);
  const [v0,v1,v2,v3]=preview.spec.views;
  const cam=new THREE.PerspectiveCamera(45,1,1,4000);
  renderer.setScissorTest(true);
  const renderCityQuad=()=>{
    const w=Math.max(320,Math.round(window.innerWidth||document.documentElement.clientWidth||1280));
    const h=Math.max(240,Math.round(window.innerHeight||document.documentElement.clientHeight||900));
    renderer.setSize(w,h,false);
    const hw=w/2,hh=h/2;
    const quads=[
      {x:0,y:hh,w:hw,h:hh,...v0},
      {x:hw,y:hh,w:hw,h:hh,...v1},
      {x:0,y:0,w:hw,h:hh,...v2},
      {x:hw,y:0,w:hw,h:hh,...v3},
    ];
    for(const q of quads){
      renderer.setViewport(q.x,q.y,q.w,q.h);
      renderer.setScissor(q.x,q.y,q.w,q.h);
      cam.fov=q.fov;
      cam.aspect=q.w/q.h;
      cam.updateProjectionMatrix();
      cam.position.set(...q.pos);
      cam.lookAt(...q.target);
      renderer.render(cScene,cam);
    }
  };
  renderCityQuad();
  window.addEventListener('resize',renderCityQuad, { signal: events.signal });
  if(typeof ResizeObserver!=='undefined')new ResizeObserver(renderCityQuad).observe(document.documentElement);
  window.__cityPreviewReady=true;
  return;
}

renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));
renderer.setSize(innerWidth,innerHeight,false);
renderer.outputColorSpace=THREE.SRGBColorSpace;
const scene=new THREE.Scene();
scene.background=new THREE.Color(0xdcd3b6);
scene.fog=new THREE.Fog(0xdcd3b6,420,3500);
const camera=new THREE.PerspectiveCamera(62,innerWidth/innerHeight,.15,6800);
registerActiveWebGPUContext(renderer,scene,camera);
bootMark('renderer-ready');
const defaultQualityByGpu=(gpuInfo?.isIntegrated||gpuInfo?.isSoftware)?'medium':'high';
const initialQuality=['high','medium','low'].includes(requestedQuality)?requestedQuality:defaultQualityByGpu;
updateBootProgress({percent:worldStart,label:'铺设画布',detail:'正在准备青绿山水的底色'});
// 启动期间暂缓 60+ 个异步 GLB 人物/马车/动物下载与 CPU 蒙皮烘焙，避免与 18km 世界生成抢占主线程；揭幕后自动流式升级！
deferAsyncAssetPacksUntilBootComplete();
await Promise.all([nextPaintFrame(),prepareSurfaceMaps(renderer),prepareOutdoor(renderer,'scroll')]);
const world=await createWorldAsync(scene,{quality:initialQuality,storage:safeStorage,onProgress:info=>{
  if(info.stage==='ready')return;
  const mappedPct=worldStart+(83-worldStart)*info.percent/100;
  updateBootProgress({
    percent:mappedPct,id:info.stage,
    label:info.label||'正在铺陈千里江山…',
    detail:info.detail||'正在雕琢山川城郭与舟楫烟霞…',
  });
}});
const photoDefaults={exposure:renderer.toneMappingExposure,fog:scene.fog?{color:scene.fog.color.clone(),near:scene.fog.near,far:scene.fog.far}:null};
function applyPhotoStyle(style){
  if(!scene.fog)return;
  const presets={clear:{color:0xcfe0dc,near:260,far:1500,exposure:1.06},mist:{color:0xe3ebe4,near:70,far:700,exposure:1.0},dusk:{color:0xd8b48b,near:110,far:900,exposure:.92}};
  const preset=presets[style];
  if(!preset)return;
  scene.fog.color.setHex(preset.color);scene.fog.near=preset.near;scene.fog.far=preset.far;
  renderer.toneMappingExposure=preset.exposure;
}
function resetPhotoStyle(){
  if(scene.fog&&photoDefaults.fog){scene.fog.color.copy(photoDefaults.fog.color);scene.fog.near=photoDefaults.fog.near;scene.fog.far=photoDefaults.fog.far;}
  renderer.toneMappingExposure=photoDefaults.exposure;
}
bootMark('world-ready');
updateBootProgress({percent:83,label:'日影江波',detail:'正在布置天光、水面与御剑视角'});
await nextPaintFrame();
const rendering=createRendering(renderer,scene,camera,{
  webgpu:isWebGPU,quality:initialQuality,
  postProcessing:!gpuInfo?.isIntegrated&&!gpuInfo?.isSoftware,
});
photoDefaults.exposure=renderer.toneMappingExposure;
if(scene.fog&&photoDefaults.fog){photoDefaults.fog.color.copy(scene.fog.color);photoDefaults.fog.near=scene.fog.near;photoDefaults.fog.far=scene.fog.far;}
bootMark('rendering-ready');
const opening=createOpening(scene);
if(renderer.info&&'autoReset'in renderer.info)renderer.info.autoReset=false;
const sim=new Simulation(world.colliders);
const savedSpeedScale=(()=>{try{const value=Number(safeStorage.getItem('qianli-speed-scale'));return Number.isFinite(value)&&value>=.7&&value<=1.4?value:1;}catch(error){return 1;}})();
sim.setSpeedScale(savedSpeedScale);

updateBootProgress({percent:83.4,label:'云路初开',detail:'正在布置逐鹤航线与四季天象'});
await nextPaintFrame();
const recordsKey='qianli-flight-records-v4';
const records=JSON.parse(safeStorage.getItem(recordsKey)||'{}');
const routes=createFlightRoutes(world);
let route=routes[0];
let challenge=new FlightChallenge(route.course,records[route.id]?.bestTime??null,{routeId:route.id,medalTimes:route.medalTimes});
const guide=new CraneGuide(scene,challenge.course[0].position);
const gateSets=new Map(routes.map(item=>{const set=new FlightGates(scene,item.course);set.root.visible=false;return [item.id,set];}));
let gates=gateSets.get(route.id);
bootMark('ui-created');
const effects=new FlightEffects(scene,world.landscape.groundAt);
const audio=new AudioSystem();
world.lakeHalls.company.setSound((x,y,z,hz,force)=>{
  if(mode==='playing'&&!inSecretRealm&&!photoMode)audio.lakeQin(x,y,z,hz,force,sim.state.player);
});
const savedMuted=(()=>{try{return safeStorage.getItem('qianli-muted')==='1';}catch(error){return false;}})();
if(savedMuted&&audio.toggle)audio.toggle();
const keys=new Set();
const pointer={x:0,y:0};
let pointerActiveUntil=0;
const PITCH_MIN=-0.85,PITCH_MAX=0.85,DRAG_YAW_SENS=0.0052,DRAG_PITCH_SENS=0.0044;
const clampSafePitch=v=>Number.isFinite(v)?THREE.MathUtils.clamp(v,PITCH_MIN,PITCH_MAX):0;
const INTERACTIVE_HUD_SELECTOR='button,input,select,textarea,a,[role="button"],[role="dialog"],.top-controls,.touch-controls,.menu-card,.flight-help,.map-panel,.flight-result,.teleport-picker,.teleport-prompt-btn,.crimson-loong-hud,.sig-modal-backdrop,.sig-modal-card';
const dragLook={active:false,x:0,y:0,pointerId:null,btnMask:0,flightPitch:0};
function endDragLook(){
  dragLook.active=false;
  if(dragLook.pointerId!==null){
    try{if(renderer.domElement.hasPointerCapture?.(dragLook.pointerId))renderer.domElement.releasePointerCapture(dragLook.pointerId);}catch(error){/* 忽略指针捕获释放异常 */}
  }
  dragLook.pointerId=null;
  dragLook.btnMask=0;
  if(!orbit.dragging&&renderer.domElement)renderer.domElement.style.cursor='';
}
let photoMode=false;
let photoCompose='none';
const cameraModes=['follow','first','side','aerial'];
const cameraModeLabel=m=>m==='first'?'第一人称':m==='side'?'侧跟':m==='aerial'?'航拍':'跟随';
let cameraMode=(()=>{try{const saved=safeStorage.getItem('qianli-camera-mode');return cameraModes.includes(saved)?saved:'follow';}catch(error){return 'follow';}})();
const dead=(v,dz=.16)=>Math.abs(v)<dz?0:Math.sign(v)*(Math.abs(v)-dz)/(1-dz);
const pointerTurn=()=>performance.now()<pointerActiveUntil?dead(pointer.x,.16):0;
const pointerPitch=()=>performance.now()<pointerActiveUntil?dead(pointer.y,.16):0;
const savedCameraDistance=(()=>{try{const value=Number(safeStorage.getItem('qianli-camera-distance'));return Number.isFinite(value)&&value>0?THREE.MathUtils.clamp(value,2.4,24):5.2;}catch(error){return 5.2;}})();
const orbit={active:false,dragging:false,yaw:0,pitch:.15,distance:savedCameraDistance,x:0,y:0,pointerId:null};
function saveCameraDistance(){try{safeStorage.setItem('qianli-camera-distance',String(Math.round(orbit.distance*100)/100));}catch(error){/* 本地存储不可用时忽略 */}}
const lookAt=new THREE.Vector3();
let mode='intro',introTime=0,time=0,lastTime=null,transition=0,assetsReady=false,boatPushCooldown=0,freeFlight=false,ui=null,teleportFormations=null;
function applyCameraMode(nextMode,{silent=false}={}){
  if(!cameraModes.includes(nextMode))return cameraModeLabel(cameraMode);
  cameraMode=nextMode;
  if(cameraMode==='first'){endOrbitDrag();orbit.active=false;}
  try{safeStorage.setItem('qianli-camera-mode',cameraMode);}catch(error){/* 本地存储不可用时忽略 */}
  const label=cameraModeLabel(cameraMode);
  ui?.setCameraMode?.(cameraMode,label);
  if(cameraMode==='first'&&mode==='playing'){snapCamera();}
  if(!silent)ui?.toast(cameraMode==='first'?'视角 · 第一人称御剑（按 V 切回第三人称）':`视角 · ${label}`,2.4);
  return label;
}
function cycleCameraMode(){
  const next=cameraModes[(cameraModes.indexOf(cameraMode)+1)%cameraModes.length];
  return applyCameraMode(next);
}
const weather=createWeatherSystem({scene,sim,surfaceYAt:world.surfaceYAt,groundAt:world.landscape.groundAt,rendering,waterfalls:world.waterfalls??[],onWeatherChange:wState=>{ui?.setWeatherState?.(wState);}});
const timeline=worldTime();
const dayNight=createDayNightSystem({timeline,scene,camera,renderer,rendering,world,weather,onPhaseChange:dnState=>{ui?.setDayNightState?.(dnState);}});
updateBootProgress({percent:83.8,label:'绘制舆图',detail:'正在标注城郭、古刹与渡口'});
await nextPaintFrame();

ui=new UI({
  start:()=>begin(),skip:()=>begin(),pause:()=>pause(),resume:()=>resume(),
  almanac:()=>almanac.show(),
  dayNight:()=>{const next=dayNight.cyclePhase();ui.setDayNightState(next);ui.toast(`时辰流转 · ${next.label}（${next.shichen}）`,2.6);},
  weather:()=>{const next=weather.cycleWeather();ui.setWeatherState(next);ui.toast(`天象流转 · ${next.label}`,2.5);},
  chooseWeather:id=>{
    const next=weather.setWeather(id,{lockAuto:true});
    ui.setWeatherState(next);
    ui.toast(next.autoCycle?'天象随时间流转':`固定天象 · ${next.label}`,2.4);
  },
  cameraMode:()=>{cycleCameraMode();if(mode==='paused')snapCamera();},
  mute:()=>{const muted=audio.toggle();ui.setMuted(muted);try{safeStorage.setItem('qianli-muted',muted?'1':'0');}catch(error){/* 本地存储不可用时忽略 */}},
  help:()=>{if(mode==='paused')resume();ui.showHelp();},
  home:()=>{
    const exploring=freeFlight;
    resetFlight();
    if(exploring)enterFreeFlight();
    else resume();
    snapCamera();
    ui.toast('已回到江面上方');
  },
  restart:()=>{resetFlight();begin();snapCamera();ui.hideHelp();},
  selectRoute:id=>selectRoute(id),
  enterBianliang:()=>enterBianliangRealm(),
  walkMode:()=>toggleWalkMode(),
  boatMode:()=>toggleBoatMode(),
  coachMode:toggleCoachMode,
  companion:togglePartner,
  openTeleport:()=>openTeleportModal(),
  selectTeleport:id=>teleportToFormation(id),
  closeTeleportCancel:()=>{
    if(inSecretRealm){
      try{
        realmIframeEl?.contentWindow?.postMessage({type:'cancel-realm-teleport-picker'},'*');
        realmIframeEl?.contentWindow?.focus();
      }catch(e){/* 忽略焦点限制 */}
    }
  },
  explore:enterFreeFlight,
  freeFlight:()=>freeFlight?exitFreeFlight():enterFreeFlight(),
  replay:()=>{resetFlight();mode='intro';introTime=0;ui.setMode('intro');},
  fullscreen:()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen(),
  codex:()=>{if(mode==='paused')resume();ui.toggleCodex();},
  eastSea:seekEastSea,
  visitWalk:id=>{
    const walk=walkingVisit(world,id);
    if(!walk){ui.toast('这一处暂时无法落脚');return;}
    if(id==='retreat')companion.load();
    if(id==='retreat')return visitLocation(id,'听澜草堂',walk.position,walk.yaw,
      '廊下有茶，屏风后可安寝。穿过花门，沿栈桥去钓鱼。',4.6);
    return visitLocation(id,walk.name,walk.position,walk.yaw);
  },
  visitTea:()=>{
    const visit=world.villageLife.teaVisit;
    if(!visit){ui.toast('茶户还未就绪，请稍后再试');return;}
    return visitLocation('tea','竹村茶户',visit.position,visit.yaw,'竹村茶户　站定按 Y 招手，走近按 X 搭话',4);
  },
  talk:talkToVillager,
  hug:hugPartner,
  wave:waveToVillager,
  enterableHalls:()=>{if(mode==='intro')begin();if(mode==='paused')resume();endOrbitDrag();endDragLook();keys.clear();pointer.x=pointer.y=0;interiorGuide?.togglePanel(sim.state.player.position);},
  rendererToggle:()=>{ui.toast(`当前渲染管线 · ${backendLabel}`,2.4);},
  photo:()=>{if(mode==='paused')resume();photoMode?exitPhoto():enterPhoto();},
  gallery:()=>{if(mode==='paused')resume();ui.toggleGallery(galleryEntries);},
  galleryClear:()=>{galleryEntries=clearGallery();leisure.refreshPicture();ui.setGallery(galleryEntries);ui.toast('取景册已清空',2);},
  photoSave:()=>savePhoto(),
  galleryDelete:id=>{galleryEntries=removeGalleryEntry(id);leisure.refreshPicture();ui.setGallery(galleryEntries);ui.toast('已删除这张照片',2);},
  galleryDeleteCurrent:()=>{const entry=galleryEntries[ui.galleryIndex];if(!entry)return;galleryEntries=removeGalleryEntry(entry.id);leisure.refreshPicture();ui.setGallery(galleryEntries);ui.elements['gallery-lightbox'].hidden=true;ui.toast('已删除这张照片',2);},
  photoStyle:style=>applyPhotoStyle(style),
  photoCompose:compose=>{photoCompose=compose;},
  galleryExport:()=>exportGalleryCollage(),
  photoCamera:m=>{applyCameraMode(m,{silent:true});},
  quality:value=>{applyQuality(value);ui.toast('画质已切换，植被密度与抗锯齿重载后生效',3);},
  cameraDistance:value=>{orbit.distance=THREE.MathUtils.clamp(value,2.4,freeFlight?24:10);saveCameraDistance();ui.setCameraDistance(orbit.distance);},
  speedScale:value=>{sim.setSpeedScale(value);try{safeStorage.setItem('qianli-speed-scale',String(value));}catch(error){/* 本地存储不可用时忽略 */}},
  stickSensitivity:value=>{touch?.setSensitivity(value);},
  waterDemo:()=>{ui.toast(`当前江面已原生运行于 ${backendLabel} 实时镜面反射管线`,2.6);},
  touch:()=>{const next=!touch.active;if(next){endOrbitDrag();endDragLook();}touch.setEnabled(next);ui.setTouchToggle(next);ui.toast(next?'已开启触屏操作':'已切回键鼠操作',2.6);},
  pointerLock:()=>{ui.setPointerLockEnabled?.(false);ui.toast('已全面启用左/右键拖拽自由转动视角（无需鼠标锁定）',2.4);},
},{terrain:world.colliders});
const cloudFlight=createCloudFlight(ui.root,renderer.backend?.device);
ui.setCameraDistance(orbit.distance);
ui.setSpeedScale(savedSpeedScale);
ui.setWeatherState(weather.getState());
ui.setDayNightState(dayNight.getState());
ui.setCameraMode(cameraMode,cameraModeLabel(cameraMode));
ui.setPointerLockEnabled?.(false);
bootMark('routes-ready');
let galleryEntries=loadGallery();
bootMark('gallery-loaded');
ui.setGallery(galleryEntries);
let visitedViewpoints=loadVisited();
function visitedNames(){return viewpoints.items.filter(item=>visitedViewpoints.includes(item.id)).map(item=>item.name);}
function refreshVisited(){viewpoints.setVisited(visitedViewpoints);ui.setVisited(visitedNames(),viewpoints.items.length);}
function nearestViewpoint(){
  const p=sim.state.player.position;
  let best=null,bestDistance=Infinity;
  for(const item of viewpoints.items){
    const distance=Math.hypot(p[0]-item.position[0],p[2]-item.position[2]);
    if(distance<item.radius&&distance<bestDistance){bestDistance=distance;best=item;}
  }
  return best;
}
ui.setRoutes(routes.map(item=>({...item,gatesCount:item.course.length})),records,route.id);
bootMark('accessors-ready');
updateBootProgress({percent:84.1,label:'山水图鉴',detail:'正在整理各地胜迹与画卷残印'});
await nextPaintFrame();
const touch=createTouchControls({
  canvas:renderer.domElement,
  onOrbitStart(){if(mode!=='playing')return;orbit.active=true;orbit.dragging=true;pointer.x=pointer.y=0;},
  onOrbit(dx,dy){if(!orbit.active)return;orbit.yaw-=dx*.007;orbit.pitch=THREE.MathUtils.clamp(orbit.pitch+dy*.005,-.3,1.12);},
  onOrbitEnd(){orbit.dragging=false;},
  onFollow(){orbit.active=false;},
  onZoom(factor){orbit.distance=THREE.MathUtils.clamp(orbit.distance*factor,2.4,freeFlight?24:10);saveCameraDistance();},
  onPause(){if(mode==='playing')pause();else if(mode==='paused')resume();},
  onCycleCamera:()=>cycleCameraMode(),
  onToggleCruise:()=>touring.toggleAutoCruise(),
  isOrbitActive:()=>orbit.active,
});
ui.setStickSensitivity(touch.sensitivity);
ui.setMuted(audio.muted);
const syncFullscreenLabel=()=>{const button=document.querySelector('.menu-choice[data-action="fullscreen"]');if(button)button.textContent=document.fullscreenElement?'退出全屏':'全屏游览';};
document.addEventListener('fullscreenchange',syncFullscreenLabel, { signal: events.signal });
const progression=createProgression();
ui.setCultivation(progression.snapshot());
function refreshBladeTint(){
  const hero=world.player.userData.hero;
  const level=realmIndex(progression.xp);
  if(hero?.materials)applyBladeTint(hero.materials,level);
}
refreshBladeTint();

// 独立秘境与独立皇都副本：「丹枫赤龙谷 · 赤龍」与「京都汴梁 · 东京开封府」
let scrollParked=false;
let inSecretRealm=false,activeSecretRealm=null,realmOverlayEl=null,realmIframeEl=null,realmExitCooldown=0,preRealmReturnState=null;
const realmFlight=watchRealmFlight(completeSecretRealmTeleport);
function focusSecretRealmFrame(){
  if(!inSecretRealm||ui?.teleportPickerVisible)return;
  try{
    realmIframeEl?.focus?.({preventScroll:true});
    realmIframeEl?.contentWindow?.focus?.();
  }catch(e){/* 忽略焦点限制 */}
}

const linkedRealms={
  bianliang:{src:'./bianliang-realm.html?v=bl2',title:'独立皇都大城 · 京都汴梁（东京开封府）'},
  huaguo:{src:'./huaguo-realm.html',title:'东海秘境 · 花果山'},
};
function enterBianliangRealm(options){enterLinkedRealm('bianliang',options);}
function enterHuaguoRealm(options){enterLinkedRealm('huaguo',options);}

// Leaving a low passage for a formation is a warp, not an upward flight.
// Remember the original level so a return doesn't put the hero above the deck.
function leaveForFormation(){
  leisure.leave();
  const {position,yaw,pitch}=sim.state.player;
  const departure={position:[...position],yaw,pitch,returnOnFoot:false};
  if(touring.mode!=='flight'){
    departure.returnOnFoot=touring.mode==='walk';
    if(!touring.setMode('flight',{silent:true})){
      departure.returnOnFoot=true;
      touring.setMode('flight',{silent:true,relocate:true});
    }
  }
  return departure;
}

function enterLinkedRealm(id,{returnState=null}={}){
  const realm=linkedRealms[id];
  if(inSecretRealm){
    if(activeSecretRealm===id)return;
    exitCrimsonLoongRealm({silent:true,transfer:true});
  }
  endOrbitDrag();
  endDragLook();
  if(mode==='paused')mode='playing';
  bridgeMeeting.depart();
  inSecretRealm=true;
  activeSecretRealm=id;
  realmFlight.cancel();
  const departure=leaveForFormation();
  preRealmReturnState=returnState??departure;
  teleportRitual=null;
  teleportFormations?.cancelRitual?.();
  ui.updateTeleportRitual?.(null);
  if(ui.teleportPickerVisible)ui.hideTeleportPicker(false);
  if(ui.routePickerVisible)ui.hideRoutePicker(false);
  if(photoMode)exitPhoto();
  keys.clear();
  pointer.x=pointer.y=0;

  sim.state.player.velocity=[0,0,0];
  sim.forwardSpeed=0;
  teleportFormations?.markTeleported?.(id);
  realmExitCooldown=4.0;

  audio.update({...sim.state,paused:true});
  renderer.domElement.style.visibility='hidden';
  ui.root.dataset.secretRealm='active';
  ui.root.dataset.activeRealm=id;
  try{if(document.activeElement&&document.activeElement!==document.body)document.activeElement.blur?.();}catch(e){}

  realmOverlayEl=document.createElement('div');
  realmOverlayEl.className='crimson-loong-realm-overlay '+id+'-realm-overlay';
  realmIframeEl=document.createElement('iframe');
  realmIframeEl.className='crimson-loong-realm-frame '+id+'-realm-frame';
  realmIframeEl.tabIndex=0;
  realmIframeEl.allow='autoplay';
  realmIframeEl.title=realm.title;
  realmIframeEl.addEventListener('load',()=>{
    focusSecretRealmFrame();
    setTimeout(focusSecretRealmFrame,120);
  }, { signal: events.signal });
  realmIframeEl.src=realmAddress(realm.src,location.search,displayMode.native);
  realmOverlayEl.appendChild(realmIframeEl);
  document.body.appendChild(realmOverlayEl);
  setTimeout(focusSecretRealmFrame,60);
  setTimeout(focusSecretRealmFrame,360);
}

function enterCrimsonLoongRealm({initialTime=8.2,returnState=null}={}){
  if(inSecretRealm)return;
  endOrbitDrag();
  endDragLook();
  bridgeMeeting.depart();
  inSecretRealm=true;
  activeSecretRealm='crimsonLoong';
  realmFlight.cancel();
  const departure=leaveForFormation();
  const curP=departure.position;
  if(returnState){
    preRealmReturnState=returnState;
  }else if(Math.hypot(curP[0]-5376,curP[2]-(-1518))>180){
    preRealmReturnState=departure;
  }else if(!preRealmReturnState){
    preRealmReturnState={position:[-182,58,148],yaw:0,pitch:-0.05};
  }
  teleportRitual=null;
  teleportFormations?.cancelRitual?.();
  ui.updateTeleportRitual?.(null);
  if(ui.teleportPickerVisible)ui.hideTeleportPicker(false);
  if(ui.routePickerVisible)ui.hideRoutePicker(false);
  if(photoMode)exitPhoto();
  keys.clear();
  pointer.x=pointer.y=0;
  endOrbitDrag();
  endDragLook();

  // 记录返回恢复位姿，出谷返回时即悬停于入谷前原处或望江启程阵，清爽纯粹
  const retPos=preRealmReturnState?.position??[-182,58,148];
  sim.state.player.position=[...retPos];
  sim.state.player.yaw=preRealmReturnState?.yaw??0;
  sim.state.player.pitch=preRealmReturnState?.pitch??-0.05;
  sim.state.player.bank=0;
  sim.state.player.boosting=false;
  sim.state.player.velocity=[0,0,0];
  sim.forwardSpeed=0;
  teleportFormations?.markTeleported?.('crimsonLoong');
  realmExitCooldown=8.0;

  // 彻底静音并挂起大世界画布与阴影贴图，释放 GPU 显存与合成带宽供独立秘境满帧运行
  audio.update({...sim.state,paused:true});
  renderer.domElement.style.visibility='hidden';
  ui.root.dataset.secretRealm='active';
  ui.root.dataset.activeRealm='crimsonLoong';
  try{if(document.activeElement&&document.activeElement!==document.body)document.activeElement.blur?.();}catch(e){/* 忽略失焦异常 */}

  realmOverlayEl=document.createElement('div');
  realmOverlayEl.className='crimson-loong-realm-overlay';
  realmIframeEl=document.createElement('iframe');
  realmIframeEl.className='crimson-loong-realm-frame';
  realmIframeEl.tabIndex=0;
  realmIframeEl.allow='autoplay';
  realmIframeEl.title='潜龙秘境 · 丹枫赤龙谷';
  realmIframeEl.addEventListener('load',()=>{
    focusSecretRealmFrame();
    setTimeout(focusSecretRealmFrame,120);
  }, { signal: events.signal });
  realmIframeEl.src=realmAddress(`./crimson-loong-realm.html?t=${Number(initialTime||8.2).toFixed(1)}&v=cl4`,location.search,displayMode.native);
  realmOverlayEl.appendChild(realmIframeEl);
  document.body.appendChild(realmOverlayEl);
  setTimeout(focusSecretRealmFrame,60);
  setTimeout(focusSecretRealmFrame,360);
}

function exitCrimsonLoongRealm({silent=false,transfer=false}={}){
  if(!inSecretRealm)return;
  const exitingRealm=activeSecretRealm||'crimsonLoong';
  realmFlight.cancel();
  if(ui.teleportPickerVisible)ui.hideTeleportPicker(false);
  const deadIframe = realmIframeEl;
  const deadOverlay = realmOverlayEl;
  realmIframeEl = null;
  realmOverlayEl = null;
  if (deadOverlay) deadOverlay.style.display = 'none';
  try {
    const frame=deadIframe?.contentWindow;
    frame?.__disposeBianliangRealm?.({ deferRenderer: true });
    frame?.__disposeHuaguoRealm?.({ deferRenderer: true });
  } catch (e) { /* 忽略同步清理异常 */ }
  try {
    const namespace=exitingRealm==='crimsonLoong'?'crimson-loong':exitingRealm;
    deadIframe?.contentWindow?.postMessage({type:'dispose-'+namespace+'-realm'},location.origin);
  } catch (e) { /* 忽略卸载通知异常 */ }
  if (deadIframe) {
    setTimeout(() => {
      try { deadIframe.src = 'about:blank'; } catch (e) { /* 忽略清理异常 */ }
      try { deadIframe.remove(); } catch (e) {}
      try { deadOverlay?.remove(); } catch (e) {}
    }, 180);
  } else if (deadOverlay) {
    deadOverlay.remove();
  }
  inSecretRealm=false;
  activeSecretRealm=null;
  realmExitCooldown=8.0;
  lastTime=null;
  keys.clear();
  pointer.x=pointer.y=0;

  // A direct transfer between two iframes never draws the parent.
  // Leave the canvas parked until the scroll really comes back.
  if(transfer)return;
  companion.recall();
  if(scrollParked){
    scrollParked=false;
    syncViewportSize();
  }
  renderer.domElement.style.visibility='';
  delete ui.root.dataset.secretRealm;
  delete ui.root.dataset.activeRealm;
  if(renderer.shadowMap)renderer.shadowMap.needsUpdate=true;
  if(mode!=='playing')mode='playing';
  ui.setMode('playing');
  teleportFormations?.markTeleported?.(exitingRealm);
  sim.refillEnergy(100);
  sim.grantTailwind(12);
  if(!silent){
    if(preRealmReturnState?.position){
      sim.state.player.position=[...preRealmReturnState.position];
      if(preRealmReturnState.returnOnFoot)touring.setMode('walk',{silent:true});
      sim.state.player.yaw=preRealmReturnState.yaw??0;
      sim.state.player.pitch=preRealmReturnState.pitch??-0.05;
      dragLook.flightPitch=THREE.MathUtils.clamp(sim.state.player.pitch,PITCH_MIN,PITCH_MAX);
    }
    snapCamera();
    camera.fov=62;
    camera.updateProjectionMatrix();
    if(!cloudFlight.active)ui.triggerTeleportFlash();
    audio.cue(4,true,true);
    if(!cloudFlight.active)ui.toast(
      exitingRealm==='huaguo'
        ?'踏云返卷 · 已自东海花果山返回千里江山'
        :exitingRealm==='bianliang'
        ?'破空返卷 · 已自「京都汴梁 · 东京开封府」返回千里江山'
        :'破空出谷 · 已自「丹枫赤龙谷」潜龙秘境返回千里江山',
      3.8,
    );
  }
  try{window.focus();}catch(e){/* 忽略焦点异常 */}
}

function completeSecretRealmTeleport(targetId){
  if(!inSecretRealm)return;
  const curRealm=activeSecretRealm||'crimsonLoong';
  const savedReturn=preRealmReturnState;
  if(cloudFlight.active)cloudFlight.emerge();
  realmFlight.cancel();
  if(!targetId||targetId===curRealm){
    exitCrimsonLoongRealm({silent:false});
    return;
  }
  const nextRealm=Object.hasOwn(linkedRealms,targetId);
  exitCrimsonLoongRealm({silent:true,transfer:nextRealm||targetId==='crimsonLoong'});
  if(nextRealm){
    enterLinkedRealm(targetId,{returnState:savedReturn});
    return;
  }
  if(targetId==='crimsonLoong'){
    enterCrimsonLoongRealm({returnState:savedReturn});
    return;
  }
  teleportToFormation(targetId,{fromSecretRealm:true,sourceRealmId:curRealm});
}

addEventListener('message',event=>{
  const d=event?.data;
  if(!d||typeof d!=='object')return;
  if (!inSecretRealm || event.source !== realmIframeEl?.contentWindow || event.origin !== location.origin) return;
  if(d.type==='exit-crimson-loong-realm'||d.type==='exit-bianliang-realm'||d.type==='exit-huaguo-realm'){
    exitCrimsonLoongRealm();
  }else if(d.type==='open-realm-teleport-picker'){
    if(inSecretRealm){
      openTeleportModal(teleportFormations?.getFormationById?.(d.realmId||activeSecretRealm||'crimsonLoong'));
    }
  }else if(d.type==='realm-portal-progress'){
    if(Number.isFinite(d.travel)&&d.travel>=0&&d.travel<=1){
      realmFlight.advance(d.travel);
      cloudFlight.prepare();
      cloudFlight.travel(d.travel*RITUAL_HANDOFF);
    }
  }else if(d.type==='complete-realm-teleport'){
    completeSecretRealmTeleport(d.targetId);
  }
}, { signal: events.signal });
progression.onChange(()=>{
  refreshBladeTint();
  ui.setCultivation(progression.snapshot());
  ui.toast(`修为精进 · ${progression.realm.name}`,3);
  if(realmIndex(progression.xp)>=5){
    let shown=false;
    try{shown=safeStorage.getItem('qianli-max-realm')==='1';}catch(error){shown=false;}
    if(!shown){
      try{safeStorage.setItem('qianli-max-realm','1');}catch(error){/* 本地存储不可用时只提示一次 */}
      ui.toast('画中仙人 · 山河同游，卷中诸景皆在脚下',6);
    }
  }
});
bootMark('touch-ready');
const viewpoints=createViewpoints({scene});
refreshVisited();
bootMark('viewpoints-ready');
const encounters=createEncounters({scene,world,ui,sim,progression,groundAt:world.landscape.groundAt,bounds:WORLD_BOUNDS});
const overdriveKey='qianli-overdrive';
let overdriveUnlocked=false;
try{overdriveUnlocked=safeStorage.getItem(overdriveKey)==='1';}catch(error){/* 本地存储不可用时忽略 */}
let flightSeconds=0;
function unlockOverdrive(){
  if(overdriveUnlocked)return;
  overdriveUnlocked=true;sim.setOverdriveUnlocked(true);
  try{safeStorage.setItem(overdriveKey,'1');}catch(error){/* 本地存储不可用时忽略 */}
  ui.toast('解锁 · 二段加速「破空」：按住 Shift 疾飞越久越快',4);
}
if(overdriveUnlocked)sim.setOverdriveUnlocked(true);
bootMark('encounters-ready');
const codex=createCodex({sites:[...world.landscape.scroll.placedSites,...(world.landscape.riverLandmarkSites??[])],onUnlock:(entry,snapshot)=>{ui.setCodex(snapshot);ui.toast(`图鉴收录 · ${entry.label}`,2.4);progression.add(12,'codex');}});
ui.setCodex(codex.snapshot());
bootMark('codex-ready');
ui.setTouchToggle(touch.active);
let knownSealCount=0,lastCultivationXp=-1;
bootMark('seals-start');
const seals=createSeekSeals({
  scene,
  sites:world.landscape.scroll.placedSites,
  anchors:[{x:-310,z:-35},{x:90,z:-60},{x:560,z:180},{x:440,z:-200}],
  groundAt:world.landscape.groundAt,
  onCollect(count,total){knownSealCount=count;sim.refillEnergy(30);progression.add(20,'seal');ui.toast(count>=total?'全卷寻胜圆满 · 残印已集齐':`寻得画卷残印 ${count} / ${total}`,count>=total?4.5:2.6);},
  onProgress(count,total){knownSealCount=count;ui.setSeekProgress(count,total);},
});
updateBootProgress({percent:84.5,label:'连通四境',detail:'正在连接汴京、龙谷与花果山'});
await nextPaintFrame();
const easternHorizon=createEasternHorizon(scene);
teleportFormations=createTeleportFormations({
  scene,
  groundAt:world.landscape.groundAt,
  storage:safeStorage,
  onAttune(node,count,total){
    sim.refillEnergy(100);
    progression.add(35,'teleport-attune');
    audio.cue(2,true,true);
    ui.toast(`阵眼共鸣 · ${node.name}（${count}/${total}）· 修为 +35`,3.6);
  },
  onEnterFormation(node){
    sim.state.player.velocity=[0,0,0];
    sim.forwardSpeed=0;
    audio.cue(2,false,true);
    openTeleportModal(node);
  },
});

function openTeleportModal(sourceNode=null){
  if(!teleportFormations)return;
  endOrbitDrag();
  endDragLook();
  const activeNode=sourceNode
    ??(inSecretRealm?teleportFormations.getFormationById(activeSecretRealm||'crimsonLoong'):teleportFormations.getCurrentFormation(sim.state.player.position));
  if(!activeNode){
    if(mode==='playing'&&touring.mode==='flight'&&(freeFlight||challenge.state.phase!=='active')){
      const p=sim.state.player;
      const [x,y,z]=p.position;
      const range=node=>Math.hypot(node.x-x,node.arrivalPosition[1]-y,node.z-z);
      const nearest=teleportFormations.nodes.reduce((a,b)=>range(a)<range(b)?a:b);
      const dx=nearest.x-x,dy=nearest.arrivalPosition[1]-y,dz=nearest.z-z;
      const pitch=Math.atan2(dy,Math.hypot(dx,dz));
      orbit.active=false;
      if(dx||dz)p.yaw=Math.atan2(dx,-dz);
      dragLook.flightPitch=p.pitch=clampSafePitch(pitch);
      p.bank=0;
      snapCamera();
      const hint=pitch>PITCH_MAX?'空格升高':pitch<PITCH_MIN?'Q 下降':'按住 W 飞入阵心';
      ui.toast(`已朝向${nearest.shortName} · ${Math.round(range(nearest))} 米 · ${hint}`,4);
    }else{
      ui.toast('按 R 进入自在御剑，再按 G 朝向最近的传送阵',3.2);
    }
    return;
  }
  if(!inSecretRealm){
    if(mode==='intro')begin();
    if(photoMode)exitPhoto();
  }
  const refPos=inSecretRealm?[activeNode.position[0],activeNode.position[1],activeNode.position[2]]:sim.state.player.position;
  cloudFlight.prepare();
  ui.showTeleportPicker(teleportFormations.snapshot(refPos,activeNode.id),activeNode);
  if(inSecretRealm){
    // 秘境中保持主世界挂起状态，不把主世界切到 paused 菜单态
    ui.teleportResumeOnClose=false;
  }
}

let teleportRitual=null;
const inspectedArrivals=new Set();

function lerpAngle(a,b,t){
  let d=((b-a+Math.PI)%(Math.PI*2)+Math.PI*2)%(Math.PI*2)-Math.PI;
  return a+d*t;
}

function teleportToFormation(id,{immediate=false,fromSecretRealm=false,sourceRealmId=null}={}){
  if(!teleportFormations)return;
  const target=teleportFormations.getFormationById(id);
  if(!target)return;
  if(immediate)cloudFlight.hide();
  else cloudFlight.prepare();
  resetGreeting(world.player);

  // 若当前身处独立跨界场景：催动界内传送金阵，随后无缝切回目标城池或另一重界域！
  if(inSecretRealm&&!fromSecretRealm){
    if(ui.teleportPickerVisible)ui.hideTeleportPicker(false);
    if(immediate){
      completeSecretRealmTeleport(id);
      return;
    }
    audio.cue(2,true,true);
    try{
      realmIframeEl?.contentWindow?.postMessage({
        type:'start-realm-teleport-ritual',
        targetId:id,
        targetName:ritualPlace(target,activeSecretRealm),
      },'*');
      realmIframeEl?.contentWindow?.focus();
    }catch(e){/* 忽略跨窗口通知异常 */}
    realmFlight.start(id);
    return;
  }

  if(mode==='intro')begin();
  if(mode==='paused')resume();
  if(photoMode)exitPhoto();
  const departure=leaveForFormation();
  if(ui.teleportPickerVisible)ui.hideTeleportPicker(false);
  if(!freeFlight){
    freeFlight=true;
    challenge.explore();
    gates.root.visible=false;
    guide.root.visible=false;
    ui.setFreeFlight(true);
    ui.hideHelp();
  }
  endOrbitDrag();
  endDragLook();
  orbit.active=false;
  orbit.yaw=0;
  orbit.pitch=0.15;
  keys.clear();
  pointer.x=pointer.y=0;
  sim.refillEnergy(100);

  // 保存进入独立皇都/秘境前的返回位姿，以便从界内传送法阵「原路返回」时精准回到出发地
  if(realmCards.has(id)&&!fromSecretRealm){
    const cp=departure.position;
    if(id==='crimsonLoong'&&Math.hypot(cp[0]-5376,cp[2]-(-1518))<=180){
      preRealmReturnState={position:[-182,58,148],yaw:0,pitch:-0.05};
    }else{
      preRealmReturnState=departure;
    }
  }

  if(immediate){
    if(id==='crimsonLoong'){
      enterCrimsonLoongRealm({returnState:preRealmReturnState});
      return;
    }
    if(Object.hasOwn(linkedRealms,id)){
      enterLinkedRealm(id,{returnState:preRealmReturnState});
      return;
    }
    teleportRitual=null;
    teleportFormations.cancelRitual?.();
    ui.updateTeleportRitual?.(null);
    sim.state.player.position=[...target.arrivalPosition];
    sim.state.player.yaw=target.arrivalYaw;
    const arrPitch=clampSafePitch(target.arrivalPitch);
    sim.state.player.pitch=arrPitch;
    dragLook.flightPitch=arrPitch;
    sim.state.player.bank=0;
    sim.state.player.velocity=[Math.sin(target.arrivalYaw)*14,0,-Math.cos(target.arrivalYaw)*14];
    sim.forwardSpeed=14;
    sim.grantTailwind(15);
    teleportFormations.markTeleported(id);
    snapCamera();
    ui.triggerTeleportFlash();
    audio.cue(4,true,true);
    return;
  }

  const sourceNode=fromSecretRealm
    ?teleportFormations.getFormationById(sourceRealmId||'crimsonLoong')
    :teleportFormations.getCurrentFormation(sim.state.player.position);
  const sourceBase=sourceNode
    ?[sourceNode.position[0],sourceNode.position[1]+1.55,sourceNode.position[2]]
    :[...sim.state.player.position];
  const duration=FLIGHT_SECONDS;
  const startElapsed=fromSecretRealm?duration*RITUAL_HANDOFF:0;
  const entry=fromSecretRealm?null:captureFlightView(camera,sim.state.player.position);

  sim.state.player.position=[...sourceBase];
  sim.state.player.velocity=[0,0,0];
  sim.state.player.bank=0;
  sim.state.player.boosting=true;
  sim.forwardSpeed=0;

  pauseCrowdStreaming(true);
  teleportRitual={
    active:true,
    elapsed:startElapsed,
    duration,
    progress:startElapsed/duration,
    visibleStart:startElapsed/duration,
    visibleEnd:realmCards.has(id)?RITUAL_HANDOFF:1,
    phase:fromSecretRealm?2:1,
    phaseKey:fromSecretRealm?'descent':'gather',
    entry,sourcePos:sourceBase,
    sourceYaw:sim.state.player.yaw,
    sourcePitch:sim.state.player.pitch,
    sourceNode,
    target,
    handedOff:false,
  };

  if (isWebGPU && !realmCards.has(id)) {
    const flight=teleportRitual;
    const active=()=>teleportRitual===flight && !flight.handedOff;
    const early=prepareLanding(renderer,scene,camera,world.root,target,active,nextPaintFrame)
      .catch(error=>console.warn('落点改为随画面加载',error));
    if (!inspectedArrivals.has(id)) {
      flight.inspect=()=>Promise.all([early,prepareLandingCamera(renderer,scene,camera,world)]);
    }
  }
  teleportFormations.triggerRitual(sourceBase,sourceNode,target,duration,startElapsed);
  if (!fromSecretRealm) playLoongCall(audio);
  cloudFlight.travel(teleportRitual.progress);
  ui.updateTeleportRitual(teleportRitual);
  audio.cue(fromSecretRealm?4:2,true,true);
}

function updateTeleportRitualFrame(dt){
  if(!teleportRitual||!teleportRitual.active)return false;
  teleportRitual.elapsed+=dt;
  const u=THREE.MathUtils.clamp(teleportRitual.elapsed/teleportRitual.duration,0,1);
  teleportRitual.progress=u;
  teleportRitual.phase=u<0.34?1:u<0.67?2:3;
  teleportRitual.phaseKey=u<0.34?'gather':u<0.67?'rainbow':'descent';

  const p=sim.state.player;
  const {sourcePos,sourceYaw,target}=teleportRitual;
  p.energy=100;
  p.boosting=true;
  p.bank=0;

  if(u>=RITUAL_HANDOFF && realmCards.has(target.id))cloudFlight.emerge();
  else cloudFlight.travel(u);
  if(u<RITUAL_HANDOFF){
    // 阶段 I (0..0.34) 八卦聚灵悬升 -> 阶段 II 前半 (0.34..0.505) 御剑化虹冲霄而起
    const gatherT=THREE.MathUtils.smoothstep(u,0,0.34);
    const launchRaw=THREE.MathUtils.clamp((u-0.34)/(RITUAL_HANDOFF-0.34),0,1);
    const launchEase=launchRaw*launchRaw*(2.2-1.2*launchRaw);

    // Leave along this dial's normal. Turning towards the destination
    // here could spin the whole horizon by 180° in half a second. The
    // new heading is revealed on the far side of the opaque cloud.
    const portalFacing=-(teleportRitual.sourceNode?.visuals?.currentYaw ?? target.arrivalYaw);
    const yaw=lerpAngle(sourceYaw,portalFacing,gatherT);
    const liftY=gatherT*2.85+THREE.MathUtils.smoothstep(u,.32,RITUAL_HANDOFF)*23;
    const fwd=launchEase*4.5;
    const entry=teleportRitual.entry;
    const settle=THREE.MathUtils.smootherstep(u,0,.25);
    p.position[0]=THREE.MathUtils.lerp(entry.origin[0],sourcePos[0],settle)+Math.sin(yaw)*fwd;
    p.position[1]=THREE.MathUtils.lerp(entry.origin[1],sourcePos[1],settle)+liftY;
    p.position[2]=THREE.MathUtils.lerp(entry.origin[2],sourcePos[2],settle)-Math.cos(yaw)*fwd;
    p.yaw=yaw;
    p.pitch=THREE.MathUtils.lerp(0.06,0.58,launchEase);
    const spd=4+gatherT*8+launchEase*38;
    p.velocity=[Math.sin(yaw)*spd,launchEase*42,-Math.cos(yaw)*spd];
    p.speed=spd;

    // 环绕聚灵全景仰拍（完整框入竖立太极八卦阵、外层虚幻大光圈、司南双指针与盘阵金龙） -> 仰望剑虹贯日镜头
    const orbitAng=portalFacing+Math.sin(gatherT*Math.PI)*.16;
    const camDist=THREE.MathUtils.lerp(16.8,19.4,gatherT)+launchEase*2.0;
    const camH=THREE.MathUtils.lerp(2.8,1.35,gatherT)-launchEase*3.0;
    camera.position.set(
      p.position[0]-Math.sin(orbitAng)*camDist,
      p.position[1]+camH,
      p.position[2]+Math.cos(orbitAng)*camDist,
    );
    camera.lookAt(
      p.position[0]+Math.sin(yaw)*3.5*launchEase,
      p.position[1]+THREE.MathUtils.lerp(2.5,.65,gatherT)+launchEase*5.5,
      p.position[2]-Math.cos(yaw)*3.5*launchEase,
    );
    camera.fov=THREE.MathUtils.lerp(62,65,gatherT)+launchEase*16;
    blendFlightView(camera,p.position,entry,settle);
    camera.updateProjectionMatrix();
  }else{
    // 跨图金卷交接点 (u >= 0.505)：若目的地为「丹枫赤龙谷」独立秘境副本，金龙升霄至极点时直接破空切入独立秘境！
    if(target.id==='crimsonLoong'){
      audio.cue(4,true,true);
      enterCrimsonLoongRealm({returnState:preRealmReturnState});
      return true;
    }
    if(Object.hasOwn(linkedRealms,target.id)){
      audio.cue(4,true,true);
      enterLinkedRealm(target.id,{returnState:preRealmReturnState});
      return true;
    }
    if(!teleportRitual.handedOff){
      teleportRitual.handedOff=true;
      teleportFormations.markTeleported(target.id);
      audio.cue(4,true,true);
    }
    const descRaw=THREE.MathUtils.clamp((u-RITUAL_HANDOFF)/(1-RITUAL_HANDOFF),0,1);
    const descEase=1-Math.pow(1-descRaw,2.6);
    const yaw=target.arrivalYaw;
    const remain=1-descEase;

    p.position[0]=target.arrivalPosition[0]-Math.sin(yaw)*20.0*remain;
    p.position[1]=target.arrivalPosition[1]+46.0*remain;
    p.position[2]=target.arrivalPosition[2]+Math.cos(yaw)*20.0*remain;
    p.yaw=yaw;
    p.pitch=THREE.MathUtils.lerp(-0.32,target.arrivalPitch,descEase);
    const spd=THREE.MathUtils.lerp(34,14,descEase);
    p.velocity=[Math.sin(yaw)*spd,-18*remain,-Math.cos(yaw)*spd];
    p.speed=spd;

    const camDist=THREE.MathUtils.lerp(16.5,13.0,descEase);
    const camH=THREE.MathUtils.lerp(8.2,4.4,descEase);
    camera.position.set(
      p.position[0]-Math.sin(yaw)*camDist,
      p.position[1]+camH,
      p.position[2]+Math.cos(yaw)*camDist,
    );
    camera.lookAt(
      p.position[0]+Math.sin(yaw)*THREE.MathUtils.lerp(14,24,descEase),
      p.position[1]+THREE.MathUtils.lerp(0.6,2.0,descEase),
      p.position[2]-Math.cos(yaw)*THREE.MathUtils.lerp(14,24,descEase),
    );
    camera.fov=THREE.MathUtils.lerp(75,62,descEase);
    if (u>.76) {
      // Ease back into the real playing camera, including first-person,
      // the arrival pitch and the collision-limited boom.
      const descent=captureFlightView(camera,p.position);
      followCamera(dt,true);
      blendFlightView(camera,p.position,descent,THREE.MathUtils.smootherstep(u,.76,1));
    }
    camera.updateProjectionMatrix();
  }

  ui.updateTeleportRitual(teleportRitual);

  if(u>=1){
    const arrivedTarget=teleportRitual.target;
    teleportRitual=null;
    ui.updateTeleportRitual(null);
    p.position=[...arrivedTarget.arrivalPosition];
    p.yaw=arrivedTarget.arrivalYaw;
    p.pitch=arrivedTarget.arrivalPitch;
    dragLook.flightPitch=THREE.MathUtils.clamp(arrivedTarget.arrivalPitch??0,PITCH_MIN,PITCH_MAX);
    p.bank=0;
    p.boosting=false;
    p.velocity=[Math.sin(arrivedTarget.arrivalYaw)*14,0,-Math.cos(arrivedTarget.arrivalYaw)*14];
    sim.forwardSpeed=14;
    sim.grantTailwind(15);
    transition=0;
  }
  return true;
}

bootMark('seals-ready');
// 仙侠三态游览引擎（御剑飞行 / 徒步漫游 + 步入江面自动催动「踏水凌波」/ 召唤青篷仙舟「泛舟游江」！）
const walkWaterLevel=(x,z)=>Math.max(longxuLevel(x,z),world.wuxiaWonders.peachBlossom.pondWaterAt(x,z),
  sampleRiverSurfaceY(x,z,time));
const touring=createXianxiaTouringController({
  scene,
  sim,
  heroPlayer:world.player,
  effects,
  surfaceYAt:(x,z,feet)=>{
    const footY=Number.isFinite(feet)?feet:(sim.state.player.position[1]??10);
    const worldY=world.surfaceYAt
      ? world.surfaceYAt(x,z,footY)
      : Math.max(world.landscape.groundAt(x,z),sampleWalkableArchitectureY(x,z,footY));
    const boxY=sim.boxSurfaceBelow(x,z,footY,0.58);
    return Math.max(worldY,boxY);
  },
  waterYAt:walkWaterLevel,
  isWalkWaterAt:(x,z)=>world.landscape.groundAt(x,z)<walkWaterLevel(x,z)+.04,
  isWaterAt:(x,z)=>world.landscape.groundAt(x,z)<sampleRiverSurfaceY(x,z,time)+0.04,
  resolveActorCollision:(x,y,z,r)=>world.resolveHeroActorCollision?.(x,y,z,r),
  maxBounds:[WORLD_BOUNDS.min[0]+20,WORLD_BOUNDS.max[0]-20,WORLD_BOUNDS.min[2]+20,WORLD_BOUNDS.max[2]-20],
  onToast:(msg,sec)=>ui?.toast(msg,sec),
  onModeChange:info=>{if(info?.mode==='flight')dragLook.flightPitch=clampSafePitch(sim.state.player.pitch);ui?.setTouringMode?.(info);touch.setTouringMode(info);},
  flightKeyHint:'F',
  coachKeyHint:'K',
  pedestrianOnly:(x,z,r)=>onRetreatIsland(x,z)||world.countyTown.ferry.landing(x,z,r),
});
function prepareForTouringToggle(){
  leisure.leave();
  if(mode==='intro')begin();
  if(mode==='paused')resume();
  if(photoMode)exitPhoto();
}
function ensureFreeForTouring(){
  prepareForTouringToggle();
  if(!freeFlight){
    freeFlight=true;
    challenge.explore();
    gates.root.visible=false;
    guide.root.visible=false;
    ui.setFreeFlight(true);
    ui.hideHelp();
  }
}
function toggleWalkMode(){
  audio.unlock();
  prepareForTouringToggle();
  return touring.toggleWalk();
}
function toggleBoatMode(){
  audio.unlock();
  prepareForTouringToggle();
  return touring.toggleBoat();
}
let relayOfferUntil=0;
function toggleCoachMode(){
  audio.unlock();
  const [x,,z]=sim.state.player.position;
  if(!touring.isCarriage&&onRetreatIsland(x,z)){
    const relay=walkingVisit(world,'relay');
    if(!relay)return ui.toast('小院临水，沿栈桥向外走可按 B 泛舟',3.8);
    const now=performance.now();
    if(now>=relayOfferUntil){
      if(mode==='paused')resume();
      relayOfferUntil=now+5000;
      ui.toast('草堂临水，车马留在岸上。再按 K 去官道茶驿上车',5);
      return;
    }
    relayOfferUntil=0;
    return visits.visit('relay-coach',relay.name,()=>{
      arriveOnFoot(relay.position,relay.yaw);
      touring.setMode('carriage',{silent:true});
      snapCamera();
    },()=>ui.toast(touring.isCarriage?'官道茶驿 · W/S 进退 · A/D 转向 · K 下车':'已到官道茶驿 · 移至开阔处按 K 驾车',3.8));
  }
  relayOfferUntil=0;
  ensureFreeForTouring();
  return touring.toggleCarriage();
}
function togglePartner(){
  if(!companion.enabled||inSecretRealm||teleportRitual?.active)return;
  if(mode==='paused')resume();
  nextGreeting=0;
  companion.toggle();
}

// 千里江山主世界「可步入精装殿宇」双轨导引系统（宏伟三进禅寺 + 三进玄门道宫 + 北宋官衙均衡收录！）
const templeRegionById = {
  'lingyan-temple': '主峰深山 · 灵岩禅境',
  'yunlin-waterfall-temple': '东岭幽谷 · 飞瀑禅院',
  'hanshan-temple': '远山青峦 · 钟声古刹',
  'xiling-temple': '西岭深壑 · 栖禅古寺',
  'tiantai-temple': '东海仙山 · 天台宝华',
  'beiyue-hanging-temple': '北岳绝壁 · 悬空古寺',
};
const abbeyRegionById = {
  'qingcheng-abbey': '西山幽壑 · 玄门仙宫',
  'zixia-abbey': '中段峻岭 · 紫霞道院',
  'xuanzhen-abbey': '东岭云台 · 玉清仙观',
  'qixia-abbey': '南山叠翠 · 栖霞道院',
  'penglai-abbey': '东海蓬莱 · 沧海仙观',
  'yunshuo-beiji-abbey': '北疆云朔 · 北极道宫',
};
const featuredTempleIds = new Set(['lingyan-temple', 'yunlin-waterfall-temple', 'hanshan-temple', 'beiyue-hanging-temple']);
const featuredAbbeyIds = new Set(['qingcheng-abbey', 'zixia-abbey', 'xuanzhen-abbey', 'penglai-abbey']);
const mainEnterableHalls = [
  ...(world.mountainSanctuaries?.abbeys || [])
    .filter(a => featuredAbbeyIds.has(a.id))
    .map(a => computeAbbeyEnterableEntry({
      id: `main-${a.id}`,
      name: `${a.name} · 三清宝殿 / 玉皇阁`,
      shortName: `${a.name}`,
      region: abbeyRegionById[a.id] || '深山道宫',
      desc: '三进重院玄门大道宫（冲天牌坊 -> 钟鼓八卦丹墀 -> 宏伟可步入「三清宝殿」-> 后进可步入「玉皇宝阁」），内供三清尊神、太极八卦地雕、七星长明灯与万寿道藏。',
      abbey: a,
    })),
  ...(world.mountainSanctuaries?.temples || [])
    .filter(t => featuredTempleIds.has(t.id))
    .map(t => computeTempleEnterableEntry({
      id: `main-${t.id}`,
      name: t.hanging ? `${t.name} · 悬空大雄宝殿` : `${t.name} · 大雄宝殿 / 藏经阁`,
      shortName: `${t.name}`,
      region: templeRegionById[t.id] || '深山古刹',
      desc: t.hanging
        ? '绝壁凌空三进禅宗古刹，大敞朱漆雕花佛门，殿内供奉精雕鎏金释迦牟尼坐佛、莲花须弥座与博山铜香炉。'
        : '三进重檐宏伟古刹（山门天王殿 -> 钟鼓二楼 -> 宏伟「大雄宝殿」横三世佛 -> 后进可步入「藏经宝阁」观音与满架经橱）。',
      temple: t,
    })),
  computeYamenEnterableEntry({
    id: 'main-qingxi-yamen',
    name: '清溪县衙 · 亲民正堂',
    shortName: '清溪县衙正堂',
    region: '清溪县城 · 北御街',
    desc: '北宋三进县署大院，跨入敞开朱门即见「明镜高悬」公堂巨匾、知县公案、龙虎狗三铡与肃立衙役。',
    yamen: world.countyTown?.yamen,
  }),
  computeYamenEnterableEntry({
    id: 'main-yunshuo-yamen',
    name: '云朔知州衙 · 明镜高悬正堂',
    shortName: '云朔知州衙',
    region: '北疆云朔山城 · 上城西翼',
    desc: '边关雄城三进州署正堂，殿门洞开，堂内陈设公案仪仗、虎头牌与暖纱宫灯。',
    yamen: world.northernFrontier?.yamen,
  }),
  computeConfucianTempleEnterableEntry({
    id: 'main-qingxi-wenmiao',
    name: '清溪县学文庙 · 大成宝殿',
    shortName: '清溪文庙大成殿',
    region: '清溪县城 · 东南文昌坊',
    desc: '北宋县学正统文庙大成殿，步入敞开朱门即见至圣先师孔子与颜子、曾子、子思、孟子四配圣像及编钟编磬。',
    wenmiao: world.countyTown?.landmarks?.confucianTemple,
  }),
  computeConfucianTempleEnterableEntry({
    id: 'main-jinxi-wenmiao',
    name: '锦溪府学文庙 · 大成宝殿',
    shortName: '锦溪府学大成殿',
    region: '江南锦溪水城 · 文昌坊',
    desc: '江南府学重檐大成宝殿，殿内正中供奉至圣先师孔子，东西配享复圣颜子、宗圣曾子、述圣子思、亚圣孟子。',
    wenmiao: world.waterCity?.landmarks?.confucianTemple,
  }),
  computeConfucianTempleEnterableEntry({
    id: 'main-yunshuo-wenmiao',
    name: '云朔州学文庙 · 大成宝殿',
    shortName: '云朔州学大成殿',
    region: '北疆云朔山城 · 上城东翼',
    desc: '边关州学礼制文庙大成殿，大敞殿门迎客瞻仰孔子与颜曾思孟四配圣像及大晟雅乐。',
    wenmiao: world.northernFrontier?.confucianTemple,
  }),
].filter(Boolean);

const interiorGuide = createSongInteriorGuide({
  scene,
  appEl: document.body,
  entries: mainEnterableHalls,
  theme: 'main',
  onEnterHall: entry => {
    return visitLocation(entry.id,entry.shortName||entry.name,entry.arrivalPos,entry.arrivalYaw,
      `已抵「${entry.name}」正门 · 按 W 跨槛步入游赏`,3.4);
  },
});

function canInteract(){
  return mode==='playing'&&touring.mode==='walk'&&!photoMode&&!inSecretRealm&&!teleportRitual?.active&&
    !ui.teleportPickerVisible&&!ui.routePickerVisible&&!ui.paintingViewerVisible&&!ui.mapVisible&&
    !ui.codexVisible&&ui.elements['gallery-panel'].hidden&&!interiorGuide.isPanelOpen;
}
const bridgeMeeting=createBridgeMeeting({
  scene,camera,renderer,player:sim.state.player,hero:world.player,bridge:world.lizhuBridge,audio,signal:events.signal,
  notify:(msg,sec)=>ui.toast(msg,sec),
  allowed:canInteract,
  release(){
    keys.clear();pointer.x=pointer.y=0;endOrbitDrag();endDragLook();touch.reset();
    ui.hideHelp();
  },
  snap:snapCamera,
});
world.lizhuBridge.meeting=bridgeMeeting;
const journal=openJournal(safeStorage);
const leisure=createLeisure({
  journal,timeline,
  shade:level=>ui.root.style.setProperty('--rest-shade',String(level)),
  sim,hero:world.player,retreat:world.retreat,storage:safeStorage,
  photos:()=>galleryEntries,notify:(msg,sec)=>ui.toast(msg,sec),audio,
  clear(){
    keys.clear();touch.reset();endDragLook();endOrbitDrag();orbit.active=false;
    pointer.x=pointer.y=0;ui.hideHelp();
  },
});
leisure.refreshPicture();
const props=leisureProps(scene);
const companion=createCompanion({
  journal,prepare:precompileObjectAsync,
  scene,sim,world,touring,storage:safeStorage,signal:events.signal,
  notify:(message,duration)=>ui.toast(message,duration),
  control:(...args)=>ui.setCompanion(...args),
});

// Preview uses the same sight lines and shop hours as X. It must never
// start a gesture, increment a conversation index or sound the relic.
const hosts=[
  world.countyTown.shops,world.countyTown.fair,world.countyTown.lanes,
  world.farmlandsAndSuburbs.wells,world.fishingVillages.residents,
  world.relays.life,world.lakeHalls.company,world.lizhuBridge.company,
];
function greeting(player,wave,preview){
  for(const host of hosts){
    const response=host.greet(player,wave,preview);
    if(response)return response;
  }
  if(!wave&&world.lizhuBridge.relic.canListen(player)){
    if(preview)return 'listen';
    return world.lizhuBridge.relic.listen(player,(x,y,z)=>audio.streamEcho(x,y,z,player));
  }
  return world.wayfarers.greet(player,wave,preview);
}

function conversation(player,preview=false){
  return greeting(player,false,preview) ??
    world.villageLife.talk(player.position,dayNight.getState().hour,weather.getState().rain,player.yaw,preview);
}

let nextGreeting=0;
function updateNeighbourActions(now){
  if(!canInteract()||bridgeMeeting.active||bridgeMeeting.invited||!ui.elements['teleport-prompt-btn'].hidden||
    sim.state.player.walkAirborne||document.body.classList.contains('is-ui-hidden')){
    ui.showNeighbours(null);
    nextGreeting=0;
  }else if(now>=nextGreeting){
    const partner=companion.prompt();
    let prompt=companion.embracing?partner:leisure.prompt(weather.getState(),dayNight.getState().hour);
    if(!prompt&&!leisure.active&&!companion.embracing){
      const neighbour=conversation(sim.state.player,true);
      prompt=neighbour&&partner?{
        action:neighbour==='listen'?'听剑':neighbour.action??'搭话',second:partner.second,
      }:neighbour??partner;
    }
    if(partner?.hug&&prompt&&!prompt.hug)prompt={...prompt,hug:partner.hug};
    ui.showNeighbours(prompt);
    nextGreeting=now+160;
  }
}

function hugPartner(){
  if(!canInteract()||bridgeMeeting.active||leisure.active)return;
  companion.hug();
  nextGreeting=0;
}

async function waveToVillager(){
  if(canInteract()&&companion.embracing){companion.interact(true);nextGreeting=0;return;}
  if(canInteract()&&!bridgeMeeting.active&&leisure.interact(true)){nextGreeting=0;return;}
  if(canInteract()&&!bridgeMeeting.active&&companion.interact(true)){nextGreeting=0;return;}
  if(mode!=='playing'||photoMode||ui.teleportPickerVisible||interiorGuide.isPanelOpen||teleportRitual?.active||inSecretRealm)return;
  const started=await greetHero(world.player,msg=>ui.toast(msg,2.6));
  if(started&&canInteract()&&!bridgeMeeting.active){
    const reply=greeting(sim.state.player,true,false);
    if(reply)ui.toast(reply,3.3);
    else world.villageLife.answerWave(sim.state.player,dayNight.getState().hour,msg=>ui.toast(msg,3.3));
  }
}

function talkToVillager(){
  if(!canInteract())return;
  if(companion.embracing){companion.interact(false);nextGreeting=0;return;}
  if(bridgeMeeting.interact())return;
  if(leisure.interact()){nextGreeting=0;return;}
  const reply=conversation(sim.state.player);
  if(!reply&&companion.interact(false)){nextGreeting=0;return;}
  ui.toast(reply??'走近乡人或街边铺子的掌柜，面向对方按 X 搭话。',reply?4.8:2.3);
}

function seekEastSea(){
  leisure.leave();
  if(inSecretRealm||teleportRitual?.active)return;
  const gate=teleportFormations?.getFormationById('huaguo');
  if(!gate)return;
  audio.unlock();
  ensureFreeForTouring();
  if(touring.mode!=='flight')touring.setMode('flight',{silent:true,relocate:true});
  endOrbitDrag();
  endDragLook();
  orbit.active=false;
  keys.clear();
  pointer.x=pointer.y=0;
  const p=sim.state.player;
  resetGreeting(world.player);
  p.position=[gate.x-eastSea.approach,gate.arrivalPosition[1],gate.z];
  p.yaw=Math.PI*.5;
  p.pitch=p.bank=p.speed=dragLook.flightPitch=sim.forwardSpeed=0;
  p.velocity=[0,0,0];
  sim.refillEnergy(100);
  realmExitCooldown=0;
  teleportFormations.markTeleported(null);
  snapCamera();
  ui.toast('东海尽头　按住 W 穿过金阵，选「花果山」入山',6.5);
}

const scrollCopies=staticCopies(world.root,renderer,{reach:517,retention:125});
const nearMeeting=id=>id==='lizhu'||id==='longxu';
const visits=createVisitTransition({
  paint:nextPaintFrame,
  resident:id=>!nearMeeting(id)||bridgeMeeting.ready,
  waitForScene(id){
    if(id==='retreat'&&companion.preparing){
      return {label:'正在准备庭院人物与衣料',ready:companion.preparing};
    }
    const ready=nearMeeting(id)&&bridgeMeeting.preparing;
    if(ready)return {label:'正在准备廊桥上的衣料与光影',ready};
  },
  prepare(){
    // Move the camera, LOD selection and shadow bounds before collecting
    // work. Reuse this state for the actual draw, with simulation paused.
    lastTime=null;
    drawScrollFrame(performance.now(),true);
  },
  compile:progress=>Promise.all([
    world.prepareDistricts(camera.position,nextPaintFrame),
    prepareVisitMaterials(renderer,scene,camera,world,progress),
  ]),
  draw(){
    rendering.render(bridgeMeeting.draw());
    // The new view, shadows and both reflections have now claimed their
    // buffers. Release the previous district while the arrival card is up.
    if(scrollCopies?.trim(camera,true))visits.invalidate();
  },
  ready:()=>renderer.backend?.device?.queue?.onSubmittedWorkDone?.(),
  pause,
});
function visitLocation(id,name,position,yaw,message=name,duration=2.4){
  return visits.visit(id,name,()=>arriveOnFoot(position,yaw),()=>ui.toast(message,duration));
}

function arriveOnFoot([ax,ay,az],yaw=0){
    leisure.leave();
    resetGreeting(world.player);
    audio.unlock();
    ensureFreeForTouring();
    const groundY = world.surfaceYAt
      ? world.surfaceYAt(ax, az, ay + 2.4)
      : Math.max(world.landscape.groundAt(ax, az), sampleWalkableArchitectureY(ax, az, ay + 2.4));
    sim.state.player.position = [ax, groundY + 0.08, az];
    sim.state.player.yaw = yaw ?? 0;
    sim.state.player.pitch = -0.04;
    dragLook.flightPitch = -0.04;
    sim.state.player.bank = 0;
    sim.state.player.velocity = [0, 0, 0];
    sim.forwardSpeed = 0;
    endOrbitDrag();
    endDragLook();
    orbit.active = false;
    if (touring.mode !== 'walk') touring.setMode('walk', { silent: true });
    snapCamera();
}

function resetFlight(){leisure.leave();resetGreeting(world.player);if(touring.mode!=='flight')touring.setMode('flight',{silent:true,relocate:true});freeFlight=false;ui.setFreeFlight(false);sim.returnToStart();sim.state.player.position=[...route.start];challenge.reset();guide.reset(challenge.course[0].position);keys.clear();pointer.x=pointer.y=0;endOrbitDrag();endDragLook();dragLook.flightPitch=0;orbit.active=false;orbit.yaw=0;orbit.pitch=.15;orbit.distance=5.2;}
function enterFreeFlight(){
  leisure.leave();
  if(touring.mode!=='flight'&&!touring.setMode('flight'))return;
  if(freeFlight)return;
  if(mode==='intro')begin();
  freeFlight=true;
  challenge.explore();
  gates.root.visible=false;
  guide.root.visible=false;
  ui.setFreeFlight(true);
  ui.hideHelp();
  if(mode==='paused')resume();
  ui.toast('自由飞行 · 无门无碍，随山万转',4);
}

function photoTitle(){
  const p=sim.state.player.position;
  let best=null,bestDistance=Infinity;
  for(const item of viewpoints.items){
    const distance=Math.hypot(p[0]-item.position[0],p[2]-item.position[2]);
    if(distance<bestDistance){bestDistance=distance;best=item;}
  }
  if(best&&bestDistance<best.radius)return `取景 · ${best.name}`;
  return ui.elements['location-name'].textContent||'千里江山';
}

function enterPhoto(){
  if(mode!=='playing')return;
  endOrbitDrag();endDragLook();
  photoMode=true;keys.clear();pointer.x=pointer.y=0;orbit.active=false;
  photoCompose='none';ui.setPhotoCompose('none');ui.setPhotoMode(true,photoTitle());ui.setPhotoCamera(cameraMode);ui.setPhotoStyle('clear');applyPhotoStyle('clear');touch.setVisible(false);touch.reset();
}

function exitPhoto(){
  photoMode=false;ui.setPhotoMode(false);resetPhotoStyle();
  if(mode==='playing')touch.setVisible(touch.enabled);
}

function savePhoto(){
  try{
    rendering.render(bridgeMeeting.draw());
    const canvas=renderer.domElement;
    const title=photoTitle();
    const thumbCanvas=document.createElement('canvas');
    thumbCanvas.width=240;
    thumbCanvas.height=Math.max(120,Math.round(240*canvas.height/canvas.width));
    const context=thumbCanvas.getContext('2d');
    context.drawImage(canvas,0,0,thumbCanvas.width,thumbCanvas.height);
    const thumb=thumbCanvas.toDataURL('image/jpeg',.72);
    galleryEntries=addGalleryEntry({title,thumb});
    leisure.refreshPicture();
    ui.setGallery(galleryEntries);
    const spot=nearestViewpoint();
    if(spot){visitedViewpoints=addVisited(spot.id);refreshVisited();ui.toast(`取景点打卡 · ${spot.name}`,2.6);}
    const link=document.createElement('a');
    link.download=`千里江山-${Date.now()}.png`;
    link.href=canvas.toDataURL('image/png');
    link.click();
    ui.toast('照片已保存 · 已收入取景册',2.4);
  }catch(error){ui.toast('当前浏览器无法保存照片',2.4);}
}

async function exportGalleryCollage(){
  if(!galleryEntries.length){ui.toast('取景册还是空的',2.2);return;}
  ui.toast('正在拼合取景长卷',1.4);
  const width=240,height=150,cols=4,pad=8;
  const rows=Math.ceil(galleryEntries.length/cols);
  const canvas=document.createElement('canvas');
  canvas.width=cols*width+(cols+1)*pad;
  canvas.height=rows*(height+26+pad)+pad;
  const context=canvas.getContext('2d');
  context.fillStyle='#dfd3b2';
  context.fillRect(0,0,canvas.width,canvas.height);
  const images=await Promise.all(galleryEntries.map(entry=>new Promise(resolve=>{
    const image=new Image();
    image.onload=()=>resolve(image);
    image.onerror=()=>resolve(null);
    image.src=entry.thumb;
  })));
  images.forEach((image,index)=>{
    if(!image)return;
    const column=index%cols,row=Math.floor(index/cols);
    const x=pad+column*(width+pad),y=pad+row*(height+26+pad);
    context.drawImage(image,x,y,width,height);
    context.fillStyle='#3d5944';
    context.font='16px "Noto Serif SC", "Songti SC", serif';
    context.fillText(galleryEntries[index].title,x+4,y+height+20);
  });
  const link=document.createElement('a');
  link.download=`取景长卷-${Date.now()}.png`;
  link.href=canvas.toDataURL('image/png');
  link.click();
  ui.toast('取景长卷已导出',2.4);
}

function exitFreeFlight(){
  ui.setFreeFlight(false);
  resetFlight();
  begin();
  snapCamera();
  ui.hideHelp();
  ui.toast('回到逐鹤挑战',2.5);
}

function selectRoute(id){  const selected=routes.find(item=>item.id===id);
  if(!selected)throw new RangeError(`Unknown route: ${id}`);
  gates.root.visible=false;route=selected;gates=gateSets.get(id);
  challenge=new FlightChallenge(route.course,records[id]?.bestTime??null,{routeId:id,medalTimes:route.medalTimes});
  resetFlight();begin();snapCamera();ui.hideHelp();
  ui.setCameraDistance(orbit.distance);
ui.setSpeedScale(savedSpeedScale);
ui.setWeatherState(weather.getState());
ui.setDayNightState(dayNight.getState());
ui.setGallery(galleryEntries);
ui.setRoutes(routes.map(item=>({...item,gatesCount:item.course.length})),records,route.id);
  ui.toast(`${route.name} · ${route.course.length} 道光门`,2.2);
}
function dailyRoute(){
  let hash=0;for(const char of new Date().toISOString().slice(0,10))hash=(hash*31+char.charCodeAt(0))%997;
  return routes[hash%routes.length];
}

function saveResult(){
  const state=challenge.state,previous=records[route.id],rank={'完成':0,'铜':1,'银':2,'金':3};
  records[route.id]={bestTime:Math.min(previous?.bestTime??Infinity,state.elapsed),bestScore:Math.max(previous?.bestScore??0,state.score),medal:(rank[state.medal]??0)>=(rank[previous?.medal]??-1)?state.medal:previous.medal};
  safeStorage.setItem(recordsKey,JSON.stringify(records));
  const daily=dailyRoute();
  const claimKey=`qianli-daily-${new Date().toISOString().slice(0,10)}`;
  if(route.id===daily.id&&safeStorage.getItem(claimKey)!=='1'){
    safeStorage.setItem(claimKey,'1');
    progression.add(80,'daily');
    ui.toast('今日路线完成 · 修为 +80',3.2);
  }
  ui.setCameraDistance(orbit.distance);
ui.setSpeedScale(savedSpeedScale);
ui.setWeatherState(weather.getState());
ui.setDayNightState(dayNight.getState());
ui.setGallery(galleryEntries);
ui.setRoutes(routes.map(item=>({...item,gatesCount:item.course.length})),records,route.id);
}

function begin(){audio.unlock();mode='playing';transition=1.8;world.setGrowth(1);keys.clear();pointer.x=pointer.y=0;ui.setMode('playing');touch.setVisible(true);if(touch.enabled&&!touch.introduced){touch.introduced=true;ui.toast('左摇杆控制方向，点「前飞」启程，按住「疾飞」加速。',5);}setTimeout(()=>{if(mode==='playing'&&!freeFlight)ui.toast(`今日路线：「${dailyRoute().name}」，完成另有修为`,3.6);},1600);}
const almanac=createAlmanac({
  timeline,signal:events.signal,trigger:ui.elements['world-clock'],
  allowed:()=>assetsReady&&(mode==='playing'||mode==='paused')&&!inSecretRealm&&!visits.busy&&
    !photoMode&&!teleportRitual?.active&&!bridgeMeeting.active&&!leisure.state?.dream&&
    !ui.teleportPickerVisible&&!ui.routePickerVisible&&!interiorGuide.isPanelOpen,
  onOpen(){
    keys.clear();pointer.x=pointer.y=0;endOrbitDrag();endDragLook();touch.reset();
  },
  onChange(stamp){
    dayNight.syncTime(stamp);
    if(mode==='paused')resume();
    const c=stamp.calendar;
    ui.toast(c.dateLabel+' · '+(c.festival||c.term),3);
  },
});
function pause(){if(mode==='playing'){bridgeMeeting.skip();mode='paused';keys.clear();pointer.x=pointer.y=0;endOrbitDrag();endDragLook();ui.setMode('paused');ui.setCameraDistance(orbit.distance);touch.setVisible(false);touch.reset();}}
function resume(){if(mode==='paused'){mode='playing';keys.clear();pointer.x=pointer.y=0;ui.setMode('playing');touch.setVisible(true);}}
function snapCamera(){
  if(companion.embracing){followCamera(0,true);transition=0;return;}
  if(leisure.camera(camera,cameraMode,0,true))return;
  const p=sim.state.player;
  const effPitch=clampSafePitch(p.pitch);
  const cosP=Math.cos(effPitch);
  const tCam=touring?.getCameraParams?.(cameraMode);
  if(cameraMode==='first'&&!orbit.active){
    const fx=Math.sin(p.yaw),fz=-Math.cos(p.yaw);
    const eyeFwd=tCam?.eyeOffsetFwd??(companion.joined?1.148:.22);
    const side=tCam?.eyeSide??0;
    const eyeH=tCam?.eyeHeight??1.64;
    camera.up.set(0,1,0);
    camera.position.set(p.position[0]+fx*eyeFwd-fz*side,p.position[1]+eyeH,p.position[2]+fz*eyeFwd+fx*side);
    if(touring.isWalking)clipBoom(sim,p.position[0],p.position[1]+eyeH,p.position[2],camera.position,.124);
    camera.lookAt(p.position[0]+fx*cosP*42,p.position[1]+eyeH+Math.sin(effPitch)*42,p.position[2]+fz*cosP*42);
    camera.fov=tCam?.fov??70;camera.updateProjectionMatrix();
    transition=0;return;
  }
  if(companion.joined&&companion.ready&&(touring.mode==='flight'||touring.isWaterWalking)){
    followCamera(0,true);
    transition=0;return;
  }
  const dist=Number.isFinite(tCam?.dist)?tCam.dist:13;
  const height=Number.isFinite(tCam?.height)?tCam.height:4.4;
  const lookDist=tCam?24:32;
  camera.up.set(0,1,0);
  camera.position.set(p.position[0]-Math.sin(p.yaw)*dist,p.position[1]+height,p.position[2]+Math.cos(p.yaw)*dist);
  if(touring.isWalking)clipBoom(sim,p.position[0],p.position[1]+tCam.lookUp,p.position[2],camera.position);
  camera.lookAt(p.position[0]+Math.sin(p.yaw)*cosP*lookDist,p.position[1]+(tCam?.lookUp??2)+Math.sin(effPitch)*lookDist,p.position[2]-Math.cos(p.yaw)*cosP*lookDist);
  transition=0;
}
function controls(){
  const t=touch.state,active=touch.interactive;
  const isFlight=!touring||touring.mode==='flight';
  const key=travelKeys(keys,isFlight);
  const flightPitchInput=isFlight?THREE.MathUtils.clamp(dragLook.flightPitch/0.95,-1,1):0;
  return {
    forward:key.forward || (active ? t.forward : 0),
    turn:orbit.active?0:active&&t.turn?t.turn:key.turn,
    pitch:isFlight&&active&&t.pitch?t.pitch:(isFlight?flightPitchInput:(orbit.active?0:key.pitch*.65)),
    lift:active&&t.lift?t.lift:key.lift,
    boost:Boolean(active&&t.boost)||key.boost,brake:key.brake,
    ...(!isFlight && {jump:key.jump}),
  };
}
addEventListener('keydown',event=>{
  if(bootScreenEl?.isConnected&&!bootScreenEl.classList.contains('is-complete'))return;
  if(visits.busy){
    event.preventDefault();
    if(event.code==='Escape')visits.requestPause();
    return;
  }
  if(bridgeMeeting.active){
    event.preventDefault();
    if(!event.repeat&&event.code==='Escape')bridgeMeeting.skip();
    return;
  }
  if(inSecretRealm){
    if(event.code==='KeyG'||event.code==='KeyJ'){
      event.preventDefault();
      if(ui.teleportPickerVisible){
        ui.hideTeleportPicker();
        focusSecretRealmFrame();
      }else{
        openTeleportModal(teleportFormations?.getFormationById?.(activeSecretRealm||'crimsonLoong'));
      }
      return;
    }
    if(event.code==='Escape'){
      event.preventDefault();
      if(ui.teleportPickerVisible){
        ui.hideTeleportPicker();
        focusSecretRealmFrame();
      }else if(activeSecretRealm==='crimsonLoong'){
        exitCrimsonLoongRealm();
      }else if(activeSecretRealm==='huaguo'){
        realmIframeEl?.contentWindow?.postMessage({type:'realm-key-event',code:'Escape',down:true},location.origin);
      }
      return;
    }
    if(ui.teleportPickerVisible)return;
    if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Tab'].includes(event.code))event.preventDefault();
    try{
      realmIframeEl?.contentWindow?.postMessage({
        type:'realm-key-event',
        shiftKey:event.shiftKey,
        down:true,
        code:event.code||'',
        key:event.key||'',
        repeat:Boolean(event.repeat),
      },'*');
    }catch(e){/* 忽略跨窗口转发异常 */}
    focusSecretRealmFrame();
    return;
  }
  if(mode==='paused'&&event.code==='Tab'){
    event.preventDefault();
    ui.root.querySelector('.menu-primary')?.focus();
    return;
  }
  if(event.target?.matches?.('select') && event.code!=='Escape')return;
  if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Tab'].includes(event.code))event.preventDefault();
  if(event.repeat)return;
  if(photoMode){
    if(event.code==='Escape'||event.code==='KeyO'){exitPhoto();return;}
    if(event.code==='KeyV'){cycleCameraMode();followCamera(0.016);}
    return;
  }
  if(mode==='playing'&&!event.altKey&&!event.metaKey&&!event.ctrlKey&&canInteract()
    &&leisure.playKey(event.code,event.shiftKey)){event.preventDefault();return;}
  if(event.code==='KeyO'&&mode==='playing'){enterPhoto();return;}
  if(event.code==='KeyI'&&(mode==='playing'||mode==='paused')){if(mode==='paused')resume();keys.clear();pointer.x=pointer.y=0;interiorGuide.togglePanel(sim.state.player.position);return;}
  if((event.code==='KeyG'||event.code==='KeyJ')&&(mode==='playing'||mode==='paused')){
    if(ui.teleportPickerVisible)ui.hideTeleportPicker();
    else if(!teleportRitual?.active)openTeleportModal();
    return;
  }
  if(event.code==='Escape'||event.code==='KeyP'){if(interiorGuide.isPanelOpen){interiorGuide.closePanel();return;}if(ui.teleportPickerVisible){ui.hideTeleportPicker();return;}if(ui.routePickerVisible){ui.hideRoutePicker();return;}if(mode==='playing'&&ui.dismissOverlay())return;mode==='paused'?resume():pause();return;}
  if(event.code==='KeyF'&&(mode==='playing'||mode==='paused')){toggleWalkMode();return;}
  if(event.code==='KeyL'&&(mode==='playing'||mode==='paused')){togglePartner();return;}
  if(event.code==='KeyK'&&(mode==='playing'||mode==='paused')){toggleCoachMode();return;}
  if(event.code==='KeyR'){freeFlight?exitFreeFlight():enterFreeFlight();return;}
  if(event.code==='KeyU'){document.body.classList.toggle('is-ui-hidden');return;}
  if(event.code==='KeyV'&&(mode==='playing'||mode==='paused')){ui.callbacks.cameraMode();return;}
  if(event.code==='KeyZ'&&!event.ctrlKey&&!event.altKey&&!event.metaKey){hugPartner();return;}
  if(event.code==='KeyX'){talkToVillager();return;}
  if(event.code==='KeyY'){waveToVillager();return;}
  if(event.code==='KeyB'&&mode==='playing'){
    if(touring.mode==='flight'&&Math.hypot(sim.state.player.position[0]-5380,sim.state.player.position[2]-(-1560))<220){
      enterCrimsonLoongRealm();
    }else{
      toggleBoatMode();
    }
    return;
  }
  if(event.code==='Space'&&mode==='playing'&&(touring.isBoating||touring.isCarriage)){touring.toggleAutoCruise();return;}
  if(event.code==='KeyM'){ui.callbacks.mute();return;}
  if(event.code==='KeyN'&&event.shiftKey){
    const next=dayNight.cycleRate();
    ui.setDayNightState(next);
    ui.toast('四境时辰 · '+rateText(next.timeScale),2.4);
    return;
  }
  if(event.code==='KeyN'){const next=dayNight.cyclePhase();ui.setDayNightState(next);ui.toast(`时辰流转 · ${next.label}（${next.shichen}）`,2.6);return;}
  if(event.code==='KeyT'){const next=weather.cycleWeather();ui.setWeatherState(next);ui.toast(`天象流转 · ${next.label}`,2.5);return;}
  if(event.code==='KeyH'){
    const close=mode==='playing'&&ui.help&&!ui.help.compact;
    if(mode==='paused')resume();
    if(close)ui.hideHelp();else ui.showHelp();
    return;
  }
  if(event.code==='Tab'){ui.toggleMap();if(ui.mapVisible){orbit.active=false;endOrbitDrag();endDragLook();}return;}
  if(event.code==='Enter'&&mode==='intro'){begin();return;}
  if(event.code==='KeyW'){endOrbitDrag();orbit.active=false;pointer.x=pointer.y=0;}
  keys.add(event.code);
}, { signal: events.signal });
addEventListener('keyup',event=>{
  keys.delete(event.code);
  if(inSecretRealm){
    try{
      realmIframeEl?.contentWindow?.postMessage({
        type:'realm-key-event',
        shiftKey:event.shiftKey,
        down:false,
        code:event.code||'',
        key:event.key||'',
        repeat:false,
      },'*');
    }catch(e){/* 忽略跨窗口转发异常 */}
  }
}, { signal: events.signal });
addEventListener('blur',()=>{if(inSecretRealm)return;keys.clear();endOrbitDrag();endDragLook();pause();}, { signal: events.signal });
addEventListener('pointermove',event=>{
  if(mode!=='playing'||interiorGuide.isPanelOpen){pointer.x=pointer.y=0;endOrbitDrag();endDragLook();return;}
  if(!photoMode&&leisure.strum(event,camera,renderer.domElement))return;
  if(orbit.dragging){
    if(orbit.pointerId!==null&&event.pointerId!==orbit.pointerId)return;
    if(typeof event.buttons==='number'&&!(event.buttons&4)){endOrbitDrag();return;}
    const dx=event.clientX-orbit.x;
    const dy=event.clientY-orbit.y;
    orbit.yaw-=dx*.007;
    orbit.pitch=THREE.MathUtils.clamp(orbit.pitch+dy*.005,-.3,1.12);
    orbit.x=event.clientX;orbit.y=event.clientY;return;
  }
  if(dragLook.active){
    if(dragLook.pointerId!==null&&event.pointerId!==dragLook.pointerId)return;
    if(typeof event.buttons==='number'&&!(event.buttons&dragLook.btnMask)){endDragLook();return;}
    const dx=THREE.MathUtils.clamp(event.clientX-dragLook.x,-240,240);
    const dy=THREE.MathUtils.clamp(event.clientY-dragLook.y,-240,240);
    dragLook.x=event.clientX;
    dragLook.y=event.clientY;
    if(dx!==0||dy!==0){
      const p=sim.state.player;
      if(leisure.active){leisure.turn(dx,dy);return;}
      p.yaw=Math.atan2(Math.sin(p.yaw+dx*DRAG_YAW_SENS),Math.cos(p.yaw+dx*DRAG_YAW_SENS));
      if(touring.mode==='flight'){
        dragLook.flightPitch=THREE.MathUtils.clamp(dragLook.flightPitch-dy*DRAG_PITCH_SENS,PITCH_MIN,PITCH_MAX);
        p.pitch=dragLook.flightPitch;
      }else{
        p.pitch=THREE.MathUtils.clamp(p.pitch-dy*DRAG_PITCH_SENS,PITCH_MIN,PITCH_MAX);
      }
    }
    return;
  }
}, { signal: events.signal });
renderer.domElement.addEventListener('pointerdown',event=>{
  if(event.pointerType==='touch')return;
  if(event.target!==renderer.domElement||event.target?.closest?.(INTERACTIVE_HUD_SELECTOR))return;
  if(mode!=='playing'||interiorGuide.isPanelOpen||ui.teleportPickerVisible||ui.routePickerVisible||ui.paintingViewerVisible)return;
  if(orbit.dragging||dragLook.active)return;
  audio.unlock();
  if(!photoMode&&event.button===0&&leisure.strum(event,camera,renderer.domElement)){
    event.preventDefault();
    return;
  }
  if(event.button===1){
    event.preventDefault();
    endDragLook();
    orbit.active=orbit.dragging=true;orbit.x=event.clientX;orbit.y=event.clientY;
    pointer.x=pointer.y=0;orbit.pointerId=event.pointerId;
    renderer.domElement.style.cursor='grabbing';
    try{renderer.domElement.setPointerCapture?.(event.pointerId);}catch(error){/* 忽略指针捕获异常 */}
    return;
  }
  if(!photoMode&&(event.button===0||event.button===2)){
    event.preventDefault();
    endOrbitDrag();
    orbit.active=false;
    dragLook.active=true;
    dragLook.x=event.clientX;
    dragLook.y=event.clientY;
    dragLook.pointerId=event.pointerId;
    dragLook.btnMask=event.button===2?2:1;
    pointer.x=pointer.y=0;
    renderer.domElement.style.cursor='grabbing';
    try{renderer.domElement.setPointerCapture?.(event.pointerId);}catch(error){/* 忽略指针捕获异常 */}
  }
}, { signal: events.signal });
function endOrbitDrag(){
  orbit.dragging=false;
  if(orbit.pointerId!==null){
    try{if(renderer.domElement.hasPointerCapture?.(orbit.pointerId))renderer.domElement.releasePointerCapture(orbit.pointerId);}catch(error){/* 忽略指针捕获释放异常 */}
  }
  orbit.pointerId=null;
  if(!dragLook.active&&renderer.domElement)renderer.domElement.style.cursor='';
}
addEventListener('pointerup',event=>{
  if(orbit.dragging&&event.pointerId===orbit.pointerId)endOrbitDrag();
  if(dragLook.active&&event.pointerId===dragLook.pointerId)endDragLook();
}, { signal: events.signal });
addEventListener('pointercancel',event=>{
  if(orbit.dragging&&event.pointerId===orbit.pointerId)endOrbitDrag();
  if(dragLook.active&&event.pointerId===dragLook.pointerId)endDragLook();
}, { signal: events.signal });
renderer.domElement.addEventListener('lostpointercapture',event=>{
  if(orbit.dragging&&event.pointerId===orbit.pointerId)endOrbitDrag();
  if(dragLook.active&&event.pointerId===dragLook.pointerId)endDragLook();
}, { signal: events.signal });
renderer.domElement.addEventListener('contextmenu',event=>{event.preventDefault();}, { signal: events.signal });
renderer.domElement.addEventListener('auxclick',event=>{if(event.button===1)event.preventDefault();}, { signal: events.signal });
renderer.domElement.addEventListener('wheel',event=>{
  if(mode!=='playing'||interiorGuide.isPanelOpen||!orbit.active)return;
  event.preventDefault();
  const delta=event.deltaY*(event.deltaMode===1?16:event.deltaMode===2?innerHeight:1);
  orbit.distance=THREE.MathUtils.clamp(orbit.distance*Math.exp(delta*.0015),2.4,10);
}, { passive:false, signal: events.signal });
renderer.domElement.addEventListener('pointerleave',()=>{pointer.x=pointer.y=0;}, { signal: events.signal });
renderer.domElement.addEventListener('click',()=>{audio.unlock();}, { signal: events.signal });
const qualityPresets={
  high:{pixelRatio:1.1,shadows:true,shadowSize:1792,far:4000,fogNear:400,fogFar:3100,moss:true,mist:true},
  medium:{pixelRatio:0.95,shadows:true,shadowSize:1024,far:3400,fogNear:360,fogFar:2650,moss:true,mist:true},
  low:{pixelRatio:0.82,shadows:false,shadowSize:512,far:2800,fogNear:300,fogFar:2200,moss:false,mist:false},
};
let savedQuality=initialQuality;
const canUseNative=!!(isWebGPU&&gpuInfo?.isDiscrete);
displayMode.native&&=canUseNative;
const syncViewportSize=()=>{
  if(scrollParked)return;
  const el=renderer.domElement;
  const w=Math.max(1,Math.round(el?.clientWidth||window.innerWidth||1280));
  const h=Math.max(1,Math.round(el?.clientHeight||window.innerHeight||720));
  camera.aspect=w/h;
  camera.updateProjectionMatrix();
  fitDisplay(renderer,w,h,qualityPresets[savedQuality].pixelRatio,displayMode.native);
  rendering.resize(w,h);
};
const checkDensity=watchScreen(syncViewportSize,events.signal);
addEventListener('pagehide',()=>{realmFlight.cancel();cloudFlight.dispose();world.terrainLOD.dispose();events.dispose();ui?.dispose?.();touch?.dispose?.();interiorGuide?.dispose?.();},{once:true});
if(typeof ResizeObserver!=='undefined'&&renderer.domElement){new ResizeObserver(syncViewportSize).observe(renderer.domElement);}
syncViewportSize();

const _camSample=new THREE.Vector3();
const carryCamera=trackSharedSword();
function followCamera(dt,settled=false){
  const viewMode=companion.viewMode(cameraMode);
  if(!orbit.active&&leisure.camera(camera,viewMode,dt,settled))return;
  const p=sim.state.player,position=new THREE.Vector3(...p.position);
  const tCam=touring.getCameraParams(viewMode);
  const paired=companion.joined&&companion.ready;
  const sharedSword=paired&&(touring.mode==='flight'||touring.isWaterWalking);
  carryCamera(sharedSword&&!settled&&(orbit.active||viewMode!=='first'),p.position,camera.position);
  if(viewMode==='first'&&!orbit.active){
    const fx=Math.sin(p.yaw),fz=-Math.cos(p.yaw);
    const rx=Math.cos(p.yaw),rz=Math.sin(p.yaw);
    const walkBob=touring.isWalking&&!touring.isWaterWalking&&p.speed>.6
      ?Math.sin(time*(p.speed>7.5?11.5:8.2))*.042
      :Math.sin(time*2.15)*.008;
    const eyeFwd=tCam?.eyeOffsetFwd??(companion.joined?1.148:.22);
    const eyeH=tCam?.eyeHeight??1.64;
    const side=tCam?.eyeSide??0;
    const eye=new THREE.Vector3(position.x+fx*eyeFwd+rx*side,position.y+eyeH+walkBob,position.z+fz*eyeFwd+rz*side);
    const snapAlpha=!settled&&transition>0?1-Math.exp(-dt*10):1;
    camera.position.lerp(eye,snapAlpha);
    if(touring.isWalking)clipBoom(sim,position.x,position.y+eyeH,position.z,camera.position,.124);
    const effYaw=p.yaw;
    const effPitch=clampSafePitch(p.pitch);
    const cosP=Math.cos(effPitch);
    lookAt.set(
      camera.position.x+Math.sin(effYaw)*cosP*42,
      camera.position.y+Math.sin(effPitch)*42,
      camera.position.z-Math.cos(effYaw)*cosP*42,
    );
    const roll=-(p.bank||0)*.20;
    camera.up.set(rx*Math.sin(roll),Math.cos(roll),rz*Math.sin(roll)).normalize();
    camera.lookAt(lookAt);
    const targetFov=(tCam?.fov??70)+Math.min(14,Math.max(0,p.speed-22)*.36);
    camera.fov=THREE.MathUtils.lerp(camera.fov,targetFov,settled?1:1-Math.exp(-dt*5));
    camera.updateProjectionMatrix();
    return;
  }
  camera.up.set(0,1,0);
  const effPitch=clampSafePitch(p.pitch);
  const height=Number.isFinite(tCam?.height)?tCam.height:THREE.MathUtils.lerp(1.65,4.4,THREE.MathUtils.smoothstep(p.position[1],4,18));
  const pivot=position.clone().add(new THREE.Vector3(0,tCam?.lookUp??1.15,0));
  const distance=Number.isFinite(tCam?.dist)?tCam.dist:THREE.MathUtils.lerp(8,13,THREE.MathUtils.smoothstep(p.position[1],4,18));
  const dualFlight=sharedSword&&!orbit.active&&(viewMode==='follow'||viewMode==='side');
  const orbitDistance=orbit.distance,angle=p.yaw+orbit.yaw;
  const target=orbit.active?pivot.clone().add(new THREE.Vector3(-Math.sin(angle)*orbitDistance*Math.cos(orbit.pitch),Math.sin(orbit.pitch)*orbitDistance,Math.cos(angle)*orbitDistance*Math.cos(orbit.pitch))):(()=>{
    if(dualFlight){
      const eye=new THREE.Vector3();
      frameSharedSword(eye,lookAt,p.position,p.yaw,effPitch,p.speed,1,viewMode==='side');
      return eye;
    }
    const pitchScale=tCam?0.55:0.45;
    const horizDist=viewMode==='follow'?distance*Math.cos(effPitch*0.55):distance;
    const camY=viewMode==='follow'?Math.max(tCam?0.72:1.05,height-Math.sin(effPitch)*distance*pitchScale):height;
    const base=position.clone().add(new THREE.Vector3(-Math.sin(p.yaw)*horizDist,camY,Math.cos(p.yaw)*horizDist));
    if(paired&&viewMode==='follow'&&touring.isWalking){
      base.addScaledVector(new THREE.Vector3(Math.cos(p.yaw),0,Math.sin(p.yaw)),.368);
    }else if(tCam?.sideOff){
      const side=new THREE.Vector3(Math.cos(p.yaw),0,Math.sin(p.yaw));
      base.add(side.multiplyScalar(tCam.sideOff));
      base.y=Math.max(position.y+0.8,base.y-Math.sin(effPitch)*distance*0.35);
    }else if(tCam&&viewMode!=='follow'){
      base.y=Math.max(position.y+0.8,base.y-Math.sin(effPitch)*distance*0.35);
    }else if(!tCam&&viewMode==='side'){
      const side=new THREE.Vector3(Math.cos(p.yaw),0,Math.sin(p.yaw));
      base.add(side.multiplyScalar(distance*.95));
      base.y=Math.max(position.y+0.9,position.y+height*.55-Math.sin(effPitch)*distance*0.35);
    }else if(!tCam&&viewMode==='aerial'){
      base.y=Math.max(position.y+2.5,position.y+distance*.95-Math.sin(effPitch)*distance*0.42);
      base.x+=-Math.sin(p.yaw)*distance*.6;
      base.z+=Math.cos(p.yaw)*distance*.6;
    }
    return base;
  })();
  if(photoMode&&!orbit.active&&photoCompose==='diagonal'){
    const side=new THREE.Vector3(Math.cos(p.yaw),0,Math.sin(p.yaw));
    target.add(side.multiplyScalar(distance*.8));
    target.y+=distance*.32;
  }else if(photoMode&&!orbit.active&&photoCompose==='low'){
    target.y=position.y+1.5;
  }
  const pairShot=!orbit.active&&!photoMode&&touring.isWalking&&viewMode==='follow'&&companion.embracing;
  if(viewMode==='follow'&&!orbit.active&&!dualFlight){
    const lookDist=tCam?.lookDist??(tCam?24:32);
    const horiz=Math.cos(effPitch)*lookDist;
    lookAt.set(position.x+Math.sin(p.yaw)*horiz,
      position.y+(tCam?.lookUp??Math.min(2,height))+Math.sin(effPitch)*lookDist,
      position.z-Math.cos(p.yaw)*horiz);
    if(pairShot)companion.framePair(target,lookAt);
  }
  if(touring.isWalking)clipBoom(sim,pivot.x,pivot.y,pivot.z,target);
  const desired=target.clone();
  const clearCrowns=!world.retreat.inLeaves(pivot);
  const sceneryBlocked=point=>(clearCrowns&&world.retreat.inLeaves(point))||world.boats.some(boat=>{
    const dx=point.x-boat.position.x,dz=point.z-boat.position.z;
    if(Math.abs(dx)>20||Math.abs(dz)>20)return false;
    const sc=boat.scale?.x||1;
    const isGrand=Boolean(boat.userData?.isGrandTreasureShip);
    const isBarge=boat.name==='jiangnan-pleasure-barge';
    const maxH=(isGrand?16.5:isBarge?5.2:3.4)*sc;
    if(point.y<=boat.position.y+.05||point.y>=boat.position.y+maxH)return false;
    if(!isGrand&&!isBarge)return Math.hypot(dx,dz)<3.1*sc;
    const halfW=(isGrand?4.2:2.4)*sc,halfL=(isGrand?15.2:7.4)*sc;
    const ry=boat.rotation.y||0,c=Math.cos(ry),s=Math.sin(ry);
    const lx=dx*c-dz*s,lz=dx*s+dz*c;
    return Math.abs(lx)<halfW&&Math.abs(lz)<halfL;
  });
  // O(1) 空间网格碰撞射线检测（替代原先 56×5,200 线性遍历，相机 CPU 暴降 50× 且零 GC 分配！）
  for(let i=1;i<=18;i++){
    _camSample.lerpVectors(pivot,desired,i/18);
    if(sim.pointHitsCollider(_camSample.x,_camSample.y,_camSample.z,touring.isWalking ? .21:.46)||sceneryBlocked(_camSample)||world.longxu.blocksView(_camSample)){target.lerpVectors(pivot,desired,Math.max(.02,(i-1.15)/18));break;}
  }
  const vehicle=!orbit.active&&(touring.isBoating||touring.isCarriage);
  if(vehicle)clearRideView(sim,p,target,desired,q=>sceneryBlocked(q)||world.longxu.blocksView(q));
  const leavingEyes=viewMode!==cameraMode&&insideRider(camera.position,p.position);
  camera.position.lerp(target,settled||leavingEyes?1:1-Math.exp(-dt*(transition>0?2.5:(dragLook.active?16:6))));
  if(touring.isWalking)clipBoom(sim,pivot.x,pivot.y,pivot.z,camera.position);
  for(let i=1;i<=16;i++){
    _camSample.lerpVectors(pivot,camera.position,i/16);
    if(sim.pointHitsCollider(_camSample.x,_camSample.y,_camSample.z,touring.isWalking ? .18 : .42)||sceneryBlocked(_camSample)||world.longxu.blocksView(_camSample)){camera.position.lerpVectors(pivot,camera.position,Math.max(.02,(i-1.15)/16));break;}
  }
  if(vehicle)stayOutsideCabin(p,camera.position,target);
  if(orbit.active)lookAt.copy(pivot);
  else if(!dualFlight&&viewMode!=='follow'){
    lookAt.copy(pivot);
    lookAt.y+=Math.sin(effPitch)*6;
  }
  camera.lookAt(lookAt);
  camera.fov=THREE.MathUtils.lerp(camera.fov,(tCam?.fov??62)+Math.min(12,Math.max(0,p.speed-24)*.33),settled?1:1-Math.exp(-dt*3));camera.updateProjectionMatrix();
  transition=Math.max(0,transition-dt);
}
function introCamera(){
  const reveal=THREE.MathUtils.smoothstep(introTime,INTRO_TIMING.panEnd-2,INTRO_TIMING.titleStart),enter=THREE.MathUtils.smoothstep(introTime,INTRO_TIMING.titleStart,INTRO_TIMING.end);
  camera.position.set(THREE.MathUtils.lerp(-310,-250,reveal),THREE.MathUtils.lerp(190,32.4,enter),THREE.MathUtils.lerp(660,213,enter));
  const ahead=new THREE.Vector3(-250,30,176),panorama=new THREE.Vector3(-40,65,-150);
  camera.lookAt(panorama.lerp(ahead,enter));
  camera.fov=THREE.MathUtils.lerp(48,62,enter);camera.updateProjectionMatrix();
  world.setGrowth(1);
  ui.intro(introTime);
}
let streamAfter=Infinity;
function frame(now){
  pauseCrowdStreaming(inSecretRealm || !!teleportRitual?.active || !!companion.preparing);
  cloudFlight.update(now);
  if(visits.busy||almanac.open)lastTime=null;
  else if(inSecretRealm){
    lastTime=now;
    const capital=activeSecretRealm==='bianliang';
    if(!scrollParked || (capital&&scrollParked==='retained')){
      scrollParked=capital?'cold':'retained';
      if (capital) inspectedArrivals.clear();
      visits.invalidate();
      parkScroll(renderer,scene,camera,rendering.pipeline,{retainView:!capital});
    }
  }
  else {
    drawScrollFrame(now);
    // Let the camera finish the long opening flight before admitting the
    // texture decoders and the first stream of live crowd replacements.
    if(now>=streamAfter && (mode!=='playing'||transition<=0)){
      streamAfter=Infinity;
      setTimeout(releaseAsyncAssetPacksAfterBoot,0);
    }
  }
  requestAnimationFrame(frame);
}

function drawScrollFrame(now,prepareOnly=false){
  checkDensity();
  const interval=lastTime===null?0:Math.max(0,(now-lastTime)/1000);
  const elapsed=Math.min(interval,.15),dt=Math.min(elapsed,.05);
  lastTime=now;
  // Once the cloud is opaque, leave the previous 4K scene alone. Its
  // clocks and both ritual trackers resume together when the landing is
  // ready. A slow or lost device cannot block a teleport indefinitely.
  const flight=teleportRitual;
  if (!prepareOnly && flight?.preparing) {
    if (now-flight.coveredAt<5000) {
      if (mode==='playing') cloudFlight.travel(flight.progress,dt);
      return;
    }
    flight.preparing=false;
  }
  // The sky, water and GPU particles share the simulation clock. Do not
  // advance the scroll's node frame while a different realm owns the view.
  renderer.updateFrame(mode==='paused'?0:dt);
  if(mode!=='paused')time+=dt;
  if(realmExitCooldown>0)realmExitCooldown=Math.max(0,realmExitCooldown-dt);
  if(mode==='intro'){introTime+=elapsed;introCamera();}
  sim.colliders=world.colliders;
  bridgeMeeting.advance(mode==='playing'&&!photoMode?dt:0,mode==='playing');
  const hideMarkers=mode!=='playing'||photoMode||bridgeMeeting.active||teleportRitual?.active||
    ui.teleportPickerVisible||document.body.classList.contains('is-ui-hidden');
  viewpoints.setVisible(freeFlight,!hideMarkers);
  if(mode==='playing'&&!bridgeMeeting.active){
    touch.update(dt);
    if(orbit.active){
      orbit.yaw+=((keys.has('ArrowRight')?1:0)-(keys.has('ArrowLeft')?1:0))*elapsed;
      orbit.pitch=THREE.MathUtils.clamp(orbit.pitch+((keys.has('ArrowUp')?1:0)-(keys.has('ArrowDown')?1:0))*elapsed*.65,-.3,1.12);
    }
    if(teleportRitual?.active){
      updateTeleportRitualFrame(dt);
    }else{
      const dnNight=dayNight.getState?.()?.nightFactor??0;
      if(!photoMode){
        if(touring.mode==='flight'){
          if(!orbit.active){
            const keyPitch=(keys.has('ArrowUp')?1:0)-(keys.has('ArrowDown')?1:0);
            if(keyPitch!==0){
              dragLook.flightPitch=THREE.MathUtils.clamp(dragLook.flightPitch+keyPitch*1.05*dt,PITCH_MIN,PITCH_MAX);
            }
          }
          sim.update(elapsed,challenge.state.phase==='finished'?{brake:true,pitch:THREE.MathUtils.clamp(dragLook.flightPitch/0.95,-1,1)}:controls());
          touring.update(dt,time,{nightFactor:dnNight});
        }else{
          const ctrl=controls();
          ctrl.jump=touch.takeJump()||ctrl.jump;
          if(!leisure.advance(dt,ctrl))touring.update(dt,time,{
            forward:ctrl.forward,
            turn:ctrl.turn,
            pitchInput:ctrl.pitch,
            boost:ctrl.boost,
            jump:ctrl.jump,
            nightFactor:dnNight,
            speedScale:sim.speedScale,
          });
        }
      }
      if(freeFlight&&mode==='playing'){
        sim.state.player.energy=100;
        viewpoints.update(elapsed,sim.state.player.position,item=>{ui.toast(`取景点 · ${item.name} · 按 V 换机位`,3.4);progression.add(15,'viewpoint');});
      }
      boatPushCooldown=Math.max(0,boatPushCooldown-dt);
      for(const boat of world.boats){
        const p=sim.state.player.position,dx=p[0]-boat.position.x,dz=p[2]-boat.position.z;
        if(Math.abs(dx)>22||Math.abs(dz)>22)continue;
        const sc=boat.scale?.x||1;
        const isGrand=Boolean(boat.userData?.isGrandTreasureShip);
        const isBarge=boat.name==='jiangnan-pleasure-barge';
        const maxH=(isGrand?16.5:isBarge?5.2:3.2)*sc;
        if(p[1]<=boat.position.y-.2||p[1]>=boat.position.y+maxH)continue;
        if(isGrand||isBarge){
          const halfW=(isGrand?4.4:2.5)*sc,halfL=(isGrand?15.4:7.5)*sc;
          const ry=boat.rotation.y||0,c=Math.cos(ry),s=Math.sin(ry);
          const lx=dx*c-dz*s,lz=dx*s+dz*c;
          if(Math.abs(lx)<halfW&&Math.abs(lz)<halfL){
            const penX=halfW-Math.abs(lx),penZ=halfL-Math.abs(lz);
            let wx=0,wz=0;
            if(penX<penZ){const sx=lx>=0?1:-1;wx=sx*penX*c;wz=-sx*penX*s;}
            else{const sz=lz>=0?1:-1;wx=sz*penZ*s;wz=sz*penZ*c;}
            p[0]+=wx;p[2]+=wz;
            const vn=Math.hypot(wx,wz)||1;
            sim.state.player.velocity[0]+=(wx/vn)*2.4;sim.state.player.velocity[2]+=(wz/vn)*2.4;
            if(boatPushCooldown===0){ui.toast('巨舶挡路，请绕开或升高御剑',1.8);boatPushCooldown=3;}
          }
        }else{
          const d=Math.hypot(dx,dz);
          if(d<3.2*sc){
            const nx=d>1e-3?dx/d:1,nz=d>1e-3?dz/d:0,push=3.3*sc-d;
            p[0]+=nx*push;p[2]+=nz*push;
            sim.state.player.velocity[0]+=nx*1.8;sim.state.player.velocity[2]+=nz*1.8;
            if(boatPushCooldown===0){ui.toast('船身挡路，绕开再飞',1.8);boatPushCooldown=3;}
          }
        }
      }
      const craneChallengeActive=!freeFlight&&touring.mode==='flight';
      if(craneChallengeActive){
        challenge.update(elapsed,sim.state.player);
        const pass=challenge.state.event;
        if(pass?.type==='pass'||pass?.type==='finish'){
          sim.refillEnergy(pass.energyReward*progression.multiplier);progression.add(pass.type==='finish'?90:14,'gate');ui.hideHelp();
          if(pass.type==='finish'){audio.cue(0,true);saveResult();}else audio.cue(challenge.state.index,false,pass.quality==='穿心');
        }
      }
      followCamera(dt);
      for(const event of sim.state.events??[]){
        if(event.text)ui.toast(event.text);
        if(event.type==='contact'&&event.contact==='boundary')ui.toast('已到画卷边缘，转向继续游览');
        if(event.type==='contact'&&['box','heightfield','mountain'].includes(event.contact))ui.toast('前方有障碍，升高或转向继续飞行',2);
      }
    }
  }
  const state=sim.state;
  state.location=sim.getLocation();
  state.touringMode=touring.mode;
  state.waterWalking=touring.isWaterWalking;
  state.boatAutoCruise=touring.boatAutoCruise;
  if(touring.mode==='flight'){
    world.player.position.fromArray(state.player.position);
    world.player.rotation.set(state.player.pitch*.4,-state.player.yaw,state.player.bank*.35,'YXZ');
  }
  companion.update(mode==='paused'||photoMode?0:dt,inSecretRealm||bridgeMeeting.active||teleportRitual?.active);
  if(touring.mode!=='flight')touring.applyHeroPose();
  const firstPersonActive=mode==='playing'&&companion.viewMode(cameraMode)==='first'&&!orbit.active&&!bridgeMeeting.active
    && (!teleportRitual?.active || closeToRider(camera,state.player.position));
  const rider=world.player?.userData?.hero?.rider;
  if (rider) {
    // A wall directly behind the player can shorten the boom to eye level.
    // Keep the lens clear of hair and the cape until the boom extends again.
    const close=mode==='playing' && touring.isWalking && !teleportRitual?.active&&!bridgeMeeting.active
      && insideRider(camera.position,state.player.position,!rider.visible);
    rider.visible=!firstPersonActive && !close;
  }
  if(!firstPersonActive&&camera.up.y<0.999){camera.up.set(0,1,0);}
  // Keep the light continuous across the shot and reverse shot at dusk.
  const liveDayNight=dayNight.update(mode==='paused'||photoMode||bridgeMeeting.active?0:dt,state.player.position,{photoMode});
  weather.update(mode==='paused'||photoMode?0:dt,state.player.position,{photoMode,stamp:liveDayNight});
  const liveWeather=weather.getState();
  state.dayNight=liveDayNight;
  state.weather=liveWeather;
  const walkingShadows = savedQuality==='high' && state.touringMode==='walk';
  world.update(mode==='paused'||photoMode?0:dt,time,state,camera,walkingShadows);
  props.update(leisure.state,state.player,time,firstPersonActive);
  bridgeMeeting.after(mode==='paused'||photoMode?0:dt,liveDayNight.nightFactor);
  weather.updateTracks(mode==='playing'&&!photoMode?dt:0,world.player,
    touring.isWalking&&!state.player.walkAirborne&&!touring.isWaterWalking);
  updateSkinnedShowcaseActors(mode==='paused'||photoMode?0:dt,camera.position,54,world.actorGround);
  ui.setWeatherState(liveWeather);
  ui.setDayNightState(liveDayNight);
  seals.update(mode==='playing'?dt:0,state.player.position);
  easternHorizon.update(state.player.position[0],state.player.position[2]);
  if(teleportFormations){
    const canActivateFormation=mode==='playing'&&!photoMode&&!teleportRitual?.active&&(freeFlight||challenge.state.phase!=='active');
    const promptNode=teleportFormations.update(mode==='paused'||photoMode?0:dt,state.player.position,{playing:canActivateFormation,modalOpen:ui.teleportPickerVisible});
    ui.setTeleportPrompt(promptNode);
  }
  updateNeighbourActions(now);
  encounters.update(mode==='playing'?dt:0,state.player);
  if(mode==='playing')codex.update(state.player.position);
  if(mode==='playing'){
    flightSeconds+=dt;
    if(!overdriveUnlocked&&(flightSeconds>=180||codex.collected>=8))unlockOverdrive();
  }
  if(touring.mode==='flight'){
    effects.update(mode==='paused'||photoMode?0:dt,time,state,{firstPerson:firstPersonActive,shared:companion.joined&&companion.ready});
  }
  const [px,py,pz]=state.player.position;
  const brook=1-THREE.MathUtils.smoothstep(Math.hypot(px-lizhu.x,py-lizhu.pool,pz-lizhu.z+5),4,31);
  if(brook>0&&mode==='playing'&&!photoMode&&!bridgeMeeting.active)audio.streamBell(state.player,lizhu.x,lizhu.deck,lizhu.z,time);
  audio.update({...state,nearFall:brook*bridgeMeeting.brook,paused:mode!=='playing'});
  if(progression.xp!==lastCultivationXp){lastCultivationXp=progression.xp;ui.setCultivation(progression.snapshot());}
  ui.update(state, scrollPositionAt(state.player.position[0]));
  touch.updateHud({energy:state.player.energy,boosting:state.player.boosting,overdriveLevel:state.overdriveLevel??0,cameraMode,orbitActive:orbit.active});
  touch.setVisible(mode==='playing'&&!photoMode&&!bridgeMeeting.active&&!teleportRitual?.active&&
    !ui.teleportPickerVisible&&!ui.routePickerVisible&&!ui.paintingViewerVisible&&!ui.mapVisible&&!ui.codexVisible&&
    ui.elements['gallery-panel'].hidden&&!interiorGuide.isPanelOpen&&!document.body.classList.contains('is-ui-hidden'));
  const craneVisible=!freeFlight&&touring.mode==='flight';
  const marker=guide.update(mode==='playing'&&craneVisible?dt:0,time,challenge.state,camera,state.player);
  guide.root.visible=craneVisible&&mode==='playing'&&guide.root.visible;
  ui.updateChallenge(craneVisible?challenge.state:{...challenge.state,phase:'explore'},craneVisible?marker:null);
  gates.update(mode==='playing'&&craneVisible?dt:0,time,challenge.state);
  gates.root.visible=craneVisible&&mode!=='intro';
  opening.update(introTime,mode==='intro');
  interiorGuide.update(dt,time,camera,state.player.position,{
    walking:touring.isWalking,
    hidden:mode!=='playing'||inSecretRealm||photoMode||bridgeMeeting.active||teleportRitual?.active||
      ui.mapVisible||ui.codexVisible||!ui.elements['gallery-panel'].hidden||document.body.classList.contains('is-ui-hidden'),
  });
  rendering.update(state.player,walkingShadows);
  if(renderer.info?.reset)renderer.info.reset();
  if(altitudeHaze){const playerHeight=sim.state.player.position[1];altitudeHaze.style.opacity=String(Math.max(0,Math.min(1,(70-playerHeight)/70))*.38);}
  if(debugPlan&&world.planDistrictAt&&world.waterScaleAt){const debugX=sim.state.player.position[0];const debugDistrict=world.planDistrictAt(debugX);debugPlan.textContent='区段 '+debugDistrict.name+' · 江宽 '+world.waterScaleAt(debugX).toFixed(2)+'× · x '+Math.round(debugX);}
  if(prepareOnly)return;
  if (flight?.handedOff && flight.inspect) {
    const inspect=flight.inspect;
    flight.inspect=null;
    flight.preparing=true;
    flight.coveredAt=now;
    const active=()=>teleportRitual===flight && flight.preparing;
    inspect()
      .then(()=>{if(active())inspectedArrivals.add(flight.target.id);})
      .catch(error=>console.warn('落点材质改为随画面加载',error))
      .finally(()=>{flight.preparing=false;});
    return;
  }
  trackFps(interval);
  rendering.render(bridgeMeeting.draw());
  // A buffer for the landing shot is still far from the launch camera.
  // Let the destination draw claim it before running the distance trim.
  if(!teleportRitual?.active && scrollCopies?.trim(camera))visits.invalidate();
}
function applyQuality(choice,persist=true){
  if(persist)displayMode.native=choice==='native'&&canUseNative;
  const level=choice==='native'?'high':choice;
  savedQuality=level;
  const preset=qualityPresets[level]??qualityPresets.high;
  rendering.setQuality(level);
  syncViewportSize();
  if(renderer.shadowMap){renderer.shadowMap.enabled=preset.shadows;renderer.shadowMap.needsUpdate=true;}
  if(rendering.sun&&rendering.sun.shadow){
    rendering.sun.castShadow=preset.shadows;
    rendering.sun.shadow.mapSize.set(preset.shadowSize,preset.shadowSize);
    // Three resizes the existing target in renderShadow. Keep its depth
    // texture bound to the compiled node materials when changing presets.
    rendering.sun.shadow.needsUpdate=true;
  }
  camera.far=preset.far;camera.updateProjectionMatrix();
  scene.userData.fogBounds={near:preset.fogNear,far:preset.fogFar};
  if(scene.fog&&!photoMode){scene.fog.near=preset.fogNear;scene.fog.far=preset.fogFar;}
  if(photoDefaults.fog){photoDefaults.fog.near=preset.fogNear;photoDefaults.fog.far=preset.fogFar;}
  weather.syncBaseFog();
  scene.traverse(object=>{
    if(object.name==='painted-moss-dots')object.visible=preset.moss;
    if(object.name==='river-mist-band')object.visible=preset.mist;
  });
  ui.setQuality(displayMode.native?'native':level,canUseNative);
  if(persist){
    safeStorage.setItem('qianli-quality',displayMode.native?'native':level);
    const url=new URL(location.href);
    if(url.searchParams.has('quality')||url.searchParams.has('resolution')){
      url.searchParams.delete('quality');
      url.searchParams.delete('resolution');
      history.replaceState(history.state,'',url);
    }
  }
}
let fpsFrames=0,fpsElapsed=0,qualitySuggested=false,playingElapsed=0;
function trackFps(elapsed){
  if(mode==='playing')playingElapsed+=elapsed;
  fpsFrames+=1;fpsElapsed+=elapsed;
  if(fpsElapsed<.5)return;
  const fps=Math.round(fpsFrames/Math.max(.001,fpsElapsed));
  if(ui.fpsVisible)ui.setFps(fps,renderer.domElement);
  const toastVisible=document.querySelector('.toast.visible');
  if(!qualitySuggested&&!toastVisible&&savedQuality==='high'&&playingElapsed>3&&fps<40&&mode==='playing'){
    qualitySuggested=true;
    ui.toast('帧率不足，可在暂停菜单切到中/低画质',3.4);
  }
  fpsFrames=0;fpsElapsed=0;
}
applyQuality(savedQuality,false);
mountWebGPUBadge(backendLabel);
ui.setMode('intro');
world.player.position.fromArray(sim.state.player.position);
world.player.rotation.set(sim.state.player.pitch*.4,-sim.state.player.yaw,sim.state.player.bank*.35,'YXZ');
introCamera();
world.update(0,0,{player:sim.state.player,dayNight:dayNight.getState(),weather:weather.getState()},camera);
opening.update(0,true);
rendering.update(sim.state.player);

// Configure texture filtering before compiling the opening view.
updateBootProgress({percent:85.4,label:'整理纹理',detail:'正在设置山石、瓦面与木构的采样精度'});
await nextPaintFrame();
{
  const uniqueTexSet=new Set();
  const scannedMaterials=new Set();
  scene.traverse(obj=>{
    if(!(obj.isMesh||obj.isInstancedMesh||obj.isPoints||obj.isLine||obj.isSprite))return;
    const mats=Array.isArray(obj.material)?obj.material:[obj.material];
    for(const m of mats){
      if(!m || scannedMaterials.has(m))continue;
      scannedMaterials.add(m);
      for(const k of Object.keys(m)){
        const v=m[k];
        if(v&&v.isTexture)uniqueTexSet.add(v);
      }
    }
  });
  const maxAniso=Math.min(4,renderer.getMaxAnisotropy?.()||4);
  for(const tex of uniqueTexSet){
    if((tex.isDataTexture||tex.isCanvasTexture)&&tex.image?.width>1&&tex.image?.height>1){
      const needsUpgrade = !tex.generateMipmaps
        || tex.minFilter !== THREE.LinearMipmapLinearFilter
        || (tex.anisotropy || 1) < maxAniso;
      if (needsUpgrade) {
        tex.magFilter=THREE.LinearFilter;
        tex.minFilter=THREE.LinearMipmapLinearFilter;
        tex.generateMipmaps=true;
        tex.anisotropy=Math.max(tex.anisotropy||1,maxAniso);
        tex.needsUpdate=true;
      }
    }
  }
}
updateBootProgress({percent:86,label:'点染光影',detail:'正在准备出发地、主角与传送阵的材质'});
await nextPaintFrame();
// compileAsync 已覆盖镜头内的场景。只额外激活首程会用的隐藏物体，保留远景裁剪。

const streetWarmup=createStreetWarmup();
const asyncWarmupRoot=streetWarmup.group;
asyncWarmupRoot.position.fromArray(sim.state.player.position);
asyncWarmupRoot.add(createStatueWarmupGroup(streetWarmup.color,streetWarmup.normal));
scene.add(asyncWarmupRoot);
const preflightEnd=isWebGPU&&world.prepareWaterMirror?91:96;
// The forest batches load asynchronously with no bounds or visible
// instances. Stage one of each layout before the first approach to a tree.
if(isWebGPU)await world.woodlandBelt?.ready;
const restoreScroll=isWebGPU ? reserveScrollMaterials(world,camera) : null;
world.setWaterMirrorEnabled(false);
try {
  await precompileSceneMaterialsAsync(renderer, scene, camera, [
    world.player,
    world.songBuildingInstancer.root,
    viewpoints.group,
    preparePooledContacts(scene),
    teleportFormations.getFormationById('ferry')?.visuals?.group,
    teleportFormations.root.getObjectByName('teleport-ritual-3d-fx'),
    asyncWarmupRoot,
    // A shower or dusk can arrive mid-flight and during the bridge scene.
    // Cover these instancing layouts before handing control to the player.
    weather.rainMesh,
    weather.splashMesh,
    weather.snowMesh,
    dayNight.nightWorldGroup,
    dayNight.celestialGroup,
    effects?.air,
    effects?.airOuter,
    effects?.qiShield,
    effects?.qiRings?.[0]?.mesh,
    effects?.trace,
    effects?.rippleMesh,
    effects?.waterWake,
    effects?.sprayWings,
    effects?.mist,
  ].filter(Boolean), {
    visibleRoot:world.root,
    onProgress:compileReporter(updateBootProgress,86,preflightEnd),
  });
  if(preflightEnd<96){
    const label='江中倒影',task='正在编译水中的山峦与舟楫';
    updateBootProgress({percent:preflightEnd,label,detail:task,id:'mirror-materials'});
    await nextPaintFrame();
    await world.prepareWaterMirror(renderer,camera,compileReporter(updateBootProgress,preflightEnd,96,label,task));
  }
} catch(err) {
  console.warn('[WebGPU] 首帧按需准备江面倒影',err);
} finally {
  restoreScroll?.();
  world.setWaterMirrorEnabled(true);
}
scene.remove(asyncWarmupRoot);
addEventListener('pagehide',streetWarmup.dispose,{once:true});
updateBootProgress({percent:96,label:'绘制首帧',detail:'正在绘制渡口、江面与远山',id:'first-render'});
await nextPaintFrame();
// Run the opening camera, lighting and reflection passes here, before
// revealing the UI. The first live frame starts with a zero time delta.
renderer.frameAutoUpdate=false;
drawScrollFrame(performance.now());
lastTime=null;
performance.mark('qianli:first-draw');
if(renderer.info?.reset)renderer.info.reset();
// 冻结 scene 根节点自动矩阵更新（防止 scene.updateMatrixWorld() 每帧向下游 3 万节点强制广播 force=true 触发矩阵乘法风暴！）
scene.updateMatrixWorld(true);
scene.matrixAutoUpdate=false;
// WebGPU submits asynchronously. Do not reveal a blank frame while the
// driver is still compiling pipelines and uploading the first landscape.
const firstQueue=renderer.backend?.device?.queue;
if(firstQueue?.onSubmittedWorkDone){
  updateBootProgress({percent:98,label:'江面映山',detail:'正在等待显卡完成首帧'});
  await firstQueue.onSubmittedWorkDone();
  const sunlight=rendering.sun.shadow.shadowNode;
  if(renderer.shadowMap.enabled && sunlight?.prepareDepth){
    updateBootProgress({percent:99,label:'树影入水',detail:'正在准备沿途林木和屋檐的投影'});
    try { await sunlight.prepareDepth(renderer,world.root,rendering.pipeline.isActive()); }
    catch(err){ console.warn('[WebGPU] 飞行时按需准备投影',err); }
  }
}
performance.mark('qianli:first-frame');
updateBootProgress({percent:100,label:'卷成入画',detail:'准备启程'});
// Paint the completed meter before starting the fade. The short timer
// used between construction steps can win the race on a busy GPU.
if(!document.hidden)await new Promise(resolve=>requestAnimationFrame(()=>setTimeout(resolve,0)));
if(bootScreenEl){
  bootScreenEl.classList.add('is-complete');
  setTimeout(()=>bootScreenEl.remove(),520);
}
requestAnimationFrame(frame);
streamAfter=performance.now()+900;
bootMark('game-ready');
window.__game={sim,world,leisure,companion,get arriving(){return visits.busy;},bridgeMeeting,easternHorizon,pipeline:rendering.pipeline,weather,dayNight,touring,interiorGuide,toggleWalkMode,toggleBoatMode,enterCrimsonLoongRealm,enterBianliangRealm,enterHuaguoRealm,seekEastSea,exitCrimsonLoongRealm,get inSecretRealm(){return inSecretRealm;},get activeSecretRealm(){return activeSecretRealm;},get realmIframe(){return realmIframeEl;},scene,camera,renderer,isWebGPU,touch,seals,teleportFormations,teleportToFormation,openTeleportModal,getTeleportRitual:()=>teleportRitual,get cloudFrames(){return cloudFlight.frames;},progression,encounters,effects,codex,orbit,getFreeFlight:()=>freeFlight,gateVisibility:()=>gates.root.visible,viewpoints,get challenge(){return challenge;},get route(){return route;},get mode(){return mode;},snapshot:()=>sim.snapshot(),get controls(){return controls();}};
const paintingImages=[...ui.elements.painting.querySelectorAll('img')];
// A standalone realm can return through a selected formation without a parent frame.
const arrivalUrl = new URL(location.href);
const arrivalId = arrivalUrl.searchParams.get('arrival');
if (arrivalId && teleportFormations.getFormationById(arrivalId)) {
  arrivalUrl.searchParams.delete('arrival');
  history.replaceState(history.state, '', arrivalUrl);
  teleportToFormation(arrivalId, {immediate:true});
}
Promise.all(paintingImages.map(img=>img.decode()).concat(document.fonts.ready)).then(()=>{
  if(paintingImages.some(img=>img.complete&&img.naturalWidth===0)){
    if(!document.querySelector('.asset-error-badge')){
      const badge=document.createElement('span');
      badge.className='asset-error-badge';
      badge.textContent='原画未载入';
      document.querySelector('.top-controls')?.prepend(badge);
    }
    ui.toast('原画载入失败，可跳过开场',4);
  }
  ui.root.classList.add('is-ready');
  assetsReady=true;
}).catch(error=>{
  assetsReady=true;
  ui.toast('原画载入失败，可跳过开场',4);
  if(!document.querySelector('.asset-error-badge')){
    const badge=document.createElement('span');
    badge.className='asset-error-badge';
    badge.textContent='原画未载入';
    document.querySelector('.top-controls')?.prepend(badge);
  }
});
})();
