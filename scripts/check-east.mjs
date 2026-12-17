// Exercise real controls. These checks are shared by the standalone island
// and the longer route through the scroll with its iframe held open.
import assert from 'node:assert/strict';
import {checkWebGPU} from './dedicated-gpu.mjs';
import {eastSea} from '../src/realm-links.js';
import {lizhu} from '../src/world/lizhu-plan.js';

export async function hearStream(page,checkpoint){
  const key=code=>page.keyboard.press(code);
  if(await page.evaluate(()=>document.body.classList.contains('is-ui-hidden')))await key('KeyU');
  await key('Escape');
  await page.locator('button[data-visit="lizhu"]').click();
  await page.waitForFunction(()=>{
    const g=window.__game;
    return !g.arriving&&g.touring.mode==='walk'&&g.bridgeMeeting.ready&&g.world.player.userData.hero.glbLoaded;
  });
  await page.evaluate(()=>window.__game.dayNight.setHour(10.43));
  await checkpoint('10-gallery');
  try{
    await page.keyboard.down('KeyW');
    await page.waitForFunction(x=>window.__game.sim.state.player.position[0]>x,lizhu.x-2.87);
  }finally{await page.keyboard.up('KeyW');}
  await page.waitForFunction(()=>!document.querySelector('.lizhu-ask').hidden&&window.__game.sim.state.player.speed<.06);
  const pose=()=>page.evaluate(()=>{
    const p=window.__game.sim.state.player;
    return [...p.position,p.yaw,p.pitch];
  });
  const before=await pose();
  await key('KeyX');
  await page.waitForFunction(()=>window.__game.bridgeMeeting.shot===1);
  assert.equal(await page.locator('#interface').isVisible(),false);
  assert.equal(await page.locator('.lizhu-cinema b').textContent(),'剑仙子');
  const material=await page.evaluate(()=>{
    const {renderer,bridgeMeeting:m}=window.__game;
    const sizes=Object.values(m.fabrics??{}).flatMap(roll=>Object.values(roll).map(tex=>{
      const t=renderer.backend.get(tex).texture;
      return [t.width,t.height,t.format,t.mipLevelCount];
    }));
    return {alpha:m.opacity,sizes,invited:m.invited};
  });
  assert.equal(material.invited,false);
  assert.ok(material.alpha>.2&&material.alpha<.96,`剑仙子显形透明度 ${material.alpha}`);
  assert.equal(material.sizes.length,4,'两套衣料的色彩图和表面贴图已上传显存');
  for(const [w,h,format,mips] of material.sizes){
    assert.deepEqual([w,h,mips],[8192,8192,14]);
    assert.match(format,/^bc7-/);
  }
  console.log('廊桥 · 剑仙子',material);
  await checkpoint('10a-listen');
  const transfers=[];
  for(const [when,end,hand,label] of [[7.61,10.57,0,'10b-echo'],[12.046,12.73,1,'10c-answer']]){
    await page.waitForFunction(t=>window.__game.bridgeMeeting.time>=t,when);
    const result=await page.evaluate(index=>{
      const m=window.__game.bridgeMeeting;
      return {time:m.time,miss:m.hands[index].distanceTo(m.hands[2])};
    },hand);
    assert.ok(result.time<end&&result.miss<.0001,JSON.stringify(result));
    transfers.push(result);
    await checkpoint(label);
  }
  await page.waitForFunction(()=>window.__game.bridgeMeeting.completed);
  const after=await pose();
  assert.ok(before.every((v,i)=>Math.abs(v-after[i])<.021),JSON.stringify({before,after}));
  await page.locator('.lizhu-ask').click();
  await page.waitForFunction(()=>window.__game.bridgeMeeting.active);
  await key('Escape');
  await page.waitForFunction(()=>!window.__game.bridgeMeeting.active&&window.__game.mode==='playing');
  assert.equal(await page.locator('.lizhu-cinema').isVisible(),false);
  assert.equal(await page.locator('#interface').isVisible(),true);
  await checkpoint('10d-skip');
  return {material,transfers,before,after,skipped:true};
}

// Check the effective action while moving, including both Shift keys and
// the transition back to Walk with W still down. Works in a page or iframe.
export async function checkGait(frame,id,checkpoint=async()=>{}){
  const page=typeof frame.page==='function'?frame.page():frame;
  const reports={};
  const expect=async(label,run)=>{
    const state=await frame.waitForFunction(fast=>{
      const g=window.__game||window.__bianliang||window.__huaguo;
      const actor=g.hero||g.world?.player||g.world?.root.parent.children.find(c=>c.userData?.hero);
      const hero=actor?.userData.hero,action=hero?.glbActions?.[fast?'Run':'Walk'];
      const speed=g.sim.state.player.speed;
      const weight=action?.getEffectiveWeight();
      if(hero?.useCapture&&(g.touring||g.tour).isWalking&&weight>.8&&speed>(fast?3.25:.6)){
        return {name:action.getClip().name,speed,weight};
      }
    },run,{timeout:25000});
    const report=await state.jsonValue();
    assert.equal(report.name,run?'CMU_09_04_InPlace':'CMU_07_01_InPlace');
    reports[id+label]=report;
    if(label==='Walk'||label==='Run')await checkpoint(id+'-'+label);
  };
  try{
    await page.keyboard.down('KeyW');
    await expect('Walk',false);
    for(const side of ['Left','Right']){
      await page.keyboard.down('Shift'+side);
      await expect(side==='Left'?'Run':'RunRight',true);
      await page.keyboard.up('Shift'+side);
      await expect('Release'+side,false);
    }
    return reports;
  }finally{
    await page.keyboard.up('ShiftLeft');
    await page.keyboard.up('ShiftRight');
    await page.keyboard.up('KeyW');
  }
}

