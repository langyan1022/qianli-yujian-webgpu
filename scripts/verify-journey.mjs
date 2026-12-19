// Run against the production preview to catch cross-entry import side effects.
// node scripts/verify-journey.mjs http://127.0.0.1:4174 output/journey
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { eastward, hearStream, checkGait } from './check-east.mjs';
import { runPosterns } from './check-crossings.mjs';
import { checkAlmanac, checkScrollMenu, checkCapitalMenu, checkValleyMenu, checkWalkingControls } from './check-menus.mjs';
import { launchDedicated, checkWebGPU, checkValley } from './dedicated-gpu.mjs';

const require = createRequire(import.meta.url);
let engine;
try {
  engine = require('playwright');
} catch {
  engine = require(process.env.PLAYWRIGHT_PATH ||
    path.join(process.env.APPDATA || '', 'npm', 'node_modules', 'playwright'));
}

// Movement is integrated with a capped time step. On a busy renderer
// check forward progress on consecutive frames, even on the shorter walks.
// A stuck avatar or a step onto water must still fail the run.
async function walkCapital(frame,{lane='street',axis,goal,dir=1}){
  const track=await frame.evaluateHandle(t=>({...t,best:-Infinity,stalled:0,frames:0}),{lane,axis,goal,dir});
  try{
    await page.keyboard.down('KeyW');
    await frame.waitForFunction(t=>{
      const g=window.__bianliang,p=g.sim.state.player.position;
      if(g.touring.isWaterWalking)throw Error('Dry walkway switched to water at '+p);
      let coordinate=p[t.axis];
      if(t.lane==='pier'){
        const {ox,oz,c,s}=g.world.harbor.sites[0];
        coordinate=(p[0]-ox)*s+(p[2]-oz)*c;
      }else if(t.lane==='well'){
        const site=g.world.courts.at(p[0],p[2]);
        if(!site)throw Error('Left the courtyard at '+p);
        coordinate=(p[0]-site.x)*site.c-(p[2]-site.z)*site.s;
      }
      t.frames++;
      const progress=(coordinate-t.goal)*t.dir;
      if(progress>t.best+.025){t.best=progress;t.stalled=0;}
      else if(++t.stalled>85)throw Error('Walking stalled at '+p+' on the way to '+t.goal);
      return progress>=0;
    },track,{timeout:75000});
  }finally{
    await page.keyboard.up('KeyW');
    const state=await track.jsonValue();
    (samples.footways??=[]).push(state);
    if(lane==='pier')console.log('wharf',dir,state.frames,'frames, remaining',(-state.best).toFixed(2));
    await track.dispose();
  }
}

// Walk the actual steps and moving gangway both ways from the pause shortcut.
async function visitWharf(frame){
  await frame.evaluate(()=>{
    const g=window.__bianliang;
    g.timeSystem.setHour(14.15);
    document.getElementById('bl-jump-quay').click();
  });
  await frame.waitForFunction(()=>{
    const g=window.__bianliang;
    const site=g.world.harbor.sites[0];
    return g.touring.isWalking&&site.crew.porter.actor.visible&&
      site.crew.staff.find(p=>p.job==='boatman').actor.visible;
  },null,{timeout:50000});
  await frame.waitForTimeout(935);
  await checkpoint('03f-wharf');
  const cross=forward=>walkCapital(frame,{lane:'pier',goal:forward?7.26:-.93,dir:forward?1:-1});
  await cross(true);
  await frame.evaluate(()=>{
    const g=window.__bianliang,p=g.sim.state.player;
    p.yaw=1.469-g.world.harbor.sites[0].yaw;p.pitch=-.156;
  });
  await frame.waitForTimeout(880);
  await frame.locator('body').press('KeyX');
  await frame.waitForFunction(()=>window.__bianliang.world.harbor.stats.greetings>0,null,{timeout:3500});
  await frame.waitForTimeout(1330);
  await frame.locator('body').press('KeyY');
  await frame.waitForFunction(()=>window.__bianliang.world.harbor.stats.replies>0,null,{timeout:8000});
  await frame.waitForTimeout(684);
  await checkpoint('03g-boatman');
  samples.pier=await frame.evaluate(()=>{
    const g=window.__bianliang,h=g.world.harbor,p=g.sim.state.player;
    p.yaw=-h.sites[0].yaw;
    return {...h.stats,berths:h.sites.length,foot:p.position[1],mirror:g.world.riverMirror.stats};
  });
  await cross(false);
  assert.equal(await frame.evaluate(()=>window.__bianliang.touring.isWaterWalking),false);
  assert.ok(await frame.evaluate(()=>window.__bianliang.sim.state.player.position[1]>2.93));
  await checkpoint('03h-towpath');
}

async function visitWell(frame){
  await frame.evaluate(()=>{
    window.__bianliang.timeSystem.setHour(10.23);
    document.getElementById('bl-jump-well').click();
  });
  await frame.waitForFunction(()=>{
    const g=window.__bianliang;
    const [x,,z]=g.sim.state.player.position;
    const site=g.world.courts.at(x,z);
    if(!site)throw Error('银杏井巷落点偏出院落');
    return g.touring.isWalking&&g.world.courts.life.active.has(site);
  },null,{timeout:36000});
  await frame.waitForTimeout(1023);
  await checkpoint('03i-well-lane');
  await walkCapital(frame,{lane:'well',goal:-3.83});
  await frame.evaluate(()=>{
    const g=window.__bianliang,p=g.sim.state.player;
    const [x,,z]=p.position;
    const site=g.world.courts.at(x,z);
    const actor=g.world.courts.life.active.get(site).actor;
    p.yaw=Math.atan2(actor.position.x-x,z-actor.position.z);
    p.pitch=-.151;
  });
  await frame.waitForTimeout(975);
  await frame.locator('body').press('KeyX');
  await frame.waitForFunction(()=>window.__bianliang.world.courts.life.stats.visits>0,null,{timeout:5300});
  await frame.waitForTimeout(1321);
  await frame.locator('body').press('KeyY');
  await frame.waitForFunction(()=>window.__bianliang.world.courts.life.stats.replies>0,null,{timeout:7800});
  await frame.waitForTimeout(642);
  samples.well=await frame.evaluate(()=>{
    const g=window.__bianliang,[x,y,z]=g.sim.state.player.position;
    return {...g.world.courts.life.stats,foot:y,floor:g.world.courts.at(x,z)?.y};
  });
  assert.ok(Math.abs(samples.well.foot-samples.well.floor)<.023);
  await checkpoint('03j-well-greeting');
}

