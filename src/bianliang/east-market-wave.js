import { MathUtils, Vector3 } from 'three/webgpu';

const { clamp, smoothstep } = MathUtils;
const calls = {
  tea: ['茶博士', '客官早，头一壶水才开！', '走累了？过来吃盏茶。', '夜凉，喝口热茶再走。', '这盏茶的香气，隔街都闻得见。'],
  food: ['蒸饼摊主', '早啊，头一屉刚出笼！', '蒸饼还热，来一个？', '赶夜市的？还剩半屉呢。', '香得很！我又折回来买了一回。'],
  cloth: ['布商', '早，来瞧瞧新到的绢？', '客官，往亮处看这匹绢！', '趁天还亮，来挑个花色吧。', '你瞧，这颜色衬不衬人？'],
  fruit: ['果贩', '早啊，果子还带着露水呢。', '来，拣颗熟透的尝尝！', '快收筐了，给你多添一颗。', '我挑了半筐，要不要尝一颗？'],
};

function line(scene, seller, hour) {
  const words = calls[scene.stall.kind];
  const busy = scene.t >= .285 && scene.t < .51;
  if (seller) {
    const text = busy && !scene.wait ? '客官慢些，容我招呼完这位。'
      : words[hour < 9 ? 1 : hour < 18 ? 2 : 3];
    return words[0] + '　「' + text + '」';
  }
  const text = scene.wait ? '你先请，我再挑挑。' : busy ? '哎，容我先接稳了。' : words[4];
  return '顾客　「' + text + '」';
}

// The actor's rest pose faces local +Z. Keep feet planted or walking on their
// existing path and turn only as far as the head can comfortably follow.
function gaze(scene, person, x, z) {
  const { stall } = scene;
  const dx = (x - stall.x) * -stall.side - person.actor.position.x;
  const dz = (z - stall.z) * -stall.side - person.actor.position.z;
  const angle = Math.atan2(dx, dz) - person.actor.rotation.y;
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}

export function createMarketWaves(scenes, groundY, stats) {
  const eye = new Vector3(), cameraEye = new Vector3(), face = new Vector3(), ndc = new Vector3();
  let pending = null;

  // Check the screen, the market geometry and both participants' facing only
  // on a wave and when the respondent looks up. No per-frame crowd raycasting.
  function candidate(scene, person, player, camera, clearSight) {
    if (!scene.root.visible || !person.actor.visible || scene.blind.visible ||
        scene.root.userData.phase === 'closing') return Infinity;
    const [x, y, z] = player.position;
    if (Math.abs(y - groundY) > .95 || player.walkAirborne) return Infinity;
    person.rig.nodes.head.getWorldPosition(face);
    const dx = face.x - x, dz = face.z - z, d2 = dx * dx + dz * dz;
    if (d2 < .28 ** 2 || d2 > 7.5 ** 2) return Infinity;
    if (dx * Math.sin(player.yaw) - dz * Math.cos(player.yaw) < .36 * Math.sqrt(d2)) return Infinity;
    if (Math.abs(gaze(scene, person, x, z)) > 1.74) return Infinity;
    ndc.copy(face).project(camera);
    if (Math.abs(ndc.x) > .97 || Math.abs(ndc.y) > .97 || Math.abs(ndc.z) > 1) return Infinity;
    if (clearSight && (!clearSight(eye.set(x, y + 1.6, z), face) || !clearSight(cameraEye, face))) return Infinity;
    return d2;
  }

  function select(player, camera, clearSight) {
    camera.getWorldPosition(cameraEye);
    let nearest = Infinity, choice = null;
    for (const scene of scenes) {
      if (Math.abs(player.position[0] - scene.stall.x) > 12) continue;
      for (const person of [scene.seller, scene.buyer]) {
        const d2 = candidate(scene, person, player, camera, clearSight);
        if (d2 < nearest) {
          nearest = d2;
          choice = { scene, person };
        }
      }
    }
    return choice;
  }

  function answerWave(player, camera, say, clearSight) {
    if (pending || !camera?.isCamera || !Number.isFinite(player?.yaw)) return false;
    const target = select(player, camera, clearSight);
    if (!target) return false;
    const delay = .4 + ((target.scene.stall.index * 3 + target.person.color + stats.replies) % 6) * .045;
    pending = {
      ...target, player, camera, say, clearSight, elapsed: -delay,
      startX: player.position[0], startZ: player.position[2], yaw: player.yaw,
      focus: 0, raise: 0, turn: 0, nod: 0, sway: 0,
    };
    return true;
  }

  function cancel() {
    pending.person.reply = null;
    pending = null;
  }

  function update(dt, hero, hour) {
    const r = pending;
    if (!r) return;
    const { player, camera } = r;
    const [x, y, z] = player.position;
    r.elapsed += dt;
    const age = r.elapsed;
    if (age > 1.55 || hero?.active === false || Math.abs(y - groundY) > 1 ||
        !r.scene.root.visible || !r.person.actor.visible || r.scene.root.userData.phase === 'closing' ||
        Math.abs(r.scene.stall.x - x) > 13 || Math.abs(r.scene.stall.z - z) > 11) return cancel();
    if (age < 0) return;
    if (!r.person.reply) {
      if ((x - r.startX) ** 2 + (z - r.startZ) ** 2 > .85 ** 2 || Math.cos(player.yaw - r.yaw) < .45) return cancel();
      // A passing customer may already have walked past during the hero's wind-up.
      const current = select(player, camera, r.clearSight);
      if (!current) return cancel();
      Object.assign(r, current);
      r.person.reply = r;
      r.hand = gaze(r.scene, r.person, x, z) > .18 ? 0 : 1;
      stats.replies++;
      r.say?.(line(r.scene, r.person === r.scene.seller, hour), 3);
    }
    const angle = gaze(r.scene, r.person, x, z);
    if (Math.abs(angle) < 2.3) r.turn = clamp(angle, -.99, .99);
    r.focus = smoothstep(age, 0, .23) - smoothstep(age, 1, 1.53);
    r.nod = -.085 + .32 * (smoothstep(age, .22, .43) - smoothstep(age, .45, .75));
    r.raise = smoothstep(age, .1, .43) - smoothstep(age, .99, 1.39);
    r.sway = .087 * Math.sin((age - .43) * 12.8);
  }
  return { answerWave, update };
}
