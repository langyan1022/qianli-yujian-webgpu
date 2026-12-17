import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as T from 'three/webgpu';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {applyPerformanceChoreography,applyParametricDNAFrame,computeCitizenParametricDNA} from '../src/song-character-parametric.js';
import {bakeSkinnedClipToMorphTargets,createHumanNearSkinnedLODPool} from '../src/instanced-morph-pipeline.js';
import {paceWalker} from '../src/world/walker-pace.js';
import {captureClipPose} from '../src/world/clip-pose.js';
import {PALM_DEPTH,PALM_FORWARD} from '../src/world/household-grip.js';
import {CRANK} from '../src/world/yard-mill.js';
import {holdBroom} from '../src/world/yard-broom.js';
import {BENCH_HEIGHT} from '../src/world/bench-pose.js';

const assets=new URL('../public/',import.meta.url);
const {humans}=JSON.parse(await readFile(new URL('assets/humans/manifest.json',assets),'utf8'));
const cast=Object.keys(humans).filter(key=>humans[key].tailoring==='courtyard');
const read=async url=>readFile(new URL(url,assets));
async function rig(key) {
  // Near and distant files have matching animation data. The latter lets us
  // exercise the full exported rig without requiring a browser image decoder.
  const cfg=humans[key];
  const raw=await read(cfg.lod1Url);
  const {scene,animations}=await new GLTFLoader().parseAsync(Uint8Array.from(raw).buffer,'');
  const holder=new T.Group(), skin=scene.getObjectByProperty('isSkinnedMesh',true);
  holder.add(scene);
  const mixer=new T.AnimationMixer(scene);
  const bones=Object.fromEntries(skin.skeleton.bones.map(b=>[b.name,b]));
  const advance=captureClipPose(bones);
  const kit={bones,headGroups:{},handGroups:{},leftHandGroups:{},chestGroups:{}};
  return {scene,skin,holder,mixer,bones,kit,advance,cfg,
    walk:animations.find(a=>a.name==='Walk'),idle:animations.find(a=>a.name==='Idle')};
}

test('八套住户远近景共用骨架，动捕片段从零开始，双脚支撑时鞋底不滑',async()=>{
  assert.equal(cast.length,8);
  for(const key of cast){
    const {cfg,walk,idle,mixer,skin,scene}=await rig(key);
    const source=await read(cfg.url);
    const meta=JSON.parse(source.subarray(20,20+source.readUInt32LE(12)).toString('utf8'));
    const joints=key==='song-porter'?25:20;
    assert.equal(meta.skins[0].joints.length,joints);
    assert.equal(meta.meshes[0].primitives.length,1);
    assert.ok(cfg.tris>30000 && cfg.lod1Tris<3000);
    assert.equal(cfg.walkSource,'CMU 07_01');
    assert.equal(skin.skeleton.bones.length,joints);
    for(const clip of [walk,idle]){
      assert.ok(clip.validate());
      const a=meta.animations.find(a=>a.name===clip.name);
      for(const sampler of a.samplers) {
        const times=meta.accessors[sampler.input];
        assert.equal(times.min[0],0);
        assert.ok(Math.abs(times.max[0]-clip.duration)<1e-6);
      }
    }
    assert.ok(Math.abs(walk.duration-32/30)<1e-6);
    const att=skin.geometry.attributes, p=new T.Vector3(), soles=[[],[]];
    for(let i=0;i<att.position.count;i++){
      p.fromBufferAttribute(att.position,i);
      if(p.y<.064)soles[p.x>0?0:1].push(i);
    }
    for(const sole of soles)assert.ok(sole.length>10);
    const step=mixer.clipAction(walk);
    step.play();
    const plants=[[],[]];
    let minY=Infinity,maxY=-Infinity;
    for(let frame=0;frame<128;frame++){
      const t=frame/4;
      mixer.setTime(t/30);
      scene.updateMatrixWorld(true);
      skin.skeleton.update();
      for(let j=0;j<2;j++){
        const phase=(t-(j===0?8:24)+32)%32;
        let y=Infinity;
        for(const id of soles[j]){
          skin.applyBoneTransform(id,p.fromBufferAttribute(att.position,id)).applyMatrix4(skin.matrixWorld);
          y=Math.min(y,p.y);
        }
        minY=Math.min(minY,y);
        if(phase<=18)maxY=Math.max(maxY,y);
        if(phase>=4 && phase<=12){
          const foot=scene.getObjectByName(j?'footR':'footL');
          plants[j].push(foot.getWorldPosition(p).z+phase*cfg.strideMeters/32);
        }
      }
    }
    assert.ok(minY>-.01&&maxY<.012,key+' sole '+minY+' / '+maxY);
    for(const row of plants)assert.ok(Math.max(...row)-Math.min(...row)<.001,key+' slide');
    step.stop();
  }
});

