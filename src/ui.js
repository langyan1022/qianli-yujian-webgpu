import { createEventScope } from './lifecycle.js';
import { LANDMARKS, WORLD_BOUNDS, INTRO_TIMING } from './config.js';
import {formatTime,medalTargetsFor} from './challenge.js';
import { TELEPORT_FORMATION_SPECS } from './teleport-formations.js';

const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));
const angleDistance = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
const directionArrows = ['→','↘','↓','↙','←','↖','↑','↗'];
const directionNames = ['右方','右下方','下方','左下方','左方','左上方','上方','右上方'];
const medalClass = medal => ({金:'gold',银:'silver',铜:'bronze'}[medal] || 'complete');
const scoreText = value => Math.round(value || 0).toLocaleString('zh-CN');

export class UI {
  constructor(callbacks = {}, { terrain = [] } = {}) {
    this.events = createEventScope();
    this.callbacks = callbacks;
    this.mode = 'intro';
    this.state = null;
    this.toastUntil = 0;
    this.mapVisible = false;
    this.help = null;
    this.helpFinished = false;
    this.routes = [];
    this.records = {};
    this.routePickerVisible = false;
    this.routeResumeOnClose = false;
    this.paintingViewerVisible = false;
    this.paintingResumeOnClose = false;
    this.paintingZoom = 1;
    this.teleportPickerVisible = false;
    this.teleportResumeOnClose = false;
    this.teleportSnapshot = [];
    this.lastPassIndex = 0;
    this.passFeedbackUntil = 0;
    this.root = document.getElementById('interface');
    this.root.innerHTML = `
      <section class="intro-screen" aria-label="由画入景">
        <div class="painting"><div class="scroll-frame"><div class="scroll-content"><div class="scroll-sheet"><img src="/assets/painting-intro.webp" width="39974" height="1600" fetchpriority="high" decoding="async" alt="王希孟《千里江山图》全卷，青绿峰群与江河洲渚及两端题跋" /></div><i class="scroll-roller scroll-roller-left" aria-hidden="true"></i><i class="scroll-roller scroll-roller-right" aria-hidden="true"></i></div></div></div>
        <div class="painting-caption">王希孟《千里江山图》全卷 · 故宫博物院藏</div>
        <button class="skip-button" data-action="skip">跳过开场</button>
        <div class="title-mist" aria-hidden="true"></div>
        <div class="title-block">
          <h1 class="brush-title"><span>千</span><span>里</span><span>江</span><span>山</span></h1>
          <h2 class="subtitle">御剑行</h2>
          <p class="title-story">穿光门，积剑气，逐云逐鹤</p>
          <button class="enter-button" data-action="start">入画御剑</button>
          <button class="start-free" data-action="freeFlight">自在御剑 · 不用闯关</button>
          <p class="start-help">W 前飞 · 空格升高 · Q 下降 · Shift 疾飞</p>
        </div>
        <div class="intro-footer"><span>王希孟笔下的青绿山水</span><span class="intro-progress">展卷</span></div>
      </section>
      <section class="game-hud" aria-label="御剑游览">
        <header class="hud-header">
        <div class="location-panel">
          <span class="game-wordmark">千里江山</span>
          <h2 class="location-name">江上</h2>
          <p class="location-description">沿江而行，自在看山。</p>
          <p class="scroll-position"><span class="scroll-section">画卷 · 卷首群峰</span><span class="scroll-percent">0%</span></p>
          <p class="seek-progress" hidden>寻胜 <span class="seek-count">0</span> / <span class="seek-total">0</span></p>
          <p class="cultivation" hidden><span class="cultivation-realm">初入江山</span><span class="cultivation-xp"></span><i class="cultivation-bar"><b></b></i></p>
        </div>
        <nav class="top-controls" aria-label="游览菜单">
          <button class="challenge-start" data-action="restart" hidden>逐鹤挑战</button>
          <button class="routes-button" data-action="routes" aria-haspopup="dialog">路线</button>
          <button class="free-toggle" data-action="freeFlight" aria-pressed="false" title="按 R 切换自在御剑 / 逐鹤挑战">自由</button>
          <button class="walk-mode-button" data-action="walkMode" aria-pressed="false" title="按 F 切换徒步漫游 / 御剑飞行（步入江面自动催动仙家「踏水凌波」，绝不水中走路）">漫步 <span>F</span></button>
          <button class="boat-mode-button" data-action="boatMode" aria-pressed="false" title="按 B 召唤青篷仙舟泛游江河湖泊（空格随波自流）">泛舟 <span>B</span></button>
          <button class="photo-button" data-action="photo">拍照</button>
          <button class="map-toggle" data-action="map" aria-expanded="false">舆图</button>
          <button class="halls-button" data-action="enterableHalls" title="按 I 打开「可步入精装殿宇」清单（一键直抵敞开正门并落地漫步，可开关门前光环与名签）">入殿</button>
          <button class="codex-button" data-action="codex" aria-expanded="false">图鉴</button>
          <button class="touch-button-ui" data-action="touch" aria-pressed="false">触屏</button>
          <span class="fps-badge" hidden>0 FPS</span>
          <button class="camera-mode-button" data-action="cameraMode" aria-label="切换视角" title="点击或按 V 切换跟随 / 第一人称 / 侧跟 / 航拍视角">视角 <span>跟随</span></button>
          <button class="daynight-button" data-action="dayNight" aria-label="切换昼夜时辰" title="点击或按 N 切换十二时辰昼夜">时辰 <span>辰巳晴翠</span></button>
          <button class="weather-button" data-action="weather" aria-label="切换天象" title="点击或按 T 切换晴雨天象">天象 <span>晴空朗日</span></button>
          <button class="sound-button" data-action="mute" aria-label="切换声音">声音 <span>开</span></button>
          <button data-action="pause">暂停 <kbd>Esc</kbd></button>
        </nav>
        <div class="free-banner" hidden>自在御剑 · 无门无碍</div>
        <div class="photo-frame" hidden><span class="photo-title"></span><span class="photo-hint">O 退出 · 点击画面保存</span><div class="photo-presets"><button data-action="photoCamera" data-mode="follow">跟随</button><button data-action="photoCamera" data-mode="first">第一人称</button><button data-action="photoCamera" data-mode="side">侧跟</button><button data-action="photoCamera" data-mode="aerial">航拍</button></div>
<div class="photo-grid-toggle"><button data-action="photoGrid">九宫格</button></div>
<div class="photo-compose"><button data-action="photoCompose" data-compose="none">默认</button><button data-action="photoCompose" data-compose="diagonal">斜构图</button><button data-action="photoCompose" data-compose="low">低机位</button></div>
<div class="photo-grid" hidden></div><div class="photo-styles"><button data-action="photoStyle" data-style="clear">清透</button><button data-action="photoStyle" data-style="mist">云雾</button><button data-action="photoStyle" data-style="dusk">暮色</button></div><button class="photo-exit" data-action="photo">退出取景</button><button class="photo-save" data-action="photoSave">保存照片</button></div>
        <div class="challenge-hud">
          <div class="challenge-heading"><span class="challenge-progress">已通过 0 / 5 光门</span><strong class="challenge-clock">00:00.0</strong></div>
          <h3 class="challenge-title">随鹤出发</h3>
          <p class="challenge-tip">按住 W 起飞，穿过前方淡金色光门推进</p>
          <div class="challenge-metrics"><span>得分 <strong class="challenge-score">0</strong></span><span class="challenge-combo">连击 <strong>0</strong><small class="combo-countdown" hidden></small></span></div>
          <div class="challenge-stages" role="progressbar" aria-label="光门通过进度" aria-valuemin="0" aria-valuemax="5" aria-valuenow="0">${Array.from({length:5},(_,index)=>`<span class="gate-step${index===0?' is-current':''}" aria-hidden="true"></span>`).join('')}</div>
        </div>
        </header>
        <div class="crane-marker goal-marker" hidden>
          <span class="marker-arrow" aria-hidden="true" hidden>→</span>
          <div class="marker-callout"><span class="marker-label"></span><span class="marker-altitude"></span><span class="marker-direction"></span></div>
        </div>
        <div class="bird-marker" hidden><i aria-hidden="true"></i><span>白鹤</span></div>
        <div class="pass-feedback" role="status" aria-live="polite"><strong class="pass-quality"></strong><span class="pass-score"></span><small class="pass-detail"></small></div>
        <section class="flight-result" hidden aria-label="逐鹤成绩">
          <span class="result-kicker">逐鹤归来</span><h2 class="result-medal">完成</h2>
          <p class="result-gates">5 / 5 光门通过</p>
          <dl class="result-stats"><div><dt>用时</dt><dd class="result-time">00:00.0</dd></div><div><dt>得分</dt><dd class="result-score">0</dd></div><div><dt>最高连击</dt><dd class="result-combo">0</dd></div></dl><p class="result-best"></p>
          <div class="result-gold" hidden><p>金牌条件 <span>同时满足</span></p><dl><div><dt class="gold-time-target"></dt><dd class="gold-time-status"></dd></div><div><dt class="gold-score-target"></dt><dd class="gold-score-status"></dd></div></dl></div>
          <button class="result-retry" data-action="restart">再试一次</button>
          <button class="result-routes" data-action="routes">选择路线</button>
          <button class="result-explore" data-action="explore">自在游览</button>
        </section>
        <div class="flight-readout"><div class="flight-motion"><span class="flight-state">悬停</span><span class="overdrive-badge" hidden>破空</span><span class="tailwind-badge" hidden>乘风</span><span class="height-value">江面上方 2 米</span></div><div class="sword-energy" role="progressbar" aria-label="剑气" aria-valuemin="0" aria-valuemax="100" aria-valuenow="100"><span class="energy-label">剑气</span><span class="energy-track"><i></i></span><span class="energy-value">100</span><small class="energy-status">Shift 疾飞</small></div></div>
        <button class="teleport-prompt-btn" type="button" data-action="teleport" hidden>
          <span class="teleport-prompt-glyph" aria-hidden="true">☯</span>
          <span class="teleport-prompt-copy">
            <strong class="teleport-prompt-title">催动太极八卦金阵</strong>
            <small class="teleport-prompt-sub">择城御空 · 缩地千里</small>
          </span>
          <kbd>G</kbd>
        </button>
        <div class="flight-help" role="status" aria-live="polite">
          <div class="help-heading"><span>试着御剑</span><button data-action="hideHelp" aria-label="收起操作引导">收起</button></div>
          <ol class="help-steps">
            <li data-step="0"><kbd>空格</kbd><span>按住升高</span><i>↑</i></li>
            <li data-step="1"><kbd>W</kbd><span>按住前飞</span><i>↑</i></li>
            <li data-step="2"><kbd>拖拽</kbd><span>鼠标转视角</span><i>↔</i></li>
          </ol>
          <p class="help-energy"><kbd>Shift</kbd> 疾飞消耗剑气；精准穿门补充。</p>
          <p class="help-camera"><kbd>鼠标拖拽视角</kbd> 上下左右观景；<kbd>F</kbd> 漫步/御剑；<kbd>R</kbd> 自由/逐鹤；<kbd>V</kbd> 切视角；<kbd>中键拖动</kbd> 环绕。</p>
          <p class="help-footnote">依次穿过淡金色光门推进。左/右键拖拽画面可自由仰俯转向，松开 W 可以悬停；<kbd>H</kbd> 重看操作。</p>
        </div>
        <aside class="codex-panel" aria-label="山水图鉴" hidden>
          <div class="codex-heading"><span>山水图鉴</span><small class="codex-progress">0 / 0</small><button data-action="codex" aria-label="收起图鉴">收起</button></div>
          <div class="codex-list"></div>
          <p class="codex-note">飞近地标即可收录，收录结果会保存。</p>
        </aside>
        <aside class="gallery-panel" aria-label="取景册" hidden>
          <div class="gallery-heading"><span>取景册</span><small class="gallery-count">0 张</small><button data-action="galleryClear" aria-label="清空取景册">清空</button><button data-action="galleryExport" aria-label="导出长卷">导出长卷</button><button data-action="gallery" aria-label="收起取景册">收起</button></div>
          <div class="gallery-tools"><select class="gallery-filter" aria-label="按取景点筛选"><option value="">全部取景</option></select></div>
          <div class="gallery-grid"></div>
          <p class="gallery-visited">取景点打卡 <span class="gallery-visited-count">0 / 0</span></p>
          <ul class="gallery-visited-list"></ul>
          <p class="gallery-note">拍照会收进这里，最多保留 24 张。</p>
        </aside>
        <div class="gallery-lightbox" hidden><div class="gallery-large-wrap"><img class="gallery-large" alt="取景照片" /><div class="gallery-lightbox-actions"><button data-action="galleryDownload">保存</button><button data-action="galleryDeleteCurrent">删除</button><button data-action="galleryClose">关闭</button></div></div></div>
        <aside class="map-panel" aria-label="山水舆图" hidden>
          <div class="map-heading"><span>千里山水舆图</span><small>北 ↑ · Tab 开关</small><button data-action="map" aria-label="收起舆图">收起</button></div>
          <canvas class="minimap" width="1080" height="392"></canvas>
          <div class="map-footer">
            <p class="map-player-status">当前位置：江上 · 朝向 正北</p>
            <div class="map-legend" aria-hidden="true">
              <span class="legend-item legend-city"><i></i>三大城池</span>
              <span class="legend-item legend-town"><i></i>重镇市集</span>
              <span class="legend-item legend-teleport"><i></i>璇玑传送阵</span>
              <span class="legend-item legend-player"><i></i>当前位置</span>
            </div>
          </div>
        </aside>
        <div class="controls-note">
          <span><kbd>W</kbd> 前行</span><span><kbd>空格</kbd> 上升/跳跃</span><span><kbd>Q</kbd> 下降</span><span><kbd>Shift</kbd> 疾行</span><span><kbd>F</kbd> 漫步/御剑</span><span><kbd>R</kbd> 自由/逐鹤</span><span><kbd>B</kbd> 泛舟</span><span><kbd>V</kbd> 视角</span><span><kbd>N</kbd> 时辰</span><span><kbd>T</kbd> 天象</span><button data-action="help"><kbd>H</kbd> 操作帮助</button>
        </div>
        <p class="camera-note">鼠标拖拽视角（上下左右自由观景）· <kbd>F</kbd> 漫步/御剑（入水自动踏水凌波）· <kbd>R</kbd> 自由/逐鹤 · <kbd>B</kbd> 召舟泛游 · <kbd>V</kbd> 视角 · <kbd>Esc</kbd> 暂停 · <kbd>U</kbd> 隐藏界面</p>
        <button class="hint-toggle" data-action="hints" aria-expanded="true">收起说明</button>
        <p class="touch-note">左摇杆 转向与俯仰 · 右侧 升 / 降 / 疾飞 / 前飞切换 · 双指拖动环绕视角 · 轻点画面恢复跟随</p>
        <div class="toast" role="status" aria-live="polite"></div>
      </section>
      <section class="menu-backdrop" aria-label="暂停菜单">
        <div class="menu-card">
          <h2>歇剑</h2><p class="pause-location">停在江上，山河仍在。</p>
          <button class="menu-primary" data-action="resume">继续游览</button>
          <button class="menu-choice" data-action="enterableHalls">可步入精装殿宇 · 禅寺大雄宝殿与北宋官衙 <small>I 键 · 一键直抵敞开正门并自动落地漫步</small></button>
          <button class="menu-choice" data-action="walkMode">收剑落地 · 徒步漫游 / 踏水凌波 <small>F 键 · 步履山川桥巷，入水轻功浮莲，再按 F 重返御剑</small></button>
          <button class="menu-choice" data-action="boatMode">召舟泛游 · 宋式青篷画舫仙舟 <small>B 键 · 泛舟千里江河，空格随波自流</small></button>
          <button class="menu-choice" data-action="routes">选择路线 <small>入门 · 贴水 · 云海</small></button>
          <button class="menu-choice" data-action="freeFlight">自由飞行 / 逐鹤切换 <small>R 键 · 收起或开启光门，随意御剑</small></button>
          <button class="menu-choice" data-action="viewPainting">赏原画 <small>全卷与放大观赏</small></button>
          <button class="menu-choice" data-action="gallery">取景册 <small>拍过的照片</small></button>
          <button class="menu-choice" data-action="codex">山水图鉴 <small>已收录的地标</small></button>
          <button class="menu-choice" data-action="cameraMode">切换视角 <small>跟随 · 第一人称 · 侧跟 · 航拍 (V)</small></button>
          <button class="menu-choice" data-action="dayNight">流转昼夜 <small>破晓 · 晴翠 · 正阳 · 落霞 · 星夜 (N)</small></button>
          <button class="menu-choice" data-action="weather">流转天象风候 <small>晴空 · 长风万里 · 烟岚 · 局部骤雨 · 狂风暴雨 (T)</small></button>
          <button class="menu-choice" data-action="touch">触屏操作 <small>摇杆与手机式按钮</small></button>
          <label class="camera-setting">镜头距离<input class="camera-range" type="range" min="3" max="24" step="1" value="5" /><span class="camera-range-value">5</span></label>
          <label class="camera-setting">画质<select class="quality-select"><option value="high">高</option><option value="medium">中</option><option value="low">低</option></select></label>
          <label class="camera-setting">显示帧率<input class="fps-checkbox" type="checkbox" /></label>
          <label class="camera-setting">飞行速度<input class="speed-range" type="range" min="0.7" max="1.4" step="0.05" value="1" /><span class="speed-range-value">1.0</span></label>
          <label class="camera-setting">摇杆灵敏度<input class="stick-sens-range" type="range" min="0.4" max="1.6" step="0.05" value="1" /><span class="stick-sens-value">1.00</span></label>
          <button class="menu-choice" data-action="help">操作帮助 <kbd>H</kbd></button>
          <button class="menu-choice" data-action="restart">重新逐鹤 <small>从江面开始计时挑战</small></button>
          <button class="menu-choice" data-action="explore">自由游览 <small>结束本次计时</small></button>
          <button class="menu-choice" data-action="home">回到江面 <small>返回起始渡口</small></button>
          <button class="menu-choice" data-action="replay">重看开场 <small>从渡口重新入画</small></button>
          <button class="menu-choice" data-action="fullscreen">全屏游览</button>
          <div class="menu-help"><span><kbd>W</kbd> 前飞</span><span><kbd>空格</kbd> 上升</span><span><kbd>Q</kbd> 下降</span><span><kbd>S</kbd> 悬停</span><span><kbd>Shift</kbd> 疾飞</span><span><kbd>F</kbd> 漫步/御剑</span><span><kbd>R</kbd> 自由/逐鹤</span><span><kbd>V</kbd> 视角</span><span><kbd>鼠标拖拽 / A D</kbd> 视角转向</span></div>
          <p class="credits">原画：王希孟《千里江山图》<br>扫描来源：Wikimedia Commons<br>标题字体：马善政 · SIL OFL</p>
        </div>
      </section>
      <section class="route-picker" role="dialog" aria-modal="true" aria-labelledby="route-picker-title" hidden>
        <div class="route-picker-card">
          <div class="route-picker-heading"><div><p>逐鹤行路</p><h2 id="route-picker-title">选择路线</h2></div><button data-action="closeRoutes" aria-label="关闭路线选择">关闭 <kbd>Esc</kbd></button></div>
          <p class="route-picker-intro">穿门积剑气，连击争佳绩。选择一条路线即刻出发。</p>
          <div class="route-list"></div>
          <p class="route-picker-footnote">每条路线分别保存最快用时与最高得分。</p>
        </div>
      </section>
      <section class="painting-viewer" role="dialog" aria-modal="true" aria-labelledby="painting-viewer-title" hidden>
        <div class="painting-viewer-panel">
          <header class="painting-viewer-heading"><div><h2 id="painting-viewer-title">千里江山图</h2><p>王希孟 · 故宫博物院藏</p></div><button data-action="closePainting" aria-label="关闭原画">返回 <kbd>Esc</kbd></button></header>
          <div class="painting-minimap" aria-hidden="true"><img data-src="/assets/painting-intro.webp" alt="" /><i class="painting-window"></i></div>
<div class="painting-tools"><button class="painting-fit" data-action="paintingFull" aria-pressed="true">全卷</button><button data-action="paintingZoomOut" aria-label="缩小原画">−</button><input class="painting-zoom-range" type="range" min="1" max="24" step="0.1" value="1" aria-label="原画放大倍数" /><button data-action="paintingZoomIn" aria-label="放大原画">＋</button><span class="painting-zoom-label">全卷</span><span class="painting-pan-help">放大后横向滚动观赏</span></div>
          <div class="painting-scroll" tabindex="0" aria-label="原画，可横向滚动"><div class="painting-scroll-content"><img data-src="/assets/painting-full.jpg" width="39974" height="1600" alt="王希孟《千里江山图》完整长卷" draggable="false" /></div></div>
          <p class="painting-viewer-caption">北宋青绿山水长卷 · ← → 横向移动 · 双击放大到点击处 · 图像来源：Wikimedia Commons</p>
        </div>
      </section>
      <section class="teleport-picker" role="dialog" aria-modal="true" aria-labelledby="teleport-picker-title" hidden>
        <div class="teleport-picker-card">
          <div class="teleport-picker-heading">
            <div>
              <p class="teleport-kicker">已入阵枢 · 九天璇玑</p>
              <h2 id="teleport-picker-title">选择传送目的地</h2>
            </div>
            <button type="button" class="teleport-close-btn" data-action="closeTeleport" aria-label="暂留当前城池">暂留此地 <kbd>Esc</kbd></button>
          </div>
          <p class="teleport-picker-intro">阵法灵枢已激发。可择一处<strong>独立皇都 / 秘境</strong>或<strong>远方城池阵眼</strong>，化虹瞬息直达目标上空，并获 <strong>15 秒「九天乘风」灵脉加速</strong>。</p>
          <div class="teleport-list"></div>
        </div>
      </section>
      <div class="teleport-warp-flash" aria-hidden="true"></div>`;

    const names = ['painting', 'painting-caption', 'title-block', 'subtitle', 'title-story', 'enter-button', 'start-help', 'intro-progress', 'location-name', 'location-description', 'scroll-section', 'scroll-percent', 'seek-progress', 'seek-count', 'seek-total', 'cultivation', 'cultivation-realm', 'cultivation-xp', 'cultivation-bar', 'pause-location', 'flight-state', 'height-value', 'flight-help', 'codex-panel', 'codex-progress', 'codex-list', 'map-panel', 'map-toggle', 'map-player-status', 'toast','challenge-hud','challenge-progress','challenge-clock','challenge-title','challenge-tip','challenge-stages','crane-marker','marker-arrow','marker-label','marker-altitude','marker-direction','bird-marker','flight-result','result-gates','result-time','result-best','challenge-start'];
    this.elements = Object.fromEntries(names.map(name => [name, this.root.querySelector(`.${name}`)]));
    for(const name of ['challenge-score','challenge-combo','combo-countdown','sword-energy','energy-value','energy-status','result-score','result-combo','result-medal','result-gold','gold-time-target','gold-time-status','gold-score-target','gold-score-status','pass-feedback','pass-quality','pass-score','pass-detail','route-picker','route-list'])this.elements[name]=this.root.querySelector(`.${name}`);
    for(const name of ['painting-viewer','painting-scroll','painting-zoom-range','painting-zoom-label','painting-fit','teleport-picker','teleport-kicker','teleport-list','teleport-prompt-btn','teleport-prompt-title','teleport-prompt-sub','teleport-warp-flash','tailwind-badge'])this.elements[name]=this.root.querySelector(`.${name}`);
    this.titleLetters = [...this.root.querySelectorAll('.brush-title span')];
    this.helpSteps = [...this.root.querySelectorAll('.help-steps li')];
    this.gateSteps = [...this.root.querySelectorAll('.gate-step')];
    this.map = this.root.querySelector('.minimap');
    this.mapContext = this.map.getContext('2d');
    this.mapBase = this.buildMapTerrain(terrain);
    this.mapLabels = this.layoutMapLabels();
    this.header = this.root.querySelector('.hud-header');
    this.headerBottom = 160;
    this.lastChallengePhase = null;
    addEventListener('resize', () => this.measureHeader(), { signal: this.events.signal });
    this.root.addEventListener('click', event => {
      const button = event.target.closest('button');
      if (!button || button.disabled) return;
      event.stopPropagation();
      button.blur();
      const action = button.dataset.action;
      if(button.dataset.route){this.hideRoutePicker(false);callbacks.selectRoute(button.dataset.route);}
      else if(button.dataset.teleport){this.hideTeleportPicker(false);callbacks.selectTeleport?.(button.dataset.teleport);}
      else if(action==='routes')this.showRoutePicker();
      else if(action==='closeRoutes')this.hideRoutePicker();
      else if(action==='teleport')this.callbacks.openTeleport?.();
      else if(action==='closeTeleport')this.hideTeleportPicker();
      else if(action==='viewPainting')this.showPaintingViewer();
      else if(action==='gallery')this.callbacks.gallery?.();
      else if(action==='galleryClear')this.callbacks.galleryClear?.();
      else if(action==='photoCamera'){this.callbacks.photoCamera?.(button.dataset.mode);this.setPhotoCamera(button.dataset.mode);}
      else if(action==='photoStyle'){this.callbacks.photoStyle?.(button.dataset.style);this.setPhotoStyle(button.dataset.style);}
      else if(action==='galleryRemove'){this.callbacks.galleryDelete?.(button.dataset.id);}
      else if(action==='galleryClose')this.elements['gallery-lightbox'].hidden=true;
      else if(action==='galleryDownload')this.downloadGalleryImage();
      else if(action==='galleryDeleteCurrent')this.callbacks.galleryDeleteCurrent?.();
      else if(action==='photoGrid')this.togglePhotoGrid();
      else if(action==='photoCompose'){this.callbacks.photoCompose?.(button.dataset.compose);this.setPhotoCompose(button.dataset.compose);} 
      else if(action==='galleryExport')this.callbacks.galleryExport?.();
      else if(action==='closePainting')this.hidePaintingViewer();
      else if(action==='paintingFull')this.setPaintingZoom(1);
      else if(action==='paintingZoomIn')this.setPaintingZoom(this.paintingZoom===1?8:this.paintingZoom*1.5);
      else if(action==='paintingZoomOut')this.setPaintingZoom(this.paintingZoom/1.5);
      else if (action === 'map') this.toggleMap();
      else if (action === 'hideHelp') this.hideHelp();
      else if (action === 'hints') this.toggleHints();
      else callbacks[action]?.();
    }, { signal: this.events.signal });
    this.elements['route-picker'].addEventListener('click',event=>{if(event.target===this.elements['route-picker'])this.hideRoutePicker();}, { signal: this.events.signal });
    this.elements['teleport-picker'].addEventListener('click',event=>{if(event.target===this.elements['teleport-picker'])this.hideTeleportPicker();}, { signal: this.events.signal });
    this.map.addEventListener('click',event=>{
      const rect=this.map.getBoundingClientRect();
      const mx=((event.clientX-rect.left)/Math.max(1,rect.width))*this.map.width;
      const my=((event.clientY-rect.top)/Math.max(1,rect.height))*this.map.height;
      let hit=null,bestD=28;
      for(const spec of TELEPORT_FORMATION_SPECS){
        const [sx,sy]=this.mapPoint(spec.x,spec.z);
        const d=Math.hypot(mx-sx,my-sy);
        if(d<bestD){bestD=d;hit=spec;}
      }
      if(hit){
        event.stopPropagation();
        this.toast(`太极八卦金阵 · ${hit.name}（御剑飞入城池上空金阵即可选择传送目的地）`,3.4);
      }
    }, { signal: this.events.signal });
    this.elements['painting-zoom-range'].addEventListener('input',event=>this.setPaintingZoom(Number(event.target.value)), { signal: this.events.signal });
    this.elements['painting-viewer'].addEventListener('click',event=>{if(event.target===this.elements['painting-viewer'])this.hidePaintingViewer();}, { signal: this.events.signal });
    this.elements['painting-scroll'].addEventListener('scroll',()=>this.updatePaintingMinimap(), { signal: this.events.signal });
    this.elements['painting-minimap']=this.root.querySelector('.painting-minimap');
    this.elements['painting-window']=this.root.querySelector('.painting-window');
    this.elements['painting-minimap'].addEventListener('pointerdown',event=>{
      const bounds=this.elements['painting-minimap'].getBoundingClientRect();
      const ratio=clamp((event.clientX-bounds.left)/Math.max(1,bounds.width),0,1);
      const viewport=this.elements['painting-scroll'];
      viewport.scrollLeft=ratio*viewport.scrollWidth-viewport.clientWidth/2;
      this.updatePaintingMinimap();
    }, { signal: this.events.signal });
    this.elements['painting-scroll'].querySelector('img').addEventListener('dblclick',event=>{if(this.paintingViewerVisible)this.zoomPaintingAt(event);}, { signal: this.events.signal });
    this.touchMode=matchMedia('(pointer: coarse)').matches||location.search.includes('touch');
    this.hintsCollapsed=false;
    try{this.hintsCollapsed=localStorage.getItem('qianli-hints-collapsed')==='1';}catch(error){this.hintsCollapsed=false;}
    this.elements['speed-range']=this.root.querySelector('.speed-range');
    this.elements['speed-range-value']=this.root.querySelector('.speed-range-value');
    this.elements['speed-range'].addEventListener('input',event=>{this.setSpeedScale(Number(event.target.value));this.callbacks.speedScale?.(Number(event.target.value));}, { signal: this.events.signal });
    this.elements['stick-sens-range']=this.root.querySelector('.stick-sens-range');
    this.elements['stick-sens-value']=this.root.querySelector('.stick-sens-value');
    this.elements['stick-sens-range']?.addEventListener('input',event=>{this.setStickSensitivity(Number(event.target.value));this.callbacks.stickSensitivity?.(Number(event.target.value));}, { signal: this.events.signal });
    this.elements['gallery-panel']=this.root.querySelector('.gallery-panel');
    this.elements['gallery-count']=this.root.querySelector('.gallery-count');
    this.elements['gallery-grid']=this.root.querySelector('.gallery-grid');
    this.elements['gallery-filter']=this.root.querySelector('.gallery-filter');
    this.elements['gallery-visited-count']=this.root.querySelector('.gallery-visited-count');
    this.elements['gallery-visited-list']=this.root.querySelector('.gallery-visited-list');
    this.elements['gallery-lightbox']=this.root.querySelector('.gallery-lightbox');
    this.elements['gallery-large']=this.root.querySelector('.gallery-large');
    this.elements['gallery-grid'].addEventListener('click',event=>{
      const item=event.target.closest('.gallery-open');
      if(item)this.openGalleryImage(Number(item.dataset.index));
    }, { signal: this.events.signal });
    this.elements['gallery-filter'].addEventListener('change',()=>this.renderGalleryGrid(), { signal: this.events.signal });
    this.elements['quality-select']=this.root.querySelector('.quality-select');
    this.elements['fps-checkbox']=this.root.querySelector('.fps-checkbox');
    this.elements['fps-badge']=this.root.querySelector('.fps-badge');
    this.elements['pointer-lock-checkbox']=this.root.querySelector('.pointer-lock-checkbox');
    this.elements['quality-select'].addEventListener('change',event=>this.callbacks.quality?.(event.target.value), { signal: this.events.signal });
    this.elements['fps-checkbox'].addEventListener('change',event=>this.setFpsVisible(event.target.checked), { signal: this.events.signal });
    this.setFpsVisible(true);
    this.elements['pointer-lock-checkbox']?.addEventListener('change',event=>this.callbacks.pointerLock?.(event.target.checked), { signal: this.events.signal });
    this.elements['camera-range']=this.root.querySelector('.camera-range');
    this.elements['camera-range-value']=this.root.querySelector('.camera-range-value');
    this.elements['camera-range'].addEventListener('input',event=>{this.setCameraDistance(Number(event.target.value));this.callbacks.cameraDistance?.(Number(event.target.value));}, { signal: this.events.signal });
    this.root.querySelector('.game-hud').append(this.root.querySelector('.photo-frame'));
    this.hintToggle=this.root.querySelector('.hint-toggle');
    this.applyHints();
    this.mapVisible=false;
    addEventListener('keydown',event=>{
      if(!this.routePickerVisible&&!this.paintingViewerVisible&&!this.teleportPickerVisible)return;
      event.stopImmediatePropagation();
      if(event.code==='Escape'){
        event.preventDefault();
        if(this.paintingViewerVisible)this.hidePaintingViewer();
        else if(this.teleportPickerVisible)this.hideTeleportPicker();
        else this.hideRoutePicker();
      }
      else if(this.paintingViewerVisible&&(event.code==='ArrowLeft'||event.code==='ArrowRight')){
        event.preventDefault();this.scrollPaintingBy(event.code==='ArrowLeft'?-.45:.45);
      }
      else if(this.paintingViewerVisible&&(event.code==='ArrowUp'||event.code==='ArrowDown')){
        event.preventDefault();const viewport=this.elements['painting-scroll'];viewport.scrollBy({top:(event.code==='ArrowUp'?-1:1)*viewport.clientHeight*.5,behavior:'smooth'});
      }
      else if(this.paintingViewerVisible&&(event.code==='Equal'||event.code==='NumpadAdd')){
        event.preventDefault();this.setPaintingZoom(this.paintingZoom===1?2:this.paintingZoom*1.5);
      }
      else if(this.paintingViewerVisible&&(event.code==='Minus'||event.code==='NumpadSubtract')){
        event.preventDefault();this.setPaintingZoom(this.paintingZoom/1.5);
      }
      else if(this.paintingViewerVisible&&event.code==='Home'){
        event.preventDefault();this.elements['painting-scroll'].scrollLeft=0;
      }
      else if(this.paintingViewerVisible&&event.code==='End'){
        event.preventDefault();const viewport=this.elements['painting-scroll'];viewport.scrollLeft=viewport.scrollWidth;
      }
      else if(event.code==='Tab'){
        const panel=this.elements[this.paintingViewerVisible?'painting-viewer':this.teleportPickerVisible?'teleport-picker':'route-picker'];
        const buttons=[...panel.querySelectorAll('button:not(:disabled),input,[tabindex="0"]')];
        const index=buttons.indexOf(document.activeElement);
        event.preventDefault();buttons[(index+(event.shiftKey?-1:1)+buttons.length)%buttons.length]?.focus();
      }
    }, { capture: Boolean(true), signal: this.events.signal });
    this.setMode('intro');
    this.intro(0);
    this.measureHeader();
  }

