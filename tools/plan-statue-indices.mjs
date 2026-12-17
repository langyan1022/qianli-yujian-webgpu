// Run from the game directory with node tools/plan-statue-indices.mjs.
// Decode in the same order as the browser. Only triangle indices are new,
// so both levels can use the original positions, UV seams, normals and atlas.
import fs from 'node:fs';
import {compileFunction} from 'node:vm';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {MeshoptSimplifier} from 'three/addons/libs/meshopt_simplifier.module.js';
import {sculptureTag,triangleOrder} from '../src/world/sculpture-detail.js';

const decoderDir=new URL('../public/draco/',import.meta.url);
const build=compileFunction(fs.readFileSync(new URL('draco_wasm_wrapper.js',decoderDir),'utf8')+
  '\nreturn DracoDecoderModule;', ['require','module','exports','__dirname']);
const init=build(createRequire(import.meta.url),{},{},process.cwd()+'/public/draco');
const D=await init({wasmBinary:fs.readFileSync(new URL('draco_decoder.wasm',decoderDir))});
await MeshoptSimplifier.ready;

function decode(bytes){
  const n=bytes.readUInt32LE(12);
  const spec=JSON.parse(bytes.subarray(20,20+n).toString('utf8'));
  assert.equal(spec.meshes.length,1);
  assert.equal(spec.meshes[0].primitives.length,1);
  const ext=spec.meshes[0].primitives[0].extensions.KHR_draco_mesh_compression;
  const view=spec.bufferViews[ext.bufferView];
  const data=new Int8Array(bytes.buffer,bytes.byteOffset+28+n+(view.byteOffset??0),view.byteLength);
  const mesh=new D.Mesh(),decoder=new D.Decoder(),buffer=new D.DecoderBuffer();
  const values=new D.DracoFloat32Array(),face=new D.DracoInt32Array();
  try{
    buffer.Init(data,data.length);
    assert.ok(decoder.DecodeBufferToMesh(buffer,mesh).ok());
    const count=mesh.num_points();
    assert.ok(count<65536);
    const indices=new Uint32Array(mesh.num_faces()*3);
    const pos=new Float32Array(count*3),attrs=new Float32Array(count*5);
    for(let i=0;i<mesh.num_faces();i++){
      decoder.GetFaceFromMesh(mesh,i,face);
      for(let k=0;k<3;k++)indices[i*3+k]=face.GetValue(k);
    }
    for(const [name,target,c,off] of [['POSITION',pos,3,0],['NORMAL',attrs,3,0],['TEXCOORD_0',attrs,2,3]]){
      decoder.GetAttributeFloatForAllPoints(mesh,decoder.GetAttributeByUniqueId(mesh,ext.attributes[name]),values);
      assert.equal(values.size(),count*c);
      for(let i=0;i<count;i++)for(let j=0;j<c;j++)target[i*(target===pos?3:5)+off+j]=values.GetValue(i*c+j);
    }
    return {pos,attrs,indices,count};
  }finally{
    for(const obj of [mesh,decoder,buffer,values,face])D.destroy(obj);
  }
}

const dir=new URL('../public/assets/statues/',import.meta.url);
const check=process.argv.includes('--check');
if(!check)fs.mkdirSync(new URL('tiers/',dir),{recursive:true});
let before=0,after=0;
for(const file of fs.readdirSync(dir).filter(k=>/^statue-[a-z-]+\.glb$/.test(k)).sort()){
  const input=fs.readFileSync(new URL(file,dir));
  const {indices,pos,attrs,count}=decode(input);
  if(indices.length<36000)continue;
  // Keep seams locked and limit quadric error to 0.32% of extent.
  const [low,error]=MeshoptSimplifier.simplifyWithAttributes(indices,pos,3,attrs,5,
    [.0045,.0045,.0045,.21,.21],null,3*3600,.0032,[]);
  assert.ok(low.length%3===0&&low.length>0&&low.length<indices.length*.71&&error<=.003201);
  const buf=new ArrayBuffer(16+low.length*2);
  new Uint32Array(buf,0,4).set([sculptureTag,count,indices.length,triangleOrder(indices)]);
  new Uint16Array(buf,16).set(low);
  const target=new URL('tiers/'+file.slice(7,-4)+'.bin',dir);
  if(check)assert.ok(fs.readFileSync(target).equals(Buffer.from(buf)),file);
  else fs.writeFileSync(target,Buffer.from(buf));
  before+=indices.length/3;after+=low.length/3;
  console.log(file,indices.length/3,low.length/3,error.toFixed(6));
}
console.log('Total triangles',before,'→',after);
