import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import {createRiverFestival} from '../src/bianliang/river-festival.js';
import {createTeleportFormations} from '../src/teleport-formations.js';
import {headwaterSlopes} from '../src/world/headwater-slopes.js';
import {mountainSubPeaks, sampleSongMountain} from '../src/terrain-field.js';

test('州桥飞灯只在夜间近景显示，倒影留在河内，暴雨收灯', () => {
  const ground = {bianRiverCenterZ:x=>460+x*.14, bianRiverHalfWAt:()=>28};
  const fx = createRiverFestival(new THREE.Group(),ground);
  const camera = {x:-86,y:9,z:448};
  fx.update(1,0,12,camera);
  assert.equal(fx.root.visible,false);
  for(let t=0;t<35;t+=.35){
    fx.update(t,1,21,camera);
    assert.equal(fx.root.visible,true);
    assert.ok(fx.root.getObjectByName('silk-lights').count>100);
    const reflections=fx.root.getObjectByName('broken-gold-on-the-bian');
    assert.ok(reflections.count>0);
    const m=new THREE.Matrix4();
    for(const batch of fx.root.children){
      assert.ok(batch.count<=batch.instanceMatrix.count);
      for(let i=0;i<batch.count;i++){
        batch.getMatrixAt(i,m);
        assert.ok(m.elements.every(Number.isFinite));
        if(batch===reflections) assert.ok(Math.abs(m.elements[14]-ground.bianRiverCenterZ(m.elements[12]))<28);
      }
    }
  }
  fx.update(36,1,21,camera,1);assert.equal(fx.root.visible,false);
  fx.update(37,1,2,camera);assert.equal(fx.root.visible,false);
  fx.update(38,1,21,{x:1800,y:30,z:500});assert.equal(fx.root.visible,false);
});

test('同一条金龙守阵和接引，跨界回程从降落段开始，不再播放起阵',()=>{
  const fx=createTeleportFormations({scene:new THREE.Scene(),groundAt:()=>0});
  const a=fx.getFormationById('ferry'), b=fx.getFormationById('jinxi');
  fx.update(.25,[a.position[0],a.position[1],a.position[2]+32]);
  assert.ok(a.resonance>.1&&a.resonance<.9);
  const dragon=fx.root.getObjectByName('ritual-ethereal-chinese-loong');
  assert.equal(dragon.parent.name,'formation-guardian');
  assert.ok(dragon.getObjectByName('loong-sun-pearl'));
  // The guardian's body and articulated head/claws both use point sprites.
  // No solid shell should pop back into view when the ritual begins.
  const body=dragon.getObjectByName('loong-spine-gold');
  const head=dragon.getObjectByName('loong-gilded-dust');
  for(const batch of [body,head]){
    assert.ok(batch?.isSprite && batch.count>0);
    for(const attribute of Object.values(batch.userData.particleAttributes)){
      assert.equal(attribute.count,batch.count);
      assert.ok(attribute.array.every(Number.isFinite));
    }
  }
  fx.triggerRitual(a.position,a,b,4,2.06);
  assert.equal(dragon.getObjectByName('loong-gilded-dust'),head);
  assert.equal(dragon.getObjectByName('loong-spine-gold'),body);
  assert.equal(dragon.parent.name,'teleport-ritual-3d-fx');
  assert.equal(fx.ritualState.progress,.515);
  assert.deepEqual(dragon.parent.position.toArray(),b.position);
  fx.update(2,b.position);assert.equal(fx.ritualState,null);
});

test('主峰岩脊有起伏，低坡和渡口保留原高度',()=>{
  const config={height:162,components:mountainSubPeaks(391),phase:2};
  let cut=0,rise=0,shore=0;
  for(let i=-35;i<=35;i++) for(let j=-35;j<=35;j++){
    const u=i/35,v=j/35;
    const original=sampleSongMountain(u,v,{...config,relief:false}).y;
    const now=sampleSongMountain(u,v,config).y;
    assert.ok(Number.isFinite(now)&&now>=0);
    if(original<=13){assert.equal(original,now);shore++}
    if(now>original+1)rise++;
    if(now<original-1)cut++;
  }
  assert.ok(shore>500 && cut>70 && rise>70);
  const ferry={...config,worldX:1100,worldZ:-340};
  assert.equal(sampleSongMountain(.1,.2,ferry).y,sampleSongMountain(.1,.2,{...ferry,relief:false}).y);
});

test('waterfall erosion leaves the spill, channel triangles and hamlet paths intact',()=>{
  const tarn={u:-.28,v:-.24,rU:.13,rV:.11,dirV:1,spillU:-.28,spillV:-.141};
  const terraces=[{x:2560,z:-423,rx:82,rz:76,y:31.5}];
  const erode=headwaterSlopes({x:2460,z:-600,rx:390,rz:290,height:470,phase:2.6,
    tarn,terraces,sanctuaries:[{x:2180,z:-526}]});
  let cut=0,lift=0;
  for(let i=-44;i<=44;i++){
    const v=i/44;
    const stream=v>=tarn.spillV?{u:-.28+.038*Math.sin(4.1*(v-tarn.spillV)/(1-tarn.spillV))}:null;
    for(let j=-44;j<=44;j++){
      const u=j/44,wx=2460+u*390,wz=-600+v*290;
      const d=erode(u,v,113,stream)-113;
      assert.equal(erode(u,v,17,stream),17);
      const inLake=Math.hypot((u+.28)/.13,(v+.24)/.11)<1.31;
      const bench=Math.hypot((wx-2560)/82,(wz+423)/76);
      if(inLake||bench<.52||Math.hypot(wx-2180,wz+526)<52||
        (stream&&Math.abs(u-stream.u)<.083))assert.equal(d,0);
      if(bench<1.02)assert.equal(erode(u,v,46,stream),46);
      if(d>1)lift++;
      if(d<-1)cut++;
      assert.ok(Number.isFinite(d)&&Math.abs(d)<62);
    }
  }
  assert.ok(cut>1000&&lift>1000);
});
