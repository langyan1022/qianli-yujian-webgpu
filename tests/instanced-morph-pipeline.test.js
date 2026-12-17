import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three/webgpu';
import {
  createSongCrowdPBRTextures,
  computeWeldedSmoothNormals,
  bakeSkinnedClipToMorphTargets,
  normalizeMorphGLBGeometry,
  bakeProceduralHumanWalkMorphs,
  createInstancedMorphDriver,
  walkingCrowd,
  createMorphPipelineWarmupGroup,
  createStreetWarmup,
  createMorphInstancedPBRMaterial,
  createSongHumanPBRMaterial,
  createSongCarriagePBRMaterial,
  loadRealCreatureAssetPack,
  loadRealSongHumanPack,
  loadRealSongCarriagePack,
  registerPooledWorldHuman,
  updateSkinnedShowcaseActors,
} from '../src/instanced-morph-pipeline.js';
import {
  createUrbanCrowdGeometries,
  createUrbanDynamicAssetGeometries,
} from '../src/song-creatures.js';
import {
  SONG_ROLE_PALETTES,
  computeCitizenParametricDNA,
  attachParametricRigKit,
  applyParametricDNAFrame,
} from '../src/song-character-parametric.js';

const ROOT = path.resolve(import.meta.dirname, '..');

test('同名位置的两侧衣缝保留各自法线，动作帧同时包含形变与骨骼的影响',()=>{
  const root=new THREE.Group(),bone=new THREE.Bone();
  bone.name='coat';
  const geo=new THREE.BufferGeometry();
  const attribute=(a,n=3)=>new THREE.Float32BufferAttribute(a,n);
  geo.setAttribute('position',attribute([0,0,0, 1,0,0, 0,1,0, 0,0,0, 0,1,0, 0,0,1]));
  geo.setAttribute('normal',attribute([0,0,1, 0,0,1, 0,0,1, 1,0,0, 1,0,0, 1,0,0]));
  geo.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(new Uint16Array(24),4));
  geo.setAttribute('skinWeight',attribute(Array.from({length:24},(_,i)=>i%4===0?1:0),4));
  geo.morphAttributes.position=[attribute(Array.from({length:18},(_,i)=>i===3?.15:0))];
  geo.morphTargetsRelative=true;
  const skin=new THREE.SkinnedMesh(geo);
  skin.name='costume';
  skin.add(bone);root.add(skin);
  skin.bind(new THREE.Skeleton([bone]));
  const walk=new THREE.AnimationClip('turn',1,[
    new THREE.QuaternionKeyframeTrack('coat.quaternion',[0,.5,1],[0,0,0,1,0,Math.SQRT1_2,0,Math.SQRT1_2,0,0,0,1]),
    new THREE.NumberKeyframeTrack('costume.morphTargetInfluences[0]',[0,.5,1],[0,1,0])
  ]);
  const {geometry:g}=bakeSkinnedClipToMorphTargets(root,skin,walk,{numFrames:2,targetHeight:null});
  const read=(name,k,move=false)=>{
    const v=new THREE.Vector3().fromBufferAttribute(g.attributes[name],k);
    if(move)v.add(new THREE.Vector3().fromBufferAttribute(g.morphAttributes[name][1],k));
    return v;
  };
  const z=new THREE.Vector3(0,0,1),x=new THREE.Vector3(1,0,0);
  assert.ok(read('normal',0).distanceTo(z)<1e-6);
  assert.ok(read('normal',3).distanceTo(x)<1e-6);
  assert.ok(read('normal',0,true).distanceTo(x)<1e-6);
  assert.ok(read('normal',3,true).distanceTo(z.negate())<1e-6);
  assert.ok(Math.abs(read('position',1,true).distanceTo(read('position',0,true))-1.15)<1e-6);
});

