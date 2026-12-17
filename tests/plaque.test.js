import test from 'node:test';
import assert from 'node:assert/strict';
import { plaqueGlyphs } from '../src/plaque.js';

test('Horizontal Song signs begin on the right and vertical banners at the top', () => {
  assert.deepEqual(plaqueGlyphs('周家茶坊'), ['坊', '茶', '家', '周']);
  assert.equal(plaqueGlyphs('大雄寶殿').join(''), '殿寶雄大');
  assert.equal(plaqueGlyphs('山居').join(''), '居山');
  assert.deepEqual(plaqueGlyphs('𠮷祥'), ['祥', '𠮷']);
  assert.deepEqual(plaqueGlyphs('酒肆', true), ['酒', '肆']);
  const keys = ['wine', 'tower'];
  assert.deepEqual(plaqueGlyphs(keys), ['tower', 'wine']);
  assert.deepEqual(keys, ['wine', 'tower']);
});