async function visitNeighborhoods(frame){
  async function choose(which,cover=false){
    await frame.locator('body').press('Escape');
    const menu=frame.locator('.bl-pause-overlay.open');
    await menu.waitFor({timeout:6000});
    const folio=['bridge-fair','green-ear'].includes(which)?3:
      ['story','royal-ditch','jiaofang'].includes(which)?1:which==='jinshui'?2:0;
    await menu.locator('#bl-folio-'+folio).click();
    const item=menu.locator('#bl-jump-'+which);
    await item.focus();
    await frame.waitForFunction(key=>{
      const img=document.querySelector('.bl-guide-image');
      return img.src.endsWith('/'+key+'.jpg')&&img.complete&&img.naturalWidth>360;
    },which,{timeout:11000});
    if(cover)await checkpoint('03k-city-guide');
    await item.press('Enter');
    await frame.waitForFunction(()=>window.__bianliang.touring.isWalking&&!document.querySelector('.bl-pause-overlay.open'),null,{timeout:4500});
    await frame.waitForTimeout(1688);
  }
  async function walk(axis,goal,dir,yaw=null,pitch=-.201){
    if(yaw!=null){
      await frame.evaluate(([yaw,pitch])=>{
        const p=window.__bianliang.sim.state.player;
        p.yaw=yaw;p.pitch=pitch;
      },[yaw,pitch]);
      await frame.waitForTimeout(797);
    }
    await walkCapital(frame,{axis,goal,dir});
    await frame.waitForTimeout(398);
  }
  await frame.evaluate(()=>window.__bianliang.timeSystem.setHour(11.236));
  await choose('courtyard',true);
  await walk(0,-280.074,1);
  await checkpoint('03l-courtyard');
  await choose('silk');
  await checkpoint('03m-indigo');
  await choose('garden');
  await checkpoint('03n-farm');
  await choose('mooring');
  await walk(0,-871.502,1);
  await walk(2,105.213,-1,0);
  await checkpoint('03o-slipway');
  await walk(0,-869.184,1,Math.PI/2);
  samples.canal=await frame.evaluate(()=>{
    const g=window.__bianliang,[x,foot,z]=g.sim.state.player.position;
    return {x,foot,z,...g.world.sampleSurfaceProfile(x,z)};
  });
  assert.ok(!samples.canal.isWalkWater&&Math.abs(samples.canal.foot-.608)<.024);
  await checkpoint('03p-skiff');
  await walk(0,-871.34,-1,-Math.PI/2);
  await walk(2,116.017,1,Math.PI,-.093);
  await walk(0,-875.589,-1,-Math.PI/2,-.096);
  await checkpoint('03q-return-to-houses');
  await choose('royal-ditch');
  await checkpoint('03q1-ditch');
  await choose('jiaofang');
  await walk(2,2.02,-1);
  await checkpoint('03q2-lyre');
  await choose('jinshui');
  await walk(2,111.98,-1);
  await checkpoint('03q3-jinshui');
  await walk(2,100.55,-1);
  await choose('water-street');
  await walk(0,530.07,1);
  await checkpoint('03q4-water-street');
  await walk(0,542.3,1);
  await choose('story');
  await frame.waitForFunction(()=>{
    const {world,sim}=window.__bianliang;
    return world.theatres?.stats.actors>=7&&world.theatres.nearby(sim.state.player);
  },null,{timeout:21000});
  await checkpoint('03r-story-aisle');
  await walk(2,383.17,1);
  await frame.locator('body').press('KeyX');
  await frame.waitForFunction(()=>window.__bianliang.world.theatres.stats.lines>0,null,{timeout:5300});
  await frame.waitForTimeout(1210);
  await checkpoint('03s-storyteller');
  await frame.locator('body').press('KeyY');
  await frame.waitForFunction(()=>window.__bianliang.world.theatres.stats.replies>0,null,{timeout:5300});
  await frame.waitForTimeout(750);
  samples.story=await frame.evaluate(()=>{
    const {world,sim}=window.__bianliang;
    const [x,foot,z]=sim.state.player.position;
    return {...world.theatres.stats,x,z,foot,surfaceY:world.surfaceYAt(x,z)};
  });
  assert.ok(Math.abs(samples.story.foot-samples.story.surfaceY)<.04&&samples.story.beats>0);
  await checkpoint('03t-encore');
  await choose('bridge-fair');
  await frame.waitForFunction(()=>{
    const {world,sim}=window.__bianliang;
    return world.vendors?.nearby(sim.state.player)?.label==='尝盏茶';
  },null,{timeout:25000});
  const before=await frame.evaluate(()=>({...window.__bianliang.world.vendors.stats}));
  await frame.locator('body').press('KeyX');
  await frame.waitForFunction(n=>window.__bianliang.world.vendors.stats.visits>n,before.visits,{timeout:6000});
  await frame.waitForTimeout(895);
  await checkpoint('03u-bridge-tea');
  await frame.locator('body').press('KeyY');
  await frame.waitForFunction(n=>window.__bianliang.world.vendors.stats.replies>n,before.replies,{timeout:6000});
  await frame.waitForTimeout(493);
  await checkpoint('03v-bridge-guest');
  await walk(2,1037.5,-1,.075,-.31);
  await checkpoint('03w-overlook');
  await walk(2,1021.3,-1,.004,-.208);
  await walk(2,1010,-1,.004,-.071);
  samples.bridge=await frame.evaluate(()=>{
    const {world,sim}=window.__bianliang;
    const [x,foot,z]=sim.state.player.position;
    return {...world.vendors.stats,x,z,foot,surfaceY:world.surfaceYAt(x,z)};
  });
  assert.ok(Math.abs(samples.bridge.foot-samples.bridge.surfaceY)<.04&&samples.bridge.z<1011);
  await checkpoint('03x-north-bank');
  await walk(2,1026.1,1,Math.PI,.088);
  await checkpoint('03y-rainbow');
  await choose('green-ear');
  await frame.waitForFunction(()=>{
    const {world,sim}=window.__bianliang;
    return world.fieldCrew?.nearby(sim.state.player)?.label==='问麦收';
  },null,{timeout:25000});
  const fieldBefore=await frame.evaluate(()=>({...window.__bianliang.world.fieldCrew.stats}));
  await frame.locator('body').press('KeyX');
  await frame.waitForFunction(n=>window.__bianliang.world.fieldCrew.stats.visits>n,fieldBefore.visits,{timeout:6000});
  await frame.waitForTimeout(770);
  await checkpoint('03z-harvest');
  await frame.locator('body').press('KeyY');
  await frame.waitForFunction(n=>window.__bianliang.world.fieldCrew.stats.replies>n,fieldBefore.replies,{timeout:7000});
  await frame.waitForTimeout(729);
  await checkpoint('03za-wheat');
  samples.fields=await frame.evaluate(()=>{
    const {world,sim}=window.__bianliang;
    const [x,foot,z]=sim.state.player.position;
    return {...world.fieldCrew.stats,x,z,foot,surfaceY:world.surfaceYAt(x,z)};
  });
  assert.ok(Math.abs(samples.fields.foot-samples.fields.surfaceY)<.04&&samples.fields.working>0);
}