test('开源写实动物 GLB 资产清单与文件完整性校验', () => {
  const manifestPath = path.join(ROOT, 'public/assets/creatures/manifest.json');
  assert.ok(fs.existsSync(manifestPath), 'manifest.json must exist');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  assert.ok(manifest.creatures && typeof manifest.creatures === 'object');
  for (const [key, cfg] of Object.entries(manifest.creatures)) {
    assert.ok(cfg.url, `${key} must define url`);
    const rel = cfg.url.replace(/^\.\//, '');
    const filePath = path.join(ROOT, 'public', rel);
    assert.ok(fs.existsSync(filePath), `${key} asset file must exist: ${filePath}`);
    assert.ok(fs.statSync(filePath).size > 10_000, `${key} asset must be non-empty GLB/FBX`);
  }
  for (const requiredCanine of ['wolf', 'dog']) {
    const cfg = manifest.creatures[requiredCanine];
    assert.ok(cfg, `manifest.creatures must register ${requiredCanine}`);
    const filePath = path.join(ROOT, 'public', cfg.url.replace(/^\.\//, ''));
    const buf = fs.readFileSync(filePath);
    assert.equal(buf.subarray(0, 4).toString('ascii'), 'glTF', `${requiredCanine} must be valid GLB`);
    const jsonLen = buf.readUInt32LE(12);
    const gltf = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'));
    const animNames = (gltf.animations || []).map(a => a.name);
    assert.ok(animNames.includes('Walk') && animNames.includes('Run'), `${requiredCanine} must include Walk and Run clips`);
    assert.ok((gltf.skins?.[0]?.joints?.length || 0) >= 24, `${requiredCanine} must carry clean quadruped skeleton`);
  }
});

test('WebGPU InstancedMesh Morph 驱动器、平滑法线焊接与宋代丝绸 PBR 材质全链路验证', async () => {
  const pbr = createSongCrowdPBRTextures();
  assert.ok(pbr.silkBump?.isDataTexture && pbr.silkRough?.isDataTexture && pbr.furBump?.isDataTexture);

  // 验证平直折面几何体焊接平滑法线与 Morph GLB 归一化
  const raw = new THREE.BoxGeometry(100, 180, 140).toNonIndexed();
  const basePos = raw.attributes.position;
  const delta0 = new Float32Array(basePos.count * 3);
  for (let i = 0; i < basePos.count; i++) delta0[i * 3 + 1] = 10;
  raw.morphAttributes.position = [new THREE.Float32BufferAttribute(delta0, 3)];
  raw.morphTargetsRelative = true;

  const welded = computeWeldedSmoothNormals(basePos);
  assert.equal(welded.length, basePos.count * 3);

  const norm = normalizeMorphGLBGeometry(raw, {
    targetHeight: 1.62,
    alignMinYToZero: true,
    smoothNormals: true,
    coatNormalize: true,
  });
  let baseMinY = Infinity, baseMaxY = -Infinity;
  const nPos = norm.attributes.position;
  for (let i = 0; i < nPos.count; i++) {
    const y = nPos.getY(i);
    if (y < baseMinY) baseMinY = y;
    if (y > baseMaxY) baseMaxY = y;
  }
  assert.ok(Math.abs(baseMinY) < 1e-3, 'base min.y should align to 0');
  assert.ok(Math.abs(baseMaxY - 1.62) < 1e-2, 'base height should match 1.62m');
  assert.equal(norm.morphAttributes.position.length, 1);
  assert.equal(norm.morphAttributes.normal.length, 1);
  assert.ok(norm.attributes.uv, 'missing UVs should be auto-projected');

  // 验证宋代次要人物 6 帧关节步行 Morph 与零 GC morphTexture 写入
  const crowds = createUrbanCrowdGeometries({ compact: true, withMorphs: true });
  assert.ok(crowds.scholar.morphAttributes.position.length === 6);
  const mat = createMorphInstancedPBRMaterial({
    clothTint: true,
    bumpMap: pbr.silkBump,
    roughnessMap: pbr.silkRough,
  });
  const inst = new THREE.InstancedMesh(crowds.scholar, mat, 8);
  const driver = createInstancedMorphDriver(inst);
  assert.ok(driver && inst.morphTexture);
  driver.setPhase(0, 0.35, 1.0);
  driver.setPhase(1, 0.0, 0.0);
  driver.commit();
  const texData = inst.morphTexture.image.data;
  const stride = driver.frameCount + 1;
  assert.equal(texData[0], 1.0, 'relative morph base weight = 1');
  const sumW0 = Array.from(texData.subarray(1, stride)).reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(sumW0 - 1.0) < 1e-5, 'active frame weights should sum to amp');
  const sumW1 = Array.from(texData.subarray(stride + 1, stride * 2)).reduce((a, b) => a + b, 0);
  assert.equal(sumW1, 0, 'idle slot should have zero morph weight');

  // 验证动态资产拆分的无马车厢 carriageBox 与无马骑士 riderTop
  const dyn = createUrbanDynamicAssetGeometries({ compact: true });
  assert.ok(dyn.carriageBox.attributes.position.count < dyn.carriage.attributes.position.count);
  assert.ok(dyn.riderTop.attributes.position.count < dyn.rider.attributes.position.count);

  // Node 环境下异步 GLB 加载优雅返回 null 不报错
  assert.equal(await loadRealCreatureAssetPack(), null);
  assert.equal(await loadRealSongHumanPack(), null);
});

test('Blender 5.2 全年龄/双性别 25 套全精雕北宋骨骼人物、6 套北宋马车 GLB 清单、TSL 多通道染色与发丝胡须参数微雕验证', async () => {
  const manifestPath = path.join(ROOT, 'public/assets/humans/manifest.json');
  assert.ok(fs.existsSync(manifestPath), 'humans manifest.json must exist');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const required = [
    'song-official', 'song-scholar', 'song-scholar-white', 'song-monk',
    'song-guard', 'song-patrol',
    'song-merchant', 'song-commoner', 'song-laborer', 'song-porter',
    'song-lady', 'song-lady-cloak', 'song-lady-ivory', 'song-lady-plum', 'song-lady-cyan', 'song-lady-celadon',
    'song-woman', 'song-woman-tan', 'song-peasant-woman', 'song-elder-woman', 'song-elder-matron',
    'song-boy', 'song-boy-toddler', 'song-girl', 'song-kid-straw',
  ];
  for (const id of required) {
    const cfg = manifest.humans?.[id];
    assert.ok(cfg, `Missing human archetype: ${id}`);
    assert.equal(cfg.walkClip, 'Walk');
    assert.equal(cfg.idleClip, 'Idle');
    assert.equal(cfg.bones, id==='song-porter'?25:20);
    for (const url of [cfg.url, cfg.lod1Url]) {
      assert.ok(url, `${id} must define both url and lod1Url`);
      const fp = path.join(ROOT, 'public', url.replace(/^\.\//, ''));
      assert.ok(fs.existsSync(fp), `Missing GLB file: ${fp}`);
      const buf = fs.readFileSync(fp);
      assert.equal(buf.subarray(0, 4).toString('ascii'), 'glTF', `${fp} must be valid binary glTF`);
      assert.ok(buf.length > 80_000, `${fp} size unexpectedly small: ${buf.length}`);
    }
    assert.ok(cfg.lod1Tris < cfg.tris * 0.25, `${id} LOD1 tris must be <= 25% of LOD0`);
  }

  // 验证 6 款不同形制北宋精雕马车 GLB 清单、魔数、轮轴参数与原生 TSL 车轮滚转材质
  const carManifestPath = path.join(ROOT, 'public/assets/carriages/manifest.json');
  assert.ok(fs.existsSync(carManifestPath), 'carriages manifest.json must exist');
  const carManifest = JSON.parse(fs.readFileSync(carManifestPath, 'utf8'));
  const requiredCarriages = [
    'carriage-wood-cabin', 'carriage-noble-pavilion', 'carriage-lacquer-noble',
    'carriage-vermilion-canopy', 'carriage-freight-cart', 'carriage-folk-covered',
  ];
  for (const cid of requiredCarriages) {
    const cfg = carManifest.carriages?.[cid];
    assert.ok(cfg, `Missing carriage style: ${cid}`);
    const fp = path.join(ROOT, 'public', cfg.url.replace(/^\.\//, ''));
    assert.ok(fs.existsSync(fp), `Missing carriage GLB: ${fp}`);
    const buf = fs.readFileSync(fp);
    assert.equal(buf.subarray(0, 4).toString('ascii'), 'glTF', `${fp} must be valid binary glTF`);
    assert.ok(buf.length > 100_000, `${fp} size unexpectedly small: ${buf.length}`);
    assert.ok(cfg.wheelRadius >= 0.45 && cfg.wheelRadius <= 0.80, `${cid} wheelRadius realistic`);
    assert.ok(cfg.horseOffsetZ >= 1.50 && cfg.horseOffsetZ <= 2.20, `${cid} horseOffsetZ realistic`);
  }
  const fakeTexC = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  const carMat = createSongCarriagePBRMaterial({ map: fakeTexC }, { isInstanced: true, hasTintZone: true, carriageKey: 'carriage-lacquer-noble' });
  assert.ok(carMat.isSongStandardNodeMaterial && carMat.localPositionNode && carMat.postDiffuseColorNode);
  assert.equal(await loadRealSongCarriagePack(), null);

  // 验证 TSL 多通道材质构造（主袍染色 + 副衣色 + 肤色冷暖 + 发色花白度）
  const fakeTex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  const matSkin = createSongHumanPBRMaterial({ map: fakeTex }, {
    isInstancedMorph: false,
    clothTintColor: 0x489698,
    tintStrength: 0.85,
    secondaryTintColor: 0xa89284,
    secondaryStrength: 0.30,
    skinShift: [1.02, 0.99, 0.95],
    hairAgeGray: 0.65,
    archetypeKey: 'song-scholar',
  });
  const matInst = createSongHumanPBRMaterial({ map: fakeTex }, { isInstancedMorph: true, tintStrength: 0.85, archetypeKey: 'song-scholar' });
  assert.ok(matSkin.isSongStandardNodeMaterial && matInst.isSongStandardNodeMaterial);
  assert.notEqual(matSkin.customProgramCacheKey(), matInst.customProgramCacheKey());
  assert.ok(matSkin._clothTintColor?.isColor && matSkin.userData.uClothTint?.value === matSkin._clothTintColor);
  assert.ok(matSkin.userData.uSecondaryTint?.value?.isColor && Math.abs(matSkin.userData.uHairAgeGray.value - 0.65) < 1e-6);

  // 验证「基础 GLB + 程序化参数微雕 DNA」多样性、历史规制（文官无明黄、妇童僧无须）与骨骼挂件切换
  const heights = new Set();
  const beards = new Set();
  const grays = new Set();
  for (let s = 1; s <= 40; s++) {
    const dMale = computeCitizenParametricDNA(s, 'scholar', 'song-scholar');
    heights.add(Math.round(dMale.heightScale * 100));
    beards.add(dMale.beardStyle);
    grays.add(dMale.ageGray > 0.4 ? 'elder' : (dMale.ageGray > 0.1 ? 'mature' : 'young'));

    const dLady = computeCitizenParametricDNA(s, 'lady', 'song-lady');
    assert.equal(dLady.beardStyle, 0, 'female citizens must never spawn beards');
    const dKid = computeCitizenParametricDNA(s, 'child', 'song-boy');
    assert.equal(dKid.beardStyle, 0, 'children must never spawn beards');
    assert.equal(dKid.ageTier, 'child');
    const dMonk = computeCitizenParametricDNA(s, 'scholar', 'song-monk');
    assert.equal(dMonk.beardStyle, 0, 'monks must remain clean-shaven');

    const dOff = computeCitizenParametricDNA(s, 'courtOfficial', 'song-official');
    assert.ok(SONG_ROLE_PALETTES.courtOfficial.includes(dOff.primaryTint), 'court officials must wear authentic Song purple/crimson/green/cyan robes');
  }
  assert.ok(heights.size >= 6, 'parametric height variation must produce diverse builds');
  assert.ok(beards.size >= 3, 'adult males must vary across clean-shaven, short mustache, flowing & elder beards');
  assert.ok(grays.size >= 3, 'age graying must span young, mature and frost-silver elder tiers');

  // 验证骨骼挂载与零报错微雕驱动
  const dummyRoot = new THREE.Group();
  const bPelvis = new THREE.Bone(); bPelvis.name = 'pelvis';
  const bSpine = new THREE.Bone(); bSpine.name = 'spine';
  const bChest = new THREE.Bone(); bChest.name = 'chest';
  const bHead = new THREE.Bone(); bHead.name = 'head';
  const bHandR = new THREE.Bone(); bHandR.name = 'hand.R';
  bPelvis.add(bSpine); bSpine.add(bChest); bChest.add(bHead); bChest.add(bHandR);
  dummyRoot.add(bPelvis);
  const kit = attachParametricRigKit(dummyRoot);
  const elderDna = { ...computeCitizenParametricDNA(7, 'scholar', 'song-scholar'), beardStyle: 3, propType: 'folding_fan', hairOrnament: 'song_flower' };
  applyParametricDNAFrame(kit, elderDna, true);
  assert.equal(kit.headGroups.beard3.visible, true);
  assert.equal(kit.headGroups.beard1.visible, false);
  assert.equal(kit.handGroups.folding_fan.visible, true);
  assert.equal(kit.handGroups.spear.visible, false);

  // 验证主世界 18 模块池化 LOD 登记器在 Node 环境安全无报错
  registerPooledWorldHuman(dummyRoot, { role: 'soldier', seed: 11, isWalker: true });
  updateSkinnedShowcaseActors(0.016, new THREE.Vector3(0, 0, 0), 48);
});

test('村落与街市共用完整步态，独立写入各自的动作相位，跨步末端与原始权重一致',()=>{
  const source=new THREE.BoxGeometry();
  const n=source.attributes.position.count;
  source.morphTargetsRelative=true;
  for(const [offset,key] of ['position','normal'].entries()){
    source.morphAttributes[key]=Array.from({length:10},(_,i)=>new THREE.Float32BufferAttribute(
      Float32Array.from({length:3*n},(_,j)=>(offset*101+i*59+j)/127),3));
  }
  const actor=()=>walkingCrowd(source,createSongHumanPBRMaterial(null,{isInstancedMorph:true}),4);
  const a=actor(),b=actor(),sheet=a.walkCycle.image;
  assert.equal(a.walkCycle,b.walkCycle);
  const blend=a.geometry.getAttribute('walkBlend'),other=b.geometry.getAttribute('walkBlend');
  assert.notEqual(blend,other);
  assert.equal(sheet.width,n);
  assert.equal(sheet.height,20);
  const walk=createInstancedMorphDriver(a);
  const ref=new THREE.InstancedMesh(source,new THREE.MeshBasicMaterial(),4);
  const original=createInstancedMorphDriver(ref);
  for(const [phase,amp] of [[.33,.75],[-.067,1],[.96,1.13],[.2,0],[0,.002],[1.88,.78]]){
    walk.setPhase(2,phase,amp);
    original.setPhase(2,phase,amp);
    const [row,next,t,u]=blend.array.slice(8,12);
    assert.equal(next,(row+2)%20);
    for(const [offset,key] of ['position','normal'].entries()){
      for(const j of [0,7,3*n-1]){
        const expected=source.morphAttributes[key].reduce((v,m,f)=>v+
          m.array[j]*ref.morphTexture.image.data[2*11+1+f],0);
        const read=r=>sheet.data[4*((r+offset)*n+Math.floor(j/3))+j%3];
        assert.ok(Math.abs(read(row)*t+read(next)*u-expected)<1e-6);
      }
    }
  }
  walk.commit();
  walk.setPhase(0,.2);
  walk.commit();
  assert.deepEqual(blend.updateRanges,[{start:0,count:12}]);
  assert.ok(other.array.every(v=>v===0));
  assert.equal(source.morphAttributes.normal.length,10);
  assert.equal(a.geometry.morphAttributes.position,undefined);
  const exotic=source.clone();
  exotic.morphTargetsRelative=false;
  const fallback=walkingCrowd(exotic,a.material,2);
  assert.ok(createInstancedMorphDriver(fallback).morphTexture);
  assert.equal(fallback.walkCycle,undefined);
});

test('主世界和汴京都可单独预热街市，移出场景后到退出时才释放',()=>{
  const scene=new THREE.Scene();
  const a=createStreetWarmup(),b=createStreetWarmup();
  assert.notEqual(a.color,b.color);
  assert.notEqual(a.group,b.group);
  const beard=a.group.getObjectByName('async-warmup-parametric-acc').children.find(m=>m.material.bumpMap);
  assert.ok(beard.material.transparent);
  assert.equal(beard.receiveShadow,true);
  const walkers=a.group.children.find(m=>m.walkCycle);
  const tracked=[a.color,a.normal,walkers.geometry,walkers.walkCycle,
    a.group.children.find(m=>m.skeleton).skeleton];
  let released=0;
  for(const resource of tracked){
    const original=resource.dispose;
    resource.dispose=function(){released++;original.call(this);};
  }
  scene.add(a.group);
  scene.remove(a.group);
  assert.equal(released,0);
  a.dispose();
  assert.equal(released,tracked.length);
  b.dispose();
});

test('预编译覆盖实机街道骨骼、共享动物宽度、车轮标志和动态染色流',()=>{
  const map=new THREE.Texture(),normal=new THREE.Texture(),rm=new THREE.Texture();
  const warm=createMorphPipelineWarmupGroup(map,normal,rm);
  const meshes=warm.children.filter(m=>m.isInstancedMesh);
  const animal=vertices=>meshes.find(m=>m.geometry.attributes.position.count===vertices);
  const people=animal(4096);
  assert.equal(people.geometry.attributes.color.itemSize,4);
  assert.ok(people.geometry.attributes.color.array instanceof Uint16Array);
  assert.equal(people.geometry.attributes.color.normalized,true);
  assert.equal(people.walkCycle.image.width,4096);
  assert.equal(people.walkCycle.image.height,20);
  assert.equal(people.geometry.attributes.walkBlend.itemSize,4);
  assert.equal(people.geometry.morphAttributes.normal,undefined);
  assert.equal(people.instanceColor.usage,THREE.DynamicDrawUsage);
  assert.equal(animal(1024).geometry.morphAttributes.normal.length,15);
  assert.equal(animal(1728).geometry.index,null);
  assert.equal(animal(2048).material.normalMap,normal);
  assert.equal(animal(2048).material.roughnessMap,rm);
  const coaches=meshes.filter(m=>m.geometry.attributes._wheel);
  assert.equal(coaches.length,2);
  for(const m of coaches){
    assert.ok(m.geometry.index.array instanceof Uint32Array);
    assert.equal(m.geometry.attributes.aVehAnim.usage,THREE.DynamicDrawUsage);
  }
  for(const m of meshes)assert.equal(m.instanceMatrix.usage,THREE.DynamicDrawUsage);
  const porter=warm.children.find(m=>m.skeleton?.bones.length===25);
  assert.ok(porter.geometry.attributes.skinIndex.array instanceof Uint8Array);
  assert.equal(porter.geometry.attributes.color.normalized,true);
  assert.equal(porter.material.roughnessMap,rm);
});