  setMode(mode) {
    const previous = this.mode;
    this.mode = mode;
    this.root.dataset.mode = mode;
    if(mode!=='paused'&&this.routePickerVisible)this.hideRoutePicker(false);
    if(mode!=='paused'&&this.paintingViewerVisible)this.hidePaintingViewer(false);
    if(mode!=='paused'&&this.teleportPickerVisible)this.hideTeleportPicker(false);
    if (mode === 'intro') {
      this.help = null;
      this.helpFinished = false;
      this.elements['flight-help'].classList.remove('visible');
      this.intro(0);
    }
    if (mode === 'playing' && previous === 'intro') this.showHelp();
  }

  setQuality(level) {
    if (this.elements?.['quality-select']) this.elements['quality-select'].value = level;
  }

  setFpsVisible(visible) {
    this.fpsVisible = Boolean(visible);
    if (this.elements?.['fps-badge']) this.elements['fps-badge'].hidden = !this.fpsVisible;
    if (this.elements?.['fps-checkbox']) this.elements['fps-checkbox'].checked = this.fpsVisible;
  }

  setFps(value) {
    if (this.elements?.['fps-badge']) this.elements['fps-badge'].textContent = `${value} FPS`;
  }

  setCameraDistance(distance) {
    if (!this.elements?.['camera-range']) return;
    this.elements['camera-range'].value = String(distance);
    this.elements['camera-range-value'].textContent = String(Math.round(distance));
  }

