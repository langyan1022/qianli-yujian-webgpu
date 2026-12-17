import test from 'node:test';
import assert from 'node:assert/strict';
import {openSync,readSync,closeSync,readFileSync,fstatSync} from 'node:fs';
import {meetingLength} from '../src/world/lizhu-score.js';
import {Scene,Group,PerspectiveCamera,Mesh,Matrix4,Vector2,Vector3,Vector4,LinearSRGBColorSpace} from 'three/webgpu';
import {manifestation,reflectionWindow} from '../src/tsl/lizhu-apparition.js';

test('廊桥预热全部显形层，异步等待前归还主画面，失败时恢复显隐与裁剪',async()=>{
  const scene=new Scene(),root=new Group(),parent=new Group(),camera=new PerspectiveCamera();
  const brow=new Mesh();
  brow.visible=false;
  root.add(brow);
  let current=scene,unblock,calls=0;
  const renderer={
    backend:{isWebGPUBackend:true},getDrawingBufferSize:v=>v.set(3840,2160),
    getRenderTarget:()=>current,setRenderTarget:v=>{current=v;},clear(){},
    compileAsync(stage,cam){
      calls++;
      assert.equal(cam,camera);
      assert.equal(current.texture.name,'Lizhu · silver reflection');
      assert.equal(current.width,3840);
      assert.equal(current.texture.colorSpace,LinearSRGBColorSpace);
      assert.equal(stage,root.parent);
      assert.equal(brow.visible,true);
      assert.equal(brow.frustumCulled,false);
      return new Promise((resolve,reject)=>{unblock=reject;});
    },
  };
  const image=manifestation({scene,camera,renderer,root,parent});
  const job=image.prepare();
  assert.equal(calls,1);
  assert.equal(current,scene);
  unblock(Error('cancel'));
  await assert.rejects(job,/cancel/);
  assert.equal(brow.visible,false);
  assert.equal(brow.frustumCulled,true);
  assert.equal(image.sheet.visible,false);
  image.dispose();
});

test('显形合成只覆盖人物周边，镜头切入和屏幕边缘不裁掉披帛',()=>{
  const camera=new PerspectiveCamera(61,16/9,.03,2000);
  const centre=new Vector3(0,.82,0),texel=new Vector2(1/3840,1/2160);
  function frame(x,y,z){
    camera.position.set(x,y,z);
    camera.lookAt(1.7,1,0);
    camera.updateMatrixWorld();
    const pv=new Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    return reflectionWindow(new Vector4(),pv,centre,1.64,texel);
  }
  const crop=frame(2.1,1.62,21);
  assert.ok(crop.z*crop.w<.04);
  for(const distance of [2.1,5,10,18,28]){
    const c=frame(-1,.9,distance);
    for(let i=0;i<8;i++){
      const p=new Vector3(i&1?1.64:-1.64,i&2?1.64:-1.64,i&4?1.64:-1.64).add(centre).project(camera);
      if(Math.abs(p.x)<1&&Math.abs(p.y)<1){
        assert.ok(Math.abs(p.x-c.x)<=c.z&&Math.abs(p.y-c.y)<=c.w);
      }
    }
  }
  assert.deepEqual(frame(.6,.82,0).toArray(),[0,0,1,1]);
});

test('剑仙子全身从淡影显形，结束仍为虚影，离开时释放镜面',()=>{
  const scene=new Scene(),root=new Group(),parent=new Group();
  const apparition=manifestation({scene,camera:new PerspectiveCamera(),root,parent});
  function at(t,dist=2){
    apparition.tune(t,.016,0,0,t,dist*dist);
    return apparition.opacity;
  }
  assert.equal(at(-1,36),0);
  const start=at(0),rising=at(.35),full=at(.9);
  assert.ok(start>0&&start<.24&&start<rising&&rising<full&&full<.94);
  const farewell=at(meetingLength-.11);
  assert.ok(farewell>.25&&farewell<full);
  assert.equal(apparition.sheet.material.depthWrite,false);
  assert.equal(apparition.sheet.material.transparent,true);
  apparition.dispose();
  assert.equal(root.parent,null);
  assert.equal(parent.children.length,0);
});

const humans=new URL('../public/assets/humans/',import.meta.url);

function readSpirit(){
  const bytes=readFileSync(new URL('lizhu-immortal.glb',humans));
  assert.equal(bytes.toString('ascii',0,4),'glTF');
  assert.equal(bytes.readUInt32LE(4),2);
  assert.equal(bytes.readUInt32LE(8),bytes.length);
  const end=20+bytes.readUInt32LE(12);
  const gltf=JSON.parse(bytes.toString('utf8',20,end));
  const view=index=>{
    const {byteOffset=0,byteLength}=gltf.bufferViews[index];
    return bytes.subarray(end+8+byteOffset,end+8+byteOffset+byteLength);
  };
  function weights(index){
    const a=gltf.accessors[index];
    assert.equal(a.type,'VEC4');
    assert.equal(a.componentType,5123);
    const block=view(a.bufferView);
    return new Uint16Array(block.buffer,block.byteOffset+(a.byteOffset??0),a.count*4);
  }
  return {gltf,view,weights};
}

