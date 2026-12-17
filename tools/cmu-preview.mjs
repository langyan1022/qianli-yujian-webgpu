import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import * as T from 'three/webgpu';
import { loadRig } from './cmu-walk.mjs';
import { bindWave } from '../src/hero-gesture.js';

// Review documents are generated only on request, outside the game and its build.
const out = new URL('../output/motion/', import.meta.url);
mkdirSync(out, {recursive:true});
writeFileSync(new URL('model.html', out), `<!doctype html>
<html lang="zh-CN">
<head>
  <base href="../../">
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>千里江山 · 主角动作对照</title>
  <link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='4' fill='%23a93e28'/%3E%3Cpath stroke='%23fff5df' stroke-width='3' d='M7 9L25 5M16 7V27M4 16H28'/%3E%3C/svg%3E">
  <link rel="stylesheet" href="/src/motion-preview.css">
</head>
<body>
  <main>
    <header>
      <div class="title">
        <span class="seal" aria-label="千里江山">千里<br>江山</span>
        <h1>动作对照</h1>
      </div>
      <div class="choice" role="group" aria-label="动作" id="gait">
        <button data-value="walk" aria-pressed="true">漫步</button>
        <button data-value="run" aria-pressed="false">奔跑</button>
        <button data-value="wave" aria-pressed="false">招手</button>
      </div>
      <div class="views">
        <div class="choice" id="view" role="group" aria-label="视角">
          <button data-value="1.04" aria-pressed="true">斜侧</button>
          <button data-value="1.570796" aria-pressed="false">侧面</button>
          <button data-value="0" aria-pressed="false">正面</button>
        </div>
        <button id="head" aria-pressed="false" title="在头肩近景和全身之间切换">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 8V3h5m8 0h5v5M3 16v5h5m8 0h5v-5M7 18c1-4 9-4 10 0"/><ellipse cx="12" cy="9.5" rx="3.2" ry="3.8"/></svg>头部
        </button>
        <button id="bones" aria-pressed="false">
          <svg viewBox="0 0 24 24"><circle cx="12" cy="4" r="2.3"/><path d="M4 7l8 2 8-2M12 7v7m-5 7 5-7 5 7"/></svg>骨架
        </button>
      </div>
    </header>
    <section id="stage" aria-label="同一角色的动作对照">
      <svg class="mountains" viewBox="0 0 1200 260" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id="wash" x2="0" y2="1">
            <stop stop-color="#517e73" stop-opacity=".21"/><stop offset=".92" stop-color="#afc6b3" stop-opacity="0"/>
          </linearGradient>
        </defs>
        <path fill="url(#wash)" d="M0 38 Q22 65 39 57T77 82L120 131 177 113 247 167 323 134 400 161 458 123 489 135 523 93 546 108 573 65 612 109 646 98 720 152 767 134 908 166 988 109 1035 122 1080 84 1107 92 1158 36 1175 49 1200 13V260H0Z"/>
        <path fill="url(#wash)" d="M0 86L36 114 55 106 120 171 168 149 226 187 294 159 372 190 478 149 518 162 579 127 633 164 656 155 694 178 791 143 845 161 902 146 996 182 1110 119 1138 129 1200 71V260H0Z"/>
      </svg>
      <div class="half">
        <h2>原版<span id="base">Walk</span></h2>
        <div class="shadow"></div>
      </div>
      <div class="half">
        <h2>动捕<span id="take">CMU 07_01</span></h2>
        <div class="shadow"></div>
      </div>
      <canvas id="actors" aria-label="同一主角模型与服装，左侧原动作，右侧动捕重定向"></canvas>
      <div id="loading" role="status">正在加载主角与动作…</div>
    </section>
    <section class="controls" aria-label="回放">
      <div class="transport">
        <button id="back" aria-label="上一帧" title="上一帧（←）">
          <svg viewBox="0 0 24 24"><path d="M5 5v14m14-14L8 12l11 7Z"/></svg>
        </button>
        <button id="play" aria-label="暂停" title="播放或暂停（空格）">
          <svg viewBox="0 0 24 24"><path id="icon" d="M8 5v14m8-14v14"/></svg>
        </button>
        <button id="next" aria-label="下一帧" title="下一帧（→）">
          <svg viewBox="0 0 24 24"><path d="M19 5v14M5 5l11 7-11 7Z"/></svg>
        </button>
      </div>
      <div class="timeline">
        <input id="phase" type="range" min="0" max="1000" value="0" aria-label="动作周期进度">
        <output id="frame" for="phase">01 / 32 帧</output>
      </div>
      <div class="choice" id="speed" role="group" aria-label="回放速度">
        <button data-value=".25" aria-pressed="false">¼×</button>
        <button data-value=".5" aria-pressed="true">½×</button>
        <button data-value="1" aria-pressed="false">1×</button>
      </div>
    </section>
    <footer>
      <span id="note">同相位回放离线片段，未启用游戏内的实时坡地校正。</span>
      <span id="legend" hidden>
        <span><i class="pivot"></i>颌下红点是头部转轴</span>
        <span><i class="axis"></i>浅金线连到头心</span>
        <span><i class="facing"></i>青色箭头表示朝向</span>
      </span>
      <a href="./assets/motion/SOURCE.md" target="_blank" rel="noopener">动捕来源与授权 ↗</a>
    </footer>
  </main>
  <script type="module" src="/src/motion-preview.js"></script>
</body>
</html>
`, 'utf8');

