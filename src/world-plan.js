// 全卷空间章法规划 v2：对照王希孟《千里江山图》七段开合节奏（平远入画 → 渔浦洲渚 → 群峰峡江 → 主山堂堂 → 长桥卧波 → 万顷烟波 → 归山平畴）。
// 所有水系开合度、南岸山脉纵深、半岛矶头、支流港汊与人文聚落配额均由此统一导出。
export const WORLD_DISTRICTS = [
  {
    id: 'source', name: '卷首水口', from: -9600, to: -6400,
    south: { z: 1580, count: 2, rx: 480, rz: 290, height: 215, spread: .58 },
    waterScale: 1.38, openness: .90, meander: [210, -135],
    branch: null,
    peninsulas: [[-8250, 660, 240, 150, 22], [-6950, -250, 210, 135, 28]],
    villages: 1, waterVillages: 0, fields: 1, ferries: 1,
  },
  {
    id: 'fisher', name: '江天渔村', from: -6400, to: -3200,
    south: { z: 1840, count: 3, rx: 520, rz: 300, height: 245, spread: .72 },
    waterScale: 1.18, openness: .62, meander: [145, 240],
    branch: { z: 410, half: 46, connectors: true },
    peninsulas: [[-5480, 270, 220, 140, 26], [-3990, 250, 195, 130, 30]],
    villages: 2, waterVillages: 1, fields: 2, ferries: 1,
  },
  {
    id: 'peaks', name: '千峰层叠', from: -3200, to: -800,
    south: { z: 860, count: 3, rx: 480, rz: 300, height: 305, spread: .66 },
    waterScale: .76, openness: .18, meander: [-55, -175],
    branch: null,
    peninsulas: [[-2440, 310, 175, 115, 38]],
    villages: 1, waterVillages: 0, fields: 0, ferries: 0,
  },
  {
    id: 'main', name: '主峰竞秀', from: -800, to: 1600,
    south: { z: 1560, count: 2, rx: 510, rz: 290, height: 295, spread: .58 },
    waterScale: .86, openness: .38, meander: [0, 0],
    branch: null,
    peninsulas: [[940, 320, 165, 108, 26]],
    villages: 1, waterVillages: 0, fields: 1, ferries: 1,
  },
  {
    id: 'bay', name: '江湾洲渚', from: 1600, to: 4800,
    south: { z: 1880, count: 2, rx: 490, rz: 290, height: 240, spread: .64 },
    waterScale: 1.28, openness: .72, meander: [175, -210],
    branch: { z: 430, half: 54, connectors: true },
    peninsulas: [[1940, 560, 230, 150, 34], [3380, 545, 220, 145, 31]],
    villages: 1, waterVillages: 2, fields: 2, ferries: 2,
  },
  {
    id: 'open', name: '平阔烟波', from: 4800, to: 7200,
    south: { z: 1580, count: 2, rx: 450, rz: 270, height: 195, spread: .7 },
    waterScale: 1.48, openness: .98, meander: [260, 110],
    branch: { z: 560, half: 68, connectors: true },
    peninsulas: [],
    villages: 0, waterVillages: 1, fields: 0, ferries: 1,
  },
  {
    id: 'tail', name: '卷尾人家', from: 7200, to: 9600,
    south: { z: 1740, count: 3, rx: 480, rz: 290, height: 240, spread: .6 },
    waterScale: 1.08, openness: .48, meander: [75, -195],
    branch: null,
    peninsulas: [[8180, 285, 215, 145, 28]],
    villages: 2, waterVillages: 0, fields: 2, ferries: 1,
  },
];

export function districtAt(x) {
  for (const district of WORLD_DISTRICTS) if (x >= district.from && x < district.to) return district;
  return x < WORLD_DISTRICTS[0].from ? WORLD_DISTRICTS[0] : WORLD_DISTRICTS[WORLD_DISTRICTS.length - 1];
}

export function districtSpan(district, index = 0, count = 1) {
  const inner = district.to - district.from;
  return district.from + inner * ((index + .5) / Math.max(1, count));
}

