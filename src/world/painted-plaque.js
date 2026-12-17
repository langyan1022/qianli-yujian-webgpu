import * as THREE from 'three/webgpu';
import { attribute, mix, texture, uv, vec2, vec3 } from 'three/tsl';
import { SongStandardNodeMaterial } from '../tsl/material-base.js';
import { plaqueGlyphs } from '../plaque.js';

// All shops use the same two timber finishes, gilt border and vertical
// gold gradient. Store those once, keeping each inscription at full size.
let finishes;
function boardFinishes(){
  if(finishes)return finishes;
  const canvas=document.createElement('canvas');
  canvas.width=768;
  canvas.height=3*192;
  const ctx=canvas.getContext('2d');
  const gild=ctx.createLinearGradient(0,18,0,170);
  gild.addColorStop(0,'#e6c175');
  gild.addColorStop(.38,'#ffe8ae');
  gild.addColorStop(.85,'#e0bb74');
  gild.addColorStop(1,'#b87b44');
  ctx.fillStyle=gild;
  ctx.fillRect(0,0,768,192);
  for(let i=0;i<2;i++){
    ctx.save();
    ctx.translate(0,(2-i)*192);
    ctx.fillStyle=i%2?'#223834':'#302724';
    ctx.fillRect(0,0,768,192);
    for(let k=0;k<171;k++) {
      ctx.fillStyle=k%3?'rgba(3,2,0,.1)':'rgba(164,103,51,.09)';
      ctx.fillRect(338+343*Math.sin(k*4),k+7,133+272*Math.cos(k),1);
    }
    for(const b of [8,15]){
      ctx.strokeStyle='#cda260';
      ctx.lineWidth=b===8?4:2;
      ctx.strokeRect(b,b,768-2*b,192-2*b);
    }
    ctx.restore();
  }
  finishes=new THREE.CanvasTexture(canvas);
  finishes.name='plaque-wood-and-gilding';
  finishes.colorSpace=THREE.SRGBColorSpace;
  finishes.anisotropy=4;
  return finishes;
}

// Rasterise one strip at a time. The GPU and CPU retain one coverage byte
// per pixel, without a second full RGBA canvas for every market district.
function letterMask(labels,columns,rows,slot,prefix){
  const canvas=document.createElement('canvas');
  const width=canvas.width=slot*columns,height=canvas.height=slot/4;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  const coverage=new Uint8Array(width*height*rows);
  ctx.scale(slot/768,slot/768);
  ctx.textAlign='center';
  ctx.textBaseline='middle';
  ctx.font='bold 146px "STKaiti","KaiTi","FangSong",serif';
  for(let row=0;row<rows;row++){
    ctx.clearRect(0,0,768*columns,192);
    for(let col=0;col<columns;col++){
      const label=labels[row*columns+col];
      if(!label)continue;
      const letters=plaqueGlyphs(label);
      ctx.save();
      ctx.translate(col*768,0);
      ctx.beginPath();
      ctx.rect(0,0,768,192);
      ctx.clip();
      letters.forEach((letter,j)=>{
        const x=384+(j-(letters.length-1)*.5)*Math.min(197,678/letters.length);
        ctx.fillText(letter,x,101);
      });
      ctx.restore();
    }
    const rgba=ctx.getImageData(0,0,width,height).data;
    // DataTexture has no implicit vertical flip. Keep UV orientation
    // identical to the two painted wooden tiles above.
    for(let y=0;y<height;y++){
      const from=y*width*4+3,to=((rows-row)*height-y-1)*width;
      for(let x=0;x<width;x++)coverage[to+x]=rgba[from+x*4];
    }
  }
  const map=new THREE.DataTexture(coverage,width,height*rows,THREE.RedFormat);
  map.name=prefix+'-inscriptions';
  map.generateMipmaps=true;
  map.minFilter=THREE.LinearMipmapLinearFilter;
  map.magFilter=THREE.LinearFilter;
  map.anisotropy=4;
  map.needsUpdate=true;
  return map;
}

// The board turns around for the other entrance. Neither face mirrors text.
export function paintedSigns(names,indices,width,height,light,prefix) {
  if(typeof document==='undefined'||!names.length)return;
  const labels=[...new Set(names)];
  const lookup=new Map(labels.map((label,i)=>[label,i]));
  const columns=Math.max(1,Math.ceil(Math.sqrt(labels.length/4)));
  const rows=Math.ceil(labels.length/columns);
  const slot=names.length>32?512:768;
  const mask=letterMask(labels,columns,rows,slot,prefix);
  const style=boardFinishes();
  const material=new SongStandardNodeMaterial({roughness:.64});
  const origin=attribute('nameSlot','vec3');
  const local=uv().mul(vec2(.996,.984)).add(vec2(.002,.008));
  const coord=local.add(origin.xy),grid=vec2(columns,rows);
  const wood=texture(style,vec2(local.x,local.y.add(origin.z).div(3))).rgb;
  const gold=texture(style,vec2(local.x,local.y.add(2).div(3))).rgb;
  const letters=texture(mask,coord.div(grid)).r;
  const shadow=texture(mask,coord.add(vec2(-3/768,4/192)).div(grid)).r;
  material.colorNode=mix(mix(wood,vec3(.00518,.00402,.00243),shadow),gold,letters);
  material.name=prefix+'-lettering';
  light?.light(material,{shade:.11,spill:1.34});
  const geometry=new THREE.PlaneGeometry(width,height);
  const slots=new Float32Array(indices.length*3);
  indices.forEach((id,i)=>{
    const index=id%names.length,k=lookup.get(names[index]);
    slots[i*3]=k%columns;
    slots[i*3+1]=rows-1-Math.floor(k/columns);
    slots[i*3+2]=index%2;
  });
  geometry.setAttribute('nameSlot',new THREE.InstancedBufferAttribute(slots,3));
  return {name:prefix+'-sign',geometry,material,matrices:[]};
}