test('挑夫近景骨骼和远景插值用同一落脚相位，换槽、停步和跨区不加步',async()=>{
  const {scene,skin,walk,idle,cfg}=await rig('song-porter');
  const parent=new T.Group();
  const pool=createHumanNearSkinnedLODPool({
    parent,sourceScene:scene,srcMaterial:skin.material,walkClip:walk,idleClip:idle,
    maxSlots:1,name:'measured-song-porter',
  });
  await new Promise(resolve=>setImmediate(resolve));
  const r={phase:0,wx:10,wz:-15,sc:.941,dna:{heightScale:1.027}};
  const c={x:0,y:0,z:0,yaw:0,d2:1,scale:1,distanceClock:true,isMoving:true,ref:r,gait:0};
  const stride=cfg.strideMeters;
  const sample=(time,x)=>{
    const dt=time-(r.lastAt??0);
    r.wx=x;
    paceWalker(r,time,stride);
    c.gait=r.gait;
    assert.equal(pool.update(dt,[c]).has(r),true);
    parent.updateMatrixWorld(true);
    return parent.getObjectByName('footL').getWorldPosition(new T.Vector3());
  };
  sample(0,10);
  const s=stride*r.sc*r.dna.heightScale;
  const start=sample(.2,10+s*.21),other=sample(.44,10+s*.56);
  assert.ok(start.distanceTo(other)>.08);
  sample(.668,10+s*.863);
  pool.update(.01,[]);
  const reentry=sample(.882,10+s*1.21);
  assert.ok(Math.abs(r.gait-.21)<.0001);
  assert.ok(reentry.distanceTo(start)<.0001);
  sample(.962,r.wx);
  assert.equal(r.metresPerSecond,0);
  sample(.982,900);
  assert.ok(Math.abs(r.gait-.21)<.0001);
});

test('负重时手心随竹扁担，前后弓段和箩筐独立受力，停步时不松手',async()=>{
  const key='song-porter';
  const {scene,skin,bones:b,kit,mixer,walk,idle,advance}=await rig(key);
  const dna=computeCitizenParametricDNA(929,'porter',key);
  assert.equal(dna.propType,'none');
  assert.equal(b.yoke.parent,b.clavicleR);
  const parts=[b.bowFront,b.bowBack,b.basketFront,b.basketBack];
  const {skinIndex,skinWeight}=skin.geometry.attributes;
  for(const [bow,bag] of [[b.bowFront,b.basketFront],[b.bowBack,b.basketBack]]){
    assert.equal(bow.parent,b.yoke);
    assert.equal(bag.parent,bow);
    const index=skin.skeleton.bones.indexOf(bag);
    let attached=0;
    for(let i=0;i<skinIndex.count;i++){
      for(let j=0;j<4;j++){
        if(skinIndex.getComponent(i,j)===index&&skinWeight.getComponent(i,j)>.5)attached++;
      }
    }
    assert.ok(attached>50,bag.name+' skin weights');
  }
  const a=mixer.clipAction(walk).play(),c=mixer.clipAction(idle).play();
  const p=new T.Vector3(),q=p.clone();
  for(const weight of [1,.5,0]){
    a.weight=weight;
    c.weight=1-weight;
    const rest=parts.map(part=>part.quaternion.clone()), arc=parts.map(()=>0);
    let maxGap=0,clearance=Infinity;
    for(let i=0;i<128;i++){
      advance(mixer,1/60);
      applyParametricDNAFrame(kit,dna,i===0);
      scene.updateMatrixWorld(true);
      p.set(0,.085,-.032).applyMatrix4(b.handR.matrixWorld);
      q.set(0,.376,-.142*.376**2).applyMatrix4(b.yoke.matrixWorld);
      maxGap=Math.max(maxGap,p.distanceTo(q));
      clearance=Math.min(clearance,b.neck.getWorldPosition(p).distanceTo(b.yoke.getWorldPosition(q)));
      for(const bag of [b.basketFront,b.basketBack]){
        assert.ok(p.set(0,.837,0).applyMatrix4(bag.matrixWorld).y>.35);
      }
      parts.forEach((part,j)=>{
        if(!i)rest[j].copy(part.quaternion);
        arc[j]=Math.max(arc[j],part.quaternion.angleTo(rest[j]));
      });
    }
    assert.ok(clearance>.13);
    assert.ok(maxGap<.0005,'palm / yoke gap '+maxGap);
    assert.ok(arc.every(x=>x>.004),'stiff pannier '+arc.join(','));
  }
});

