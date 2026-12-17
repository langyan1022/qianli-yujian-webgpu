import * as THREE from 'three/webgpu';
import { uploadInstances } from './instance-upload.js';
import { createBoatWakeTSLMaterial } from './tsl/vfx-world-node.js';
import { createCraneGeometries } from './song-creatures.js';
import { getGlobalWindState } from './wind-field.js';

const TAU = Math.PI * 2;
const modulo = value => ((value % 1) + 1) % 1;
const WAKE_SEGMENTS = 18;

function buildWaterBoxGrid(colliders, cellSize = 64) {
  const grid = new Map();
  const maxPad = 6;
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    if (c.type !== 'box' || c.min[1] >= 3.2 || c.max[1] <= -0.4) continue;
    const gx0 = Math.floor((c.min[0] - maxPad) / cellSize);
    const gx1 = Math.floor((c.max[0] + maxPad) / cellSize);
    const gz0 = Math.floor((c.min[2] - maxPad) / cellSize);
    const gz1 = Math.floor((c.max[2] + maxPad) / cellSize);
    for (let gx = gx0; gx <= gx1; gx++) {
      for (let gz = gz0; gz <= gz1; gz++) {
        const k = `${gx},${gz}`;
        let arr = grid.get(k);
        if (!arr) { arr = []; grid.set(k, arr); }
        arr.push(c);
      }
    }
  }
  return { grid, cellSize };
}

function waterRoute(boat, index, groundAt, colliders, waterBoxIndex = null) {
  const preset=boat.userData.precomputedRoute;
  if(preset){
    let clear=true;
    if(groundAt.nearFerry)for(let i=0;i<preset.length;i+=2){
      const p=preset.curve.getPointAt(i/preset.length);
      if(groundAt.nearFerry(p.x,p.z,3.874)){clear=false;break;}
    }
    if(clear)return preset;
  }
  const origin = boat.userData.origin;
  const point = new THREE.Vector3();
  const isInland = Boolean(boat.userData.inlandWater);
  const bankClearance = isInland ? 2.6 : 7;
  const colliderPad = isInland ? 3.2 : 5;
  const { grid: boxGrid, cellSize } = waterBoxIndex || buildWaterBoxGrid(colliders);
  const waterClear = (x, z) => {
    if(groundAt.nearFishingWharf?.(x,z,colliderPad)||groundAt.nearFerry?.(x,z,colliderPad))return false;
    for (let side = 0; side < 9; side++) {
      const angle = side / 8 * TAU, radius = side === 8 ? 0 : bankClearance;
      if (groundAt(x + Math.cos(angle) * radius, z + Math.sin(angle) * radius) > -.08) return false;
    }
    const bucket = boxGrid.get(`${Math.floor(x / cellSize)},${Math.floor(z / cellSize)}`);
    if (!bucket) return true;
    for (let i = 0; i < bucket.length; i++) {
      const c = bucket[i];
      if (x > c.min[0] - colliderPad && x < c.max[0] + colliderPad && z > c.min[2] - colliderPad && z < c.max[2] + colliderPad) {
        return false;
      }
    }
    return true;
  };
  const offsets = isInland
    ? [
        [0, 0], [16, 0], [-16, 0], [0, 14], [0, -14], [26, 16], [-26, -16],
        [0, 40], [0, -40], [55, 25], [-55, 25],
      ]
    : [
        [0, 0], [0, 40], [0, -40], [55, 25], [-55, 25], [0, 85],
        [0, -85], [95, 0], [-95, 0], [0, 135], [0, -135], [140, 45], [-140, 45],
      ];
  const radii = isInland ? [46, 30, 22, 16, 12, 8] : [64, 46, 30, 22];
  const orientations = [0, Math.PI * .5, Math.PI * .25, -Math.PI * .25];
  for (const [dx, dz] of offsets) {
    for (const radius of radii) {
      for (const rot of orientations) {
        const cr = Math.cos(rot), sr = Math.sin(rot);
        const vertices = Array.from({length: 12}, (_, i) => {
          const angle = i / 12 * TAU;
          const lx = Math.cos(angle) * radius;
          const lz = Math.sin(angle) * radius * (isInland ? .55 : .42);
          return new THREE.Vector3(
            origin.x + dx + lx * cr - lz * sr,
            0,
            origin.z + dz + lx * sr + lz * cr,
          );
        });
        const curve = new THREE.CatmullRomCurve3(vertices, true, 'centripetal');
        curve.arcLengthDivisions = 256;
        const length = curve.getLength(), count = Math.ceil(length / 2);
        let clear = true;
        for (let sample = 0; sample < count; sample++) {
          curve.getPointAt(sample / count, point);
          if (!waterClear(point.x, point.z)) { clear = false; break; }
        }
        if (clear) return {curve, length, phase: modulo(boat.userData.phase / TAU), speed: (isInland ? 0.92 : 1.15) + (index % 5) * .12};
      }
    }
  }
  if (isInland) return null;
  throw new Error(`Boat ${index} has no continuous navigable water route.`);
}

