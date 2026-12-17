// Real navigation, then a normal reload in the same page. No cache overrides,
// synthetic completion calls, renderer mocks or fixed waits in either sample.
// npm run verify:startup -- http://127.0.0.1:4174/ output/startup
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { cpus } from 'node:os';
import { launchDedicated, checkWebGPU } from './dedicated-gpu.mjs';
import { checkScrollSizes } from './check-menus.mjs';
const require = createRequire(import.meta.url);
let engine;
try {
  engine = require('playwright');
} catch {
  engine = require(process.env.PLAYWRIGHT_PATH ||
    path.join(process.env.APPDATA || '', 'npm', 'node_modules', 'playwright'));
}

const args = process.argv.slice(2).filter(x => !x.startsWith('--'));
const base = args[0] || 'http://127.0.0.1:4174/';
const dir = path.resolve(args[1] || 'output/startup');
const profile = process.argv.includes('--profile');
const once = process.argv.includes('--once');
const verbose = process.argv.includes('--details');
const timeout = 240000;
const capture = process.argv.includes('--pictures');
const layouts = process.argv.includes('--layouts');
const compare = process.argv.includes('--baseline');
// Average host occupancy, including concurrent jobs, over this navigation.
function cpuTimes(){
  let total=0,idle=0;
  for (const {times} of cpus()) {
    idle+=times.idle;
    total+=Object.values(times).reduce((a,b)=>a+b,0);
  }
  return {total,idle};
}
const viewport = {width:1360,height:768};

// Collect timings inside the page. In a main-thread stall, Playwright's
// polling interval does not describe what the player actually saw.
function observeStartup() {
  if (window !== window.top) return;
  performance.setResourceTimingBufferSize(3000);
  const now = () => Math.round(performance.now());
  const trace = window.startupTrace = { stages:[], painted:[], tasks:[], gaps:[] };
  const { stages, painted, tasks, gaps } = trace;
  if (PerformanceObserver.supportedEntryTypes.includes('longtask')) {
    new PerformanceObserver(list => {
      for (const e of list.getEntries()) tasks.push({at:Math.round(e.startTime), ms:Math.round(e.duration)});
    }).observe({type:'longtask',buffered:true});
  }
  document.addEventListener('DOMContentLoaded', () => trace.dom = now(), {once:true});
  window.addEventListener('load', () => trace.load = now(), {once:true});
  const readBar = boot => {
    if (!boot) return;
    const pct = Number(boot.getAttribute('aria-valuenow'));
    const label = boot.querySelector('.boot-stage-label')?.textContent.trim();
    const prev = stages.at(-1);
    const note = boot.querySelector('.boot-note')?.textContent || '';
    const modules = note.match(/已读取 (\d+) 个模块/);
    if (modules) {
      const item = trace.modules ??= {at:now(),loaded:0,updates:0};
      if (Number(modules[1]) > item.loaded) {
        item.loaded = Number(modules[1]);
        if (pct!==1+Math.min(4,Math.floor(item.loaded/100))) item.invalid = true;
        item.updates++;
        item.updated = now();
      }
    }
    const compiled=note.match(/编译.+?([0-9]+) \/ ([0-9]+)$/);
    if (compiled) {
      const part = label==='江中倒影' ? 'reflection' : 'compilation';
      const loaded=+compiled[1], total=+compiled[2];
      if (trace[part]?.loaded !== loaded) {
        const item=trace[part]??={loaded:0,total,at:now(),updates:0};
        if (item.total!==total || loaded<item.loaded || loaded>total) item.invalid=true;
        item.loaded=loaded;
        item.updated=now();
        item.updates++;
      }
    }
    if (!label || (prev?.pct === pct && prev.label === label)) return;
    stages.push({at:now(), pct, label, timer:boot.querySelector('.boot-elapsed')?.textContent});
  };
  const attach = new MutationObserver(() => {
    const boot = document.getElementById('boot');
    if (!boot?.querySelector('.boot-percent')) return;
    attach.disconnect();
    readBar(boot);
    const changes = new MutationObserver(() => {
      readBar(boot);
      if (boot.classList.contains('is-complete')) {
        trace.reveal = now();
        changes.disconnect();
      }
    });
    changes.observe(boot,{subtree:true,childList:true,attributes:true,attributeFilter:['aria-valuenow','class']});
    const removed = new MutationObserver(() => {
      if (!boot.isConnected) {
        trace.removed = now();
        removed.disconnect();
      }
    });
    removed.observe(boot.parentNode,{childList:true});
  });
  attach.observe(document,{subtree:true,childList:true});
  let last = 0;
  const frame = () => {
    const t = now(), boot = document.getElementById('boot');
    if (last && t-last >= 100) gaps.push({at:last,ms:t-last,pct:painted.at(-1)?.pct});
    last = t;
    if (boot && !trace.reveal) {
      const track = boot.querySelector('.boot-progress-track');
      const fill = boot.querySelector('.boot-progress-fill');
      const width = track?.getBoundingClientRect().width;
      if (width && fill) {
        const pct = Number(boot.getAttribute('aria-valuenow'));
        const bar = Math.round(fill.getBoundingClientRect().width/width*100);
        if (boot.querySelector('.boot-percent')?.textContent.trim() !== pct+'%') trace.mislabeled = true;
        const prev = painted.at(-1);
        if (prev?.pct !== pct || prev.bar !== bar) painted.push({at:t,pct,bar});
      }
    }
    if (window.__game) {
      trace.game ??= t;
      const skip = document.querySelector('[data-action=skip]');
      if (skip && !trace.canSkip) {
        const r = skip.getBoundingClientRect();
        if (r.width && skip.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))) trace.canSkip = t;
      }
      if (trace.canSkip && t>trace.canSkip) trace.nextFrame ??= t;
      if (window.__game.mode === 'playing') trace.playing ??= t;
      if (trace.playing && window.__game.getFreeFlight()) trace.responded ??= t;
    }
    if (!trace.responded || !trace.removed) requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