test('远处站姿用双足着地的 Idle，迈步首帧保留摆动腿',async()=>{
  const {walk,idle,scene,skin}=await rig('song-laborer');
  const {geometry}=bakeSkinnedClipToMorphTargets(scene,skin,walk,
    {numFrames:10,targetHeight:null,bakeMorphNormals:false,idleClip:idle});
  const base=geometry.attributes.position, a=geometry.morphAttributes.position[0];
  let moving=0,ground=[Infinity,Infinity];
  for(let i=0;i<base.count;i++){
    const j=base.getX(i)>0?0:1;
    ground[j]=Math.min(ground[j],base.getY(i));
    if(base.getY(i)<.04&&a.getY(i)>.04)moving++;
  }
  assert.ok(ground.every(x=>Math.abs(x)<.013));
  assert.ok(moving>8);
  geometry.dispose();
});

test('推磨人按高差前倾，一手摇柄一手撑外沿，反复叠加动作不缩臂不滑足',async()=>{
  const p=new T.Vector3(),q=p.clone(),ref=p.clone();
  const crank={tip:p.clone(),axis:new T.Vector3(0,1,0),
    rim:{tip:p.clone(),axis:p.clone(),support:true}};
  for(const key of ['song-peasant-woman','song-laborer']){
    const {idle,mixer,advance,scene,holder,bones:b,kit}=await rig(key);
    mixer.clipAction(idle).play();
    scene.scale.setScalar(.98);
    let slip=0,error=0;
    for(let seed=1;seed<=24;seed++){
      const dna=computeCitizenParametricDNA(seed,'townsfolk',key);
      holder.scale.setScalar(dna.heightScale);
      holder.rotation.y=.41*seed;
      holder.position.set(923.9,5.2,1008);
      const delta=.085*Math.sin(seed*1.085);
      crank.rim.tip.set(.146,.725+delta,.384).applyQuaternion(holder.quaternion).add(holder.position);
      crank.rim.axis.set(-.811,0,-.585).applyQuaternion(holder.quaternion);
      for(let i=0;i<96;i++){
        const t=i*Math.PI/48;
        advance(mixer,1/30);
        applyParametricDNAFrame(kit,dna);
        holder.updateMatrixWorld(true);
        b.footR.getWorldPosition(ref);
        crank.tip.set(-.122+Math.sin(t)*CRANK,1.018+delta,.757+Math.cos(t)*CRANK)
          .applyQuaternion(holder.quaternion).add(holder.position);
        crank.reach=.5+.5*Math.cos(t);
        applyPerformanceChoreography(scene,kit,'mill-grain',t,seed,1,crank);
        holder.updateMatrixWorld(true);
        slip=Math.max(slip,b.footR.getWorldPosition(p).distanceTo(ref));
        for(const [joint,tool,height] of [[b.handR,crank,.006],[b.handL,crank.rim,0]]){
          joint.localToWorld(p.set(0,PALM_FORWARD,-PALM_DEPTH));
          error=Math.max(error,p.distanceTo(q.copy(tool.tip).addScaledVector(tool.axis,height)));
        }
        const arm=b.forearmL.getWorldPosition(p).distanceTo(b.upperarmL.getWorldPosition(q));
        assert.ok(arm>.21&&arm<.36);
      }
    }
    assert.ok(slip<.0001,key+' foot '+slip);
    assert.ok(error<.005,key+' handle '+error);
  }
});

