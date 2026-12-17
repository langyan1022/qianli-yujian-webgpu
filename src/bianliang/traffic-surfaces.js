import { BIANLIANG_SPEC, createBianliangBridgeSpecs } from '../bianliang-terrain-water.js';
import { APRON_RUN, apronLevel, AVENUE_SPANS, DITCH_SPANS, AVENUE_Y, bridgeHeight, ditchLevel, DITCH_CROSSINGS } from './bridge-profile.js';
import {stoneBridgeYAt,pavementTop} from './creek-crossings.js';
import {raisedPavement} from './outer-courts.js';
import {estateSpanAt} from './estate-plan.js';
import {courtPoolAt} from './court-pool-plan.js';
import {inBasin,onScholarBridge} from './academy-water.js';
import {lakeBridgeYAt} from './lake-walks.js';
import {onWesternPlatform} from './western-lakes.js';
import {onGardenDeck} from './garden-decks.js';

// 共用城市水系、御沟、内金水河及桥梁的通行边界。
export function createBianliangWaterGuard(groundAt, solidGrounder = null, bridgeYAt = null) {
  const bridges = createBianliangBridgeSpecs(groundAt).map(b => ({
    bx: b.bx,
    bz: b.bz,
    span: b.span,
    halfSpan: b.span * 0.5,
    apron: Boolean(b.heroRainbow),
    halfW: b.width * 0.5,
    rise: b.archRise,
    alongZ: b.alongZ,
  }));

  const ditchCrossBridges=DITCH_CROSSINGS;

  const isOnMainBridge = (x, z, margin = 0.6) => {
    for (let i = 0; i < bridges.length; i++) {
      const b = bridges[i];
      const along = b.alongZ ? (z - b.bz) : (x - b.bx);
      const across = b.alongZ ? Math.abs(x - b.bx) : Math.abs(z - b.bz);
      if (Math.abs(along) <= b.halfSpan + 0.6 && across <= b.halfW - margin) return true;
    }
    return false;
  };

  const isOnDitchCrossBridge = (x, z, margin = 0.5) => {
    if (Math.abs(x) > 15.8) return false;
    for (let i = 0; i < ditchCrossBridges.length; i++) {
      const [cz, halfW] = ditchCrossBridges[i];
      if (Math.abs(z - cz) <= halfW - margin) return true;
    }
    return false;
  };

  const isInYujieDitch = (x,z,pad=.35)=>{
    if(!DITCH_SPANS.some(([a,b])=>z>=a-.4&&z<=b+.6))return false;
    if (Math.abs(Math.abs(x) - 11.2) > 2.45 + pad) return false;
    // 排除州桥 (z∈[424..496]) 与龙津桥 (z∈[830..890]) 主桥拱坡范围，彻底根除桥坡两端禁军/行人陷入桥面！
    if (isOnMainBridge(x, z, 0)) return false;
    if (isOnDitchCrossBridge(x, z, Math.max(0.2, pad * 0.4))) return false;
    return true;
  };

  const isOnGardenBridge = (x, z) => {
    if(onScholarBridge(x,z)||estateSpanAt(x,z)!=null)return true;
    if (bridgeYAt && Number.isFinite(bridgeYAt(x,z))) return true;
    if(Number.isFinite(lakeBridgeYAt(x,z))||onGardenDeck(x,z)||onWesternPlatform(x,z))return true;
    return Number.isFinite(stoneBridgeYAt(x,z));
  };

  const isOnForbiddenWater = (x, z, pad = 0.4) => {
    if(courtPoolAt(x,z,pad))return estateSpanAt(x,z)==null;
    if(inBasin(x,z,pad))return !onScholarBridge(x,z);
    if (isInYujieDitch(x, z, pad)) return true;
    if (groundAt.isInPalaceCanal?.(x, z, pad)) {
      if (isOnGardenBridge(x, z)) return false;
      return true;
    }
    if (groundAt.isInUrbanCreek?.(x, z, pad)) {
      if (isOnMainBridge(x, z, Math.max(0.4, pad * 0.7)) || isOnGardenBridge(x, z)) return false;
      return true;
    }
    if (groundAt.isWater(x, z, pad)) {
      if (isOnMainBridge(x, z, Math.max(0.4, pad * 0.7))) return false;
      if (isOnGardenBridge(x, z)) return false;
      return true;
    }
    // 全域河岸/湖岸浅滩水际门禁：凡非桥面且实际渲染地形低于 0.48m（水际浅滩与河床斜坡），除非上方有实心石驳岸/石纤道承托，
    // 否则严禁行人/陆生动物进入，彻底根除河边、湖边涉水站人与斜坡穿模！
    if (groundAt.meshGroundAt && !isOnMainBridge(x, z, 0.3) && !isOnGardenBridge(x, z)) {
      const meshY = groundAt.meshGroundAt(x, z);
      if (meshY < 0.48) {
        if (solidGrounder) {
          const quayY = solidGrounder.sampleSolidFloorY(x, z, 2.74, { maxClimbUp: 0.85, maxDropDown: 1.25 });
          if (quayY === null || quayY < 1.65) return true;
        } else if (x < -1440) {
          return true;
        }
      }
    }
    return false;
  };

  return {
    bridges,
    ditchCrossBridges,
    isOnMainBridge,
    isOnDitchCrossBridge,
    isInYujieDitch,
    isOnForbiddenWater,
  };
}

