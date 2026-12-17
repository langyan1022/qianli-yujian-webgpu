import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {SRGBColorSpace,NoColorSpace} from 'three/webgpu';
import {decodeBlocks} from '../src/tsl/surface-blocks.js';
import {prepareOutdoor,outdoorBlocks,plantAtlas,coachBlocks} from '../src/tsl/outdoor-blocks.js';

const assets=new URL('../public/assets/',import.meta.url);
const folder='surfaces/bc7/';

test('树冠、稻穗、岸草、车马保留原始尺寸、遮罩、采样方向和完整尾部层',async()=>{
  for(const id of ['canopies','understory','tillers','sprays','riverbank','branchlets','pine-sprays',
    'coach-grain','coach-normal','coach-arm']){
    const coach=id.startsWith('coach-');
    const path=(coach?'carriages/':'woodlands/')+(id==='pine-sprays'?'branchlets':id)+'.webp';
    const hash=createHash('sha256').update(await readFile(new URL(path,assets))).digest();
    const bytes=await readFile(new URL(folder+id+'.ktx2',assets));
    const srgb=!coach||id==='coach-grain';
    const w=srgb?2048:1024,h=coach||id==='understory'||id==='canopies'?w:1024;
    const map=decodeBlocks(bytes,w,srgb,hash,h);
    assert.equal(map.colorSpace,srgb?SRGBColorSpace:NoColorSpace);
    assert.equal(map.flipY,false);
    assert.equal(map.mipmaps.length,Math.log2(w)+1);
    for(const [i,level] of map.mipmaps.entries()){
      const width=w>>i,height=Math.max(1,h>>i);
      assert.equal(level.width,width);
      assert.equal(level.height,height);
      assert.equal(level.data.length,Math.max(4,width)*Math.max(4,height));
    }
    assert.throws(()=>decodeBlocks(bytes,w,!srgb,hash,h));
    if(h<w)assert.throws(()=>decodeBlocks(bytes,w,srgb,hash));
    map.dispose();
  }
  const branch=await readFile(new URL(folder+'branchlets.ktx2',assets));
  const pine=await readFile(new URL(folder+'pine-sprays.ktx2',assets));
  assert.ok(!branch.equals(pine));
});

test('只预取当前世界用的植物，同源马车使用打包纹理，损坏或不支持时回退',async t=>{
  const requests=[];
  t.mock.method(globalThis,'fetch',async url=>{
    const file=url.split('/').at(-1);
    requests.push(file);
    if(file==='coach-arm.ktx2')return new Response('broken');
    return new Response(await readFile(new URL(folder+file,assets)));
  });
  const renderer={backend:{isWebGPUBackend:true},hasFeature:()=>false};
  await prepareOutdoor(renderer,'scroll');
  assert.equal(await outdoorBlocks('understory'),null);
  assert.equal(requests.length,0);
  renderer.hasFeature=kind=>kind==='texture-compression-bc';
  await prepareOutdoor(renderer,'island');
  assert.equal(requests.length,2);
  assert.ok(plantAtlas('riverbank').isCompressedTexture);
  await prepareOutdoor(renderer,'capital');
  assert.equal(requests.length,4);
  const skyline=plantAtlas('canopies');
  assert.ok(skyline.isCompressedTexture);
  await prepareOutdoor(renderer,'capital');
  assert.equal(plantAtlas('canopies'),skyline);
  assert.equal(requests.filter(s=>s==='canopies.ktx2').length,1);
  assert.equal(plantAtlas('pine-sprays'),undefined);
  await prepareOutdoor(renderer,'scroll');
  assert.equal(requests.length,5);
  const parser={json:{images:[{uri:'coach-grain.webp'},{uri:'coach-arm.webp'},{uri:'custom.webp'}],
    materials:[{extras:{coachWheelMask:true}}]},loadImageSource:async i=>'original'+i};
  coachBlocks({register:fn=>fn(parser)});
  assert.ok((await parser.loadImageSource(0)).isCompressedTexture);
  assert.equal(await parser.loadImageSource(1),'original1');
  assert.equal(await parser.loadImageSource(2),'original2');
  assert.deepEqual(requests.slice(5),['coach-grain.ktx2','coach-arm.ktx2']);
});
