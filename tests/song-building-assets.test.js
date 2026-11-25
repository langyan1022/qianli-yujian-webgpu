import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';

import { SONG_BUILDING_CATALOG, SONG_BUILDING_BY_ID } from '../src/song-building-assets.js';
import { createImperialBianliangWorld } from '../src/song-imperial-bianliang.js';
import { createWorld } from '../src/world.js';

const ROOT_DIR = path.resolve(import.meta.dirname, '..');
const MANIFEST_PATH = path.join(ROOT_DIR, 'public', 'assets', 'buildings', 'manifest.json');

test('15 Song Dynasty building GLB manifest, LOD0 + LOD1 files, and size budgets are valid', () => {
  assert.equal(SONG_BUILDING_CATALOG.length, 15, 'Catalog must declare all 15 Song buildings');
  assert.ok(fs.existsSync(MANIFEST_PATH), 'public/assets/buildings/manifest.json must exist');

  const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
  const keys = Object.keys(manifest.buildings || {});
  assert.equal(keys.length, 15, `manifest must contain 15 buildings, got ${keys.length}`);

  let totalLod0Bytes = 0;
  let totalLod1Bytes = 0;
  for (const entry of SONG_BUILDING_CATALOG) {
    const cfg = manifest.buildings[entry.id];
    assert.ok(cfg, `Missing manifest entry for ${entry.id}`);
    const lod0File = path.join(ROOT_DIR, 'public', cfg.url.replace(/^\.\//, ''));
    const lod1File = path.join(ROOT_DIR, 'public', cfg.lod1Url.replace(/^\.\//, ''));
    assert.ok(fs.existsSync(lod0File), `Missing LOD0 GLB: ${lod0File}`);
    assert.ok(fs.existsSync(lod1File), `Missing LOD1 GLB: ${lod1File}`);

    const s0 = fs.statSync(lod0File).size;
    const s1 = fs.statSync(lod1File).size;
    totalLod0Bytes += s0;
    totalLod1Bytes += s1;
    assert.ok(s0 > 80_000 && s0 < 1_200_000, `${entry.id} LOD0 size out of budget: ${s0} bytes`);
    assert.ok(s1 > 12_000 && s1 < 400_000, `${entry.id} LOD1 size out of budget: ${s1} bytes`);
    assert.ok(cfg.tris >= 6000 && cfg.tris <= 12000, `${entry.id} LOD0 tris out of budget: ${cfg.tris}`);
    assert.ok(cfg.lod1Tris >= 1000 && cfg.lod1Tris <= 4500, `${entry.id} LOD1 tris out of budget: ${cfg.lod1Tris}`);
  }
  assert.ok(totalLod0Bytes < 12 * 1024 * 1024, `All 15 LOD0 GLBs should stay <12MB, got ${(totalLod0Bytes / 1048576).toFixed(2)}MB`);
  assert.ok(totalLod1Bytes < 4.2 * 1024 * 1024, `All 15 LOD1 GLBs should stay <4.2MB, got ${(totalLod1Bytes / 1048576).toFixed(2)}MB`);
});

test('Imperial Bianliang integrates all 15 Song buildings with zero road intrusions', () => {
  const scene = new THREE.Scene();
  const world = createImperialBianliangWorld(scene, { previewMode: false });

  const stats = world.songBuildingInstancer.getStats();
  assert.equal(stats.distinctTypes, 15, `All 15 Song buildings must appear in Bianliang, got ${stats.distinctTypes}: ${world.songBuildingInstancer.distinctIds.join(', ')}`);
  assert.ok(stats.placedCount >= 120, `Expected >=120 sculpted Song building placements in Bianliang, got ${stats.placedCount}`);

  let roadViolations = 0;
  for (const p of world.songBuildingInstancer.placements) {
    const spec = SONG_BUILDING_BY_ID[p.id];
    if (spec.category === 'bridge') continue;
    const r = Math.min(spec.width, spec.depth) * 0.35 * (p.scaleX || 1);
    if (world.roadCorridorGuard.isBlocked(p.x, p.z, r)) {
      roadViolations++;
    }
  }
  assert.equal(roadViolations, 0, `Expected 0 road corridor intrusions by Bianliang sculpted buildings, got ${roadViolations}`);
});

test('Main World integrates all 15 Song buildings grounded on dry terrain with zero road intrusions', () => {
  const scene = new THREE.Scene();
  const world = createWorld(scene, { textures: false, detailScale: 0.72 });

  const stats = world.songBuildingInstancer.getStats();
  assert.equal(stats.distinctTypes, 15, `All 15 Song buildings must appear in Main World, got ${stats.distinctTypes}: ${world.songBuildingInstancer.distinctIds.join(', ')}`);
  assert.ok(stats.placedCount >= 50, `Expected >=50 sculpted Song building placements in Main World, got ${stats.placedCount}`);

  let waterViolations = 0;
  let dryBridgeViolations = 0;
  let bridgeCount = 0;
  for (const p of world.songBuildingInstancer.placements) {
    const spec = SONG_BUILDING_BY_ID[p.id];
    const g = world.landscape.groundAt(p.x, p.z);
    if (spec.category === 'bridge') {
      bridgeCount++;
      if (g >= 0.35) dryBridgeViolations++;
      continue;
    }
    if (g < 0.55) waterViolations++;
  }
  assert.equal(waterViolations, 0, `Expected 0 water-submerged land sculpted buildings in Main World, got ${waterViolations}`);
  assert.ok(bridgeCount >= 2, `Expected >=2 real water-spanning bridges in Main World, got ${bridgeCount}`);
  assert.equal(dryBridgeViolations, 0, `Expected 0 dry-grass bridges in Main World, got ${dryBridgeViolations}`);
});
