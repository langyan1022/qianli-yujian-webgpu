// Run after the local fitting pass. Work on copies of the index buffers,
// leaving the source vertex positions, panel boundaries and UVs untouched.
import {readFileSync,writeFileSync} from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';

const dir=process.argv[2];
if(!dir)throw Error('Usage: node tools/tinglan/reduce.mjs <fitting directory> [meshoptimizer module root]');
const resolve=createRequire(path.resolve(process.argv[3]||'.','package.json'));
const {MeshoptSimplifier:s}=await import(pathToFileURL(resolve.resolve('meshoptimizer')));
await s.ready;
let before=0,after=0;
const rows=readFileSync(path.join(dir,'fitting.txt'),'utf8').trim().split(/\r?\n/);
const panels=rows.find(row=>/Stitches=T_(Peach|Bamboo|IndigoReed|SnowSilk)_K/.test(row))?.split(' ')[1];
const footwear=rows.find(row=>row.includes('Stitches=T_Polymer_K'))?.split(' ')[1];
if(!panels||!footwear)throw Error('Incomplete fitting');
for(const row of rows){
  const [name,part,slot,nv,ni,shader]=row.split(' ');
  if(part===rows[0].split(' ')[1])continue;
  const bytes=readFileSync(path.join(dir,name+'.bin'));
  const vertices=new Float32Array(bytes.buffer,bytes.byteOffset+8,+nv*9);
  const indices=new Uint32Array(bytes.buffer,bytes.byteOffset+8+nv*36,+ni);
  const shoe=part===footwear,jewel=part!==panels&&!shoe,wire=shader==='M_Detail';
  const factor=jewel||shoe?.245:wire?.447:.753;
  const target=Math.floor(indices.length*factor/3)*3;
  const flags=['ErrorAbsolute','Permissive','PreserveFolds'];
  if(!wire&&!jewel&&!shoe)flags.push('LockBorder');
  const dst=+ni<4000||+slot===4&&jewel?indices:s.simplifyWithAttributes(indices,
    vertices,9,vertices,9,wire||jewel||shoe?[0,0,0,.010,.010,.010]:[0,0,0,.048,.048,.048,.24,.24],
    null,target,jewel?.035:shoe?.066:wire?.051:.093,flags)[0];
  before+=indices.length/3;after+=dst.length/3;
  writeFileSync(path.join(dir,name+'.faces'),new Uint8Array(dst.buffer,dst.byteOffset,dst.byteLength));
}
console.log(before,'triangles to',after);