export async function walkIsland(frame,checkpoint=async()=>{}){
  const key=code=>frame.locator('body').press(code);
  const visit=async id=>{
    await key('Escape');
    await frame.locator('button[data-visit="'+id+'"]').click();
    await frame.waitForFunction(()=>!window.__huaguo.ui.paused);
  };
  assert.equal(await frame.evaluate(()=>window.__huaguo.monkeys.family.length),18);
  assert.equal(await frame.locator('#hud nav button:visible').count(),2);
  await checkpoint('11a-horizon');
  await visit('peaches');
  await frame.waitForFunction(()=>window.__huaguo.monkeys.action==='逗小猴');
  await frame.evaluate(()=>{window.__huaguo.rider.p.energy=21;});
  await key('KeyX');
  await frame.waitForFunction(()=>window.__huaguo.monkeys.current?.offerAge>1.21);
  await checkpoint('11b-offer');
  await frame.waitForFunction(()=>document.getElementById('toast').textContent.includes('收下灵桃'));
  assert.ok(await frame.evaluate(()=>window.__huaguo.rider.p.energy>=49));
  await visit('cave');
  await frame.waitForFunction(()=>document.querySelector('#listen').dataset.action==='读碑');
  await key('KeyX');
  await frame.waitForFunction(()=>document.getElementById('toast').textContent.includes('水簾洞'));
  await checkpoint('11c-grotto');
  await visit('needle');
  await frame.waitForFunction(()=>window.__huaguo.rider.locationName()==='水帘洞 · 神针潭');
  await checkpoint('11c-needle');
  const gait=await checkGait(frame,'11c-island',checkpoint);
  assert.ok(await frame.evaluate(()=>window.__huaguo.rider.arrive(9.8,14.14,-82,.326,.289,true)));
  await frame.waitForFunction(()=>document.querySelector('#listen').dataset.action==='叩神针');
  await key('KeyX');
  await frame.waitForFunction(()=>window.__huaguo.cave.staff.echo.value>.5&&document.getElementById('toast').textContent.includes('如意金箍棒'));
  await checkpoint('11c-echo');
  await visit('summit');
  await frame.waitForFunction(()=>document.querySelector('#listen').dataset.action==='听石');
  await key('KeyX');
  await frame.waitForFunction(()=>document.getElementById('toast').textContent.includes('长啸'));
  await checkpoint('11d-summit');
  return gait;
}

export async function eastward(page,{ready,pick,checkpoint,samples,measure}){
  await page.keyboard.press('Escape');
  await page.locator('button[data-action="eastSea"]').click();
  await page.waitForFunction(x=>window.__game.sim.state.player.position[0]>=x,eastSea.x-eastSea.approach-1);
  try{
    await page.keyboard.down('KeyW');
    await page.locator('button[data-teleport="huaguo"]').waitFor({state:'visible',timeout:65000});
  }finally{await page.keyboard.up('KeyW');}
  await page.waitForFunction(()=>!window.__game.bridgeMeeting.ready);
  assert.equal(await page.evaluate(()=>window.__game.bridgeMeeting.fabrics),undefined);
  const destination=page.locator('.teleport-list button').first();
  assert.equal(await destination.getAttribute('data-teleport'),'huaguo');
  await checkpoint('11-east-sea');
  await pick('huaguo');
  const island=await ready('__huaguo');
  samples.devices.huaguo=await checkWebGPU(island,'花果山');
  const rest=await page.evaluate(()=>window.__game.renderer.info.frame);
  await measure(island,'huaguo');
  Object.assign(samples,await walkIsland(island,checkpoint));
  assert.equal(await page.evaluate(()=>window.__game.renderer.info.frame),rest);
  await island.locator('body').press('KeyG');
  await destination.waitFor({state:'visible'});
  assert.equal(await destination.getAttribute('data-teleport'),'huaguo');
  assert.match(await destination.textContent(),/千里江山/);
  await pick('huaguo');
  await island.waitForFunction(()=>window.__huaguo?.gate.active);
  await page.waitForFunction(()=>!window.__game.inSecretRealm&&!document.querySelector('iframe'));
  await page.waitForFunction(n=>window.__game.renderer.info.frame>n,rest);
  assert.equal(await page.evaluate(()=>window.__game.mode),'playing');
  const x=await page.evaluate(()=>window.__game.sim.state.player.position[0]);
  assert.ok(Math.abs(x-eastSea.x)<60,String(x));
  await checkpoint('12-home');
}
