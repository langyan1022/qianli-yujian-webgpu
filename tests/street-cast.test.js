import test from 'node:test';
import assert from 'node:assert/strict';
import {streetCast,streamCast} from '../src/world/street-cast.js';
import {CrowdSlots} from '../src/bianliang/crowd-slots.js';

test('汴梁分批进城时只出现已编译的步行动画，重复推送与缺装不产生站桩替身',async()=>{
  const walkers=Array.from({length:19},(_,i)=>({id:i}));
  const groups=[{role:'child',list:walkers,cap:18}];
  const wardrobe={child:{split:[{id:'boy'},{id:'girl'},{id:'straw'}]}};
  let release,count=0;
  const pause=new Promise(r=>{release=r;});
  const accept=streetCast(groups,wardrobe,async(g,s,entry)=>{
    ++count;
    await pause;
    return {mesh:{name:s.id,geometry:entry.geometry}};
  });
  const boy={geometry:{}},girl={geometry:{}};
  const first=accept({boy});
  await Promise.resolve();
  assert.equal(count,1);
  assert.ok(groups.every(g=>!g.mesh));
  const second=accept({boy,girl});
  release();
  await first;
  await second;
  assert.deepEqual(groups.map(g=>g.mesh?.name),['boy','girl',undefined]);
  await accept({boy,girl},true);
  assert.equal(count,3);
  assert.ok(groups.every(g=>g.role==='child'&&g.mesh?.geometry));
  assert.equal(groups.flatMap(g=>g.list).length,walkers.length);
  assert.deepEqual(new Set(groups.flatMap(g=>g.list)),new Set(walkers));
});

test('城镇和村落按到达批次启用，货郎不会因少装束变成孩童，已出现的人保留身份',async()=>{
  const porter={id:'porter'},worker={id:'worker'},child={id:'child'};
  const farmer={spec:worker,choices:[worker,porter]},carrier={spec:porter,choices:[porter,worker]};
  const kid={spec:child,choices:[child]};
  const batches=[],pack={child:{geometry:{}}};
  const accept=streamCast([farmer,carrier,kid],async(g,spec)=>{
    batches.push(spec.id);
    return {mesh:{id:spec.id}};
  });
  await accept(pack);
  assert.deepEqual(batches,['child']);
  assert.ok(kid.mesh&&!farmer.mesh&&!carrier.mesh);
  const childBody=kid.mesh;
  pack.worker={geometry:{}};
  await Promise.all([accept(pack),accept(pack)]);
  assert.ok(farmer.mesh&&!carrier.mesh);
  await accept(pack,true);
  assert.deepEqual(batches,['child','worker','worker']);
  assert.equal(carrier.mesh.id,'worker');
  assert.equal(kid.mesh,childBody);
});

test('近景名额每帧重排，骨骼与远景实例恰好各管一人，不重影、不消失',()=>{
  const slots=new CrowdSlots(),people=Array.from({length:21},(_,id)=>({id}));
  for(let tick=0;tick<46;tick++){
    const taken=new Set(people.filter(p=>(p.id+tick)%3===0));
    const list=tick%2?[...people].reverse():people;
    list.forEach((p,i)=>slots.stage(i,p,tick+p.id,0,0,0,1,true,p.id+43));
    const rows=slots.arrange(list.length,taken,14);
    assert.equal(rows.length,14);
    assert.equal(new Set([...taken,...rows.map(r=>r.person)]).size,21);
    for(const row of rows){
      assert.equal(row.x,row.person.id+tick);
      assert.equal(row.sourceIndex,row.person.id+43,'肤色与衣料仍对应同一个人');
    }
  }
});