export function districtSouthRidges() {
  // 摒弃等距成对排布的椭圆山包，改为随水系源头、湖盆与峡江自然聚散的错落山脉群
  const customOffsets = [
    [-210, 140, 1.24, 1.12, 1.08], [260, -80, .82, .92, .88],
    [-140, 165, 1.18, 1.16, 1.12], [95, -95, .78, .86, .84], [240, 110, 1.06, 1.04, .98],
    [-180, -45, 1.14, 1.08, 1.10], [40, 95, .92, 1.15, .96], [210, -60, .86, .90, .90],
    [-165, 120, 1.22, 1.08, 1.06], [190, -70, .84, .94, .90],
    [-220, 155, 1.28, 1.14, 1.05], [245, 85, .94, 1.06, .92],
    [-260, 130, 1.16, .96, .94], [275, -65, .86, 1.08, .88],
    [-190, 145, 1.20, 1.10, 1.08], [65, -85, .82, .88, .86], [230, 95, 1.04, 1.02, .96],
  ];
  const ridges = [];
  let cursor = 0;
  for (const district of WORLD_DISTRICTS) {
    const spec = district.south;
    for (let index = 0; index < spec.count; index++) {
      const [dx, dz, sx, sz, sh] = customOffsets[cursor % customOffsets.length];
      cursor++;
      const rawX = districtSpan(district, index, spec.count) + dx;
      const x = Math.max(district.from + 240, Math.min(district.to - 240, rawX));
      ridges.push([
        x,
        spec.z + dz,
        spec.rx * sx,
        spec.rz * sz,
        spec.height * sh,
      ]);
    }
  }
  return ridges;
}

export function districtPeninsulas() {
  return WORLD_DISTRICTS.flatMap(district => district.peninsulas);
}

export function districtBranches() {
  return WORLD_DISTRICTS.filter(district => district.branch).map(district => ({ district, branch: district.branch }));
}

export function districtEdgeMountains() {
  const first = WORLD_DISTRICTS[0], last = WORLD_DISTRICTS[WORLD_DISTRICTS.length - 1];
  // 东西两侧海门外侧对峙门阙仙峰（将 x ≈ -9320 与 x ≈ +9320 敞开为 350m+ 宽的通江达海大水道，供大型宝船绕行往来南北水系！）
  return [
    [first.from - 180, -340, 260, 240, 235],
    [first.from - 160, 680, 280, 250, 215],
    [last.to + 180, -350, 260, 245, 245],
    [last.to + 160, 650, 280, 255, 220],
  ];
}

export function districtSouthPlain() {
  const plain = [];
  for (const district of WORLD_DISTRICTS) {
    if (district.id === 'open') {
      plain.push([districtSpan(district, 0, 1), 1380, 560, 175, 18]);
      continue;
    }
    if (district.id === 'source') {
      plain.push([districtSpan(district, 0, 2), 1180, 520, 185, 18]);
      plain.push([districtSpan(district, 1, 2), 1220, 500, 175, 16]);
      continue;
    }
    const count = Math.max(2, Math.round((district.to - district.from) / 1250));
    const baseZ = district.id === 'peaks' ? 680 : district.id === 'tail' ? 1160 : 1220;
    for (let index = 0; index < count; index++) {
      const x = districtSpan(district, index, count);
      plain.push([
        x,
        baseZ + (index % 2) * 75,
        460 + (index % 3) * 85,
        185 + (index % 2) * 45,
        16 + (index % 3) * 8,
      ]);
    }
  }
  return plain;
}