function createWake(count) {
  const positions = new Float32Array(count * 2 * (WAKE_SEGMENTS + 1) * 2 * 3);
  const uv = [], indices = [];
  for (let boat = 0; boat < count; boat++) for (let side = 0; side < 2; side++) {
    const start = (boat * 2 + side) * (WAKE_SEGMENTS + 1) * 2;
    for (let i = 0; i <= WAKE_SEGMENTS; i++) {
      uv.push(0, i / WAKE_SEGMENTS, 1, i / WAKE_SEGMENTS);
      if (i < WAKE_SEGMENTS) {
        const n = start + i * 2;
        indices.push(n, n + 2, n + 1, n + 1, n + 2, n + 3);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3).setUsage(THREE.StreamDrawUsage));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  const material = createBoatWakeTSLMaterial({ colorHex: [0.79, 0.87, 0.75], opacity: 0.38, freq: 58.0, speed: 2.8 });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'moving-boat-wakes';
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  return mesh;
}

function createFlocks(root) {
  const definitions = [
    {center: [-250, 72, 160], radius: [115, 48], speed: 10.5, count: 7},
    {center: [-175, 185, -220], radius: [150, 86], speed: 12, count: 5},
    {center: [530, 86, 95], radius: [170, 66], speed: 11, count: 7},
    {center: [-1530, 148, 125], radius: [290, 120], speed: 14, count: 7},
    {center: [1660, 175, 235], radius: [270, 110], speed: 13, count: 7},
    {center: [-2310, 420, -560], radius: [255, 120], speed: 14, count: 5},
    {center: [3150, 118, 190], radius: [310, 130], speed: 12.5, count: 7},
    {center: [5900, 92, 120], radius: [360, 150], speed: 11.5, count: 7},
    // 低空掠水白鹭与绕城穿镇春燕飞鸟群（贴近江面、荷塘、镜面水田与清溪县城/乡镇屋脊！）
    {center: [-305, 11, 35], radius: [85, 42], speed: 9.2, count: 6, minClearance: 5.5},
    {center: [165, 16, 735], radius: [95, 48], speed: 9.5, count: 7, minClearance: 6.5},
    {center: [165, 28, 862], radius: [88, 68], speed: 10.2, count: 6, minClearance: 14.0},
    {center: [585, 10, 155], radius: [82, 38], speed: 9.0, count: 6, minClearance: 5.0},
    {center: [-1680, 13, 360], radius: [115, 58], speed: 9.4, count: 6, minClearance: 5.5},
    {center: [1620, 14, 210], radius: [120, 62], speed: 9.6, count: 6, minClearance: 5.5},
    {center: [490, 18, 1085], radius: [92, 54], speed: 9.8, count: 6, minClearance: 10.5},
    {center: [3140, 18, 1050], radius: [110, 64], speed: 9.8, count: 6, minClearance: 10.5},
    {center: [-3540, 17, 1020], radius: [105, 58], speed: 9.4, count: 6, minClearance: 10.0},
    {center: [7140, 16, 1010], radius: [108, 60], speed: 9.6, count: 6, minClearance: 9.5},
    // 锦溪水城、云朔山城、北境边镇与全卷旷野林泽盘旋仙鹤/鸿雁群
    {center: [4360, 26, 980], radius: [125, 84], speed: 10.0, count: 8, minClearance: 13.5},
    {center: [4360, 14, 770], radius: [98, 46], speed: 9.2, count: 7, minClearance: 6.5},
    {center: [-4680, 48, -1580], radius: [135, 92], speed: 11.4, count: 8, minClearance: 16.0},
    {center: [-8610, 24, -435], radius: [110, 62], speed: 10.4, count: 7, minClearance: 11.0},
    {center: [-1120, 32, -1650], radius: [120, 74], speed: 10.2, count: 7, minClearance: 12.0},
    {center: [8120, 30, -1520], radius: [130, 78], speed: 11.2, count: 8, minClearance: 11.0},
    {center: [-6450, 68, 220], radius: [240, 110], speed: 12.2, count: 7, minClearance: 9.0},
    {center: [-4850, 56, 380], radius: [210, 95], speed: 11.6, count: 7, minClearance: 8.5},
    {center: [-2650, 22, 920], radius: [145, 72], speed: 9.8, count: 6, minClearance: 8.0},
    {center: [-680, 24, 1020], radius: [135, 68], speed: 9.6, count: 6, minClearance: 8.0},
    {center: [2150, 22, 980], radius: [150, 76], speed: 9.8, count: 7, minClearance: 8.0},
    {center: [5450, 26, 960], radius: [165, 82], speed: 10.2, count: 7, minClearance: 8.0},
    {center: [7850, 64, 260], radius: [230, 105], speed: 12.0, count: 7, minClearance: 9.0},
    {center: [3420, 88, -1540], radius: [195, 92], speed: 11.8, count: 6, minClearance: 12.0},
    {center: [-6900, 76, -1560], radius: [210, 96], speed: 12.0, count: 6, minClearance: 12.0},
    {center: [920, 115, -340], radius: [185, 88], speed: 11.5, count: 6, minClearance: 14.0},
  ];
  const birds = [], flocks = definitions.map((definition, index) => {
    const curve = new THREE.CatmullRomCurve3(Array.from({length: 12}, (_, i) => {
      const angle = i / 12 * TAU;
      return new THREE.Vector3(definition.center[0] + Math.cos(angle) * definition.radius[0],
        definition.center[1] + Math.sin(angle * 2) * 9, definition.center[2] + Math.sin(angle) * definition.radius[1]);
    }), true, 'centripetal');
    curve.arcLengthDivisions = 256;
    const flock = {...definition, curve, length: curve.getLength(), phase: index * .19, birds: []};
    for (let i = 0; i < definition.count; i++) {
      const bird = new THREE.Group(); bird.name = `ambient-bird-${index}-${i}`;
      bird.scale.setScalar(.92 + (i % 3) * .09); bird.userData = {flock: index, rank: i, wingAngle: 0};
      // Only the three instanced meshes draw. The simulation already
      // composes the local body and wing transforms for visible birds.
      birds.push(bird); flock.birds.push(bird);
    }
    return flock;
  });
  const craneGeoms = createCraneGeometries();
  const material = new THREE.MeshStandardMaterial({vertexColors: true, roughness: .82, side: THREE.DoubleSide});
  const body = new THREE.InstancedMesh(craneGeoms.body, material, birds.length);
  const left = new THREE.InstancedMesh(craneGeoms.leftWing, material, birds.length);
  const right = new THREE.InstancedMesh(craneGeoms.rightWing, material, birds.length);
  for (const [name, object] of [['body', body], ['left-wing', left], ['right-wing', right]]) {
    object.name = `flock-${name}`; object.frustumCulled = false; object.instanceMatrix.setUsage(THREE.StreamDrawUsage); root.add(object);
  }
  return {flocks, birds, body, left, right};
}

export function createAmbientLife(parent, boats, groundAt, colliders, ferries=[]) {
  const root = new THREE.Group(); root.name = 'river-and-sky-life'; parent.add(root);
  const moving = [];
  const routes = [];
  const waterBoxIndex = buildWaterBoxGrid(colliders);
  boats.filter(boat => boat.userData.speed > 0 && !boat.userData.canalShuttle && !boat.userData.isGrandTreasureShip).forEach((boat, index) => {
    const route = waterRoute(boat, index, groundAt, colliders, waterBoxIndex);
    if (!route) {
      boat.userData.speed = 0;
      return;
    }
    boat.name = `travelling-fishing-boat-${moving.length}`;
    boat.userData.route = route;
    boat.userData.speed = route.speed;
    moving.push(boat);
    routes.push(route);
  });
  const wakes = createWake(moving.length+ferries.length); root.add(wakes);
  const flockSystem = createFlocks(root);
  const point = new THREE.Vector3(), tangent = new THREE.Vector3(), ahead = new THREE.Vector3();
  const rotation = new THREE.Matrix4(), matrix = new THREE.Matrix4();
  const noopBoatMatrix = () => {};
  let elapsed = 0;

  function render(viewer,boatRange=720,dt=0) {
    const hasViewer = Boolean(viewer && Number.isFinite(viewer.x) && Number.isFinite(viewer.z));
    const vx = hasViewer ? viewer.x : 0;
    const vz = hasViewer ? viewer.z : 0;
    const BOAT_CULL_R2 = boatRange * boatRange;
    const WAKE_CULL_R2 = Math.min(680 * 680, BOAT_CULL_R2);
    const FLOCK_CULL_R2 = 880 * 880;

    const wind = getGlobalWindState();
    const wStr = wind.strength;
    const waveHeave = 0.036 + wStr * 0.125;
    const wavePitch = 0.010 + wStr * 0.044;
    const waveRoll = 0.018 + wStr * 0.068;

    for (const boat of boats) {
      if (boat.userData?.isGrandTreasureShip) continue;
      const {route, hasSail, phase = 0} = boat.userData;
      if (route) {
        // Integrate the wind over this step only. Scaling the entire journey
        // by today's gust used to teleport sails and leave their foam behind.
        const speed = hasSail ? THREE.MathUtils.clamp(1 + (boat.userData.lastTailwind ?? 0) * wStr * .42, .75, 1.48) : 1;
        const travel = dt ? (boat.userData.travel ?? 0) + route.speed * dt * speed : 0;
        const progress = modulo(route.phase + travel / route.length);
        boat.userData.travel = travel;
        boat.userData.routeDistance = progress * route.length;
        // A boat outside the radius can sail back in without the camera moving.
        route.curve.getPointAt(progress, point);
        boat.position.x = point.x;
        boat.position.z = point.z;
      }
      if (hasViewer) {
        const dx = boat.position.x - vx, dz = boat.position.z - vz;
        const inRange = (dx * dx + dz * dz) <= BOAT_CULL_R2;
        boat.visible = inRange;
        if (!inRange) {
          boat.updateMatrixWorld = noopBoatMatrix;
          continue;
        }
        if (boat.updateMatrixWorld === noopBoatMatrix) {
          delete boat.updateMatrixWorld;
          boat.updateMatrixWorld(true);
        }
      } else {
        boat.visible = true;
        if (boat.updateMatrixWorld === noopBoatMatrix) delete boat.updateMatrixWorld;
      }
      let crossWind = 0;
      if (route) {
        route.curve.getTangentAt(boat.userData.routeDistance / route.length, tangent);
        boat.userData.lastTailwind = tangent.x * wind.dirX + tangent.z * wind.dirZ;
        crossWind = tangent.x * wind.dirZ - tangent.z * wind.dirX;
        boat.rotation.y = Math.atan2(-tangent.x, -tangent.z);
      }
      const baseWaterY = boat.userData.baseWaterY ?? .25;
      const heel = hasSail ? crossWind * wStr * 0.14 : 0;
      boat.position.y = baseWaterY + Math.sin(elapsed * (1.4 + wStr * 1.4) + phase) * waveHeave;
      boat.rotation.x = Math.sin(elapsed * (1.1 + wStr * 1.2) + phase) * wavePitch;
      boat.rotation.z = heel + Math.sin(elapsed * (1.5 + wStr * 1.3) + phase) * waveRoll;
      if(!boat.userData.canalShuttle)boat.userData.animate?.(elapsed, viewer);
    }
    const positions = wakes.geometry.attributes.position;
    // UVs and indices are identical for every pair of ribbons. Pack the
    // visible pairs first and never submit an old trail from a distant boat.
    let pairs = 0;
    for (let index = 0; index < moving.length+ferries.length; index++) {
      const ferry=ferries[index-moving.length];
      const boat = ferry?.boat ?? moving[index], route = routes[index];
      if (hasViewer) {
        const dx = boat.position.x - vx, dz = boat.position.z - vz;
        if (dx * dx + dz * dz > WAKE_CULL_R2) continue;
      }
      const slot = pairs++;
      const progress = ferry ? 0 : boat.userData.routeDistance / route.length;
      if (ferry) tangent.set(-Math.sin(boat.rotation.y),0,-Math.cos(boat.rotation.y));
      for (let sample = 0; sample <= WAKE_SEGMENTS; sample++) {
        const t = sample / WAKE_SEGMENTS, distance = 3.1 * boat.scale.x + t * 20;
        if(ferry){
          // A wake cannot predate departure, run across the jetty or
          // sweep across the bank as the boat turns on the spot.
          point.copy(boat.position).addScaledVector(tangent,-Math.min(distance,ferry.covered+2.728));
        }else{
          const at = modulo(progress - distance / route.length);
          route.curve.getPointAt(at, point);
          route.curve.getTangentAt(at, tangent);
        }
        const spread = boat.scale.x * .7 + t * (ferry?2.325:4.2);
        const width = (.2 + t * .48)*(ferry?ferry.wake*THREE.MathUtils.smoothstep(ferry.covered,distance-3,distance+1):1);
        for (let side = 0; side < 2; side++) for (let edge = 0; edge < 2; edge++) {
          const offset = (side === 0 ? -1 : 1) * (spread + (edge - .5) * width);
          const vertex = ((slot * 2 + side) * (WAKE_SEGMENTS + 1) + sample) * 2 + edge;
          positions.setXYZ(vertex, point.x - tangent.z * offset, .005, point.z + tangent.x * offset);
        }
      }
    }
    wakes.visible = pairs > 0;
    wakes.geometry.setDrawRange(0, pairs * 2 * WAKE_SEGMENTS * 6);
    if (pairs) {
      positions.clearUpdateRanges();
      positions.addUpdateRange(0, pairs * 4 * (WAKE_SEGMENTS + 1) * 3);
      positions.needsUpdate = true;
    }
    wakes.material.uniforms.time.value = elapsed;

    let activeBirds = 0;
    for (const flock of flockSystem.flocks) {
      if (hasViewer) {
        const fdx = flock.center[0] - vx, fdz = flock.center[2] - vz;
        const lim = 880 + Math.max(flock.radius[0], flock.radius[1]);
        if (fdx * fdx + fdz * fdz > lim * lim) continue;
      }
      const progress = modulo(flock.phase + elapsed * flock.speed / flock.length);
      flock.curve.getPointAt(progress, point); flock.curve.getTangentAt(progress, tangent);
      flock.curve.getTangentAt(modulo(progress + .002), ahead);
      if (hasViewer) {
        const pdx = point.x - vx, pdz = point.z - vz;
        if (pdx * pdx + pdz * pdz > FLOCK_CULL_R2) continue;
      }
      const yaw = Math.atan2(-tangent.x, -tangent.z), nextYaw = Math.atan2(-ahead.x, -ahead.z);
      const turn = Math.atan2(Math.sin(nextYaw - yaw), Math.cos(nextYaw - yaw));
      for (const bird of flock.birds) {
        const rank = bird.userData.rank, row = Math.ceil(rank / 2), side = rank % 2 ? -1 : 1;
        const lateral = row * 3.4 * side, trailing = row * 4.2;
        const x = point.x - tangent.z * lateral - tangent.x * trailing;
        const z = point.z + tangent.x * lateral - tangent.z * trailing;
        const clearance = flock.minClearance ?? 18;
        bird.position.set(x, Math.max(point.y + Math.sin(elapsed * .9 + rank) * .6, groundAt(x, z) + clearance), z);
        bird.rotation.set(Math.asin(tangent.y), yaw, THREE.MathUtils.clamp(-turn * 9, -.35, .35), 'YXZ');
        const glide = THREE.MathUtils.smoothstep(Math.sin(elapsed * .43 + rank * .4), -.15, .3);
        const flap = .1 + Math.sin(elapsed * (6.2 + rank * .13) + rank * .73) * (.55 * (1 - glide) + .055);
        bird.userData.wingAngle = flap;
        bird.updateMatrix(); flockSystem.body.setMatrixAt(activeBirds, bird.matrix);
        rotation.makeRotationZ(-flap); matrix.multiplyMatrices(bird.matrix, rotation); flockSystem.left.setMatrixAt(activeBirds, matrix);
        rotation.makeRotationZ(flap); matrix.multiplyMatrices(bird.matrix, rotation); flockSystem.right.setMatrixAt(activeBirds, matrix);
        activeBirds++;
      }
    }
    for (const object of [flockSystem.body, flockSystem.left, flockSystem.right]) {
      object.count = activeBirds;
      object.visible = activeBirds > 0;
      if (activeBirds > 0) uploadInstances(object);
    }
  }

  function update(dt, viewer, boatRange) {
    if (!Number.isFinite(dt) || dt < 0) throw new RangeError('Ambient animation dt must be finite and nonnegative.');
    if (dt === 0) return;
    elapsed += dt; render(viewer,boatRange,dt);
  }
  render(null);
  return {root, update, boats, birds: flockSystem.birds, routes, wakes, flocks: flockSystem.flocks};
}

