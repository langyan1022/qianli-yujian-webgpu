import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three/webgpu';
import {
  createSongCrowdPBRTextures,
  computeWeldedSmoothNormals,
  normalizeMorphGLBGeometry,
  bakeProceduralHumanWalkMorphs,
  createInstancedMorphDriver,
  createMorphInstancedPBRMaterial,
  createSongHumanPBRMaterial,
  loadRealCreatureAssetPack,
  loadRealSongHumanPack,
} from '../src/instanced-morph-pipeline.js';
import {
  createUrbanCrowdGeometries,
  createUrbanDynamicAssetGeometries,
} from '../src/song-creatures.js';

const ROOT = path.resolve(import.meta.dirname, '..');

test('开源写实动物 GLB 资产清单与文件完整性校验', () => {
  const manifestPath = path.join(ROOT, 'public/assets/creatures/manifest.json');
  assert.ok(fs.existsSync(manifestPath), 'manifest.json must exist');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  assert.ok(manifest.creatures && typeof manifest.creatures === 'object');
  for (const [key, cfg] of Object.entries(manifest.creatures)) {
    assert.ok(cfg.url, `${key} must define url`);
    const rel = cfg.url.replace(/^\.\//, '');
    const filePath = path.join(ROOT, 'public', rel);
    assert.ok(fs.existsSync(filePath), `${key} asset file must exist: ${filePath}`);
    assert.ok(fs.statSync(filePath).size > 10_000, `${key} asset must be non-empty GLB/FBX`);
  }
});

test('WebGPU InstancedMesh Morph 驱动器、平滑法线焊接与宋代丝绸 PBR 材质全链路验证', async () => {
  const pbr = createSongCrowdPBRTextures();
  assert.ok(pbr.silkBump?.isDataTexture && pbr.silkRough?.isDataTexture && pbr.furBump?.isDataTexture);

  // 验证平直折面几何体焊接平滑法线与 Morph GLB 归一化
  const raw = new THREE.BoxGeometry(100, 180, 140).toNonIndexed();
  const basePos = raw.attributes.position;
  const delta0 = new Float32Array(basePos.count * 3);
  for (let i = 0; i < basePos.count; i++) delta0[i * 3 + 1] = 10;
  raw.morphAttributes.position = [new THREE.Float32BufferAttribute(delta0, 3)];
  raw.morphTargetsRelative = true;

  const welded = computeWeldedSmoothNormals(basePos);
  assert.equal(welded.length, basePos.count * 3);

  const norm = normalizeMorphGLBGeometry(raw, {
    targetHeight: 1.62,
    alignMinYToZero: true,
    smoothNormals: true,
    coatNormalize: true,
  });
  let baseMinY = Infinity, baseMaxY = -Infinity;
  const nPos = norm.attributes.position;
  for (let i = 0; i < nPos.count; i++) {
    const y = nPos.getY(i);
    if (y < baseMinY) baseMinY = y;
    if (y > baseMaxY) baseMaxY = y;
  }
  assert.ok(Math.abs(baseMinY) < 1e-3, 'base min.y should align to 0');
  assert.ok(Math.abs(baseMaxY - 1.62) < 1e-2, 'base height should match 1.62m');
  assert.equal(norm.morphAttributes.position.length, 1);
  assert.equal(norm.morphAttributes.normal.length, 1);
  assert.ok(norm.attributes.uv, 'missing UVs should be auto-projected');

  // 验证宋代次要人物 6 帧关节步行 Morph 与零 GC morphTexture 写入
  const crowds = createUrbanCrowdGeometries({ compact: true, withMorphs: true });
  assert.ok(crowds.scholar.morphAttributes.position.length === 6);
  const mat = createMorphInstancedPBRMaterial({
    clothTint: true,
    bumpMap: pbr.silkBump,
    roughnessMap: pbr.silkRough,
  });
  const inst = new THREE.InstancedMesh(crowds.scholar, mat, 8);
  const driver = createInstancedMorphDriver(inst);
  assert.ok(driver && inst.morphTexture);
  driver.setPhase(0, 0.35, 1.0);
  driver.setPhase(1, 0.0, 0.0);
  driver.commit();
  const texData = inst.morphTexture.image.data;
  const stride = driver.frameCount + 1;
  assert.equal(texData[0], 1.0, 'relative morph base weight = 1');
  const sumW0 = Array.from(texData.subarray(1, stride)).reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(sumW0 - 1.0) < 1e-5, 'active frame weights should sum to amp');
  const sumW1 = Array.from(texData.subarray(stride + 1, stride * 2)).reduce((a, b) => a + b, 0);
  assert.equal(sumW1, 0, 'idle slot should have zero morph weight');

  // 验证动态资产拆分的无马车厢 carriageBox 与无马骑士 riderTop
  const dyn = createUrbanDynamicAssetGeometries({ compact: true });
  assert.ok(dyn.carriageBox.attributes.position.count < dyn.carriage.attributes.position.count);
  assert.ok(dyn.riderTop.attributes.position.count < dyn.rider.attributes.position.count);

  // Node 环境下异步 GLB 加载优雅返回 null 不报错
  assert.equal(await loadRealCreatureAssetPack(), null);
  assert.equal(await loadRealSongHumanPack(), null);
});

