import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createTeleportFormations, TELEPORT_FORMATION_SPECS } from '../src/teleport-formations.js';

test('传送阵仅在御剑飞入阵心时激发目的地选择，且暂留与抵达均不重复循环弹窗', () => {
  const scene = new THREE.Scene();
  const entered = [];
  const attuned = [];
  const mem = new Map();
  const storage = {
    getItem: k => mem.get(k) ?? null,
    setItem: (k, v) => mem.set(k, String(v)),
  };

  const formations = createTeleportFormations({
    scene,
    groundAt: () => 4,
    storage,
    onAttune: node => attuned.push(node.id),
    onEnterFormation: node => entered.push(node.id),
  });

  assert.equal(formations.nodes.length, TELEPORT_FORMATION_SPECS.length);
  const qingxi = formations.getFormationById('qingxi');
  assert.ok(qingxi);

  // 1. 阵外 25m 接近时：绝不提前弹窗，亦不显示阵外悬浮按钮
  const outsidePos = [qingxi.x - 25, qingxi.position[1], qingxi.z];
  const outsidePrompt = formations.update(0.1, outsidePos, { playing: true, modalOpen: false });
  assert.equal(entered.length, 0);
  assert.equal(outsidePrompt, null);
  assert.equal(formations.getCurrentFormation(outsidePos), null);

  // 2. 亲身飞入清溪阵心 (distXZ <= 14.5m)：立即触发共鸣并自动弹出目的地选项
  const insidePos = [qingxi.x + 2, qingxi.position[1] + 1, qingxi.z - 2];
  formations.update(0.1, insidePos, { playing: true, modalOpen: false });
  assert.deepEqual(attuned, ['qingxi']);
  assert.deepEqual(entered, ['qingxi']);
  assert.equal(formations.getCurrentFormation(insidePos)?.id, 'qingxi');

  const snap = formations.snapshot(insidePos, qingxi.id);
  assert.equal(snap.filter(item => item.isCurrent).length, 1);
  assert.equal(snap.filter(item => !item.isCurrent).length, TELEPORT_FORMATION_SPECS.length - 1);

  // 3. 玩家点击「暂留此地」关闭弹窗后仍停在阵中：不重复自动弹窗，仅提供阵内重选提示
  const stayPrompt = formations.update(0.2, insidePos, { playing: true, modalOpen: false });
  assert.equal(entered.length, 1);
  assert.equal(stayPrompt?.id, 'qingxi');

  // 4. 飞出阵法外圈 (> 21.5m) 后再重新飞入：再次激发目的地选择
  formations.update(0.2, [qingxi.x + 28, qingxi.position[1], qingxi.z], { playing: true, modalOpen: false });
  formations.update(0.2, insidePos, { playing: true, modalOpen: false });
  assert.equal(entered.length, 2);

  // 5. 选择传送至云朔山城抵达阵中：冷却与阵内锁定生效，抵达瞬间绝不二次弹窗
  const yunshuo = formations.getFormationById('yunshuo');
  formations.markTeleported('yunshuo');
  formations.update(0.5, [...yunshuo.arrivalPosition], { playing: true, modalOpen: false });
  formations.update(2.0, [...yunshuo.arrivalPosition], { playing: true, modalOpen: false });
  assert.equal(entered.length, 2);
});

test('远近入口共用青金阵盘，特写只拍一座，化虹后恢复沿途入口', () => {
  const formations = createTeleportFormations({ scene: new THREE.Scene(), groundAt: () => 4 });
  const ferry = formations.getFormationById('ferry');
  const city = formations.getFormationById('qingxi');
  const capital = formations.getFormationById('bianliang');
  const seen = () => {
    const faces = [];
    formations.root.traverseVisible(o => {
      if (o.name === 'jade-heaven-dial') faces.push(o);
    });
    return faces;
  };

  formations.update(.01, ferry.position, { playing: false });
  assert.ok(seen().includes(capital.visuals.face));
  assert.equal(ferry.visuals.face.geometry, capital.visuals.face.geometry);
  for (const node of formations.nodes) {
    const { portalWheel, face } = node.visuals;
    const planes = [];
    portalWheel.traverse(o => {
      if (o.isMesh && o.geometry.type === 'PlaneGeometry') planes.push(o);
    });
    assert.equal(planes.length, 1, '阵心不得残留第二张太极盘');
    assert.equal(planes[0], face);
    assert.equal(face.material.forceSinglePass, true);
    assert.ok(face.material.uniforms.uSpin?.isNode);
  }
  formations.triggerRitual(ferry.position, ferry, city, 4);
  const assertFocus = gate => {
    const faces = seen();
    assert.equal(faces.length, 1);
    assert.equal(faces[0], gate.visuals.face);
    assert.ok(faces[0].getObjectByName('jade-dial-motes')?.visible);
  };
  assertFocus(ferry);
  formations.update(1.7, ferry.position);
  assertFocus(ferry);
  formations.update(.4, city.position);
  assertFocus(city);
  formations.update(2, city.position);
  assert.ok(seen().includes(capital.visuals.face));
  assert.ok(seen().includes(ferry.visuals.face));

  // An off-site departure has no local wheel and needs one temporary dial.
  formations.triggerRitual([400, 200, 400], null, city, 4);
  assert.equal(seen().length, 1);
  formations.update(2.2, city.position);
  assertFocus(city);
  formations.cancelRitual();
  formations.update(0, ferry.position);
  assert.ok(seen().includes(capital.visuals.face));
});

