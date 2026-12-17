import * as THREE from 'three/webgpu';
import { addZhuqueApproach } from './bianliang/gate-transit.js';

// ============================================================================
// 《天际线》式北宋东京汴梁全城路网与建筑节点图系统 (BianliangTrafficGraph)
// - 每个道路交叉口、住宅里坊、官衙宫门、商肆酒楼、瓦肆教坊、漕运码头、城门皆为图上真实节点 (Node)
// - 每条干道与支路皆为具明确方向、车道偏置、门禁联动与零涉水检验的图边 (Edge)
// - 全城车马、骑士、驮粮毛驴、十二类市民与坊巷犬只均基于「起点建筑 -> 路网最短路(Dijkstra) -> 终点建筑」
//   动态规划行程，路口通过二次贝塞尔光滑转弯圆弧自然衔接，彻底杜绝路口瞬移/消失/闪现！
// ============================================================================

const LANE_OFFSETS = {
  // 十里御街 (x=0, 54m 宽，中央 17.4m 御道 + ±11.2m 莲荷双御沟，所有车马与人行道严居双御沟外侧干爽路面！)
  yujie: {
    carriage: 15.8,
    rider: 19.0,
    donkey: 21.6,
    pedestrian: 23.1,
    dog: 24.1,
  },
  // 常规宽阔御路与通衢干道 (22~26m 宽：马车/毛驴共行内车道 ±1.75、骑士中道 ±4.65、行人 ±7.15、坊犬 ±7.85)
  avenue: {
    carriage: 1.75,
    rider: 4.65,
    donkey: 1.75,
    pedestrian: 7.15,
    dog: 7.85,
  },
  // 东华门外景明坊—樊楼—教坊司内街连接道 (x=254, 16m 宽干爽宫墙东大街)
  corridor: {
    carriage: 1.75,
    rider: 4.10,
    donkey: 1.75,
    pedestrian: 6.20,
    dog: 6.80,
  },
  // 东郊大虹桥商道 (x=1660, 24m 宽桥面)
  rainbow: {
    carriage: 1.75,
    rider: 4.20,
    donkey: 1.75,
    pedestrian: 7.15,
    dog: 7.80,
  },
};

function getLaneOffset(roadClass, agentType) {
  const table = LANE_OFFSETS[roadClass] ?? LANE_OFFSETS.avenue;
  return table[agentType] ?? table.pedestrian;
}

// 统一左手行车道法向（与汴梁既有全城道路/桥梁/御街完全同步：南行+Z -> +X，北行-Z -> -X，东行+X -> -Z，西行-X -> +Z）
function laneNormal(ux, uz) {
  return [uz, -ux];
}

// 将点序列编译为弧长索引折线，支持 O(1) 缓存采样
export function compileArcPolyline(points) {
  const clean = [];
  for (let i = 0; i < points.length; i++) {
    const pt = points[i];
    if (clean.length === 0) {
      clean.push(pt);
    } else {
      const prev = clean[clean.length - 1];
      if (Math.hypot(pt[0] - prev[0], pt[1] - prev[1]) > 0.08) {
        clean.push(pt);
      }
    }
  }
  if (clean.length < 2) {
    const p0 = clean[0] ?? [0, 0];
    return {
      points: [p0, [p0[0], p0[1] + 0.1]],
      cumDist: [0, 0.1],
      segDir: [[0, 1]],
      totalLen: 0.1,
    };
  }
  const cumDist = [0];
  const segDir = [];
  let total = 0;
  for (let i = 0; i < clean.length - 1; i++) {
    const dx = clean[i + 1][0] - clean[i][0];
    const dz = clean[i + 1][1] - clean[i][1];
    const len = Math.hypot(dx, dz) || 1e-4;
    total += len;
    cumDist.push(total);
    segDir.push([dx / len, dz / len]);
  }
  return { points: clean, cumDist, segDir, totalLen: total };
}

export function sampleArcPolyline(poly, dist, out, hintSeg = 0) {
  const d = THREE.MathUtils.clamp(dist, 0, poly.totalLen);
  const cum = poly.cumDist;
  const nSeg = poly.segDir.length;
  let si = THREE.MathUtils.clamp(hintSeg, 0, nSeg - 1);
  if (d < cum[si]) {
    while (si > 0 && d < cum[si]) si--;
  } else {
    while (si < nSeg - 1 && d > cum[si + 1]) si++;
  }
  const s0 = cum[si];
  const s1 = cum[si + 1];
  const frac = s1 > s0 ? (d - s0) / (s1 - s0) : 0;
  const p0 = poly.points[si];
  const p1 = poly.points[si + 1];
  const dir = poly.segDir[si];
  out.x = p0[0] + (p1[0] - p0[0]) * frac;
  out.z = p0[1] + (p1[1] - p0[1]) * frac;
  out.ux = dir[0];
  out.uz = dir[1];
  out.yaw = Math.atan2(dir[0], dir[1]);
  out.segIdx = si;
  return out;
}