  setSpeedScale(value) {
    if (!this.elements?.['speed-range']) return;
    this.elements['speed-range'].value = String(value);
    this.elements['speed-range-value'].textContent = Number(value).toFixed(2);
  }

  setStickSensitivity(value) {
    if (!this.elements?.['stick-sens-range']) return;
    this.elements['stick-sens-range'].value = String(value);
    this.elements['stick-sens-value'].textContent = Number(value).toFixed(2);
  }

  setMuted(muted) {
    const button = this.root.querySelector('.sound-button');
    button.querySelector('span').textContent = muted ? '关' : '开';
    button.setAttribute('aria-pressed', String(muted));
  }

  setWeatherState(wState) {
    const button = this.root.querySelector('.weather-button');
    if (!button || !wState) return;
    const span = button.querySelector('span');
    if (span) span.textContent = wState.shortLabel || wState.label || '晴空朗日';
    button.dataset.weatherMode = wState.mode || 'clear';
  }

  setDayNightState(dnState) {
    const button = this.root.querySelector('.daynight-button');
    if (!button || !dnState) return;
    const span = button.querySelector('span');
    if (span) span.textContent = dnState.shortLabel || dnState.label || '辰巳晴翠';
    button.dataset.dayNightPhase = dnState.phase || 'morning';
  }

  setCameraMode(mode, label) {
    const resolvedLabel = label || (mode === 'first' ? '第一人称' : mode === 'side' ? '侧跟' : mode === 'aerial' ? '航拍' : '跟随');
    const button = this.root.querySelector('.camera-mode-button');
    if (button) {
      const span = button.querySelector('span');
      if (span) span.textContent = resolvedLabel;
      button.dataset.cameraMode = mode || 'follow';
      button.classList.toggle('is-active', mode === 'first');
      button.setAttribute('aria-pressed', String(mode === 'first'));
    }
    this.setPhotoCamera?.(mode || 'follow');
  }

  setPointerLockEnabled(enabled) {
    if (this.elements['pointer-lock-checkbox']) {
      this.elements['pointer-lock-checkbox'].checked = Boolean(enabled);
    }
  }

  setRoutes(routes,records={},selectedId) {
    this.routes=routes;
    this.records=records;
    this.selectedRouteId=selectedId;
    this.root.querySelector('.result-kicker').textContent=routes.find(route=>route.id===selectedId)?.name||'逐鹤归来';
    const fragment=document.createDocumentFragment();
    routes.forEach((route,index)=>{
      const record=records[route.id]||{};
      const card=document.createElement('button');
      card.type='button';card.className='route-option';card.dataset.route=route.id;
      card.classList.toggle('is-selected',route.id===selectedId);
      card.setAttribute('aria-pressed',String(route.id===selectedId));
      const heading=document.createElement('span');heading.className='route-option-heading';
      const name=document.createElement('strong');name.textContent=route.name;
      const count=document.createElement('span');count.textContent=`${route.gatesCount} 道光门`;
      heading.append(name,count);
      const description=document.createElement('span');description.className='route-description';description.textContent=route.description;
      const gold=(route.medalTargets||medalTargetsFor(route.gatesCount,route.medalTimes)).金;
      const target=document.createElement('span');target.className='route-gold-target';target.textContent=`金牌：用时 ≤ ${formatTime(gold.time)}，得分 ≥ ${scoreText(gold.score)}`;
      const recordsLine=document.createElement('span');recordsLine.className='route-records';
      const bestTime=document.createElement('span');bestTime.textContent=Number.isFinite(record.bestTime)?`最快 ${formatTime(record.bestTime)}`:'尚未完成';
      const bestScore=document.createElement('span');bestScore.textContent=Number.isFinite(record.bestScore)?`最高 ${scoreText(record.bestScore)} 分`:'等待你的成绩';
      recordsLine.append(bestTime,bestScore);
      const footer=document.createElement('span');footer.className='route-option-footer';
      const medal=document.createElement('span');medal.className=`route-medal ${medalClass(record.medal)}`;medal.textContent=record.medal&&record.medal!=='完成'?`${record.medal}牌`:(record.medal||['入门','贴水','云海'][index]||'逐鹤');
      const action=document.createElement('span');action.textContent=route.id===selectedId?'当前路线 · 再次出发':'选择并出发';
      footer.append(medal,action);card.append(heading,description,target,recordsLine,footer);fragment.append(card);
    });
    this.elements['route-list'].replaceChildren(fragment);
  }

  showRoutePicker() {
    if(this.routePickerVisible)return;
    this.routeResumeOnClose=this.paintingViewerVisible?this.paintingResumeOnClose:this.mode==='playing';
    if(this.paintingViewerVisible)this.hidePaintingViewer(false);
    this.routeReturnFocus=document.activeElement;
    this.routePickerVisible=true;
    this.root.dataset.routes='open';
    this.elements['route-picker'].hidden=false;
    if(this.routeResumeOnClose)this.callbacks.pause();
    this.elements['route-list'].querySelector('.is-selected')?.focus();
  }

  hideRoutePicker(cancel=true) {
    if(!this.routePickerVisible)return;
    const resume=cancel&&this.routeResumeOnClose;
    this.routePickerVisible=false;this.routeResumeOnClose=false;
    delete this.root.dataset.routes;
    this.elements['route-picker'].hidden=true;
    if(resume)this.callbacks.resume();
    if(cancel&&this.routeReturnFocus?.isConnected)this.routeReturnFocus.focus();
  }

  showPaintingViewer() {
    if(this.paintingViewerVisible)return;
    for(const img of this.elements['painting-viewer'].querySelectorAll('img[data-src]')){
      if(!img.getAttribute('src')){
        img.src=img.dataset.src;
        img.addEventListener('load',()=>this.updatePaintingMinimap(), { once:true, signal: this.events.signal });
      }
    }
    this.paintingResumeOnClose=this.routePickerVisible?this.routeResumeOnClose:this.mode==='playing';
    if(this.routePickerVisible)this.hideRoutePicker(false);
    this.paintingReturnFocus=document.activeElement;
    this.paintingViewerVisible=true;
    this.root.dataset.painting='open';
    this.elements['painting-viewer'].hidden=false;
    if(this.paintingResumeOnClose)this.callbacks.pause();
    this.setPaintingZoom(1);
    this.updatePaintingMinimap();
    this.elements['painting-fit'].focus();
  }

  hidePaintingViewer(cancel=true) {
    if(!this.paintingViewerVisible)return;
    const resume=cancel&&this.paintingResumeOnClose;
    this.paintingViewerVisible=false;this.paintingResumeOnClose=false;
    delete this.root.dataset.painting;
    this.elements['painting-viewer'].hidden=true;
    if(resume)this.callbacks.resume();
    if(cancel&&this.paintingReturnFocus?.isConnected)this.paintingReturnFocus.focus();
  }