// 千里江山差异化大地貌与自然水系全卷规划（彻底摒弃等距圆角矩形块与雷同横向正弦河道！）：
// 南岸自西向东依次呈现：「双汊入江扇形三角洲」→「云梦内湖泽国（含湖心小岛与曲港）」→「南麓长岬月牙深澳」→「江南斜贯沧浪大曲江与洄水月湖」→「海门长风沙嘴半岛与东浦内湾」，相邻岸线彼此咬合过渡；
// 北山山阴自西向东依次呈现：「山阴斜川河谷」→「北麓天镜高山湖」→「朔野连山斜河平川」→「艮岳长湾海岬」。
export const ALLUVIAL_PLAINS = [
  // ================= 南岸五大异构自然地貌（连绵咬合、绝无重复） =================
  {
    // 1. 西塞双汊扇形三角洲：西南山谷发源之九曲支流向东北奔涌，至平原中腹分东西双汊注入大江，中夹芳洲三角岛
    id: 'south-source-delta', side: 'south', seed: 11,
    x: -7860, z: 1200, rx: 1740, rz: 760, baseY: 2.08, piedmontDir: 1, piedmontRise: 7.0,
    shape: {
      skewX: -0.24, taper: -0.20, spineBend: 0.14,
      lobes: [[-0.22, -0.48, 0.36, 0.34, 0.65], [0.54, 0.12, 0.36, 0.38, 0.58]],
      bays: [[-0.62, -0.52, 0.30, 0.34, 0.95], [0.06, -0.62, 0.22, 0.26, 0.72]],
    },
    water: {
      channels: [
        {
          id: 'delta-stem-west',
          points: [[-8380, 1680], [-8260, 1450], [-7820, 1180], [-8120, 860], [-8220, 480]],
          halfWidth: 58, meanderAmp: 62, bridgeAt: 0.62,
        },
        {
          id: 'delta-east-mouth',
          openUpstream: true,
          points: [[-7820, 1180], [-7460, 1040], [-7180, 790], [-6960, 460]],
          halfWidth: 50, meanderAmp: 54, bridgeAt: null,
        },
      ],
      lakes: [],
    },
    villages: [[-8560, 1120], [-7680, 830], [-7240, 1340]],
    paddies: [[-8380, 1320, 108, 68], [-7460, 1280, 116, 74]],
  },
  {
    // 2. 云梦澄湖泽国：与西侧洲陆连续相接，平原腹地怀抱不规则葫芦形内湖与湖心青螺小屿，唯东北一衣带水曲港通江
    id: 'south-cloud-lake-basin', side: 'south', seed: 29,
    x: -4680, z: 1290, rx: 2120, rz: 790, baseY: 2.16, piedmontDir: 1, piedmontRise: 7.5,
    shape: {
      skewX: 0.16, taper: 0.18, spineBend: -0.12,
      lobes: [[-0.58, 0.08, 0.38, 0.42, 0.72], [0.26, -0.42, 0.34, 0.30, 0.58]],
      bays: [[-0.34, -0.56, 0.32, 0.34, 0.92], [0.62, -0.44, 0.30, 0.36, 0.95]],
    },
    water: {
      channels: [
        {
          id: 'cloud-lake-outlet',
          openUpstream: true,
          points: [[-4580, 1260], [-4320, 1020], [-4420, 760], [-4080, 470]],
          halfWidth: 46, meanderAmp: 52, bridgeAt: 0.45,
        },
      ],
      lakes: [
        { cx: -5220, cz: 1280, rx: 465, rz: 245, angle: 0.22, island: [-5140, 1270, 92, 58] },
        { cx: -4640, cz: 1350, rx: 345, rz: 198, angle: -0.28, island: null },
      ],
    },
    villages: [[-5860, 1080], [-5180, 880], [-4780, 1660], [-3820, 1140]],
    paddies: [[-5720, 1380, 118, 76], [-4060, 1380, 122, 78], [-5380, 860, 104, 66]],
  },
  {
    // 3. 南麓长岬与月牙深澳：背倚中段南山，西探晴沙长岬入江，东抱半月形避风深澳，南山曲涧北流入澳（无横向切河）
    id: 'south-central-headland', side: 'south', seed: 47,
    x: 240, z: 1180, rx: 1780, rz: 690, baseY: 2.06, piedmontDir: 1, piedmontRise: 7.5,
    shape: {
      skewX: 0.22, taper: 0.24, spineBend: -0.18,
      lobes: [[-0.36, -0.48, 0.38, 0.36, 0.78], [0.56, 0.12, 0.36, 0.40, 0.68]],
      bays: [[0.28, -0.52, 0.36, 0.46, 1.18], [-0.66, -0.40, 0.26, 0.32, 0.88]],
    },
    water: {
      channels: [
        {
          id: 'moon-bay-brook',
          points: [[680, 1580], [880, 1340], [720, 1060], [780, 720]],
          halfWidth: 42, meanderAmp: 46, bridgeAt: 0.48,
        },
      ],
      lakes: [],
    },
    villages: [[-260, 940], [280, 1340], [1160, 1260]],
    paddies: [[-68, 1135, 104, 68], [1124, 1022, 98, 64]],
  },
  {
    // 4. 江南千里沃野·九曲沧浪大河与「锦溪州城」：与中段南麓无缝衔接的广袤沃野，东翼三角洲承载《平江图》规制水陆双棋盘「锦溪州城」(464m×388m) 直通烟波大江
    id: 'south-east-grand-plain', side: 'south', seed: 67,
    x: 3480, z: 1350, rx: 2280, rz: 790, baseY: 2.22, piedmontDir: 1, piedmontRise: 8.2,
    shape: {
      skewX: -0.18, taper: -0.22, spineBend: 0.15,
      lobes: [
        [-0.58, -0.12, 0.38, 0.42, 0.74],
        [0.12, -0.44, 0.36, 0.30, 0.62],
        [0.39, -0.52, 0.38, 0.52, 1.18], // 承托《平江图》州府规制「锦溪州城」、北关山塘及近郊村田的广袤洲陆，北接浩渺江湾！
      ],
      bays: [[0.80, -0.52, 0.20, 0.34, 0.98], [-0.32, -0.56, 0.26, 0.28, 0.82]],
    },
    water: {
      channels: [
        {
          id: 'canglang-diagonal-river',
          points: [[4480, 1740], [3920, 1660], [3520, 1310], [2840, 1220], [2360, 560]],
          halfWidth: 72, meanderAmp: 88, bridgeAt: 0.56,
        },
        {
          id: 'yanziwu-water-mouth',
          openUpstream: true,
          points: [[3520, 1310], [3580, 1220]],
          halfWidth: 36, meanderAmp: 10, bridgeAt: null,
        },
      ],
      lakes: [
        {
          cx: 3625,
          cz: 1105,
          rx: 356,
          rz: 226,
          angle: 0.18,
          island: [3636, 1066, 72, 54],
          subIslands: [
            [3506, 1104, 38, 32],
            [3754, 1094, 36, 30],
            [3548, 1184, 32, 27],
            [3724, 1018, 26, 22],
          ],
          skipAutoPavilion: true,
        },
      ],
    },
    villages: [[2120, 1080], [2880, 1580], [3960, 1340], [4480, 1520]],
    paddies: [[2540, 1360, 134, 84], [3260, 1740, 132, 82], [4120, 1460, 126, 80]],
  },
  {
    // 5. 海门长风沙嘴与东浦内湾：隔「平阔烟波」万顷海湾相望，西端渐缩为修长弯曲的长风鹤嘴半岛伸入烟波，内抱避风东浦湾与曲溪
    id: 'south-tail-plain', side: 'south', seed: 89,
    x: 7620, z: 1260, rx: 1960, rz: 740, baseY: 2.12, piedmontDir: 1, piedmontRise: 7.2,
    shape: {
      skewX: -0.28, taper: 0.36, spineBend: -0.20,
      lobes: [[-0.58, -0.40, 0.46, 0.22, 0.92], [0.42, -0.32, 0.32, 0.28, 0.56]],
      bays: [[-0.16, -0.48, 0.34, 0.42, 1.12]],
    },
    water: {
      channels: [
        {
          id: 'east-haven-creek',
          points: [[8520, 1640], [8020, 1520], [7920, 1140], [7440, 720]],
          halfWidth: 52, meanderAmp: 68, bridgeAt: 0.52,
        },
      ],
      lakes: [],
    },
    villages: [[6860, 1120], [7680, 1460], [8680, 1080]],
    paddies: [[7240, 1340, 114, 72], [8480, 1320, 118, 76]],
  },

  // ================= 大江北岸不规则山麓沙洲与岬角（依山随水，西端留出 x≈-9320 西塞通津海峡！） =================
  {
    id: 'north-source-levee', side: 'north-levee', seed: 103,
    x: -7920, z: -435, rx: 1120, rz: 285, baseY: 2.0, piedmontDir: -1, piedmontRise: 6.2,
    shape: {
      skewX: 0.26, taper: -0.26, spineBend: 0.18,
      lobes: [[-0.62, 0.0, 0.44, 0.56, 1.22], [-0.30, 0.38, 0.34, 0.32, 0.65]],
      bays: [[0.22, 0.44, 0.30, 0.36, 0.88]],
    },
    water: null,
    villages: [[-8290, -420], [-7620, -430]],
    paddies: [[-7980, -445, 92, 54]],
  },
  {
    id: 'north-open-levee', side: 'north-levee', seed: 127,
    x: 5980, z: -440, rx: 1120, rz: 265, baseY: 1.95, piedmontDir: -1, piedmontRise: 5.8,
    shape: {
      skewX: -0.24, taper: 0.34, spineBend: -0.16,
      lobes: [[0.30, 0.40, 0.36, 0.30, 0.62]],
      bays: [[-0.26, 0.44, 0.28, 0.34, 0.85]],
    },
    water: null,
    villages: [[5580, -425], [6360, -420]],
    paddies: [[5980, -435, 86, 50]],
  },

  // ================= 北山另一侧：打通 z ≈ -1230 东西贯通山阴大水道，并承载「云朔叠台山城」与特色山镇 =================
  {
    // 1. 山阴斜川谷：东端收于 x = -3800 以敞开 x = -3680「云门穿山大峡口水道」！
    id: 'north-back-west-plain', side: 'north-back', seed: 149,
    x: -5480, z: -1860, rx: 1680, rz: 565, baseY: 2.24, piedmontDir: -1, piedmontRise: 10.5,
    shape: {
      skewX: 0.22, taper: -0.22, spineBend: 0.16,
      lobes: [[-0.38, 0.38, 0.38, 0.36, 0.68], [0.46, -0.16, 0.38, 0.38, 0.66], [0.62, 0.24, 0.32, 0.34, 0.64]],
      bays: [[0.18, 0.52, 0.30, 0.36, 0.92]],
    },
    water: {
      channels: [
        {
          id: 'north-west-oblique-river',
          points: [[-5920, -2060], [-5280, -1960], [-4980, -1620], [-4280, -1295]],
          halfWidth: 58, meanderAmp: 74, bridgeAt: 0.54,
        },
      ],
      lakes: [],
    },
    villages: [[-5880, -1620], [-5120, -2020], [-4180, -1680]],
    paddies: [[-5520, -1560, 114, 72], [-4560, -1960, 116, 74]],
  },
  {
    // 2. 北麓云朔叠台高地与天镜澄潭：西翼崛起三叠磐石台地承载「云朔山城」，中腹怀抱高山明镜湖与「叠翠梯田山镇」
    id: 'north-back-gorge-basin', side: 'north-back', seed: 173,
    x: -1680, z: -1850, rx: 1820, rz: 555, baseY: 2.34, piedmontDir: -1, piedmontRise: 11.2,
    shape: {
      skewX: -0.16, taper: 0.14, spineBend: -0.12,
      lobes: [
        [-0.58, 0.48, 0.48, 0.46, 1.24], // 承托云朔三叠山城、西侧朔方神武大营与临渊宝船商埠的壮阔磐石岬台！
        [0.32, 0.38, 0.38, 0.38, 0.86],  // 承托叠翠梯田山镇的双层台地！
        [-0.52, 0.18, 0.38, 0.38, 0.78],
      ],
      bays: [[-0.12, 0.50, 0.26, 0.34, 0.86]],
    },
    water: {
      channels: [
        {
          id: 'mirror-lake-outlet',
          openUpstream: true,
          points: [[-1620, -1580], [-1460, -1430], [-1520, -1295]],
          halfWidth: 40, meanderAmp: 36, bridgeAt: 0.42,
        },
      ],
      lakes: [
        { cx: -1720, cz: -1750, rx: 425, rz: 215, angle: -0.24, island: [-1760, -1755, 82, 54] },
      ],
    },
    villages: [[-2220, -1660], [-1680, -2060], [-810, -1660]],
    paddies: [[-2190, -1935, 104, 66], [-1040, -1915, 108, 68]],
  },
  {
    // 3. 朔野连山沃畴：山北广袤田畴，清川大 S 形回环注入山阴大水道
    id: 'north-back-central-plain', side: 'north-back', seed: 197,
    x: 2480, z: -1860, rx: 2560, rz: 565, baseY: 2.22, piedmontDir: -1, piedmontRise: 10.6,
    shape: {
      skewX: -0.18, taper: 0.22, spineBend: 0.16,
      lobes: [[-0.54, 0.36, 0.38, 0.36, 0.70], [0.08, 0.44, 0.38, 0.36, 0.76], [0.44, 0.38, 0.36, 0.34, 0.66]],
      bays: [[-0.18, 0.52, 0.28, 0.34, 0.88], [0.66, 0.44, 0.26, 0.32, 0.84]],
    },
    water: {
      channels: [
        {
          id: 'north-east-diagonal-river',
          points: [[3640, -2080], [2780, -2020], [2380, -1620], [1620, -1295]],
          halfWidth: 64, meanderAmp: 82, bridgeAt: 0.52,
        },
      ],
      lakes: [],
    },
    villages: [[980, -1660], [2020, -2060], [3120, -1580], [3920, -1880]],
    paddies: [[1380, -1840, 120, 76], [2680, -1520, 124, 78], [3560, -1680, 116, 74]],
  },
  {
    // 4. 艮岳望潮海岬：东端收于 x = 9120 以敞开 x ≈ +9320「沧溟海门大水道」，高崖承载「海门望潮镇」！
    id: 'north-back-tail-plain', side: 'north-back', seed: 223,
    x: 7420, z: -1820, rx: 1700, rz: 540, baseY: 2.16, piedmontDir: -1, piedmontRise: 9.8,
    shape: {
      skewX: 0.22, taper: -0.26, spineBend: -0.16,
      lobes: [[-0.42, 0.38, 0.40, 0.36, 0.78], [0.42, 0.40, 0.40, 0.40, 0.92], [0.68, 0.36, 0.32, 0.36, 0.74]],
      bays: [[0.08, 0.48, 0.32, 0.38, 0.96]],
    },
    water: null,
    villages: [[6780, -1580], [7680, -1920], [8580, -1560]],
    paddies: [[7180, -1720, 112, 70], [8260, -1795, 106, 66]],
  },
];

