import { createEventScope } from './lifecycle.js';
const DEAD_ZONE = 0.15;
const BASE_TURN_GAIN = 0.54;
const BASE_PITCH_GAIN = 0.45;
const SENSITIVITY_STORAGE_KEY = 'qianli-stick-sens';
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

function shapeAxis(value) {
  const abs = Math.abs(value);
  if (abs <= DEAD_ZONE) return 0;
  const norm = (abs - DEAD_ZONE) / (1 - DEAD_ZONE);
  // 前中段高阻尼微操曲线（避免拇指轻触猛拐），外圈线性过渡保证大角度回转顺畅可控
  return Math.sign(value) * (0.14 * norm + 0.86 * Math.pow(norm, 2.25));
}

function haptic(ms = 8) {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(ms);
    }
  } catch (error) {
    /* 部分浏览器禁止振动时静默忽略 */
  }
}

export function createTouchControls({
  canvas,
  onOrbitStart,
  onOrbit,
  onOrbitEnd,
  onFollow,
  onZoom,
  onPause,
  onCycleCamera,
  onToggleCruise,
  isOrbitActive,
}) {
  const events = createEventScope();
  const forced = new URLSearchParams(location.search).has('touch');
  const coarse = matchMedia('(pointer: coarse)').matches;
  let stored = null;
  try { stored = localStorage.getItem('qianli-touch'); } catch { /* Use device default. */ }
  let active = forced || (stored === null ? coarse : stored === '1');
  const state = { forward: 0, turn: 0, pitch: 0, lift: 0, boost: false, brake: false };

  const root = document.createElement('div');
  root.className = 'touch-controls';
  root.innerHTML = `
    <div class="touch-stick-zone" aria-hidden="false">
      <div class="touch-stick" role="application" aria-label="转向与俯仰摇杆">
        <span class="touch-stick-ring"></span>
        <span class="touch-stick-ticks" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
        <span class="touch-stick-knob"><i class="touch-stick-core"></i></span>
        <span class="touch-stick-label">转向 · 俯仰</span>
      </div>
    </div>
    <div class="touch-actions" role="group" aria-label="御剑飞行操作键">
      <button class="touch-button touch-cam" type="button" aria-label="切换视角或回正镜头">
        <span class="touch-btn-sub">视角</span>
        <strong class="touch-cam-label">跟随</strong>
      </button>
      <button class="touch-button touch-lift" type="button" aria-label="按住上升">
        <span class="touch-btn-icon" aria-hidden="true">↑</span>
        <strong>上升</strong>
      </button>
      <button class="touch-button touch-thrust" type="button" aria-pressed="false" aria-label="切换巡航前飞与悬停">
        <span class="touch-btn-icon touch-thrust-icon" aria-hidden="true">剑</span>
        <strong class="touch-thrust-label">前飞</strong>
      </button>
      <button class="touch-button touch-lower" type="button" aria-label="按住下降">
        <span class="touch-btn-icon" aria-hidden="true">↓</span>
        <strong>下降</strong>
      </button>
      <button class="touch-button touch-boost" type="button" aria-label="按住疾飞加速">
        <svg class="touch-boost-ring" viewBox="0 0 88 88" aria-hidden="true">
          <circle class="touch-boost-track" cx="44" cy="44" r="39" />
          <circle class="touch-boost-meter" cx="44" cy="44" r="39" />
        </svg>
        <span class="touch-btn-sub touch-boost-sub">剑气</span>
        <strong class="touch-boost-label">疾飞</strong>
      </button>
    </div>
    <p class="touch-orbit-note">单指划屏环赏山水 · 双指捏合远近 · 轻点画面回正</p>
  `;
  document.body.append(root);

  const stickZone = root.querySelector('.touch-stick-zone');
  const stick = root.querySelector('.touch-stick');
  const knob = root.querySelector('.touch-stick-knob');
  const liftButton = root.querySelector('.touch-lift');
  const lowerButton = root.querySelector('.touch-lower');
  const boostButton = root.querySelector('.touch-boost');
  const boostMeter = root.querySelector('.touch-boost-meter');
  const boostSub = root.querySelector('.touch-boost-sub');
  const thrustButton = root.querySelector('.touch-thrust');
  const thrustLabel = root.querySelector('.touch-thrust-label');
  const camButton = root.querySelector('.touch-cam');
  const camLabel = root.querySelector('.touch-cam-label');

  const RING_CIRCUMFERENCE = 2 * Math.PI * 39;
  boostMeter.style.strokeDasharray = `${RING_CIRCUMFERENCE.toFixed(2)}`;
  boostMeter.style.strokeDashoffset = '0';

  let thrust = false;
  let travel = 'flight';
  let cruising = false;
  let jumpPending = false;
  let boostHeld = false;
  let liftHeld = false;
  let lowerHeld = false;

  let stickPointer = null;
  let stickBaseCenter = { x: 0, y: 0 };
  let stickOrigin = { x: 0, y: 0 };
  let stickRadius = 64;
  let knobTravel = 46;
  let targetTurn = 0;
  let targetPitch = 0;
  let sensitivity = 1;
  try {
    const savedSens = Number(localStorage.getItem(SENSITIVITY_STORAGE_KEY));
    if (Number.isFinite(savedSens) && savedSens >= 0.4 && savedSens <= 1.6) {
      sensitivity = savedSens;
    }
  } catch (error) { /* 本地存储不可用时采用默认灵敏度 */ }
  function syncForwardState() {
    if (travel === 'flight') state.forward = thrust || boostHeld ? 1 : 0;
    else state.forward = boostHeld && state.pitch >= 0 ? 1 : state.pitch;
  }

  function refreshThrust() {
    const flying = travel === 'flight';
    const moving = flying ? thrust : cruising;
    thrustButton.classList.toggle('is-on', moving);
    thrustButton.setAttribute('aria-pressed', String(moving));
    thrustLabel.textContent = flying ? (moving ? '悬停' : '前飞') : (moving ? '停桨' : '巡航');
    syncForwardState();
  }

  function setTouringMode({ mode, boatAutoCruise, carriageAutoCruise }) {
    cruising = Boolean(mode === 'boat' ? boatAutoCruise : carriageAutoCruise);
    if (travel !== mode) {
      travel = mode;
      thrust = false;
      reset();
    }
    const flying = mode === 'flight', walking = mode === 'walk';
    root.dataset.travel = mode;
    const stickText = flying ? '转向 · 俯仰' : '转向 · 进退';
    stick.setAttribute('aria-label', stickText + '摇杆');
    stick.querySelector('.touch-stick-label').textContent = stickText;
    root.querySelector('.touch-actions').setAttribute('aria-label', flying ? '御剑飞行操作键' : walking ? '漫步操作键' : '泛舟操作键');
    liftButton.hidden = !flying && !walking;
    liftButton.querySelector('strong').textContent = walking ? '跳跃' : '上升';
    liftButton.setAttribute('aria-label', walking ? '跳跃' : '按住上升');
    lowerButton.hidden = !flying;
    thrustButton.hidden = walking;
    thrustButton.setAttribute('aria-label', flying ? '切换巡航前飞与悬停' : '切换自动行舟');
    thrustButton.querySelector('.touch-thrust-icon').textContent = flying ? '剑' : '舟';
    boostButton.setAttribute('aria-label', flying ? '按住疾飞加速' : walking ? '按住疾跑' : '按住加速');
    boostButton.querySelector('.touch-boost-label').textContent = flying ? '疾飞' : walking ? '疾跑' : '加速';
    refreshThrust();
  }

  function takeJump() {
    // A tap can start and end between two rendered frames.
    const jump = active && visible && travel === 'walk' && jumpPending;
    jumpPending = false;
    return jump;
  }

  function measureStickBase() {
    const rect = stick.getBoundingClientRect();
    stickBaseCenter = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    stickRadius = Math.max(52, rect.width * 0.42);
    knobTravel = Math.max(34, rect.width * 0.30);
  }

  function resetStick() {
    if (stickPointer !== null) {
      try {
        if (stickZone.hasPointerCapture?.(stickPointer)) stickZone.releasePointerCapture(stickPointer);
        if (stick.hasPointerCapture?.(stickPointer)) stick.releasePointerCapture(stickPointer);
      } catch (error) { /* 忽略释放异常 */ }
    }
    stickPointer = null;
    stick.classList.remove('is-engaged');
    stick.style.transform = '';
    knob.style.transform = 'translate(-50%, -50%)';
    targetTurn = 0;
    targetPitch = 0;
    state.turn = 0;
    state.pitch = 0;
  }

  function hold(button, apply) {
    let activePointerId = null;
    const start = event => {
      event.preventDefault();
      event.stopPropagation();
      activePointerId = event.pointerId ?? 'mouse';
      try {
        if (button.setPointerCapture && event.pointerId !== undefined) {
          button.setPointerCapture(event.pointerId);
        }
      } catch (error) { /* 合成事件没有活动指针时不捕获 */ }
      button.classList.add('is-active');
      haptic(8);
      apply(true);
    };
    const stop = event => {
      if (event && activePointerId !== null && event.pointerId !== undefined && event.pointerId !== activePointerId) return;
      if (event) event.preventDefault();
      activePointerId = null;
      button.classList.remove('is-active');
      apply(false);
    };
    button.addEventListener('pointerdown', start, { signal: events.signal });
    button.addEventListener('pointerup', stop, { signal: events.signal });
    button.addEventListener('pointercancel', stop, { signal: events.signal });
    button.addEventListener('lostpointercapture', stop, { signal: events.signal });
    button.addEventListener('contextmenu', event => event.preventDefault(), { signal: events.signal });
  }

  function onStickDown(event) {
    if (stickPointer !== null) return;
    event.preventDefault();
    event.stopPropagation();

    stickPointer = event.pointerId;
    stick.style.transform = '';
    measureStickBase();

    // 零跳变落指锚定：以拇指实际落点作为本次拨杆圆心，底座柔和吸附跟手，落指瞬间绝不误转向！
    const offX = clamp(event.clientX - stickBaseCenter.x, -56, 56);
    const offY = clamp(event.clientY - stickBaseCenter.y, -48, 48);
    stickOrigin = { x: event.clientX, y: event.clientY };
    if (Math.hypot(offX, offY) > 6) {
      stick.style.transform = `translate(${offX.toFixed(1)}px, ${offY.toFixed(1)}px)`;
    }

    stick.classList.add('is-engaged');
    const captureTarget = event.currentTarget || stick;
    try {
      if (captureTarget.setPointerCapture && event.pointerId !== undefined) {
        captureTarget.setPointerCapture(event.pointerId);
      }
    } catch (error) { /* 合成事件没有活动指针时不捕获 */ }
    handleStick(event);
  }

  function handleStick(event) {
    let dx = (event.clientX - stickOrigin.x) / stickRadius;
    let dy = (event.clientY - stickOrigin.y) / stickRadius;
    const length = Math.hypot(dx, dy);
    if (length > 1) {
      dx /= length;
      dy /= length;
    }
    knob.style.transform = `translate(calc(-50% + ${(dx * knobTravel).toFixed(1)}px), calc(-50% + ${(dy * knobTravel).toFixed(1)}px))`;
    // 横向转向为主时抑制拇指自然圆弧运动带来的细微俯仰串扰
    const effDy = Math.abs(dx) > Math.abs(dy) * 1.65 ? dy * 0.62 : dy;
    targetTurn = clamp(shapeAxis(dx) * BASE_TURN_GAIN * sensitivity, -1, 1);
    targetPitch = travel === 'flight'
      ? clamp(shapeAxis(-effDy) * BASE_PITCH_GAIN * sensitivity, -1, 1)
      : shapeAxis(-effDy);
    if (stickPointer !== null && state.turn === 0 && targetTurn !== 0) {
      state.turn = targetTurn * 0.35;
    }
    if (stickPointer !== null && state.pitch === 0 && targetPitch !== 0) {
      state.pitch = targetPitch * 0.35;
    }
  }

  const onStickMove = event => {
    if (stickPointer !== event.pointerId) return;
    event.preventDefault();
    handleStick(event);
  };
  const onStickEnd = event => {
    if (stickPointer !== event.pointerId) return;
    event.preventDefault();
    resetStick();
  };

  for (const el of [stickZone, stick]) {
    el.addEventListener('pointerdown', onStickDown, { signal: events.signal });
    el.addEventListener('pointermove', onStickMove, { signal: events.signal });
    el.addEventListener('pointerup', onStickEnd, { signal: events.signal });
    el.addEventListener('pointercancel', onStickEnd, { signal: events.signal });
    el.addEventListener('lostpointercapture', onStickEnd, { signal: events.signal });
    el.addEventListener('contextmenu', event => event.preventDefault(), { signal: events.signal });
  }

  const refreshLift = () => { state.lift = liftHeld ? 1 : lowerHeld ? -1 : 0; };
  hold(liftButton, next => {
    if (travel === 'walk' && next) jumpPending = true;
    liftHeld = travel === 'flight' && next;
    refreshLift();
  });
  hold(lowerButton, next => { lowerHeld = next; refreshLift(); });
  hold(boostButton, next => {
    boostHeld = next;
    state.boost = next;
    syncForwardState();
  });

  thrustButton.addEventListener('click', event => {
    event.preventDefault();
    event.stopPropagation();
    haptic(10);
    if (travel !== 'flight') {
      if (travel === 'boat') onToggleCruise?.();
      return;
    }
    thrust = !thrust;
    refreshThrust();
  }, { signal: events.signal });

  camButton.addEventListener('click', event => {
    event.preventDefault();
    event.stopPropagation();
    haptic(8);
    if (isOrbitActive?.()) {
      onFollow?.();
    } else if (onCycleCamera) {
      const label = onCycleCamera();
      if (label) camLabel.textContent = label;
    } else {
      onPause?.();
    }
  }, { signal: events.signal });

  // --------------------------------------------------------------------------
  // 画布多点触控手势：支持「单指划屏 360° 环视山水」+「双指捏合缩放远近」+「轻点画面一键回正跟随」
  // --------------------------------------------------------------------------
  const pointers = new Map();
  let orbiting = false;
  let singleDragOrigin = null;
  let lastMid = { x: 0, y: 0 };
  let lastDistance = 0;
  let tapCandidate = null;

  canvas.addEventListener('pointerdown', event => {
    if (!active) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    try { canvas.setPointerCapture?.(event.pointerId); } catch (error) { /* 忽略 */ }

    if (pointers.size === 2) {
      const [first, second] = [...pointers.values()];
      lastMid = { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 };
      lastDistance = Math.hypot(first.x - second.x, first.y - second.y);
      if (!orbiting) {
        orbiting = true;
        onOrbitStart?.();
      }
      singleDragOrigin = null;
      tapCandidate = null;
    } else if (pointers.size === 1) {
      singleDragOrigin = { x: event.clientX, y: event.clientY, lastX: event.clientX, lastY: event.clientY };
      tapCandidate = { x: event.clientX, y: event.clientY, time: performance.now() };
    }
  }, { passive: false, signal: events.signal });

  canvas.addEventListener('pointermove', event => {
    if (!active || !pointers.has(event.pointerId)) return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });

    if (pointers.size >= 2) {
      const [first, second] = [...pointers.values()];
      const mid = { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 };
      const distance = Math.hypot(first.x - second.x, first.y - second.y);
      if (orbiting) {
        onOrbit?.(mid.x - lastMid.x, mid.y - lastMid.y);
        if (lastDistance > 20 && distance > 20) onZoom?.(lastDistance / distance);
      }
      lastMid = mid;
      lastDistance = distance;
      return;
    }

    if (pointers.size === 1 && singleDragOrigin) {
      const movedTotal = Math.hypot(event.clientX - singleDragOrigin.x, event.clientY - singleDragOrigin.y);
      if (!orbiting && movedTotal > 11) {
        orbiting = true;
        tapCandidate = null;
        onOrbitStart?.();
      }
      if (orbiting) {
        const dx = event.clientX - singleDragOrigin.lastX;
        const dy = event.clientY - singleDragOrigin.lastY;
        onOrbit?.(dx * 1.12, dy * 1.08);
      }
      singleDragOrigin.lastX = event.clientX;
      singleDragOrigin.lastY = event.clientY;
    }
  }, { passive: false, signal: events.signal });

  function endPointer(event) {
    if (!active || !pointers.has(event.pointerId)) return;
    pointers.delete(event.pointerId);
    try {
      if (canvas.hasPointerCapture?.(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
    } catch (error) { /* 忽略 */ }

    if (pointers.size === 1) {
      const [rem] = [...pointers.values()];
      singleDragOrigin = { x: rem.x, y: rem.y, lastX: rem.x, lastY: rem.y };
      return;
    }

    if (pointers.size === 0) {
      if (orbiting) {
        orbiting = false;
        onOrbitEnd?.();
      } else if (
        tapCandidate
        && performance.now() - tapCandidate.time < 320
        && Math.hypot(event.clientX - tapCandidate.x, event.clientY - tapCandidate.y) < 14
      ) {
        onFollow?.();
      }
      singleDragOrigin = null;
      tapCandidate = null;
    }
  }
  canvas.addEventListener('pointerup', endPointer, { passive: false, signal: events.signal });
  canvas.addEventListener('pointercancel', endPointer, { passive: false, signal: events.signal });

  let visible = false;
  function setVisible(next) {
    if (next === visible) return;
    visible = next;
    root.classList.toggle('is-visible', visible && active);
    if (!visible) reset();
  }
  function setEnabled(value) {
    active = Boolean(value);
    document.body.classList.toggle('touch-mode', active);
    root.classList.toggle('is-visible', visible && active);
    thrust = false;
    reset();
    refreshThrust();
    try { localStorage.setItem('qianli-touch', active ? '1' : '0'); } catch (error) { /* 本地存储不可用时只在本次会话生效 */ }
  }
  function reset() {
    resetStick();
    liftHeld = false;
    lowerHeld = false;
    boostHeld = false;
    jumpPending = false;
    state.lift = 0;
    state.boost = false;
    syncForwardState();
    for (const button of [liftButton, lowerButton, boostButton]) button.classList.remove('is-active');
    orbiting = false;
    singleDragOrigin = null;
    tapCandidate = null;
    pointers.clear();
  }

  function update(dt = 1 / 60) {
    if (!active) {
      state.turn = 0;
      state.pitch = 0;
      return;
    }
    const safeDt = clamp(Number.isFinite(dt) ? dt : 1 / 60, 0, 0.1);
    const turnRate = Math.abs(targetTurn) < Math.abs(state.turn) ? 16 : 11;
    const pitchRate = Math.abs(targetPitch) < Math.abs(state.pitch) ? 16 : 10;
    state.turn += (targetTurn - state.turn) * (1 - Math.exp(-safeDt * turnRate));
    state.pitch += (targetPitch - state.pitch) * (1 - Math.exp(-safeDt * pitchRate));
    if (Math.abs(state.turn) < 0.002 && targetTurn === 0) state.turn = 0;
    if (Math.abs(state.pitch) < 0.002 && targetPitch === 0) state.pitch = 0;
    if (travel !== 'flight') syncForwardState();
  }

  function setSensitivity(next) {
    const val = clamp(Number(next) || 1, 0.4, 1.6);
    sensitivity = Math.round(val * 100) / 100;
    try { localStorage.setItem(SENSITIVITY_STORAGE_KEY, String(sensitivity)); } catch (error) { /* 忽略 */ }
    return sensitivity;
  }

  function updateHud({ energy = 100, boosting = false, overdriveLevel = 0, orbitActive = false, cameraMode = 'follow' } = {}) {
    if (!active || !visible) return;
    const pct = clamp(energy / 100, 0, 1);
    boostMeter.style.strokeDashoffset = `${(RING_CIRCUMFERENCE * (1 - pct)).toFixed(2)}`;
    boostButton.classList.toggle('is-boosting', Boolean(boosting));
    boostButton.classList.toggle('is-overdrive', overdriveLevel > 0.15);
    boostButton.classList.toggle('is-low', energy < 20);
    boostSub.textContent = overdriveLevel >= 0.95 ? '破空' : `${Math.round(energy)}%`;

    camButton.classList.toggle('is-orbit', Boolean(orbitActive));
    if (orbitActive) {
      camLabel.textContent = '回正';
    } else {
      camLabel.textContent = cameraMode === 'first' ? '第一人称' : cameraMode === 'side' ? '侧跟' : cameraMode === 'aerial' ? '航拍' : '跟随';
    }
  }

  document.body.classList.toggle('touch-mode', active);
  setTouringMode({ mode:'flight' });
  setVisible(false);
  return {
    get active() { return active; },
    get enabled() { return active; },
    get interactive() { return active && visible; },
    get sensitivity() { return sensitivity; },
    setSensitivity,
    setEnabled,
    setTouringMode,
    takeJump,
    state,
    introduced: false,
    setVisible,
    reset,
    update,
    updateHud,
    setThrust(next) { thrust = Boolean(next); refreshThrust(); },
    get element() { return root; },
    dispose() {
      reset();
      events.dispose();
      root.remove();
    },
  };
}