// The separate offline skeleton views need no GLB or JS library.
const loadSample = gait => JSON.parse(readFileSync(new URL('../public/assets/motion/cmu-' + gait + '.json', import.meta.url), 'utf8'));
const names = ['Hips','Spine','Spine1','Spine2','Neck','Head',
  'LeftShoulder','LeftArm','LeftForeArm','LeftHand','LeftUpLeg','LeftLeg','LeftFoot',
  'RightShoulder','RightArm','RightForeArm','RightHand','RightUpLeg','RightLeg','RightFoot'];
const pairs = [[0,1],[1,2],[2,3],[3,4],[4,5],[5,20],[4,6],[6,7],[7,8],[8,9],[0,10],[10,11],[11,12],[12,21],
  [4,13],[13,14],[14,15],[15,16],[0,17],[17,18],[18,19],[19,22]];

async function capture(original, sample, wave) {
  const { model } = await loadRig();
  const recording = sample ? T.AnimationClip.parse(sample.clip) : null;
  const clip = original ? model.animations.find(c => c.name === original) : recording;
  const gesture = wave && recording ? bindWave(model.scene, recording) : null;
  const mixer = new T.AnimationMixer(model.scene);
  mixer.clipAction(clip).play();
  const bones = names.map(name => model.scene.getObjectByName(name));
  const begin = clip.tracks[0].times[0];
  const length = wave ? 72 : 64;
  return Array.from({ length }, (_, i) => {
    gesture?.restore();
    mixer.setTime(begin + (clip.duration - begin) * i / length);
    if (gesture) gesture.pose(recording.duration * i / length);
    model.scene.updateMatrixWorld();
    const points = bones.map(b => b.getWorldPosition(new T.Vector3()));
    points.push(bones[5].localToWorld(new T.Vector3(0, 0.15, 0)));
    for (const idx of [12, 19]) points.push(bones[idx].localToWorld(new T.Vector3(0, 0.17, 0)));
    return points.map(p => p.toArray().map(n => Math.round(n * 1000)));
  });
}

function playback(takes, links, duration, wave) {
  const byId = id => document.getElementById(id);
  const slider = byId('phase'), button = byId('play'), view = byId('view');
  let phase = wave ? .34 : 0, playing = !matchMedia('(prefers-reduced-motion: reduce)').matches, last = performance.now();
  if (wave) view.value = '-1.570796';
  function draw(canvas, frames, color) {
    const ctx = canvas.getContext('2d'), width = canvas.width;
    const yaw = +view.value, sc = 0.295;
    function xy([x,y,z]) {
      return [width/2 + sc*(z*Math.cos(yaw) - x*Math.sin(yaw)), 548 - sc*y];
    }
    const at = phase * frames.length, index = Math.floor(at) % frames.length;
    const current = frames[index], next = frames[(index+1) % frames.length];
    const p = current.map((v,i) => xy(v.map((n,j) => n + (next[i][j]-n)*(at-Math.floor(at)))));
    const line = (a,b,size,stroke) => {
      ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b);
      ctx.strokeStyle=stroke; ctx.lineWidth=size; ctx.lineCap='round'; ctx.stroke();
    };
    ctx.clearRect(0,0,width,canvas.height);
    for(let i=0;i<=3;i++) line([36,548-i*147.5],[width-36,548-i*147.5],i?1:2,i?'#d9d8c9':'#63776e');
    for(const j of wave ? [16] : [12,19]) {
      ctx.strokeStyle=color; ctx.globalAlpha=.36; ctx.lineWidth=2; ctx.beginPath();
      frames.forEach((f,i)=>i?ctx.lineTo(...xy(f[j])):ctx.moveTo(...xy(f[j])));
      ctx.closePath(); ctx.stroke(); ctx.globalAlpha=1;
    }
    links.forEach(([a,b],i)=>line(p[a],p[b],i<6?14:10,i<6?'#28413b':(i<14)!==wave?color:'#889990'));
    p.forEach(([x,y],i)=>{
      ctx.beginPath(); ctx.arc(x,y,i===20?31:6,0,2*Math.PI);
      ctx.fillStyle = i===20?'#28413b':'#fcfaf2'; ctx.fill();
      ctx.strokeStyle='#29453f'; ctx.lineWidth=3; ctx.stroke();
    });
  }
  function render() {
    draw(byId('base'), takes[0], '#9c553d'); draw(byId('take'), takes[1], '#00766c');
    button.textContent=playing?'暂停':'播放';
    slider.value=phase*1000; byId('pct').textContent=Math.round(phase*100)+'%';
  }
  function update(time) {
    if(playing) { phase=(phase+Math.min(time-last,80)/1000/duration * +byId('speed').value)%1; render(); }
    last=time; requestAnimationFrame(update);
  }
  button.onclick=()=>{playing=!playing; render();};
  slider.oninput=()=>{playing=false; phase=+slider.value/1000; render();};
  view.onchange=render;
  render(); requestAnimationFrame(update);
}

