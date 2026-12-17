// Run from the game root with sharp on NODE_PATH. Input files are unmodified
// *_print.jpg downloads from CMA Open Access. See the accompanying asset credits.
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {sheetWidth,sheetHeight,works as hall} from '../src/bianliang/silk-prints.js';
import {pageW,pageH,catalogue} from '../src/bianliang/river-prints.js';
const sheets={
  liyuan:[sheetWidth,sheetHeight,hall],
  panlou:[pageW,pageH,Object.values(catalogue)],
};
const name=process.argv[3]??'liyuan';
if(!Object.hasOwn(sheets,name))throw Error('unknown sheet '+name);
const [width,height,works]=sheets[name];
const sharp=createRequire(import.meta.url)('sharp');
const source=process.argv[2];
if(!source)throw Error('usage: node tools/pack-liyuan.mjs <folder with print JPEGs> [liyuan|panlou]');
const layers=[];
for(const item of works){
  const {id,left,top,width:w,height:h}=item;
  const img=sharp(resolve(source,id+'_print.jpg'));
  const meta=await img.metadata();
  if(Math.abs(meta.width*h-meta.height*w)>.51*Math.max(meta.height,meta.width))throw Error('Unexpected scan format '+id);
  layers.push({left,top,input:await img.resize(w,h,{fit:'fill'}).png().toBuffer()});
}
const file='public/assets/surfaces/'+name+'-silk.webp';
const info=await sharp({create:{width,height,channels:3,background:'#927450'}})
  .composite(layers).webp({quality:92,effort:5,smartSubsample:true}).toFile(file);
console.log(file,info.width,info.height,info.size);