function summary(trace) {
  const detail = trace.stages.map((s,i,a) => ({
    ...s, ms:(a[i+1]?.at ?? trace.reveal)-s.at,
  }));
  const painted = trace.painted.filter((s,i,a) => !i || s.pct !== a[i-1].pct);
  const holds = painted.map((s,i,a) => ({
    pct:s.pct, bar:s.bar, at:s.at, ms:(a[i+1]?.at ?? trace.reveal)-s.at,
  }));
  const slowest = list => [...list].sort((a,b) => b.ms-a.ms).slice(0,6);
  return {
    panel:trace.marks['qianli:panel'] ?? null, renderer:trace.marks['qianli:renderer'] ?? null,
    firstPaint:trace.fcp, firstDraw:trace.marks['qianli:first-draw'] ?? null,
    firstFrame:trace.marks['qianli:first-frame'] ?? null,
    maxBarDifference:Math.max(0,...trace.painted.map(s=>Math.abs(s.pct-s.bar))),
    maxGapAfterReveal:Math.max(0,...trace.gaps.filter(s=>s.at>=trace.reveal).map(s=>s.ms)),
    reveal:trace.reveal, canSkip:trace.canSkip, removed:trace.removed,
    gpuDrain:trace.marks['qianli:first-frame']-trace.marks['qianli:first-draw'] || null,
    playing:trace.playing, responded:trace.responded, skipLatency:trace.playing-trace.beforeSkip,
    firstStep:detail[0]?.at, visibleChanges:painted.length,
    slowStages:slowest(detail), slowFrames:slowest(trace.gaps), holds:slowest(holds),
    maxBlocking:Math.max(0,...trace.tasks.filter(x=>x.at<trace.reveal).map(x=>x.ms)),
    tail:trace.reveal-trace.stages.find(x=>x.pct>=95)?.at,
    complete:detail.at(-1)?.ms,
  };
}

