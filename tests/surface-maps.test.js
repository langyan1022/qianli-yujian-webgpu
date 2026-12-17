import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {modelBlocks,decodeBlocks} from '../src/tsl/surface-blocks.js';
import {fieldMaterials} from '../src/tsl/tillers-node.js';
import {readFile,readdir} from 'node:fs/promises';
import {NoColorSpace,SRGBColorSpace,RGBA_BPTC_Format,RepeatWrapping,ClampToEdgeWrapping} from 'three/webgpu';
import {prepareSurfaceMaps,releaseSurfaceMaps,scanTexture,surfaceMap} from '../src/tsl/surface-maps.js';

const root=new URL('../public/assets/surfaces/',import.meta.url);

test('地表颜色和法线粗糙度的 BC7 包完整保留 1024 至 1 像素十一层',async()=>{
  const files=await readdir(root);
  const pairs=files.filter(name=>files.includes(name.replace(/\.webp$/,'-nr.webp'))&&name.endsWith('.webp'));
  assert.ok(pairs.length>=13);
  for(const file of pairs){
    for(const data of [true,false]){
      const key=file.replace(/\.webp$/,data?'-nr':'');
      const bytes=await readFile(new URL('bc7/'+key+'.ktx2',root));
      const map=scanTexture(bytes,key);
      assert.equal(map.name,'surface/'+key);
      assert.equal(map.format,RGBA_BPTC_Format);
      assert.equal(map.colorSpace,data?NoColorSpace:SRGBColorSpace);
      assert.equal(map.wrapS,RepeatWrapping);
      assert.equal(map.wrapT,RepeatWrapping);
      assert.equal(map.anisotropy,4);
      assert.equal(map.flipY,false);
      assert.equal(map.generateMipmaps,false);
      assert.equal(map.mipmaps.length,11);
      for(const [i,level] of map.mipmaps.entries()){
        const size=1024>>i;
        assert.equal(level.width,size);
        assert.equal(level.height,size);
        assert.equal(level.data.byteLength,Math.max(4,size)**2);
      }
      map.dispose();
    }
  }
});

test('退回普通贴图时不请求 BC7，花果山只取四组，离开主世界时保留贴图源',async t=>{
  const files=[];
  t.mock.method(globalThis,'fetch',async address=>{
    const name=address.split('/').pop();
    files.push(name);
    if(name==='grass_path_3.ktx2')return new Response('broken');
    if(name==='grass_ground-nr.ktx2')return new Response('',{status:404});
    return new Response(await readFile(new URL('bc7/'+name,root)));
  });
  const renderer={backend:{isWebGPUBackend:true},hasFeature:()=>false};
  await prepareSurfaceMaps(renderer);
  assert.equal(files.length,0);
  renderer.hasFeature=k=>k==='texture-compression-bc';
  await prepareSurfaceMaps(renderer,true);
  assert.equal(files.length,8);
  assert.ok(surfaceMap('grass_path_3',false).isDataTexture);
  assert.ok(surfaceMap('grass_ground',true).isDataTexture);
  const grass=surfaceMap('grass_ground',false),stone=surfaceMap('marble_cliff_06',true);
  assert.ok(grass.isCompressedTexture);
  assert.ok(stone.isCompressedTexture);
  await prepareSurfaceMaps(renderer);
  assert.equal(files.length,26);
  assert.equal(new Set(files).size,files.length);
  const resident=new WeakMap([[grass,true]]),events=[];
  const raw=grass.mipmaps[0].data;
  for(const map of [grass,stone])map.addEventListener('dispose',()=>events.push(map.name));
  releaseSurfaceMaps(resident);
  assert.deepEqual(events,[grass.name]);
  assert.equal(surfaceMap('grass_ground',false),grass);
  assert.equal(grass.mipmaps[0].data,raw);
});

