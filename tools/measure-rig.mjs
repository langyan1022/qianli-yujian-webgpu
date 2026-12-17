// Headless read of a skinned GLB using the game's own Draco decoder.
// Use the same joint IDs, seams, weights and inverse bind poses as in play.
import * as T from 'three/webgpu';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import fs from 'node:fs';
import {compileFunction} from 'node:vm';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';

const dir=new URL('../public/draco/',import.meta.url);
const wrapper=fs.readFileSync(new URL('draco_wasm_wrapper.js',dir),'utf8');
const make=compileFunction(wrapper+'\nreturn DracoDecoderModule;', ['require','module','exports','__dirname']);
const init=make(createRequire(import.meta.url),{},{},dir.pathname);
const D=await init({wasmBinary:fs.readFileSync(new URL('draco_decoder.wasm',dir))});

function decodeDracoFile(buffer,resolve,attrs,types){
  const geo=new T.BufferGeometry(),data=new Int8Array(buffer);
  const mesh=new D.Mesh(),decoder=new D.Decoder(),input=new D.DecoderBuffer();
  const values=new D.DracoFloat32Array(),face=new D.DracoInt32Array();
  try{
    input.Init(data,data.length);
    assert.ok(decoder.DecodeBufferToMesh(input,mesh).ok());
    const count=mesh.num_points(),index=new Uint32Array(mesh.num_faces()*3);
    for(let i=0;i<mesh.num_faces();i++){
      decoder.GetFaceFromMesh(mesh,i,face);
      for(let k=0;k<3;k++)index[i*3+k]=face.GetValue(k);
    }
    geo.setIndex(new T.BufferAttribute(index,1));
    for(const [name,id] of Object.entries(attrs)){
      const attr=decoder.GetAttributeByUniqueId(mesh,id);
      assert.ok(decoder.GetAttributeFloatForAllPoints(mesh,attr,values));
      assert.equal(values.size(),count*attr.num_components());
      const array=new globalThis[types[name]](values.size());
      for(let i=0;i<array.length;i++)array[i]=values.GetValue(i);
      geo.setAttribute(name,new T.BufferAttribute(array,attr.num_components()));
    }
    resolve(geo);
  }finally{
    for(const obj of [mesh,decoder,input,values,face])D.destroy(obj);
  }
}

export async function loadRig(url){
  const loader=new GLTFLoader().setDRACOLoader({preload(){},decodeDracoFile});
  loader.register(parser=>({
    name:'measurement',
    beforeRoot(){
      // No texture decode or DOM needed to measure a posed mesh.
      parser.json.materials=parser.json.materials?.map(()=>({}));
    },
  }));
  const {scene,animations}=await loader.parseAsync(Uint8Array.from(fs.readFileSync(url)).buffer,'');
  return {sourceScene:scene,walkClip:animations.find(c=>c.name==='Walk'),idleClip:animations.find(c=>c.name==='Idle')};
}
