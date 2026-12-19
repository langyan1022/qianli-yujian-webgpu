import {calendarDay, lunarAngle, solarHour} from './world-calendar.js';
import { clockText, rateText, SECONDS_PER_HOUR } from './world-time.js';
import * as THREE from 'three/webgpu';

// ============================================================================
// 北宋东京开封府 · 十二时辰历法与全城统一调度时钟 (BianliangTimeSystem)
// - 统一编排：天色太阳轨、暮鼓晨钟城门启闭、皇帝每日至多一次择时出巡、
//   全城路网节点图（官宦/贩夫/商贾/文士/闺秀/巡兵/毛驴/犬只）分时辰出行需求！
// ============================================================================

const SHICHEN_TABLE = [
  { name: '子时', range: [23, 1], label: '夜半更深' },
  { name: '丑时', range: [1, 3], label: '鸡鸣未晓' },
  { name: '寅时', range: [3, 5], label: '平旦晓市' },
  { name: '卯时', range: [5, 7], label: '破晓启城' },
  { name: '辰时', range: [7, 9], label: '早朝集市' },
  { name: '巳时', range: [9, 11], label: '隅中繁华' },
  { name: '午时', range: [11, 13], label: '正阳盛景' },
  { name: '未时', range: [13, 15], label: '日昳商盛' },
  { name: '申时', range: [15, 17], label: '晡时百戏' },
  { name: '酉时', range: [17, 19], label: '落霞暮归' },
  { name: '戌时', range: [19, 21], label: '华灯夜市' },
  { name: '亥时', range: [21, 23], label: '东京夜宴' },
];

// 5 个标志性时辰关键帧（按 24 小时循环连续插值，同时支持 N 键一键跳转！）
export const BIANLIANG_TIME_KEYFRAMES = [
  {
    id: 'dawn',
    hour: 5.75,
    name: '破晓晨曦',
    toast: '卯初破晓 · 晨钟启扉，贩夫入市、百官赴阙早朝！',
    sky: 0xc2b2b8, skyTop: 0x5c7192, skyHorizon: 0xe2c3b4, cloudTint: 0xffe4d0, cloudOpacity: 0.58,
    fog: 0xd2c4c0, fogDensity: 0.00022, sunColor: 0xffcf9e, sunInt: 1.75, hemiInt: 0.74,
    sunPos: [1120, 400, -520], night: 0.22, exposure: 1.06,
  },
  {
    id: 'morning',
    hour: 8.5,
    name: '辰巳晴翠',
    toast: '辰巳早朝 · 宣德门朝会、汴河漕运繁忙、大相国寺开市！',
    sky: 0x9fc2cc, skyTop: 0x4b87ad, skyHorizon: 0xcbe0e3, cloudTint: 0xfbf9f3, cloudOpacity: 0.56,
    fog: 0xb6d0d4, fogDensity: 0.00018, sunColor: 0xfff0d4, sunInt: 2.25, hemiInt: 0.88,
    sunPos: [860, 1180, 740], night: 0.0, exposure: 1.08,
  },
  {
    id: 'noon',
    hour: 13.0,
    name: '正阳盛景',
    toast: '午未正阳 · 樊楼教坊丝竹盈耳，州桥马行街车水马龙！',
    sky: 0x8ab8d0, skyTop: 0x3b7fb4, skyHorizon: 0xbfd9e8, cloudTint: 0xffffff, cloudOpacity: 0.52,
    fog: 0xaec8d6, fogDensity: 0.00015, sunColor: 0xfff8ea, sunInt: 2.45, hemiInt: 0.92,
    sunPos: [360, 1420, 440], night: 0.0, exposure: 1.10,
  },
  {
    id: 'dusk',
    hour: 17.75,
    name: '落霞金辉',
    toast: '申酉落霞 · 百官散朝归宅，酒楼瓦肆上灯，市民涌赴夜市！',
    sky: 0xd89368, skyTop: 0x454f7a, skyHorizon: 0xe69766, cloudTint: 0xffc694, cloudOpacity: 0.62,
    fog: 0xd8a27c, fogDensity: 0.00023, sunColor: 0xffa65c, sunInt: 2.10, hemiInt: 0.68,
    sunPos: [-1100, 420, 620], night: 0.44, exposure: 1.06,
  },
  {
    id: 'night',
    hour: 21.0,
    name: '东京夜市',
    toast: '戌亥夜市 · 暮鼓闭城门，州桥樊楼万家灯火、巡兵提灯夜巡！',
    sky: 0x101927, skyTop: 0x070d1a, skyHorizon: 0x162236, cloudTint: 0x26354d, cloudOpacity: 0.30,
    fog: 0x162030, fogDensity: 0.00024, sunColor: 0x8db0dc, sunInt: 0.85, hemiInt: 0.56,
    sunPos: [-640, 880, -520], night: 1.0, exposure: 1.08,
  },
];

