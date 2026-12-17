// Run against the built game in a fresh discrete-GPU Chrome profile.
// npm run verify:performance -- http://127.0.0.1:4174/ output/performance --4k
// Time the first arrival and fully assembled procession with --part=procession
// Isolate the two portal flights with --part=portal --turns=2
// Visit all eight gates on the scroll with --part=portal --circuit
// On a 4K display at 150%, use --desktop --native --panel=2920,-480
// with a point *within* the chosen display in Chrome desktop coordinates.
import { mkdir,writeFile } from 'node:fs/promises';
import { cpus } from 'node:os';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import path from 'node:path';
import { launchDedicated, checkValley, checkWebGPU } from './dedicated-gpu.mjs';
import { surveyFrames, frameStats } from './frame-sampling.mjs';

const require = createRequire(import.meta.url);
let engine;
try { engine=require('playwright'); }
catch { engine=require(process.env.PLAYWRIGHT_PATH ||
  path.join(process.env.APPDATA||'','npm','node_modules','playwright')); }

const argv=process.argv.slice(2);
const has=s=>argv.includes('--'+s);
const option=(s,fallback)=>argv.find(v=>v.startsWith('--'+s+'='))?.split('=')[1]??fallback;
const args=argv.filter(v=>!v.startsWith('--'));
const base=new URL(args[0]||'http://127.0.0.1:4174/');
const dir=path.resolve(args[1]||'output/performance');
const point=option('panel','');
const panel=point?point.split(',').map(Number):null;
const host=has('desktop');
if(panel)assert.ok(host&&!has('4k')&&/^-?\d+,-?\d+$/.test(point),'--panel=x,y needs --desktop');
assert.ok(!host||!has('4k'),'Use --desktop --native for a scaled desktop or --4k at 100%');
const native=has('4k')||has('native');
const [width,height]=has('4k')?[3840,2160]:host?[2560,1440]:has('1080')?[1920,1080]:[1360,768];
const viewport={width,height};
const deviceScaleFactor=host?1.5:1;
const diagnostic=has('diagnostic');
const duration=Number(option('seconds','12'))*1000;
const turns=Number(option('turns','1'));
assert.ok(Number.isInteger(turns)&&turns>=1&&turns<=5);
const part=option('part','all');
const quality=option('quality','high');
assert.ok(['all','scroll','capital','valley','island','gallery','portal','procession'].includes(part));
assert.ok(duration>=2000&&duration<=60000);
assert.ok(['high','medium','low'].includes(quality));
await mkdir(dir,{recursive:true});
const browser=await launchDedicated(engine.chromium,{panel});
const page=panel?browser.contexts()[0].pages()[0]:await browser.newPage({viewport,deviceScaleFactor});
page.setDefaultTimeout(360000);
const report={time:new Date().toISOString(),base:base.href,part,quality,duration,diagnostic,viewport,
  deviceScaleFactor,native,version:browser.version(),devices:{},runs:[],errors:[],warnings:[]};