test('汴京绢画和御道原尺寸上传，非二次幂尾层补齐压缩块，不拉伸画幅',async t=>{
  const files=[];
  t.mock.method(globalThis,'fetch',async address=>{
    const name=address.split('/').pop();
    files.push(name);
    return new Response(await readFile(new URL('bc7/'+name,root)));
  });
  await prepareSurfaceMaps({backend:{isWebGPUBackend:true},hasFeature:()=>true},'capital');
  for(const [key,w,h] of [['panlou-silk',2688,2048],['liyuan-silk',2688,1344],['ceremonial-way-nr',1440,2560]]){
    const data=key.endsWith('-nr');
    const bytes=await readFile(new URL('bc7/'+key+'.ktx2',root));
    const hash=createHash('sha256').update(await readFile(new URL(key+'.webp',root))).digest();
    const map=surfaceMap(key.replace(/-nr$/,''),data);
    assert.ok(files.includes(key+'.ktx2'));
    assert.ok(map.isCompressedTexture);
    assert.equal(map.colorSpace,data?NoColorSpace:SRGBColorSpace);
    assert.equal(map.wrapS,data?RepeatWrapping:ClampToEdgeWrapping);
    assert.equal(map.anisotropy,data?4:8);
    assert.equal(map.mipmaps.length,12);
    const check=decodeBlocks(bytes,w,!data,hash,h);
    assert.throws(()=>decodeBlocks(bytes,h,!data,hash,w));
    for(const [i,level] of map.mipmaps.entries()){
      const a=Math.max(1,Math.floor(w/2**i)),b=Math.max(1,Math.floor(h/2**i));
      assert.equal(level.width,a);
      assert.equal(level.height,b);
      assert.equal(level.data.byteLength,16*Math.ceil(a/4)*Math.ceil(b/4));
    }
    check.dispose();
  }
});

test('原画图集与 BC7 包一一对应，换了模型源图时仍能用 GLB 自身贴图',async t=>{
  t.mock.method(globalThis,'fetch',async address=>
    new Response(await readFile(new URL('bc7/'+address.split('/').pop(),root))));
  for(const [key,file,sizes] of [
    ['hero','hero-lixiaoyao-hd.glb',[4096,4096,2048]],
    ['sage','statues/statue-confucius.glb',[2048,2048,2048]],
  ]){
    const raw=await readFile(new URL('../'+file,root));
    const end=20+raw.readUInt32LE(12),json=JSON.parse(raw.subarray(20,end));
    const parser={
      json,
      getDependency:async(type,index)=>{
        assert.equal(type,'bufferView');
        const view=json.bufferViews[index],offset=end+8+(view.byteOffset||0);
        return raw.subarray(offset,offset+view.byteLength);
      },
      loadImageSource:(index,loader)=>[index,loader],
    };
    modelBlocks({register:plugin=>plugin(parser)},key);
    for(const [index,side] of sizes.entries()){
      const source=await parser.getDependency('bufferView',json.images[index].bufferView);
      const digest=createHash('sha256').update(source).digest();
      const bytes=await readFile(new URL('bc7/'+key+'-'+index+'.ktx2',root));
      const ref=decodeBlocks(bytes,side,index===1,digest);
      assert.equal(ref.mipmaps.length,Math.log2(side)+1);
      const tex=await parser.loadImageSource(index,null);
      assert.ok(tex.isCompressedTexture);
      assert.equal(tex.format,RGBA_BPTC_Format);
      assert.equal(tex.colorSpace,index===1?SRGBColorSpace:NoColorSpace);
      assert.equal(tex.flipY,false);
      assert.equal(tex.generateMipmaps,false);
      assert.equal(tex.image.width,side);
      assert.equal(tex.mipmaps.length,ref.mipmaps.length);
      for(const [n,level] of tex.mipmaps.entries()){
        assert.equal(level.width,side>>n);
        assert.equal(level.data.byteLength,Math.max(4,side>>n)**2);
      }
      tex.dispose();
      ref.dispose();
    }
    parser.getDependency=async()=>new Uint8Array([1,2,3]);
    assert.deepEqual(await parser.loadImageSource(2,'original'),[2,'original']);
  }
});

test('不同田块保留各自的材质和风场，复用同一张稻穗图集',()=>{
  const first=fieldMaterials(),last=fieldMaterials();
  assert.notEqual(first.grain,last.grain);
  assert.equal(first.grain.map,last.grain.map);
});
