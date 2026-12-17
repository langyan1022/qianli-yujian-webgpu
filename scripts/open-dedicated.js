// Vite invokes a .js BROWSER with its URL as the last argument.
// A separate profile prevents a running instance from swallowing GPU flags.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';

export function chromeGame(url, env = process.env, present = existsSync) {
  const target = new URL(url);
  if (target.protocol !== 'http:' || !['localhost', '127.0.0.1'].includes(target.hostname)) {
    throw Error('独显入口仅支持本机游戏地址');
  }
  const dirs = [env.ProgramFiles, env['ProgramFiles(x86)'], env.LOCALAPPDATA].filter(Boolean);
  const exe = dirs.map(dir => join(dir,'Google','Chrome','Application','chrome.exe')).find(present);
  if (!exe || !env.LOCALAPPDATA) throw Error('未找到 Chrome。独显入口需要本机安装的 Google Chrome。');
  target.searchParams.set('gpu','dedicated');
  const args = [
    '--user-data-dir=' + join(env.LOCALAPPDATA,'QianliYujian','Chrome'),
    '--no-first-run', '--no-default-browser-check', '--force-high-performance-gpu',
    '--app=' + target.href,
  ];
  return { exe, args };
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const { exe, args } = chromeGame(process.argv.at(-1));
  const game = spawn(exe, args, { detached:true, stdio:'ignore' });
  game.on('error', err => {
    console.error('无法启动 Chrome', err.message);
    process.exitCode = 1;
  });
  game.unref();
}