test('落阵时逐渐让开镜头，停在阵心仍能按 G，飞出后可再次入阵', () => {
  const entries = [];
  const formations = createTeleportFormations({
    scene: new THREE.Scene(), groundAt: () => 4, onEnterFormation: node => entries.push(node.id),
  });
  const from = formations.getFormationById('ferry'), to = formations.getFormationById('qingxi');
  const { group, face } = to.visuals;
  const [x,y,z] = to.arrivalPosition;
  formations.triggerRitual(from.position, from, to, 4);
  formations.update(2.1, [x,y+42,z]);
  formations.markTeleported(to.id);
  formations.update(1.7, to.arrivalPosition);
  assert.ok(face.material.opacity > 0 && face.material.opacity < .8);
  formations.update(.3, to.arrivalPosition);
  assert.equal(group.visible, false);
  const prompt = formations.update(3, to.arrivalPosition);
  assert.equal(group.visible, false);
  assert.equal(formations.root.getObjectByName('formation-guardian').visible, false);
  assert.equal(prompt.id, to.id);
  assert.equal(formations.getCurrentFormation(to.arrivalPosition), to);
  assert.deepEqual(entries, []);
  formations.update(.1, [x+16,y,z]);
  assert.ok(group.visible && face.material.opacity > 0 && face.material.opacity < .8);
  formations.update(.3, [x+30,y,z]);
  formations.update(.3, to.arrivalPosition);
  assert.equal(group.visible, true);
  assert.deepEqual(entries, [to.id]);
});

test('乾坤化虹三段式传送过程：历经起阵聚灵、化虹跨图、破云显化三阶段且暂停时严格冻结', () => {
  const scene = new THREE.Scene();
  const entered = [];
  const formations = createTeleportFormations({
    scene,
    groundAt: () => 4,
    onEnterFormation: node => entered.push(node.id),
  });

  const ferry = formations.getFormationById('ferry');
  const jinxi = formations.getFormationById('jinxi');
  const ritualFx = formations.root.getObjectByName('teleport-ritual-3d-fx');
  assert.ok(ritualFx);
  assert.equal(ritualFx.visible, false);

  // 验证常驻螺旋升腾灵气光点柱与启动专属虚幻外光圈/司南指针/金色虚幻中国龙齐备 (WebGPU Instanced Sprite)
  const risingMotes = ferry.visuals.group.getObjectByName('teleport-spirit-motes');
  assert.ok(risingMotes?.isSprite, '每座传送法阵须完整保留螺旋升腾灵气光点柱 (WebGPU Sprite)');
  const risingPosAttr = risingMotes.userData.particleAttributes?.position;
  assert.ok(risingMotes.count >= 100 && risingPosAttr?.count >= 100);
  const yBefore = risingPosAttr.array[1];
  formations.update(0.25, [...ferry.arrivalPosition], { playing: false, modalOpen: false });
  const yAfter = risingPosAttr.array[1];
  assert.notEqual(yBefore, yAfter, '传送法阵灵气光点应随时间螺旋升腾流转');

  const astrolabe = ritualFx.getObjectByName('ritual-ethereal-astrolabe');
  const chineseLoong = ritualFx.getObjectByName('ritual-ethereal-chinese-loong');
  const ritualMotes = ritualFx.getObjectByName('ritual-spirit-motes');
  assert.ok(astrolabe, '传送启动应包含外层虚幻大光圈与金色虚幻指针');
  assert.ok(chineseLoong, '传送启动应包含盘阵腾骧的金色虚幻中国龙');
  assert.ok(ritualMotes?.isSprite, '传送启动应包含激涌升腾的金色星芒灵气光点 (WebGPU Sprite)');

  const assertZeroLoongNaN = label => {
    let bad = 0;
    chineseLoong.traverse(obj => {
      const arr = obj.geometry?.attributes?.position?.array;
      if (!arr) return;
      for (let i = 0; i < arr.length; i++) {
        if (!Number.isFinite(arr[i])) bad++;
      }
    });
    assert.equal(bad, 0, `${label} 阶段金色虚幻中国龙顶点须全部有限无 NaN`);
  };

  formations.triggerRitual([...ferry.arrivalPosition], ferry, jinxi, 2.4);
  assert.equal(ritualFx.visible, true);
  assert.equal(formations.ritualState?.phase, 1);
  assert.equal(formations.ritualState?.phaseKey, 'gather');
  assertZeroLoongNaN('gather');

  // 暂停 dt=0 时仪式进度严格冻结
  formations.update(0, [...ferry.arrivalPosition], { playing: true, modalOpen: false });
  assert.equal(formations.ritualState?.elapsed, 0);

  // 推进至阶段 II（化虹冲霄 -> 跨图锚定目标阵心）
  formations.update(1.3, [...jinxi.arrivalPosition], { playing: true, modalOpen: false });
  assert.equal(formations.ritualState?.phase, 2);
  assert.equal(formations.ritualState?.phaseKey, 'rainbow');
  assert.equal(ritualFx.position.x, jinxi.position[0]);
  assert.equal(ritualFx.position.z, jinxi.position[2]);
  assert.equal(entered.length, 0);
  assertZeroLoongNaN('rainbow');

  // 推进至阶段 III（破云降临与八卦金莲震波扩散）
  formations.update(0.6, [...jinxi.arrivalPosition], { playing: true, modalOpen: false });
  assert.equal(formations.ritualState?.phase, 3);
  assert.equal(formations.ritualState?.phaseKey, 'descent');
  assertZeroLoongNaN('descent');

  // 仪式圆满收束，3D 阵法光效归隐
  formations.update(0.7, [...jinxi.arrivalPosition], { playing: true, modalOpen: false });
  assert.equal(formations.ritualState, null);
  assert.equal(ritualFx.visible, false);
});