await mkdir(dir,{recursive:true});
const report = {base,viewport,time:new Date().toISOString(),profile,capture,compare,runs:[],errors:[],warnings:[]};
const browser = await launchDedicated(engine.chromium);
try {
  const page = await browser.newPage({viewport});
  page.setDefaultTimeout(timeout);
  page.on('pageerror', e=>{console.error(e.stack?.slice(0,660)); report.errors.push(e.message);});
  page.on('response', r=>{if(r.status()>=400) report.errors.push(r.status()+' '+r.url());});
  page.on('console', msg=>{
    if (msg.type()==='error') report.errors.push(msg.text().slice(0,450));
    else if (msg.type()==='warning') report.warnings.push(msg.text().slice(0,200));
  });
  await page.addInitScript(observeStartup);
  const cdp = profile && await page.context().newCDPSession(page);
  for (const name of once ? ['cold'] : ['cold','reload']) {
    console.log(new Date().toISOString(),name);
    if (cdp) {
      await cdp.send('Profiler.enable');
      await cdp.send('Profiler.start');
    }
    const begin = cpuTimes();
    if (name === 'cold') await page.goto(base,{waitUntil:'commit'});
    else await page.reload({waitUntil:'commit'});
    if (capture && name==='cold') {
      // Diagnostic run only. Screenshots can add significant main-thread time.
      for(const pct of [30,46,87]){
        await page.waitForFunction(n=>document.querySelector('#boot')?.getAttribute('aria-valuenow')>=n || !!window.__game,pct);
        await page.screenshot({path:path.join(dir,'load-'+pct+'.jpg'),quality:94});
      }
    }
    await page.waitForFunction(()=>{
      if (document.querySelector('#boot')?.textContent.includes('未能载入山水')) throw Error(document.querySelector('#boot').innerText);
      return window.startupTrace?.canSkip && window.startupTrace?.removed;
    });
    await page.evaluate(()=>window.startupTrace.beforeSkip = Math.round(performance.now()));
    await page.locator('[data-action=skip]').click({timeout:35000});
    await page.waitForFunction(()=>window.__game?.mode==='playing');
    if (!await page.evaluate(()=>window.__game.getFreeFlight())) await page.keyboard.press('KeyR');
    await page.waitForFunction(()=>window.startupTrace?.responded);
    if (cdp) {
      const sample = await cdp.send('Profiler.stop');
      await writeFile(path.join(dir,name+'.cpuprofile'),JSON.stringify(sample.profile));
      await cdp.send('Profiler.disable');
    }
    const trace = await page.evaluate(()=>{
      const resources = performance.getEntriesByType('resource').filter(e=>e.responseEnd<=window.startupTrace.reveal);
      return {
        ...window.startupTrace,
        fcp:Math.round(performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? 0),
        marks:Object.fromEntries(performance.getEntriesByType('mark').filter(e=>e.name.startsWith('qianli:')).map(e=>[e.name,Math.round(e.startTime)])),
        resources:{count:resources.length, viaCache:resources.filter(e=>!e.transferSize && e.decodedBodySize).length,
          transfer:resources.reduce((n,e)=>n+e.transferSize,0), decoded:resources.reduce((n,e)=>n+e.decodedBodySize,0)},
      };
    });
    const device = await checkWebGPU(page,'画卷初载');
    const end=cpuTimes();
    const stats = summary(trace);
    stats.hostBusyPct=Math.round(100*(1-(end.idle-begin.idle)/Math.max(1,end.total-begin.total)));
    report.runs.push({name,device,stats,trace});
    console.log('CPU',stats.hostBusyPct+'%', 'GPU ready',stats.firstFrame, 'gap after reveal',stats.maxGapAfterReveal);
    console.log(name,stats.reveal+'ms reveal',stats.responded+'ms flying',stats.visibleChanges+' changes',
      'max hold',stats.holds[0], 'max task',stats.maxBlocking+'ms');
    if (verbose) console.table(trace.stages.map((s,i,a)=>({...s,ms:(a[i+1]?.at ?? stats.reveal)-s.at})));
    assert.ok(trace.stages.length >= 6 && stats.visibleChanges >= 5, 'Missing progress updates');
    assert.ok(trace.stages.every((s,i,a)=>s.pct>=(a[i-1]?.pct ?? 0)&&s.pct<=100), 'Progress reversed or overflowed');
    assert.equal(trace.stages.at(-1).pct,100);
    assert.ok(trace.reveal<=trace.removed && trace.playing && trace.responded>=trace.playing);
    assert.ok(stats.complete>=0 && stats.complete<1000,'Stalled at 100%');
    if (!compare) {
      assert.ok(stats.firstDraw>0 && stats.firstFrame>=stats.firstDraw);
      assert.ok(trace.stages.at(-1).at>=stats.firstFrame,'Complete before the GPU finished');
      assert.ok(trace.stages.slice(0,-1).every(s=>s.pct<100));
      assert.ok(stats.panel>0 && stats.renderer>=stats.panel, 'Boot panel did not start before the renderer');
      assert.ok(!trace.modules?.invalid, 'Script progress differs from completed requests');
      assert.ok(!trace.mislabeled, 'Visible and accessible percentages are out of sync');
      assert.equal(stats.maxBarDifference,0,'Fill and label are out of sync');
      assert.equal(trace.painted.at(-1)?.pct,100,'No opportunity to paint the completed meter');
      for (const part of ['compilation','reflection']) {
        const item=trace[part];
        assert.ok(item?.total>0 && item.loaded===item.total && !item.invalid,
          'Missing or inconsistent shader progress for '+part);
      }
      const [m,s]=trace.stages.at(-1).timer.split(':').map(Number);
      const clockSkew=trace.stages.at(-1).at-(m*60+s)*1000;
      assert.ok(clockSkew>=0 && clockSkew<1040,'Timer started late');
    }
  }
  if (layouts) {
    report.sizes = await checkScrollSizes(page, label => page.screenshot({
      path:path.join(dir,label+'.jpg'), quality:92,
    }));
    console.log('Menu layouts', report.sizes.samples.length, 'issues', report.sizes.issues.length);
    assert.deepEqual(report.sizes.issues,[]);
  }
  assert.deepEqual(report.errors,[]);
} finally {
  await writeFile(path.join(dir,'startup.json'),JSON.stringify(report,null,2)+'\n');
  await browser.close();
}