// N 键按玩家最常游览顺序循环（默认起始 辰巳晴翠 -> 正阳 -> 落霞 -> 夜市 -> 破晓）
export const BIANLIANG_PRESET_CYCLE = [1, 2, 3, 4, 0];

const cA = new THREE.Color();
const cB = new THREE.Color();
const cOut = new THREE.Color();
const lerpHex = (hexA, hexB, t) => {
  cA.setHex(hexA);
  cB.setHex(hexB);
  cOut.lerpColors(cA, cB, t);
  return cOut.getHex();
};

export function getSchedulePhaseForHour(hour) {
  const h = ((hour % 24) + 24) % 24;
  if (h >= 5.0 && h < 7.5) return 'dawn_market';
  if (h >= 7.5 && h < 11.5) return 'morning_court';
  if (h >= 11.5 && h < 16.5) return 'midday_prosperity';
  if (h >= 16.5 && h < 19.0) return 'dusk_return';
  if (h >= 19.0 && h < 23.5) return 'night_market';
  return 'deep_night';
}

export function getShichenMeta(hour) {
  const h = ((hour % 24) + 24) % 24;
  const idx = Math.floor(((h + 1) % 24) / 2);
  const sc = SHICHEN_TABLE[idx] ?? SHICHEN_TABLE[0];
  const offsetInShichen = ((h + 1) % 2) / 2; // 0..1 within 2-hour block
  const sub = offsetInShichen < 0.34 ? '初' : (offsetInShichen < 0.68 ? '正' : '末');
  const clockStr = clockText(h);
  return {
    shichenIndex: idx,
    shichenName: sc.name,
    subName: `${sc.name}${sub}`,
    label: sc.label,
    clockStr,
    phase: getSchedulePhaseForHour(h),
  };
}