  setTeleportPrompt(node) {
    const btn = this.elements['teleport-prompt-btn'];
    if (!btn) return;
    if (!node || this.mode !== 'playing' || this.teleportPickerVisible) {
      btn.hidden = true;
      return;
    }
    btn.hidden = false;
    if (this.elements['teleport-prompt-title']) {
      this.elements['teleport-prompt-title'].textContent = `身处「${node.shortName || node.name}」阵心`;
    }
    if (this.elements['teleport-prompt-sub']) {
      this.elements['teleport-prompt-sub'].textContent = '点击选择传送目的地';
    }
  }

  renderTeleportOptions(items = []) {
    this.teleportSnapshot = items;
    const list = this.elements['teleport-list'];
    if (!list) return;
    const INDEPENDENT_REALMS = new Set(['bianliang', 'crimsonLoong']);
    const inRealmNow = this.root.dataset.secretRealm === 'active';
    const activeRealmId = inRealmNow ? (this.root.dataset.activeRealm || 'crimsonLoong') : null;
    const rawDestinations = items.filter(item => !item.isCurrent || INDEPENDENT_REALMS.has(item.id));
    let destinations;
    if (inRealmNow) {
      destinations = [
        ...rawDestinations.filter(i => i.id === activeRealmId),
        ...rawDestinations.filter(i => INDEPENDENT_REALMS.has(i.id) && i.id !== activeRealmId),
        ...rawDestinations.filter(i => !INDEPENDENT_REALMS.has(i.id)),
      ];
    } else {
      const currentRealm = rawDestinations.filter(i => i.isCurrent && INDEPENDENT_REALMS.has(i.id));
      const otherRealms = rawDestinations.filter(i => !i.isCurrent && INDEPENDENT_REALMS.has(i.id));
      const normalNodes = rawDestinations.filter(i => !INDEPENDENT_REALMS.has(i.id));
      destinations = [...currentRealm, ...otherRealms, ...normalNodes];
    }
    const frag = document.createDocumentFragment();
    for (const item of destinations) {
      const isBianliang = item.id === 'bianliang';
      const isCrimsonLoong = item.id === 'crimsonLoong';
      const isRealm = isBianliang || isCrimsonLoong;
      const isRealmReturn = inRealmNow && item.id === activeRealmId;
      const card = document.createElement('button');
      card.type = 'button';
      const realmClass = isBianliang
        ? ' is-imperial-realm'
        : (isCrimsonLoong ? ' is-secret-realm' : '');
      card.className = `teleport-option${item.tier === '三大城池' ? ' is-major-city' : ''}${realmClass}`;
      card.dataset.teleport = item.id;

      const topRow = document.createElement('span');
      topRow.className = 'teleport-option-top';
      const badge = document.createElement('span');
      badge.className = 'teleport-tier-badge';
      badge.textContent = isRealmReturn ? '破空返卷' : item.tier;
      const resonance = document.createElement('span');
      resonance.className = `teleport-attune-tag${item.attuned || isRealmReturn ? ' is-attuned' : ''}`;
      resonance.textContent = isRealmReturn
        ? (isBianliang ? '✦ 催动皇都金阵返回江山' : '✦ 催动金龙阵返回江山')
        : (item.attuned ? '✦ 阵枢已共鸣' : '待亲访共鸣 (+35 修为)');
      topRow.append(badge, resonance);

      const titleRow = document.createElement('span');
      titleRow.className = 'teleport-option-heading';
      const title = document.createElement('strong');
      title.textContent = isRealmReturn
        ? (isBianliang ? '⬅ 破空返卷 · 返回千里江山' : '⬅ 破空出谷 · 返回千里江山')
        : item.name;
      const dist = document.createElement('span');
      dist.className = 'teleport-distance';
      dist.textContent = isRealmReturn
        ? (isBianliang ? '直返入京前位置' : '直返入谷前位置')
        : (inRealmNow
          ? (isRealm ? '跨界直达' : '返卷直达')
          : (item.isCurrent && isRealm
            ? '当前阵枢入口'
            : (item.distance >= 1000
              ? `距此 ${(item.distance / 1000).toFixed(1)} km`
              : `距此 ${item.distance} m`)));
      titleRow.append(title, dist);

      const city = document.createElement('span');
      city.className = 'teleport-city-label';
      city.textContent = isRealmReturn
        ? (isBianliang
          ? '脱离独立皇都大城 · 恢复千里江山自在御剑'
          : '脱离独立洞天秘境 · 恢复千里江山自在御剑')
        : `${item.cityLabel} · ${item.highlights}`;

      const desc = document.createElement('span');
      desc.className = 'teleport-description';
      desc.textContent = isRealmReturn
        ? (isBianliang
          ? '催动宣德门九天璇玑传送金阵，化虹返回入京前的千里江山原位（亦可点选下方任意城池或潜龙秘境跨界直达）。'
          : '催动秘境湖上九天璇玑传送金阵，金色中国龙盘旋升霄，瞬间化虹返回入谷前位置（亦可点选下方任意城池或京都汴梁直达）。')
        : item.description;

      const foot = document.createElement('span');
      foot.className = 'teleport-option-footer';
      const alt = document.createElement('span');
      alt.textContent = isRealm
        ? (isRealmReturn ? '保留原位 · 剑气回满' : (isBianliang ? '独立三重城郭皇都 · 跨界传送' : '独立洞天秘境 · 跨界传送'))
        : `阵眼云高 ${Math.round(item.y)} 米 · 剑气回满`;
      const cta = document.createElement('span');
      cta.className = 'teleport-cta';
      if (isRealmReturn) {
        cta.textContent = isBianliang ? '催动金阵返回千里江山 →' : '催动金龙阵返回千里江山 →';
      } else if (isBianliang) {
        cta.textContent = inRealmNow
          ? '自秘境化虹直抵京都汴梁 →'
          : (item.isCurrent ? '破空进入京都汴梁皇都 →' : '化虹开启京都汴梁皇都 →');
      } else if (isCrimsonLoong) {
        cta.textContent = inRealmNow
          ? '自汴梁化虹直入潜龙秘境 →'
          : (item.isCurrent ? '破空进入潜龙秘境副本 →' : '化虹开启潜龙秘境副本 →');
      } else {
        cta.textContent = inRealmNow
          ? (activeRealmId === 'bianliang' ? '自汴梁化虹直达 →' : '自秘境化虹直达 →')
          : '御剑化虹直达 →';
      }
      foot.append(alt, cta);

      card.append(topRow, titleRow, city, desc, foot);
      frag.append(card);
    }
    list.replaceChildren(frag);
  }

  showTeleportPicker(items = [], currentNode = null) {
    if (this.teleportPickerVisible) return;
    if (this.elements['teleport-kicker']) {
      this.elements['teleport-kicker'].textContent = currentNode
        ? `已入阵枢 · ${currentNode.name}`
        : '已入阵枢 · 九天璇玑';
    }
    this.renderTeleportOptions(items);
    this.teleportResumeOnClose = this.routePickerVisible
      ? this.routeResumeOnClose
      : this.paintingViewerVisible
        ? this.paintingResumeOnClose
        : this.mode === 'playing';
    if (this.routePickerVisible) this.hideRoutePicker(false);
    if (this.paintingViewerVisible) this.hidePaintingViewer(false);
    this.teleportReturnFocus = document.activeElement;
    this.teleportPickerVisible = true;
    this.root.dataset.teleport = 'open';
    this.elements['teleport-picker'].hidden = false;
    if (this.elements['teleport-prompt-btn']) this.elements['teleport-prompt-btn'].hidden = true;
    if (this.teleportResumeOnClose) this.callbacks.pause?.();
    this.elements['teleport-list'].querySelector('button')?.focus();
  }

  hideTeleportPicker(cancel = true) {
    if (!this.teleportPickerVisible) return;
    const resume = cancel && this.teleportResumeOnClose;
    this.teleportPickerVisible = false;
    this.teleportResumeOnClose = false;
    delete this.root.dataset.teleport;
    this.elements['teleport-picker'].hidden = true;
    if (resume) this.callbacks.resume?.();
    if (cancel) this.callbacks.closeTeleportCancel?.();
    if (cancel && this.teleportReturnFocus?.isConnected) this.teleportReturnFocus.focus();
  }

  triggerTeleportFlash() {
    const el = this.elements['teleport-warp-flash'];
    if (!el) return;
    el.classList.remove('is-warping');
    void el.offsetWidth;
    el.classList.add('is-warping');
  }

  ensureTeleportRitualDom() {
    if (this.ritualDom) return this.ritualDom;
    const veil = document.createElement('div');
    veil.className = 'teleport-ritual-veil';
    veil.hidden = true;
    veil.setAttribute('aria-hidden', 'true');

    // 先天八卦八宫三爻（乾☰ 巽☴ 坎☵ 艮☶ 坤☷ 震☳ 离☲ 兑☱）SVG 矢量精确生成
    const trigrams = [
      [1, 1, 1], [0, 1, 1], [0, 1, 0], [0, 0, 1],
      [0, 0, 0], [1, 0, 0], [1, 0, 1], [1, 1, 0],
    ];
    let trigramSvg = '';
    for (let i = 0; i < 8; i++) {
      const deg = i * 45;
      const bars = trigrams[i];
      let g = `<g transform="rotate(${deg})">`;
      const radii = [90, 99, 108];
      for (let b = 0; b < 3; b++) {
        const y = -radii[b];
        if (bars[b] === 1) {
          g += `<rect x="-17" y="${y - 2.4}" width="34" height="4.8" rx="1.6" fill="#fff0ad"/>`;
        } else {
          g += `<rect x="-17" y="${y - 2.4}" width="13.5" height="4.8" rx="1.6" fill="#ffd86b"/>`;
          g += `<rect x="3.5" y="${y - 2.4}" width="13.5" height="4.8" rx="1.6" fill="#ffd86b"/>`;
        }
      }
      g += `</g>`;
      trigramSvg += g;
    }

    let ticksSvg = '';
    for (let i = 0; i < 24; i++) {
      const deg = i * 15;
      const major = i % 3 === 0;
      ticksSvg += `<line x1="0" y1="${major ? -136 : -133}" x2="0" y2="-125" stroke="${major ? '#fff1b5' : '#f3be4c'}" stroke-width="${major ? 2.1 : 1.1}" opacity="${major ? 0.95 : 0.65}" transform="rotate(${deg})"/>`;
    }

    let starsSvg = '';
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI * 2;
      const r = 74 + Math.sin(i * 2.3) * 2.5;
      const sx = (Math.cos(a) * r).toFixed(2);
      const sy = (Math.sin(a) * r).toFixed(2);
      starsSvg += `<circle cx="${sx}" cy="${sy}" r="${i % 4 === 0 ? 2.4 : 1.5}" fill="#fff3bc" opacity="0.92"/>`;
    }

    let octPts = '';
    for (let i = 0; i < 8; i++) {
      const a = ((i + 0.5) / 8) * Math.PI * 2;
      octPts += `${(Math.cos(a) * 124).toFixed(1)},${(Math.sin(a) * 124).toFixed(1)} `;
    }

    veil.innerHTML = `
      <div class="ritual-cloud-backdrop"></div>
      <div class="ritual-compass-wrap">
        <svg class="ritual-bagua-svg" viewBox="-160 -160 320 320" fill="none" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <radialGradient id="ritualGoldHalo" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stop-color="#fff9db" stop-opacity="0.52"/>
              <stop offset="58%" stop-color="#ffca4b" stop-opacity="0.22"/>
              <stop offset="100%" stop-color="#ffae24" stop-opacity="0"/>
            </radialGradient>
            <linearGradient id="ritualYangGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="#fffbe4"/>
              <stop offset="55%" stop-color="#ffdf7c"/>
              <stop offset="100%" stop-color="#f2b233"/>
            </linearGradient>
          </defs>
          <circle cx="0" cy="0" r="154" fill="url(#ritualGoldHalo)"/>
          <g class="ritual-svg-outer">
            <circle cx="0" cy="0" r="142" stroke="#ffe596" stroke-width="2.2" opacity="0.92"/>
            <circle cx="0" cy="0" r="136" stroke="#eba934" stroke-width="1.0" opacity="0.68"/>
            ${ticksSvg}
            <polygon points="${octPts.trim()}" stroke="#fff0b0" stroke-width="2.0" opacity="0.90"/>
            <circle cx="0" cy="0" r="115" stroke="#ffd86e" stroke-width="1.5" opacity="0.82"/>
            <circle cx="0" cy="0" r="83" stroke="#ffd86e" stroke-width="1.6" opacity="0.86"/>
            ${trigramSvg}
          </g>
          <g class="ritual-svg-inner">
            <circle cx="0" cy="0" r="74" stroke="#f5bd47" stroke-width="1.0" stroke-dasharray="4 4" opacity="0.78"/>
            ${starsSvg}
            <rect x="-46" y="-46" width="92" height="92" stroke="#ffe799" stroke-width="1.5" opacity="0.82"/>
            <rect x="-46" y="-46" width="92" height="92" stroke="#f6bd44" stroke-width="1.4" opacity="0.76" transform="rotate(45)"/>
            <circle cx="0" cy="0" r="52" stroke="#fff2b8" stroke-width="2.0" opacity="0.95"/>
          </g>
          <g class="ritual-svg-taiji">
            <circle cx="0" cy="0" r="46" fill="#231708" stroke="#ffe48e" stroke-width="2.2"/>
            <path d="M 0 -46 A 46 46 0 0 1 0 46 A 23 23 0 0 0 0 0 A 23 23 0 0 1 0 -46 Z" fill="url(#ritualYangGrad)"/>
            <path d="M 0 46 A 23 23 0 0 0 0 0 A 23 23 0 0 1 0 -46" stroke="#fff6cd" stroke-width="1.8" fill="none"/>
            <circle cx="0" cy="-23" r="6.6" fill="#231708" stroke="#ffe79c" stroke-width="1.5"/>
            <circle cx="0" cy="23" r="6.6" fill="#fff2b2" stroke="#f4ba3e" stroke-width="1.5"/>
          </g>
        </svg>
      </div>
      <div class="ritual-banner">
        <div class="ritual-stage-row">
          <span class="ritual-seal">乾坤阵枢</span>
          <span class="ritual-stage-kicker">起阵 · 八卦聚灵</span>
        </div>
        <strong class="ritual-dest-title"></strong>
        <span class="ritual-dest-sub"></span>
        <div class="ritual-progress-track"><i class="ritual-progress-fill"></i></div>
      </div>
    `;

