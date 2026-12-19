import test from 'node:test';
import assert from 'node:assert/strict';
import {Group,Vector3,PerspectiveCamera} from 'three/webgpu';
import {followRider} from '../src/huaguo/excursion.js';
import {createAffection,roomForTwo} from '../src/companion-affection.js';
import {heroLip,residentLip} from '../src/affection-pose.js';
import {residentMotion} from '../src/companion-motion.js';
import {updateHero} from '../src/hero.js';
import {loadHero,loadOutfits} from './helpers/touring-rigs.js';
import {Simulation} from '../src/simulation.js';
import {createXianxiaTouringController} from '../src/xianxia-touring-modes.js';

function fixture(sim={state:{player:{}}},ground=()=>5){
  const p=sim.state.player,actor=new Group();
  p.position=[71,5,-261];p.yaw=-1.1;p.pitch=p.speed=0;
  p.velocity=[0,0,0];p.walkAirborne=false;
  actor.position.set(71.87,5,-261.317);
  const state={hand:{weight:1}},pose={};
  let returned=0;
  const messages=[];
  const pair=createAffection({sim,ground,actor,state,pose,
    notify:text=>messages.push(text),returned(){returned++;}});
  function step(t){
    for(let i=0;i<Math.round(t*60);i++)pair.step(1/60);
  }
  return {sim,state,pair,step,p,pose,actor,messages,get returned(){return returned;}};
}

test('拥抱、轻吻、抱起与放下共用状态，一次退出不会重复触发或把人留在空中',()=>{
  const f=fixture(),{pair,state,actor,p,step,pose}=f;
  assert.ok(pair.begin());
  assert.equal(state.hand.weight,0);
  step(1.42);
  assert.equal(pair.prompt().hug,'轻吻');
  const standing=actor.position.clone();
  pair.press('Z');step(1.79);
  assert.equal(pose.affection.lids,1);
  assert.equal(pose.affection.touch,1);
  pair.press('X');step(2.37);
  assert.equal(pose.affection.phase,'hug');
  pair.press('X');step(1.87);
  assert.equal(pair.prompt().action,'放下');
  assert.ok(pose.affection.moving&&actor.position.y>standing.y+.42);
  pair.press('X');step(1.67);
  assert.ok(actor.position.distanceTo(standing)<1e-6);
  assert.equal(pose.seat,0);
  pair.press('X');step(.76);pair.press('Y');step(2.74);
  assert.equal(f.returned,1);assert.ok(!pair.current());
  assert.equal(actor.position.y,p.position[1]);
  assert.ok(pair.begin());step(1.5);pair.press('Z');step(2);
  pair.press('Y');step(2);
  assert.ok(!pair.current());assert.equal(f.returned,2);
  pair.begin();step(1.48);pair.press('X');step(1);
  p.position[2]+=56;step(.04);
  assert.equal(state.affection,null);assert.equal(pose.affection,null);assert.equal(pose.seat,0);
});

test('过陡或有墙时不拉人穿墙，肩侧太窄不能抱起',()=>{
  assert.equal(roomForTwo({},()=>.11,0,0,0,0),false);
  const {pair,sim,step,messages}=fixture();
  sim.pointHitsCollider=()=>true;
  assert.equal(pair.begin(),false);
  assert.equal(messages.length,1);
  sim.pointHitsCollider=null;
  pair.begin();step(1.45);
  const p=sim.state.player;
  sim.pointHitsCollider=(x,y,z)=>Math.hypot(x-p.position[0],z-p.position[2])>.5;
  pair.press('X');
  assert.equal(messages.length,2);
  step(1.92);
  assert.equal(pair.prompt().action,'公主抱');
});