const base = process.argv[2] || 'http://127.0.0.1:4174';
const out = path.resolve(process.argv[3] || 'output/journey');
const detail = process.argv.includes('--details');
await mkdir(out,{recursive:true});
const browser = await launchDedicated(engine.chromium);
const page = await browser.newPage({viewport:{width:1360,height:768}});
page.setDefaultTimeout(360000);
const errors = [], steps = [], warnings = new Set(), samples = {};
async function measure(frame,id) {
  samples[id]=await frame.evaluate(async()=>{
    const {renderer} = window.__game || window.__bianliang || window.__huaguo;
    const stamps=[];
    for(let i=0;i<=30;i++)stamps.push(await new Promise(requestAnimationFrame));
    const ms=stamps.slice(1).map((t,i)=>Math.round(t-stamps[i]));
    const sorted=ms.slice().sort((a,b)=>a-b);
    const median=(sorted[14]+sorted[15])/2;
    const {drawCalls,triangles}=renderer.info.render;
    return {ms,median,drawCalls,triangles,backend:renderer.backend.isWebGPUBackend?'WebGPU':'WebGL2'};
  });
}
function logError(message) {
  if (errors.length < 12) console.error(message);
  if (!errors.includes(message)) errors.push(message);
}
page.on('pageerror',e=>logError(e.stack?.slice(0,1300) || e.message));
page.on('console',m=>{
  if(m.type()==='error')logError(m.text().slice(0,1300));
  if(m.type()==='warning'&&warnings.size<40)warnings.add(m.text().slice(0,360));
});
page.on('response',r=>{ if(r.status()>=400)logError(r.status()+' '+r.url()); });

async function checkCloudFlight() {
  const painted=await page.waitForFunction(start=>{
    const layers=document.querySelectorAll('.ritual-cloud-backdrop.is-volume canvas');
    const canvas=layers[0], frames=window.__game.cloudFrames-start;
    if(layers.length!==1 || !(frames>=3) || !canvas.width || !canvas.height ||
        getComputedStyle(canvas).visibility!=='visible')return false;
    const rect=canvas.getBoundingClientRect();
    if(rect.width!==innerWidth || rect.height!==innerHeight)return false;
    return {frames,width:canvas.width,height:canvas.height};
  },launch.count,{timeout:12000});
  (samples.clouds??=[]).push({destination:launch.id,...await painted.jsonValue()});
  await painted.dispose();
}

async function checkInscription(frame, place) {
  await frame.waitForFunction(place => {
    const title = document.querySelector('.ritual-dest-title');
    const panel = title?.closest('.ritual-inscription');
    if (title?.textContent !== place || !panel || Number(getComputedStyle(panel).opacity) < .5) return false;
    const bounds = panel.getBoundingClientRect();
    return bounds.left > innerWidth * .66 && bounds.right <= innerWidth &&
      bounds.top >= 0 && bounds.bottom <= innerHeight;
  }, place, { timeout: 8000 });
  assert.equal(await frame.locator('.ritual-inscription').count(), 1);
  assert.equal(await frame.locator('.ritual-banner, .ritual-bagua-svg, .ritual-compass-wrap, .bl-portal-banner, #realm-portal-prompt').count(), 0);
}

