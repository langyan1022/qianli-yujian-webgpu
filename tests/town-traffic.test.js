import test from 'node:test';
import assert from 'node:assert/strict';
import { startTownTraffic,streetMargins,townAxle,townVehiclePose } from '../src/world/town-traffic.js';
import { planFootpaths,promenadeTime,walkingPoint } from '../src/world/town-footways.js';
import { MARKET_STREET } from '../src/song-market-towns.js';
import { collectTraffic, trafficGap } from '../src/world/traffic-contacts.js';
import { createStreetDriver } from '../src/world/town-yield.js';
import { cityPace, nearbyWalker, clearToReverse } from '../src/bianliang/traffic-yield.js';

function road(pts,n,junction) {
  const cum=[0];
  for(let i=1;i<pts.length;i++)cum.push(cum.at(-1)+Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]));
  return Array.from({length:n},(_,i)=>({
    pts,cum,totalLen:cum.at(-1),speed:i%2?3.5:2.35,phase:i*2.43,
    halfWheelbase:i%2?.56:1.15,kind:i%2?'rider':'carriage',heightFn:()=>2.47,junction,
  }));
}

const crossing=()=>[
  ...road([[178,754],[178,1020]],16,{at:132,beat:12.4,shift:0}),
  ...road([[38,886],[326,886]],16,{at:140,beat:12.4,shift:.5}),
];

test('Opposite lanes share the tower opening and alternate with the crossing street',()=>{
  const all=crossing();
  const [ns,ew]=startTownTraffic(all);
  assert.equal(ew.n,16);
  let minGap=Infinity;
  const count=[0,0];
  for(let t=0;t<ns.n*ns.beat;t+=1/15){
    const live=[];
    for(const v of all){
      const {wx:x,wz:z,yaw:a}=townAxle(v,t);
      if(Math.abs(x-178)>15||Math.abs(z-886)>15)continue;
      count[Number(v.street===ew)]++;
      // Conservative envelopes at the front and back wheel, chest and muzzle.
      const centres=v.kind==='rider'?[[-.66,.5],[0,.62],[.78,.48]]
        :[[-.71,1.14],[.51,1.14],[1.61,.622],[2.41,.57],[3.1,.46]];
      const disks=centres.map(([u,r])=>[x+u*Math.sin(a),z+u*Math.cos(a),r]);
      for(const [px,pz,r] of disks)for(const [qx,qz,s] of live){
        minGap=Math.min(minGap,Math.hypot(px-qx,pz-qz)-r-s);
      }
      live.push(...disks);
    }
  }
  assert.ok(count.every(n=>n>3000));
  assert.ok(minGap>.46,`traffic gap ${minGap}`);
});

test('A full market circuit including both returns has a continuous axle and heading',()=>{
  const items=road(MARKET_STREET,4);
  const [street]=startTownTraffic(items);
  for(const v of items) {
    let prev=townVehiclePose(v,0);
    const duration=street.beat*street.n;
    for(let t=1/45;t<duration;t+=1/45) {
      const p=townVehiclePose(v,t);
      const speed=45*Math.hypot(p.wx-prev.wx,p.wz-prev.wz);
      assert.ok(speed>.68&&speed<5.15);
      assert.ok(Math.cos(p.yaw-prev.yaw)>.9993);
      assert.ok(Math.abs(p.pitch)<1e-8);
      prev=p;
    }
    const p0=townAxle(v,0), p1=townAxle(v,duration);
    assert.ok(Math.hypot(p0.wx-p1.wx,p0.wz-p1.wz)<1e-7);
  }
});

test('A projecting shop splits a footway without forcing pedestrians under wheels',()=>{
  const paths=streetMargins([[0,0],[94,0]],{
    pointInObstacle:(x,z)=>x>42&&x<48&&z>0,
  });
  assert.deepEqual(paths.map(a=>a.length),[1,2]);
  for(const [,z] of paths.flat(2))assert.ok(Math.abs(z)>3.45);
});

test('Pedestrians wait at the kerb, preserve gait time during a hold and cross both ways',()=>{
  const vehicles=crossing();
  const streets=startTownTraffic(vehicles);
  const pts=Array.from({length:41},(_,i)=>[181.6,866+i]);
  const person={moving:true,footway:true,pts,cum:pts.map((_,i)=>i),
    totalLen:40,progress:2,speed:1.2,lateral:0,phase:.85};
  planFootpaths({locals:[person]},[],streets,vehicles);
  assert.equal(person.crossings.length,1);
  let held=0,last=0;
  for(let tick=0;tick<=3550;tick++){
    const t=tick/10;
    const moved=promenadeTime(person,t);
    assert.equal(promenadeTime(person,t),moved);
    assert.ok(moved>=last-1e-6&&moved-last<=.10001);
    if(person.waiting){
      held++;
      const p=(person.progress+person.speed*moved)%80;
      assert.ok(Math.abs(Math.min(p,80-p)-20)>3.25);
    }
    last=moved;
  }
  assert.ok(held>0&&last>240);
});

