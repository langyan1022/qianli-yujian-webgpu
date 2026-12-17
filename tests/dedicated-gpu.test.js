import test from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { chromeGame } from '../scripts/open-dedicated.js';
import { REVISION } from 'three';
import { threeBuild } from '../src/engine-build.js';
import { checkSnapshot, checkWebGPU } from '../scripts/dedicated-gpu.mjs';
import { classifyGPUAdapter } from '../src/gpu-adapter.js';

test('独显入口单独使用游戏配置，保留本地端口与画质参数',()=>{
  const env={ ProgramFiles:'Program Files', LOCALAPPDATA:'local data' };
  const {exe,args}=chromeGame('http://127.0.0.1:4174/?quality=high',env,()=>true);
  assert.equal(exe,join('Program Files','Google','Chrome','Application','chrome.exe'));
  assert.ok(args.includes('--user-data-dir='+join('local data','QianliYujian','Chrome')));
  assert.ok(args.includes('--force-high-performance-gpu'));
  assert.ok(args.includes('--app=http://127.0.0.1:4174/?quality=high&gpu=dedicated'));
  assert.throws(()=>chromeGame('https://example.org',env,()=>true));
  assert.throws(()=>chromeGame('http://localhost:4174',env,()=>false));
});

test('验收记录保留实际 WebGPU 设备，空设备信息不计成独显成功',async()=>{
  const info={vendor:'nvidia',architecture:'ampere',isFallbackAdapter:false};
  const results=[info,threeBuild(REVISION)];
  const sample=await checkWebGPU({evaluate:async()=>results.shift()},'主世界');
  assert.deepEqual(sample.three,threeBuild(REVISION));
  assert.equal(sample.tier,'discrete');
  assert.equal(sample.architecture,'ampere');
  assert.equal(sample.backend,'WebGPU');
  assert.equal(classifyGPUAdapter({description:'ANGLE (NVIDIA, NVIDIA GeForce RTX 3070 Ti Laptop GPU, D3D11)'}).tier,'discrete');
  await assert.rejects(checkWebGPU({evaluate:async()=>null},'未创建'),/未确认独显/);
});

test('同名开发版本无法掩盖过期的 Three 提交，缺失快照同样拒绝',async()=>{
  const current=threeBuild(REVISION);
  const stale={...current,gitHead:'0'.repeat(40)};
  for(const entry of [stale,null,{}, {...current,version:'0.180.0'}]){
    await assert.rejects(checkSnapshot({evaluate:async()=>entry},'旧入口'),/引擎版本不一致/);
  }
});
