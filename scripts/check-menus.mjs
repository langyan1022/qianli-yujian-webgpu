// Use the visible controls. Testing .click() inside page.evaluate would
// also activate a hidden or overlapped control.
import assert from 'node:assert/strict';

function keys(frame){
  const find=q=>frame.locator(q);
  const click=q=>find(q).click({timeout:18000});
  const show=q=>find(q).waitFor({state:'visible',timeout:16000});
  const hide=q=>find(q).waitFor({state:'hidden',timeout:16000});
  return {find,click,show,hide};
}

// Preview another season through the same clock a player sees. A shortcut
// pressed while choosing a date must not reach the game behind the page.
export async function checkAlmanac(frame){
  const {find,click,show,hide}=keys(frame);
  const save=()=>frame.evaluate(()=>localStorage.getItem('qianli-world-time-v1'));
  const initial=await save();
  const book='#scroll-almanac';
  await click('[data-almanac]');
  await show(book);
  assert.equal(await find(book+' .alm-go').isDisabled(),true);
  await click(book+' .alm-seasons [data-season="2"]');
  await click(book+' [data-month="8"]');
  assert.equal(await find(book+' .alm-grid [data-date]').count(),30);
  await click(book+' [data-date="225"]');
  assert.match(await find(book+' .alm-when').textContent(),/八月十五.*中秋.*满月/);
  assert.equal(await find(book+' .alm-go').isEnabled(),true);
  await find(book+' .alm-go').press('KeyN');
  await find(book+' .alm-go').press('Escape');
  await hide(book);
  assert.equal(await frame.evaluate(()=>document.activeElement.hasAttribute('data-almanac')),false);
  assert.equal(await save(),initial);
}