test('公主抱可转身慢走，疾跑和跳跃不切走姿态，到池边止步，松开后恢复控制',()=>{
  const sim=new Simulation([]),hero=new Group(),scene=new Group();
  const f=fixture(sim),{p,state,pair}=f;
  hero.userData.hero={companion:state};
  const bank=72.67;
  const ground=x=>x>bank?1:5;
  const walk=createXianxiaTouringController({sim,scene,heroPlayer:hero,surfaceYAt:ground,isWaterAt:x=>x>bank,waterYAt:()=>1});
  assert.equal(walk.setMode('walk',{silent:true}),true);
  const tick=(time,input={})=>{
    for(let i=0;i<time*60;i++){
      walk.update(1/60,i/60,input);
      pair.step(1/60);
    }
  };
  assert.ok(pair.begin());tick(1.61);
  pair.press('X');tick(1.13);
  tick(.43,{forward:1,turn:1,jump:true,boost:true});
  assert.equal(state.affection.phase,'lift');
  assert.equal(p.speed,0);
  tick(.33,{forward:1});
  assert.equal(state.affection.phase,'carry');
  const yaw=p.yaw;
  tick(.19,{turn:1,forward:1,jump:true,boost:true});
  assert.ok(p.yaw>yaw&&p.speed>.8&&p.speed<1.13&&!p.walkAirborne);
  tick(3.21,{forward:1,boost:true});
  assert.ok(p.position[0]>71.8&&p.position[0]<bank-.31);
  assert.equal(p.position[1],5);
  pair.press('Y');tick(2.73);assert.equal(pair.current(),false);
  assert.ok(pair.begin());tick(1.5);tick(1.049,{forward:-1});
  assert.equal(pair.current(),false);
  tick(.48,{forward:-1,boost:true});
  assert.ok(Math.abs(p.speed)>3.97);
});

test('第一人称临时让给双人镜头，最大变焦仍看得见两人，松开后恢复',()=>{
  for(const zoom of [0,-2400]){
    const {p,sim,pair,step}=fixture();
    sim.trunkGridColliders=[];
    const camera=new PerspectiveCamera(57,16/9,.072,4000);
    const companion={get embracing(){return pair.current();},framePair:pair.frame};
    const view=followRider(camera,{obstructsCamera:()=>false},{sim,tour:{isWalking:true},p,companion});
    const range=()=>Math.hypot(camera.position.x-p.position[0],camera.position.z-p.position[2]);
    view.change();view.zoom(zoom);view.frame();
    assert.ok(view.first&&view.hideRider&&range()<.1);
    assert.ok(pair.begin());
    for(let i=0;i<694;i++){
      if(i===112)pair.press('Z');
      if(i===366)pair.press('X');
      if(i===522)pair.press('Y');
      step(1/60);view.frame();
      assert.ok(view.first);
      if(pair.current()){
        assert.ok(!view.hideRider&&range()>.69,'镜头不能穿进人物或隐藏主角');
        assert.equal(camera.fov,57);
      }
    }
    assert.ok(!pair.current()&&view.hideRider&&range()<.1);
    assert.equal(camera.fov,67);
  }
});

test('从牵手转为相拥，全程两人都在镜头中间，松开后沿原方向并肩',()=>{
  const {p,pair,actor,state}=fixture();
  const yaw=p.yaw,at=new Vector3(...p.position);
  const right=new Vector3(Math.cos(yaw),0,Math.sin(yaw));
  const back=new Vector3(-Math.sin(yaw),0,Math.cos(yaw));
  const start=at.clone().addScaledVector(right,.752).addScaledVector(back,.022);
  actor.position.copy(start);actor.rotation.y=-yaw;
  assert.ok(pair.begin());
  const eye=new Vector3(),look=new Vector3(),middle=new Vector3(),prev=new Vector3(),aim=new Vector3();
  for(let i=0;i<185;i++){
    if(i===104)pair.press('Y');
    pair.step(1/60);
    const c=Math.cos(p.yaw),s=Math.sin(p.yaw);
    eye.set(.36*c-4.54*s,1.53,.36*s+4.54*c).add(at);
    look.set(.36*c+.27*s,1.413,.36*s-.27*c).add(at);
    pair.frame(eye,look);
    middle.lerpVectors(at,actor.position,.5);
    middle.y+=1.26;
    aim.subVectors(look,eye).normalize();
    assert.ok(middle.sub(eye).angleTo(aim)<.18,'视线不能转到两人之外');
    if(i)assert.ok(prev.angleTo(aim)*60<1.48,'避免快速反向甩镜');
    prev.copy(aim);
  }
  assert.equal(state.affection,null);
  assert.ok(Math.abs(p.yaw-yaw)<.0001);
  assert.ok(actor.position.distanceTo(start)<.001);
  assert.ok(Math.abs(actor.rotation.y+yaw)<.0001);
});

