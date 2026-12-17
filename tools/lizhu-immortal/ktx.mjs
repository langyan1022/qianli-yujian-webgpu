// Wrap native BC7 levels with the same ktx-parse as Three's loader.
// The 8K garment ships Zstd-compressed. The optional side length selects
// raw, directly uploadable BC7 for the much smaller tiled materials.
// DFD layout follows https://registry.khronos.org/KTX/specs/2.0/ktxspec.v2.html
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import * as ktx from '../../vendor/three-r188-dev/examples/jsm/libs/ktx-parse.module.js';

const [, ,directory,out,kind,rawSide,hash,rawHeight]=process.argv;
const c=ktx.createDefaultContainer(),colour=kind==='pigment';
const side=Number(rawSide||8192);
assert.ok(side>=4 && side%4===0);
const height=Number(rawHeight||side);
assert.ok(height>=4 && height%4===0);
c.pixelWidth=side;
c.pixelHeight=height;
if(hash)c.keyValue.qianliSource=new Uint8Array(Buffer.from(hash,'hex'));
c.levelCount=Math.floor(Math.log2(Math.max(side,height)))+1;
c.vkFormat=colour?ktx.VK_FORMAT_BC7_SRGB_BLOCK:ktx.VK_FORMAT_BC7_UNORM_BLOCK;
c.supercompressionScheme=rawSide ? ktx.KHR_SUPERCOMPRESSION_NONE : ktx.KHR_SUPERCOMPRESSION_ZSTD;
const d=c.dataFormatDescriptor[0];
d.colorModel=134; // KHR_DF_MODEL_BC7
d.colorPrimaries=colour?ktx.KHR_DF_PRIMARIES_BT709:ktx.KHR_DF_PRIMARIES_UNSPECIFIED;
d.transferFunction=colour?ktx.KHR_DF_TRANSFER_SRGB:ktx.KHR_DF_TRANSFER_LINEAR;
d.texelBlockDimension=[3,3,0,0];
d.bytesPlane[0]=16;
d.samples=[{bitOffset:0,bitLength:127,channelType:0,samplePosition:[0,0,0,0],sampleLower:0,sampleUpper:0xffffffff}];
for(let i=0;i<c.levelCount;i++){
  const levelData=readFileSync(join(directory,i+'.bin'));
  const blocks=n=>Math.max(1,Math.ceil((n>>i)/4));
  const size=16*blocks(side)*blocks(height);
  if(rawSide)assert.equal(levelData.length,size);
  c.levels.push({levelData,uncompressedByteLength:size});
}
const encoded=ktx.write(c);
const decoded=ktx.read(encoded);
assert.equal(decoded.levels.length,c.levelCount);
assert.equal(decoded.pixelWidth,side);
assert.equal(decoded.pixelHeight,height);
if(hash)assert.equal(Buffer.from(decoded.keyValue.qianliSource).toString('hex'),hash);
assert.equal(decoded.supercompressionScheme,rawSide?0:2);
for(const [i,level] of decoded.levels.entries())assert.equal(level.uncompressedByteLength,c.levels[i].uncompressedByteLength);
writeFileSync(out,encoded);
console.log(out,encoded.length);