export async function checkScrollMenu(page,checkpoint){
  const {find,click,show,hide}=keys(page);
  const key=k=>page.keyboard.press(k);
  await show('.top-controls');
  assert.equal(await find('.top-controls button:visible').count(),3);
  await hide('.controls-note');
  await hide('.neighbour-actions');
  await hide('.fps-badge');
  await hide('#song-webgpu-badge');
  await checkpoint('00b-hud');
  await key('KeyH');
  await show('.flight-help.visible');
  assert.equal(await find('.help-steps li:visible').count(),3);
  await key('KeyH');
  await hide('.flight-help');
  await click('.top-controls .map-toggle');
  await show('.map-panel');
  await key('Escape');
  await hide('.map-panel');
  await click('.open-folio');
  await show('#leaf-visit');
  await page.waitForFunction(()=>document.activeElement.matches('#rest-folio .menu-primary'));
  assert.equal(await find('#leaf-visit .walk-stops button:visible').count(),16);
  await page.waitForFunction(()=>getComputedStyle(document.querySelector('#rest-folio')).opacity==='1');
  await checkpoint('00c-visit');
  await key('Tab');
  assert.equal(await page.evaluate(()=>document.activeElement.id),'bookmark-visit');
  await key('ArrowRight');
  await show('#leaf-quest');
  await click('#leaf-quest [data-action="routes"]');
  await show('.route-picker');
  await key('Escape');
  await show('#leaf-quest');
  await click('#bookmark-album');
  await click('[data-action="viewPainting"]');
  await show('.painting-viewer');
  await key('Escape');
  await show('#leaf-album');
  await click('#bookmark-settings');
  await show('#leaf-settings');
  const settings=find('#leaf-settings');
  assert.equal(await settings.evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
  await checkpoint('00d-options');
  const quality=find('#leaf-settings .quality-select');
  const previous=await quality.inputValue();
  await quality.selectOption('native',{timeout:12000});
  assert.equal(await page.evaluate(()=>localStorage.getItem('qianli-quality')),'native');
  const weather=find('#leaf-settings .weather-select');
  const choices=await weather.locator('option').evaluateAll(list=>list.map(o=>o.value));
  const initial=await weather.inputValue();
  const before=await page.evaluate(()=>window.__game.weather.getState().mode);
  for(const sky of ['mist','snow',before,initial]){
    assert.ok(choices.includes(sky),sky);
    await weather.selectOption(sky);
    const state=await page.evaluate(()=>window.__game.weather.getState());
    assert.equal(state.autoCycle?'auto':state.mode,sky);
    assert.equal(await weather.inputValue(),sky);
  }
  const sound=await find('.sound-button').getAttribute('aria-pressed');
  await click('.sound-button');
  assert.notEqual(await find('.sound-button').getAttribute('aria-pressed'),sound);
  await click('.sound-button');
  await click('.hint-toggle');
  await click('.fps-checkbox');
  await click('#rest-folio .menu-primary');
  await show('.controls-note');
  await show('.fps-badge');
  // Reproduce a monitor change with identical CSS dimensions. A regular
  // viewport resize alone doesn't exercise the missing Chrome event.
  const session=await page.context().newCDPSession(page);
  const {width,height}=page.viewportSize();
  const initialDensity=await page.evaluate(()=>devicePixelRatio);
  try{
    for(const deviceScaleFactor of [1.5,initialDensity]){
      await session.send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor,mobile:false});
      await page.waitForFunction(([w,h])=>{
        const g=window.__game,canvas=g.renderer.domElement,rt=g.pipeline.scenePass.renderTarget;
        return canvas.width===w&&canvas.height===h&&rt.width===w&&rt.height===h&&
          document.querySelector('.fps-badge').textContent.includes(w+'×'+h);
      },[Math.floor(width*deviceScaleFactor),Math.floor(height*deviceScaleFactor)],{timeout:12000});
    }
  } finally {
    await session.detach();
  }
  await key('Escape');
  await click('#bookmark-settings');
  await quality.selectOption(previous);
  assert.equal(await page.evaluate(()=>localStorage.getItem('qianli-quality')),previous);
  await click('.hint-toggle');
  await click('.fps-checkbox');
  await key('Escape');
  await hide('.controls-note');
  await hide('.fps-badge');
  await key('Escape');
  await click('#bookmark-album');
  await click('#leaf-album .photo-button');
  await show('.photo-frame');
  await hide('.top-controls');
  await key('Escape');
  await show('.top-controls');
  for(const [action,panel] of [['gallery','.gallery-panel'],['codex','.codex-panel']]){
    await click('.open-folio');
    await click('#bookmark-album');
    await click('#leaf-album [data-action="'+action+'"]');
    await show(panel);
    await key('Escape');
    await hide(panel);
  }
  assert.equal(await page.evaluate(()=>window.__game.mode),'playing');
  assert.equal(await page.evaluate(()=>window.__game.getFreeFlight()),true);
}