// ============================================================================
// 十二时辰 × 社会阶层（官宦 / 贩夫走卒 / 商贾 / 文士 / 闺秀 / 巡兵 / 毛驴 / 坊犬）
// 建筑节点目的地权重与行进节律表（《东京梦华录》烟火灵魂核心！）
// ============================================================================
const CLASS_SCHEDULES = {
  official: {
    dawn_market:       { speedMul: 1.24, dwell: [2.0, 4.5], weights: { palace: 44, office: 38, residence_noble: 10, market: 4, entertainment: 4 } },
    morning_court:     { speedMul: 1.12, dwell: [3.0, 6.0], weights: { palace: 38, office: 34, academy: 12, entertainment: 10, residence_noble: 6 } },
    midday_prosperity: { speedMul: 0.96, dwell: [3.0, 6.5], weights: { office: 28, entertainment: 28, palace: 16, academy: 14, residence_noble: 14 } },
    dusk_return:       { speedMul: 1.14, dwell: [2.5, 5.5], weights: { residence_noble: 44, entertainment: 34, market: 12, office: 10 } },
    night_market:      { speedMul: 0.72, dwell: [4.0, 8.5], weights: { residence_noble: 48, entertainment: 38, market: 14 } },
    deep_night:        { speedMul: 0.45, dwell: [6.0, 12.0], weights: { residence_noble: 76, entertainment: 24 } },
  },
  porter: {
    dawn_market:       { speedMul: 1.26, dwell: [1.8, 3.8], weights: { market: 40, dock: 34, gate: 18, residence_common: 8 } },
    morning_court:     { speedMul: 1.18, dwell: [2.0, 4.2], weights: { dock: 36, market: 36, gate: 16, entertainment: 6, residence_common: 6 } },
    midday_prosperity: { speedMul: 1.08, dwell: [2.2, 4.8], weights: { market: 36, dock: 32, gate: 16, entertainment: 8, residence_common: 8 } },
    dusk_return:       { speedMul: 1.04, dwell: [2.5, 5.5], weights: { residence_common: 48, market: 26, dock: 18, entertainment: 8 } },
    night_market:      { speedMul: 0.62, dwell: [4.0, 8.0], weights: { residence_common: 58, market: 28, entertainment: 14 } },
    deep_night:        { speedMul: 0.38, dwell: [6.0, 12.0], weights: { residence_common: 80, market: 20 } },
  },
  merchant: {
    dawn_market:       { speedMul: 1.16, dwell: [2.0, 4.2], weights: { market: 42, dock: 26, gate: 16, residence_common: 10, entertainment: 6 } },
    morning_court:     { speedMul: 1.12, dwell: [2.2, 4.8], weights: { market: 38, dock: 24, entertainment: 20, gate: 10, residence_common: 8 } },
    midday_prosperity: { speedMul: 1.08, dwell: [2.5, 5.0], weights: { market: 36, entertainment: 26, dock: 18, temple: 10, gate: 10 } },
    dusk_return:       { speedMul: 1.12, dwell: [2.2, 4.6], weights: { market: 34, entertainment: 36, residence_common: 20, dock: 10 } },
    night_market:      { speedMul: 1.24, dwell: [2.0, 4.5], weights: { market: 46, entertainment: 42, residence_common: 12 } },
    deep_night:        { speedMul: 0.56, dwell: [5.0, 10.0], weights: { residence_common: 65, market: 20, entertainment: 15 } },
  },
  scholar: {
    dawn_market:       { speedMul: 0.94, dwell: [2.5, 5.5], weights: { academy: 40, temple: 22, market: 18, residence_noble: 12, office: 4, entertainment: 4 } },
    morning_court:     { speedMul: 1.04, dwell: [2.5, 5.5], weights: { academy: 34, market: 22, entertainment: 20, temple: 14, office: 10 } },
    midday_prosperity: { speedMul: 1.02, dwell: [2.8, 6.0], weights: { entertainment: 34, market: 24, academy: 20, temple: 14, residence_noble: 8 } },
    dusk_return:       { speedMul: 1.12, dwell: [2.2, 5.0], weights: { entertainment: 44, market: 28, residence_noble: 16, academy: 12 } },
    night_market:      { speedMul: 1.22, dwell: [2.2, 4.8], weights: { entertainment: 52, market: 36, residence_noble: 12 } },
    deep_night:        { speedMul: 0.55, dwell: [5.0, 10.0], weights: { residence_noble: 60, entertainment: 25, market: 15 } },
  },
  lady: {
    dawn_market:       { speedMul: 0.84, dwell: [3.0, 6.0], weights: { residence_noble: 36, temple: 30, market: 20, entertainment: 14 } },
    morning_court:     { speedMul: 0.98, dwell: [2.8, 5.8], weights: { market: 32, temple: 28, entertainment: 24, residence_noble: 16 } },
    midday_prosperity: { speedMul: 1.04, dwell: [2.6, 5.5], weights: { entertainment: 36, market: 32, temple: 18, residence_noble: 14 } },
    dusk_return:       { speedMul: 1.14, dwell: [2.4, 5.0], weights: { entertainment: 44, market: 34, residence_noble: 22 } },
    night_market:      { speedMul: 1.24, dwell: [2.2, 4.8], weights: { entertainment: 50, market: 38, residence_noble: 12 } },
    deep_night:        { speedMul: 0.50, dwell: [5.5, 11.0], weights: { residence_noble: 72, entertainment: 28 } },
  },
  patrol: {
    dawn_market:       { speedMul: 1.04, dwell: [1.2, 2.5], weights: { gate: 34, palace: 26, office: 22, market: 18 } },
    morning_court:     { speedMul: 1.00, dwell: [1.5, 3.0], weights: { palace: 30, office: 26, market: 24, gate: 20 } },
    midday_prosperity: { speedMul: 1.00, dwell: [1.5, 3.0], weights: { market: 30, entertainment: 24, office: 24, gate: 22 } },
    dusk_return:       { speedMul: 1.12, dwell: [1.2, 2.5], weights: { gate: 36, market: 26, palace: 20, office: 18 } },
    night_market:      { speedMul: 1.22, dwell: [1.0, 2.2], weights: { market: 32, entertainment: 28, office: 22, palace: 18 } },
    deep_night:        { speedMul: 1.24, dwell: [1.0, 2.0], weights: { office: 30, palace: 28, market: 24, residence_noble: 18 } },
  },
  donkey: {
    dawn_market:       { speedMul: 1.24, dwell: [2.0, 4.0], weights: { market: 42, dock: 34, gate: 20, residence_common: 4 } },
    morning_court:     { speedMul: 1.16, dwell: [2.2, 4.4], weights: { dock: 38, market: 36, gate: 18, residence_common: 8 } },
    midday_prosperity: { speedMul: 1.06, dwell: [2.4, 4.8], weights: { market: 38, dock: 34, gate: 18, residence_common: 10 } },
    dusk_return:       { speedMul: 0.90, dwell: [3.0, 6.0], weights: { residence_common: 46, dock: 30, market: 24 } },
    night_market:      { speedMul: 0.42, dwell: [5.0, 9.0], weights: { residence_common: 58, dock: 24, market: 18 } },
    deep_night:        { speedMul: 0.28, dwell: [7.0, 13.0], weights: { residence_common: 75, dock: 25 } },
  },
  dog: {
    dawn_market:       { speedMul: 1.12, dwell: [2.0, 4.5], weights: { market: 42, residence_common: 34, dock: 24 } },
    morning_court:     { speedMul: 1.05, dwell: [2.5, 5.0], weights: { market: 44, entertainment: 26, residence_common: 30 } },
    midday_prosperity: { speedMul: 0.96, dwell: [3.0, 6.0], weights: { market: 40, residence_common: 36, entertainment: 24 } },
    dusk_return:       { speedMul: 1.10, dwell: [2.2, 4.8], weights: { market: 46, entertainment: 32, residence_common: 22 } },
    night_market:      { speedMul: 1.16, dwell: [2.2, 4.6], weights: { market: 50, entertainment: 34, residence_common: 16 } },
    deep_night:        { speedMul: 0.72, dwell: [4.5, 9.0], weights: { residence_common: 70, market: 30 } },
  },
};