test('清溪车队遇人减速等候，放行后保持车序和路口间隔',()=>{
  const vehicles=crossing();
  for(const v of vehicles) v.scale=v.kind==='carriage'?1.095:1.15;
  startTownTraffic(vehicles);
  const drive=createStreetDriver(vehicles);
  const hero={x:176.49,z:886,y:2.47};
  const dt=.1;
  let closest=Infinity,queue=0,slow=0;
  const disks=[];
  function watch(x,y,z,r) {
    // Only compare to other teams, not to this vehicle's own wheels.
    for(let i=0;i<compare;i++) {
      const {u,w,s}=disks[i];
      if (Math.abs(u-x)>3 || Math.abs(w-z)>3) continue;
      assert.ok(Math.hypot(u-x,w-z)>r+s+.12);
    }
    disks.push({u:x,w:z,s:r});
  }
  let compare=0;
  for(let i=0;i<3800;i++){
    const t=i*dt+3.4;
    const visitor=i<620 ? hero : null;
    drive(t,dt,visitor);
    disks.length=0;
    let waiting=0;
    for(const v of vehicles){
      const {wx:x,wz:z,yaw}=townAxle(v,t+dt);
      if(v.curX!==undefined) assert.ok(Math.hypot(v.curX-x,v.curZ-z)<.51);
      Object.assign(v,{curX:x,curZ:z,ux:Math.sin(yaw),uz:Math.cos(yaw)});
      if(visitor) {
        closest=Math.min(closest,trafficGap(v,x,z,v.ux,v.uz,visitor));
        if(!v.moving)waiting++;
        if(v.roadPace>.05 && v.roadPace<.86)slow++;
      }
      if(i%2===0) {
        compare=disks.length;
        collectTraffic(v,2.47,watch);
      }
    }
    queue=Math.max(queue,waiting);
  }
  assert.ok(closest>.4 && closest<.68 && queue>=3 && slow>5);
  for(const v of vehicles){
    assert.equal(v.roadPace,1);
    assert.ok(Math.abs(v.roadDelay/v.street.beat-Math.round(v.roadDelay/v.street.beat))<1e-6);
  }
});

test('弯道看马头的轨迹，在主角面前停住，隔层行人不挡路',()=>{
  const p={x:176.8,y:2.47,z:759.62};
  for(const height of [0,4]){
    const all=crossing().slice(0,16);
    startTownTraffic(all);
    const drive=createStreetDriver(all);
    let n=0,min=Infinity;
    for(let i=0;i<700;i++){
      const t=i/30+5;
      drive(t,1/30,{...p,y:p.y+height});
      for(const v of all) {
        const {wx,wz,yaw}=townAxle(v,t+1/30);
        min=Math.min(min,trafficGap(v,wx,wz,Math.sin(yaw),Math.cos(yaw),p));
        if(!v.moving)n++;
      }
    }
    if(height)assert.equal(n,0);
    else assert.ok(n>5 && min>.23,'curve gap '+min);
  }
});

test('汴梁行车先减速，主角走开后起步，倒车也要看人',()=>{
  const scratch={};
  for(const [kind,speed] of [['carriage',5.8],['rider',7.2],['donkey',3.9]]) {
    const v={kind,scale:1.31,ux:0,uz:1,curX:0,curZ:0,segIdx:0,dist:0,
      poly:{points:[[0,0],[0,80]],segDir:[[0,1]],cumDist:[0,80],totalLen:80}};
    const hero={x:0,y:1,z:14,active:true};
    assert.equal(nearbyWalker(v,hero,()=>6),null);
    let slow=false;
    for(const dt of [.12,.03,1/60]) {
      v.roadPace=1;
      v.dist=v.curZ=0;
      for(let i=0;i<7/dt;i++){
        const p=nearbyWalker(v,hero,()=>1);
        const rate=cityPace(v,p,speed,dt,scratch);
        if(rate>0 && rate<.78)slow=true;
        v.dist+=rate*speed*dt;
        v.curZ=v.dist;
      }
      assert.ok(slow && !v.roadPace);
      const gap=trafficGap(v,0,v.curZ,0,1,hero);
      assert.ok(gap>.42 && gap<.65);
      const rear={...hero,z:v.curZ-3.31};
      assert.equal(clearToReverse(v,rear,v.dist-2.8,scratch),false);
      assert.equal(clearToReverse(v,hero,v.dist-2.8,scratch),true);
      const release=cityPace(v,null,speed,dt,scratch);
      assert.ok(release>0 && release<1);
      for(let i=0;i<1/dt;i++)cityPace(v,null,speed,dt,scratch);
      assert.equal(v.roadPace,1);
    }
  }
});

test('对面车道被堵时在路边等候，等不到空当就转身原路返回',()=>{
  const vehicles=crossing();
  const streets=startTownTraffic(vehicles);
  const drive=createStreetDriver(vehicles);
  const pts=Array.from({length:41},(_,i)=>[174.22,866+i]);
  const p={moving:true,footway:true,pts,cum:pts.map((_,i)=>i),
    totalLen:40,progress:6,speed:1.21,lateral:.04,phase:1.84};
  planFootpaths({locals:[p]},[],streets,vehicles);
  const hero={x:176.49,z:886,y:2.47};
  let prev=null,pivot=false,turned=false;
  const dt=.05;
  for(let i=0;i<1350;i++){
    const now=3.4+i*dt;
    if(i)drive(now-dt,dt,i<890?hero:null);
    const t=promenadeTime(p,now);
    const raw=(p.progress+t*p.speed)%(2*p.totalLen);
    const pos=walkingPoint(p,Math.min(raw,80-raw),raw<=40?1:-1);
    // At a path end the 30 cm lateral offset is eased to zero over
    // 69 cm, with a peak derivative of 1.5. A pivot cannot teleport.
    const limit=p.speed*Math.hypot(1,.3*1.5/.69);
    if(prev)assert.ok(Math.hypot(pos.x-prev.x,pos.z-prev.z)<=dt*limit+.0001);
    if(p.aboutFace>.05)pivot=true;
    if(pivot && raw>40)turned=true;
    for(const v of vehicles) {
      const {wx,wz,yaw}=townAxle(v,now);
      if((wx-pos.x)**2+(wz-pos.z)**2<36){
        const gap=trafficGap(v,wx,wz,Math.sin(yaw),Math.cos(yaw),pos);
        assert.ok(gap>-.065,'gap '+gap+' at '+now);
      }
    }
    prev=pos;
  }
  assert.ok(turned);
});