async function checkGateLink(frame, name) {
  const prompt = frame.locator('.teleport-prompt-btn');
  await prompt.waitFor({ state: 'visible', timeout: 15000 });
  const result = await prompt.evaluate(button => {
    const panel = button.parentElement;
    const title = panel.querySelector('h1,h2');
    const {left,top,width,height} = title.getBoundingClientRect();
    const hit = document.elementFromPoint(left+width/2,top+height/2)?.closest('button');
    return {
      label:title.textContent,
      topLeft:left<innerWidth*.33 && top<innerHeight*.25,
      clickable:hit===button,
      onlySecondLine:!button.nextElementSibling.getClientRects().length,
    };
  });
  assert.deepEqual(result, {label:name,topLeft:true,clickable:true,onlySecondLine:true});
  await prompt.click({timeout:15000});
  await page.locator('.teleport-picker').waitFor({state:'visible', timeout:15000});
}
async function checkpoint(name) {
  await page.screenshot({path:path.join(out,name+'.jpg'),quality:93,timeout:35000});
  const state=await page.evaluate(()=>({
    world:window.__game.activeSecretRealm || 'scroll',
    playing:window.__game.mode==='playing',
    frames:document.querySelectorAll('iframe').length,
  }));
  steps.push({name,...state});
  console.log(name, state);
}
async function ready(key) {
  await page.waitForFunction(k=>!!window.__game.realmIframe?.contentWindow?.[k],key);
  return (await page.locator('iframe').first().elementHandle()).contentFrame();
}
let launch;
async function pick(id) {
  launch={id,count:await page.evaluate(()=>window.__game.cloudFrames)};
  await page.locator('button[data-teleport="'+id+'"]').click({timeout:20000});
}

// Fixed viewpoints only for visual comparisons. The route between realms,
// the village shortcut and all motion switches use the game's controls.
async function pose(frame,x,z,yaw,hour,pitch=-.07,height=null) {
  await frame.evaluate(({x,z,yaw,hour,pitch,height})=>{
    const g=window.__bianliang||window.__game;
    (g.timeSystem||g.dayNight).setHour(hour);
    g.touring.setMode(height===null?'walk':'flight',{silent:true});
    const p=g.sim.state.player;
    p.position=[x,height??g.world.surfaceYAt(x,z),z];
    p.velocity=[0,0,0];g.sim.forwardSpeed=0;p.yaw=yaw;p.pitch=pitch;
  },{x,z,yaw,hour,pitch,height});
  await frame.waitForTimeout(1800);
}

async function visitShops(){
  // One continuous walk into a corner shop. Stay on the axis of the side
  // arcade to cross the threshold, then walk back in from the quay.
  await pose(page,153.32,889.81,Math.PI,12.17,-.005);
  await page.keyboard.press('KeyU');
  await page.waitForFunction(()=>window.__game.world.countyTown.shops.people.at(-1).rig!=null,null,{timeout:18000});
  async function walkTo(axis,x,dir){
    try{
      await page.keyboard.down('KeyW');
      await page.waitForFunction(([a,x,dir])=>window.__game.sim.state.player.position[a]*dir>=x*dir,
        [axis,x,dir],{timeout:12700});
    }finally{await page.keyboard.up('KeyW');}
    await page.waitForFunction(()=>window.__game.sim.state.player.speed<.06,null,{timeout:3500});
  }
  await walkTo(2,892.628,1);
  await page.keyboard.press('KeyX');
  await page.waitForFunction(()=>document.querySelector('.toast.visible')?.textContent.includes('青溪瓷行'),null,{timeout:5000});
  await checkpoint('09-china');
  await page.keyboard.press('KeyY');
  await page.waitForFunction(()=>document.querySelector('.toast.visible')?.textContent.includes('点了点头'),null,{timeout:10000});
  await page.waitForFunction(()=>!window.__game.world.player.userData.hero.gestureActive);
  await page.evaluate(()=>{window.__game.sim.state.player.yaw=-Math.PI/2;});
  await page.waitForTimeout(656);
  await walkTo(0,148.545,-1);
  await checkpoint('09a-side');
  await page.evaluate(()=>{window.__game.sim.state.player.yaw=Math.PI/2;});
  await page.waitForTimeout(590);
  await walkTo(0,153.034,1);
  samples.shops=await page.evaluate(()=>{
    const g=window.__game,county=g.world.countyTown,{position:[x,y,z]}=g.sim.state.player;
    return {open:county.shops.people.filter(p=>p.actor.visible).length,
      error:Math.abs(y-county.shops.floorAt(x,z)),stalls:county.fair.sites.length};
  });
  assert.ok(samples.shops.error<.083&&samples.shops.open>0&&samples.shops.stalls===18);
  await pose(page,153.32,892.818,Math.PI,19.59,.013);
  await page.keyboard.press('KeyU');
  await checkpoint('09b-shine');
  await pose(page,153.32,892.818,Math.PI,1.15,.013);
  await page.waitForFunction(()=>{
    const {shops,fair}=window.__game.world.countyTown;
    return shops.screens.reeds.visible&&!shops.people.some(p=>p.actor.visible)
      &&!fair.people.some(p=>p.actor.visible)&&!fair.steam.steam.visible;
  },null,{timeout:6000});
  await checkpoint('09c-shutter');
  await pose(page,149.72,883.61,0,10.12,-.077);
  await page.keyboard.press('KeyU');
  await page.keyboard.press('KeyX');
  await page.waitForFunction(()=>document.querySelector('.toast.visible')?.textContent.includes('摊主')||
    document.querySelector('.toast.visible')?.textContent.includes('买家'),null,{timeout:5000});
  await checkpoint('09d-street');
}

