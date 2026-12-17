import * as T from 'three/webgpu';
import { threeBuild } from './engine-build.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { bindWave, loadWaveClip } from './hero-gesture.js';
import { HD_HERO } from './hero-detail.js';
import { stitchSkin } from './hero-complexion.js';
import { attachEyelids } from './hero-eyelids.js';

const el = id => document.getElementById(id);
const stage = el('stage');
Object.assign(stage.dataset, threeBuild(T.REVISION));
const gaitNote = el('note').textContent;
const scene = new T.Scene();
const camera = new T.OrthographicCamera(-2, 2, 1, -1, .1, 20);
camera.position.set(0, .98, 6);
const actors = [];
let renderer, takes, gait = 'walk', phase = 0, rate = .5, angle = 1.04;
let closeup = false, pixelsPerUnit = 1;
let playing = !matchMedia('(prefers-reduced-motion: reduce)').matches;
let dirty = true, last = 0;

// Each actor has its own armature and mixer. Both share immutable geometry and textures.
function createActor(model, half) {
  const rig = clone(model.scene);
  const mixer = new T.AnimationMixer(rig);
  const skin = rig.getObjectByProperty('isSkinnedMesh', true);
  // Maintain neutral eyes in both panels so paused poses compare like for like.
  attachEyelids(skin);
  const bones = skin.skeleton.bones;
  const joints = bones.filter(b => !b.name.startsWith('Cloak'));
  const links = joints.filter(b => joints.includes(b.parent));
  const head = joints.find(b => b.name === 'Head');
  const center = new T.Vector3(0, .122, .045);
  const aim = new T.Vector3(0, .122, .18);
  // Keep moving hands, ribbons and the overlay on their own side of the divider.
  const panel = new T.ClippingGroup();
  panel.clippingPlanes.push(new T.Plane(new T.Vector3(half, 0, 0), -.002));
  const overlay = new T.Group();
  function instances(geometry, color, count, order) {
    const material = new T.MeshBasicMaterial({ color, depthTest:false, depthWrite:false, transparent:true });
    const mesh = new T.InstancedMesh(geometry, material, count);
    mesh.frustumCulled = false;
    mesh.renderOrder = order;
    overlay.add(mesh);
    return mesh;
  }
  const rods = instances(new T.CylinderGeometry(1,1,1,6), 0xffec9f, links.length + 1, 11);
  const dots = instances(new T.SphereGeometry(.019,10,8), 0xd6532e, joints.length, 12);
  const profile = [[0,-.5],[1,-.5],[1,.32],[3.1,.32],[0,.5]].map(p => new T.Vector2(...p));
  const arrow = instances(new T.LatheGeometry(profile, 10), 0x14c8be, 1, 13);
  const proxy = new T.Object3D(), up = new T.Vector3(0,1,0), a = new T.Vector3(), b = new T.Vector3();
  overlay.visible = false;
  panel.add(rig, overlay);
  scene.add(panel);
  function segment(mesh, index, radius) {
    proxy.position.lerpVectors(a, b, .5);
    proxy.scale.set(radius, a.distanceTo(b), radius);
    proxy.quaternion.setFromUnitVectors(up, b.sub(a).normalize());
    proxy.updateMatrix();
    mesh.setMatrixAt(index, proxy.matrix);
  }
  function updateBones() {
    rig.updateMatrixWorld(true);
    const radius = closeup ? Math.min(.002, 1 / pixelsPerUnit) : Math.min(.007, 1.45 / pixelsPerUnit);
    proxy.scale.setScalar(radius * (closeup ? 3.65 : 2.75) / .019);
    joints.forEach((bone, i) => {
      proxy.position.setFromMatrixPosition(bone.matrixWorld);
      proxy.updateMatrix();
      dots.setMatrixAt(i, proxy.matrix);
    });
    links.forEach((bone, i) => {
      a.setFromMatrixPosition(bone.matrixWorld);
      b.setFromMatrixPosition(bone.parent.matrixWorld);
      segment(rods, i, radius);
    });
    a.setFromMatrixPosition(head.matrixWorld);
    b.copy(center).applyMatrix4(head.matrixWorld);
    segment(rods, links.length, radius);
    a.copy(center).applyMatrix4(head.matrixWorld);
    b.copy(aim).applyMatrix4(head.matrixWorld);
    segment(arrow, 0, radius * 1.3);
    dots.instanceMatrix.needsUpdate = rods.instanceMatrix.needsUpdate = arrow.instanceMatrix.needsUpdate = true;
  }
  let start, span, gesture;
  return {
    rig, overlay, panel,
    select(clip, wave) {
      gesture?.restore();
      mixer.stopAllAction();
      mixer.clipAction(clip).play();
      start = clip.tracks[0].times[0];
      span = clip.duration - start;
      gesture = wave ? bindWave(rig, wave) : null;
    },
    sample() {
      gesture?.restore();
      rig.position.x = 0;
      rig.rotation.y = angle;
      mixer.setTime(start + phase * span);
      if (gesture) gesture.pose(phase * gesture.duration);
      return closeup ? head.localToWorld(a.copy(center)).x : 0;
    },
    place(x) {
      rig.position.x = x;
      if (overlay.visible) updateBones();
    },
  };
}

