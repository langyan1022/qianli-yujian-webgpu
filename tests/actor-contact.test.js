import assert from 'node:assert/strict';
import test from 'node:test';
import { actorContact } from '../src/world/actor-contact.js';

test('两队村民交会时同时避开两侧，调换更新顺序不改变最近落脚点',()=>{
  const people=[[0,0,0,.32],[1,0,.14,.32]];
  function resolve(list) {
    const q=actorContact(.1,0,.1);
    list.forEach(person=>q.add(...person));
    return q.solve();
  }
  const a=resolve(people),b=resolve(people.toReversed());
  assert.ok(a.hit && b.hit);
  assert.ok(Math.hypot(a.x-b.x,a.z-b.z)<1e-8);
  for (const [x,,z] of people) assert.ok(Math.hypot(a.x-x,a.z-z)>=.66);
  assert.ok(Math.hypot(a.x-.1,a.z-.1)<.66);
});

test('同心时推至车外，桥上行人不影响桥下',()=>{
  const q=actorContact(0,0,0);
  q.add(0,3,0,.3);
  assert.deepEqual(q.solve(),{x:0,z:0,hit:false});
  q.add(0,0,0,.32);
  q.add(0,0,0,1.15);
  q.add(1.4,0,0,.34);
  const a=q.solve();
  assert.ok(a.hit && Math.hypot(a.x,a.z)>=1.49);
  assert.ok(Math.hypot(a.x-1.4,a.z)>=.68);
});
