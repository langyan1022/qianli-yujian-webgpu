// Encode only vertex/index views. Images stay directly addressable for the browser.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {createRequire} from 'node:module';
import path from 'node:path';
import {pathToFileURL} from 'node:url';

const [src,dst,modules='.']=process.argv.slice(2);
if(!src||!dst||path.resolve(src)===path.resolve(dst))throw Error('Use a separate GLB as output');
const resolve=createRequire(path.resolve(modules,'package.json'));
const {MeshoptEncoder:codec,MeshoptDecoder:decoder}=await import(pathToFileURL(resolve.resolve('meshoptimizer')));
await Promise.all([codec.ready,decoder.ready]);
const glb=readFileSync(src);
const jsonLen=glb.readUInt32LE(12),data=glb.subarray(28+jsonLen);
const doc=JSON.parse(glb.subarray(20,20+jsonLen).toString());
const ext='EXT_meshopt_compression';
const streams=new Map();
for(const mesh of doc.meshes)for(const p of mesh.primitives){
  streams.set(p.indices,'index');
  for(const [k,index] of Object.entries(p.attributes))streams.set(index,k);
  for(const shape of p.targets??[])streams.set(shape.POSITION,'delta');
}
const parts=[];
let offset=0,expanded=0,peak=0;
const levels={POSITION:19,delta:17,NORMAL:12,TEXCOORD_0:17,COLOR_0:12,_WEAVE:12};
const views=new Map(doc.accessors.map((a,id)=>[a.bufferView,[a,streams.get(id)]]));
for(const [id,view] of doc.bufferViews.entries()){
  const a=data.subarray(view.byteOffset,view.byteOffset+view.byteLength);
  const [accessor,kind]=views.get(id)??[];
  let bytes=a;
  if(kind){
    const count=accessor.count;
    const stride=a.length/count;
    const mode=kind==='index'?'TRIANGLES':'ATTRIBUTES';
    let filter='NONE';
    if(levels[kind]){
      const values=new Float32Array(a.buffer,a.byteOffset,a.length/4);
      bytes=codec.encodeFilterExp(values,count,stride,levels[kind],'SharedComponent');
      filter='EXPONENTIAL';
    }
    bytes=codec.encodeGltfBuffer(bytes,count,stride,mode);
    const check=new Uint8Array(a.length);
    decoder.decodeGltfBuffer(check,count,stride,bytes,mode,filter);
    if(filter==='EXPONENTIAL'){
      const values=new Float32Array(a.buffer,a.byteOffset,a.length/4);
      const decoded=new Float32Array(check.buffer);
      if(accessor.min){
        accessor.min.fill(Infinity);accessor.max.fill(-Infinity);
      }
      for(let i=0;i<decoded.length;i++){
        const d=decoded[i];
        if(!Number.isFinite(d))throw Error('Non-finite data in '+kind);
        if(kind==='POSITION'||kind==='delta')peak=Math.max(peak,Math.abs(d-values[i]));
        if(accessor.min){
          const col=i%accessor.min.length;
          if(d<accessor.min[col])accessor.min[col]=d;
          if(d>accessor.max[col])accessor.max[col]=d;
        }
      }
    }
    view.buffer=1;
    view.byteOffset=expanded;
    expanded+=(a.length+3)&~3;
    view.extensions={[ext]:{buffer:0,byteOffset:offset,byteLength:bytes.length,byteStride:stride,count,mode,filter}};
  }else view.byteOffset=offset;
  const padding=Buffer.alloc((-bytes.length)&3);
  parts.push(bytes,padding);
  offset+=bytes.length+padding.length;
}
if(peak>.00005)throw Error('Excessive deviation in rest or motion data '+peak);
doc.buffers=[{byteLength:offset},{byteLength:expanded,extensions:{[ext]:{fallback:true}}}];
doc.extensionsRequired.push(ext);
doc.extensionsUsed.push(ext);
const pack=Buffer.from(JSON.stringify(doc));
const header=Buffer.alloc(20);
const binaryHeader=Buffer.alloc(8);
const padding=Buffer.alloc((-pack.length)&3,32);
const total=28+pack.length+padding.length+offset;
header.write('glTF');header.writeUInt32LE(2,4);header.writeUInt32LE(total,8);
header.writeUInt32LE(pack.length+padding.length,12);header.write('JSON',16);
binaryHeader.writeUInt32LE(offset,0);binaryHeader.write('BIN\0',4);
mkdirSync(path.dirname(dst),{recursive:true});
writeFileSync(dst,Buffer.concat([header,pack,padding,binaryHeader,...parts]));
console.log('Local dressed character',glb.length,'to',total,'bytes, max component error',peak*1000,'mm');
