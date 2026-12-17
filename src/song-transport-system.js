import * as THREE from 'three/webgpu';
import { worldToScrollX } from './scroll-world.js';
import { oppositeBank, nearLane } from './world/river-crossing.js';
import {relayStation,reserveStation} from './world/relay-plan.js';
import {waymarks} from './world/waymarks.js';
import { planLanding, reserveLanding } from './world/ferry-plan.js';
import { quayPoint } from './world/fishing-plan.js';

const TAU = Math.PI * 2;

export function createSongTransportSystem({
  root: worldRoot,
  mats,
  boatMaterials,
  islandSurfaces = [],
  groundAt,
  colliders,
  buildings,
  roads,
  boats,
  southShuttles = [],
  shoreRoutes = [],
  pilingWaterPoints = [],
  placedSites = [],
  mountainSanctuaries = null,
  builders,
}) {
  const { ribbon, beam, consolidate, createBoat } = builders;
  // A pass that hides couriers and flags must never hide the landscape.
  const root = new THREE.Group();
  root.name = 'song-transport-system';
  worldRoot.add(root);
  const staticGroup = new THREE.Group();
  staticGroup.name = 'song-transport-system-static';
  root.add(staticGroup);

  const signs=waymarks(root);
  const transportMats={
    cypressDark: new THREE.MeshStandardMaterial({ color: 0x433022, roughness: 0.86 }),
    cedarWarm: new THREE.MeshStandardMaterial({ color: 0x7b5638, roughness: 0.82 }),
  };

  const islandPiers = [];
  const mainlandPiers = [];
  const ferryRoutes = [];
  const feederRoads = [];
  const postStations = [];
  const riverBeacons = [];
  const dispatches=[];
  const newSites = [];

  // 预提取全卷现有建筑及院落包围包络，确保新增岛内步道、村落支线与津渡引道 100% 零压房（roadHouseOverlaps === 0）
  const buildingEnvelopes = buildings.map(b => {
    const cy = b?.courtyardFootprint;
    if (Array.isArray(cy) && cy.length >= 3) {
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (const p of cy) {
        if (p[0] < minX) minX = p[0];
        if (p[0] > maxX) maxX = p[0];
        if (p[1] < minZ) minZ = p[1];
        if (p[1] > maxZ) maxZ = p[1];
      }
      const cx = (minX + maxX) * 0.5;
      const cz = (minZ + maxZ) * 0.5;
      const hw = Math.max(2.6, (maxX - minX) * 0.5);
      const hd = Math.max(2.6, (maxZ - minZ) * 0.5);
      return { cx, cz, hw, hd, yaw: 0, r: Math.hypot(hw, hd) };
    }
    const pts = b?.footprint;
    if (pts && pts.length >= 4) {
      const cx = (pts[0][0] + pts[2][0]) * 0.5;
      const cz = (pts[0][1] + pts[2][1]) * 0.5;
      const hw = Math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]) * 0.5;
      const hd = Math.hypot(pts[3][0] - pts[0][0], pts[3][1] - pts[0][1]) * 0.5;
      const yaw = Math.atan2(pts[1][1] - pts[0][1], pts[1][0] - pts[0][0]);
      return { cx, cz, hw, hd, yaw, r: Math.hypot(hw, hd) };
    }
    const cx = b?.group?.position?.x ?? ((b?.min?.[0] ?? 0) + (b?.max?.[0] ?? 0)) * 0.5;
    const cz = b?.group?.position?.z ?? ((b?.min?.[2] ?? 0) + (b?.max?.[2] ?? 0)) * 0.5;
    const hw = Math.max(3.2, ((b?.max?.[0] ?? 0) - (b?.min?.[0] ?? 0)) * 0.5);
    const hd = Math.max(3.0, ((b?.max?.[2] ?? 0) - (b?.min?.[2] ?? 0)) * 0.5);
    return { cx, cz, hw, hd, yaw: b?.group?.rotation?.y ?? 0, r: Math.hypot(hw, hd) };
  });

  function pointHitsBuildingEnvelope(px, pz, margin = 2.2) {
    for (let i = 0; i < buildingEnvelopes.length; i++) {
      const env = buildingEnvelopes[i];
      const dx = px - env.cx, dz = pz - env.cz;
      if (dx * dx + dz * dz > (env.r + margin + 1.5) ** 2) continue;
      const c = Math.cos(-env.yaw), s = Math.sin(-env.yaw);
      const lx = Math.abs(dx * c - dz * s);
      const lz = Math.abs(dx * s + dz * c);
      if (lx <= env.hw + margin && lz <= env.hd + margin) return true;
    }
    return false;
  }

  function segmentHitsBuildingEnvelope(ax, az, bx, bz, margin = 2.0) {
    const segLen = Math.hypot(bx - ax, bz - az);
    const steps = Math.max(2, Math.ceil(segLen / 1.2));
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      if (pointHitsBuildingEnvelope(ax + (bx - ax) * t, az + (bz - az) * t, margin)) return true;
    }
    return false;
  }

  function isOpenWater(x, z, radius = 5.2, maxGround = -0.23) {
    if (groundAt(x, z)>maxGround || groundAt.nearFishingWharf?.(x,z,radius)) return false;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      if (groundAt(x + Math.cos(a) * radius, z + Math.sin(a) * radius) > maxGround + 0.03) return false;
    }
    return true;
  }

  function isInsideUrbanWalledCity(x, z) {
    if (x >= 55 && x <= 302 && z >= 780 && z <= 992) return true; // 清溪县城
    if (x >= 4096 && x <= 4624 && z >= 748 && z <= 1236) return true; // 锦溪州城
    if (x >= -2890 && x <= -2390 && z >= -1840 && z <= -1390) return true; // 云朔军州城
    return false;
  }

  // 安全铺设陆路支线/岛内步道（自动绕障 + 严格零压房校验 + 数值宽度杜绝 NaN）
  function routeSafeTransportRoad(waypoints2D, width = 2.15, roadMat = mats.gravelRoad ?? mats.dirtRoad, minGround = 0.72) {
    const numWidth = Number(width) > 0 ? Number(width) : 2.15;
    if (!waypoints2D || waypoints2D.length < 2) return [];

    let chains = [];
    if (groundAt.collisionGuard) {
      chains = groundAt.collisionGuard.routeRoadSamples(waypoints2D, numWidth, groundAt, {
        minGround,
        maxGround: 28,
        yOffset: 0.06,
        stepLen: 1.75,
        pad: 0.85,
        maxGrade: 0.185,
        maxCrossSlope: 0.30,
      });
    } else {
      const sampled = waypoints2D.map(([x, z]) => [x, groundAt(x, z) + 0.06, z]);
      chains = [sampled];
    }

    const built = [];
    const safePad = numWidth * 0.5 + 0.75;
    for (const rawChain of chains) {
      const clean = [];
      for (let i = 0; i < rawChain.length; i++) {
        const pt = rawChain[i];
        if (!pt || !Number.isFinite(pt[0]) || !Number.isFinite(pt[1]) || !Number.isFinite(pt[2])) continue;
        if (pt[1] < minGround) continue;
        if (pointHitsBuildingEnvelope(pt[0], pt[2], safePad)) continue;
        if (clean.length > 0) {
          const prev = clean[clean.length - 1];
          const d = Math.hypot(pt[0] - prev[0], pt[2] - prev[2]);
          if (d < 0.55) continue;
          if (d > 14 || segmentHitsBuildingEnvelope(prev[0], prev[2], pt[0], pt[2], safePad)) {
            if (clean.length >= 3) {
              const meshRoad = ribbon(staticGroup, clean.slice(), numWidth, roadMat, 0, 1);
              roads.push({ mesh: meshRoad, samples: clean.slice(), width: numWidth });
              built.push(clean.slice());
            }
            clean.length = 0;
          }
        }
        clean.push([pt[0], pt[1], pt[2]]);
      }
      if (clean.length >= 3) {
        const meshRoad = ribbon(staticGroup, clean, numWidth, roadMat, 0, 1);
        roads.push({ mesh: meshRoad, samples: clean, width: numWidth });
        built.push(clean);
      }
    }
    if (built.length > 0) groundAt.collisionGuard?.syncRoads();
    return built;
  }

  // Waiting sheds, boarding stages, footpaths and traffic share this survey.
  function buildSongFerryPier({shoreX,shoreZ,tipX,tipZ,withWaitingPavilion,withMooredBoat,seed}){
    const plan=planLanding(shoreX,shoreZ,tipX,tipZ,groundAt,seed,withWaitingPavilion);
    const {s:dirX,c:dirZ,yaw,d,landAnchor:anchor}=plan;
    if(d<6.5||d>34)return null;
    const centre=quayPoint(plan,0,(plan.rear+plan.front)/2);
    if(plan.covered&&(pointHitsBuildingEnvelope(centre.x,centre.z,4.42)||
        groundAt.collisionGuard?.pointInObstacle(centre.x,centre.z,3.037))){
      return buildSongFerryPier({shoreX,shoreZ,tipX,tipZ,withWaitingPavilion:false,withMooredBoat,seed});
    }
    const landAnchor=[anchor.x,anchor.z];
    reserveLanding(plan,groundAt,pilingWaterPoints);
    const sideX=-dirZ,sideZ=dirX;
    // 津渡招幌旗杆（「津」字水埠望旗）
    const poleX = shoreX + sideX * 2.15 - dirX * 0.6;
    const poleZ = shoreZ + sideZ * 2.15 - dirZ * 0.6;
    const poleG = Math.max(0.7, groundAt(poleX, poleZ));
    beam(staticGroup, [poleX, poleG - 0.2, poleZ], [poleX, poleG + 4.45, poleZ], 0.065, transportMats.cypressDark, 6);
    beam(
      staticGroup,
      [poleX, poleG + 4.30, poleZ],
      [poleX + dirX * 1.05, poleG + 4.30, poleZ + dirZ * 1.05],
      0.038,
      transportMats.cedarWarm,
      5,
    );
    signs.hang(poleX+dirX*.56,poleG+4.265,poleZ+dirZ*.56,yaw,seed*1.7);

    let mooredBoat=null;
    if(withMooredBoat&&createBoat&&boatMaterials){
      // Tie up alongside, clear of the basin used by the through ferry.
      for(const [u,v] of [[-3.227,-1.47],[3.227,-1.47],[-3.227,-.326],[3.227,-.326]]){
        const {x:bx,z:bz}=quayPoint(plan,u,d+v);
        if(!isOpenWater(bx,bz,4.78,-.214))continue;
        mooredBoat=createBoat(boatMaterials,{canopy:true,action:'idle'});
        mooredBoat.scale.setScalar(.92);
        mooredBoat.position.set(bx,.25,bz);
        mooredBoat.rotation.y=yaw;
        Object.assign(mooredBoat.userData,{origin:mooredBoat.position.clone(),phase:seed*.9,speed:0});
        root.add(mooredBoat);
        boats.push(mooredBoat);
        plan.tied={u,v};
        break;
      }
    }
    return {
      shoreX, shoreZ, tipX, tipZ, dirX, dirZ, landAnchor, mooredBoat, plan,
    };
  }

  // ==========================================================================
  // 一、全卷有人洲岛渡口全覆盖（有人小岛必配码头 + 岛内连村步道 + 对岸接驳码头与横水渡船）
  // ==========================================================================
  islandSurfaces.forEach((surface, idx) => {
    if (!surface || !Number.isFinite(surface.x) || !Number.isFinite(surface.z)) return;
    // 卷首桥村与东桥头洲渚已有主虹桥及主栈桥码头（[-390, -50], [-260, -45]）
    if (Math.hypot(surface.x + 390, surface.z + 50) < 35) return;
    if (Math.hypot(surface.x + 260, surface.z + 45) < 30) return;

    const memberBuildings = [];
    for (let bIdx = 0; bIdx < buildingEnvelopes.length; bIdx++) {
      const env = buildingEnvelopes[bIdx];
      const ux = (env.cx - surface.x) / (surface.rx + 12);
      const uz = (env.cz - surface.z) / (surface.rz + 12);
      if (ux * ux + uz * uz <= 1.04) memberBuildings.push(env);
    }

    const hasSite = placedSites.some(site => {
      if (!site || !Number.isFinite(site.x) || !Number.isFinite(site.z)) return false;
      if (!['water-village', 'village', 'estate', 'pavilion', 'town'].includes(site.kind)) return false;
      const ux = (site.x - surface.x) / (surface.rx + 10);
      const uz = (site.z - surface.z) / (surface.rz + 10);
      return ux * ux + uz * uz <= 1.0;
    });

    if (memberBuildings.length === 0 && !hasSite) return;

    // 计算岛上聚落重心，以便码头与岛上村巷顺畅相连
    let hubX = surface.x, hubZ = surface.z;
    if (memberBuildings.length > 0) {
      hubX = memberBuildings.reduce((s, b) => s + b.cx, 0) / memberBuildings.length;
      hubZ = memberBuildings.reduce((s, b) => s + b.cz, 0) / memberBuildings.length;
    }

    // 环岛 28 个方向择最优深水岸线（岸头平整无屋、向外 10~26m 即达真实开阔深水）
    let bestRay = null;
    let bestRayScore = -Infinity;
    const maxMarch = Math.max(surface.rx, surface.rz) + 34;

    for (let aStep = 0; aStep < 28; aStep++) {
      const ang = (aStep / 28) * TAU;
      const dirX = Math.cos(ang), dirZ = Math.sin(ang);
      let shoreR = null;
      let waterR = null;
      for (let r = 4; r <= maxMarch; r += 2.0) {
        const px = surface.x + dirX * r;
        const pz = surface.z + dirZ * r;
        const g = groundAt(px, pz);
        if (g >= 0.76) {
          shoreR = r;
          waterR = null;
        } else if (shoreR !== null && r - shoreR >= 9.5 && r - shoreR <= 26) {
          if (isOpenWater(px, pz, 5.5, -0.25)) {
            waterR = r;
            break;
          }
        } else if (shoreR !== null && r - shoreR > 26) {
          break;
        }
      }
      if (shoreR === null || waterR === null) continue;

      const sx = surface.x + dirX * shoreR;
      const sz = surface.z + dirZ * shoreR;
      const tx = surface.x + dirX * waterR;
      const tz = surface.z + dirZ * waterR;

      if (groundAt.collisionGuard?.segmentHitsObstacle(sx,sz,tx,tz,2.7,'all'))continue;
      if (pointHitsBuildingEnvelope(sx, sz, 4.2)) continue;
      if (groundAt.collisionGuard?.pointInObstacle(sx, sz, 3.2)) continue;
      // 避开既有船只 12m 内，防止与吊脚水村原停泊渔舟重叠
      if (boats.some(b => Math.hypot(b.position.x - tx, b.position.z - tz) < 13.5)) continue;

      // 优先选择朝向陆岸/邻近主航道且栈桥短促利落的方位
      let mainlandBonus = 0;
      for (let mr = waterR + 45; mr <= waterR + 340; mr += 18) {
        const mg = groundAt(surface.x + dirX * mr, surface.z + dirZ * mr);
        if (mg >= 0.95) {
          mainlandBonus = (380 - (mr - waterR)) * 0.08;
          break;
        }
      }
      const distHub = Math.hypot(sx - hubX, sz - hubZ);
      const score = mainlandBonus - (waterR - shoreR) * 1.1 - distHub * 0.12;
      if (score > bestRayScore) {
        bestRayScore = score;
        bestRay = { sx, sz, tx, tz, dirX, dirZ, waterR };
      }
    }

    if (!bestRay) return;

    const pier = buildSongFerryPier({
      shoreX: bestRay.sx,
      shoreZ: bestRay.sz,
      tipX: bestRay.tx,
      tipZ: bestRay.tz,
      withWaitingPavilion: surface.rx >= 56 && surface.rz >= 26,
      withMooredBoat: true,
      seed: 10 + idx,
    });
    if (!pier) return;

    islandPiers.push({
      seed: idx,
      islandX: surface.x,
      islandZ: surface.z,
      houses: memberBuildings.length,
      ...pier,
    });
    newSites.push({
      kind: 'ferry-pier',
      scrollX: Math.round(worldToScrollX(pier.shoreX)),
      x: pier.shoreX,
      z: pier.shoreZ,
      houses: 0,
    });

    // 岛内步道：将码头岸口与岛上聚落外缘或既有村道顺畅连通
    let islandRoadTarget = null;
    let bestRoadDist = 95;
    for (const r of roads) {
      for (let s = 0; s < (r?.samples?.length ?? 0); s += 2) {
        const pt = r.samples[s];
        const ux = (pt[0] - surface.x) / (surface.rx + 8);
        const uz = (pt[2] - surface.z) / (surface.rz + 8);
        if (ux * ux + uz * uz > 1.0) continue;
        const d = Math.hypot(pt[0] - pier.landAnchor[0], pt[2] - pier.landAnchor[1]);
        if (d > 4.5 && d < bestRoadDist) {
          bestRoadDist = d;
          islandRoadTarget = [pt[0], pt[2]];
        }
      }
    }
    if (!islandRoadTarget && memberBuildings.length > 0) {
      // 若岛上尚无道路（如 [92, -60] 五户江心小岛），在屋前干地铺设村前步道直通码头！
      let bestFront = null;
      let bestFrontD = Infinity;
      for (const b of memberBuildings) {
        for (let a = 0; a < 8; a++) {
          const ang = (a / 8) * TAU;
          const fx = b.cx + Math.cos(ang) * (b.r + 3.2);
          const fz = b.cz + Math.sin(ang) * (b.r + 3.2);
          if (groundAt(fx, fz) < 0.80) continue;
          if (pointHitsBuildingEnvelope(fx, fz, 2.1)) continue;
          const d = Math.hypot(fx - pier.landAnchor[0], fz - pier.landAnchor[1]);
          if (d > 4.0 && d < bestFrontD) {
            bestFrontD = d;
            bestFront = [fx, fz];
          }
        }
      }
      islandRoadTarget = bestFront;
    }

    if (islandRoadTarget && groundAt(pier.landAnchor[0], pier.landAnchor[1]) >= 0.72) {
      const midX = (pier.landAnchor[0] + islandRoadTarget[0]) * 0.5;
      const midZ = (pier.landAnchor[1] + islandRoadTarget[1]) * 0.5;
      const wps = groundAt(midX, midZ) >= 0.75
        ? [pier.landAnchor, [midX, midZ], islandRoadTarget]
        : [pier.landAnchor, islandRoadTarget];
      routeSafeTransportRoad(wps, 1.95, mats.flagstoneRoad ?? mats.gravelRoad, 0.70);
    }

  });

  // Finish both shores before planning a crossing. Existing settlements,
  // boats and ramps get first use of the channel. Space routes by reach
  // so the first islands in map order cannot consume the whole service.
  const serviced=[];
  [...islandPiers].sort((a,b)=>b.houses-a.houses).forEach(pier=>{
    if (serviced.some(x=>Math.abs(x-pier.shoreX)<485)) return;
    const crossing = oppositeBank(pier, {
      ground: groundAt, boats, shuttles: [...southShuttles,...shoreRoutes],
      blocked: (x,z) => isInsideUrbanWalledCity(x,z) || pointHitsBuildingEnvelope(x,z,5.4),
      piers: [...islandPiers, ...mainlandPiers],
    });
    if (!crossing) return;
    const { shoreX, shoreZ, tipX, tipZ, from: ferryFrom, to: ferryTo, length: channelLen } = crossing;
    const mPier = buildSongFerryPier({
      shoreX, shoreZ, tipX, tipZ, withWaitingPavilion:true, withMooredBoat:false, seed:120+pier.seed,
    });
    if (!mPier) return;
    serviced.push(pier.shoreX);
    mainlandPiers.push(mPier);
    newSites.push({kind:'ferry-pier', scrollX:Math.round(worldToScrollX(shoreX)), x:shoreX, z:shoreZ, houses:0});
    // 将对岸接驳码头并入陆上主干路网
    let nearestMainRoad = null;
    let bestMRD = 240;
    for (const r of roads) {
      for (let s = 0; s < (r?.samples?.length ?? 0); s += 3) {
        const pt = r.samples[s];
        const d = Math.hypot(pt[0] - mPier.landAnchor[0], pt[2] - mPier.landAnchor[1]);
        if (d > 8 && d < bestMRD) {
          bestMRD = d;
          nearestMainRoad = [pt[0], pt[2]];
        }
      }
    }
    if (nearestMainRoad) {
      let canLink = true;
      for (let k = 1; k <= 7; k++) {
        const t = k / 8;
        const lx = THREE.MathUtils.lerp(mPier.landAnchor[0], nearestMainRoad[0], t);
        const lz = THREE.MathUtils.lerp(mPier.landAnchor[1], nearestMainRoad[1], t);
        if (groundAt(lx, lz) < 0.78) { canLink = false; break; }
      }
      if (canLink) {
        routeSafeTransportRoad([mPier.landAnchor, nearestMainRoad], 2.25, mats.gravelRoad ?? mats.dirtRoad, 0.75);
      }
    }

    // 生成往返横水渡船并挂载入 southShuttles
    if (createBoat && boatMaterials) {
      const initPhase = (ferryRoutes.length * 1.15) % TAU;
      const initT = (Math.sin(initPhase) + 1) * 0.5;
      const shuttleBoat = createBoat(boatMaterials, { canopy: true, action: 'pole' });
      shuttleBoat.scale.setScalar(0.94);
      shuttleBoat.position.set(
        THREE.MathUtils.lerp(ferryFrom[0], ferryTo[0], initT),
        0.25,
        THREE.MathUtils.lerp(ferryFrom[1], ferryTo[1], initT),
      );
      Object.assign(shuttleBoat.userData, {
        origin: shuttleBoat.position.clone(),
        phase: initPhase,
        speed: 0,
      });
      root.add(shuttleBoat);
      boats.push(shuttleBoat);
      const routeRec = {
        boat: shuttleBoat,
        from: ferryFrom,
        to: ferryTo,
        routeLen: channelLen,
        phase: initPhase,
        linearSpeed: 1.36, startDock:pier.plan, endDock:mPier.plan,
      };
      southShuttles.push(routeRec);
      ferryRoutes.push(routeRec);
    }
  });

  // ==========================================================================
  // 二、陆上聚落与盘山道出口「村村通」支线补齐（自动衔接主干官道，零断头村）
  // ==========================================================================
  const feederHubCandidates = [];
  for (const site of placedSites) {
    if (!site || !Number.isFinite(site.x) || !Number.isFinite(site.z)) continue;
    if (!['village', 'estate', 'town'].includes(site.kind)) continue;
    if (isInsideUrbanWalledCity(site.x, site.z)) continue;
    // 跳过江心洲岛（已由上方渡口系统处理）
    const onIsland = islandSurfaces.some(s => {
      const ux = (site.x - s.x) / (s.rx + 10);
      const uz = (site.z - s.z) / (s.rz + 10);
      return ux * ux + uz * uz <= 1.02;
    });
    if (!onIsland && groundAt(site.x, site.z) >= 1.0) {
      feederHubCandidates.push([site.x, site.z]);
    }
  }
  for (const trail of mountainSanctuaries?.mountainTrails ?? []) {
    const endPt = trail?.samples?.at(-1);
    if (endPt && !trail.joinedRoad && endPt[1] <= 5.5) {
      feederHubCandidates.push([endPt[0], endPt[2]]);
    }
  }

  for (const [hx, hz] of feederHubCandidates) {
    if (feederRoads.length >= 26) break;
    if (groundAt.collisionGuard?.pointNearRoad(hx, hz, 19)) continue;

    // 择聚落外缘无建筑干地作为支线起点
    let startPt = null;
    for (const rTry of [0, 10, 16, 22]) {
      for (let a = 0; a < 8; a++) {
        const ang = (a / 8) * TAU;
        const sx = hx + (rTry === 0 ? 0 : Math.cos(ang) * rTry);
        const sz = hz + (rTry === 0 ? 0 : Math.sin(ang) * rTry);
        if (groundAt(sx, sz) >= 0.95 && !pointHitsBuildingEnvelope(sx, sz, 3.2) && !groundAt.collisionGuard?.pointInObstacle(sx, sz, 2.4)) {
          startPt = [sx, sz];
          break;
        }
      }
      if (startPt) break;
    }
    if (!startPt) continue;

    let nearestRoadPt = null;
    let bestDist = 230;
    for (const r of roads) {
      const samples = r?.samples;
      if (!samples || samples.length < 3) continue;
      for (let i = 0; i < samples.length; i += 3) {
        const pt = samples[i];
        if (isInsideUrbanWalledCity(pt[0], pt[2])) continue;
        const d = Math.hypot(pt[0] - startPt[0], pt[2] - startPt[1]);
        if (d > 18 && d < bestDist) {
          bestDist = d;
          nearestRoadPt = [pt[0], pt[2]];
        }
      }
    }
    if (!nearestRoadPt) continue;

    // 采样检验中途无河流深沟与悬崖陡坎
    const waypoints = [startPt];
    const segSteps = Math.max(4, Math.ceil(bestDist / 16));
    let dryTraversable = true;
    let prevG = groundAt(startPt[0], startPt[1]);
    for (let s = 1; s < segSteps; s++) {
      const t = s / segSteps;
      const sway = Math.sin(t * Math.PI) * Math.min(9.0, bestDist * 0.06) * ((Math.round(hx) % 2 === 0) ? 1 : -1);
      const dx = nearestRoadPt[0] - startPt[0], dz = nearestRoadPt[1] - startPt[1];
      const len = Math.hypot(dx, dz) || 1;
      const mx = THREE.MathUtils.lerp(startPt[0], nearestRoadPt[0], t) + (-dz / len) * sway;
      const mz = THREE.MathUtils.lerp(startPt[1], nearestRoadPt[1], t) + (dx / len) * sway;
      const mg = groundAt(mx, mz);
      const stepSpan = Math.max(2.0, bestDist / segSteps);
      if (mg < 0.85 || mg > 28 || Math.abs(mg - prevG) / stepSpan > 0.19 || groundAt.isNearWaterfall?.(mx, mz, 8)) {
        dryTraversable = false;
        break;
      }
      prevG = mg;
      waypoints.push([mx, mz]);
    }
    if (!dryTraversable) continue;
    waypoints.push(nearestRoadPt);

    const added = routeSafeTransportRoad(waypoints, 2.20, mats.gravelRoad ?? mats.dirtRoad, 0.82);
    if (added.length > 0) feederRoads.push(...added);
  }

  // ==========================================================================
  // 三、北宋官道急递铺驿站与十里长亭茶寮（含三间敞轩茶寮、「驿」字望旗、拴马石桩、饮马槽、驿马与里程石碑）
  // ==========================================================================
  const postStationAnchors = [
    [-6450, 960],
    [-3820, 990],
    [-1280, 820],
    [720, 960],
    [2320, 940],
    [3820, 980],
    [6850, 980],
    [-1650, -1580],
  ];

  postStationAnchors.forEach(([targetX, targetZ], pIdx) => {
    let bestCandidate = null;
    let bestDistSq = 950 * 950;

    for (const r of roads) {
      const samples = r?.samples;
      if (!samples || samples.length < 10 || (r.width ?? 2) < 2.1) continue;
      for (let i = 4; i < samples.length - 4; i += 4) {
        const pt = samples[i];
        const dx0 = pt[0] - targetX, dz0 = pt[2] - targetZ;
        const dSq = dx0 * dx0 + dz0 * dz0;
        if (dSq >= bestDistSq) continue;
        if (isInsideUrbanWalledCity(pt[0], pt[2])) continue;

        const a = samples[i - 2], b = samples[i + 2];
        const tx = b[0] - a[0], tz = b[2] - a[2];
        const tLen = Math.hypot(tx, tz);
        if (tLen < 1.0) continue;
        const nx = -tz / tLen, nz = tx / tLen;

        for (const side of [1, -1]) {
          const sx = pt[0] + nx * side * 7.8;
          const sz = pt[2] + nz * side * 7.8;
          if (isInsideUrbanWalledCity(sx, sz)) continue;
          if (groundAt.isInPaddy?.(sx, sz, 6.5)) continue;
          if (groundAt.isNearWaterfall?.(sx, sz, 10)) continue;
          if (pointHitsBuildingEnvelope(sx, sz, 9.5)) continue;
          if (groundAt.collisionGuard?.pointInObstacle(sx, sz, 6.2)) continue;
          if (postStations.some(ps => Math.hypot(ps.x - sx, ps.z - sz) < 600)) continue;

          // 四角平坦校验
          let minG = Infinity, maxG = -Infinity;
          for (const ox of [-4.2, 4.2]) {
            for (const oz of [-3.4, 3.4]) {
              const g = groundAt(sx + ox, sz + oz);
              if (g < minG) minG = g;
              if (g > maxG) maxG = g;
            }
          }
          if (minG < 1.25 || maxG > 18.0 || maxG - minG > 1.35) continue;

          bestDistSq = dSq;
          bestCandidate = {
            sx,
            sz,
            roadWidth:r.width??2.1,
            yaw: side > 0 ? Math.atan2(-nx, -nz) : Math.atan2(nx, nz),
            minG,
            maxG,
            roadSamples: samples,
          };
        }
      }
    }

    if (!bestCandidate) return;
    const {sx,sz,yaw,roadSamples,roadWidth}=bestCandidate;
    const p=relayStation(sx,sz,yaw,pIdx,groundAt);
    reserveStation(p,groundAt);
    postStations.push(p);
    dispatches.push({site:p,samples:roadSamples,width:roadWidth});
    const floorY=p.y;

    // 高耸「驿」字招幌望杆与夜航风灯
    const cYaw = Math.cos(yaw), sYaw = Math.sin(yaw);
    const toStationWorld = (lx, lz) => [sx + lx * cYaw + lz * sYaw, sz - lx * sYaw + lz * cYaw];
    const [flagWx,flagWz]=toStationWorld(4.825,2.369);
    beam(staticGroup, [flagWx, floorY - 0.2, flagWz], [flagWx, floorY + 5.35, flagWz], 0.075, transportMats.cypressDark, 7);
    beam(
      staticGroup,
      [flagWx, floorY + 5.18, flagWz],
      [flagWx + sYaw * 1.15, floorY + 5.18, flagWz + cYaw * 1.15],
      0.042,
      transportMats.cedarWarm,
      5,
    );
    signs.hang(flagWx+sYaw*.62,floorY+5.14,flagWz+cYaw*.62,yaw,pIdx*1.3,true);
    newSites.push({
      kind: 'post-station',
      scrollX: Math.round(worldToScrollX(sx)),
      x: sx,
      z: sz,
      houses: 1,
    });
  });

  // ==========================================================================
  // 四、大江主航道与津渡口宋式木构望火航标灯台
  // ==========================================================================
  const beaconProbes = [
    [-7400, 210], [-4850, 220], [-2100, 140], [-120, 45],
    [1380, 145], [3580, 185], [5200, 240], [7250, 150],
  ];
  const activeLanes=[...southShuttles,...shoreRoutes];
  beaconProbes.forEach(([bx0, bz0], bIdx) => {
    let chosenZ = null;
    for (let shift = 0; shift <= 160; shift += 16) {
      for (const sSign of [1, -1]) {
        const zTry = bz0 + (shift === 0 ? 0 : sSign * shift);
        if (isOpenWater(bx0, zTry, 8.5, -0.28)&&!activeLanes.some(r=>nearLane(bx0,zTry,r,7))) {
          chosenZ = zTry;
          break;
        }
      }
      if (chosenZ !== null) break;
    }
    if (chosenZ === null) return;

    for(const u of [-.583,.583])for(const v of [-.583,.583]){
      pilingWaterPoints.push([bx0+u,0,chosenZ+v,.104]);
    }
    groundAt.collisionGuard?.registerObstacle({x:bx0,z:chosenZ,width:1.72,depth:1.72,
      kind:'river-beacon',ref:{userData:{hasPhysicalWalls:true}}});
    riverBeacons.push({x:bx0,z:chosenZ,index:bIdx,yaw:0});
  });

  consolidate(staticGroup);
  let transportTime=0;
  function update(dt,eye,wind=.1){
    if(!(dt>0))return;
    transportTime+=dt;
    signs.update(transportTime,eye,wind);
  }

  const dynamicExclusions=signs.flags.map(b=>b.mesh);

  return {
    root,
    staticGroup,
    islandPiers,
    mainlandPiers,
    piers:[...islandPiers,...mainlandPiers].map(b=>b.plan),
    ferryRoutes,
    feederRoads,
    postStations,dispatches,
    riverBeacons,
    placedSites: newSites,
    dynamicExclusions,
    update,
  };
}
