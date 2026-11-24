// ============================================================================
// 《东京开封府城坊舆图》交互小地图 / Tab 全城舆图 + 拍照取景 (O) + 隐去界面 (U) + 《东京梦华录》风物图鉴
// - 依据真实 world.groundAt 采样生成宋刻古卷风格全城水网城郭底图（四河贯都/三重城郭/有机曲湖一眼尽览）
// - 支持点击图上任意朱印地标或任意城坊坐标一键御剑直飞！
// ============================================================================

export const BIANLIANG_CODEX_SITES = [
  {
    id: 'xuande',
    name: '宣德门 · 五凤楼',
    short: '宣德门',
    x: 0,
    z: 150,
    jump: [26, 22, 218],
    yaw: -0.36,
    pitch: -0.14,
    r: 115,
    quote: '宣德楼列五门，门皆金钉朱漆，砖石甃砌，镌刻龙凤飞云之状，莫非雕甍画栋。——《东京梦华录》',
  },
  {
    id: 'daqing',
    name: '大庆殿 · 外朝正衙',
    short: '大庆殿',
    x: 0,
    z: -18,
    jump: [24, 17, 46],
    yaw: -0.36,
    pitch: -0.10,
    r: 110,
    quote: '大庆殿九间「工」字重檐，青灰筒板瓦配青碧翠绿琉璃脊饰，三层青白石须弥座三出陛，乃大朝会正殿。',
  },
  {
    id: 'genyue',
    name: '东北艮岳 · 万岁山',
    short: '艮岳',
    x: 340,
    z: -620,
    jump: [58, 52, -432],
    yaw: -0.16,
    pitch: -0.22,
    r: 155,
    quote: '徽宗集天下奇石花木筑万岁山于宫城东北隅，号「艮岳」，大方沼、雁池环绕，飞泉怪石冠绝古今。',
  },
  {
    id: 'yanfu',
    name: '延福宫 · 景龙门复道',
    short: '延福宫',
    x: -140,
    z: -640,
    jump: [-45, 42, -520],
    yaw: -0.45,
    pitch: -0.18,
    r: 145,
    quote: '拱辰门北建延福五位、宴春阁与明池，东跨景龙门空中复道直连艮岳万岁山，乃宣和年间皇城北苑胜景。',
  },
  {
    id: 'zhouqiao',
    name: '州桥夜市 · 十里御街',
    short: '州桥',
    x: 0,
    z: 460,
    jump: [0, 15, 530],
    yaw: 0,
    pitch: -0.10,
    r: 120,
    quote: '州桥正名天汉桥，正对于大内御街，桥下汴水东流，两岸夜市直至三更，水饭、旋煎羊、白肠鲊脯香飘十里。',
  },
  {
    id: 'fanlou',
    name: '樊楼 · 景明坊正店',
    short: '樊楼',
    x: 335,
    z: -150,
    jump: [335, 26, -62],
    yaw: 0,
    pitch: -0.14,
    r: 105,
    quote: '白矾楼后改为丰乐楼，宣和间更修三层相高，五楼相向，各有飞桥栏槛明暗相通，珠帘绣额，灯烛晃耀。',
  },
  {
    id: 'jiaofangsi',
    name: '大宋教坊司 · 宣徽梨园',
    short: '教坊司',
    x: 335,
    z: -10,
    jump: [314, 24, 48],
    yaw: 0.36,
    pitch: -0.25,
    r: 82,
    quote: '宋制教坊隶宣徽院，分大曲、法曲、龟兹、鼓笛四部。梨园正殿前辟莲池水榭与霓裳露台，丝竹霓裳响彻东华门外。',
  },
  {
    id: 'washe',
    name: '桑家瓦子 · 青楼水巷',
    short: '桑家瓦子',
    x: 530,
    z: 210,
    jump: [512, 28, 378],
    yaw: 0.28,
    pitch: -0.18,
    r: 140,
    quote: '街南桑家瓦子，近北则中瓦，次里瓦，其中大小勾栏五十余座；东畔水巷画舫红灯，管弦终日不绝。',
  },
  {
    id: 'xiangguo',
    name: '大相国寺 · 万人交易',
    short: '相国寺',
    x: 265,
    z: 305,
    jump: [215, 24, 390],
    yaw: 0.48,
    pitch: -0.15,
    r: 115,
    quote: '相国寺每月五次开放万姓交易，大三门上皆是飞禽猫犬之类，珍禽奇兽无所不有；殿后资圣门前皆书籍玩好。',
  },
  {
    id: 'kaifengfu',
    name: '开封府署 · 府衙正堂',
    short: '开封府',
    x: -255,
    z: 305,
    jump: [-210, 22, 385],
    yaw: -0.52,
    pitch: -0.14,
    r: 105,
    quote: '京畿首善之府署，包拯、欧阳修、范仲淹皆曾权知开封府，鼓楼戒石森严，与东侧大相国寺隔御街相望。',
  },
  {
    id: 'rainbow',
    name: '东郊编木无柱大虹桥',
    short: '大虹桥',
    x: 1660,
    z: 1060,
    jump: [1602, 22, 1118],
    yaw: 0.78,
    pitch: -0.16,
    r: 155,
    quote: '自东水门外七里曰虹桥，其桥无柱，皆以巨木虚架，饰以丹艧，宛如飞虹；桥上彩伞商摊林立，桥下漕船倒桅而过。',
  },
  {
    id: 'irontower',
    name: '开宝寺十三层琉璃铁塔',
    short: '开宝铁塔',
    x: 620,
    z: -1040,
    jump: [540, 56, -910],
    yaw: 0.55,
    pitch: -0.10,
    r: 165,
    quote: '北宋皇祐元年建，十三层八角楼阁式塔，通体以褐紫铁色琉璃砖砌成，高耸入云，东畔荷湾连五丈河，号「天下第一塔」。',
  },
  {
    id: 'jinming',
    name: '西郊金明池 · 水军演武',
    short: '金明池',
    x: -1710,
    z: 385,
    jump: [-1495, 52, 515],
    yaw: -0.98,
    pitch: -0.22,
    r: 230,
    quote: '新郑门外道北金明池，神卫虎翼水军习战之所。仙桥横跨水心五殿，北岸奥屋藏龙舟，每春三月天子临宝津楼观水戏争标。',
  },
  {
    id: 'qionglin',
    name: '西郊琼林苑 · 闻喜御宴',
    short: '琼林苑',
    x: -1690,
    z: 700,
    jump: [-1520, 42, 740],
    yaw: -1.32,
    pitch: -0.18,
    r: 165,
    quote: '新郑门外道南琼林苑，与金明池南北相对，每科进士及第，天子赐「闻喜宴」于此，柳荫曲水，花木扶疏。',
  },
  {
    id: 'fanta',
    name: '天清寺繁塔 · 东南蔡河',
    short: '繁塔',
    x: 645,
    z: 1310,
    jump: [525, 38, 1410],
    yaw: 0.83,
    pitch: -0.20,
    r: 145,
    quote: '建于东南外城古繁台之上，六角九层佛砖宝塔，紧依蔡河惠民河漕运，周边可见外城贫民茅舍与农圃菜园。',
  },
  {
    id: 'zhuque',
    name: '内城正南 · 朱雀门',
    short: '朱雀门',
    x: 0,
    z: 740,
    jump: [22, 16, 808],
    yaw: -0.28,
    pitch: -0.08,
    r: 105,
    quote: '内城南薰正脉之朱雀门，三门洞砖券圆弧拱门，双御沟穿门南流，入夜中门闭合而东西夜市偏门仍微启通商。',
  },
  {
    id: 'nanxun',
    name: '外城正南 · 南薰门瓮城',
    short: '南薰门',
    x: 0,
    z: 1520,
    jump: [28, 15, 1612],
    yaw: -0.30,
    pitch: -0.06,
    r: 130,
    quote: '外城四大御路正门之首，筑长方形直门两重砖券圆弧大瓮城，城外护龙河阔六十余步，绿堤垂柳甲士昼夜严守。',
  },
];

