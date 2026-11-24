import test from 'node:test';
import assert from 'node:assert/strict';
import { BLADE_COLORS, bladeColorForRealmIndex, applyBladeTint } from '../src/realm-visuals.js';

test('剑光颜色按境界取色并夹取边界', () => {
  assert.equal(BLADE_COLORS.length, 6);
  assert.equal(bladeColorForRealmIndex(0), BLADE_COLORS[0]);
  assert.equal(bladeColorForRealmIndex(5), BLADE_COLORS[5]);
  assert.equal(bladeColorForRealmIndex(99), BLADE_COLORS[5]);
  assert.equal(bladeColorForRealmIndex(-4), BLADE_COLORS[0]);
  assert.equal(bladeColorForRealmIndex(Number.NaN), BLADE_COLORS[0]);
});

test('染色会写到剑刃材质的自发光上', () => {
  const make = () => ({ emissive: { hex: 0, setHex(value) { this.hex = value; } } });
  const materials = { silver: make(), silverShade: make(), edge: make() };
  applyBladeTint(materials, 3);
  assert.equal(materials.silver.emissive.hex, BLADE_COLORS[3]);
  assert.equal(materials.edge.emissive.hex, BLADE_COLORS[3]);
  assert.throws(() => applyBladeTint(null, 1));
  assert.throws(() => applyBladeTint(materials, Number.NaN));
});