// 北山山后平川以北的远黛天际群山（与北移后的山阴大平川自然相依，山脚支脉向南铺入盆谷）
export const NORTHERN_BACKDROP_RIDGES = [
  [-6680, -2490, 680, 320, 235],
  [-5180, -2560, 520, 245, 195],
  [-3980, -2420, 440, 290, 220],
  [-2880, -2480, 710, 330, 275],
  // 紧抱「云朔三叠山城」的近景三面环山主峰与东西翠微侧岭（退让西侧 -2836,-1620 朔方神武大营平缓台地，同时实现真·依崇山峻岭筑城！）
  [-2640, -1988, 415, 225, 216],
  [-3065, -1845, 235, 175, 156],
  [-2285, -1845, 255, 195, 160],
  // 天镜湖畔半岛翠峰与「叠翠梯田集」靠山秀岭（消除远景半岛光秃平坡！）
  [-1545, -1485, 245, 145, 88],
  [-1120, -1935, 355, 210, 188],
  [-1260, -2410, 460, 230, 210],
  [220, -2380, 620, 295, 225],
  [1280, -2510, 480, 240, 198],
  [2640, -2570, 720, 340, 255],
  [4280, -2460, 540, 265, 225],
  [5380, -2420, 680, 320, 295],
  [6180, -2390, 520, 275, 245],
  [7120, -2350, 640, 290, 215],
  [8120, -1905, 350, 205, 186],
  [8520, -2420, 510, 255, 230],
];
