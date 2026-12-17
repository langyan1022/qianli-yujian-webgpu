// This tiny entry and main.js load in parallel. In development the main
// module graph alone can take several seconds to arrive. Start the clock
// when the loading panel is ready, sharing its display with the game.
import { moduleProgress, startBootDisplay } from './boot-display.js';

const panel = document.getElementById('boot');
export const updateBootProgress = panel?.querySelector('.boot-percent') ?
  startBootDisplay(panel) : () => {};

let scripts;
let loaded = 0;

function countScripts(entries) {
  const before = loaded;
  for (const item of entries) {
    if (item.initiatorType === 'script') loaded++;
  }
  if (loaded > before) {
    updateBootProgress({
      percent:moduleProgress(loaded),
      detail:'正在载入画卷　已读取 ' + loaded + ' 个模块',
    });
  }
}

updateBootProgress({percent:1, label:'展开画卷', detail:'正在载入山水与御剑程序', id:'panel'});
if (import.meta.env.DEV && panel && typeof PerformanceObserver !== 'undefined') {
  // Vite serves individual modules. Count only finished requests, with
  // no dependency on knowing the total size of the graph.
  scripts = new PerformanceObserver(list => {
    if (scripts) countScripts(list.getEntries());
  });
  scripts.observe({type:'resource', buffered:true});
}

export function beginRenderer() {
  if (scripts) {
    countScripts(scripts.takeRecords());
    scripts.disconnect();
    scripts = null;
  }
  const percent = moduleProgress(loaded) + 1;
  updateBootProgress({percent, label:'铺设画布', detail:'正在初始化渲染器', id:'renderer'});
  return percent + 1;
}
