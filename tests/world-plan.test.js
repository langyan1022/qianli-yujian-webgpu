import test from 'node:test';
import assert from 'node:assert/strict';
import { WORLD_DISTRICTS, districtAt, districtSouthRidges, districtPeninsulas, districtBranches, districtEdgeMountains, districtSpan } from '../src/world-plan.js';

test('世界规划区段连续且参数合理', () => {
  assert.ok(WORLD_DISTRICTS.length >= 5, '至少要有 5 个区段');
  assert.equal(WORLD_DISTRICTS[0].from, -9600);
  assert.equal(WORLD_DISTRICTS[WORLD_DISTRICTS.length - 1].to, 9600);
  for (let index = 0; index < WORLD_DISTRICTS.length; index++) {
    const district = WORLD_DISTRICTS[index];
    assert.ok(district.to > district.from, `${district.name} 的区段范围非法`);
    assert.ok(district.waterScale >= .7 && district.waterScale <= 1.5, `${district.name} 的江宽倍率超出范围`);
    assert.ok(district.south.count >= 2, `${district.name} 南岸至少要有 2 座山脊`);
    assert.ok(district.south.height > 150, `${district.name} 南岸山脊高度过低`);
    assert.ok(districtSpan(district) > district.from && districtSpan(district) < district.to);
    if (index > 0) assert.equal(district.from, WORLD_DISTRICTS[index - 1].to, `${district.name} 与上一区段不连续`);
  }
  assert.equal(districtAt(-9600).id, WORLD_DISTRICTS[0].id);
  assert.equal(districtAt(9599).id, WORLD_DISTRICTS[WORLD_DISTRICTS.length - 1].id);
  const ridges = districtSouthRidges();
  const expected = WORLD_DISTRICTS.reduce((sum, district) => sum + district.south.count, 0);
  assert.equal(ridges.length, expected, '南岸山脊数量应与规划配额一致');
  for (const [x, z, rx, rz, height] of ridges) {
    assert.ok(Number.isFinite(x) && Number.isFinite(z) && rx > 100 && rz > 100 && height > 100, '山脊参数非法');
    assert.ok(Math.abs(x) <= 9600, '山脊不应超出画卷范围');
  }
  assert.equal(districtEdgeMountains().length, 4);
  for (const district of WORLD_DISTRICTS.filter(item => item.branch)) {
    assert.ok(district.waterScale >= 1.1, `${district.name} 的支流应只出现在宽水段`);
    assert.ok(district.branch.z > 200, '支流水道应在主江以南');
  }
  for (const [x, z] of districtPeninsulas()) {
    const district = districtAt(x);
    assert.ok(x >= district.from - 400 && x <= district.to + 400, '半岛不应跨区段过远');
    assert.ok(Number.isFinite(z));
  }
  assert.ok(districtBranches().length >= 1);
});