export function createSurfaceYResolver(groundAt, waterGuard, sampleWalkableArchitectureY = null, sampleCanalFootbridgeY = null, solidGrounder = null) {
  const { bridges, ditchCrossBridges } = waterGuard;
  const BR_CELL = 64;
  const bridgeGrid = new Map();
  for (let i = 0; i < bridges.length; i++) {
    const b = bridges[i];
    const end=b.halfSpan+(b.apron?APRON_RUN:0)+2;
    const rx = (b.alongZ ? b.halfW + 2 : end);
    const rz = (b.alongZ ? end : b.halfW + 2);
    const gx0 = Math.floor((b.bx - rx) / BR_CELL), gx1 = Math.floor((b.bx + rx) / BR_CELL);
    const gz0 = Math.floor((b.bz - rz) / BR_CELL), gz1 = Math.floor((b.bz + rz) / BR_CELL);
    for (let gx = gx0; gx <= gx1; gx++) for (let gz = gz0; gz <= gz1; gz++) {
      const k = ((gx + 256) << 10) | (gz + 256);
      let list = bridgeGrid.get(k);
      if (!list) { list = []; bridgeGrid.set(k, list); }
      list.push(b);
    }
  }
  const meshSampler = groundAt.meshGroundAt ?? groundAt;

  return (x, z) => {
    const canalY = sampleCanalFootbridgeY ? sampleCanalFootbridgeY(x, z) : -Infinity;
    const archY = sampleWalkableArchitectureY ? sampleWalkableArchitectureY(x, z) : null;
    const lift = y => {
      const base = Math.max(y, canalY, archY ?? -Infinity);
      // 若已落入显式注册的建筑台基/大殿可步入地面，则直接采信精准建筑地坪，绝不误攀殿内公案/香案桌面！
      if ((archY !== null && archY > 0.5) || !solidGrounder) return base;
      // 当脚下为河岸斜坡/退挖河床/湖底 (base < 2.55) 时，允许探测 3.68m 以内的实心青石驳岸、石纤道与宫苑曲桥顶面，杜绝钻进驳岸或曲桥下方；
      // 平坦街面仍严守 maxClimbUp=1.65m，绝不误攀高屋檐！
      const climbUp = base < 2.55 ? Math.max(1.65, 3.68 - base) : 1.65;
      const solidY = solidGrounder.sampleSolidFloorY(x, z, base, { maxClimbUp: climbUp, maxDropDown: 0.35 });
      // Along a cut bank the terrain can sit just under the visible
      // towpath. Snap even the last few centimetres to the paving.
      const threshold=Math.abs(solidY-2.615)<.001?.005:.05;
      if (solidY !== null && solidY > base + threshold) {
        if (base < 2.55 && solidY > 3.72) return base;
        return solidY + 0.015;
      }
      return base;
    };
    const nearBridges = bridgeGrid.get(((Math.floor(x / BR_CELL) + 256) << 10) | (Math.floor(z / BR_CELL) + 256));
    if (nearBridges) {
      for (let i = 0; i < nearBridges.length; i++) {
        const b = nearBridges[i];
        const along = b.alongZ ? (z - b.bz) : (x - b.bx);
        const across = b.alongZ ? Math.abs(x - b.bx) : Math.abs(z - b.bz);
        if (across <= b.halfW - 0.05 && Math.abs(along) <= b.halfSpan) {
          return lift(bridgeHeight(b,along,across));
        }
        if(b.apron&&across<=b.halfW+1.72){
          const distance=Math.abs(along)-b.halfSpan;
          if(distance>0&&distance<=APRON_RUN)return lift(apronLevel(distance));
        }
      }
    }
    if (Math.abs(x) <= 15.45 && z > 150 && z < 1520) {
      for (let i = 0; i < ditchCrossBridges.length; i++) {
        const [cz, ch] = ditchCrossBridges[i];
        const deck=ditchLevel(x,Math.abs(z-cz)-ch);
        if(deck!==null)return lift(deck);
      }
    }
    if(Math.abs(x)<=8.85&&AVENUE_SPANS.some(([a,b])=>z>=a-.5&&z<=b+.5))return lift(AVENUE_Y);
    const meshY = meshSampler(x, z);
    const court=raisedPavement(x,z);
    if(court)return lift(Math.max(meshY,BIANLIANG_SPEC.cityGroundY+court));
    const inPalace = x >= BIANLIANG_SPEC.palaceMinX && x <= BIANLIANG_SPEC.palaceMaxX && z >= BIANLIANG_SPEC.palaceMinZ && z <= BIANLIANG_SPEC.palaceMaxZ;
    if(inPalace && meshY>=BIANLIANG_SPEC.palaceGroundY-.12){
      const pavement=pavementTop(x,z);
      return lift(pavement?BIANLIANG_SPEC.palaceGroundY+pavement:meshY+.004);
    }
    // Raised roads are registered as slabs. In an unpaved lane the
    // rendered terrain itself is the floor, 14 cm below the bridge datum.
    if (x > -1385 && x < 1385 && z > -1505 && z < 1505 && meshY >= 2.52 && meshY <= 2.72) {
      return lift(meshY + .014);
    }
    return lift(meshY + 0.02);
  };
}
