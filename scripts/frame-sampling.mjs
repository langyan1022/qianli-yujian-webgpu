// Frame intervals use the browser's animation clock, not simulation dt
// (which is clamped during a long frame). Keep the raw samples for review.
export function frameStats(intervals) {
  if (!intervals.length || !intervals.every(ms => Number.isFinite(ms) && ms>0)) {
    throw new RangeError('Missing or invalid frame intervals');
  }
  const ordered = [...intervals].sort((a,b) => a-b);
  const frames = ordered.length;
  const quantile = p => ordered[Math.ceil(p*frames)-1];
  const sum = list => list.reduce((a,b) => a+b,0);
  const duration = sum(ordered);
  const worst = ordered.slice(-Math.ceil(frames*.01));
  const round = x => Math.round(x*100)/100;
  return {
    frames, duration:round(duration), fps:round(frames*1000/duration),
    low1:round(worst.length*1000/sum(worst)),
    median:quantile(.50), p95:quantile(.95), p99:quantile(.99), longest:ordered.at(-1),
    over50:ordered.filter(x=>x>50).length, over100:ordered.filter(x=>x>100).length,
    over250:ordered.filter(x=>x>250).length,
  };
}

// Runs inside the foreground game frame. Do not call readPixels, capture
// screenshots, query GPU memory or spin on device completion in a sample.
export function surveyFrames({duration, diagnostic, target, stopAfter, destination}) {
  const g = window.__game || window.__bianliang || window.__huaguo;
  const r = g?.renderer, valley = window.__realm;
  const el = r?.domElement || document.getElementById('c');
  const size = () => {
    const rt = (g?.pipeline || g?.rendering?.pipeline)?.scenePass?.renderTarget;
    // The valley uses its own WebGL composer. The canvas alone cannot
    // confirm that its half-float scene is also at physical resolution.
    const post = valley && window.__dbg?.info;
    return {
      viewport:[innerWidth, innerHeight], dpr:devicePixelRatio,
      buffer:[el.width,el.height], scene:rt?[rt.width,rt.height]:post&&[post.w,post.h],
      samples:rt?.samples??post?.samples,
    };
  };
  const current = () => g?.sim?.state.player || g?.rider?.p || valley?.playerState;
  const point = () => {
    const p=current(), v=p?.position ?? p?.pos;
    if (!v) return null;
    return Array.isArray(v) ? [...v] : [v.x,v.y,v.z];
  };
  const before = point(), startSize=size();
  const angle = destination ? g.camera.quaternion.clone() : null;
  const position = v => v?.map(x=>Math.round(x*100)/100);
  const traveled = v => v && before ? Math.hypot(...v.map((a,i)=>a-before[i])) : 0;
  const frames=[], longTasks=[], patches=[], pipelines=[];
  const obs = PerformanceObserver.supportedEntryTypes.includes('longtask') ?
    new PerformanceObserver(list=>longTasks.push(...list.getEntries())) : null;
  obs?.observe({type:'longtask'});
  const timing = () => ({render:0,update:0,compile:0,pipelines:0,textures:0,buffers:0,submit:0});
  let counters = timing();
  function observe(obj, key, field, total) {
    const fn=obj?.[key];
    if (typeof fn !== 'function') return;
    const own = Object.hasOwn(obj,key);
    patches.push(()=>{ if (own) obj[key]=fn; else delete obj[key]; });
    obj[key]=function(...args) {
      const start=performance.now();
      if (total) counters[total]++;
      if (field==='compile') {
        const [job,promises]=args;
        const o=job.object;
        pipelines.push({at:Math.round(start-initial),i:frames.length,async:Boolean(promises),
          name:o?.name||o?.parent?.name||o?.geometry?.name||o?.type,material:job.material?.name||job.material?.type,
          camera:job.camera===g.camera ? 'view' : job.camera?.isOrthographicCamera ? 'sun':'other'});
      }
      try { return fn.apply(this,args); }
      finally { if (field) counters[field]+=performance.now()-start; }
    };
  }
  const queue = r?.backend?.device?.queue;
  if (diagnostic && r) {
    observe(g.world,'update','update');
    observe(g.pipeline || g.rendering?.pipeline,'render','render');
    observe(r.backend,'createRenderPipeline','compile','pipelines');
    observe(r.backend,'createTexture',null,'textures');
    observe(r.backend,'createAttribute',null,'buffers');
    observe(queue,'submit','submit');
  }
  const initial = performance.now();
  let previous, started, presented, clouds, landed;
  let lostFocus=false;
  return new Promise((resolve,reject) => {
    function finish(error) {
      for (const restore of patches) restore();
      if (obs) {
        longTasks.push(...obs.takeRecords());
        obs.disconnect();
      }
      if (error) return reject(error);
      const after=point();
      resolve({startSize,endSize:size(),before:position(before),after:position(after),
        distance:Math.round(traveled(after)*100)/100,lostFocus,frames,pipelines,
        // Three's allocation counters are CPU data. Read only after timing
        // ends. In a portal this includes the suspended parent world.
        allocations:diagnostic ? {active:r?.info.memory,
          large:[...(r?.info.resources||[])].filter(row=>row.size>=4194304)
            .map(({type,name,size})=>[type,name,size]).sort((a,b)=>b[2]-a[2]),
          scroll:parent!==window ? parent.__game?.renderer.info.memory : undefined} : undefined,
        longTasks:longTasks.filter(e=>e.startTime>=initial).map(e=>[Math.round(e.startTime-initial),Math.round(e.duration)])});
    }
    function tick(stamp) {
      try {
        if (document.hidden) lostFocus=true;
        // The valley deliberately skips display callbacks on high refresh
        // panels. Count only submissions that actually drew a valley frame.
        const submitted=r?.info.frame??valley?.fpsInfo.presented;
        // When the cloud fully covers a cold destination the 3D scene
        // waits. Only count an additional frame if the GPU actually
        // received another volume draw, never an idle browser callback.
        const sameFrame=submitted!==undefined && submitted===presented;
        const currentCloud=destination?g.cloudFrames:undefined;
        const drewSky=currentCloud!==undefined && currentCloud!==clouds;
        // At handoff renderer.updateFrame advances the counter before
        // the camera check skips the scene's first draw.
        const cloudOnly=drewSky && (sameFrame || r?.info.render.drawCalls===0);
        if (sameFrame && !drewSky) {
          if (stamp-previous>15000) throw new Error('Game stopped drawing');
          return requestAnimationFrame(tick);
        }
        presented=submitted;
        clouds=currentCloud;
        if (started===undefined) {
          started=stamp;
          if (destination) document.querySelector('button[data-teleport="'+destination+'"]').click();
        }
        if (stamp>previous) {
          const d = stamp-previous;
          const info=r?.info;
          const row={
            ms:Math.round(d*100)/100, draw:info?.render.drawCalls, tri:info?.render.triangles,
            frame:submitted, t:Math.round(stamp-started),
          };
          if (destination) {
            const ritual=g.getTeleportRitual();
            if (cloudOnly) {
              row.cloudOnly=true;
              row.draw=0;
              row.tri=0;
            }
            row.turnDegrees=Math.round(angle.angleTo(g.camera.quaternion)*180000/Math.PI)/1000;
            angle.copy(g.camera.quaternion);
            row.phase=ritual?.phaseKey ?? 'arrived';
            row.progress=ritual?.progress ?? 1;
            row.volume=!!document.querySelector('.ritual-cloud-backdrop.is-volume canvas');
            if (!ritual && landed===undefined) landed=stamp;
          }
          if(stopAfter&&g.bridgeMeeting){
            row.shot=g.bridgeMeeting.shot;
            row.age=Math.round(g.bridgeMeeting.time*1000);
          }
          if (diagnostic) {
            row.cost=Object.fromEntries(Object.entries(counters).map(([k,v])=>[k,Math.round(v*100)/100]));
            row.at=position(point());
            if (queue && frames.length%15===0) {
              const submitted=performance.now();
              queue.onSubmittedWorkDone().then(()=>row.queue=Math.round(performance.now()-submitted)).catch(()=>{});
            }
          }
          frames.push(row);
        }
        counters=timing();
        previous=stamp;
        if (stamp-started>=duration || (landed!==undefined && stamp-landed>=500) ||
            (target && traveled(point())>=target) ||
            (stopAfter && stamp-started>1000 && !g.bridgeMeeting?.active)) return finish();
        requestAnimationFrame(tick);
      } catch(err) { finish(err); }
    }
    requestAnimationFrame(tick);
  });
}
