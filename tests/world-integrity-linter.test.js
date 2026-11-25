import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createWorld } from '../src/world.js';
import { auditProceduralWorldIntegrity } from './helpers/world-integrity-linter.js';

test('Automated Procedural World Integrity Linter passes with zero clipping, sky-fin, stair-slope, or cross-layer violations', () => {
  const scene = new THREE.Scene();
  const world = createWorld(scene, { textures: false, detailScale: 0.72 });
  const report = auditProceduralWorldIntegrity(world);

  assert.equal(
    report.issues.length,
    0,
    `Expected 0 world integrity violations, got:\n${report.issues.join('\n')}`,
  );
  assert.equal(report.metrics.sanitizedVertices, 0, 'Zero non-finite vertices');
  assert.equal(report.metrics.skyFinTriangles, 0, 'Zero sky-fin triangles in bunds/canals/roads');
  assert.equal(report.metrics.steepOutdoorStairs, 0, 'Zero >32.5° steep outdoor staircases');
  assert.ok(report.metrics.yunshuoCampReliefM <= 6.5, `Yunshuo camp sits on flat bench, got relief=${report.metrics.yunshuoCampReliefM}m`);
  assert.equal(report.metrics.moatWaterChecksPassed, 3, 'Jinxi encircling outer moat holds deep water on west, east, and south sides');
});