// These checks use the live controls, including an entire short tap between
// simulation ticks. Leave the desktop layout exactly as it was.
export async function checkWalkingControls(page,checkpoint){
  const {find,click,show,hide}=keys(page);
  const options=async()=>{
    await click('.open-folio');
    await click('#bookmark-settings');
    await show('.touch-button-ui');
  };
  const touchKeys='.touch-actions button:visible';
  await options();
  assert.equal(await find('.touch-button-ui').getAttribute('aria-pressed'),'false');
  await click('.touch-button-ui');
  await click('#leaf-settings [data-action="help"]');
  await show('.flight-help .touch-guide');
  await hide('.help-steps');
  await click('[data-action="hideHelp"]');
  await show('.touch-controls.is-visible');
  assert.equal(await find(touchKeys).count(),3);
  await hide('.touch-lower');
  await hide('.touch-thrust');
  assert.equal(await find('.touch-lift strong').textContent(),'跳跃');
  assert.equal(await find('.touch-boost-label').textContent(),'疾跑');
  await checkpoint('10e-touch');
  // Text fades slowly on a busy GPU. Check the layout even if the
  // notification just faded, as it will use the same space on the next tap.
  assert.ok(await page.evaluate(()=>{
    const notice=document.querySelector('.toast').getBoundingClientRect();
    const ask=document.querySelector('.lizhu-ask').getBoundingClientRect();
    return ask.height>=44&&(notice.bottom<=ask.top||ask.bottom<=notice.top);
  }),'廊桥听溪与触屏提示重叠');
  const pose=()=>page.evaluate(()=>window.__game.sim.state.player.position.slice());
  const before=await pose();
  await click('.touch-lift');
  await page.waitForFunction(y=>window.__game.sim.state.player.position[1]>y+.09,before[1],{timeout:6500});
  await page.waitForFunction(y=>{
    const p=window.__game.sim.state.player;
    return !p.isJumping && Math.abs(p.position[1]-y)<.03;
  },before[1],{timeout:14000});
  const box=await find('.touch-stick').boundingBox();
  const x=box.x+.5*box.width,y=box.y+.5*box.height;
  await page.mouse.move(x,y);
  await page.mouse.down();
  try{
    await page.mouse.move(x,y-90,{steps:4});
    await page.waitForFunction(([x,,z])=>{
      const p=window.__game.sim.state.player.position;
      return Math.hypot(x-p[0],z-p[2])>.35;
    },before,{timeout:8000});
  }finally{await page.mouse.up();}
  await page.waitForFunction(()=>window.__game.sim.state.player.speed<.06);
  await click('.top-controls .map-toggle');
  await show('.map-panel');
  await hide('.touch-controls');
  await page.keyboard.press('Escape');
  await hide('.map-panel');
  await show('.touch-controls.is-visible');
  await options();
  await click('.touch-button-ui');
  await click('#rest-folio .menu-primary');
  await hide('.touch-controls');
  assert.equal(await page.evaluate(()=>window.__game.touch.enabled),false);
}

export async function checkCapitalMenu(frame,checkpoint){
  const {find,click,show,hide}=keys(frame);
  assert.equal(await find('.bl-actions button:visible').count(),3);
  await hide('#song-webgpu-badge');
  async function illustration(name){
    const picture=find('.bl-guide-image');
    await picture.evaluate(image=>image.decode());
    const src=await picture.evaluate(image=>image.currentSrc);
    assert.ok(src.endsWith('/bianliang-views/'+name+'.jpg'),src);
    await show('.bl-guide-image');
  }
  await click('#bl-pause-btn');
  await show('.bl-pause-overlay.open');
  await click('#bl-folio-4');
  await show('#bl-carriage-btn');
  await show('#bl-teleport-btn');
  assert.equal(await find('.bl-guide button:visible').filter({hasText:'返回千里江山'}).count(),1);
  await illustration('water-street');
  await checkpoint('03-menu-travel');
  await find('#bl-folio-4').press('ArrowRight');
  await show('#bl-places-5');
  await show('#bl-weather-btn');
  await click('#bl-performance-btn');
  assert.equal(await find('#bl-performance-btn').getAttribute('aria-pressed'),'true');
  await click('#bl-performance-btn');
  await illustration('lanterns');
  await checkpoint('03-menu-options');
  await click('#bl-folio-2');
  await find('#bl-jump-procession').focus();
  await illustration('procession');
  await checkpoint('03-menu-procession');
  await click('#bl-folio-1');
  await find('#bl-jump-washe').focus();
  await illustration('washe');
  await click('#bl-folio-0');
  await click('#bl-resume-btn');
  await hide('.bl-pause-overlay.open');
}

export async function checkValleyMenu(frame,checkpoint){
  const {find,click,show,hide}=keys(frame);
  assert.equal(await find('#realm-hud button:visible').count(),3);
  await click('#realm-index-btn');
  await show('#realm-mode-btn');
  await show('#realm-snd-btn');
  await show('#realm-pause-btn');
  await checkpoint('05a-views');
  await find('#realm-index-btn').press('Escape');
  await hide('#realm-list');
}