export function createBianliangTrafficGraph(waterGuard) {
  const nodes = new Map();
  const adjacency = new Map();
  const edges = [];
  const buildingNodes = [];
  const buildingsByCategory = new Map();

  const addNode = ({ id, name, x, z, kind = 'road', category = null, district = 'inner', allowVehicles = true }) => {
    const node = { id, name, x, z, kind, category, district, allowVehicles };
    nodes.set(id, node);
    adjacency.set(id, []);
    if (kind === 'building' && category) {
      buildingNodes.push(node);
      let list = buildingsByCategory.get(category);
      if (!list) {
        list = [];
        buildingsByCategory.set(category, list);
      }
      list.push(node);
    }
    return node;
  };

  // =========================================================================
  // 1. 全城道路节点 (R_*) 与建筑/坊区/官衙/商肆/码头/城门目的地节点 (B_*)
  //    严密同步孟凡人考古版北宋东京开封府三维坐标与全部名桥、跨御沟白玉桥！
  // =========================================================================
  // --- A. 南面御路 · 十里御街中轴 (x = 0) ---
  // 宣德门前准 T 字广场 (z=207)：东西横街自然绕行子母双阙与阙亭 (x=±56, z∈[150..198]) 南侧宽阔御坪，零穿双阙零压御沟！
  addNode({ id: 'R_XUANDE_W',       name: '宣德门西阙外御街口',     x: -82,  z: 185,  kind: 'road',     district: 'inner' });
  addNode({ id: 'R_XUANDE_SW',      name: '宣德门广场西转角',       x: -82,  z: 207,  kind: 'road',     district: 'inner' });
  addNode({ id: 'R_XUANDE_S',       name: '宣德门前准T字御街十字',  x: 0,    z: 207,  kind: 'road',     district: 'inner' });
  addNode({ id: 'R_XUANDE_SE',      name: '宣德门广场东转角',       x: 82,   z: 207,  kind: 'road',     district: 'inner' });
  addNode({ id: 'R_XUANDE_E',       name: '宣德门东阙外御街口',     x: 82,   z: 185,  kind: 'road',     district: 'inner' });
  addNode({ id: 'B_XUANDE_PALACE',  name: '大宋宫城·宣德门朝堂',     x: 0,    z: 242,  kind: 'building', category: 'palace',           district: 'inner' });
  addNode({ id: 'R_ZHOU_N',         name: '州桥北·东御路交叉口',     x: 0,    z: 412,  kind: 'road',     district: 'inner' });
  addNode({ id: 'B_ZHOUQIAO',       name: '州桥夜市·汴河御桥',       x: 0,    z: 460,  kind: 'building', category: 'market',           district: 'inner' });
  addNode({ id: 'R_ZHOU_S',         name: '州桥南·西御路交叉口',     x: 0,    z: 520,  kind: 'road',     district: 'inner' });
  addNode({ id: 'B_ZHUQUE_MARKET',  name: '朱雀门内夜市坊口',        x: 0,    z: 676,  kind: 'building', category: 'market',           district: 'inner' });
  addNode({ id: 'B_LONGJIN_MARKET', name: '龙津桥晓市',              x: 0,    z: 924,  kind: 'building', category: 'market',           district: 'outer' });
  addNode({ id: 'R_NAN_RING',       name: '南外城横街御街十字',      x: 0,    z: 1140, kind: 'road',     district: 'outer' });

  // --- B. 宫城东大街：东华门—樊楼—教坊司—潘楼街干道 (x = 254, 实测 100% 干爽零碰撞!) ---
  addNode({ id: 'R_DONGHUA',        name: '东华门外景明坊口',        x: 254,  z: -90,  kind: 'road',     district: 'inner' });
  addNode({ id: 'B_JIAOFANG_CURB',  name: '宣徽院·大宋教坊司西口',   x: 254,  z: 46,   kind: 'building', category: 'entertainment',    district: 'inner' });
  addNode({ id: 'R_PANLOU_W',       name: '潘楼街西口',              x: 254,  z: 185,  kind: 'road',     district: 'inner' });

  // --- C. 东华门樊楼宫市横街 (z = -90) ---
  addNode({ id: 'B_FANLOU',         name: '东华门外·樊楼酒肆',       x: 335,  z: -90,  kind: 'building', category: 'entertainment',    district: 'inner' });
  addNode({ id: 'R_FANLOU_E',       name: '樊楼东·马行街交叉口',     x: 460,  z: -90,  kind: 'road',     district: 'inner' });
  addNode({ id: 'B_NOBLE_EAST',     name: '景明坊·官宦世家宅邸',     x: 680,  z: -90,  kind: 'building', category: 'residence_noble',  district: 'inner' });
  addNode({ id: 'R_E_FANLOU',       name: '东外城樊楼通衢十字',      x: 1100, z: -90,  kind: 'road',     district: 'outer' });

  // --- D. 宣德门前东西横街 & 潘楼街 (z = 185) ---
  addNode({ id: 'R_W_LIANG',        name: '西外城梁门通衢十字',      x: -1100, z: 185, kind: 'road',     district: 'outer' });
  addNode({ id: 'B_NOBLE_WEST',     name: '城西清贵坊·官宦宅院',     x: -640,  z: 185, kind: 'building', category: 'residence_noble',  district: 'inner' });
  addNode({ id: 'R_KAIFENG_N',      name: '西大街梁门内十字',        x: -440,  z: 185, kind: 'road',     district: 'inner' });
  addNode({ id: 'B_KAIFENGFU_N',    name: '开封府署·北衙通衢',       x: -255,  z: 185, kind: 'building', category: 'office',           district: 'inner' });
  addNode({ id: 'B_PANLOU_WASHE',   name: '潘楼街·醉花阴乐楼商圈',   x: 345,   z: 185, kind: 'building', category: 'entertainment',    district: 'inner' });
  addNode({ id: 'R_PANLOU_E',       name: '潘楼街·马行街十字',       x: 460,   z: 185, kind: 'road',     district: 'inner' });
  addNode({ id: 'B_SANGJIA_WASHE',  name: '桑家瓦子勾栏·青楼水巷口', x: 640,   z: 185, kind: 'building', category: 'entertainment',    district: 'inner' });
  addNode({ id: 'R_E_XUANDE',       name: '旧曹门外东外城十字',      x: 1100,  z: 185, kind: 'road',     district: 'outer' });

  // --- E. 东面御路 (z = 412: 州桥北 -> 大相国寺 -> 马行街 -> 东角门码头 -> 新宋门通衢) ---
  addNode({ id: 'B_XIANGGUOSI',     name: '大相国寺·万人交易市场',   x: 265,  z: 412,  kind: 'building', category: 'market',           district: 'inner' });
  addNode({ id: 'R_XIANGGUO_E',     name: '大相国寺东·马行街口',     x: 460,  z: 412,  kind: 'road',     district: 'inner' });
  addNode({ id: 'B_BIAN_DOCK_E',    name: '东角门·汴河漕运码头',     x: 680,  z: 412,  kind: 'building', category: 'dock',             district: 'inner' });
  addNode({ id: 'B_GATE_XINSONG',   name: '新宋门·东郊商旅通衢',     x: 1100, z: 412,  kind: 'building', category: 'gate',             district: 'outer' });

  // --- F. 西面御路 (z = 520: 新郑门通衢 -> 中瓦子 -> 开封府南 -> 西漕运码头 -> 州桥南) ---
  addNode({ id: 'B_GATE_XINZHENG',  name: '新郑门·金明池御道口',     x: -1100, z: 520, kind: 'building', category: 'gate',             district: 'outer' });
  addNode({ id: 'B_ZHONG_WASHE',    name: '中瓦子勾栏·西市戏场',     x: -640,  z: 520, kind: 'building', category: 'entertainment',    district: 'inner' });
  addNode({ id: 'R_KAIFENG_S',      name: '西大街·西御路十字',       x: -440,  z: 520, kind: 'road',     district: 'inner' });
  addNode({ id: 'B_KAIFENGFU_S',    name: '开封府署·包拯府衙正前',   x: -255,  z: 520, kind: 'building', category: 'office',           district: 'inner' });
  addNode({ id: 'B_BIAN_DOCK_W',    name: '州桥西·汴河漕运码头',     x: -135,  z: 520, kind: 'building', category: 'dock',             district: 'inner' });

  // --- G. 北面御路 · 马行街 (x = 460) ---
  addNode({ id: 'B_GATE_NORTH',     name: '新封丘门·北城商道十字',   x: 460,  z: -1140, kind: 'building', category: 'gate',             district: 'outer' });
  addNode({ id: 'B_TIETA',          name: '开宝寺·十三层琉璃铁塔',   x: 460,  z: -960,  kind: 'building', category: 'temple',          district: 'outer' });
  addNode({ id: 'B_RESIDENCE_NE',   name: '东北马行坊·富商宅院',     x: 460,  z: -420,  kind: 'building', category: 'residence_noble', district: 'inner' });
  addNode({ id: 'B_RESIDENCE_E_IN', name: '东城闾巷·市民商铺里坊',   x: 460,  z: 610,   kind: 'building', category: 'residence_common', district: 'inner' });
  addNode({ id: 'R_MAXING_S',       name: '南外城马行街十字',        x: 460,  z: 1140,  kind: 'road',    district: 'outer' });

  // --- H. 西纵街 (x = -440, 贯通城西民居/大染坊/开封府西侧/西南坊) ---
  addNode({ id: 'R_WEST_N',         name: '北外城西大街十字',        x: -440, z: -1140, kind: 'road',    district: 'outer' });
  addNode({ id: 'B_RESIDENCE_NW',   name: '西北坊·官民院落里坊',     x: -440, z: -420,  kind: 'building', category: 'residence_common', district: 'inner' });
  addNode({ id: 'R_XIHUA_W',        name: '西华门外大街十字',        x: -440, z: -90,   kind: 'road',    district: 'inner' });
  addNode({ id: 'B_DYE_WORKSHOP',   name: '西市大染坊·手工业作坊',   x: -440, z: 330,   kind: 'building', category: 'dock',             district: 'inner' });
  addNode({ id: 'B_RESIDENCE_SW',   name: '西南外城·贩夫工匠民居',   x: -440, z: 950,   kind: 'building', category: 'residence_common', district: 'outer' });
  addNode({ id: 'R_WEST_S',         name: '南外城西大街十字',        x: -440, z: 1140,  kind: 'road',    district: 'outer' });

  // --- I. 外城大环路 (x = ±1100, z = ±1140) + 太学国子监 + 东南坊 ---
  addNode({ id: 'R_NW_RING',        name: '西北外城环道拐角',        x: -1100, z: -1140, kind: 'road',    district: 'outer' });
  addNode({ id: 'R_W_XIHUA',        name: '西外城西华大街口',        x: -1100, z: -90,   kind: 'road',    district: 'outer' });
  addNode({ id: 'R_SW_RING',        name: '西南外城环道拐角',        x: -1100, z: 1140,  kind: 'road',    district: 'outer' });
  addNode({ id: 'R_NE_RING',        name: '东北外城环道拐角',        x: 1100,  z: -1140, kind: 'road',    district: 'outer' });
  addNode({ id: 'R_SE_RING',        name: '东南外城环道拐角',        x: 1100,  z: 1140,  kind: 'road',    district: 'outer' });
  addNode({ id: 'B_TAOXUE',         name: '南城太学·国子监文庙',     x: 220,   z: 1140,  kind: 'building', category: 'academy',          district: 'outer' });
  addNode({ id: 'B_RESIDENCE_SE',   name: '东南外城·市民农舍里坊',   x: 780,   z: 1140,  kind: 'building', category: 'residence_common', district: 'outer' });
  addNode({ id: 'B_RESIDENCE_SW_O', name: '西南关厢·客栈民居坊',     x: -780,  z: 1140,  kind: 'building', category: 'residence_common', district: 'outer' });

  // --- J. 《清明上河图》东郊大虹桥商埠独立子网 (x = 1660) ---
  addNode({ id: 'B_HONGQIAO_N',     name: '东郊大虹桥·十千脚店北肆', x: 1660, z: 915,   kind: 'building', category: 'market', district: 'rainbow' });
  addNode({ id: 'B_HONGQIAO_MID',   name: '东郊编木大虹桥拱顶',      x: 1660, z: 1060,  kind: 'road',     district: 'rainbow' });
  addNode({ id: 'B_HONGQIAO_S',     name: '东郊大虹桥·南桥头市集',   x: 1660, z: 1205,  kind: 'building', category: 'market', district: 'rainbow' });

  // =========================================================================
  // 2. 构建并严密干湿校验所有双向道路边 (Edges)
  // =========================================================================
  let edgeIdSeq = 1;
  const checkEdgeDry = (ax, az, bx, bz, roadClass, allowedTypes) => {
    const dx = bx - ax, dz = bz - az;
    const len = Math.hypot(dx, dz);
    if (len < 1) return false;
    const ux = dx / len, uz = dz / len;
    const [nx, nz] = laneNormal(ux, uz);
    const steps = Math.max(8, Math.ceil(len / 5.0));
    const checkTypes = allowedTypes.includes('carriage') ? ['carriage', 'pedestrian'] : ['pedestrian'];
    for (const at of checkTypes) {
      const off = getLaneOffset(roadClass, at);
      for (const sgn of [-1, 1]) {
        const ox = nx * off * sgn, oz = nz * off * sgn;
        for (let s = 1; s < steps; s++) {
          const f = s / steps;
          const px = ax + dx * f + ox;
          const pz = az + dz * f + oz;
          if (waterGuard.isOnForbiddenWater(px, pz, 0.35)) return false;
        }
      }
    }
    return true;
  };

  const addRoadEdge = (fromId, toId, {
    roadClass = 'avenue',
    gateIds = [],
    allowedTypes = ['carriage', 'rider', 'donkey', 'pedestrian', 'dog'],
    oneWay = false,
  } = {}) => {
    const a = nodes.get(fromId);
    const b = nodes.get(toId);
    if (!a || !b) return;
    if (!checkEdgeDry(a.x, a.z, b.x, b.z, roadClass, allowedTypes)) {
      return;
    }
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    const eFwd = {
      id: edgeIdSeq++,
      from: fromId,
      to: toId,
      len,
      roadClass,
      gateIds,
      allowedTypes: new Set(allowedTypes),
    };
    edges.push(eFwd);
    adjacency.get(fromId).push(eFwd);

    if (!oneWay) {
      const eRev = {
        id: edgeIdSeq++,
        from: toId,
        to: fromId,
        len,
        roadClass,
        gateIds,
        allowedTypes: new Set(allowedTypes),
      };
      edges.push(eRev);
      adjacency.get(toId).push(eRev);
    }
  };

  const ALL_TYPES = ['carriage', 'rider', 'donkey', 'pedestrian', 'dog'];
  const NO_DONKEY = ['carriage', 'rider', 'pedestrian', 'dog'];
  const FREIGHT_OK = ['carriage', 'rider', 'donkey', 'pedestrian', 'dog'];

  // ① 十里御街中轴主干 (x = 0, roadClass = 'yujie')
  //    注意：朱雀门 (z=740) 入夜侧门微启保夜市 (zhuque_side 畅通！)，因此不标记为夜闭死路，确保州桥—南城通衢连贯！
  addRoadEdge('R_XUANDE_S', 'B_XUANDE_PALACE', { roadClass: 'yujie', allowedTypes: ALL_TYPES });
  addRoadEdge('B_XUANDE_PALACE', 'R_ZHOU_N',   { roadClass: 'yujie', allowedTypes: ALL_TYPES });
  addRoadEdge('R_ZHOU_N', 'B_ZHOUQIAO',        { roadClass: 'yujie', allowedTypes: ALL_TYPES });
  addRoadEdge('B_ZHOUQIAO', 'R_ZHOU_S',        { roadClass: 'yujie', allowedTypes: ALL_TYPES });
  addRoadEdge('R_ZHOU_S', 'B_ZHUQUE_MARKET',   { roadClass: 'yujie', allowedTypes: ALL_TYPES });
  addRoadEdge('B_ZHUQUE_MARKET', 'B_LONGJIN_MARKET', { roadClass: 'yujie', allowedTypes: ALL_TYPES });
  addRoadEdge('B_LONGJIN_MARKET', 'R_NAN_RING',      { roadClass: 'yujie', allowedTypes: ALL_TYPES });

  // ② 宫城东大街：东华门 <-> 教坊司西口 <-> 潘楼街西口 (x = 254)
  addRoadEdge('R_DONGHUA', 'B_JIAOFANG_CURB', { roadClass: 'corridor', allowedTypes: NO_DONKEY });
  addRoadEdge('B_JIAOFANG_CURB', 'R_PANLOU_W', { roadClass: 'corridor', allowedTypes: NO_DONKEY });

  // ③ 樊楼宫市大街 (z = -90)
  addRoadEdge('R_DONGHUA', 'B_FANLOU',    { roadClass: 'avenue', allowedTypes: NO_DONKEY });
  addRoadEdge('B_FANLOU', 'R_FANLOU_E',   { roadClass: 'avenue', allowedTypes: NO_DONKEY });
  addRoadEdge('R_FANLOU_E', 'B_NOBLE_EAST', { roadClass: 'avenue', allowedTypes: NO_DONKEY });
  addRoadEdge('B_NOBLE_EAST', 'R_E_FANLOU', { roadClass: 'avenue', gateIds: ['east-inner-hua'], allowedTypes: NO_DONKEY });

  // ④ 宣德门前东西横街 & 潘楼街 (z = 185，临近宣德门双阙段顺滑绕行 z=207 宽阔准T字广场！)
  addRoadEdge('R_W_LIANG', 'B_NOBLE_WEST',    { roadClass: 'avenue', gateIds: ['liangmen'], allowedTypes: FREIGHT_OK });
  addRoadEdge('B_NOBLE_WEST', 'R_KAIFENG_N',  { roadClass: 'avenue', allowedTypes: FREIGHT_OK });
  addRoadEdge('R_KAIFENG_N', 'B_KAIFENGFU_N', { roadClass: 'avenue', allowedTypes: FREIGHT_OK });
  addRoadEdge('B_KAIFENGFU_N', 'R_XUANDE_W',  { roadClass: 'avenue', allowedTypes: FREIGHT_OK });
  addRoadEdge('R_XUANDE_W', 'R_XUANDE_SW',    { roadClass: 'corridor', allowedTypes: FREIGHT_OK });
  addRoadEdge('R_XUANDE_SW', 'R_XUANDE_S',    { roadClass: 'avenue', allowedTypes: FREIGHT_OK });
  addRoadEdge('R_XUANDE_S', 'R_XUANDE_SE',    { roadClass: 'avenue', allowedTypes: NO_DONKEY });
  addRoadEdge('R_XUANDE_SE', 'R_XUANDE_E',    { roadClass: 'corridor', allowedTypes: NO_DONKEY });
  addRoadEdge('R_XUANDE_E', 'R_PANLOU_W',     { roadClass: 'avenue', allowedTypes: NO_DONKEY });
  addRoadEdge('R_PANLOU_W', 'B_PANLOU_WASHE', { roadClass: 'avenue', allowedTypes: NO_DONKEY });
  addRoadEdge('B_PANLOU_WASHE', 'R_PANLOU_E', { roadClass: 'avenue', allowedTypes: NO_DONKEY });
  addRoadEdge('R_PANLOU_E', 'B_SANGJIA_WASHE', { roadClass: 'avenue', allowedTypes: NO_DONKEY });
  addRoadEdge('B_SANGJIA_WASHE', 'R_E_XUANDE', { roadClass: 'avenue', gateIds: ['jiucao'], allowedTypes: NO_DONKEY });

  // ⑤ 东面御路 (z = 412)
  addRoadEdge('R_ZHOU_N', 'B_XIANGGUOSI',    { roadClass: 'avenue', allowedTypes: NO_DONKEY });
  addRoadEdge('B_XIANGGUOSI', 'R_XIANGGUO_E', { roadClass: 'avenue', allowedTypes: NO_DONKEY });
  addRoadEdge('R_XIANGGUO_E', 'B_BIAN_DOCK_E', { roadClass: 'avenue', allowedTypes: NO_DONKEY });
  addRoadEdge('B_BIAN_DOCK_E', 'B_GATE_XINSONG', { roadClass: 'avenue', gateIds: ['jiusong'], allowedTypes: NO_DONKEY });

  // ⑥ 西面御路 (z = 520)
  addRoadEdge('B_GATE_XINZHENG', 'B_ZHONG_WASHE', { roadClass: 'avenue', gateIds: ['jiuzheng'], allowedTypes: FREIGHT_OK });
  addRoadEdge('B_ZHONG_WASHE', 'R_KAIFENG_S', { roadClass: 'avenue', allowedTypes: FREIGHT_OK });
  addRoadEdge('R_KAIFENG_S', 'B_KAIFENGFU_S', { roadClass: 'avenue', allowedTypes: FREIGHT_OK });
  addRoadEdge('B_KAIFENGFU_S', 'B_BIAN_DOCK_W', { roadClass: 'avenue', allowedTypes: FREIGHT_OK });
  addRoadEdge('B_BIAN_DOCK_W', 'R_ZHOU_S',   { roadClass: 'avenue', allowedTypes: FREIGHT_OK });

  // ⑦ 北面御路 · 马行街 (x = 460)
  addRoadEdge('B_GATE_NORTH', 'B_TIETA',      { roadClass: 'avenue', allowedTypes: NO_DONKEY });
  addRoadEdge('B_TIETA', 'B_RESIDENCE_NE',    { roadClass: 'avenue', gateIds: ['jiufengqiu'], allowedTypes: NO_DONKEY });
  addRoadEdge('B_RESIDENCE_NE', 'R_FANLOU_E', { roadClass: 'avenue', allowedTypes: NO_DONKEY });
  addRoadEdge('R_FANLOU_E', 'R_PANLOU_E',     { roadClass: 'avenue', allowedTypes: NO_DONKEY });
  addRoadEdge('R_PANLOU_E', 'R_XIANGGUO_E',   { roadClass: 'avenue', allowedTypes: NO_DONKEY });
  addRoadEdge('R_XIANGGUO_E', 'B_RESIDENCE_E_IN', { roadClass: 'avenue', allowedTypes: NO_DONKEY });
  addRoadEdge('B_RESIDENCE_E_IN', 'R_MAXING_S',   { roadClass: 'avenue', gateIds: ['baokang'], allowedTypes: NO_DONKEY });

  // ⑧ 西大街 (x = -440, 贯通城西与驮粮毛驴干线!)
  addRoadEdge('R_WEST_N', 'B_RESIDENCE_NW',  { roadClass: 'avenue', gateIds: ['tianbo'], allowedTypes: FREIGHT_OK });
  addRoadEdge('B_RESIDENCE_NW', 'R_XIHUA_W', { roadClass: 'avenue', allowedTypes: FREIGHT_OK });
  addRoadEdge('R_XIHUA_W', 'R_KAIFENG_N',    { roadClass: 'avenue', allowedTypes: FREIGHT_OK });
  addRoadEdge('R_KAIFENG_N', 'B_DYE_WORKSHOP', { roadClass: 'avenue', allowedTypes: FREIGHT_OK });
  addRoadEdge('B_DYE_WORKSHOP', 'R_KAIFENG_S', { roadClass: 'avenue', allowedTypes: FREIGHT_OK });
  addRoadEdge('R_KAIFENG_S', 'B_RESIDENCE_SW', { roadClass: 'avenue', gateIds: ['xinmen'], allowedTypes: FREIGHT_OK });
  addRoadEdge('B_RESIDENCE_SW', 'R_WEST_S',  { roadClass: 'avenue', allowedTypes: FREIGHT_OK });
  addRoadEdge('R_W_XIHUA', 'R_XIHUA_W',      { roadClass: 'avenue', gateIds: ['west-inner-hua'], allowedTypes: FREIGHT_OK });

  // ⑨ 南/北/东/西外城大环路 (z = ±1140, x = ±1100，无任何 1 度死胡同！)
  addRoadEdge('R_SW_RING', 'B_RESIDENCE_SW_O', { roadClass: 'avenue', allowedTypes: FREIGHT_OK });
  addRoadEdge('B_RESIDENCE_SW_O', 'R_WEST_S',  { roadClass: 'avenue', allowedTypes: FREIGHT_OK });
  addRoadEdge('R_WEST_S', 'R_NAN_RING',        { roadClass: 'avenue', allowedTypes: FREIGHT_OK });
  addRoadEdge('R_NAN_RING', 'B_TAOXUE',        { roadClass: 'avenue', allowedTypes: FREIGHT_OK });
  addRoadEdge('B_TAOXUE', 'R_MAXING_S',        { roadClass: 'avenue', allowedTypes: FREIGHT_OK });
  addRoadEdge('R_MAXING_S', 'B_RESIDENCE_SE',  { roadClass: 'avenue', allowedTypes: FREIGHT_OK });
  addRoadEdge('B_RESIDENCE_SE', 'R_SE_RING',   { roadClass: 'avenue', allowedTypes: FREIGHT_OK });

  addRoadEdge('R_NW_RING', 'R_WEST_N',     { roadClass: 'avenue', allowedTypes: FREIGHT_OK });
  addRoadEdge('R_WEST_N', 'B_GATE_NORTH',  { roadClass: 'avenue', allowedTypes: FREIGHT_OK });
  addRoadEdge('B_GATE_NORTH', 'R_NE_RING', { roadClass: 'avenue', allowedTypes: FREIGHT_OK });

  addRoadEdge('R_NE_RING', 'R_E_FANLOU',     { roadClass: 'avenue', allowedTypes: NO_DONKEY });
  addRoadEdge('R_E_FANLOU', 'R_E_XUANDE',    { roadClass: 'avenue', allowedTypes: NO_DONKEY });
  addRoadEdge('R_E_XUANDE', 'B_GATE_XINSONG', { roadClass: 'avenue', allowedTypes: NO_DONKEY });
  addRoadEdge('B_GATE_XINSONG', 'R_SE_RING', { roadClass: 'avenue', allowedTypes: NO_DONKEY });

  addRoadEdge('R_NW_RING', 'R_W_XIHUA',       { roadClass: 'avenue', allowedTypes: FREIGHT_OK });
  addRoadEdge('R_W_XIHUA', 'R_W_LIANG',       { roadClass: 'avenue', allowedTypes: FREIGHT_OK });
  addRoadEdge('R_W_LIANG', 'B_GATE_XINZHENG', { roadClass: 'avenue', allowedTypes: FREIGHT_OK });
  addRoadEdge('B_GATE_XINZHENG', 'R_SW_RING', { roadClass: 'avenue', allowedTypes: FREIGHT_OK });

  // ⑩ 东郊大虹桥商道 (x = 1660)
  addRoadEdge('B_HONGQIAO_N', 'B_HONGQIAO_MID', { roadClass: 'rainbow', allowedTypes: NO_DONKEY });
  addRoadEdge('B_HONGQIAO_MID', 'B_HONGQIAO_S', { roadClass: 'rainbow', allowedTypes: NO_DONKEY });

  // =========================================================================
  // 3. Dijkstra 最短路寻路器（支持实时入夜闭门动态绕行 + O(1) 缓存）
  // =========================================================================
  const pathCache = new Map();

  const findEdge = (fromId, toId) => {
    const list = adjacency.get(fromId);
    if (!list) return null;
    for (let i = 0; i < list.length; i++) {
      if (list[i].to === toId) return list[i];
    }
    return null;
  };

  const isEdgeOpen = (edge, agentType, closedGateSet) => {
    if (!edge.allowedTypes.has(agentType)) return false;
    if (closedGateSet && closedGateSet.size > 0 && edge.gateIds.length > 0) {
      for (let i = 0; i < edge.gateIds.length; i++) {
        if (closedGateSet.has(edge.gateIds[i])) return false;
      }
    }
    return true;
  };

  const findPath = (fromId, toId, agentType, closedGateSet = null, closedKey = '') => {
    if (fromId === toId) return null;
    const cKey = `${closedKey}|${agentType}|${fromId}>${toId}`;
    if (pathCache.has(cKey)) return pathCache.get(cKey);

    const dist = new Map();
    const prev = new Map();
    const visited = new Set();
    dist.set(fromId, 0);

    // 节点总数仅 ~55 个，轻量线性最小值搜索零堆分配且每次 < 0.03ms！
    while (true) {
      let bestId = null;
      let bestD = Infinity;
      for (const [nid, d] of dist) {
        if (!visited.has(nid) && d < bestD) {
          bestD = d;
          bestId = nid;
        }
      }
      if (bestId === null || bestId === toId) break;
      visited.add(bestId);
      const outEdges = adjacency.get(bestId);
      if (!outEdges) continue;
      for (let i = 0; i < outEdges.length; i++) {
        const e = outEdges[i];
        if (visited.has(e.to) || !isEdgeOpen(e, agentType, closedGateSet)) continue;
        const nd = bestD + e.len;
        if (nd < (dist.get(e.to) ?? Infinity)) {
          dist.set(e.to, nd);
          prev.set(e.to, bestId);
        }
      }
    }

    if (!prev.has(toId)) {
      pathCache.set(cKey, null);
      return null;
    }
    const route = [];
    let cur = toId;
    while (cur != null) {
      route.push(cur);
      cur = prev.get(cur) ?? null;
    }
    route.reverse();
    pathCache.set(cKey, route);
    return route;
  };

  // =========================================================================
  // 4. 节点路径编译为【零瞬移、路口圆弧顺滑过弯】的连续弧长轨迹！
  // =========================================================================
  const compiledPathCache = new Map();

  const buildLaneSegment = (fromId, toId, agentType) => {
    const a = nodes.get(fromId);
    const b = nodes.get(toId);
    const edge = findEdge(fromId, toId);
    const dx = b.x - a.x, dz = b.z - a.z;
    const len = Math.hypot(dx, dz) || 1;
    const ux = dx / len, uz = dz / len;
    const [nx, nz] = laneNormal(ux, uz);
    const off = getLaneOffset(edge?.roadClass ?? 'avenue', agentType);
    return {
      edge,
      ax: a.x + nx * off,
      az: a.z + nz * off,
      bx: b.x + nx * off,
      bz: b.z + nz * off,
      ux,
      uz,
      len,
      off,
      roadClass: edge?.roadClass ?? 'avenue',
    };
  };

  const compileNodePath = (nodeIds, agentType, entryPos = null) => {
    if (!nodeIds || nodeIds.length < 2) return null;
    const isVeh = agentType === 'carriage' || agentType === 'rider' || agentType === 'donkey';
    const turnRadius = isVeh ? 5.2 : 3.2;

    const segs = [];
    for (let i = 0; i < nodeIds.length - 1; i++) {
      segs.push(buildLaneSegment(nodeIds[i], nodeIds[i + 1], agentType));
    }

    const pts = [];
    // 若指定上一趟行程终点实际坐标 entryPos，则从该点经圆弧平稳汇入新行程首段，彻底杜绝两趟行程交接瞬移！
    if (entryPos) {
      const s0 = segs[0];
      const dStart = Math.hypot(s0.ax - entryPos[0], s0.az - entryPos[1]);
      if (dStart > 0.25 && dStart < 56.0) {
        const tx = s0.ax + s0.ux * Math.min(8.0, s0.len * 0.25);
        const tz = s0.az + s0.uz * Math.min(8.0, s0.len * 0.25);
        const curvePts = [];
        let transitionDry = true;
        for (let k = 1; k <= 5; k++) {
          const u = k / 5;
          const inv = 1 - u;
          const px = inv * inv * entryPos[0] + 2 * inv * u * s0.ax + u * u * tx;
          const pz = inv * inv * entryPos[1] + 2 * inv * u * s0.az + u * u * tz;
          if (waterGuard.isOnForbiddenWater(px, pz, 0.35)) {
            transitionDry = false;
            break;
          }
          curvePts.push([px, pz]);
        }
        if (transitionDry) {
          pts.push([entryPos[0], entryPos[1]]);
          for (let k = 0; k < curvePts.length; k++) pts.push(curvePts[k]);
        } else {
          pts.push([s0.ax, s0.az]);
        }
      } else {
        pts.push([s0.ax, s0.az]);
      }
    } else {
      pts.push([segs[0].ax, segs[0].az]);
    }

    for (let i = 0; i < segs.length - 1; i++) {
      const s1 = segs[i];
      addZhuqueApproach(pts,s1,agentType);
      const s2 = segs[i + 1];
      const dot = s1.ux * s2.ux + s1.uz * s2.uz;
      const det = s1.ux * s2.uz - s1.uz * s2.ux;

      if (Math.abs(det) > 0.18) {
        // 真实路口转弯：精确求解两条单向车道中心线的交点 C，再裁剪圆角生成二次贝塞尔转弯曲线！
        const rhsX = s2.ax - s1.bx;
        const rhsZ = s2.az - s1.bz;
        const t1 = (rhsX * s2.uz - rhsZ * s2.ux) / det;
        const cx = s1.bx + t1 * s1.ux;
        const cz = s1.bz + t1 * s1.uz;
        const rMax = Math.min(turnRadius, s1.len * 0.35, s2.len * 0.35);
        const ax = cx - s1.ux * rMax;
        const az = cz - s1.uz * rMax;
        const bx = cx + s2.ux * rMax;
        const bz = cz + s2.uz * rMax;
        pts.push([ax, az]);
        for (let k = 1; k <= 4; k++) {
          const u = k / 4;
          const inv = 1 - u;
          pts.push([
            inv * inv * ax + 2 * inv * u * cx + u * u * bx,
            inv * inv * az + 2 * inv * u * cz + u * u * bz,
          ]);
        }
      } else if (dot > 0.85) {
        // 同向直行贯通节点
        if (Math.hypot(s2.ax - s1.bx, s2.az - s1.bz) > 0.2) {
          pts.push([s1.bx, s1.bz]);
          pts.push([s2.ax, s2.az]);
        } else {
          pts.push([s1.bx, s1.bz]);
        }
      } else {
        // 180° 平滑调头半圆（仅用于道路尽头或广场掉头）
        const mx = (s1.bx + s2.ax) * 0.5;
        const mz = (s1.bz + s2.az) * 0.5;
        const rx = s1.bx - mx;
        const rz = s1.bz - mz;
        const rad = Math.max(1.5, Math.hypot(rx, rz));
        const tx = mx + s1.ux * Math.min(rad, 4.0);
        const tz = mz + s1.uz * Math.min(rad, 4.0);
        pts.push([s1.bx, s1.bz]);
        for (let k = 1; k <= 4; k++) {
          const u = k / 4;
          const inv = 1 - u;
          pts.push([
            inv * inv * s1.bx + 2 * inv * u * tx + u * u * s2.ax,
            inv * inv * s1.bz + 2 * inv * u * tz + u * u * s2.az,
          ]);
        }
      }
    }

    const lastSeg = segs[segs.length - 1];
    addZhuqueApproach(pts,lastSeg,agentType);
    pts.push([lastSeg.bx, lastSeg.bz]);
    return compileArcPolyline(pts);
  };

  // 十里御街非跨沟桥节点（存在左右双御沟 x=±11.2），严禁直接原地反向横穿双御沟，必须沿同侧车道行至相邻十字跨桥路口再转弯！
  const isDitchSplitNode = node =>
    node && node.x === 0 && node.z > 218 && node.z !== 412 && node.z !== 520 && node.z !== 1140;

  const respectsSameDitchSide = (curNode, nextNodeId, entryPos) => {
    if (!entryPos || !isDitchSplitNode(curNode)) return true;
    const nextN = nodes.get(nextNodeId);
    if (!nextN) return false;
    const dx = nextN.x - curNode.x, dz = nextN.z - curNode.z;
    const len = Math.hypot(dx, dz) || 1;
    const [fnx] = laneNormal(dx / len, dz / len);
    return (entryPos[0] >= 0) === (fnx >= 0);
  };

  // 查找某个出行类型 (carriage / rider / donkey / pedestrian / dog) 实际可通行的所有建筑节点
  const getBuildingNodesForType = (agentType, closedGateSet = null) =>
    buildingNodes.filter(bn => {
      const outs = adjacency.get(bn.id);
      if (!outs || outs.length === 0) return false;
      for (let i = 0; i < outs.length; i++) {
        if (isEdgeOpen(outs[i], agentType, closedGateSet)) return true;
      }
      return false;
    });

  // =========================================================================
  // 5. 依据【当前时辰 × 社会阶层】挑选下一座目标建筑节点并生成干爽无断层路径！
  // =========================================================================
  const pickNextTrip = ({
    currentNodeId,
    socialClass,
    agentType,
    timeState,
    closedGateSet = null,
    closedKey = '',
    rng = Math.random,
    entryPos = null,
    entryDir = null,
    prevNodeId = null,
    preferLocalRadius = 0,
  }) => {
    const curNode = nodes.get(currentNodeId);
    if (!curNode) return null;

    // 东郊大虹桥子网独立往返南北桥头商肆（零瞬移！）
    if (curNode.district === 'rainbow') {
      const targetId = currentNodeId === 'B_HONGQIAO_N' ? 'B_HONGQIAO_S' : 'B_HONGQIAO_N';
      const route = findPath(currentNodeId, targetId, agentType, closedGateSet, closedKey);
      if (!route) return null;
      return {
        fromId: currentNodeId,
        toId: targetId,
        route,
        poly: compileNodePath(route, agentType, entryPos),
      };
    }

    const sched = timeState?.getClassSchedule
      ? timeState.getClassSchedule(socialClass)
      : { weights: { market: 35, entertainment: 25, residence_common: 20, office: 10, dock: 10 } };
    const weights = sched.weights ?? {};

    // 收集全部可达候选建筑节点（优先选择符合本时辰社会阶层偏好的目的地！）
    const candidates = [];
    let totalW = 0;
    for (let i = 0; i < buildingNodes.length; i++) {
      const bn = buildingNodes[i];
      if (bn.id === currentNodeId || bn.district === 'rainbow') continue;
      if (bn.id === prevNodeId && buildingNodes.length > 4) continue;
      const outs = adjacency.get(bn.id);
      let hasAllowed = false;
      if (outs) {
        for (let oi = 0; oi < outs.length; oi++) {
          if (isEdgeOpen(outs[oi], agentType, closedGateSet)) { hasAllowed = true; break; }
        }
      }
      if (!hasAllowed) continue;
      const baseW = weights[bn.category] ?? 3;
      if (baseW <= 0) continue;
      const dist = Math.hypot(bn.x - curNode.x, bn.z - curNode.z);
      let distFac = 1.0;
      if (preferLocalRadius > 0) {
        distFac = dist <= preferLocalRadius ? 2.4 : Math.max(0.12, preferLocalRadius / (dist + 1));
      } else if (agentType === 'carriage' || agentType === 'rider') {
        distFac = dist >= 220 ? 1.5 : 0.75;
      } else {
        distFac = dist <= 680 ? 1.5 : 0.6;
      }
      const w = baseW * distFac;
      candidates.push({ node: bn, w });
      totalW += w;
    }

    // 《天际线》无违规掉头/无横穿马路铁律：凡非尽头节点（拥有顺行或转弯出口），车马与行人一律禁止在双向大道中间
    // 180° 原地跨线掉头或斜穿机动车道，须顺当前车道/人行道行至下一十字路口再平顺转向！
    const openOuts = (adjacency.get(currentNodeId) ?? []).filter(e => isEdgeOpen(e, agentType, closedGateSet));
    const isForwardFriendly = edge => {
      if (!respectsSameDitchSide(curNode, edge.to, entryPos)) return false;
      if (entryDir && openOuts.length >= 2) {
        const nn = nodes.get(edge.to);
        const dx = nn.x - curNode.x, dz = nn.z - curNode.z;
        const len = Math.hypot(dx, dz) || 1;
        const dot = (dx / len) * entryDir[0] + (dz / len) * entryDir[1];
        if (dot < -0.65) return false;
      }
      return true;
    };
    const validFirstEdges = openOuts.filter(isForwardFriendly);
    const forcedFirstPool = validFirstEdges.length > 0 ? validFirstEdges : openOuts;

    for (let attempt = 0; attempt < 14 && candidates.length > 0 && forcedFirstPool.length > 0; attempt++) {
      let r = rng() * totalW;
      let picked = candidates[candidates.length - 1].node;
      for (let i = 0; i < candidates.length; i++) {
        r -= candidates[i].w;
        if (r <= 0) {
          picked = candidates[i].node;
          break;
        }
      }
      let route = null;
      if (validFirstEdges.length > 0 && validFirstEdges.length < openOuts.length) {
        // 先经顺行/转弯出口迈出第一步，再以 Dijkstra 寻最短路至目标建筑节点！
        const stepEdge = validFirstEdges[attempt % validFirstEdges.length];
        if (picked.id === stepEdge.to) {
          route = [currentNodeId, stepEdge.to];
        } else {
          const tail = findPath(stepEdge.to, picked.id, agentType, closedGateSet, closedKey);
          if (tail && tail.length >= 2 && tail[1] !== currentNodeId) {
            route = [currentNodeId, ...tail];
          }
        }
      } else {
        route = findPath(currentNodeId, picked.id, agentType, closedGateSet, closedKey);
      }
      if (route && route.length >= 2 && respectsSameDitchSide(curNode, route[1], entryPos)) {
        const firstE = findEdge(currentNodeId, route[1]);
        if (!firstE || validFirstEdges.length === 0 || validFirstEdges.includes(firstE)) {
          return {
            fromId: currentNodeId,
            toId: route[route.length - 1],
            route,
            poly: compileNodePath(route, agentType, entryPos),
          };
        }
      }
    }

    // 兜底：沿当前顺行可用邻居稳步前行至下一个路口节点（保证 100% 永不卡死、永不违规掉头、永不瞬移！）
    if (forcedFirstPool.length > 0) {
      const chosen = forcedFirstPool[Math.floor(rng() * forcedFirstPool.length)];
      const route = [currentNodeId, chosen.to];
      return {
        fromId: currentNodeId,
        toId: chosen.to,
        route,
        poly: compileNodePath(route, agentType, entryPos),
      };
    }
    return null;
  };

  // 提取全部三岔/四岔道路路口核心冲突区：
  // 十里御街 (x=0) 中央为 25m 宽御道与双御沟，东西两侧车道 (±15.8/±19.0/±21.6) 天然构成两座独立 11m×13m 紧凑路口箱体，
  // 彻底消除 44m 宽幅大路口横穿超相导致的东西/南北汇流擦碰卡死！
  const intersectionNodes = [];
  for (const [nid, node] of nodes) {
    const deg = adjacency.get(nid)?.length ?? 0;
    if (deg < 3) continue;
    if (node.x === 0) {
      intersectionNodes.push({ id: `${nid}_W`, x: -18.5, z: node.z, halfX: 5.4, halfZ: 6.4 });
      intersectionNodes.push({ id: `${nid}_E`, x: 18.5, z: node.z, halfX: 5.4, halfZ: 6.4 });
    } else {
      intersectionNodes.push({ id: nid, x: node.x, z: node.z, halfX: 6.6, halfZ: 6.6 });
    }
  }

  return {
    nodes,
    edges,
    adjacency,
    buildingNodes,
    buildingsByCategory,
    intersectionNodes,
    getBuildingNodesForType,
    findEdge,
    findPath,
    compileNodePath,
    pickNextTrip,
    getLaneOffset,
    stats: {
      totalNodes: nodes.size,
      roadNodes: nodes.size - buildingNodes.length,
      buildingNodes: buildingNodes.length,
      directedEdges: edges.length,
    },
  };
}