    this.root.append(veil);
    this.ritualDom = {
      veil,
      outerG: veil.querySelector('.ritual-svg-outer'),
      innerG: veil.querySelector('.ritual-svg-inner'),
      taijiG: veil.querySelector('.ritual-svg-taiji'),
      seal: veil.querySelector('.ritual-seal'),
      kicker: veil.querySelector('.ritual-stage-kicker'),
      title: veil.querySelector('.ritual-dest-title'),
      sub: veil.querySelector('.ritual-dest-sub'),
      bar: veil.querySelector('.ritual-progress-fill'),
    };
    return this.ritualDom;
  }

  updateTeleportRitual(info) {
    if (!info || !info.active) {
      if (this.ritualDom && !this.ritualDom.veil.hidden) {
        this.ritualDom.veil.hidden = true;
      }
      delete this.root.dataset.teleportRitual;
      return;
    }

    const dom = this.ensureTeleportRitualDom();
    dom.veil.hidden = false;
    this.root.dataset.teleportRitual = info.phaseKey || 'gather';

    const sStep = (e0, e1, x) => {
      const t = clamp((x - e0) / Math.max(1e-5, e1 - e0), 0, 1);
      return t * t * (3 - 2 * t);
    };
    const u = clamp(info.progress ?? 0, 0, 1);

    // 阶段 I (0..0.34) 透出 3D 阵心聚灵；阶段 II (0.34..0.67) 金霞太极八卦罗盘云卷合拢遮蔽跨图跃迁；阶段 III (0.67..1.0) 破云显化俯瞰目标雄城
    const cloudRise = sStep(0.27, 0.45, u);
    const cloudPart = 1 - sStep(0.55, 0.74, u);
    const cloudAlpha = clamp(cloudRise * cloudPart * 0.97, 0, 0.98);

    const compassAlpha = clamp(sStep(0.24, 0.42, u) * (1 - sStep(0.58, 0.77, u)), 0, 1);
    const compassScale = 0.78 + sStep(0.24, 0.52, u) * 0.34 + sStep(0.52, 0.78, u) * 0.16;
    const bannerAlpha = clamp(sStep(0.0, 0.09, u) * (1 - sStep(0.89, 1.0, u)), 0, 1);

    dom.veil.style.setProperty('--ritual-cloud-alpha', cloudAlpha.toFixed(3));
    dom.veil.style.setProperty('--ritual-compass-alpha', compassAlpha.toFixed(3));
    dom.veil.style.setProperty('--ritual-compass-scale', compassScale.toFixed(3));
    dom.veil.style.setProperty('--ritual-banner-alpha', bannerAlpha.toFixed(3));

    dom.outerG.setAttribute('transform', `rotate(${(u * 280).toFixed(1)})`);
    dom.innerG.setAttribute('transform', `rotate(${(-u * 410).toFixed(1)})`);
    dom.taijiG.setAttribute('transform', `rotate(${(u * 360).toFixed(1)})`);

    if (u < 0.34) {
      dom.seal.textContent = '壹 · 起阵';
      dom.kicker.textContent = '八卦聚灵 · 剑气归元';
    } else if (u < 0.67) {
      dom.seal.textContent = '贰 · 化虹';
      dom.kicker.textContent = '缩地成寸 · 太极横空';
    } else {
      dom.seal.textContent = '叁 · 显化';
      dom.kicker.textContent = '破云降临 · 九天乘风';
    }

    if (info.target) {
      dom.title.textContent = info.target.name || info.target.cityLabel || '';
      dom.sub.textContent = `${info.target.cityLabel || ''} · ${info.target.highlights || ''}`;
    }
    dom.bar.style.width = `${(u * 100).toFixed(1)}%`;
  }

  updatePaintingMinimap() {
    const viewport = this.elements['painting-scroll'];
    const strip = this.elements['painting-minimap'];
    if (!viewport || !strip) return;
    const window = this.elements['painting-window'];
    const total = Math.max(1, viewport.scrollWidth);
    const visible = Math.min(1, viewport.clientWidth / total);
    const start = total > viewport.clientWidth ? viewport.scrollLeft / (total - viewport.clientWidth) : 0;
    window.style.width = `${(visible * 100).toFixed(2)}%`;
    window.style.left = `${clamp(start, 0, 1) * (100 - visible * 100)}%`;
  }

  scrollPaintingBy(fraction) {
    const viewport = this.elements['painting-scroll'];
    viewport.scrollBy({left: viewport.clientWidth * fraction, behavior: 'smooth'});
  }

  zoomPaintingAt(event) {
    const viewport = this.elements['painting-scroll'], picture = viewport.querySelector('img');
    if (this.paintingZoom > 1.01) { this.setPaintingZoom(1); return; }
    const bounds = picture.getBoundingClientRect();
    const ratio = clamp((event.clientX - bounds.left) / Math.max(1, bounds.width), 0, 1);
    this.setPaintingZoom(4);
    const enlarged = picture.getBoundingClientRect();
    viewport.scrollLeft = ratio * enlarged.width - viewport.clientWidth / 2;
    viewport.scrollTop = (enlarged.height - viewport.clientHeight) / 2;
  }

  setPaintingZoom(value) {
    const viewport=this.elements['painting-scroll'],picture=viewport.querySelector('img');
    const previousWidth=picture.getBoundingClientRect().width;
    const center=this.paintingZoom===1?.42:(viewport.scrollLeft+viewport.clientWidth/2)/Math.max(1,previousWidth);
    this.paintingZoom=clamp(value,1,24);
    if(this.paintingZoom===1){
      picture.style.width='auto';picture.style.height=`${viewport.clientHeight}px`;
    }else{
      picture.style.height='auto';picture.style.width=`${this.paintingZoom*100}%`;
    }
    this.elements['painting-zoom-range'].value=String(this.paintingZoom);
    this.elements['painting-zoom-label'].textContent=this.paintingZoom===1?'全卷':`${this.paintingZoom.toFixed(1)} 倍`;
    this.elements['painting-fit'].setAttribute('aria-pressed',String(this.paintingZoom===1));
    viewport.scrollLeft=Math.max(0,center*picture.getBoundingClientRect().width-viewport.clientWidth/2);
    viewport.scrollTop=Math.max(0,(picture.getBoundingClientRect().height-viewport.clientHeight)/2);
    this.updatePaintingMinimap();
  }

  intro(time) {
    const timing=INTRO_TIMING;
    const unfold=clamp((time-timing.unfoldStart)/(timing.unfoldEnd-timing.unfoldStart)),opened=unfold*unfold*(3-2*unfold);
    const dissolve=clamp((time-timing.panEnd)/(timing.titleStart-timing.panEnd));
    const fade = dissolve * dissolve * (3 - 2 * dissolve);
    const zoom=clamp((time-timing.fillStart)/(timing.panStart-timing.fillStart)),approach=zoom*zoom*(3-2*zoom);
    const coverWidth=innerHeight*39974/1600*1.04;
    const scrollWidth=Math.max(Math.min(innerWidth*.92,1600),coverWidth),imageHeight=scrollWidth*1600/39974;
    const coverScale=Math.max(innerWidth/scrollWidth,innerHeight/imageHeight)*1.006;
    const zoomScale=Math.exp(Math.log(coverScale)*approach),scaledWidth=scrollWidth*zoomScale;
    const panDuration=timing.panEnd-timing.panStart;
    const travelTime=clamp((time-timing.panStart)/panDuration),ramp=timing.panRamp/panDuration;
    const travel=travelTime<ramp?travelTime*travelTime/(2*ramp*(1-ramp)):travelTime>1-ramp?1-(1-travelTime)**2/(2*ramp*(1-ramp)):(travelTime-ramp/2)/(1-ramp);
    const startPan=(scaledWidth-innerWidth)/2,endPan=-(scaledWidth-innerWidth)/2;
    const pan=(startPan+(endPan-startPan)*travel)*approach;
    this.root.style.setProperty('--title-reveal', String(clamp((time - timing.titleStart) / 1)));
    this.elements.painting.style.setProperty('--scroll-clip',`${(1-opened)*50}%`);
    this.elements.painting.style.setProperty('--scroll-span',`${opened*50}%`);
    this.elements.painting.style.setProperty('--roller-gap',`${(1-opened)*11}px`);
    this.elements.painting.style.setProperty('--scroll-width',`${scaledWidth}px`);
    this.elements.painting.style.setProperty('--scroll-pan',`${pan}px`);
    this.elements.painting.style.setProperty('--roller-opacity',String(1-clamp((time-timing.fillStart)/1.4)));
    this.elements.painting.style.opacity = String(1 - fade);
    this.elements['painting-caption'].style.opacity = String(1 - clamp((time - timing.fillStart - 1.8) / 1.6));
    this.elements['title-block'].style.opacity = String(clamp((time - timing.titleStart) / 0.7));
    this.titleLetters.forEach((letter, index) => {
      const reveal = clamp((time - timing.titleStart - .15 - index * 0.28) / 0.68);
      letter.style.clipPath = `polygon(0 0,100% 0,100% ${reveal * 100}%,72% ${Math.min(100, reveal * 100 + 4)}%,40% ${Math.max(0, reveal * 100 - 3)}%,0 ${reveal * 100}%)`;
    });
    this.elements.subtitle.style.opacity = String(clamp((time - timing.titleStart - 1.65) / 0.65));
    this.elements['title-story'].style.opacity = String(clamp((time - timing.titleStart - 2.05) / 0.65));
    this.elements['enter-button'].style.opacity = String(clamp((time - timing.titleStart - 2.7) / 0.65));
    this.elements['enter-button'].disabled = time < timing.titleStart + 3.35;
    this.elements['start-help'].style.opacity = String(clamp((time - timing.titleStart - 3.2) / 0.65));
    this.elements['intro-progress'].textContent = time < timing.unfoldEnd ? '徐徐展卷' : time < timing.fillStart ? '千里江山全卷' : time < timing.panStart ? '江山渐近' : time < timing.panEnd ? '沿卷观山' : time < timing.titleStart ? '由画入景' : '御剑入画';
  }

  measureHeader() {
    this.headerBottom = this.header.getBoundingClientRect().bottom;
    this.root.style.setProperty('--hud-bottom',`${this.headerBottom}px`);
  }

  showHelp() {
    const p = this.state?.player;
    this.help = {
      step: 0,
      origin: p ? [...p.position] : null,
      yaw: p?.yaw ?? 0,
      finishedAt: null,
    };
    this.helpFinished = false;
    this.elements['flight-help'].classList.add('visible');
    this.helpSteps.forEach((element, index) => {
      element.classList.toggle('active', index === 0);
      element.classList.remove('complete');
    });
  }

  hideHelp() {
    this.help = null;
    this.helpFinished = true;
    this.elements['flight-help'].classList.remove('visible');
  }

  toggleMap() {
    this.mapVisible = !this.mapVisible;
    this.elements['map-panel'].hidden = !this.mapVisible;
    this.elements['map-toggle'].setAttribute('aria-expanded', String(this.mapVisible));
    if (this.mapVisible && this.state) this.drawMap(this.state);
  }

  applyHints() {
    this.root.classList.toggle('hints-collapsed', this.hintsCollapsed);
    if (!this.hintToggle) return;
    this.hintToggle.textContent = this.hintsCollapsed ? '操作说明' : '收起说明';
    this.hintToggle.setAttribute('aria-expanded', String(!this.hintsCollapsed));
  }

  toggleHints() {
    this.hintsCollapsed = !this.hintsCollapsed;
    this.applyHints();
    try { localStorage.setItem('qianli-hints-collapsed', this.hintsCollapsed ? '1' : '0'); } catch (error) { /* 本地存储不可用时只在本次会话生效 */ }
  }

  setSeekProgress(count, total) {
    this.elements['seek-progress'].hidden = !total;
    this.elements['seek-count'].textContent = String(count);
    this.elements['seek-total'].textContent = String(total);
    this.elements['seek-progress'].classList.toggle('is-complete', total > 0 && count >= total);
  }

  setCultivation(snapshot) {
    if (!snapshot) return;
    const line = this.elements.cultivation;
    line.hidden = false;
    this.elements['cultivation-realm'].textContent = `修为 · ${snapshot.realm}`;
    this.elements['cultivation-xp'].textContent = snapshot.next ? `${snapshot.xp} / ${snapshot.next}` : `${snapshot.xp} · 圆满`;
    const bar = this.elements['cultivation-bar'].querySelector('b');
    if (bar) bar.style.width = `${Math.round(snapshot.progress * 100)}%`;
    line.title = snapshot.perk;
  }

  setTouringMode(info) {
    if (!info) return;
    const walkBtn = this.root.querySelector('.walk-mode-button');
    const boatBtn = this.root.querySelector('.boat-mode-button');
    if (walkBtn) {
      const isWalk = info.mode === 'walk';
      walkBtn.classList.toggle('is-active', isWalk);
      walkBtn.setAttribute('aria-pressed', String(isWalk));
      const sp = walkBtn.querySelector('span');
      if (sp) sp.textContent = isWalk ? (info.waterWalking ? '踏水' : '返飞') : 'F';
    }
    if (boatBtn) {
      const isBoat = info.mode === 'boat';
      boatBtn.classList.toggle('is-active', isBoat);
      boatBtn.setAttribute('aria-pressed', String(isBoat));
      const sp = boatBtn.querySelector('span');
      if (sp) sp.textContent = isBoat ? (info.boatAutoCruise ? '自流' : '收舟') : 'B';
    }
  }

  setFreeFlight(active) {
    this.freeFlight = Boolean(active);
    document.body.classList.toggle('is-free-flight', this.freeFlight);
    const banner = this.root.querySelector('.free-banner');
    if (banner) banner.hidden = !this.freeFlight;
    const toggle = document.querySelector('.free-toggle');
    if (toggle) {
      toggle.setAttribute('aria-pressed', String(this.freeFlight));
      toggle.textContent = this.freeFlight ? '逐鹤' : '自由';
      toggle.title = this.freeFlight ? '按 R 切回逐鹤挑战' : '按 R 进入自在御剑';
      toggle.classList.toggle('is-active', this.freeFlight);
    }
  }

  setGallery(list) {
    this.galleryList = Array.isArray(list) ? list : [];
    const filter = this.elements['gallery-filter'];
    const current = filter.value;
    filter.replaceChildren(new Option('全部取景', ''));
    for (const title of [...new Set(this.galleryList.map(entry => entry.title))]) filter.append(new Option(title, title));
    filter.value = [...filter.options].some(option => option.value === current) ? current : '';
    this.renderGalleryGrid();
    this.elements['gallery-count'].textContent = `${this.galleryList.length} 张`;
  }

  renderGalleryGrid() {
    const grid = this.elements['gallery-grid'];
    grid.replaceChildren();
    const title = this.elements['gallery-filter'].value;
    this.galleryList.forEach((entry, index) => {
      if (title && entry.title !== title) return;
      const item = document.createElement('div');
      item.className = 'gallery-item';
      item.dataset.index = String(index);
      const button = document.createElement('button');
      button.className = 'gallery-open';
      button.dataset.index = String(index);
      const image = document.createElement('img');
      image.src = entry.thumb;
      image.alt = entry.title;
      button.append(image);
      const remove = document.createElement('button');
      remove.className = 'gallery-remove';
      remove.dataset.action = 'galleryRemove';
      remove.dataset.id = entry.id;
      remove.textContent = '×';
      remove.setAttribute('aria-label', `删除 ${entry.title}`);
      item.append(button, remove);
      grid.append(item);
    });
  }

  setPhotoStyle(style) {
    for (const button of this.root.querySelectorAll('.photo-styles button')) {
      button.classList.toggle('is-active', button.dataset.style === style);
    }
  }

  toggleGallery(list) {
    if (Array.isArray(list)) this.setGallery(list);
    const panel = this.elements['gallery-panel'];
    panel.hidden = !panel.hidden;
    this.elements['gallery-lightbox'].hidden = true;
  }

  openGalleryImage(index) {
    const entry = this.galleryList?.[index];
    if (!entry) return;
    this.galleryIndex = index;
    this.elements['gallery-large'].src = entry.thumb;
    this.elements['gallery-lightbox'].hidden = false;
  }

  downloadGalleryImage() {
    const entry = this.galleryList?.[this.galleryIndex];
    if (!entry) return;
    const link = document.createElement('a');
    link.download = `取景-${entry.title}.jpg`;
    link.href = entry.thumb;
    link.click();
  }

  setPhotoCompose(compose) {
    for (const button of this.root.querySelectorAll('.photo-compose button')) {
      button.classList.toggle('is-active', button.dataset.compose === compose);
    }
  }

  togglePhotoGrid() {
    const grid = this.root.querySelector('.photo-grid');
    grid.hidden = !grid.hidden;
    this.root.querySelector('.photo-grid-toggle button').classList.toggle('is-active', !grid.hidden);
  }

  setVisited(names, total) {
    const list = Array.isArray(names) ? names : [];
    this.elements['gallery-visited-count'].textContent = `${list.length} / ${total}`;
    const container = this.elements['gallery-visited-list'];
    container.replaceChildren();
    for (const name of list) {
      const item = document.createElement('li');
      item.textContent = `✓ ${name}`;
      container.append(item);
    }
  }

  setPhotoCamera(mode) {
    for (const button of this.root.querySelectorAll('.photo-presets button')) {
      button.classList.toggle('is-active', button.dataset.mode === mode);
    }
  }

  setPhotoMode(active, title) {
    this.root.querySelector('.photo-frame').hidden = !active;
    document.body.classList.toggle('is-photo-mode', Boolean(active));
    if (active) this.root.querySelector('.photo-title').textContent = title;
  }

  setInterfaceHidden(hidden) {
    document.body.classList.toggle('is-ui-hidden', Boolean(hidden));
  }

  setTouchToggle(active) {
    const button = this.root.querySelector('.touch-button-ui');
    if (!button) return;
    button.setAttribute('aria-pressed', String(active));
    button.textContent = active ? '触屏 开' : '触屏';
  }

  setCodex(snapshot) {
    this.codexSnapshot = snapshot;
    if (!snapshot) return;
    this.elements['codex-progress'].textContent = `${snapshot.collected} / ${snapshot.total}`;
    if (this.codexVisible) this.renderCodex();
  }

  toggleCodex() {
    this.codexVisible = !this.codexVisible;
    this.root.dataset.codex=this.codexVisible?'open':'closed';
    this.elements['codex-panel'].hidden = !this.codexVisible;
    const button = this.root.querySelector('.codex-button');
    button?.setAttribute('aria-expanded', String(this.codexVisible));
    if (this.codexVisible) this.renderCodex();
  }

  renderCodex() {
    const list = this.elements['codex-list'];
    if (!list || !this.codexSnapshot) return;
    list.replaceChildren();
    for (const group of this.codexSnapshot.groups) {
      const section = document.createElement('section');
      section.className = 'codex-group';
      const heading = document.createElement('h3');
      heading.textContent = `${group.label} · ${group.unlocked} / ${group.total}`;
      section.append(heading);
      const rows = document.createElement('ul');
      for (const entry of group.entries) {
        const row = document.createElement('li');
        row.className = entry.unlocked ? 'is-found' : 'is-locked';
        row.textContent = entry.unlocked ? entry.label : `未收录 · ${entry.section ?? ''}`;
        if (entry.unlocked) row.title = entry.label;
        rows.append(row);
      }
      section.append(rows);
      list.append(section);
    }
  }

  toast(message, seconds = 3.5) {
    if (!message) return;
    this.elements.toast.textContent = message;
    this.toastUntil = performance.now() + seconds * 1000;
    this.elements.toast.classList.add('visible');
  }

  update(state, scrollPosition) {
    this.state = state;
    const p = state.player;
    const location = state.location;
    this.elements['location-name'].textContent = location?.name ?? '江上';
    this.elements['location-description'].textContent = location?.description ?? '沿江而行，自在看山。';
    if (scrollPosition) {
      this.elements['scroll-section'].textContent = `画卷 · ${scrollPosition.section}`;
      this.elements['scroll-percent'].textContent = `${Math.round(scrollPosition.fraction * 100)}%`;
    }
    this.elements['pause-location'].textContent = location?.name ? `停在${location.name}` : '停在江上';
    const speed = Math.hypot(...p.velocity);
    const tMode = state.touringMode || 'flight';
    if (tMode === 'boat') {
      this.elements['flight-state'].textContent = state.boatAutoCruise
        ? `泛舟自流 · ${Math.round(speed)} 米/秒`
        : (speed < 0.4 ? '泊舟江面' : `泛舟游江 · ${Math.round(speed)} 米/秒`);
    } else if (tMode === 'walk') {
      this.elements['flight-state'].textContent = state.waterWalking
        ? (speed < 0.4 ? '踏水凌波 · 静立浮莲' : `踏水凌波 · ${Math.round(speed)} 米/秒`)
        : (speed < 0.4 ? '收剑驻足' : `徒步漫游 · ${Math.round(speed)} 米/秒`);
    } else {
      this.elements['flight-state'].textContent = speed < 0.6 ? '悬停' : `${Math.round(speed)} 米 / 秒`;
    }
    const overdrive = Number(state.overdriveLevel ?? 0);
    const overdriveBadge = this.elements['overdrive-badge'] ?? this.root.querySelector('.overdrive-badge');
    if (overdriveBadge) {
      overdriveBadge.hidden = overdrive < .02 || tMode !== 'flight';
      overdriveBadge.textContent = overdrive >= .98 ? '破空' : `加速 ${Math.round(overdrive * 100)}%`;
    }
    const tailwind = Number(state.tailwindTime ?? 0);
    const tailwindBadge = this.elements['tailwind-badge'];
    if (tailwindBadge) {
      tailwindBadge.hidden = tailwind <= 0.05;
      if (tailwind > 0.05) tailwindBadge.textContent = `乘风 ${Math.ceil(tailwind)}s`;
    }
    this.elements['height-value'].textContent = tMode === 'boat'
      ? '青篷仙舟 · 泛游江河'
      : (tMode === 'walk' && state.waterWalking ? '灵力御浪 · 踏水浮行' : `高度 ${Math.max(0, p.position[1]).toFixed(0)} 米`);
    const energy=clamp(p.energy??100,0,100),energyBar=this.elements['sword-energy'];
    energyBar.style.setProperty('--energy',`${energy}%`);
    energyBar.setAttribute('aria-valuenow',String(Math.round(energy)));
    energyBar.classList.toggle('is-boosting',Boolean(p.boosting));energyBar.classList.toggle('is-low',energy<20);
    this.elements['energy-value'].textContent=String(Math.round(energy));
    this.elements['energy-status'].textContent=p.boosting?'疾飞中':energy<20?'穿门补充':'Shift 疾飞';
    if(performance.now()>this.passFeedbackUntil)this.elements['pass-feedback'].classList.remove('visible');
    if (this.mode === 'playing' && this.help) this.updateHelp(p);
    if (performance.now() > this.toastUntil) this.elements.toast.classList.remove('visible');
    if (this.mapVisible) this.drawMap(state);
  }

  updateHelp(player) {
    const help = this.help;
    if (!help.origin) help.origin = [...player.position];
    let complete = false;
    if (help.step === 0) complete = player.position[1] - help.origin[1] > 2.5;
    else if (help.step === 1) complete = Math.hypot(player.position[0] - help.origin[0], player.position[2] - help.origin[2]) > 8;
    else if (help.step === 2) complete = angleDistance(player.yaw, help.yaw) > 0.25;
    if (complete) {
      this.helpSteps[help.step].classList.remove('active');
      this.helpSteps[help.step].classList.add('complete');
      help.step++;
      help.origin = [...player.position];
      help.yaw = player.yaw;
      if (help.step < 3) this.helpSteps[help.step].classList.add('active');
      else help.finishedAt = performance.now();
    }
    if (help.finishedAt && performance.now() - help.finishedAt > 1800) this.hideHelp();
  }

  updateChallenge(state,markers){
    const active=state.phase==='ready'||state.phase==='running';
    const passed=clamp(state.index,0,state.total);
    this.elements['challenge-hud'].hidden=!active;
    this.elements['crane-marker'].hidden=!active||!markers?.goalMarker;
    this.elements['bird-marker'].hidden=true;
    this.elements['challenge-start'].hidden=state.phase!=='exploring';
    this.elements['flight-result'].hidden=state.phase!=='finished';
    this.elements['challenge-progress'].textContent=`已通过 ${passed} / ${state.total} 光门`;
    const progress=this.elements['challenge-stages'];
    if(this.gateSteps.length!==state.total){
      const steps=Array.from({length:state.total},()=>{const step=document.createElement('span');step.className='gate-step';step.setAttribute('aria-hidden','true');return step;});
      progress.replaceChildren(...steps);this.gateSteps=steps;
    }
    this.elements['challenge-score'].textContent=scoreText(state.score);
    const combo=this.elements['challenge-combo'];combo.querySelector('strong').textContent=String(state.combo||0);combo.classList.toggle('is-active',state.combo>1);
    const remaining=Math.max(0,state.comboRemaining||0),countdown=this.elements['combo-countdown'];
    countdown.hidden=!active||!state.combo||remaining<=0;
    countdown.textContent=`剩余 ${remaining.toFixed(1)} 秒`;
    combo.classList.toggle('is-expiring',state.combo>0&&remaining>0&&remaining<=3);
    if(state.index<this.lastPassIndex||state.phase==='ready'){this.lastPassIndex=state.index;this.elements['pass-feedback'].classList.remove('visible');}
    if(state.lastPass&&state.index>this.lastPassIndex){
      this.lastPassIndex=state.index;
      const pass=state.lastPass;
      this.elements['pass-quality'].textContent=pass.quality||'通过';
      this.elements['pass-score'].textContent=`+${scoreText(pass.score)}`;
      const details=(pass.tags||[]).filter(tag=>tag!==pass.quality);
      if(pass.combo>1)details.push(`${pass.combo} 连击`);
      if(pass.energyReward>0)details.push(`剑气 +${Math.round(pass.energyReward)}`);
      this.elements['pass-detail'].textContent=details.join(' · ');
      const feedback=this.elements['pass-feedback'];feedback.classList.remove('visible');void feedback.offsetWidth;feedback.classList.add('visible');
      this.passFeedbackUntil=performance.now()+2400;
    }
    progress.setAttribute('aria-valuemax',String(state.total));
    progress.setAttribute('aria-valuenow',String(passed));
    progress.setAttribute('aria-valuetext',`已通过 ${passed} / ${state.total} 光门`);
    this.gateSteps.forEach((step,index)=>{
      step.classList.toggle('is-passed',index<passed);
      step.classList.toggle('is-current',active&&index===passed);
    });
    if(!active&&this.lastChallengePhase!==state.phase){this.lastChallengePhase=state.phase;this.measureHeader();}
    if(state.phase==='finished'){
      this.elements['result-gates'].textContent=`${state.total} / ${state.total} 光门通过`;
      this.elements['result-time'].textContent=formatTime(state.elapsed);
      this.elements['result-score'].textContent=scoreText(state.score);
      this.elements['result-combo'].textContent=String(state.maxCombo||0);
      this.elements['result-medal'].textContent=state.medal&&state.medal!=='完成'?`${state.medal}牌`:'完成';
      this.elements['flight-result'].dataset.medal=medalClass(state.medal);
      const record=this.records[this.selectedRouteId]||{};
      const bestTime=record.bestTime??state.best;
      this.elements['result-best'].textContent=state.newBest?'刷新本路线最快纪录':Number.isFinite(bestTime)?`本路线最快 ${formatTime(bestTime)}`:'本路线成绩已记录';
      const gold=state.medalTargets?.金;
      this.elements['result-gold'].hidden=!gold;
      if(gold){
        const timeMet=state.elapsed<=gold.time,scoreMet=state.score>=gold.score;
        this.elements['gold-time-target'].textContent=`用时 ≤ ${formatTime(gold.time)}`;
        this.elements['gold-score-target'].textContent=`得分 ≥ ${scoreText(gold.score)}`;
        this.elements['gold-time-status'].textContent=timeMet?'已达到':`超出 ${Math.max(.1,state.elapsed-gold.time).toFixed(1)} 秒`;
        this.elements['gold-score-status'].textContent=scoreMet?'已达到':`还差 ${scoreText(gold.score-state.score)} 分`;
        this.elements['gold-time-status'].classList.toggle('is-met',timeMet);
        this.elements['gold-score-status'].classList.toggle('is-met',scoreMet);
      }
      this.hideHelp();return;
    }
    if(!active)return;
    this.elements['challenge-clock'].textContent=state.phase==='ready'?'起飞计时':formatTime(state.elapsed);
    this.elements['challenge-title'].textContent=state.target.name;
    this.elements['challenge-tip'].textContent=state.index===0?(this.touchMode?'摇杆转向，右侧按钮升降，穿过淡金色光门推进':'按住 W 起飞，穿过前方淡金色光门推进'):state.target.tip;
    if(this.lastChallengePhase!==state.phase||this.lastChallengeIndex!==state.index){this.lastChallengePhase=state.phase;this.lastChallengeIndex=state.index;this.measureHeader();}
    const marker=markers?.goalMarker;
    if(!marker||!this.state)return;
    const width=innerWidth,height=innerHeight,cx=width/2,cy=height/2;
    const p=this.state.player.position,t=marker.position,dy=t[1]-p[1];
    const bearing=Math.atan2(t[0]-p[0],-(t[2]-p[2]));
    const relative=Math.atan2(Math.sin(bearing-this.state.player.yaw),Math.cos(bearing-this.state.player.yaw));
    const left=38,right=width-38,top=Math.min(this.headerBottom+34,height*.4),bottom=height-(width<700?143:116);
    const inFront=marker.inFront&&Number.isFinite(marker.x)&&Number.isFinite(marker.y);
    let rawX=(marker.x+1)*cx,rawY=(1-marker.y)*cy,x=rawX,y=rawY;
    const edge=!inFront||rawX<left||rawX>right||rawY<top||rawY>bottom;
    let direction='';
    this.elements['marker-arrow'].hidden=!edge;
    if(!inFront){
      x=relative>=0?right:left;y=clamp(cy,top,bottom);direction=`身后 · 向${relative>=0?'右':'左'}转`;
      this.elements['marker-arrow'].textContent=relative>=0?'→':'←';
    }else if(edge){
      const dx=rawX-cx,screenDy=rawY-cy;
      const tx=dx===0?Infinity:(dx>0?right-cx:left-cx)/dx;
      const ty=screenDy===0?Infinity:(screenDy>0?bottom-cy:top-cy)/screenDy;
      const scale=Math.max(0,Math.min(1,tx,ty));x=clamp(cx+dx*scale,left,right);y=clamp(cy+screenDy*scale,top,bottom);
      const octant=(Math.round(Math.atan2(screenDy,dx)/(Math.PI/4))+8)%8;
      this.elements['marker-arrow'].textContent=directionArrows[octant];direction=directionNames[octant];
    }
    const element=this.elements['crane-marker'];element.style.left=`${x}px`;element.style.top=`${y}px`;element.classList.toggle('is-edge',edge);element.classList.toggle('callout-left',x>width*.64);element.classList.toggle('callout-above',y>height*.68);
    this.elements['marker-label'].textContent=`光门 ${state.index+1} · ${Math.round(marker.distance)} 米`;
    this.elements['marker-altitude'].textContent=Math.abs(dy)<1.5?'高度相近':`${dy>0?'↑ 升高':'↓ 降低'} ${Math.round(Math.abs(dy))} 米`;
    this.elements['marker-altitude'].hidden=!edge&&Math.abs(dy)<=1.5;
    this.elements['marker-direction'].textContent=direction;
    this.elements['marker-direction'].hidden=!direction;
    const bird=markers.birdMarker;
    if(bird?.inFront){
      const bx=(bird.x+1)*cx,by=(1-bird.y)*cy;
      if(bx>24&&bx<width-24&&by>this.headerBottom+48&&by<bottom){
        const label=this.elements['bird-marker'];label.hidden=false;label.style.left=`${bx}px`;label.style.top=`${by}px`;
        label.classList.toggle('label-left',bx>width-105||(bx>105&&bx>x-80&&bx<x+160));label.classList.toggle('near-goal',Math.hypot(bx-x,by-y)<70);
      }
    }
  }

  mapPoint(x, z) {
    return [
      45 + (x - WORLD_BOUNDS.min[0]) / (WORLD_BOUNDS.max[0] - WORLD_BOUNDS.min[0]) * (this.map.width - 90),
      32 + (z - WORLD_BOUNDS.min[2]) / (WORLD_BOUNDS.max[2] - WORLD_BOUNDS.min[2]) * (this.map.height - 64),
    ];
  }

  buildMapTerrain(terrain) {
    const width = this.map.width;
    const height = this.map.height;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    const heights = new Float32Array(width * height);
    const spanX = WORLD_BOUNDS.max[0] - WORLD_BOUNDS.min[0];
    const spanZ = WORLD_BOUNDS.max[2] - WORLD_BOUNDS.min[2];
    const invInnerW = spanX / (width - 90);
    const invInnerH = spanZ / (height - 64);
    const worldX = pixel => WORLD_BOUNDS.min[0] + (pixel + 0.5 - 45) * invInnerW;
    const worldZ = pixel => WORLD_BOUNDS.min[2] + (pixel + 0.5 - 32) * invInnerH;

    // 2x 粗网格采样 + 双线性插值：将高耗时地形碰撞采样次数降低 75%，消除 97% 舆图拓印卡顿
    const step = 2;
    const gridW = Math.floor(width / step) + 2;
    const gridH = Math.floor(height / step) + 2;
    const coarse = new Float32Array(gridW * gridH);

    for (const surface of terrain) {
      if (surface.type !== 'heightfield' && surface.type !== 'mountain') continue;
      const minX = surface.type === 'heightfield' ? surface.min[0] : surface.x - surface.rx;
      const minZ = surface.type === 'heightfield' ? surface.min[2] : surface.z - surface.rz;
      const maxX = surface.type === 'heightfield' ? surface.max[0] : surface.x + surface.rx;
      const maxZ = surface.type === 'heightfield' ? surface.max[2] : surface.z + surface.rz;
      const a = this.mapPoint(minX, minZ);
      const b = this.mapPoint(maxX, maxZ);
      const gLeft = Math.max(0, Math.floor(Math.max(44, a[0]) / step));
      const gRight = Math.min(gridW - 1, Math.ceil(Math.min(width - 44, b[0]) / step));
      const gTop = Math.max(0, Math.floor(Math.max(31, a[1]) / step));
      const gBottom = Math.min(gridH - 1, Math.ceil(Math.min(height - 31, b[1]) / step));
      const isHeightfield = surface.type === 'heightfield';
      const base = surface.base || 0;
      const invPower = 1 / (surface.profilePower || 1);

      for (let gy = gTop; gy <= gBottom; gy++) {
        const z = worldZ(gy * step);
        if (z < minZ || z > maxZ) continue;
        const rowOffset = gy * gridW;
        for (let gx = gLeft; gx <= gRight; gx++) {
          const x = worldX(gx * step);
          if (x < minX || x > maxX) continue;
          let elevation;
          if (isHeightfield) {
            elevation = surface.heightAt(x, z);
          } else {
            const radius = Math.hypot((x - surface.x) / surface.rx, (z - surface.z) / surface.rz);
            elevation = radius < 1 ? base + surface.height * (1 - Math.pow(radius, invPower)) : 0;
          }
          if (!Number.isFinite(elevation)) throw new RangeError('地图地形高度必须是有限数值。');
          const cIdx = rowOffset + gx;
          if (elevation > coarse[cIdx]) coarse[cIdx] = elevation;
        }
      }
    }

    for (let row = 31; row <= height - 32; row++) {
      const gy = Math.floor(row / step);
      const fy = (row - gy * step) / step;
      const r0 = gy * gridW;
      const r1 = r0 + gridW;
      const outRow = row * width;
      for (let col = 44; col <= width - 45; col++) {
        const gx = Math.floor(col / step);
        const fx = (col - gx * step) / step;
        const h00 = coarse[r0 + gx];
        const h10 = coarse[r0 + gx + 1];
        const h01 = coarse[r1 + gx];
        const h11 = coarse[r1 + gx + 1];
        const h0 = h00 + (h10 - h00) * fx;
        const h1 = h01 + (h11 - h01) * fx;
        heights[outRow + col] = h0 + (h1 - h0) * fy;
      }
    }

    const image = ctx.createImageData(width, height);
    const data = image.data;
    const palR = [188, 163, 139, 119, 105];
    const palG = [190, 183, 174, 157, 145];
    const palB = [153, 151, 158, 164, 158];
    const levelOf = e => (e < 6 ? 0 : e < 30 ? 1 : e < 65 ? 2 : e < 100 ? 3 : 4);

    for (let row = 32; row < height - 32; row++) {
      const rowOffset = row * width;
      for (let column = 45; column < width - 45; column++) {
        const index = rowOffset + column;
        const elevation = heights[index];
        const pixel = index * 4;
        let r = 154;
        let g = 183;
        let b = 167;
        let opacity = 48;
        if (elevation > 0.05) {
          const lv = levelOf(elevation);
          r = palR[lv];
          g = palG[lv];
          b = palB[lv];
          opacity = 210;
          const nL = heights[index - 1];
          const nR = heights[index + 1];
          const nU = heights[index - width];
          const nD = heights[index + width];
          if (nL <= 0.05 || nR <= 0.05 || nU <= 0.05 || nD <= 0.05) {
            r = 119;
            g = 144;
            b = 113;
            opacity = 180;
          } else if (levelOf(nL) < lv || levelOf(nR) < lv || levelOf(nU) < lv || levelOf(nD) < lv) {
            r -= 12;
            g -= 12;
            b -= 12;
          }
        }
        data[pixel] = r;
        data[pixel + 1] = g;
        data[pixel + 2] = b;
        data[pixel + 3] = opacity;
      }
    }
    ctx.putImageData(image, 0, 0);
    // 绢本双线舆图内框与水波底纹点缀
    ctx.save();
    ctx.strokeStyle = 'rgba(138, 114, 62, 0.42)';
    ctx.lineWidth = 2;
    ctx.strokeRect(43, 30, width - 86, height - 60);
    ctx.strokeStyle = 'rgba(138, 114, 62, 0.22)';
    ctx.lineWidth = 1;
    ctx.strokeRect(39, 26, width - 78, height - 52);
    ctx.restore();
    return canvas;
  }

  layoutMapLabels() {
    const ctx = this.mapContext;
    const placed = [];

    // 先为城池城楼徽记与重镇角标预留保护区，避免任何文字压盖城池图标
    for (const place of LANDMARKS) {
      if (place.tier !== 'city' && place.tier !== 'town') continue;
      const pt = this.mapPoint(place.position[0], place.position[2]);
      const rx = place.tier === 'city' ? 20 : 11;
      const ry = place.tier === 'city' ? 17 : 11;
      placed.push({ left: pt[0] - rx, right: pt[0] + rx, top: pt[1] - ry, bottom: pt[1] + ry });
    }

    const tierRank = tier => (tier === 'city' ? 3 : tier === 'town' ? 2 : 1);
    const ordered = [...LANDMARKS].sort((a, b) => tierRank(b.tier) - tierRank(a.tier));
    const laidOutById = new Map();

    for (const place of ordered) {
      const tier = place.tier ?? 'scenic';
      const point = this.mapPoint(place.position[0], place.position[2]);
      ctx.font = tier === 'city'
        ? '700 21px "Microsoft YaHei", "PingFang SC", sans-serif'
        : tier === 'town'
          ? '600 17px "Microsoft YaHei", "PingFang SC", sans-serif'
          : '15px "Microsoft YaHei", "PingFang SC", sans-serif';
      const padX = tier === 'city' ? 34 : tier === 'town' ? 20 : 12;
      const halfH = tier === 'city' ? 16 : tier === 'town' ? 13 : 11;
      const width = ctx.measureText(place.name).width + padX;
      const choices = tier === 'city'
        ? [[0, -34], [0, 36], [-96, 0], [96, 0], [-88, -30], [88, -30], [-88, 32], [88, 32]]
        : tier === 'town'
          ? [[0, -25], [0, 26], [-78, 0], [78, 0], [-74, -22], [74, -22], [0, -44], [0, 44]]
          : [[0, -18], [0, 20], [0, -38], [0, 40], [-62, 0], [62, 0], [-66, 22], [66, 22], [-66, -22], [66, -22]];

      let best = null;
      for (const [dx, dy] of choices) {
        const x = clamp(point[0] + dx, width / 2 + 12, this.map.width - width / 2 - 12);
        const y = clamp(point[1] + dy, halfH + 8, this.map.height - halfH - 8);
        const box = { left: x - width / 2, right: x + width / 2, top: y - halfH, bottom: y + halfH };
        const overlap = placed.reduce(
          (sum, item) => sum
            + Math.max(0, Math.min(box.right, item.right) - Math.max(box.left, item.left))
            * Math.max(0, Math.min(box.bottom, item.bottom) - Math.max(box.top, item.top)),
          0,
        );
        if (!best || overlap < best.overlap) best = { x, y, width, halfH, point, box, overlap, tier };
        if (overlap === 0) break;
      }
      placed.push(best.box);
      laidOutById.set(place.id, { place, ...best });
    }

    // 按渲染层级排序：普通胜景底层 -> 重镇中层 -> 三大城池顶层
    return LANDMARKS
      .map(place => laidOutById.get(place.id))
      .sort((a, b) => tierRank(a.tier) - tierRank(b.tier));
  }

  drawRoundedBadge(ctx, cx, cy, w, h, r) {
    const x0 = cx - w / 2, y0 = cy - h / 2;
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x0 + rad, y0);
    ctx.lineTo(x0 + w - rad, y0);
    ctx.quadraticCurveTo(x0 + w, y0, x0 + w, y0 + rad);
    ctx.lineTo(x0 + w, y0 + h - rad);
    ctx.quadraticCurveTo(x0 + w, y0 + h, x0 + w - rad, y0 + h);
    ctx.lineTo(x0 + rad, y0 + h);
    ctx.quadraticCurveTo(x0, y0 + h, x0, y0 + h - rad);
    ctx.lineTo(x0, y0 + rad);
    ctx.quadraticCurveTo(x0, y0, x0 + rad, y0);
    ctx.closePath();
  }

  drawCityFortressIcon(ctx, px, py) {
    ctx.save();
    ctx.translate(px, py);

    // 金色城郭光晕，确保在青绿山水中一眼锁定三大城池
    const halo = ctx.createRadialGradient(0, 0, 3, 0, 0, 22);
    halo.addColorStop(0, 'rgba(246, 204, 102, 0.55)');
    halo.addColorStop(0.55, 'rgba(196, 62, 42, 0.24)');
    halo.addColorStop(1, 'rgba(246, 204, 102, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(0, 0, 22, 0, Math.PI * 2);
    ctx.fill();

    // 宋式重檐城门谯楼飞檐剪影（上层青黛琉璃飞檐 + 金脊吻兽）
    ctx.fillStyle = '#173b33';
    ctx.strokeStyle = '#f5d27a';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-11, -3);
    ctx.quadraticCurveTo(-6, -4.5, -5, -9.5);
    ctx.lineTo(5, -9.5);
    ctx.quadraticCurveTo(6, -4.5, 11, -3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 朱红收分城台与女墙雉堞
    ctx.fillStyle = '#a5291f';
    ctx.strokeStyle = '#f6d686';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-11.5, 9);
    ctx.lineTo(-9.8, -1.5);
    ctx.lineTo(-6.8, -1.5);
    ctx.lineTo(-6.8, -3.5);
    ctx.lineTo(-3.8, -3.5);
    ctx.lineTo(-3.8, -1.5);
    ctx.lineTo(-1.4, -1.5);
    ctx.lineTo(-1.4, -3.5);
    ctx.lineTo(1.4, -3.5);
    ctx.lineTo(1.4, -1.5);
    ctx.lineTo(3.8, -1.5);
    ctx.lineTo(3.8, -3.5);
    ctx.lineTo(6.8, -3.5);
    ctx.lineTo(6.8, -1.5);
    ctx.lineTo(9.8, -1.5);
    ctx.lineTo(11.5, 9);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 拱券城门洞
    ctx.fillStyle = '#261410';
    ctx.beginPath();
    ctx.arc(0, 9, 3.3, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#f6d686';
    ctx.lineWidth = 1.1;
    ctx.stroke();

    ctx.restore();
  }

  drawMap(state) {
    const ctx = this.mapContext;
    ctx.clearRect(0, 0, this.map.width, this.map.height);
    ctx.drawImage(this.mapBase, 0, 0);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const cityBoxes = [];

    // 1. 绘制胜景、重镇与三大城池醒目标记
    for (const item of this.mapLabels) {
      const { place, x, y, width, point, tier } = item;
      const visited = state.visited?.includes(place.id);

      if (tier === 'scenic') {
        if (Math.abs(x - point[0]) > 18 || Math.abs(y - point[1]) > 24) {
          ctx.beginPath();
          ctx.moveTo(point[0], point[1]);
          ctx.lineTo(x, y);
          ctx.strokeStyle = 'rgba(72, 107, 82, 0.30)';
          ctx.lineWidth = 1;
          ctx.stroke();
        }
        ctx.fillStyle = visited ? '#2e614c' : '#5e735b';
        ctx.beginPath();
        ctx.arc(point[0], point[1], visited ? 3.8 : 2.8, 0, Math.PI * 2);
        ctx.fill();

        ctx.font = '15px "Microsoft YaHei", "PingFang SC", sans-serif';
        ctx.strokeStyle = 'rgba(237, 229, 201, 0.92)';
        ctx.lineWidth = 4;
        ctx.lineJoin = 'round';
        ctx.strokeText(place.name, x, y);
        ctx.fillStyle = visited ? '#244d3d' : 'rgba(66, 87, 70, 0.88)';
        ctx.fillText(place.name, x, y);
      } else if (tier === 'town') {
        if (Math.hypot(x - point[0], y - point[1]) > 18) {
          ctx.beginPath();
          ctx.moveTo(point[0], point[1]);
          ctx.lineTo(x, y);
          ctx.strokeStyle = 'rgba(166, 114, 42, 0.62)';
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
        // 重镇琥珀金菱印标
        ctx.save();
        ctx.translate(point[0], point[1]);
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = visited ? '#b5671e' : '#c4832f';
        ctx.strokeStyle = '#fff3d1';
        ctx.lineWidth = 1.8;
        ctx.fillRect(-5.5, -5.5, 11, 11);
        ctx.strokeRect(-5.5, -5.5, 11, 11);
        ctx.restore();

        this.drawRoundedBadge(ctx, x, y, width, 24, 5);
        ctx.fillStyle = 'rgba(248, 239, 212, 0.95)';
        ctx.fill();
        ctx.strokeStyle = '#b07b32';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.font = '600 17px "Microsoft YaHei", "PingFang SC", sans-serif';
        ctx.fillStyle = '#573612';
        ctx.fillText(place.name, x, y + 0.5);
      } else if (tier === 'city') {
        cityBoxes.push({ x, y, w: width, h: 30, px: point[0], py: point[1] });
        if (Math.hypot(x - point[0], y - point[1]) > 20) {
          ctx.beginPath();
          ctx.moveTo(point[0], point[1]);
          ctx.lineTo(x, y);
          ctx.strokeStyle = 'rgba(168, 42, 31, 0.82)';
          ctx.lineWidth = 2.2;
          ctx.stroke();
        }
        // 城郭谯楼徽记
        this.drawCityFortressIcon(ctx, point[0], point[1]);

        // 朱砂泥金双线城池铭牌
        this.drawRoundedBadge(ctx, x, y, width, 30, 6);
        ctx.fillStyle = visited ? 'rgba(136, 28, 20, 0.96)' : 'rgba(158, 38, 28, 0.95)';
        ctx.fill();
        ctx.strokeStyle = '#f3cf78';
        ctx.lineWidth = 2.2;
        ctx.stroke();

        this.drawRoundedBadge(ctx, x, y, width - 5, 25, 4);
        ctx.strokeStyle = 'rgba(255, 243, 209, 0.45)';
        ctx.lineWidth = 1;
        ctx.stroke();

        // 左侧小金印点缀 + 醒目城名
        ctx.fillStyle = '#f7d888';
        ctx.fillRect(x - width / 2 + 8, y - 4, 8, 8);
        ctx.font = '700 20px "Microsoft YaHei", "PingFang SC", sans-serif';
        ctx.fillStyle = '#fff8e6';
        ctx.fillText(place.name, x + 6, y + 0.5);
      }
    }

    // 1.5 绘制六大「太极八卦鎏金传送阵」八角金盘太极标记
    const spinMap = (typeof performance !== 'undefined' ? performance.now() : 0) * 0.0008;
    for (const spec of TELEPORT_FORMATION_SPECS) {
      const [fx, fy] = this.mapPoint(spec.x, spec.z);
      ctx.save();
      ctx.translate(fx, fy);
      const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 15);
      glow.addColorStop(0, 'rgba(255, 226, 118, 0.90)');
      glow.addColorStop(0.55, 'rgba(228, 158, 38, 0.42)');
      glow.addColorStop(1, 'rgba(255, 208, 76, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, 15, 0, Math.PI * 2);
      ctx.fill();

      ctx.rotate(spinMap);
      ctx.strokeStyle = '#ffcf56';
      ctx.fillStyle = 'rgba(46, 31, 10, 0.90)';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(-5.4, -5.4, 10.8, 10.8);
      ctx.rotate(Math.PI * 0.25);
      ctx.fillRect(-5.4, -5.4, 10.8, 10.8);
      ctx.strokeStyle = '#fff0aa';
      ctx.strokeRect(-5.4, -5.4, 10.8, 10.8);

      // 中央迷你阴阳太极金心
      ctx.beginPath();
      ctx.arc(0, 0, 3.2, -Math.PI * 0.5, Math.PI * 0.5);
      ctx.fillStyle = '#ffe68a';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, 0, 3.2, Math.PI * 0.5, Math.PI * 1.5);
      ctx.fillStyle = '#241808';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
      ctx.strokeStyle = '#ffd25a';
      ctx.lineWidth = 0.9;
      ctx.stroke();
      ctx.restore();
    }

    // 2. 顶层绘制主角当前位置（动态双脉冲光环 + 朝向视锥扇面 + 亮青鎏金飞剑标 + 「当前位置」悬浮标牌）
    const rawP = this.mapPoint(state.player.position[0], state.player.position[2]);
    const px = clamp(rawP[0], 26, this.map.width - 26);
    const py = clamp(rawP[1], 22, this.map.height - 22);
    const nowSec = (typeof performance !== 'undefined' ? performance.now() : 0) * 0.001;

    ctx.save();
    ctx.translate(px, py);

    // 双层呼吸扩散波纹环
    for (let ring = 0; ring < 2; ring++) {
      const phase = (nowSec * 0.85 + ring * 0.5) % 1;
      const radius = 11 + phase * 28;
      const alpha = (1 - phase) * 0.72;
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, Math.PI * 2);
      ctx.strokeStyle = ring === 0
        ? `rgba(38, 238, 204, ${alpha.toFixed(3)})`
        : `rgba(255, 216, 108, ${(alpha * 0.85).toFixed(3)})`;
      ctx.lineWidth = 2.4 - phase * 1.2;
      ctx.stroke();
    }

    // 旋转绘制朝向视锥与飞剑光标
    ctx.save();
    ctx.rotate(state.player.yaw);

    const coneGrad = ctx.createRadialGradient(0, 0, 4, 0, 0, 48);
    coneGrad.addColorStop(0, 'rgba(52, 245, 212, 0.45)');
    coneGrad.addColorStop(0.65, 'rgba(52, 245, 212, 0.16)');
    coneGrad.addColorStop(1, 'rgba(52, 245, 212, 0)');
    ctx.fillStyle = coneGrad;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, 48, -Math.PI / 2 - 0.46, -Math.PI / 2 + 0.46);
    ctx.closePath();
    ctx.fill();

    // 剑心玉璧底座
    ctx.beginPath();
    ctx.arc(0, 0, 12.5, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(11, 46, 40, 0.72)';
    ctx.fill();
    ctx.strokeStyle = '#5cf7dc';
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // 高对比度青金双色剑影箭头
    ctx.beginPath();
    ctx.moveTo(0, -17);
    ctx.lineTo(9.5, 10.5);
    ctx.lineTo(0, 5);
    ctx.lineTo(-9.5, 10.5);
    ctx.closePath();
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#09241f';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.fillStyle = '#36f3d0';
    ctx.fill();
    ctx.strokeStyle = '#fff9e4';
    ctx.lineWidth = 2;
    ctx.stroke();

    // 右半剑脊鎏金高光 + 剑格金珠
    ctx.beginPath();
    ctx.moveTo(0, -15.5);
    ctx.lineTo(8, 9.2);
    ctx.lineTo(0, 4.5);
    ctx.closePath();
    ctx.fillStyle = '#ffe082';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(0, 1.5, 2.4, 0, Math.PI * 2);
    ctx.fillStyle = '#fffbe8';
    ctx.fill();

    ctx.restore();
    ctx.restore();

    // 「当前位置」高亮悬浮标牌（自动择优避开边缘与城池铭牌）
    const tagW = 92, tagH = 25;
    const tagChoices = [[68, 0], [-68, 0], [0, -34], [0, 34], [64, -28], [-64, -28]];
    let bestTag = null;
    for (const [dx, dy] of tagChoices) {
      const tx = clamp(px + dx, tagW / 2 + 10, this.map.width - tagW / 2 - 10);
      const ty = clamp(py + dy, tagH / 2 + 8, this.map.height - tagH / 2 - 8);
      const distFromPlayer = Math.hypot(tx - px, ty - py);
      let penalty = distFromPlayer < 30 ? 4000 : 0;
      for (const cb of cityBoxes) {
        const ox = Math.max(0, Math.min(tx + tagW / 2, cb.x + cb.w / 2) - Math.max(tx - tagW / 2, cb.x - cb.w / 2));
        const oy = Math.max(0, Math.min(ty + tagH / 2, cb.y + cb.h / 2) - Math.max(ty - tagH / 2, cb.y - cb.h / 2));
        penalty += ox * oy * 4;
      }
      if (!bestTag || penalty < bestTag.penalty) bestTag = { tx, ty, penalty };
      if (penalty === 0) break;
    }

    if (bestTag) {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(bestTag.tx, bestTag.ty);
      ctx.strokeStyle = 'rgba(78, 245, 214, 0.85)';
      ctx.lineWidth = 1.8;
      ctx.stroke();

      this.drawRoundedBadge(ctx, bestTag.tx, bestTag.ty, tagW, tagH, 12);
      ctx.fillStyle = 'rgba(12, 52, 45, 0.94)';
      ctx.fill();
      ctx.strokeStyle = '#56f6da';
      ctx.lineWidth = 1.9;
      ctx.stroke();

      ctx.font = '700 16px "Microsoft YaHei", "PingFang SC", sans-serif';
      ctx.fillStyle = '#eafffa';
      ctx.fillText('当前位置', bestTag.tx, bestTag.ty + 0.5);
      ctx.restore();
    }

    // 实时更新底部方位读数栏
    if (this.elements['map-player-status']) {
      const compassDirs = ['正北', '东北', '正东', '东南', '正南', '西南', '正西', '西北'];
      const normYaw = ((state.player.yaw % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      const compass = compassDirs[Math.round(normYaw / (Math.PI / 4)) % 8];
      let nearest = null;
      let nearestDist = Infinity;
      for (const place of LANDMARKS) {
        const d = Math.hypot(state.player.position[0] - place.position[0], state.player.position[2] - place.position[2]);
        if (d < nearestDist) {
          nearestDist = d;
          nearest = place;
        }
      }
      const locLabel = state.location?.name
        ?? (nearest && nearestDist < 900 ? `${nearest.name}附近` : '千里江面');
      this.elements['map-player-status'].textContent = `当前位置：${locLabel} · 朝向 ${compass}`;
    }
  }

  dispose() {
    this.events.dispose();
  }
}







