// Exercise the actual menu after entering free flight. Only this pass
// resizes the canvas. Do not include it in the measured navigation times.
export async function checkScrollSizes(page,shot) {
  const dimensions=[[980,660],[844,390],[667,375],[390,844],[320,568],[1920,1080],[1360,768]];
  const samples=[],issues=[];
  async function check(where,controls,panels) {
    const result=await page.evaluate(({controls,panels})=>{
      const bad=[];
      const els=q=>[...document.querySelectorAll(q)].filter(o=>o.getBoundingClientRect().width>0);
      const buttons=els(controls);
      for(const el of buttons) {
        const r=el.getBoundingClientRect();
        const match=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
        if(r.x<-.6||r.y<-.6||r.right>innerWidth+.6||r.bottom>innerHeight+.6||!el.contains(match)){
          bad.push([el.id||el.className,Math.round(r.x),Math.round(r.y),match?.className]);
        }
      }
      for(const el of els(panels)){
        const r=el.getBoundingClientRect();
        const body=el.matches('.folio-pages [role=tabpanel]');
        if(el.scrollWidth>el.clientWidth+1||r.x<-.5||r.right>innerWidth+.5||
            (!body&&(r.y<-.5||r.bottom>innerHeight+.5))){
          bad.push([el.id||el.className,el.scrollWidth,el.clientWidth,Math.round(r.x),Math.round(r.right)]);
        }
      }
      return {width:innerWidth,height:innerHeight,controls:buttons.length,bad};
    },{controls,panels});
    if(result.controls!==(where==='hud'?3:5))result.bad.push(['visible',result.controls]);
    if(result.bad.length)issues.push({where,...result});
    samples.push({where,...result});
  }
  const settle=()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
  const click=selector=>page.locator(selector).click({timeout:22000});
  for(const [width,height] of dimensions) {
    await page.setViewportSize({width,height});
    await settle();
    await check('hud','.top-controls button','.hud-header,.top-controls');
    await shot('hud-'+width);
    await click('.open-folio');
    await page.waitForFunction(()=>getComputedStyle(document.querySelector('#rest-folio')).opacity==='1',null,{timeout:22000});
    const tabs='.bookmarks button,#rest-folio .menu-primary';
    const area='.folio-head,.bookmarks,.folio-pages,.folio-pages [role=tabpanel]:not([hidden])';
    for(const id of ['visit','quest','album','settings']){
      await click('#bookmark-'+id);
      await page.locator('#leaf-'+id).waitFor({state:'visible',timeout:12000});
      await settle();
      await check(id,tabs,area);
      if(id==='visit'||id==='settings')await shot(id+'-'+width);
      const pane=page.locator('#rest-folio .folio-pages');
      const [offset,excess]=await pane.evaluate(el=>[el.scrollTop,el.scrollHeight-el.clientHeight]);
      if(offset>1)issues.push({where:id,width,offset});
      if(excess>1){
        // The page is intended to scroll. Reach the last row with a wheel
        // and hit-test the lowest control against the actual painted stack.
        const b=await pane.boundingBox();
        await page.mouse.move(b.x+b.width*.51,b.y+b.height*.60);
        await page.mouse.wheel(0,excess+100);
        await page.waitForFunction(()=>{
          const el=document.querySelector('#rest-folio .folio-pages');
          return el.scrollTop>=el.scrollHeight-el.clientHeight-1;
        },null,{timeout:12000});
        const verified=await pane.evaluate(el=>{
          const controls=[...el.querySelectorAll('button,input,select')].filter(o=>o.getBoundingClientRect().width>0);
          const last=controls.sort((a,b)=>a.getBoundingClientRect().bottom-b.getBoundingClientRect().bottom).at(-1);
          if(!last)return false;
          const r=last.getBoundingClientRect(),pane=el.getBoundingClientRect();
          return r.bottom<=pane.bottom+1 && r.top>=pane.top-1 &&
            last.contains(document.elementFromPoint(r.left+.5*r.width,r.top+.5*r.height));
        });
        samples.at(-1).scrolled=excess;
        if(!verified)issues.push({where:id,width,excess,reason:'unreachable last control'});
        if(width===320&&id==='settings')await shot('settings-bottom-'+width);
      }
    }
    await page.keyboard.press('Escape');
    await page.waitForFunction(()=>window.__game?.mode==='playing');
    await page.locator('#rest-folio').waitFor({state:'hidden',timeout:14000});
    console.log('Checked menu',width,height);
  }
  return {samples,issues};
}
