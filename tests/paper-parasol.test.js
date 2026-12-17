import test from 'node:test';
import assert from 'node:assert/strict';
import {paperParasol} from '../src/world/paper-parasol.js';

test('Paper, ribs and runner share two draws and meet the crown',()=>{
  const {sheet,pole}=paperParasol();
  for(const geo of [sheet,pole]){
    geo.computeBoundingBox();
    assert.equal(geo.groups.length,0);
    assert.ok(geo.index.count<4500);
    for(const a of Object.values(geo.attributes))assert.ok(a.array.every(Number.isFinite));
  }
  assert.ok(sheet.boundingBox.max.y>1.2175 && pole.boundingBox.max.y>1.2175);
  assert.ok(pole.boundingBox.min.y<0);
  assert.ok(sheet.boundingBox.min.y>1);
  assert.ok(pole.boundingBox.max.x>=sheet.boundingBox.max.x-.001);
  assert.ok(sheet.attributes.uv.array.every(v=>v>=0 && v<=1));
  for(let i=0;i<sheet.attributes.normal.count;i++)assert.ok(sheet.attributes.normal.getY(i)>.8);
});