test('Blender 5.2 全年龄/双性别北宋骨骼人物与 LOD1 群演 GLB 资产清单、魔数校验与 TSL 象限染色材质验证', () => {
  const manifestPath = path.join(ROOT, 'public/assets/humans/manifest.json');
  assert.ok(fs.existsSync(manifestPath), 'humans manifest.json must exist');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const required = [
    'song-scholar', 'song-lady', 'song-lady-cloak', 'song-woman', 'song-elder-woman',
    'song-merchant', 'song-patrol', 'song-boy', 'song-girl',
    'song-guard', 'song-official', 'song-commoner',
  ];
  for (const id of required) {
    const cfg = manifest.humans?.[id];
    assert.ok(cfg, `Missing human archetype: ${id}`);
    assert.equal(cfg.walkClip, 'Walk');
    assert.equal(cfg.idleClip, 'Idle');
    assert.equal(cfg.bones, 20);
    for (const url of [cfg.url, cfg.lod1Url]) {
      assert.ok(url, `${id} must define both url and lod1Url`);
      const fp = path.join(ROOT, 'public', url.replace(/^\.\//, ''));
      assert.ok(fs.existsSync(fp), `Missing GLB file: ${fp}`);
      const buf = fs.readFileSync(fp);
      assert.equal(buf.subarray(0, 4).toString('ascii'), 'glTF', `${fp} must be valid binary glTF`);
      assert.ok(buf.length > 80_000, `${fp} size unexpectedly small: ${buf.length}`);
    }
    assert.ok(cfg.lod1Tris < cfg.tris * 0.25, `${id} LOD1 tris must be <= 25% of LOD0`);
  }

  // 验证 TSL 材质构造与独立着色器缓存键及衣袍染色属性
  const fakeTex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  const matSkin = createSongHumanPBRMaterial({ map: fakeTex }, { isInstancedMorph: false, clothTintColor: 0x489698, tintStrength: 0.85, archetypeKey: 'song-scholar' });
  const matInst = createSongHumanPBRMaterial({ map: fakeTex }, { isInstancedMorph: true, tintStrength: 0.85, archetypeKey: 'song-scholar' });
  assert.ok(matSkin.isSongStandardNodeMaterial && matInst.isSongStandardNodeMaterial);
  assert.notEqual(matSkin.customProgramCacheKey(), matInst.customProgramCacheKey());
  assert.ok(matSkin._clothTintColor?.isColor && matSkin.userData.uClothTint?.value === matSkin._clothTintColor);
});
