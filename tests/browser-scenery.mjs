import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';

const browser=await chromium.launch({headless:true,channel:'msedge',args:['--enable-webgl','--ignore-gpu-blocklist']});
const page=await browser.newPage({viewport:{width:1600,height:960}});
const errors=[];page.on('pageerror',error=>errors.push(error.message));
await fs.mkdir('test-results/scenery',{recursive:true});
await page.goto(process.env.GAME_URL||'http://127.0.0.1:4175/',{waitUntil:'networkidle'});
await page.locator('[data-action="skip"]').click();
await page.waitForTimeout(1500);
await page.keyboard.press('Escape');
await page.evaluate(()=>{document.querySelector('#interface').style.visibility='hidden';document.querySelector('#interface').style.display='none';});

// 摄影检查只调整相机；巡游始终通过 Simulation.update 的真实操作输入移动人物。
async function photograph(name,position,target){
  await page.evaluate(({position,target})=>{const g=window.__game;g.camera.position.set(...position);g.camera.lookAt(...target);}, {position,target});
  await page.waitForTimeout(250);
  await page.screenshot({path:`test-results/scenery/${name}.jpg`,quality:94});
}

await photograph('01-swordsman',[-245.7,30.5,205.5],[-250,29,199.8]);
await photograph('02-bridge-village',[-335,13,-8],[-362,4,-64]);
await photograph('03-pavilion',[-298,14,-20],[-312,10,-36]);
await photograph('04-peaks',[-250,70,-56],[-165,83,-225]);
await photograph('05-river',[-20,92,230],[190,25,-145]);
await photograph('06-waterfall',[472,80,-74],[430,68,-190]);
let tour=null;
if(!process.env.PRODUCTION){tour=await page.evaluate(async()=>{const {runTour}=await import('/tests/journey-pilot.js');return runTour(window.__game.sim);});assert.equal(tour.observations.length,5);}
assert.deepEqual(errors,[]);
await fs.writeFile('test-results/scenery/results.json',JSON.stringify({errors,tour,renderer:await page.evaluate(()=>window.__game.renderer.info.render)},null,2),'utf8');
console.log(JSON.stringify({errors,photographs:6,tour:tour?.visited}));
await browser.close();
