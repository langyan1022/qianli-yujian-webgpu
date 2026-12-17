import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three/webgpu';
import {loadRig} from '../tools/measure-rig.mjs';
import {courtyardActors} from './helpers/courtyard-actors.js';
import {firePosts} from '../src/bianliang/fire-watch.js';
import {postHouses,station as g,tread,flights,stepY,watchHeight,watchWalkAt}
  from '../src/bianliang/fire-watch-plan.js';
import {treadPatchAt} from '../src/walkable-surfaces.js';
import {palaceHalls} from '../src/bianliang/palace-halls.js';
import {palaceService} from '../src/bianliang/palace-service.js';
import {patrolAt} from '../src/bianliang/patrol-life.js';
import {PALM_DEPTH,PALM_FORWARD} from '../src/world/household-grip.js';

const root=new T.Group(),blocks=[],palaces=palaceHalls(root,null,blocks),sites=[];
firePosts({palaces,groundAt:{},staticGroup:root},(...a)=>sites.push(a));
palaces.finish();
const {x,z}=postHouses[0],top=g.floor+watchHeight;
const same=(a,b)=>assert.ok(Math.abs(a-b)<1e-5,`${a} ≠ ${b}`);
test('四座巡铺 · 逐级转上顶层再折返，街面、鞋底采样和楼梯不争高度',()=>{
  assert.equal(sites.length,4);
  for(const {x,z} of postHouses){
    const visit=flights.flatMap(run=>Array.from({length:g.steps},(_,j)=>{
      const v=run.start+run.dir*(j+.5)*tread;
      return {u:x+run.x,v:z+v,y:g.floor+stepY(run,v)};
    }));
    let foot=g.floor;
    for(const {u,v,y} of [...visit,...visit.reverse()]){
      same(watchWalkAt(u,v),g.floor);
      const h=watchWalkAt(u,v,foot);
      same(h,y);
      const patch=treadPatchAt(u,h,v);
      assert.ok(patch);
      same(patch(u,v),h);
      assert.ok(Math.abs(foot-h)<=g.rise+.00001);
      foot=h;
    }
    same(watchWalkAt(x-g.lane,z,top),top);
    assert.ok(watchWalkAt(x+g.lane,z,top)<top-1.37);
    assert.equal(watchWalkAt(x+g.halfX+.01,z),null);
  }
});

test('望火楼 · 四面停步，避开上层梯井、栏杆与悬钟',()=>{
  const q={},directions=new Set();
  let prev;
  for(let i=0;i<=60*49;i++){
    patrolAt(i/60,q);
    const {x:u,z:v}=q;
    if(prev)assert.ok(Math.hypot(u-prev.x,v-prev.z)<.03);
    prev={x:u,z:v};
    same(watchWalkAt(x+u,z+v,top),top);
    assert.ok(Math.abs(u)<g.deckX-.8&&Math.abs(v)<g.deckZ-.8);
    const d=Math.hypot(Math.max(0,-u,u-2*g.lane),Math.max(0,Math.abs(v)-g.span));
    assert.ok(d>.88);
    if(q.scan>.99)directions.add([Math.round(Math.sin(q.yaw)),Math.round(Math.cos(q.yaw))].join());
  }
  assert.equal(directions.size,4);
});

test('巡铺 · 近处当值、提灯握距、错身停步、楼上楼下各自应答及远处休眠',async()=>{
  const pack=await courtyardActors('assets/humans/palace/manifest.json');
  pack['song-laborer']=await loadRig(new URL('../public/assets/humans/courtyard/song-laborer.glb',import.meta.url));
  const staff=palaceService(root,palaces,()=>2.6,pack);
  const cam=new T.Vector3(x,top+1.68,z);
  const point=new T.Vector3(),pos=new T.Vector3();
  let max=0,near=10;
  for(let i=0;i<923;i++){
    staff.update(i/20,21,cam);
    assert.equal(staff.actors.length,2);
    const {actor,prop,rig}=staff.posts.cast[1];
    assert.ok(prop.visible);
    rig.arms[0].wrist.localToWorld(point.set(0,PALM_FORWARD,-PALM_DEPTH));
    actor.worldToLocal(point);
    max=Math.max(max,point.distanceTo(prop.position));
    prop.localToWorld(pos.set(0,-.311,0));
    near=Math.min(near,g.deckX-.318-Math.abs(pos.x-x),g.deckZ-.376-Math.abs(pos.z-z));
    const d=Math.hypot(Math.max(0,x-pos.x,pos.x-x-2*g.lane),Math.max(0,Math.abs(pos.z-z)-g.span));
    assert.ok(d>.253);
  }
  assert.ok(near>.235,`灯心离栏杆 ${near}`);
  assert.ok(max<.001,`手掌偏移 ${max}`);
  const [clerk,watch]=staff.posts.cast;
  const a=watch.actor.position.clone(),{ux,uz}=watch.path;
  const hero={x:a.x+ux,y:top,z:a.z+uz};
  for(let i=1;i<30;i++)staff.update(46.1+i/60,11,cam,hero);
  assert.ok(watch.actor.position.distanceTo(a)<.01);
  assert.equal(watch.prop.visible,false);
  const player={position:[hero.x,hero.y,hero.z],yaw:Math.atan2(-ux,uz)};
  const look=staff.nearby(player);
  assert.equal(look?.kind,'palace-lookout');
  let line='';
  assert.ok(look.respond(text=>{line=text;}));
  assert.ok(line.includes(postHouses[0].view));
  player.position[1]=g.floor;
  assert.equal(staff.nearby(player),undefined);
  const c=clerk.actor.position;
  const book=staff.nearby({position:[c.x-1.66,c.y,c.z],yaw:Math.PI/2});
  assert.equal(book?.kind,'palace-register');
  staff.update(48,11,new T.Vector3(991,8,991));
  assert.equal(staff.actors.length,0);
  assert.ok(!staff.root.visible&&!clerk.actor.visible&&!watch.actor.visible);
});
