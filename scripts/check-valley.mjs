import assert from 'node:assert/strict';
import { rainbow, deckAt } from '../src/valley/rainbow-span.js';
import { westStart, westCount, westPitch, westX, westY, eastX, eastY, eastZ } from '../src/valley/bridge-approaches.js';

export function crossingSamples() {
  const route=[];
  for(let i=0;i<=westCount*2;i++){
    const u=i*.5;
    route.push(['西栈',i,westX(u),westY(Math.floor(u)),rainbow.z+westStart+westPitch*u]);
  }
  for(let i=0;i<40;i++){
    const u=i*.5;
    route.push(['东阶',i,eastX,eastY(Math.floor(u)),rainbow.z+eastZ(u)]);
  }
  for(const x of [-10.82,9.384]){
    for(let i=0;i<24;i++)route.push(['转角',i,x,rainbow.landing,rainbow.z+.01+i*.111]);
  }
  for(let i=-45;i<=45;i++){
    const x=.2*i;
    route.push(['桥面',i,x,deckAt(x),rainbow.z]);
  }
  return route;
}

// Test the actual scene queries after scatter, shadows and collision registration.
// A low pass exercises approach widths, a raised pass catches crossbeams.
export async function checkValleyRoute(page) {
  const result=await page.evaluate(route=>{
    const realm=window.__realm;
    const faults=[];
    for(const [part,index,x,y,z] of route){
      if(!realm.pointSolid(x,y-.15,z))faults.push([part,index,'悬空']);
      for(const offset of [.284,.664]){
        if(realm.collidesAt(x,y+offset,z))faults.push([part,index,'受阻',offset]);
      }
    }
    const blocked=realm.scenicSpots.filter(spot=>realm.collidesAt(...spot.pos)).map(s=>s.name);
    return {length:route.length,faults,blocked,spots:realm.scenicSpots.length};
  },crossingSamples());
  assert.equal(result.spots,8);
  assert.deepEqual(result.blocked,[]);
  assert.deepEqual(result.faults,[]);
  const index=page.locator('#realm-index-btn');
  await index.click();
  assert.equal(await page.locator('#realm-spots').isVisible(),true);
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#realm-list').isVisible(),false);
  assert.equal(await page.locator('#realm-hud button:visible').count(),3);
  await index.click();
  await page.locator('#realm-mode-btn').click();
  assert.equal(await page.locator('#realm-list').isVisible(),false);
  await index.click();
  await page.locator('[data-act="4"]').click();
  const check=await page.evaluate(()=>{
    const realm=window.__realm;
    realm.setPaused(true);
    realm.seekTo(57.1);
    const scene=window.__dbg.scene;
    const reflection=scene.getObjectByName('gold-on-water');
    let visible=false;
    scene.traverseVisible(object=>{ if(object===reflection)visible=true; });
    return {projection:!!reflection,visible,flight:realm.isFlightMode};
  });
  assert.deepEqual(check,{projection:true,visible:false,flight:false});
  await page.keyboard.press('v');
  await page.keyboard.press('Digit4');
  assert.equal(await page.evaluate(()=>window.__realm.isFlightMode),true);
  assert.equal(await page.locator('[data-spot="3"]').getAttribute('aria-current'),'true');
  console.log(`龙谷 · ${result.length} 处桥面与接坡，双高度通行，八景落点与分幕切换通过`);
}
