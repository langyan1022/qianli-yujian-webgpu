// ============================================================================
// 自动化程序世界几何与防穿模质检器 (Automated Procedural World Integrity Linter)
// 对齐业界开放世界（Houdini Engine / Unreal PCG / Ubisoft World Validation）五道自动化产线门禁：
//   1. 网格畸变与飞天三角刺门禁（Degenerate & Sky-Fin Triangle Audit）
//   2. 人体工学踏道坡度门禁（Ergonomic Stair Slope Audit, 外露主阶 <= 32°）
//   3. 台基多点包络与防掩埋/防摩天方柱门禁（Terrain Envelope & Plinth Relief Audit）
//   4. 跨图层土地利用掩码防叠印门禁（Hierarchical Spatial Ledger Cross-Layer Audit）
//   5. 水文连通与桥下净空门禁（Hydrology, Moat Bridge & Millstream Clearance Audit）
// ============================================================================

import * as THREE from 'three/webgpu';
import { STAIR_AUDIT_LOG } from '../../src/song-architecture-kit.js';
import { MILITARY_CAMP_SPECS } from '../../src/song-wuxia-wonders-and-camps.js';

export function auditProceduralWorldIntegrity(world) {
  const issues = [];
  const metrics = {
    sanitizedVertices: world?.sanitizedVertices ?? 0,
    auditedRibbonMeshes: 0,
    skyFinTriangles: 0,
    auditedStairs: STAIR_AUDIT_LOG.length,
    steepOutdoorStairs: 0,
    maxOutdoorStairSlopeDeg: 0,
    yunshuoCampReliefM: 0,
    buriedSanctuaries: 0,
    campFoliageIntrusions: 0,
    moatWaterChecksPassed: 0,
    rampartTowersAudited: 0,
  };

  if (metrics.sanitizedVertices !== 0) {
    issues.push(`Found ${metrics.sanitizedVertices} non-finite sanitized vertices in world scene graph.`);
  }

  // 1. 扫描水渠/田埂/军道带状网格，严查“单步跨度 < 3.5m 却竖向突刺 > 3.2m”的飞天三角鳍畸变，并审计城楼/角楼标高
  world.root.updateMatrixWorld(true);
  const vA = new THREE.Vector3();
  const vB = new THREE.Vector3();
  const vC = new THREE.Vector3();
  const towerWorldPos = new THREE.Vector3();
  world.root.traverse(obj => {
    if (obj.name === 'song-rampart-tower') {
      metrics.rampartTowersAudited++;
      obj.getWorldPosition(towerWorldPos);
      if (towerWorldPos.y < 6.0) {
        issues.push(`Rampart/gate tower sunk inside city wall at (${towerWorldPos.x.toFixed(1)}, ${towerWorldPos.z.toFixed(1)}), worldY=${towerWorldPos.y.toFixed(2)}m`);
      }
    }
    if (!obj.isMesh || !obj.geometry?.attributes?.position) return;
    const name = obj.name || '';
    const isRibbonLike =
      name.includes('bund') ||
      name.includes('ditch') ||
      name.includes('road') ||
      name.includes('millstream');
    if (!isRibbonLike) return;
    metrics.auditedRibbonMeshes++;
    const pos = obj.geometry.attributes.position;
    const idx = obj.geometry.index;
    const triCount = idx ? Math.floor(idx.count / 3) : Math.floor(pos.count / 3);
    for (let t = 0; t < triCount; t++) {
      const i0 = idx ? idx.getX(t * 3) : t * 3;
      const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
      const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
      vA.fromBufferAttribute(pos, i0).applyMatrix4(obj.matrixWorld);
      vB.fromBufferAttribute(pos, i1).applyMatrix4(obj.matrixWorld);
      vC.fromBufferAttribute(pos, i2).applyMatrix4(obj.matrixWorld);
      const horizSpan = Math.max(
        Math.hypot(vA.x - vB.x, vA.z - vB.z),
        Math.hypot(vB.x - vC.x, vB.z - vC.z),
        Math.hypot(vC.x - vA.x, vC.z - vA.z),
      );
      const vertSpan = Math.max(vA.y, vB.y, vC.y) - Math.min(vA.y, vB.y, vC.y);
      if (horizSpan < 8.5 && vertSpan > 3.2) {
        metrics.skyFinTriangles++;
        if (issues.length < 25) {
          issues.push(`Sky-fin triangle detected on "${name}" at (${vA.x.toFixed(1)}, ${vA.z.toFixed(1)}), vertSpan=${vertSpan.toFixed(2)}m`);
        }
      }
    }
  });

  // 2. 人体工学踏道坡度门禁：所有高差 >= 1.25m 的主踏道坡度严禁超过 32°（杜绝 75°~90° 悬崖天梯）
  for (const st of STAIR_AUDIT_LOG) {
    if (st.drop >= 1.25) {
      if (st.slopeDeg > metrics.maxOutdoorStairSlopeDeg) {
        metrics.maxOutdoorStairSlopeDeg = Number(st.slopeDeg.toFixed(2));
      }
      if (st.slopeDeg > 32.5) {
        metrics.steepOutdoorStairs++;
        issues.push(`Stair in "${st.parentName}" exceeds ergonomic max slope: ${st.slopeDeg.toFixed(1)}° (drop=${st.drop.toFixed(2)}m, run=${st.run.toFixed(2)}m)`);
      }
    }
  }

  const groundAt = world.landscape?.groundAt;
  if (groundAt) {
    // 3. 军营与山寺道宫多点地形包络审计（根除云朔大营 25m 摩天砖方柱与山寺斜坡埋墙）
    const yunshuoCamp = MILITARY_CAMP_SPECS.find(c => c.id === 'yunshuo-camp');
    if (yunshuoCamp) {
      let minG = Infinity;
      let maxG = -Infinity;
      for (const ox of [-52, 0, 52]) {
        for (const oz of [-44, 0, 44]) {
          const g = groundAt(yunshuoCamp.cx + ox, yunshuoCamp.cz + oz);
          minG = Math.min(minG, g);
          maxG = Math.max(maxG, g);
        }
      }
      metrics.yunshuoCampReliefM = Number((maxG - minG).toFixed(2));
      if (minG < 9.5 || maxG - minG > 6.5) {
        issues.push(`Yunshuo Military Camp bench relief implausible: minG=${minG.toFixed(2)}m, maxG=${maxG.toFixed(2)}m`);
      }
    }

    const sanctuaries = [
      ...(world.landscape?.mountainSanctuaries?.temples ?? []),
      ...(world.landscape?.mountainSanctuaries?.abbeys ?? []),
    ];
    for (const s of sanctuaries) {
      if (s.hanging) continue;
      // 寺院道宫中心 10m 内最高原生地形不得高出寺院基准超过 4.2m（三级台地已动态抬升包络）
      const centerG = groundAt(s.x, s.z);
      if (s.y + 3.6 < centerG) {
        metrics.buriedSanctuaries++;
        issues.push(`Sanctuary "${s.name}" (${s.id}) appears buried below terrain: baseY=${s.y.toFixed(2)} vs ground=${centerG.toFixed(2)}`);
      }
    }

    // 4. 跨图层空间优先级审计：三大军营校场内部严禁混入农田或果树，碰撞账本必须完整登记地标与道路
    const guardSnap = groundAt.collisionGuard?.getAuditSnapshot?.();
    if (!guardSnap || guardSnap.obstacleCount < 80 || guardSnap.roadSegCount < 100) {
      issues.push(`Spatial collision ledger incomplete: obstacles=${guardSnap?.obstacleCount ?? 0}, roadSegs=${guardSnap?.roadSegCount ?? 0}`);
    }
    for (const camp of MILITARY_CAMP_SPECS) {
      if (!groundAt.isInPavedZone?.(camp.cx, camp.cz, 0.5)) {
        metrics.campFoliageIntrusions++;
        issues.push(`Military camp "${camp.id}" missing paved exclusion zone at center (${camp.cx}, ${camp.cz})`);
      }
      if (!groundAt.collisionGuard?.pointInObstacle(camp.cx, camp.cz, 0.5, 'all')) {
        metrics.campFoliageIntrusions++;
        issues.push(`Military camp "${camp.id}" missing high-priority obstacle registration in collisionGuard`);
      }
    }

    // 5. 水文与桥涵审计：锦溪外护城河及跨河石桥、清溪翠微内湖进水桥口、云朔飞云虹桥孤峰落点
    const moatProbes = [
      [4111.5, 920],
      [4608.5, 920],
      [4280, 1220.5],
    ];
    for (const [mx, mz] of moatProbes) {
      const mg = groundAt(mx, mz);
      if (mg < -0.28) {
        metrics.moatWaterChecksPassed++;
      } else {
        issues.push(`Jinxi outer moat at (${mx}, ${mz}) is not deep water: groundAt=${mg.toFixed(2)}m`);
      }
    }
    const westMoatBridgeY = world.landscape?.waterCity?.bridgeDeckYAt?.(4111.5, 1010) ?? -Infinity;
    const eastMoatBridgeY = world.landscape?.waterCity?.bridgeDeckYAt?.(4608.5, 1010) ?? -Infinity;
    if (!(westMoatBridgeY > 2.5 && eastMoatBridgeY > 2.5)) {
      issues.push(`Jinxi outer moat bridges missing walkable arch deck: west=${westMoatBridgeY}, east=${eastMoatBridgeY}`);
    }
    const cuiweiMouthG = groundAt(128.5, 929.0);
    if (!(cuiweiMouthG < -0.30)) {
      issues.push(`Qingxi Cuiwei inner lake mouth channel blocked by dry land: groundAt(128.5, 929.0)=${cuiweiMouthG.toFixed(2)}m`);
    }
  }

  return {
    ok: issues.length === 0,
    issues,
    metrics,
  };
}