const save=()=>writeFile(path.join(dir,'performance.json'),JSON.stringify(report)+'\n');
const log=s=>{if (!report.errors.includes(s)) report.errors.push(s); console.error(s);};
page.on('pageerror',err=>log(err.stack?.slice(0,600)||err.message));
page.on('console',e=>{
  if(e.type()==='error') log(e.text().slice(0,360));
  if(e.type()==='warning'&&report.warnings.length<40) report.warnings.push(e.text().slice(0,320));
});
page.on('response',r=>{if(r.status()>=400) log(r.status()+' '+r.url());});
function cpu() {
  const times=cpus().map(c=>c.times);
  return {idle:times.reduce((n,c)=>n+c.idle,0),all:times.reduce((n,c)=>n+Object.values(c).reduce((a,b)=>a+b,0),0)};
}
const shots=has('pictures');
const focus=frame=>frame.evaluate(()=>{
  document.activeElement?.blur?.();
  window.focus();
});
async function sample(frame,id,{keys=[],seconds=duration/1000,target=0,stopAfter=false,destination}={}) {
  await focus(frame);
  const t=cpu(),started=new Date().toISOString();
  let data;
  try {
    for(const key of keys) await page.keyboard.down(key);
    data=await frame.evaluate(surveyFrames,{duration:seconds*1000,diagnostic,target,stopAfter,destination});
  } finally {
    for(const key of [...keys].reverse()) await page.keyboard.up(key);
  }
  const end=cpu();
  const hostBusy=Math.round(100*(1-(end.idle-t.idle)/Math.max(end.all-t.all,1)));
  const stats=frameStats(data.frames.map(f=>f.ms));
  const sceneFrames=data.frames.filter(f=>!f.cloudOnly);
  const med=k=>sceneFrames.map(f=>f[k]).sort((a,b)=>a-b)[Math.floor(sceneFrames.length/2)];
  Object.assign(stats,{hostBusy,triangles:med('tri'),drawCalls:med('draw')});
  if (destination) {
    const intervals=data.frames.filter(row=>row.volume).map(row=>row.ms);
    assert.ok(intervals.length>0,'No volume rendered in '+id);
    data.destination=destination;
    data.scene=frameStats(sceneFrames.map(f=>f.ms));
    data.cloud=frameStats(intervals);
    const covered=data.frames.filter(f=>f.cloudOnly);
    data.cloud.only=covered.length;
    data.cloud.onlyMs=Math.round(covered.reduce((t,f)=>t+f.ms,0));
    console.log(id,destination,'3D',data.scene.fps,'fps, cloud only',data.cloud.onlyMs,
      'ms, through clouds',data.cloud.fps,'fps, p95',data.cloud.p95,'max',data.cloud.longest);
  }
  report.runs.push({id,started,stats,...data});
  await save();
  console.log(id,data.endSize.buffer.join('x'),stats.frames,'frames',stats.fps,'fps, low',stats.low1,
    'p95',stats.p95,'max',stats.longest,'>100',stats.over100,stats.drawCalls,stats.triangles,'CPU',hostBusy,'m',data.distance);
  assert.ok(!data.lostFocus,'Background sample '+id);
  if(panel){
    const {left,top}=report.display;
    assert.deepEqual(await page.evaluate(()=>[screenX,screenY,innerWidth,innerHeight,devicePixelRatio,document.hidden]),
      [left,top,width,height,deviceScaleFactor,false],'Display changed inside '+id);
  }
  if(native||id!=='valley') assert.deepEqual(data.startSize,data.endSize,'Resolution changed inside '+id);
  if (native && quality==='high') {
    const physical=[width*deviceScaleFactor,height*deviceScaleFactor];
    assert.deepEqual(data.endSize.buffer,physical,id+' drawing buffer');
    assert.deepEqual(data.endSize.scene,physical,id+' scene pass');
    if (id==='valley') {
      assert.ok(data.frames[0]?.frame>0,'Valley frame counter missing');
      if(physical[0]*physical[1]>=4000000)
        assert.equal(data.endSize.samples,has('msaa')?4:0,'Valley HDR multisample budget');
    }
  }
  if (shots) await page.screenshot({path:path.join(dir,id+'.jpg'),quality:93,timeout:60000});
  return data;
}
const key=k=>page.keyboard.press(k);
async function go(url='') {
  const u=new URL(url,base);
  u.searchParams.set('quality',quality);
  u.searchParams.set('gpu','dedicated');
  if(native)u.searchParams.set('resolution','native');
  if(has('msaa'))u.searchParams.set('aa','msaa');
  await page.goto(u.href,{waitUntil:'domcontentloaded'});
}
async function scroll(){
  await go();
  await page.waitForFunction(()=>!!window.__game && !document.querySelector('#boot'));
  report.devices.scroll=await checkWebGPU(page,'主世界');
  await page.locator('[data-action=skip]').click();
  await page.waitForFunction(()=>window.__game.mode==='playing');
  if(!await page.evaluate(()=>window.__game.getFreeFlight()))await key('KeyR');
  await page.waitForFunction(()=>window.__game.getFreeFlight());
  if(part==='gallery')return gallery();
  if(part==='portal')return portals();
  await sample(page,'opening');
  const fly=await sample(page,'flight',{keys:['KeyW'],target:282});
  assert.ok(fly.distance>6,'No flight motion');
  await sample(page,'turn',{keys:['KeyD'],seconds:Math.min(8,duration/1000)});
  await key('Escape');
  await page.locator('[data-action="visitTea"]').click();
  await page.waitForFunction(()=>!window.__game.arriving&&window.__game.touring.mode==='walk'&&window.__game.mode==='playing');
  await sample(page,'tea');
  await sample(page,'tea-turn',{keys:['KeyD'],seconds:Math.min(8,duration/1000)});
  await key('Escape');
  await page.locator('button[data-visit="west"]').click();
  await page.waitForFunction(()=>{
    const g=window.__game;
    return !g.arriving&&g.touring.mode==='walk'&&g.mode==='playing'&&g.sim.state.player.position[0]>4000;
  });
  const bridge=await sample(page,'bridge-run',{keys:['Shift','KeyW'],target:58});
  assert.ok(bridge.distance>3,'No walking motion');
  if(has('gallery'))await gallery();
}
// Measure the full exchange at game speed including the first appearance,
// not a recording played back at a fixed animation timestep.
async function gallery() {
  await key('Escape');
  await page.locator('button[data-visit="lizhu"]').click();
  await page.waitForFunction(()=>{
    const g=window.__game;
    return !g.arriving&&g.touring.mode==='walk'&&g.mode==='playing';
  });
  await sample(page,'lizhu');
  await page.waitForFunction(()=>window.__game.bridgeMeeting.ready);
  const approach=await sample(page,'approach',{keys:['KeyW'],seconds:40,target:13.35});
  assert.ok(approach.distance>=13,'Did not walk onto the covered bridge');
  await page.waitForFunction(()=>window.__game.bridgeMeeting.invited&&window.__game.sim.state.player.speed<.06);
  const exchange=await sample(page,'meeting',{keys:['KeyX'],seconds:120,stopAfter:true});
  assert.ok(await page.evaluate(()=>window.__game.bridgeMeeting.completed),'Meeting did not finish');
  assert.ok(exchange.frames.at(-1).t>13500,'Exchange skipped');
}
// Use the actual destination picker. Start timing before its click and keep
// the first half-second of the destination to catch deferred scene uploads.
async function portals() {
  await page.evaluate(()=>window.__game.teleportToFormation('ferry',{immediate:true}));
  await page.waitForTimeout(3600);
  const route=has('circuit') ?
    ['qingxi','yunshuo','diecui','jinxi','yanziwu','haimen','peachBlossomIsland','ferry'] :
    Array.from({length:turns},(_,i)=>i%2?'ferry':'qingxi');
  for (const [i,destination] of route.entries()) {
    await page.locator('.teleport-prompt-btn').waitFor({state:'visible',timeout:15000});
    await key('KeyG');
    await page.locator('button[data-teleport="'+destination+'"]').waitFor({state:'visible',timeout:15000});
    await page.waitForTimeout(500);
    const trip=await sample(page,'portal-'+(i+1),{destination,seconds:60});
    assert.equal(trip.frames.at(-1).phase,'arrived','Portal did not finish');
    assert.equal(trip.frames.at(-1).volume,false,'Sky remained over the city');
    assert.ok(trip.frames.some(f=>f.progress>=.49 && f.progress<=.53 && f.volume),'Uncovered camera cut');
    // A turn towards the destination starts only after the clouds close.
    // The lift can tilt the lens upwards, but should never make the
    // horizon swing through a quarter turn during the visible ascent.
    const ascent=trip.frames.filter(f=>f.progress>=.34 && f.progress<.487);
    assert.ok(ascent.length && ascent.reduce((n,f)=>n+f.turnDegrees,0)<90,
      'Camera spun before entering cloud on the way to '+destination);
    assert.ok(trip.distance>250,'Flight did not change location');
    const arrival=await page.evaluate(id=>window.__game.teleportFormations.getFormationById(id).arrivalPosition,destination);
    assert.ok(Math.hypot(...arrival.map((x,j)=>trip.after[j]-x))<40,'Wrong destination '+destination);
    await page.waitForTimeout(900);
  }
}