export function createBianliangUIKit({
  appEl,
  world,
  camera,
  renderer,
  scene,
  onTeleport,
  onShowToast,
  onPauseChange,
}) {
  const storageKey = 'bianliang-codex-v1';
  const discovered = new Set();
  try {
    const saved = JSON.parse(window.localStorage.getItem(storageKey) || '[]');
    if (Array.isArray(saved)) saved.forEach(id => discovered.add(id));
  } catch {}
  const saveDiscovered = () => {
    try {
      window.localStorage.setItem(storageKey, JSON.stringify([...discovered]));
    } catch {}
  };

  // 注入舆图、拍照模式与隐藏 UI 专用样式
  const kitStyle = document.createElement('style');
  kitStyle.textContent = `
    body.bl-ui-hidden .bl-hud,
    body.bl-ui-hidden .webgpu-badge { opacity: 0 !important; pointer-events: none !important; }
    .bl-restore-ui-pill {
      position: fixed; bottom: 16px; right: 16px; z-index: 55;
      background: rgba(24, 20, 16, 0.72); color: #f4e2b8;
      border: 1px solid rgba(226, 184, 92, 0.55); border-radius: 999px;
      padding: 6px 14px; font-size: 12px; cursor: pointer; font-family: inherit;
      display: none; backdrop-filter: blur(6px);
    }
    body.bl-ui-hidden .bl-restore-ui-pill { display: inline-flex; }

    /* 宋刻《东京城坊舆图》与风物图鉴面板 */
    .bl-map-overlay {
      position: fixed; inset: 0; z-index: 48;
      background: rgba(14, 12, 10, 0.64);
      backdrop-filter: blur(7px);
      display: none; align-items: center; justify-content: center; padding: 16px;
    }
    .bl-map-overlay.open { display: flex; }
    .bl-map-shell {
      width: min(980px, 95vw); max-height: 90vh;
      background: linear-gradient(180deg, #f3e8ce, #e4d3ae);
      border: 2px solid #8c6430; border-radius: 14px;
      box-shadow: 0 24px 64px rgba(0, 0, 0, 0.55), inset 0 0 0 1px rgba(176, 134, 62, 0.35);
      color: #2b2016; display: flex; flex-direction: column; overflow: hidden;
    }
    .bl-map-head {
      display: flex; align-items: center; justify-content: space-between; gap: 12px;
      padding: 12px 18px; border-bottom: 1px solid rgba(124, 88, 40, 0.30);
      background: rgba(146, 46, 34, 0.08);
    }
    .bl-map-head h2 { font-size: 20px; letter-spacing: 4px; color: #7c2218; margin: 0; }
    .bl-map-head small { font-size: 12px; color: #5b452d; letter-spacing: 0.5px; }
    .bl-map-close {
      background: #8a2b20; color: #fff5dc; border: 1px solid #c99a42;
      border-radius: 8px; padding: 5px 12px; font-size: 13px; cursor: pointer; font-family: inherit;
    }
    .bl-map-body {
      display: grid; grid-template-columns: minmax(300px, 1.15fr) minmax(260px, 0.85fr);
      gap: 14px; padding: 14px 16px; overflow: hidden; flex: 1;
    }
    @media (max-width: 760px) {
      .bl-map-body { grid-template-columns: 1fr; overflow-y: auto; }
    }
    .bl-map-canvas-wrap {
      position: relative; display: flex; flex-direction: column; align-items: center; justify-content: center;
      background: #e9d9b6; border: 1.5px solid rgba(118, 84, 40, 0.45); border-radius: 10px;
      overflow: hidden; aspect-ratio: 1 / 1; max-height: 68vh; width: 100%;
    }
    .bl-map-canvas { width: 100%; height: 100%; display: block; cursor: crosshair; }
    .bl-map-legend {
      position: absolute; left: 8px; bottom: 8px;
      background: rgba(34, 24, 18, 0.78); color: #f6e7c4;
      padding: 4px 10px; border-radius: 6px; font-size: 11px; pointer-events: none;
    }
    .bl-codex-pane {
      display: flex; flex-direction: column; gap: 8px; overflow-y: auto; max-height: 68vh; padding-right: 4px;
    }
    .bl-codex-summary {
      font-size: 13px; font-weight: 700; color: #7c2218;
      display: flex; justify-content: space-between; align-items: center;
      padding-bottom: 6px; border-bottom: 1px dashed rgba(124, 88, 40, 0.35);
    }
    .bl-codex-item {
      background: rgba(255, 250, 238, 0.72); border: 1px solid rgba(132, 96, 48, 0.30);
      border-radius: 8px; padding: 8px 10px; cursor: pointer; text-align: left; font-family: inherit;
      transition: all 0.14s ease;
    }
    .bl-codex-item:hover { background: #fffbf0; border-color: #9e2f24; transform: translateX(2px); }
    .bl-codex-item.found { border-left: 3.5px solid #9e2f24; }
    .bl-codex-title { display: flex; justify-content: space-between; align-items: center; font-size: 13.5px; font-weight: 700; color: #2f2014; }
    .bl-codex-badge {
      font-size: 10.5px; padding: 1px 6px; border-radius: 4px;
      background: rgba(138, 43, 32, 0.12); color: #8a2b20;
    }
    .bl-codex-item.found .bl-codex-badge { background: #8a2b20; color: #fff6e0; }
    .bl-codex-quote { font-size: 11.5px; line-height: 1.48; color: #52402d; margin-top: 4px; }

    /* 拍照取景模式 (O 键) */
    .bl-photo-grid {
      position: fixed; inset: 0; z-index: 36; pointer-events: none; display: none;
    }
    .bl-photo-grid.open { display: block; }
    .bl-photo-grid::before, .bl-photo-grid::after {
      content: ''; position: absolute; inset: 0;
    }
    .bl-photo-grid::before {
      background:
        linear-gradient(to right, transparent 33.2%, rgba(255, 240, 198, 0.34) 33.3%, transparent 33.5%,
          transparent 66.5%, rgba(255, 240, 198, 0.34) 66.6%, transparent 66.8%);
    }
    .bl-photo-grid::after {
      background:
        linear-gradient(to bottom, transparent 33.2%, rgba(255, 240, 198, 0.34) 33.3%, transparent 33.5%,
          transparent 66.5%, rgba(255, 240, 198, 0.34) 66.6%, transparent 66.8%);
    }
    .bl-photo-bar {
      position: fixed; bottom: 20px; left: 50%; transform: translateX(-50%); z-index: 52;
      background: rgba(24, 20, 16, 0.86); border: 1px solid rgba(230, 188, 94, 0.62);
      border-radius: 12px; padding: 10px 14px; color: #f6e7c6;
      display: none; flex-wrap: wrap; align-items: center; gap: 8px;
      backdrop-filter: blur(8px); box-shadow: 0 12px 32px rgba(0, 0, 0, 0.48);
    }
    .bl-photo-bar.open { display: flex; }
    .bl-photo-bar label { font-size: 12px; display: inline-flex; align-items: center; gap: 5px; }
    .bl-photo-bar input[type="range"] { width: 88px; accent-color: #d9a03c; }
    .bl-photo-btn {
      background: rgba(46, 36, 28, 0.88); color: #f6e7c6;
      border: 1px solid rgba(224, 182, 92, 0.45); border-radius: 7px;
      padding: 5px 10px; font-size: 12px; cursor: pointer; font-family: inherit;
    }
    .bl-photo-btn:hover, .bl-photo-btn.active { background: #8e2c22; border-color: #f6d57a; color: #fff8e6; }
  `;
  document.head.appendChild(kitStyle);

  // 1) 恢复 UI 按钮
  const restoreBtn = document.createElement('button');
  restoreBtn.className = 'bl-restore-ui-pill';
  restoreBtn.textContent = '显示界面 (U)';
  appEl.appendChild(restoreBtn);

  // 2) 宋刻《东京城坊舆图》与风物图鉴覆层
  const mapOverlay = document.createElement('div');
  mapOverlay.className = 'bl-map-overlay';
  mapOverlay.innerHTML = `
    <div class="bl-map-shell">
      <div class="bl-map-head">
        <div>
          <h2>东京开封府城坊舆图 · 梦华风物志</h2>
          <small>点击图上任意朱印地标或城内坐标，立即御剑直飞（Tab / Esc 关闭）</small>
        </div>
        <button type="button" class="bl-map-close" id="bl-map-close-btn">合卷返回</button>
      </div>
      <div class="bl-map-body">
        <div class="bl-map-canvas-wrap">
          <canvas class="bl-map-canvas" id="bl-map-canvas" width="600" height="600"></canvas>
          <div class="bl-map-legend">北 ↑ · 点击任意朱印或水岸即刻传送 · 红箭为当前剑影方位</div>
        </div>
        <div class="bl-codex-pane" id="bl-codex-pane"></div>
      </div>
    </div>
  `;
  appEl.appendChild(mapOverlay);

  const mapCanvas = mapOverlay.querySelector('#bl-map-canvas');
  const mapCtx = mapCanvas.getContext('2d');
  const codexPane = mapOverlay.querySelector('#bl-codex-pane');

  // 3) 拍照取景模式 (O)
  const photoGridEl = document.createElement('div');
  photoGridEl.className = 'bl-photo-grid';
  appEl.appendChild(photoGridEl);

  const photoBarEl = document.createElement('div');
  photoBarEl.className = 'bl-photo-bar';
  photoBarEl.innerHTML = `
    <strong style="font-size:13px;color:#f6d57a;letter-spacing:2px;">画卷取景</strong>
    <button type="button" class="bl-photo-btn active" data-filter="clear">清明本色</button>
    <button type="button" class="bl-photo-btn" data-filter="warm">宣纸暖韵</button>
    <button type="button" class="bl-photo-btn" data-filter="ink">青绿烟岚</button>
    <button type="button" class="bl-photo-btn" data-filter="gold">金宵画意</button>
    <label>焦距 <input type="range" id="bl-photo-fov" min="36" max="84" value="60" /></label>
    <button type="button" class="bl-photo-btn active" id="bl-photo-grid-btn">九宫格</button>
    <button type="button" class="bl-photo-btn" id="bl-photo-save-btn" style="background:#8a2b20;border-color:#f6d57a;">存为画幅 (PNG)</button>
    <button type="button" class="bl-photo-btn" id="bl-photo-exit-btn">退出取景 (O)</button>
  `;
  appEl.appendChild(photoBarEl);

  const MAP_WORLD_HALF = 2150;
  const worldToCanvas = (wx, wz, size) => [
    ((wx + MAP_WORLD_HALF) / (MAP_WORLD_HALF * 2)) * size,
    ((wz + MAP_WORLD_HALF) / (MAP_WORLD_HALF * 2)) * size,
  ];
  const canvasToWorld = (cx, cy, size) => [
    (cx / size) * (MAP_WORLD_HALF * 2) - MAP_WORLD_HALF,
    (cy / size) * (MAP_WORLD_HALF * 2) - MAP_WORLD_HALF,
  ];

  // 懒加载烘焙高精宋刻古卷底图（仅首次开图耗时 ~20ms，之后零开销重绘！）
  let bakedBaseCanvas = null;
  function ensureBakedBaseMap() {
    if (bakedBaseCanvas) return bakedBaseCanvas;
    const sz = 600;
    const off = document.createElement('canvas');
    off.width = sz;
    off.height = sz;
    const ctx = off.getContext('2d');
    const img = ctx.createImageData(sz, sz);
    const d = img.data;
    const gAt = world.groundAt;

    for (let py = 0; py < sz; py++) {
      const wz = (py / sz) * (MAP_WORLD_HALF * 2) - MAP_WORLD_HALF;
      for (let px = 0; px < sz; px++) {
        const wx = (px / sz) * (MAP_WORLD_HALF * 2) - MAP_WORLD_HALF;
        const idx = (py * sz + px) * 4;
        const inWater = gAt.isWater(wx, wz, 0) || gAt.isInUrbanCreek?.(wx, wz, 0) || gAt.isInPalaceCanal?.(wx, wz, 0);
        if (inWater) {
          d[idx] = 74; d[idx + 1] = 148; d[idx + 2] = 152; d[idx + 3] = 255;
        } else if (wx >= -340 && wx <= 230 && wz >= -540 && wz <= 150) {
          // 宫城暖玉底
          d[idx] = 232; d[idx + 1] = 216; d[idx + 2] = 180; d[idx + 3] = 255;
        } else if (wx >= 155 && wx <= 425 && wz >= -726 && wz <= -420) {
          // 艮岳翠山
          d[idx] = 122; d[idx + 1] = 160; d[idx + 2] = 124; d[idx + 3] = 255;
        } else if (Math.abs(wx) <= 820 && Math.abs(wz) <= 740) {
          // 内城宣纸金
          d[idx] = 236; d[idx + 1] = 224; d[idx + 2] = 194; d[idx + 3] = 255;
        } else if (Math.abs(wx) <= 1400 && Math.abs(wz) <= 1520) {
          // 外城淡绢
          d[idx] = 226; d[idx + 1] = 213; d[idx + 2] = 180; d[idx + 3] = 255;
        } else {
          // 城郊青绿田野
          d[idx] = 192; d[idx + 1] = 204; d[idx + 2] = 162; d[idx + 3] = 255;
        }
      }
    }
    ctx.putImageData(img, 0, 0);

    // 绘制三重城墙墨线
    const strokeRectWorld = (x0, z0, x1, z1, lw, color) => {
      const [ax, ay] = worldToCanvas(x0, z0, sz);
      const [bx, by] = worldToCanvas(x1, z1, sz);
      ctx.strokeStyle = color;
      ctx.lineWidth = lw;
      ctx.strokeRect(ax, ay, bx - ax, by - ay);
    };
    strokeRectWorld(-1400, -1520, 1400, 1520, 3.0, '#4c3e2e');
    strokeRectWorld(-820, -740, 820, 740, 2.5, '#5e4934');
    strokeRectWorld(-340, -540, 230, 150, 2.4, '#8a2b20');

    // 绘制御街中轴朱线与四河墨字注记
    const [ox0, oz0] = worldToCanvas(0, 150, sz);
    const [ox1, oz1] = worldToCanvas(0, 1520, sz);
    ctx.strokeStyle = 'rgba(156, 52, 36, 0.55)';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(ox0, oz0);
    ctx.lineTo(ox1, oz1);
    ctx.stroke();

    ctx.font = 'bold 13px "STKaiti","KaiTi","Microsoft YaHei",serif';
    ctx.fillStyle = '#1b5058';
    ctx.textAlign = 'center';
    const riverLabels = [
      ['汴 河', 1100, 720],
      ['蔡 河', -660, 1740],
      ['五 丈 河', -520, -1290],
      ['金 水 河', -1760, -1100],
      ['护 龙 河', 1480, -260],
    ];
    for (const [txt, rx, rz] of riverLabels) {
      const [cx, cy] = worldToCanvas(rx, rz, sz);
      ctx.fillText(txt, cx, cy);
    }

    bakedBaseCanvas = off;
    return off;
  }

  let mapOpen = false;
  let photoOpen = false;
  let uiHidden = false;
  let gridVisible = true;
  let savedCanvasFilter = '';
  let savedFov = 62;

  function renderCodexList() {
    codexPane.innerHTML = `
      <div class="bl-codex-summary">
        <span>《东京梦华录》风物图鉴</span>
        <span>已寻访 ${discovered.size} / ${BIANLIANG_CODEX_SITES.length}</span>
      </div>
    `;
    for (const site of BIANLIANG_CODEX_SITES) {
      const isFound = discovered.has(site.id);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `bl-codex-item${isFound ? ' found' : ''}`;
      btn.innerHTML = `
        <div class="bl-codex-title">
          <span>${site.name}</span>
          <span class="bl-codex-badge">${isFound ? '已游历 · 直飞' : '点击直飞'}</span>
        </div>
        <div class="bl-codex-quote">${site.quote}</div>
      `;
      btn.addEventListener('click', () => {
        setMapOpen(false);
        onTeleport(site.jump, site.yaw, site.name, site.pitch);
      });
      codexPane.appendChild(btn);
    }
  }

  function redrawMap(player) {
    if (!mapOpen) return;
    const base = ensureBakedBaseMap();
    const sz = mapCanvas.width;
    mapCtx.clearRect(0, 0, sz, sz);
    mapCtx.drawImage(base, 0, 0, sz, sz);

    // 绘制 16 枚可点击朱印地标
    mapCtx.font = 'bold 11.5px "STKaiti","KaiTi","Microsoft YaHei",serif';
    mapCtx.textAlign = 'center';
    for (const site of BIANLIANG_CODEX_SITES) {
      const [sx, sy] = worldToCanvas(site.x, site.z, sz);
      const isFound = discovered.has(site.id);
      mapCtx.beginPath();
      mapCtx.arc(sx, sy, isFound ? 5.6 : 4.5, 0, Math.PI * 2);
      mapCtx.fillStyle = isFound ? '#b8291e' : '#7b5a34';
      mapCtx.fill();
      mapCtx.lineWidth = 1.6;
      mapCtx.strokeStyle = '#fff5dc';
      mapCtx.stroke();

      mapCtx.fillStyle = 'rgba(250, 241, 218, 0.88)';
      const w = site.short.length * 11 + 8;
      mapCtx.fillRect(sx - w * 0.5, sy - 20, w, 14);
      mapCtx.fillStyle = isFound ? '#7c1c14' : '#3a2b1c';
      mapCtx.fillText(site.short, sx, sy - 9);
    }

    // 绘制实时玩家剑影方位
    if (player?.position) {
      const [px, py] = worldToCanvas(player.position[0], player.position[2], sz);
      const yaw = player.yaw || 0;
      mapCtx.save();
      mapCtx.translate(px, py);
      mapCtx.rotate(yaw);
      mapCtx.beginPath();
      mapCtx.moveTo(0, -11);
      mapCtx.lineTo(7, 8);
      mapCtx.lineTo(0, 4);
      mapCtx.lineTo(-7, 8);
      mapCtx.closePath();
      mapCtx.fillStyle = '#e63322';
      mapCtx.fill();
      mapCtx.lineWidth = 1.8;
      mapCtx.strokeStyle = '#ffec9c';
      mapCtx.stroke();
      mapCtx.restore();
    }
  }

  function setMapOpen(next, player = null) {
    mapOpen = Boolean(next);
    mapOverlay.classList.toggle('open', mapOpen);
    if (mapOpen) {
      if (photoOpen) setPhotoOpen(false);
      renderCodexList();
      redrawMap(player);
      onPauseChange?.(true);
    } else {
      onPauseChange?.(false);
    }
  }

  mapCanvas.addEventListener('click', e => {
    const rect = mapCanvas.getBoundingClientRect();
    const cx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * mapCanvas.width;
    const cy = ((e.clientY - rect.top) / Math.max(1, rect.height)) * mapCanvas.height;
    // 先检测是否点中 16 枚朱印地标
    let bestSite = null;
    let bestDist = 18;
    for (const site of BIANLIANG_CODEX_SITES) {
      const [sx, sy] = worldToCanvas(site.x, site.z, mapCanvas.width);
      const d = Math.hypot(cx - sx, cy - sy);
      if (d < bestDist) {
        bestDist = d;
        bestSite = site;
      }
    }
    setMapOpen(false);
    if (bestSite) {
      onTeleport(bestSite.jump, bestSite.yaw, bestSite.name, bestSite.pitch);
    } else {
      const [wx, wz] = canvasToWorld(cx, cy, mapCanvas.width);
      const gy = Math.max(2.6, world.groundAt(wx, wz));
      onTeleport([wx, gy + 38, wz], 0, `舆图点选 (${Math.round(wx)}, ${Math.round(wz)})`, -0.22);
    }
  });
  mapOverlay.querySelector('#bl-map-close-btn').addEventListener('click', () => setMapOpen(false));

  // 拍照取景控制
  const FILTER_CSS = {
    clear: '',
    warm: 'sepia(0.24) saturate(1.12) contrast(1.04) brightness(1.03)',
    ink: 'contrast(1.10) saturate(0.76) hue-rotate(-6deg) brightness(1.02)',
    gold: 'sepia(0.18) saturate(1.28) contrast(1.08)',
  };
  function applyPhotoFilter(key) {
    renderer.domElement.style.filter = FILTER_CSS[key] || '';
    photoBarEl.querySelectorAll('[data-filter]').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.filter === key);
    });
  }
  function setPhotoOpen(next) {
    photoOpen = Boolean(next);
    photoBarEl.classList.toggle('open', photoOpen);
    photoGridEl.classList.toggle('open', photoOpen && gridVisible);
    document.body.classList.toggle('bl-ui-hidden', photoOpen || uiHidden);
    if (photoOpen) {
      if (mapOpen) setMapOpen(false);
      savedCanvasFilter = renderer.domElement.style.filter || '';
      savedFov = camera.fov;
      const fovInput = photoBarEl.querySelector('#bl-photo-fov');
      if (fovInput) fovInput.value = String(Math.round(camera.fov));
      onPauseChange?.(true);
      onShowToast?.('已进入画卷取景模式 · 可调滤镜焦距并存图', 2.4);
    } else {
      renderer.domElement.style.filter = savedCanvasFilter;
      camera.fov = savedFov;
      camera.updateProjectionMatrix();
      onPauseChange?.(false);
    }
  }
  photoBarEl.querySelectorAll('[data-filter]').forEach(btn => {
    btn.addEventListener('click', () => applyPhotoFilter(btn.dataset.filter));
  });
  photoBarEl.querySelector('#bl-photo-fov').addEventListener('input', e => {
    camera.fov = Number(e.target.value) || 60;
    camera.updateProjectionMatrix();
  });
  photoBarEl.querySelector('#bl-photo-grid-btn').addEventListener('click', e => {
    gridVisible = !gridVisible;
    e.currentTarget.classList.toggle('active', gridVisible);
    photoGridEl.classList.toggle('open', photoOpen && gridVisible);
  });
  photoBarEl.querySelector('#bl-photo-exit-btn').addEventListener('click', () => setPhotoOpen(false));
  photoBarEl.querySelector('#bl-photo-save-btn').addEventListener('click', () => {
    try {
      const link = document.createElement('a');
      link.download = `bianliang-${Date.now()}.png`;
      link.href = renderer.domElement.toDataURL('image/png');
      link.click();
      onShowToast?.('画幅已保存为 PNG！', 2.2);
    } catch {
      onShowToast?.('当前浏览器限制直接导出画布，请使用系统截图', 2.6);
    }
  });

  function toggleUIHidden(force = null) {
    uiHidden = force === null ? !uiHidden : Boolean(force);
    document.body.classList.toggle('bl-ui-hidden', uiHidden || photoOpen);
  }
  restoreBtn.addEventListener('click', () => toggleUIHidden(false));

  // 自动寻访解锁《东京梦华录》地标风物笺
  function checkDiscovery(px, pz) {
    for (let i = 0; i < BIANLIANG_CODEX_SITES.length; i++) {
      const site = BIANLIANG_CODEX_SITES[i];
      if (discovered.has(site.id)) continue;
      if (Math.hypot(px - site.x, pz - site.z) <= site.r) {
        discovered.add(site.id);
        saveDiscovered();
        onShowToast?.(`【梦华风物志 ${discovered.size}/${BIANLIANG_CODEX_SITES.length}】已游历「${site.name}」`, 4.2);
        return site;
      }
    }
    return null;
  }

  return {
    get isMapOpen() { return mapOpen; },
    get isPhotoOpen() { return photoOpen; },
    get isUIHidden() { return uiHidden; },
    get discoveredCount() { return discovered.size; },
    setMapOpen,
    toggleMap(player) { setMapOpen(!mapOpen, player); },
    setPhotoOpen,
    togglePhoto() { setPhotoOpen(!photoOpen); },
    toggleUIHidden,
    redrawMap,
    checkDiscovery,
  };
}
