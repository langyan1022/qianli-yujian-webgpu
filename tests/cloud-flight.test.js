import test from 'node:test';
import assert from 'node:assert/strict';
import { createCloudFlight } from '../src/portal/cloud-flight.js';
import { cloudResolution } from '../src/portal/cloud-renderer.js';
import { FLIGHT_SECONDS, RITUAL_HANDOFF, ritualCloudOpacity, watchRealmFlight } from '../src/portal/flight-time.js';

function curtain(reduce = true) {
  const styles = new Map();
  let node;
  const root = {
    ownerDocument: {
      defaultView: { matchMedia: () => ({matches:reduce}) },
      createElement: () => ({
        classList: { toggle() {}, remove() {} }, setAttribute() {},
        style: { setProperty: (name,value) => styles.set(name,value) },
        remove() { node = null; },
      }),
    },
    append(el) { node = el; },
  };
  const effect = createCloudFlight(root,reduce ? {} : null);
  return {effect, attached:()=>!!node, opacity:()=>Number(styles.get('--cloud-alpha')),
    turn:()=>parseFloat(styles.get('--cloud-sweep'))};
}

test('跨界等待最后一次进度后五秒，慢帧不提前切景，重复进度不能无限延时',()=>{
  let time=0, task;
  const clock={
    performance:{now:()=>time},
    setTimeout(fn,delay) { task={fn,due:time+delay};return task; },
    clearTimeout(timer) { if(task===timer) task=null; },
  };
  const recovered=[];
  const watch=watchRealmFlight(id=>recovered.push(id),clock);
  watch.start('ferry');
  const stale=task;
  time=1000;
  watch.start('qingxi');
  time=5000;
  stale.fn();
  watch.advance(.64);
  time=6000;
  task.fn();
  assert.equal(task.due,10000);
  assert.deepEqual(recovered,[]);
  time=7500;
  watch.advance(.64);
  watch.advance(.12);
  time=10000;
  task.fn();
  task.fn();
  assert.deepEqual(recovered,['qingxi']);
  watch.start('diecui');
  const last=task;
  watch.cancel();
  assert.equal(task,null);
  time=16000;
  last.fn();
  assert.deepEqual(recovered,['qingxi']);
});

test('主卷在最慢的一帧换景前后都被云层完全覆盖', () => {
  const step = .05 / FLIGHT_SECONDS;
  for (let i = -1; i <= 1; ++i) assert.equal(ritualCloudOpacity(RITUAL_HANDOFF + step*i), 1);
  assert.ok(ritualCloudOpacity(.405) > .3);
  assert.ok(ritualCloudOpacity(.63) > .3);
});

test('跨界时保留最浓的一帧，长任务后逐步出云，最后释放画布', () => {
  for (const reduce of [true,false]) {
    const {effect,opacity,attached}=curtain(reduce);
    effect.prepare();
    assert.equal(effect.active,false);
    effect.travel(.49);
    assert.equal(opacity(),1);
    effect.emerge();
    effect.update(50000);
    effect.update(51000);
    assert.equal(opacity(),1);
    let previous=1;
    for (let i=1;i<=34;i++){
      effect.update(51000 + 33*i);
      assert.ok(opacity()<=previous);
      previous=opacity();
    }
    assert.equal(effect.active,false);
    assert.equal(previous,0);
    effect.dispose();
    assert.equal(attached(),false);
  }
});

test('冷场景准备时保持完全遮挡，风继续吹，下一程不沿用上一程的时间',()=>{
  const {effect,opacity,turn}=curtain(false);
  effect.travel(.498);
  const start=turn();
  effect.travel(.498,.04);
  assert.ok(turn()>start);
  const moved=turn();
  assert.equal(opacity(),1);
  effect.travel(.498,0);
  assert.equal(turn(),moved);
  effect.travel(.505);
  assert.ok(turn()>moved);
  effect.hide();
  effect.travel(.498);
  assert.equal(turn(),start);
});

test('连续传送由下一程接管，旧的淡出不覆盖新镜头', () => {
  const {effect,opacity}=curtain();
  effect.emerge();
  effect.update(40);
  effect.travel(.39);
  const first=opacity();
  for(let i=0;i<50;i++) effect.update(1000+40*i);
  assert.equal(opacity(),first);
  assert.equal(effect.active,true);
  effect.travel(.8);
  assert.equal(effect.active,false);
  effect.hide();
  effect.dispose();
});

test('云层在 4K 和竖屏按比例采样，小画布不重复放大', () => {
  for (const [w,h,dpr] of [[3840,2160,1],[2560,1440,1.5],[390,844,3],[6144,1024,1],[320,568,1]]) {
    const [a,b]=cloudResolution(w,h,dpr);
    assert.ok(a<=w*dpr && b<=h*dpr && a*b <= 848000);
    assert.ok(Math.abs(a/b/(w/h)-1)<.005);
  }
  assert.deepEqual(cloudResolution(3840,2160,1),cloudResolution(2560,1440,1.5));
});