test('扫帚随演员转向和抬起，双掌始终在木杆上',async()=>{
  const p=new T.Vector3(),q=p.clone(),inst={setMatrixAt(){}};
  for(const key of ['song-commoner','song-woman-tan','song-elder-woman']){
    const {idle,mixer,advance,scene,holder,bones,kit}=await rig(key);
    mixer.clipAction(idle).play();
    const dna=computeCitizenParametricDNA(83,'townsfolk',key);
    holder.scale.setScalar(dna.heightScale);
    scene.scale.setScalar(.98);
    holder.position.set(-341,2,103);
    holder.userData.phase=.32;
    let worst=0;
    for(let i=0;i<384;i++){
      const time=i/50,effort=.5+.5*Math.cos(time*2);
      holder.userData.heading=holder.rotation.y=Math.sin(time)*2;
      const brush=holdBroom(inst,0,holder,dna.heightScale,time,effort,()=>2+.025*Math.sin(time));
      advance(mixer,.02);
      applyParametricDNAFrame(kit,dna);
      applyPerformanceChoreography(scene,kit,'sweep-yard',time,.32*Math.PI*2,effort,brush);
      holder.updateMatrixWorld(true);
      for(const [joint,h] of [[bones.handR,1.27],[bones.handL,1.058]]){
        joint.localToWorld(p.set(0,PALM_FORWARD,-PALM_DEPTH));
        q.copy(brush.tip).addScaledVector(brush.axis,h*dna.heightScale);
        worst=Math.max(worst,p.distanceTo(q));
      }
    }
    assert.ok(worst<.003,key+' grip '+worst);
  }
});

test('转头时茶盏随左掌移动，饮茶时盏沿贴合嘴边',async()=>{
  const palm=new T.Vector3(),rim=new T.Vector3();
  for(const key of ['song-commoner','song-laborer']){
    const {scene,holder,mixer,bones,kit,advance,idle}=await rig(key);
    const dna=computeCitizenParametricDNA(650,'townsfolk',key);
    scene.scale.setScalar(.98);
    holder.position.set(341,5.9,-1937);
    holder.rotation.y=1.246;
    mixer.clipAction(idle).play();
    for(const guest of [-1,1]){
      const seat={look:.39,turn:0,greets:null,guest};
      for(const scale of [.88,1,1.145]){
        holder.scale.setScalar(scale);
        let raised=0;
        for(let i=0;i<=144;i++){
          const t=i*.08;
          advance(mixer,.08);
          applyParametricDNAFrame(kit,dna);
          seat.turn=1.16*Math.sin(t);
          applyPerformanceChoreography(scene,kit,'rest-on-bench',t,0,1,null,seat);
          holder.updateMatrixWorld(true);
          bones.handL.localToWorld(palm.set(0,PALM_FORWARD,-PALM_DEPTH));
          kit.teaCup.getWorldPosition(rim);
          assert.ok(palm.distanceTo(rim)<.009,key+' grip '+palm.distanceTo(rim));
          const phase=(t+(guest>0?4.1:0))%11.57;
          if(phase>3.9&&phase<5){
            raised++;
            bones.head.localToWorld(palm.set(0,-.018,.14));
            kit.teaCup.localToWorld(rim.set(0,.036,-.042));
            assert.ok(palm.distanceTo(rim)<1e-5);
          }
        }
        assert.ok(raised>=12);
      }
    }
  }
});

