import test from 'node:test';
import assert from 'node:assert/strict';
import {roadClock,gateApproaches} from '../src/bianliang/road-clock.js';

test('远处的车马错帧但路程不丢，玩家、镜头和御街近处逐帧让行',()=>{
  const step=roadClock(27),cam={x:0,z:0},wagon={curX:360,curZ:0};
  let calls=0,time=0,elapsed=0;
  for(let tick=0;tick<120;tick++){
    const dt=tick===34?.12:1/60;
    time+=dt;
    const taken=step(0,dt,tick,wagon,cam);
    if(taken<0)continue;
    assert.ok(taken<=.12);
    elapsed+=taken;
    calls++;
  }
  assert.ok(calls<50);
  const hero={x:364,z:0};
  elapsed+=step(0,.02,121,wagon,cam,hero);
  assert.ok(Math.abs(elapsed-time-.02)<1e-7);
  wagon.curX=240;
  assert.equal(step(1,.02,3,wagon,cam),.02);
  wagon.curX=0;
  wagon.curZ=-800;
  assert.equal(step(1,.02,3,wagon,cam,null,{active:true,zMin:-810,zMax:-734}),.02);
  assert.equal(step(1,.02,3,wagon,null),.02);
  const stride=Array.from({length:27},(_,i)=>step(i,.02,8,wagon,cam));
  assert.equal(stride.filter(n=>n>0).length,9);
});

test('城门索引覆盖边界、负坐标和闭合距离变化，超长车回退全量检测',()=>{
  const bridges=Array.from({length:16},(_,i)=>({
    gx:(i-8)*129,gz:160-i*73,alongX:!!(i%2),clearHalf:15+i,gateD:26,
  }));
  const closed=bridges.slice(),index=gateApproaches(closed);
  function check(){
    index.update();
    for(const g of closed){
      const a=(g.stopDistance??g.gateD/2)+12,b=g.clearHalf+1.5;
      for(const i of [-1,0,1])for(const j of [-1,0,1]){
        assert.ok(index.near(g.gx+i*(g.alongX?b:a),g.gz+j*(g.alongX?a:b),12).includes(g));
      }
    }
  }
  check();
  assert.ok(index.near(0,0,2).length<closed.length);
  assert.equal(index.near(0,0,13),closed);
  const old=closed.pop();
  closed[0].stopDistance=200;
  check();
  assert.ok(!index.near(old.gx,old.gz,2).includes(old));
  closed.length=1;
  check();
  closed.length=0;
  check();
  assert.equal(index.near(0,0,1).length,0);
});
