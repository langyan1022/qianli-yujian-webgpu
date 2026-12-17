// Sample coincident UV splits on the fitted HD head. The original model,
// normals, skin weights, textures and animation data stay byte-identical.
// Run with node tools/hero-skin-joins.mjs (sharp is an offline dependency).
import {readFileSync,writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {Color,SRGBColorSpace} from 'three/webgpu';
const sharp=createRequire(import.meta.url)('sharp');

const src=new URL('../public/assets/hero-lixiaoyao-hd.glb',import.meta.url);
const dest=new URL('../public/assets/hero-skin-joins.bin',import.meta.url);
const bin=readFileSync(src);
const size=bin.readUInt32LE(12);
const doc=JSON.parse(bin.subarray(20,20+size).toString('utf8'));
const primitive=doc.meshes[0].primitives[0];
function floats(key,width){
  const a=doc.accessors[primitive.attributes[key]],b=doc.bufferViews[a.bufferView];
  if(a.componentType!==5126||b.byteStride||a.sparse)throw new Error('Unexpected hero attribute '+key);
  return new Float32Array(bin.buffer,bin.byteOffset+28+size+(b.byteOffset||0)+(a.byteOffset||0),a.count*width);
}

const p=floats('POSITION',3),uv=floats('TEXCOORD_0',2);
const maps=doc.materials[primitive.material].pbrMetallicRoughness;
async function pixels(tex){
  const view=doc.bufferViews[doc.images[doc.textures[tex.index].source].bufferView];
  const start=28+size+view.byteOffset;
  const {data,info}=await sharp(bin.subarray(start,start+view.byteLength)).removeAlpha().raw().toBuffer({resolveWithObject:true});
  if(info.channels!==3)throw new Error('Unexpected texture format');
  return {data,width:info.width,height:info.height};
}
const base=await pixels(maps.baseColorTexture);
const finish=await pixels(maps.metallicRoughnessTexture);

// Estimate the inward displacement in texels separately on either side of each cut.
const order=doc.accessors[primitive.indices], span=doc.bufferViews[order.bufferView];
if(order.componentType!==5125||span.byteStride||order.sparse)throw new Error('Unexpected hero faces');
const faces=new Uint32Array(bin.buffer,bin.byteOffset+28+size+(span.byteOffset||0)+(order.byteOffset||0),order.count);
const shift=new Float32Array(uv.length);
for(let j=0;j<faces.length;j+=3){
  const a=faces[j],b=faces[j+1],c=faces[j+2];
  const u=(uv[2*a]+uv[2*b]+uv[2*c])/3;
  const v=(uv[2*a+1]+uv[2*b+1]+uv[2*c+1])/3;
  for(let k=0;k<3;++k){
    const i=faces[j+k];
    shift[2*i]+=(u-uv[2*i])*finish.width;
    shift[2*i+1]+=(v-uv[2*i+1])*finish.height;
  }
}

const groups=new Map();
const facial=(x,y,z)=>Math.abs(x)<=.073&&y>=1.412&&y<=1.682&&z>=(y>1.49?.074:.032);
const hair=(x,y,z)=>Math.abs(x)<.143&&z>-.105&&(y>1.65||(y>1.54&&z<.075));
for(let i=0;i<p.length/3;i++){
  const x=p[3*i],y=p[3*i+1],z=p[3*i+2];
  if(!facial(x,y,z)&&!hair(x,y,z))continue;
  const key=[x,y,z].join(',');
  if(!groups.has(key))groups.set(key,[]);
  groups.get(key).push(i);
}

function sample(i,{data,width,height},inset=0){
  const dx=shift[2*i],dy=shift[2*i+1];
  const step=Math.min(.62,inset/(Math.hypot(dx,dy)||1));
  const u=uv[2*i]*width-.5+step*dx,v=uv[2*i+1]*height-.5+step*dy;
  const x=Math.floor(u),y=Math.floor(v);
  if(x<0||y<0||x>=width-1||y>=height-1)throw new Error('Sample outside atlas');
  const fx=u-x,fy=v-y,k=x+y*width;
  return [0,1,2].map(c=>{
    const at=j=>data[3*j+c];
    return (1-fy)*((1-fx)*at(k)+fx*at(k+1))+fy*((1-fx)*at(k+width)+fx*at(k+width+1));
  });
}

const records=[];
for(const ids of groups.values()){
  if(ids.length<2)continue;
  const at=3*ids[0],x=p[at],y=p[at+1],z=p[at+2];
  if(hair(x,y,z)){
    // The roughness atlas has less padding than the colour atlas. Read
    // inward on both sides of the split, without moving UVs or tangents.
    const samples=ids.map(i=>sample(i,finish,1.78));
    const [r,m]=[1,2].map(c=>Math.round(samples.reduce((s,t)=>s+t[c],0)/ids.length));
    // At the crown both sides can hit the same metallic border. Match the
    // neighbouring matte locks, leaving the lower hair ornaments alone.
    const rm=y>1.65?[Math.max(r,172),Math.min(m,7),0,0]:[r,m,0,0];
    for(const i of ids)records.push([i,rm]);
  }
  const colors=ids.map(i=>sample(i,base,facial(x,y,z)?0:3.56));
  const swatch=[0,1,2].map(k=>colors.reduce((sum,c)=>sum+c[k],0)/(255*ids.length));
  const rgb=swatch.map(c=>Math.round(255*new Color().setRGB(c,c,c,SRGBColorSpace).r));
  if(!rgb.every(Number.isFinite))throw new Error('Invalid skin sample');
  for(const i of ids)records.push([i,[...rgb,255]]);
}

const bytes=Buffer.alloc(8+records.length*8);
bytes.write('QLS2',0);
bytes.writeUInt32LE(p.length/3,4);
records.forEach(([id,values],i)=>{
  bytes.writeUInt32LE(id,8+i*8);
  bytes.set(values,12+i*8);
});
writeFileSync(dest,bytes);
console.log(records.length,'head seam samples,',bytes.byteLength,'bytes');