test('三套装束实骨架接触，轻吻不漂移，托住背部和膝弯，起落时不悬脚',async t=>{
  const [pilot,[base,garden,voyage]]=await Promise.all([loadHero(t,true),loadOutfits()]);
  const {state,pair,p,actor,pose}=fixture();
  actor.add(base);
  const model=residentMotion(base,()=>{});
  model.fit(garden,'garden')();model.fit(voyage,'voyage')();
  const hero=pilot.userData.hero;
  hero.companion=state;
  const b=model.bones;
  const bones=Object.fromEntries(hero.glbSkin.skeleton.bones.map(o=>[o.name,o]));
  const head=bones.Head;
  const spine=bones.Spine1.position.clone();
  const panel=hero.glbSkin.geometry.attributes.position;
  const restZ=panel.getZ(226992);
  let deepBends=0;
  let time=0,touches=0,liftFrames=0;
  let worst=0,shoeLift=0;
  const dt=1/60,A=new Vector3(),B=new Vector3(),pt=new Vector3();
  function advance(frames){
    for(let i=0;i<frames;i++){
      pose.time=time+=dt;
      pair.step(dt);
      pilot.position.fromArray(p.position);pilot.rotation.y=-p.yaw;
      model.pose(pose,dt);updateHero(pilot,dt,time,{player:p,touringMode:'walk'});
      actor.updateMatrixWorld(true);pilot.updateMatrixWorld(true);
      const a=pose.affection;
      if(a?.touch===1){
        touches++;
        head.localToWorld(A.copy(heroLip));
        b.head.localToWorld(B.copy(residentLip));
        worst=Math.max(worst,A.distanceTo(B));
        assert.equal(a.lids,1);
        assert.equal(hero.motion.eyes.closure,1);
        for(const side of ['l','r']){
          const elbow=b['lowerarm_'+side].getWorldPosition(A).y;
          const shoulder=bones[side==='l'?'RightArm':'LeftArm'].getWorldPosition(B).y;
          assert.ok(elbow>shoulder+.1);
        }
        head.localToWorld(A.set(-.006,.082,.151));
        b.head.localToWorld(B.set(.001,.018,-.112));
        assert.ok(A.distanceTo(B)>.027);
      }
      if(a?.lift){
        liftFrames++;
        if(a.bend>.966){
          assert.ok(panel.getZ(226992)>restZ+.12);
          deepBends++;
        }
        let bottom=Infinity;
        for(const sole of hero.motion.soles)for(const point of sole.points){
          const y=pt.copy(point).applyMatrix4(sole.bone.matrixWorld).y;
          bottom=Math.min(bottom,y-p.position[1]);
        }
        shoeLift=Math.max(shoeLift,Math.abs(bottom));
      }
      if(a?.moving){
        const hand=pilot.worldToLocal(bones.RightHand.getWorldPosition(A));
        const knee=pilot.worldToLocal(b.calf_r.getWorldPosition(B));
        assert.ok(knee.y-hand.y>.078&&knee.y-hand.y<.212);
        assert.ok(knee.x-hand.x>.05&&knee.x-hand.x<.212);
        const wrist=pilot.worldToLocal(bones.LeftHand.getWorldPosition(A));
        const back=pilot.worldToLocal(b.spine_04.getWorldPosition(B));
        assert.ok(wrist.distanceTo(back)<.264);
        assert.ok(b.foot_r.getWorldPosition(pt).y>p.position[1]+.61);
      }
    }
  }
  for(const [i,look] of ['garden','blossom','voyage'].entries()){
    assert.ok(model.wear(look));
    actor.position.set(p.position[0]+Math.sin(i*2.02),5,p.position[2]-Math.cos(i*2.02));
    pair.begin();advance(107);
    pair.press('Z');advance(256);
    assert.ok(bones.Spine1.position.distanceTo(spine)<.000001);
    pair.press('X');advance(151);pair.press('Y');advance(167);
    assert.equal(pose.affection,null);
    assert.equal(panel.getZ(226992),restZ);
    assert.equal(pose.seat,0);
  }
  t.diagnostic(touches+' 帧唇部锚点最大偏移 '+(worst*1000).toFixed(3)+' mm，'+liftFrames+
    ' 帧起落中主角靴底最大偏移 '+(shoeLift*1000).toFixed(2)+' mm');
  assert.ok(touches>150&&worst<.0001);
  assert.ok(liftFrames>590&&deepBends>78&&shoeLift<.009);
});