async function captureWave(frame, id, inMarket) {
  await frame.waitForFunction(() => {
    const w=(window.__game || window.__bianliang).world;
    const hero=w.player || w.root.parent.children.find(c=>c.userData?.hero);
    return hero?.userData.hero.canGreet;
  },null,{timeout:20000});
  const {stand,before}=await frame.evaluate(market=>{
    const g=window.__game||window.__bianliang;
    return {stand:g.sim.state.player.position.slice(),before:market?g.world.eastMarket.stats.replies:0};
  },inMarket);
  await frame.locator('body').press('KeyY');
  const result=await frame.waitForFunction(({market,before})=>{
    const w=(window.__game || window.__bianliang).world;
    const h=(w.player || w.root.parent.children.find(c=>c.userData?.hero)).userData.hero;
    if(!h.gestureActive || h.gestureWeight<.9 || h.gestureTime<.92) return false;
    const response=document.querySelector(market?'#bl-toast':'.toast.visible')?.textContent;
    if(market ? w.eastMarket.stats.replies<=before || !response?.includes('「') : !response?.includes('拣茶人'))return false;
    const skin=h.glbHolder.getObjectByProperty('isSkinnedMesh',true);
    return {time:h.gestureTime,weight:h.gestureWeight,response,
      hd:typeof h.selectDetail==='function', triangles:skin.geometry.drawRange.count/3,
      texture:skin.material.map.image.width};
  },{market:inMarket,before},{timeout:30000}).catch(async error=>{
    samples[id]=await frame.evaluate(()=>{
      const g=window.__game||window.__bianliang,w=g.world;
      const h=(w.player || w.root.parent.children.find(c=>c.userData?.hero)).userData.hero;
      return {time:h.gestureTime,weight:h.gestureWeight,ready:h.canGreet,started:!!h.wave,
        active:h.gestureActive,replies:w.eastMarket?.stats.replies,position:g.sim.state.player.position,
        yaw:g.sim.state.player.yaw,eye:g.camera?.position.toArray(),
        response:document.querySelector('#bl-toast, .toast.visible')?.textContent};
    }).catch(()=>null);
    console.error(id,{stand,before},samples[id]);
    throw error;
  });
  samples[id]=await result.jsonValue();
  const drift=await frame.evaluate(start=>{
    const [x,,z]=(window.__game||window.__bianliang).sim.state.player.position;
    return Math.hypot(x-start[0],z-start[2]);
  },stand);
  samples[id].drift=drift;
  assert.ok(drift<.42,'挥手时站位移动了 '+drift+' m');
  assert.equal(samples[id].hd,true,'未载入高精主角');
  assert.ok([434388,129996,58000].includes(samples[id].triangles));
  assert.ok(samples[id].texture>=2048);
  await checkpoint(id);
  await frame.waitForFunction(()=>{
    const w=(window.__game || window.__bianliang).world;
    const h=(w.player || w.root.parent.children.find(c=>c.userData?.hero)).userData.hero;
    return h.canGreet && !h.gestureActive && !h.gestureWeight;
  },null,{timeout:15000});
}

// Take both captured gaits over the irregular sequence from the quay
// onto the residential platform, including the small sill at the top.
async function sampleWalk(wet) {
  await page.evaluate(wet=>{
    const {world,scene,camera}=window.__game, actor=world.player;
    const hero=actor.userData.hero, mesh=hero.glbSkin;
    const p=camera.position.clone(), {skinIndex}=mesh.geometry.attributes;
    const hem=[], stats={frames:0,sole:Infinity,cape:Infinity,air:0,missing:0,depth:0,water:0,ducks:0};
    const panel=mesh.skeleton.bones.findIndex(b=>b.name==='CloakLower');
    for(let i=0;i<skinIndex.count;i+=7)if(skinIndex.getX(i)===panel)hem.push(i);
    const render=scene.onBeforeRender;
    scene.onBeforeRender=function(renderer,s,c,...rest){
      if(c===camera){
        const {x,y}=actor.position;
        if(wet || (x>304.9 && x<313.6)) {
          if(wet){
            const surface=world.landscape.groundAt.fields.sample(x,actor.position.z,true);
            stats.depth=Math.max(stats.depth,surface-y);
            stats.water=Math.max(stats.water,hero.boots.levels.x,hero.boots.levels.y);
            stats.ducks=Math.max(stats.ducks,world.paddyMirror.stats.ducks||0);
          }
          const floor=hero.footSurfaceYAt.sole;
          actor.updateMatrixWorld(true);
          let gap=Infinity;
          for(const sole of hero.motion.soles)for(const v of sole.hull){
            p.copy(v).applyMatrix4(sole.bone.matrixWorld);
            gap=Math.min(gap,p.y-floor(p.x,p.z,y,.56));
          }
          for(const i of hem) {
            mesh.getVertexPosition(i,p).applyMatrix4(mesh.matrixWorld);
            if(p.y<y+.6)stats.cape=Math.min(stats.cape,p.y-floor(p.x,p.z,y,.61));
          }
          stats.frames++;
          if(gap>.08)stats.air++;
          if(!hero.useCapture || !Number.isFinite(gap))stats.missing++;
          stats.sole=Math.min(stats.sole,gap);
        }
      }
      return render.call(this,renderer,s,c,...rest);
    };
    window.endStepSample=()=>{scene.onBeforeRender=render;return stats;};
  },wet);
}

