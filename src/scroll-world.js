import * as THREE from 'three/webgpu';
import { SCROLL_MAPPING, SCROLL_SEGMENTS } from './scroll-profile.js';
import { riverCenterAt, riverHalfAt } from './terrain-field.js';

export { riverCenterAt, riverHalfAt };

const profileMapping = SCROLL_MAPPING;
const profile = { segments: SCROLL_SEGMENTS.map(([scrollFrom, scrollTo, worldX, topMedian, topMin, density]) => ({ scrollFrom, scrollTo, worldX, topMedian, topMin, density })) };

export const SCROLL = Object.freeze({
  scrollFrom: profileMapping.scrollFrom,
  scrollTo: profileMapping.scrollTo,
  worldFrom: profileMapping.worldFrom,
  worldTo: profileMapping.worldTo,
});

export function scrollToWorldX(scrollX) {
  if (!Number.isFinite(scrollX)) throw new RangeError('画卷坐标必须是有限数值');
  return THREE.MathUtils.lerp(SCROLL.worldFrom, SCROLL.worldTo, (scrollX - SCROLL.scrollFrom) / (SCROLL.scrollTo - SCROLL.scrollFrom));
}

export function worldToScrollX(worldX) {
  return THREE.MathUtils.lerp(SCROLL.scrollFrom, SCROLL.scrollTo, (worldX - SCROLL.worldFrom) / (SCROLL.worldTo - SCROLL.worldFrom));
}

export function scrollDepthToWorldZ(depth) {
  return THREE.MathUtils.lerp(-1130, 540, THREE.MathUtils.clamp(depth, 0, 1));
}

const SCROLL_SECTIONS = [
  {from: 1600, to: 6200, name: '卷首群峰'},
  {from: 6200, to: 11200, name: '江天渔村'},
  {from: 11200, to: 16000, name: '千峰层叠'},
  {from: 16000, to: 20200, name: '主峰竞秀'},
  {from: 20200, to: 25000, name: '江湾洲渚'},
  {from: 25000, to: 30200, name: '云峰幽谷'},
  {from: 30200, to: 36000, name: '平阔烟波'},
  {from: 36000, to: 38100, name: '卷尾人家'},
];

export function scrollPositionAt(worldX) {
  const scrollX = THREE.MathUtils.clamp(worldToScrollX(worldX), SCROLL.scrollFrom, SCROLL.scrollTo);
  const fraction = (scrollX - SCROLL.scrollFrom) / (SCROLL.scrollTo - SCROLL.scrollFrom);
  const section = SCROLL_SECTIONS.find(item => scrollX >= item.from && scrollX < item.to) ?? SCROLL_SECTIONS.at(-1);
  return {scrollX, fraction, section: section.name};
}

function seeded(index, salt) {
  const value = Math.sin(index * 12.9898 + salt * 78.233) * 43758.5453;
  return value - Math.floor(value);
}

const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const PALE_TINT = new THREE.Color(0x9dbfae);

// 云门穿山大峡口水道（x = -3680 附近敞开南北贯通深水峡门，供大型宝船穿山往来南北大江！）
const GORGE_STRAIT_X = -3680;
const GORGE_STRAIT_CLEAR = 105;

function avoidGorgeStrait(cx, rx) {
  const dist = cx - GORGE_STRAIT_X;
  if (Math.abs(dist) >= rx + GORGE_STRAIT_CLEAR) return { x: cx, rx };
  const dir = dist <= 0 ? -1 : 1;
  const trimmedRx = Math.max(175, Math.round(rx * 0.84));
  const safeX = GORGE_STRAIT_X + dir * (trimmedRx + GORGE_STRAIT_CLEAR);
  return { x: safeX, rx: trimmedRx };
}

export function scrollBackdropMasses() {
  const masses = [];
  profile.segments.forEach((segment, index) => {
    if (segment.density < .024 && segment.topMedian > .87) return;
    const richness = .72 + .28 * clamp(segment.density / .13, 0, 1);
    const height = clamp(28 + 500 * (.88 - segment.topMin), 42, 410) * richness;
    const m0 = avoidGorgeStrait(segment.worldX + (seeded(index, 1) - .5) * 34, 330);
    masses.push({
      x: m0.x,
      z: -780 - (index % 3) * 70 - seeded(index, 3) * 40,
      rx: m0.rx, rz: 195, height,
      pale: true, scrollSegment: index,
    });
    const nearXisai = segment.worldX > -8960 && segment.worldX < -8260;
    if (segment.density > .09) {
      const m1 = avoidGorgeStrait(segment.worldX + (seeded(index, 23) - .5) * 50, 270);
      masses.push({
        x: m1.x,
        z: -600 - (index % 2) * 60 - (nearXisai ? 160 : 0),
        rx: m1.rx, rz: 160, height: height * (.62 + seeded(index, 29) * .16),
        pale: true, scrollSegment: index,
      });
    }
    if (segment.topMin < .38 && !nearXisai) {
      const m2 = avoidGorgeStrait(segment.worldX + 42 + (seeded(index, 5) - .5) * 30, 235);
      masses.push({
        x: m2.x,
        z: -520 - (index % 2) * 55 - seeded(index, 7) * 30,
        rx: m2.rx, rz: 150, height: height * (.48 + seeded(index, 7) * .12),
        pale: true, scrollSegment: index,
      });
    }
  });
  return masses;
}

export function scrollExtendedMasses() {
  const masses = [];
  profile.segments.forEach((segment, index) => {
    const x = segment.worldX;
    if (Math.abs(x) < 3400) return;
    if (segment.density < .045) return;
    const nearXisai = x > -8960 && x < -8260;
    const richness = .72 + .28 * clamp(segment.density / .13, 0, 1);
    const peak = clamp(28 + 500 * (.88 - segment.topMin), 42, 410) * richness;
    const height = peak * (.58 + .26 * seeded(index, 11));
    const e0 = avoidGorgeStrait(x + (seeded(index, 13) - .5) * 90, nearXisai ? 215 : 255);
    masses.push({
      x: e0.x,
      z: nearXisai ? -750 : (-350 - (index % 3) * 95 - seeded(index, 17) * 60),
      rx: e0.rx, rz: nearXisai ? 155 : 180, height, scrollSegment: index,
    });
    if (segment.topMin < .3 && !nearXisai) {
      const e1 = avoidGorgeStrait(x - 60 + (seeded(index, 19) - .5) * 70, 215);
      masses.push({
        x: e1.x,
        z: -620 - (index % 2) * 90,
        rx: e1.rx, rz: 150, height: height * .72, scrollSegment: index,
      });
    }
  });
  return masses;
}

export function paleness(mass) {
  return mass.pale ? .5 : 0;
}

export function paleColorAttribute(geometry, amount) {
  const colors = geometry.attributes.color;
  if (!colors || amount <= 0) return;
  const pale = PALE_TINT;
  for (let index = 0; index < colors.count; index++) {
    const r = THREE.MathUtils.lerp(colors.getX(index), pale.r, amount);
    const g = THREE.MathUtils.lerp(colors.getY(index), pale.g, amount);
    const b = THREE.MathUtils.lerp(colors.getZ(index), pale.b, amount);
    colors.setXYZ(index, r, g, b);
  }
  colors.needsUpdate = true;
}





