// Only completed units of work advance the strip. Time drives the clock
// and hints, never the reported percentage.
const tips = [
  '按 Tab 展开舆图，查看所在位置与传送阵。',
  '按 F 落地漫步，再按一次便可御剑。',
  '走近村民，按 Y 招手，按 X 搭话。',
  '按 Esc 打开游历册，可以直达骊珠廊桥。',
  '在东海尽头穿过金阵，可以寻访花果山。',
  '按 U 隐藏界面，独看江山。',
];
export function elapsedText(ms) {
  const seconds = Math.floor(ms / 1000);
  return [Math.floor(seconds / 60),seconds % 60].map(v=>String(v).padStart(2,'0')).join(':');
}

// A hundred local Vite requests take roughly one percent of startup on
// the development launcher. Keep at most four extra points for this stage.
// Packaged builds do not request individual modules and keep the base scale.
export function moduleProgress(loaded) {
  return 1 + Math.min(4,Math.floor(loaded/100));
}

export function startBootDisplay(boot) {
  const timer = boot.querySelector('.boot-elapsed');
  const hint = boot.querySelector('.boot-tip-text');
  const stage = boot.querySelector('.boot-stage-label');
  const note = boot.querySelector('.boot-note');
  const number = boot.querySelector('.boot-percent');
  function clock() {
    const ms = performance.now();
    const stamp = elapsedText(ms);
    const tip = tips[Math.floor(ms/6700) % tips.length];
    if (timer.textContent !== stamp) timer.textContent = stamp;
    if (hint.textContent !== tip) hint.textContent = tip;
  }
  const heartbeat = setInterval(()=>{
    if (!timer.isConnected) clearInterval(heartbeat);
    else clock();
  },250);
  clock();
  return function report({percent,label,detail,id}) {
    if (!timer.isConnected) return;
    if (id) performance.mark('qianli:'+id);
    const full = percent === 100;
    const pct = full ? 100 : Math.min(99,Math.round(percent));
    if (label) stage.textContent = label;
    if (detail) note.textContent = detail;
    boot.style.setProperty('--boot-progress',pct+'%');
    boot.setAttribute('aria-valuenow',String(pct));
    boot.setAttribute('aria-valuetext',stage.textContent+' '+pct+'%');
    number.textContent = pct+'%';
    clock();
    if (full) clearInterval(heartbeat);
  };
}

// compileAsync can complete thousands of work items. Update in bounded
// increments, preserving the final callback even on small scenes.
export function compileReporter(report, from, to, label='点染光影', task='正在编译出发地、主角与传送阵的材质') {
  let last = -1;
  return ({loaded,total})=>{
    if (!(total>0) || loaded<0 || loaded>total) return;
    const part = Math.floor(40*loaded/total);
    if (part<=last) return;
    last=part;
    report({
      percent:from+(to-from)*(loaded/total),
      label,
      detail:task+'　'+loaded+' / '+total,
    });
  };
}