async function inspectFields(){
  for(const id of ['well','rice','pond']){
    await page.keyboard.press('Escape');
    await page.locator('[data-visit="'+id+'"]').click({timeout:15000});
    await page.waitForFunction(()=>window.__game.mode==='playing'&&window.__game.touring.mode==='walk'&&!window.__game.arriving);
    await page.evaluate(()=>window.__game.dayNight.setHour(10.6));
    await page.waitForTimeout(1450);
    const tag='08-'+id;
    const origin=await page.evaluate(()=>window.__game.sim.state.player.position);
    if(id==='well'){
      await checkpoint(tag);
      continue;
    }
    await sampleWalk(true);
    const passed=d=>page.waitForFunction(([[x,,z],dist])=>{
      const pos=window.__game.sim.state.player.position;
      return Math.hypot(pos[0]-x,pos[2]-z)>=dist;
    },[origin,d],{timeout:44000});
    try{
      await page.keyboard.down('KeyW');
      await passed(id==='pond'?2.713:3.46);
      await checkpoint(tag);
      await passed(id==='pond'?7.81:8.43);
    }finally{
      await page.keyboard.up('KeyW');
      samples[tag]=await page.evaluate(()=>{
        const stats=window.endStepSample();
        delete window.endStepSample;
        return stats;
      });
    }
    const s=samples[tag];
    console.log(tag,s);
    assert.ok(s.frames>10&&!s.missing&&Number.isFinite(s.cape));
    assert.ok(s.sole>-.012&&s.cape>-.012,id+' mud contact');
    assert.ok(s.depth>.057&&s.water>.06,id+' did not enter water');
    if(id==='pond')assert.ok(s.ducks>=4,'mallard reflections');
  }
}

async function walkStoneSteps() {
  const routes = [
    ['up', 1, false], ['down', -1, false],
    ['run-up', 1, true], ['run-down', -1, true],
  ];
  for (const [name,dir,run] of routes) {
    const x = dir>0 ? 304.64 : 313.94;
    await pose(page,x,865+(318-x)*.0208,dir>0?1.55:1.55+Math.PI,11.72,-.24);
    const id='08-steps-'+name;
    await sampleWalk(false);
    try {
      if(run)await page.keyboard.down('ShiftLeft');
      await page.keyboard.down('KeyW');
      for(const target of dir>0?[310.41,313.31]:[311.57,305.33]){
        await page.waitForFunction(([t,d])=>(window.__game.sim.state.player.position[0]-t)*d>=0,[target,dir],{timeout:35000});
        if(target>310 && target<312)await checkpoint(id);
      }
    } finally {
      await page.keyboard.up('KeyW');
      if(run)await page.keyboard.up('ShiftLeft');
      samples[id]=await page.evaluate(()=>{const stats=window.endStepSample();delete window.endStepSample;return stats;});
    }
    const s=samples[id];
    console.log(id,s);
    assert.ok(s.frames>10 && !s.missing && Number.isFinite(s.cape));
    assert.ok(s.sole>-.012 && s.cape>-.012, id+' stone contact');
  }
}

async function captureGait(frame,id) {
  Object.assign(samples,await checkGait(frame,id,checkpoint));
  if(frame===page){
    await walkStoneSteps();
    await inspectFields();
  }
}

