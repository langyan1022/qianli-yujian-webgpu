// Check the real entry documents. Page contexts are released between worlds.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';
import { createServer, preview } from 'vite';
import { checkValleyRoute } from './check-valley.mjs';
import { launchDedicated, checkSnapshot, checkWebGPU, checkValley } from './dedicated-gpu.mjs';
import { walkIsland } from './check-east.mjs';

const require = createRequire(import.meta.url);
let playwright;
try {
  playwright = require('playwright');
} catch {
  playwright = require(process.env.PLAYWRIGHT_PATH ||
    path.join(process.env.APPDATA || '', 'npm', 'node_modules', 'playwright'));
}

const cli = process.argv.slice(2);
const target = cli.find(s => s !== '--details');
const browser = await launchDedicated(playwright.chromium);
try {
  // By default validate the current source and the actual files in dist.
  for (const mode of target ? [target] : ['--dev', '--built']) {
    const local = {host:'127.0.0.1', port:0, open:false};
    let server;
    try {
      if (mode === '--dev') {
        server = await createServer({server:local});
        await server.listen();
      } else if (mode === '--built') {
        server = await preview({preview:local});
      }
      const base = server ? server.resolvedUrls.local[0] : new URL(mode).href;
      console.log('核对入口',mode);
      await checkEntries(base);
    } finally {
      await server?.close();
    }
  }
} finally {
  await browser.close();
}

async function checkEntries(base) {
  for (const [name,file,ready] of [
    ['主世界','index.html', () => window.__webgpuInfo?.isWebGPU],
    ['汴京','bianliang-realm.html', () => window.__webgpuInfo?.isWebGPU],
    ['龙谷','crimson-loong-realm.html?t=8.2', () => window.__ERR || window.__READY],
    ['花果山','huaguo-realm.html', () => !!window.__huaguo],
  ]) {
    const page = await browser.newPage({viewport:{width:1120,height:700}});
    page.setDefaultTimeout(360000);
    const errors = [];
    try {
      page.on('pageerror', e => errors.push(e.message));
      page.on('console', m => {
        if (m.type()==='error' || /multiple instances of three|hook did not land|patch miss/i.test(m.text())) {
          errors.push([m.location().url,m.text().slice(0,500)]);
        }
      });
      await page.goto(new URL(file,base).href,{waitUntil:'domcontentloaded',timeout:150000});
      await page.waitForFunction(ready,null,{timeout:360000});
      const build = await checkSnapshot(page,name);
      if (name==='龙谷') {
        await checkValley(page);
        assert.equal(await page.evaluate(()=>window.__realm?.fpsInfo.rider),'hd');
        if (cli.includes('--details')) await checkValleyRoute(page);
        await page.evaluate(()=>window.__realm.dispose());
      }
      if(name==='花果山'){
        await checkWebGPU(page,name);
        if(cli.includes('--details'))await walkIsland(page);
        await page.evaluate(()=>window.__disposeHuaguoRealm());
      }
      assert.deepEqual(errors,[]);
      console.log(name, build.revision, build.gitHead);
    } finally {
      if (errors.length) console.error(name,errors.slice(0,4));
      await page.close();
    }
  }
}