function resize() {
  const width = el('actors').clientWidth, height = el('actors').clientHeight;
  if (!width || !height) return;
  const span = closeup ? Math.max(.55, .96 * height / width) : Math.max(2.46, 3.10 * height / width);
  const extent = span * width / height;
  pixelsPerUnit = height / span;
  actors.forEach(actor => { actor.panel.clippingPlanes[0].constant = -2 / pixelsPerUnit; });
  camera.left = -extent / 2;
  camera.right = extent / 2;
  camera.top = span / 2;
  camera.bottom = -span / 2;
  camera.position.y = closeup ? 1.845 - span * .5 : span * .40;
  camera.updateProjectionMatrix();
  stage.style.setProperty('--shade', (width / extent) * 1.26 + 'px');
  renderer.setSize(width, height, false);
  dirty = true;
}

function chooseGait(value) {
  if (value === 'wave') {
    phase = playing ? 0 : .34;
    el('view').querySelector('[data-value="0"]').click();
  }
  gait = value;
  const { original, captured } = takes[gait];
  actors[0].select(original);
  if (gait === 'wave') actors[1].select(original, captured);
  else actors[1].select(captured);
  el('base').textContent = original.name;
  el('take').textContent = 'CMU ' + captured.name.split('_').slice(1,3).join('_');
  el('note').textContent = gait === 'wave'
    ? '左侧保持待机，右侧循环招手。游戏中在陆地站稳后按 Y 招手一次。'
    : gaitNote;
  dirty = true;
}

function pause(value) {
  playing = !value;
  el('play').setAttribute('aria-label', playing ? '暂停' : '播放');
  el('icon').setAttribute('d', playing ? 'M8 5v14m8-14v14' : 'M7 5l11 7-11 7Z');
  dirty = true;
}

function advance(direction) {
  pause(true);
  const count = takes[gait].count;
  phase = (Math.floor(phase * count + 1e-6) + count + direction) % count / count;
}

function wireControls() {
  for (const [id, change] of Object.entries({
    gait: chooseGait,
    view: value => { angle = +value; },
    speed: value => { rate = +value; },
  })) {
    const buttons = el(id).querySelectorAll('button');
    buttons.forEach(button => button.onclick = () => {
      buttons.forEach(b => b.setAttribute('aria-pressed', b === button));
      change(button.dataset.value);
      dirty = true;
    });
  }
  el('bones').onclick = () => {
    const visible = !actors[0].overlay.visible;
    actors.forEach(a => { a.overlay.visible = visible; });
    el('bones').setAttribute('aria-pressed', visible);
    el('note').hidden = visible;
    el('legend').hidden = !visible;
    dirty = true;
  };
  el('head').onclick = () => {
    closeup = !closeup;
    el('head').setAttribute('aria-pressed', closeup);
    stage.classList.toggle('closeup', closeup);
    resize();
  };
  el('phase').oninput = e => {
    pause(true);
    phase = Math.min(.999999, +e.target.value / 1000);
  };
  el('play').onclick = () => pause(playing);
  el('back').onclick = () => advance(-1);
  el('next').onclick = () => advance(1);
  document.addEventListener('keydown', e => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.code === 'Space' && e.target.tagName !== 'BUTTON') pause(playing);
    else if (e.code === 'ArrowRight') advance(1);
    else if (e.code === 'ArrowLeft') advance(-1);
    else return;
    e.preventDefault();
  });
  pause(!playing);
}

