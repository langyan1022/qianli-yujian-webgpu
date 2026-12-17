import assert from 'node:assert/strict';
import {jinxiLinks} from '../src/world/jinxi-links.js';

// Follow the same road used by the porters. A site may span real water
// yet still be several metres away from the opening cut in the city wall.
export async function runPosterns(page,checkpoint){
  if(await page.evaluate(()=>document.body.classList.contains('is-ui-hidden')))await page.keyboard.press('KeyU');
  const visits={};
  for(const {tx,tz,wallX,side} of jinxiLinks){
    const west=side<0,id=west?'west':'east';
    await page.keyboard.press('Escape');
    await page.locator('button[data-visit="'+id+'"]').click();
    await page.waitForFunction(({wallX,tz,side})=>{
      const g=window.__game,[x,,z]=g.sim.state.player.position;
      return !g.arriving&&g.mode==='playing'&&g.touring.mode==='walk'&&Math.abs(z-tz)<1&&(x-wallX)*side>30;
    },{wallX,tz,side});
    const result=visits[id]={};
    // Keep Shift and W down through the landing and the city gate.
    // Record the lowest foot height on each leg, including the descent.
    async function runTo(goal){
      const snap=await page.evaluate(async({side,goal})=>{
        const g=window.__game,start=performance.now();
        let low=Infinity,samples=0;
        for(;;){
          await new Promise(requestAnimationFrame);
          const [x,y,z]=g.sim.state.player.position;
          low=Math.min(low,y);
          samples++;
          if((goal-x)*side>=0){
            return {x,y,z,low,samples,mode:g.touring.mode,
              deck:g.world.songBuildingInstancer.bridgeYAt(x,z),surface:g.world.surfaceYAt(x,z)};
          }
          if(performance.now()-start>130000)throw Error('blocked on approach to '+goal+' at '+[x,y,z]);
        }
      },{side,goal});
      assert.equal(snap.mode,'walk');
      assert.ok(snap.low>1.5&&Math.abs(snap.z-tz)<1.8,'missed '+id+' crossing '+JSON.stringify(snap));
      return snap;
    }
    try{
      await page.keyboard.down('ShiftLeft');
      await page.keyboard.down('KeyW');
      const crown=result.crown=await runTo(tx+side*.85);
      assert.ok(crown.deck>4.6&&Math.abs(crown.deck-crown.y)<.1,'feet off '+id+' arch '+JSON.stringify(crown));
      await checkpoint(west?'09e-west-bridge':'09g-east-bridge');
      result.gate=await runTo(wallX-side*4);
    }finally{
      await page.keyboard.up('KeyW');
      await page.keyboard.up('ShiftLeft');
    }
    await page.waitForFunction(()=>window.__game.sim.state.player.speed<.06);
    await checkpoint(west?'09f-west-inside':'09h-east-inside');
  }
  return visits;
}