const comparisons = [['walk', 'Walk', '步行'], ['run', 'Run', '奔跑'], ['wave', 'Idle', '招手']];
for (const [gait, original, label] of comparisons) {
const sample = loadSample(gait);
const takeId = sample.clip.name.split('_').slice(1,3).join('_');
const wave = gait === 'wave';
const navigation = comparisons.filter(([key]) => key !== gait).map(([key,,text]) =>
  '<a href="cmu-' + key + '-preview.html">' + text + '对照 →</a>').join('　');
const comparison = [await capture(original, null, wave), await capture(wave ? original : null, sample, wave)];
const page = `<!doctype html><html lang="zh-CN"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>千里江山 · 主角${label}对照</title>
<style>
*{box-sizing:border-box}body{margin:0 auto;max-width:960px;padding:4vh 4vw;background:#f8f6ec;color:#243f38;font:16px/1.7 system-ui,sans-serif}
h1,h2{font-family:"STSong","SimSun",serif;margin:0}h1{font-size:clamp(25px,4vw,40px)}h2{font-size:clamp(16px,2vw,23px);text-align:center}
main{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin:1em 0;border-block:1px solid #b9bda9;padding-top:16px}
canvas{display:block;width:100%;max-height:51vh;object-fit:contain}nav{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
button,select{padding:8px 15px;border:1px solid #81998b;color:inherit;background:transparent;font:inherit;border-radius:5px}
button{background:#155d50;color:white;cursor:pointer}input{flex:1;min-width:80px;accent-color:#155d50}output{width:3em;font-variant-numeric:tabular-nums}
footer{margin-top:20px;font-size:14px;color:#54685b}a{color:#155d50}p{margin:.5em 0}
</style>
<h1>千里江山 · 主角${label}对照</h1>
${navigation}
<p>${wave ? '左侧为待机姿态。右侧叠加招手动作，彩线描出右腕抬起、摆动和落回身侧的轨迹。' : '看左右脚交替时，膝盖怎样抬起、手臂怎样回摆。彩线描出踝关节在一个步态周期内的轨迹。'}</p>
<main><section><h2>原模型 · ${original}</h2><canvas id="base" width="510" height="590"></canvas></section>
<section><h2>动捕 · CMU ${takeId}</h2><canvas id="take" width="510" height="590"></canvas></section></main>
<nav><button id="play">暂停</button><input type="range" min="0" max="1000" id="phase" aria-label="动作进度"><output id="pct"></output>
<select id="speed" aria-label="回放速度"><option value=".25">¼ 倍速</option><option value=".5" selected>半速</option><option value="1">原速</option></select>
<select id="view" aria-label="视角"><option value="-.32">斜侧面</option><option value="0">正侧面</option><option value="-1.570796">正面</option></select></nav>
<footer>两侧均从主角骨架取样，未套用游戏实时足底校正。同步周期约 ${sample.clip.duration.toFixed(3)} 秒。${wave ? '游戏中在陆地站稳后按 Y 招手一次。' : '游戏里默认使用左侧动作，按 L 可切到右侧动捕。'}
<p>采集来源为 <a href="${sample.source.url}">CMU Graphics Lab Motion Capture Database · ${takeId}</a>，由 NSF EIA-0196217 资助。<a href="https://mocap.cs.cmu.edu/">使用说明</a></p></footer>
<script>(${playback.toString()})(${JSON.stringify(comparison)},${JSON.stringify(pairs)},${sample.clip.duration},${wave});</script></html>`;
writeFileSync(new URL('cmu-' + gait + '-preview.html', out), page, 'utf8');
}