try {
  const start=Date.now();
  await page.goto(base,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>!!window.__game);
  samples.devices={scroll:await checkWebGPU(page,'主世界')};
  samples.startupMs=Date.now()-start;
  assert.equal(await page.evaluate(()=>window.__game.renderer.frameAutoUpdate),false);
  await checkpoint('00-scroll');
  await page.evaluate(()=>{
    if(window.__bianliang) throw Error('Capital mounted with the main world');
    document.querySelector('[data-action=skip]')?.click();
  });
  await page.waitForFunction(()=>window.__game.mode==='playing'||document.querySelector('.start-free')?.offsetWidth);
  if(!await page.evaluate(()=>window.__game.getFreeFlight()))await page.keyboard.press('KeyR');
  await page.waitForFunction(()=>window.__game.mode==='playing'&&window.__game.getFreeFlight());
  await page.keyboard.press('KeyU');
  await page.waitForTimeout(2800);
  await measure(page,'ferry');
  await checkpoint('00a-landscape');
  await page.waitForTimeout(6500);
  await measure(page,'settled');
  await page.keyboard.press('KeyU');
  await checkAlmanac(page);
  if(detail)await checkScrollMenu(page,checkpoint);
  await page.keyboard.press('KeyG');
  await page.keyboard.down('KeyW');
  await page.locator('button[data-teleport="bianliang"]').waitFor({state:'visible',timeout:35000});
  await page.keyboard.up('KeyW');
  await checkpoint('01-formation');
  // Read the rendered line, not just its target CSS width. A width
  // transition used to leave the bar a whole building phase behind.
  await page.evaluate(() => {
    const steps = window.capitalLoad = [];
    function read() {
      const city = document.querySelector('iframe.bianliang-realm-frame')?.contentDocument;
      const boot = city?.getElementById('bl-boot');
      const fill = city?.getElementById('bl-boot-fill');
      if (fill?.offsetWidth && getComputedStyle(boot).position === 'fixed') {
        const pct = Number(boot.getAttribute('aria-valuenow'));
        if (steps.at(-1)?.pct !== pct) {
          const bar = fill.parentElement.getBoundingClientRect();
          const end = fill.getBoundingClientRect().right;
          const boat = fill.querySelector('svg').getBoundingClientRect();
          steps.push({
            pct, text: city.getElementById('bl-boot-pct').textContent,
            width: 100 * (end - bar.left) / bar.width,
            offset: boat.left + boat.width / 2 - end,
            at: Math.round(performance.now()),
          });
        }
      }
      if (!city?.defaultView?.__bianliang && steps.at(-1)?.pct !== 100) requestAnimationFrame(read);
    }
    requestAnimationFrame(read);
  });
  await pick('bianliang');
  await page.waitForFunction(()=>window.__game.getTeleportRitual()?.progress>.08,null,{timeout:20000});
  const visibleGate=await page.evaluate(()=>{
    const fx=window.__game.teleportFormations.root.getObjectByName('teleport-ritual-3d-fx');
    const veil=document.querySelector('.teleport-ritual-veil');
    const gate=window.__game.getTeleportRitual().sourceNode.visuals;
    const canvas=gate.face.material.map.image;
    const center=canvas.getContext('2d').getImageData(canvas.width/2,canvas.height/2,1,1);
    let planes=0;
    gate.portalWheel.traverse(o=>{if(o.isMesh && o.geometry.type==='PlaneGeometry')planes++;});
    return {
      planes, centerAlpha:center.data[3],
      dragon:fx?.visible && fx.getObjectByName('ritual-ethereal-chinese-loong')?.visible,
      cover:!!document.querySelector('#interface > .ritual-cloud-backdrop'),
      oldDial:!!veil?.querySelector('.ritual-bagua-svg,.ritual-compass-wrap'),
    };
  });
  assert.deepEqual(visibleGate,{planes:1,centerAlpha:0,dragon:true,cover:true,oldDial:false});
  await checkInscription(page, '东京汴梁');
  await checkpoint('02-gold');
  await checkCloudFlight();
  const capital=await ready('__bianliang');
  samples.devices.capital=await checkWebGPU(capital,'汴京');
  samples.capitalLoad=await page.evaluate(()=>window.capitalLoad);
  const progress=samples.capitalLoad;
  assert.ok(progress.some(s=>s.pct===48),'The city must paint while it is being built');
  assert.equal(progress.at(-1)?.pct,100);
  for (const [i,s] of progress.entries()) {
    assert.equal(s.text,s.pct+'%');
    assert.ok(!i || progress[i-1].pct < s.pct,'Capital progress went backwards');
    assert.ok(Math.abs(s.width-s.pct)<.05 && Math.abs(s.offset)<.1,JSON.stringify(s));
  }
  assert.equal(await capital.evaluate(()=>window.__bianliang.renderer.frameAutoUpdate),false);
  await capital.evaluate(()=>{
    if(window.__game) throw Error('Scroll mounted inside capital');
    window.__bianliang.finishOpeningIntro(true);
    document.getElementById('bl-jump-commercial-street').click();
  });
  await capital.waitForFunction(()=>window.__bianliang.world.eastMarket.stats.active>0,null,{timeout:20000});
  const suspended=await page.evaluate(()=>window.__game.renderer.info.frame);
  await page.waitForTimeout(2000);
  await measure(capital,'eastMarket');
  assert.equal(await page.evaluate(()=>window.__game.renderer.info.frame),suspended);
  await checkpoint('03-east-market');
  await checkAlmanac(capital);
  if(detail) {
    await checkCapitalMenu(capital,checkpoint);
    await capital.locator('body').press('KeyU');
    await pose(capital,104,611,.78,12);
    await measure(capital,'teaHouse');
    await checkpoint('03a-stalls');
    await pose(capital,114,611,2.41,9.45);
    await checkpoint('03b-awning');
    await pose(capital,117,611,.95,16.9);
    await checkpoint('03c-dusk');
    await pose(capital,103,612,1.57,12);
    await captureGait(capital,'03d-capital');
    await capital.locator('body').press('KeyU');
    await pose(capital,109,610,0,12);
    await captureWave(capital,'03e-wave',true);
    await visitWharf(capital);
    await visitWell(capital);
    await visitNeighborhoods(capital);
  }
  await capital.evaluate(()=>document.getElementById('bl-jump-lanterns').click());
  await capital.waitForFunction(()=>window.__bianliang.world.root.getObjectByName('zhouqiao-night-lanterns')?.visible,null,{timeout:20000});
  await capital.locator('body').press('KeyU');
  await page.waitForTimeout(1300);
  await checkpoint('04-river');
  await capital.locator('body').press('KeyU');
  // After declining the automatic invitation, the location is the only
  // gate shortcut. Re-enter from there without flying out and back.
  await capital.evaluate(()=>{
    const {sim,world,touring}=window.__bianliang;
    touring.setMode('flight',{silent:true});
    sim.state.player.position=[...world.returnPortal];
    sim.state.player.velocity=[0,0,0];
    sim.forwardSpeed=0;
  });
  await page.locator('.teleport-picker').waitFor({state:'visible',timeout:20000});
  await page.keyboard.press('Escape');
  await page.locator('.teleport-picker').waitFor({state:'hidden',timeout:8000});
  await checkGateLink(capital,'宣德门');
  // A direct capital-to-valley transfer should not wake or reallocate
  // the scroll's full-size canvas for a single frame between iframes.
  const resized=await page.evaluateHandle(()=>{
    const state={count:0};
    state.observer=new MutationObserver(()=>state.count++);
    state.observer.observe(window.__game.renderer.domElement,{attributeFilter:['width','height']});
    return state;
  });
  await pick('crimsonLoong');
  await capital.waitForFunction(()=>window.__bianliang.portal.active,null,{timeout:15000});
  await checkInscription(capital, '丹枫赤龙谷');
  await checkpoint('04b-gold');
  await checkCloudFlight();
  await page.waitForFunction(()=>window.__game.activeSecretRealm==='crimsonLoong',null,{timeout:30000});
  const valley=await ready('__READY');
  assert.equal(await resized.evaluate(state=>{
    state.observer.disconnect();
    return state.count;
  }),0);
  await resized.dispose();
  assert.equal(await page.evaluate(()=>window.__game.renderer.info.frame),suspended);
  samples.devices.valley=await checkValley(valley);
  assert.equal(await valley.evaluate(()=>window.__realm?.fpsInfo.rider),'hd');
  await page.waitForTimeout(1600);
  await checkpoint('05-valley');
  if(detail)await checkValleyMenu(valley,checkpoint);
  await valley.locator('body').press('KeyG');
  await pick('ferry');
  await checkInscription(valley, '望江津');
  assert.equal(await valley.locator('#realm-hud:visible, #snd:visible, #cr:visible').count(),0);
  await checkpoint('05b-red');
  await checkCloudFlight();
  await page.waitForFunction(()=>!window.__game.inSecretRealm&&!window.__game.getTeleportRitual()
    && !document.querySelector('iframe'),null,{timeout:45000});
  await page.waitForFunction(()=>document.querySelector('.location-name')?.textContent==='望江津',null,{timeout:15000});
  assert.equal(await page.locator('.ritual-cloud-backdrop canvas').count(),0);
  await checkpoint('06-return');
  await checkGateLink(page,'望江津');
  await page.keyboard.press('Escape');
  await page.waitForFunction(()=>window.__game.mode==='playing',null,{timeout:15000});
  assert.equal(steps.at(-1).playing,true);
  assert.equal(await page.evaluate(()=>Math.abs(window.__game.sim.state.player.position[0]+182)<100),true);
  if(detail) {
    await page.keyboard.press('Escape');
    const visit = page.locator('[data-action="visitTea"]');
    await visit.waitFor({state:'visible',timeout:16000});
    const timing = await visit.evaluateHandle(button=>{
      const elapsed = {};
      button.addEventListener('click',()=>{
        const start=performance.now();
        let previous=start;
        const watch=()=>{
          const now=performance.now();
          elapsed.maxFrameGap=Math.max(elapsed.maxFrameGap??0,Math.round(now-previous));
          previous=now;
          if(window.__game.arriving){
            const note=document.querySelector('dialog.visit-arrival[open] small');
            if(note && elapsed.oldHudHidden==null){
              elapsed.oldHudHidden=getComputedStyle(document.querySelector('#interface')).opacity==='0';
            }
            if(note?.textContent.includes('/'))elapsed.nearby=note.textContent;
            elapsed.pendingFrames=(elapsed.pendingFrames||0)+1;
            requestAnimationFrame(watch);
          }else elapsed.ready=Math.round(performance.now()-start);
        };
        requestAnimationFrame(watch);
        setTimeout(()=>elapsed.nextTask=Math.round(performance.now()-start),0);
        requestAnimationFrame(()=>requestAnimationFrame(()=>elapsed.frames=Math.round(performance.now()-start)));
      },{once:true,capture:true});
      return elapsed;
    });
    await visit.click({timeout:45000});
    await page.waitForFunction(t=>t.ready!=null && t.frames!=null && window.__game.mode==='playing'
      && window.__game.touring.mode==='walk',timing,{timeout:30000});
    samples.teaArrival = await page.evaluate(t=>{
      const game=window.__game,[x,,z]=game.sim.state.player.position;
      const [tx,,tz]=game.world.villageLife.teaVisit.position;
      return {...t,distance:Math.hypot(tx-x,tz-z)};
    },timing);
    await timing.dispose();
    console.log('Tea visit',samples.teaArrival);
    assert.ok(samples.teaArrival.distance<1,'Tea visit must land by the tea seller');
    assert.ok(samples.teaArrival.pendingFrames>0,'The visit must keep delivering frames');
    assert.ok(samples.teaArrival.oldHudHidden,'Stale controls visible over the departing scene');
    assert.equal(await page.locator('dialog.visit-arrival').count(),0);
    assert.equal(await page.locator('#interface').evaluate(el=>getComputedStyle(el).opacity),'1');
    await page.evaluate(()=>window.__game.dayNight.setHour(12.25));
    await page.waitForTimeout(4000);
    await measure(page,'teaFarm');
    await page.locator('.neighbour-actions [data-action="talk"]').waitFor({state:'visible',timeout:10000});
    await captureWave(page,'07-wave',false);
    await page.keyboard.press('KeyX');
    await page.waitForFunction(()=>document.querySelector('.toast.visible')?.textContent.includes('拣茶人'),null,{timeout:8000});
    await page.waitForTimeout(400);
    await checkpoint('07-tea');
    await page.keyboard.press('KeyU');
    const {position:[x,,z],yaw}=await page.evaluate(()=>{
      const {position,yaw}=window.__game.world.villageLife.teaVisit;
      return {position,yaw};
    });
    await pose(page,x,z,yaw,12.25);
    await checkpoint('07a-house');
    await pose(page,-417,-40,.1,12.25);
    await measure(page,'village');
    await checkpoint('07b-door');
    await pose(page,-384,-42,.19,11,-.29,39);
    await measure(page,'ridge');
    samples.lod=await page.evaluate(()=>window.__game.world.terrainLOD.stats);
    assert.ok(samples.lod.ready === samples.lod.total && !samples.lod.failed && samples.lod.live < samples.lod.full);
    await checkpoint('07c-trail');
    await pose(page,180,948,0,12.25);
    await captureGait(page,'08-scroll');
    await visitShops();
    samples.posterns=await runPosterns(page,checkpoint);
    samples.lizhu=await hearStream(page,checkpoint);
    await checkWalkingControls(page,checkpoint);
    await eastward(page,{ready,pick,checkpoint,samples,measure});
  }
  assert.deepEqual(errors,[]);
} catch(error) {
  console.error(await page.evaluate(()=>window.__game?.sim.state.player.position).catch(()=>null));
  await page.screenshot({path:path.join(out,'failure.jpg'),timeout:15000}).catch(()=>{});
  throw error;
} finally {
  await writeFile(path.join(out,'journey.json'),JSON.stringify({steps,errors,warnings:[...warnings],samples},null,2),'utf8');
  await browser.close();
}
