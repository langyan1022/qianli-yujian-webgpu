import test from 'node:test';
import assert from 'node:assert/strict';
import {CrowdSlots} from '../src/bianliang/crowd-slots.js';

test('教坊换班、近景切换及街市打烊只分配腾出的实例位',()=>{
  const slots=new CrowdSlots();
  const [a,b,c,d,e,f]=Array.from({length:6},(_,i)=>({id:i}));
  let tick=0;
  const draw=(...people)=>{
    tick++;
    for(const [i,p] of people.entries())slots.stage(i,p,p.id*41+tick,p.id-3,4,0,.9,true);
    const order=slots.arrange(people.length);
    assert.equal(order.length,people.length);
    assert.deepEqual(new Set(order.map(row=>row.person)),new Set(people));
    for(const [i,row] of order.entries()){
      assert.equal(row.x,row.person.id*41+tick);
      assert.equal(row.person._crowdSlot,i);
    }
    return order.map(row=>row.person);
  };
  assert.deepEqual(draw(a,b,c,d),[a,b,c,d]);
  // Two newcomers precede four continuing pedestrians in the roster.
  assert.deepEqual(draw(e,a,f,b,c,d),[a,b,c,d,e,f]);
  assert.deepEqual(draw(c,d,f,b,e),[f,b,c,d,e]);
  assert.deepEqual(draw(f,c,e),[f,e,c]);
  assert.deepEqual(draw(),[]);
  assert.deepEqual(draw(c,d,a),[c,d,a]);
});
