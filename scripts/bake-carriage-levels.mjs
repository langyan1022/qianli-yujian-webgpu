// Reuse the authored vertex streams and wheel masks. Bake the extra
// index ranges offline so changing a view never runs the simplifier.
import {MeshoptSimplifier} from 'three/addons/libs/meshopt_simplifier.module.js';
import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import path from 'node:path';

const root='public/assets/carriages';
const manifestFile=path.join(root,'manifest.json');
const manifest=JSON.parse(readFileSync(manifestFile,'utf8'));
const parts=[];
let offset=0;
await MeshoptSimplifier.ready;
for (const [id,cfg] of Object.entries(manifest.carriages)) {
  const bytes=readFileSync(path.join('public',cfg.url));
  const end=20+bytes.readUInt32LE(12);
  const gltf=JSON.parse(bytes.subarray(20,end).toString('utf8'));
  const primitive=gltf.meshes[0].primitives[0];
  function read(index) {
    const a=gltf.accessors[index],v=gltf.bufferViews[a.bufferView];
    assert.ok(!v.byteStride && !v.buffer && a.count>0);
    const Type={5123:Uint16Array,5125:Uint32Array,5126:Float32Array}[a.componentType];
    return new Type(bytes.buffer,bytes.byteOffset+end+8+(v.byteOffset||0)+(a.byteOffset||0),
      a.count*({SCALAR:1,VEC2:2,VEC3:3}[a.type]));
  }
  const {POSITION,NORMAL,TEXCOORD_0,COLOR_0,_WHEEL}=primitive.attributes;
  const xyz=read(POSITION),normal=read(NORMAL),uv=read(TEXCOORD_0);
  const rgb=read(COLOR_0),wheel=read(_WHEEL),src=read(primitive.indices);
  const count=xyz.length/3;
  assert.ok(count<65535 && xyz.length===normal.length && uv.length===count*2);
  const data=new Float32Array(count*8);
  for (let i=0;i<count;i++) {
    for(let j=0;j<3;j++) {
      data[i*8+j]=normal[i*3+j];
      data[i*8+5+j]=rgb[i*3+j];
    }
    data[8*i+3]=uv[2*i];data[8*i+4]=uv[2*i+1];
  }
  const groups=[[],[]];
  for (let i=0;i<src.length;i+=3) {
    const a=src[i],b=src[i+1],c=src[i+2];
    assert.ok(wheel[a]===wheel[b] && wheel[b]===wheel[c]);
    groups[wheel[a]>.5?1:0].push(a,b,c);
  }
  const weights=[.005,.005,.005,.014,.014,.02,.02,.02];
  const ratios=[];
  cfg.distanceRanges=[[.28,.018],[.096,.046]].map(([ratio,error])=>{
    const first=offset;
    let worst=0;
    for(const group of groups) {
      const [indices,err]=MeshoptSimplifier.simplifyWithAttributes(
        Uint32Array.from(group),xyz,3,data,8,weights,null,
        Math.floor(group.length*ratio/3)*3,error,
        ['Permissive','Sparse','ErrorAbsolute','Prune']);
      assert.ok(indices.length>0);
      worst=Math.max(err,worst);
      parts.push(Buffer.from(Uint16Array.from(indices).buffer));
      offset+=indices.length;
    }
    ratios.push([Math.round((offset-first)/3),(worst*1000).toFixed(2)+' mm']);
    return [first,offset-first];
  });
  console.log(id,src.length/3,ratios);
}
manifest.distanceUrl='./assets/carriages/distance.bin';
if(process.argv.includes('--check')){
  assert.deepEqual(manifest,JSON.parse(readFileSync(manifestFile,'utf8')));
  assert.ok(readFileSync(path.join(root,'distance.bin')).equals(Buffer.concat(parts)));
}else{
  writeFileSync(path.join(root,'distance.bin'),Buffer.concat(parts));
  writeFileSync(manifestFile,JSON.stringify(manifest,null,2)+'\n','utf8');
}
