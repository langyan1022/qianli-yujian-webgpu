import {test} from 'node:test';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {sampleCrowdFile} from '../src/world/morph-worker.js';
import {receivePose} from '../src/world/morph-packet.js';
import {streamCrowdPose} from '../src/world/morph-stream.js';
import {bakeSkinnedClipToMorphTargets} from '../src/instanced-morph-pipeline.js';

const base=new URL('../public/',import.meta.url);
function compareGeometry(actual,expected){
  function match(a,b){
    assert.equal(a?.itemSize,b?.itemSize);
    assert.equal(a?.normalized,b?.normalized);
    assert.deepEqual(a?.array,b?.array);
  }
  match(actual.index,expected.index);
  assert.deepEqual(Object.keys(actual.attributes),Object.keys(expected.attributes));
  for(const [name,a] of Object.entries(expected.attributes))match(actual.attributes[name],a);
  for(const [name,list] of Object.entries(expected.morphAttributes)){
    assert.equal(actual.morphAttributes[name].length,list.length);
    list.forEach((a,i)=>match(actual.morphAttributes[name][i],a));
  }
  assert.equal(actual.morphTargetsRelative,expected.morphTargetsRelative);
  assert.deepEqual(actual.boundingBox,expected.boundingBox);
  assert.deepEqual(actual.boundingSphere,expected.boundingSphere);
}

test('行人与动物后台烘焙逐帧等同于原骨骼采样，保留衣缝法线、待机帧和远景衣料绑定',async()=>{
  let count=0,cloth=0,animals=0;
  for(const directory of ['humans','humans/palace','creatures']){
    const manifest=JSON.parse(await readFile(new URL('assets/'+directory+'/manifest.json',base),'utf8'));
    const animal=!!manifest.creatures;
    for(const cfg of Object.values(manifest.humans??manifest.creatures)){
      if(!cfg.lod1Url||cfg.rigOnly||cfg.kind!=='skinned')continue;
      assert.equal(streamCrowdPose(cfg,animal),null);
      const file=await readFile(new URL(cfg.lod1Url,base));
      const bytes=file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength);
      const {result,transfer}=await sampleCrowdFile(bytes,cfg,animal);
      const baked=receivePose(structuredClone(result,{transfer}));
      assert.equal(transfer[0].byteLength,0);
      const loader=new GLTFLoader();
      if(animal)loader.register(parser=>({name:'no-images',beforeRoot(){
        for(const m of parser.json.meshes)for(const p of m.primitives)delete p.material;
      }}));
      const {scene,animations}=await loader.parseAsync(bytes,'');
      let skin;
      scene.traverse(o=>{if(o.isSkinnedMesh&&!skin)skin=o;});
      const clip=animations.find(c=>c.name===(animal?cfg.clipName:cfg.walkClip||'Walk'))||animations[0];
      const expected=bakeSkinnedClipToMorphTargets(scene,skin,clip,animal?{
        numFrames:Math.min(10,cfg.numFrames??10),targetHeight:cfg.targetHeight??.6,rotY:cfg.rotY??0,
        alignMinYToZero:cfg.alignMinYToZero!==false,bakeMorphNormals:skin.geometry.attributes.position.count<=1200,
      }:{
        numFrames:10,targetHeight:null,weldQuant:2000,idleClip:animations.find(a=>a.name===(cfg.idleClip||'Idle')),
        bakeMorphNormals:skin.geometry.attributes.position.count<=8192,
      });
      compareGeometry(baked.geometry,expected.geometry);
      assert.equal(baked.scale,expected.scale);
      assert.deepEqual(baked.offset,expected.offset);
      if(cfg.tailoring==='courtyard'){
        compareGeometry(baked.skin,skin.geometry);
        assert.deepEqual(baked.joints,skin.skeleton.bones.map(b=>b.name));
        cloth++;
      }
      if(animal)animals++;
      count++;
    }
  }
  assert.ok(count>=29&&cloth>=10&&animals>=2);
});