async function capital(f) {
  await f.waitForFunction(()=>!!window.__bianliang);
  report.devices.capital=await checkWebGPU(f,'汴京');
  await f.evaluate(()=>{
    window.__bianliang.finishOpeningIntro(true);
    document.getElementById('bl-jump-commercial-street').click();
  });
  await f.waitForFunction(()=>window.__bianliang.world.eastMarket.stats.active>0);
  await sample(f,'market');
  await f.evaluate(()=>{
    const g=window.__bianliang;
    g.timeSystem.setHour(12);
    g.touring.setMode('walk',{silent:true});
    const p=g.sim.state.player;
    Object.assign(p,{position:[103,g.world.surfaceYAt(103,612),612],velocity:[0,0,0],yaw:Math.PI/2,pitch:-.07});
    g.sim.forwardSpeed=0;
  });
  await f.waitForTimeout(1700);
  const run=await sample(f,'market-run',{keys:['Shift','KeyW'],target:51});
  assert.ok(run.distance>3,'No capital motion');
  await f.evaluate(()=>document.getElementById('bl-jump-lanterns').click());
  await f.waitForFunction(()=>window.__bianliang.world.root.getObjectByName('zhouqiao-night-lanterns')?.visible);
  await sample(f,'lanterns');
  for(let i=1;i<=turns;i++){
    await sample(f,i===1?'night-turn':'night-turn-'+i,{keys:['KeyD'],seconds:Math.min(8,duration/1000)});
  }
}
async function procession(f) {
  await f.waitForFunction(()=>!!window.__bianliang);
  report.devices.capital=await checkWebGPU(f,'汴京');
  const {start,views}=await f.evaluate(()=>{
    const g=window.__bianliang;
    g.finishOpeningIntro(true);
    g.timeSystem.setHour(8.65);
    g.setWeather('clear');
    document.getElementById('bl-jump-procession').click();
    return {start:g.world.imperialProcession.state.z,views:g.world.viewStats.bootViews};
  });
  // A second composite of the old texture only adds a fullscreen triangle.
  // Each landing needs a real scene pass, even if two promises settled at once.
  assert.deepEqual(views.map(v=>v.name),['carriage','procession','street','panorama']);
  assert.ok(views.every((v,i)=>v.triangles>1000&&(!i||v.frame>views[i-1].frame)),
    'Repeated boot frame or missing capital view '+JSON.stringify(views));
  report.bootViews=views;
  // Sample the same viewpoint reached by Esc → 宫苑 → 御驾出巡. Include the
  // first batches of skinned actors here, then time a fully dressed party.
  await sample(f,'procession-arrival',{seconds:Math.min(6,duration/1000)});
  await f.waitForFunction(()=>{
    const p=window.__bianliang.world.imperialProcession;
    let actors=0;
    p.group.traverseVisible(o=>{if(/^court-.+-song-/.test(o.name))actors++;});
    return p.state.active && actors===p.animatedWalkerCount+2;
  },null,{timeout:60000});
  const position=()=>f.evaluate(()=>window.__bianliang.world.imperialProcession.state.z);
  const ready=await position();
  await sample(f,'procession');
  const end=await position();
  report.procession={start,ready,end};
  assert.ok(end>ready && ready>start,'Procession did not advance across the bridge');
  // Repeat the original wide view at the same position/lens. Changes in
  // composition and close-up visibility must not skew the comparison.
  await f.evaluate(()=>{
    const g=window.__bianliang;
    g.timeSystem.setHour(8.65);
    g.world.imperialProcession.summonNearZhouqiao(g.timeSystem.getSnapshot());
    g.teleportLocal([16,11.5,492],-.34,'州桥',-.14);
  });
  await sample(f,'procession-wide');
  await key('KeyF');
  await f.waitForFunction(()=>window.__bianliang.touring.isWalking);
  const walk=await sample(f,'procession-walk',{keys:['KeyW'],seconds:3});
  assert.ok(walk.distance>.25,'Player stayed in place after the procession');
  await key('Escape');
  await f.getByRole('tab',{name:'宫苑'}).click();
  await f.locator('#bl-jump-procession').click();
  await f.waitForFunction(()=>window.__bianliang.camera.fov<45);
  await sample(f,'procession-return',{seconds:Math.min(10,duration/1000)});
  await page.keyboard.down('KeyW');
  try{
    await f.waitForFunction(()=>window.__bianliang.camera.fov>54,null,{timeout:5000});
  }finally{await page.keyboard.up('KeyW');}
}
async function valley(f){
  await f.waitForFunction(()=>!!window.__READY && window.__realm?.fpsInfo.rider==='hd');
  report.devices.valley=await checkValley(f);
  await sample(f,'valley');
}
async function island(f){
  await f.waitForFunction(()=>!!window.__huaguo);
  report.devices.island=await checkWebGPU(f,'花果山');
  await sample(f,'island');
  await f.locator('body').press('Escape');
  await f.locator('button[data-visit="peaches"]').click();
  await f.waitForFunction(()=>!window.__huaguo.ui.paused);
  await sample(f,'monkeys');
}
async function enter(id,ready) {
  const from=performance.now();
  await page.locator('button[data-teleport="'+id+'"]').click();
  await page.waitForFunction(k=>!!window.__game.realmIframe?.contentWindow?.[k],ready);
  (report.travel??=[]).push({id,ms:Math.round(performance.now()-from)});
  return (await page.locator('iframe').first().elementHandle()).contentFrame();
}
async function enterGate(id,ready) {
  try {
    await page.keyboard.down('KeyW');
    await page.locator('button[data-teleport="'+id+'"]').waitFor({state:'visible',timeout:110000});
  } finally { await page.keyboard.up('KeyW'); }
  return enter(id,ready);
}
async function home(frame,back,tag) {
  await frame.locator('body').press('KeyG');
  const from=performance.now();
  await page.locator('button[data-teleport="'+back+'"]').click();
  await page.waitForFunction(()=>!window.__game.inSecretRealm&&!window.__game.getTeleportRitual()&&!document.querySelector('iframe'));
  (report.travel??=[]).push({id:tag,ms:Math.round(performance.now()-from)});
  await sample(page,tag);
}
async function across() {
  // Replay the normal approach from the starting viewpoint after the walk.
  await page.evaluate(()=>{
    const g=window.__game,p=g.sim.state.player;
    g.touring.setMode('flight',{silent:true});
    Object.assign(p,{position:[-250,28,200],velocity:[0,0,0],pitch:0,yaw:0});
    g.sim.forwardSpeed=0;
  });
  await page.waitForTimeout(1800);
  await key('KeyG');
  const city=await enterGate('bianliang','__bianliang');
  await capital(city);
  await city.locator('body').press('KeyG');
  const dragon=await enter('crimsonLoong','__READY');
  await valley(dragon);
  await home(dragon,'ferry','return');
  await key('Escape');
  await page.locator('button[data-action="eastSea"]').click();
  await page.waitForFunction(()=>window.__game.sim.state.player.position[0]>6500);
  const fruit=await enterGate('huaguo','__huaguo');
  await island(fruit);
  await home(fruit,'huaguo','return-east');
}