test('长凳上的旅人回头、挥手时不转动下身，两种身材的鞋底都贴住地面',async()=>{
  const p=new T.Vector3();
  for (const key of ['song-commoner','song-laborer']){
    const {scene,holder,bones,skin,kit,mixer,idle,advance}=await rig(key);
    const dna=computeCitizenParametricDNA(503,'townsfolk',key);
    scene.scale.setScalar(.98);
    holder.position.set(-20,11,1264);
    const att=skin.geometry.attributes;
    const soles=[[],[]];
    for(let i=0;i<att.position.count;i++){
      if(att.position.getY(i)<.067)soles[Number(att.position.getX(i)>0)].push(i);
    }
    mixer.clipAction(idle).play();
    for(const scale of [.88,1,1.145]){
      holder.rotation.y=1.48*scale;
      holder.scale.setScalar(scale);
      let low=1e6,high=-1,top=0;
      const seat={look:.39,turn:0,greets:null};
      for(let i=0;i<96;i++){
        seat.turn=Math.sin(i*.09);
        seat.greets=i>53?null:i/24;
        advance(mixer,1/24);
        applyParametricDNAFrame(kit,dna);
        applyPerformanceChoreography(scene,kit,'rest-on-bench',i/24,.31,1,null,seat);
        holder.updateMatrixWorld(true);
        skin.skeleton.update();
        for(const ids of soles){
          let y=Infinity;
          for(const id of ids){
            skin.applyBoneTransform(id,p.fromBufferAttribute(att.position,id)).applyMatrix4(skin.matrixWorld);
            y=Math.min(y,p.y-holder.position.y);
          }
          low=Math.min(y,low);
          high=Math.max(y,high);
        }
        const hip=bones.pelvis.getWorldPosition(p).y-holder.position.y;
        assert.ok(Math.abs(hip-BENCH_HEIGHT-.119*.98*scale)<.002);
        top=Math.max(top,bones.handR.getWorldPosition(p).y-bones.chest.getWorldPosition(p).y);
      }
      assert.ok(low>-.001 && high<.002,key+' soles '+low+' / '+high);
      assert.ok(top>.19);
    }
  }
});

test('插秧时踝关节留在原地，秧把握在左手，右手指尖探入浅水',async()=>{
  const p=new T.Vector3(),q=new T.Vector3();
  for(const key of ['song-peasant-woman','song-laborer']){
    const {idle,mixer,advance,scene,skin,holder,bones:b,kit}=await rig(key);
    scene.scale.setScalar(.98);
    mixer.clipAction(idle).play();
    const {position,skinIndex}=skin.geometry.attributes;
    const fingers=[];
    for(let k=0;k<position.count;k++){
      if(skin.skeleton.bones[skinIndex.getX(k)]===b.handR)fingers.push(k);
    }
    assert.ok(fingers.length>80);
    for(let s=0;s<5;s++){
      const dna=computeCitizenParametricDNA(552+s*39,'townsfolk',key);
      holder.scale.setScalar(dna.heightScale);
      holder.position.set(322.55,4.057,917.37);
      holder.rotation.y=-1.18+s*1.7;
      let low=1,high=0;
      const left=new T.Vector3(),right=new T.Vector3();
      for(let i=0;i<168;i++){
        advance(mixer,1/24);
        applyParametricDNAFrame(kit,dna);
        holder.updateMatrixWorld(true);
        b.footL.getWorldPosition(left);b.footR.getWorldPosition(right);
        const effort=Math.min(1,i/22,(167-i)/22);
        applyPerformanceChoreography(scene,kit,'plant-rice',i/24,s*.423,effort);
        holder.updateMatrixWorld(true);
        assert.ok(b.footL.getWorldPosition(p).distanceTo(left)<.001);
        assert.ok(b.footR.getWorldPosition(q).distanceTo(right)<.001);
        if(effort>.32){
          b.handL.localToWorld(p.set(0,PALM_FORWARD,-PALM_DEPTH));
          assert.ok(kit.seedlings.getWorldPosition(q).distanceTo(p)<.0001);
        }
        high=Math.max(high,b.handR.getWorldPosition(q).y-holder.position.y);
        skin.skeleton.update();
        for(const k of fingers) {
          p.fromBufferAttribute(position,k);
          skin.applyBoneTransform(k,p).applyMatrix4(skin.matrixWorld);
          low=Math.min(low,p.y-holder.position.y-.027);
        }
      }
      assert.ok(low<-.008&&low>-.046&&high>.65);
    }
  }
});