function draw(now) {
  const { count, captured } = takes[gait];
  if (playing && last) phase = (phase + Math.min(now - last, 100) * rate / (1000 * captured.duration)) % 1;
  last = now;
  if (!playing && !dirty) return;
  dirty = false;
  const current = Math.min(count, Math.floor(phase * count + 1e-6) + 1);
  el('phase').value = Math.round(phase * 1000);
  el('frame').value = String(current).padStart(2, '0') + ' / ' + count + ' 帧';
  // One horizontal adjustment for both actors preserves relative head travel.
  const x0 = actors[0].sample(), x1 = actors[1].sample();
  const offset = closeup ? .017 * Math.sin(angle) - (x0 + x1) / 2 : .12 * Math.sin(angle);
  actors.forEach((actor, i) => actor.place((i - .5) * camera.right + offset));
  renderer.render(scene, camera);
}

async function loadCapture(name) {
  const response = await fetch('./assets/motion/cmu-' + name + '.json');
  if (!response.ok) throw new Error('Missing ' + name + ' clip');
  const { clip } = await response.json();
  return T.AnimationClip.parse({ ...clip, uuid:T.MathUtils.generateUUID() });
}

async function start() {
  renderer = new T.WebGPURenderer({ canvas:el('actors'), antialias:true, alpha:true, powerPreference:'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  const [model, walk, run, wave] = await Promise.all([
    new GLTFLoader().loadAsync(HD_HERO),
    loadCapture('walk'), loadCapture('run'), loadWaveClip(), renderer.init(),
  ]);
  await stitchSkin(model.scene.getObjectByProperty('isSkinnedMesh', true));
  renderer.setClearColor(0xffffff, 0);
  const pair = (name,captured) => ({
    original: model.animations.find(c => c.name === name), captured, count:captured.tracks[0].times.length - 1,
  });
  takes = { walk:pair('Walk', walk), run:pair('Run', run), wave:pair('Idle', wave) };
  const key = new T.DirectionalLight(0xfff5e3, 2.5);
  key.position.set(3,5,4);
  const rim = new T.DirectionalLight(0xdaf6ff, 1.7);
  rim.position.set(-3,3,-3);
  scene.add(new T.HemisphereLight(0xfffdf1,0xc5cdbf,2), key, rim);
  actors.push(createActor(model, -1), createActor(model, 1));
  resize();
  wireControls();
  const params = new URLSearchParams(location.search);
  const requested = params.get('gait');
  const initial = Object.hasOwn(takes, requested) ? requested : params.get('gesture') === 'wave' ? 'wave' : 'walk';
  el('gait').querySelector('[data-value="' + initial + '"]').click();
  const view = { front:'0', side:'1.570796', oblique:'1.04' }[params.get('view')];
  if (typeof view === 'string') el('view').querySelector('[data-value="' + view + '"]').click();
  if (params.get('head') === '1') el('head').click();
  if (params.get('bones') === '1') el('bones').click();
  const seek = params.get('phase');
  if (seek?.trim() && Number.isFinite(+seek)) {
    pause(true);
    phase = T.MathUtils.clamp(+seek / 1000, 0, .999999);
  }
  new ResizeObserver(resize).observe(el('actors'));
  draw(0);
  el('loading').hidden = true;
  renderer.setAnimationLoop(draw);
}

start().catch(error => {
  console.error(error);
  el('loading').textContent = '未能加载动作对照。请检查浏览器图形加速和本地资源后刷新。';
});