async function actualDisplay() {
  // Only resize this temporary Chrome window. Do not emulate a viewport,
  // change Windows scaling or interfere with the user's open tabs.
  const cdp=await page.context().newCDPSession(page);
  try {
    const {windowId}=await cdp.send('Browser.getWindowForTarget');
    const bounds={windowState:'normal'};
    await cdp.send('Browser.setWindowBounds',{windowId,bounds});
    await cdp.send('Browser.setWindowBounds',{windowId,bounds:{left:panel[0],top:panel[1],width:900,height:480}});
    await page.waitForFunction(([x,y])=>{
      const {availLeft:l,availTop:t,availWidth:w,availHeight:h}=screen;
      return x>=l&&x<l+w&&y>=t&&y<t+h;
    },panel,{timeout:8000});
    await cdp.send('Browser.setWindowBounds',{windowId,bounds:{windowState:'fullscreen'}});
    // At fractional desktop offsets Windows rounds the outer bounds out
    // by one CSS pixel. Require the exact drawable area and scale instead.
    await page.waitForFunction(({width:w,height:h})=>innerWidth===w&&innerHeight===h&&
      Math.abs(screen.width-w)<=1&&Math.abs(screen.height-h)<=1,viewport,{timeout:8000});
    const {bounds:full}=await cdp.send('Browser.getWindowForTarget');
    assert.equal(full.windowState,'fullscreen');
    const info=await page.evaluate(async()=>{
      const t=[];
      for(let i=0;i<25;i++)t.push(await new Promise(r=>requestAnimationFrame(r)));
      const gaps=t.slice(1).map((n,i)=>n-t[i]).sort((a,b)=>a-b);
      return {left:screenX,top:screenY,width:innerWidth,height:innerHeight,dpr:devicePixelRatio,
        hidden:document.hidden,initialRafMs:+gaps[12].toFixed(2)};
    });
    console.log('Physical display',info);
    assert.equal(info.hidden,false);
    assert.deepEqual([info.width,info.height,info.dpr],[width,height,deviceScaleFactor]);
    return info;
  } finally {
    await cdp.detach();
  }
}

try {
  if(panel)report.display=await actualDisplay();
  console.log('begin',part,viewport,deviceScaleFactor,quality,report.time);
  if(['scroll','all','gallery','portal'].includes(part)) await scroll();
  if(part==='all') await across();
  if(part==='capital'){await go('bianliang-realm.html');await capital(page);}
  if(part==='procession'){await go('bianliang-realm.html');await procession(page);}
  if(part==='valley'){await go('crimson-loong-realm.html');await valley(page);}
  if(part==='island'){await go('huaguo-realm.html');await island(page);}
  assert.deepEqual(report.errors,[]);
} finally {
  await save();
  await browser.close();
}