export function getClassScheduleForPhase(socialClass, phase) {
  const table = CLASS_SCHEDULES[socialClass] ?? CLASS_SCHEDULES.merchant;
  return table[phase] ?? table.morning_court;
}

export class BianliangTimeSystem {
  constructor({
    timeline = null,
    startDay = 1,
    startHour = 8.5, // 默认辰巳早朝盛市（08:30）
    realSecondsPerGameHour = 40, // 正常流转：40 秒 = 1 游戏小时（16 分钟 1 昼夜，可清晰观察太阳/阴影/人潮节律流转！）
    timeScale = 1.0,
  } = {}) {
    this.day = startDay;
    this.hour = ((startHour % 24) + 24) % 24;
    this.realSecondsPerGameHour = Math.max(4, realSecondsPerGameHour);
    this.timeScale = timeScale; // 0 = 凝时静赏 | 1 = 常速流转 | 4 = 疾速流转
    this.presetCyclePos = 0;
    this._sunPosOut = [860, 1180, 740];
    this._atmoCache = {};
    this.timeline = timeline;
    if (timeline) {
      this.realSecondsPerGameHour = SECONDS_PER_HOUR;
      this.syncClock(timeline.sample());
    }
  }

  syncClock(snapshot) {
    this.day = snapshot.day;
    this.hour = snapshot.hour;
    this._timeScale = snapshot.timeScale;
  }

  get timeScale() { return this._timeScale; }
  set timeScale(value) {
    if (this.timeline) this.syncClock(this.timeline.setRate(value));
    else this._timeScale = value;
  }

  update(dt) {
    if (this.timeline) {
      if (dt > 0) this.syncClock(this.timeline.sample());
      return this.getSnapshot();
    }
    const safeDt = Math.min(Math.max(dt, 0), 0.15);
    if (this.timeScale <= 0 || safeDt <= 0) return this.getSnapshot();
    const prevHour = this.hour;
    const nextHour = prevHour + (safeDt * this.timeScale) / this.realSecondsPerGameHour;
    if (nextHour >= 24.0) {
      this.day += Math.floor(nextHour / 24.0);
      this.hour = nextHour % 24.0;
    } else {
      this.hour = nextHour;
    }
    return this.getSnapshot();
  }

  setHour(targetHour, { advanceDayIfEarlier = false } = {}) {
    if (this.timeline) {
      this.syncClock(this.timeline.setHour(targetHour));
      return this.getSnapshot();
    }
    const h = ((targetHour % 24) + 24) % 24;
    if (advanceDayIfEarlier && h < this.hour - 0.5) {
      this.day += 1;
    }
    this.hour = h;
    return this.getSnapshot();
  }

  jumpToKeyframe(kfIndex) {
    const idx = ((kfIndex % BIANLIANG_TIME_KEYFRAMES.length) + BIANLIANG_TIME_KEYFRAMES.length) % BIANLIANG_TIME_KEYFRAMES.length;
    const kf = BIANLIANG_TIME_KEYFRAMES[idx];
    const cycleIdx = BIANLIANG_PRESET_CYCLE.indexOf(idx);
    if (cycleIdx >= 0) this.presetCyclePos = cycleIdx;
    this.setHour(kf.hour, { advanceDayIfEarlier: true });
    return kf;
  }

