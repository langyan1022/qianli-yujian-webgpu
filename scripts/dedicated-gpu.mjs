import { classifyGPUAdapter } from '../src/gpu-adapter.js';
import { threeBuild } from '../src/engine-build.js';
import { REVISION } from 'three';

export async function checkSnapshot(frame, name) {
  const actual = await frame.evaluate(() => {
    const info = window.__webgpuInfo || window.__INFO || document.getElementById('stage')?.dataset;
    return info && { revision: info.revision, version: info.version, gitHead: info.gitHead };
  });
  const expected = threeBuild(REVISION);
  if (Object.keys(expected).some(k => expected[k] !== actual?.[k])) {
    throw new Error(`${name} 引擎版本不一致，期望 ${JSON.stringify(expected)}，实际 ${JSON.stringify(actual)}`);
  }
  return actual;
}

// Check the adapter before starting either heavyweight world. Chromium can ignore
// a high-performance hint on hybrid Windows laptops. Keep the profile temporary.
function requireDiscrete(info, source) {
  const gpu = classifyGPUAdapter(info ?? {});
  if (!gpu.isDiscrete) {
    throw new Error(`${source} 未确认独显（${gpu.shortLabel || '无法读取设备'}）。已停止实机测试。可用 QIANLI_BROWSER 指定使用独显的 Chrome 或 Edge。`);
  }
  return gpu;
}

export async function launchDedicated(chromium,{panel}={}) {
  const channel = process.env.QIANLI_BROWSER || 'chrome';
  const browser = await chromium.launch({
    channel,
    headless: !panel,
    args: [
      '--enable-gpu', '--force-high-performance-gpu', '--disable-background-timer-throttling',
      ...(panel ? ['--window-position='+panel.join(','), '--window-size=900,480'] : []),
    ],
  });
  try {
    const probe = await browser.newPage(panel ? {viewport:null} : {});
    await probe.route('**/check-adapter', route => route.fulfill({
      contentType: 'text/html', body: '<!doctype html><title>GPU check</title>',
    }));
    await probe.goto('http://127.0.0.1/check-adapter');
    const gpu = requireDiscrete(await probe.evaluate(async () => {
      const adapter = await navigator.gpu?.requestAdapter({ powerPreference: 'high-performance' });
      if (!adapter) return null;
      const { vendor, architecture, device, description, isFallbackAdapter } = adapter.info;
      return { vendor, architecture, device, description, isFallbackAdapter };
    }), channel);
    console.log(`${channel} · ${gpu.shortLabel} ${gpu.architecture}`);
    // Keep the window on the selected display in a physical monitor test.
    if (!panel) await probe.close();
    return browser;
  } catch (error) {
    await browser.close();
    throw error;
  }
}

export async function checkWebGPU(frame, name) {
  const info = await frame.evaluate(() => {
    const renderer = (window.__game || window.__bianliang || window.__huaguo)?.renderer;
    const adapter = renderer?.backend?.device?.adapterInfo;
    if (!renderer?.backend?.isWebGPUBackend || !adapter) return null;
    const { vendor, architecture, device, description, isFallbackAdapter } = adapter;
    return { vendor, architecture, device, description, isFallbackAdapter };
  });
  return { backend: 'WebGPU', ...requireDiscrete(info, name), three: await checkSnapshot(frame, name) };
}

// The independent valley uses a WebGL2 context. Read its existing canvas only.
export async function checkValley(frame) {
  const description = await frame.evaluate(() => {
    const canvas = document.querySelector('canvas#c');
    const gl = canvas?.getContext('webgl2');
    const debug = gl?.getExtension('WEBGL_debug_renderer_info');
    return debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : '';
  });
  return { backend: 'WebGL2', ...requireDiscrete({ description }, '龙谷'), three: await checkSnapshot(frame, '龙谷') };
}
