import {worldTime} from '../world-time.js';
import { seatOnSword } from '../shared-flight.js';
import { AnimationMixer, Box3, Group, MathUtils, Vector3 } from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { bindHeroDetail, HD_HERO } from '../hero-detail.js';
import { createHeroMotion } from '../hero-motion.js';
import { valleyFace } from './face.js';
import { valleySilk } from './silk.js';
import { createCompanion } from '../companion.js';
import { SONG_METRICS, heroTrim } from '../song-metrics.js';

function release(root) {
  root.removeFromParent();
  const textures = new Set();
  root.traverse(o => {
    o.geometry?.dispose();
    o.skeleton?.dispose();
    if (!o.material) return;
    for (const mat of [o.material].flat()) {
      for (const t of Object.values(mat)) if (t?.isTexture) textures.add(t);
      mat.dispose();
    }
  });
  for (const t of textures) {
    t.dispose();
    t.image?.close?.();
  }
}

export async function prepareValleyRider(patch, loader = new GLTFLoader()) {
  const gltf = await loader.loadAsync(HD_HERO);
  const body = gltf.scene;
  try {
    const skin = body.getObjectByProperty('isSkinnedMesh', true);
    const flight = gltf.animations.find(c => c.name === 'SwordFlight');
    if (!skin || !flight) throw new Error('龙谷主角缺少骨骼或御剑动作');
    const [detail, eyes] = await Promise.all([bindHeroDetail(gltf, skin, 'high'), valleyFace(skin, patch)]);
    skin.frustumCulled = false;
    skin.castShadow = skin.receiveShadow = true;
    if (skin.material.map) skin.material.map.anisotropy = 8;
    skin.material.roughness = Math.max(.64, skin.material.roughness);
    skin.material.envMapIntensity = .83;
    const holder = new Group(), inner = new Group();
    holder.name = 'valley-hd-rider';
    holder.add(inner);
    inner.add(body);
    inner.rotation.y = Math.PI;
    holder.updateMatrixWorld(true);
    const box = new Box3().setFromObject(inner), mid = box.getCenter(new Vector3());
    const scale = (SONG_METRICS.HERO_HEIGHT_M + heroTrim) / (box.max.y - box.min.y);
    inner.scale.setScalar(scale);
    inner.position.set(-mid.x * scale, .044 - box.min.y * scale, -mid.z * scale);
    holder.updateMatrixWorld(true);

    const motion = createHeroMotion(skin, gltf.animations.find(c => c.name === 'Idle'), eyes);
    const mixer = new AnimationMixer(body);
    const action = mixer.clipAction(flight).play();

    function attach(player, camera) {
      const hero = player.userData.hero;
      const controller = new AbortController();
      const traveller = { position:[0,0,0], speed:0 };
      const timeline=worldTime(), sharedState={player:traveller};
      const companion = createCompanion({
        scene: player, world: {player}, sim: { state:sharedState },
        touring: { mode:'flight' }, away:'crimsonLoong', signal:controller.signal,
        finish: mesh => valleySilk(mesh,patch),
      });
      hero.rider.add(holder);
      hero.glbLoaded = true;
      hero.glbSkin = skin;
      hero.glbHolder = holder;
      hero.motion = motion;
      hero.sword?.scale.set(1.38, 1.05, 1);
      hero.model = {
        companion,
        update(dt, state) {
          traveller.speed = state.speed || 0;
          sharedState.dayNight = timeline.sample();
          companion.update(dt);
          seatOnSword(hero,hero.companion?.riding);
          action.timeScale = MathUtils.clamp(.85 + hero.wind * .85, .85, 2.2);
          motion.restore();
          mixer.update(dt);
          holder.rotation.y = .12 - hero.bank * .10;
          holder.position.y = 0;
          motion.pose(player, dt, state, 'flight', false, false);
          detail?.(camera, player);
        },
        dispose() {
          controller.abort();
          mixer.stopAllAction();
          mixer.uncacheRoot(body);
          release(holder);
        },
      };
    }
    return { attach, dispose: () => release(holder) };
  } catch (e) {
    release(body);
    throw e;
  }
}