  cycleNextPreset() {
    if (this.timeline) {
      this.syncClock(this.timeline.sample());
      const i = BIANLIANG_TIME_KEYFRAMES.findIndex(k => k.hour > this.hour + .01);
      return this.jumpToKeyframe(i < 0 ? 0 : i);
    }
    this.presetCyclePos = (this.presetCyclePos + 1) % BIANLIANG_PRESET_CYCLE.length;
    return this.jumpToKeyframe(BIANLIANG_PRESET_CYCLE[this.presetCyclePos]);
  }

  cycleTimeScale() {
    const scales = [1.0, 4.0, 0.0];
    const cur = scales.findIndex(s => Math.abs(s - this.timeScale) < 0.05);
    this.timeScale = scales[(cur + 1) % scales.length];
    return this.timeScale;
  }

  getTimeScaleLabel() {
    return rateText(this.timeScale);
  }

  // 根据 24 小时连续平滑插值天光、太阳位置、雾色与夜色系数 (nightFactor ∈ [0..1])
  sampleAtmosphere() {
    const date = calendarDay(this.day);
    const h = solarHour(this.hour, date);
    const kfs = BIANLIANG_TIME_KEYFRAMES;
    let i0 = kfs.length - 1;
    let i1 = 0;
    for (let i = 0; i < kfs.length; i++) {
      if (h >= kfs[i].hour) {
        i0 = i;
        i1 = (i + 1) % kfs.length;
      }
    }
    const a = kfs[i0];
    const b = kfs[i1];
    const span = i1 > i0 ? (b.hour - a.hour) : (24.0 - a.hour + b.hour);
    const passed = h >= a.hour ? (h - a.hour) : (24.0 - a.hour + h);
    const rawT = span > 0.001 ? THREE.MathUtils.clamp(passed / span, 0, 1) : 0;
    const t = rawT * rawT * (3 - 2 * rawT);

    this._sunPosOut[0] = THREE.MathUtils.lerp(a.sunPos[0], b.sunPos[0], t);
    this._sunPosOut[1] = THREE.MathUtils.lerp(a.sunPos[1], b.sunPos[1], t) * (1 + .15 * date.daylight);
    this._sunPosOut[2] = THREE.MathUtils.lerp(a.sunPos[2], b.sunPos[2], t);

    const out = this._atmoCache;
    out.moonAngle = lunarAngle(date, this.hour);
    out.sky = lerpHex(a.sky, b.sky, t);
    out.skyTop = lerpHex(a.skyTop, b.skyTop, t);
    out.skyHorizon = lerpHex(a.skyHorizon, b.skyHorizon, t);
    out.cloudTint = lerpHex(a.cloudTint, b.cloudTint, t);
    out.cloudOpacity = THREE.MathUtils.lerp(a.cloudOpacity, b.cloudOpacity, t);
    out.fog = lerpHex(a.fog, b.fog, t);
    out.fogDensity = THREE.MathUtils.lerp(a.fogDensity, b.fogDensity, t);
    out.sunColor = lerpHex(a.sunColor, b.sunColor, t);
    out.sunInt = THREE.MathUtils.lerp(a.sunInt, b.sunInt, t);
    out.hemiInt = THREE.MathUtils.lerp(a.hemiInt, b.hemiInt, t);
    out.sunPos = this._sunPosOut;
    out.night = THREE.MathUtils.lerp(a.night, b.night, t);
    out.exposure = THREE.MathUtils.lerp(a.exposure, b.exposure, t);
    out.nearestPresetIndex = rawT < 0.5 ? i0 : i1;
    out.nearestPresetName = (rawT < 0.5 ? a : b).name;
    return out;
  }

  getSnapshot() {
    const meta = getShichenMeta(this.hour);
    const atmo = this.sampleAtmosphere();
    return {
      day: this.day,
      calendar: calendarDay(this.day),
      hour: this.hour,
      nightFactor: atmo.night,
      shichenName: meta.shichenName,
      subName: meta.subName,
      label: meta.label,
      clockStr: meta.clockStr,
      phase: meta.phase,
      timeScale: this.timeScale,
      getClassSchedule: socialClass => getClassScheduleForPhase(socialClass, meta.phase),
    };
  }
}