test('廊桥游戏模型保留整套关节、逆绑定矩阵，四通道蒙皮逐点归一',()=>{
  const {gltf:g,weights}=readSpirit();
  assert.equal(g.skins.length,1);
  const skin=g.skins[0],matrix=g.accessors[skin.inverseBindMatrices];
  assert.equal(skin.joints.length,539);
  assert.equal(new Set(skin.joints).size,539);
  assert.ok(skin.joints.every(i=>g.nodes[i]));
  assert.deepEqual([matrix.type,matrix.count],['MAT4',539]);
  assert.ok(g.nodes.filter(n=>n.mesh!=null).every(n=>n.skin===0));
  const used=new Set();
  for(const mesh of g.meshes){
    for(const {attributes:a} of mesh.primitives){
      const joint=weights(a.JOINTS_0),w=weights(a.WEIGHTS_0);
      assert.equal(g.accessors[a.WEIGHTS_0].normalized,true);
      assert.equal(joint.length,w.length);
      assert.equal(w.length,g.accessors[a.POSITION].count*4);
      for(let i=0;i<w.length;i+=4){
        if(w[i]+w[i+1]+w[i+2]+w[i+3]!==65535)assert.fail(mesh.name+' 有未归一权重');
        for(let j=i;j<i+4;j++)if(w[j])used.add(joint[j]);
      }
    }
  }
  // Source figures (before the costume swap and the runtime influence
  // limit) are intentionally different from the weighted subset in GLB.
  assert.ok(used.size>=147);
  assert.ok([...used].every(id=>id<skin.joints.length));
  assert.ok(g.meshes.some(m=>m.name==='G_BrowSign'));
});

test('听溪与应声俱有脸、睫毛、水袖和披帛曲线，便携衣料贴图内嵌至 4K',()=>{
  const {gltf:g,view}=readSpirit();
  function readWebp(name){
    const material=g.materials.find(m=>m.name===name);
    const tex=g.textures[material.pbrMetallicRoughness.baseColorTexture.index];
    const image=g.images[tex.extensions.EXT_texture_webp.source];
    assert.equal(image.mimeType,'image/webp');
    const bytes=view(image.bufferView);
    assert.equal(bytes.toString('ascii',8,12),'WEBP');
    const ext=bytes.toString('ascii',12,16)==='VP8X';
    const dims=ext?[1+bytes.readUIntLE(24,3),1+bytes.readUIntLE(27,3)]:
      [bytes.readUInt16LE(26)&16383,bytes.readUInt16LE(28)&16383];
    assert.deepEqual(dims,[4096,4096]);
    return image.name;
  }
  assert.equal(readWebp('RiverSilk'),'moon-4k');
  for(const layer of ['FrostVeil','FineGauze','CloudSleeve','Rivulet']){
    assert.equal(readWebp(layer),'cloud-4k');
  }
  for(const name of ['G_CloudSleeve','G_Rivulet']){
    const {targets}=g.meshes.find(m=>m.name===name).primitives[0];
    assert.equal(targets.length,36);
    assert.ok(targets.every(t=>g.accessors[t.POSITION]?.count>0));
  }
  for(const [name,length] of [['Listen',8],['Resonance',meetingLength]]){
    const clip=g.animations.find(a=>a.name===name);
    const facial=clip.channels.filter(c=>c.target.path==='weights');
    assert.deepEqual(facial.map(c=>g.nodes[c.target.node].name).sort(),
      ['G_CloudSleeve','G_Lashes','G_Porcelain','G_Rivulet']);
    const time=g.accessors[clip.samplers[0].input];
    assert.deepEqual([time.min[0],time.max[0],time.count],[0,length,length*30+1]);
  }
});

test('两套 8K 织物图集的 BC7 色域与 14 级 mip 链完整，支持独立读取',()=>{
  for(const roll of ['moon','cloud'])for(const channel of ['pigment','surface']){
    const url=new URL(`lizhu/${roll}-${channel}.ktx2`,humans);
    const fd=openSync(url,'r');
    try{
      const h=Buffer.alloc(80+14*24);
      const size=fstatSync(fd).size;
      assert.equal(readSync(fd,h),h.length);
      assert.equal(h.subarray(0,12).toString('hex'),'ab4b5458203230bb0d0a1a0a');
      const u32=p=>h.readUInt32LE(p),u64=p=>Number(h.readBigUInt64LE(p));
      assert.equal(u32(12),channel==='pigment'?146:145);
      assert.deepEqual([u32(20),u32(24),u32(36),u32(40),u32(44)],[8192,8192,1,14,2]);
      let prev=size;
      for(let level=0;level<14;level++){
        const base=80+24*level;
        const offset=u64(base),len=u64(base+8),raw=u64(base+16);
        const blocks=Math.ceil((8192>>level)/4);
        assert.equal(raw,blocks*blocks*16);
        assert.ok(offset>=h.length&&len>0&&offset+len<=prev);
        prev=offset;
      }
    }finally{closeSync(fd);}
  }
});
