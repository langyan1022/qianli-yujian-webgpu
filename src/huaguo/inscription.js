import * as T from 'three/webgpu';
import { hewn } from '../world/river-craft.js';
import { noise,randomSource } from './survey.js';

import outlines from './seal-glyphs.json' with { type: 'json' };

// 开元小篆的字形以 (500,-380) 为中心，字高 760 单位。
// 只给洞内碑文使用，字形来源与许可随 public/assets/huaguo/seal 发布。
function sealLetter(g,letter,x,y,size){
  function cut(c,cy,scaleY){
    const path=new Path2D(outlines[c]);
    g.save();
    g.translate(x,y+cy*size);
    g.scale(size/624,size*scaleY/760);
    g.translate(-500,380);
    g.fill(path);
    g.stroke(path);
    g.restore();
  }
  g.strokeStyle=g.fillStyle;
  g.lineWidth=5;
  g.lineJoin='round';
  if(letter==='花'){
    cut('艸',-.335,.237);
    cut('化',.143,.654);
  }else cut(letter,0,.931);
}

export function writing(lines,{size=198,colour='#ecd195',regular=false,seal=false}={}){
  const n=Math.max(...lines.map(s=>s.length));
  const canvas=document.createElement('canvas');
  const w=canvas.width=Math.ceil(size*(lines.length*1.278+.57));
  const h=canvas.height=Math.ceil(size*(n*1.12+.63));
  const g=canvas.getContext('2d');
  g.textBaseline='middle';
  g.textAlign='center';
  g.font=(regular?'500 ':'')+size+'px '+(regular?'STKaiti, KaiTi, serif':'Brush, STKaiti, KaiTi, serif');
  // Reading order is vertical, right column first. The warm rim sits
  // under the cut rather than above it.
  const strokes=seal
    ? [['#bea47a',.016],['#1c1714',-.023],['#5c3e22',-.012],[colour,0]]
    : [['#a69574',.028],['#211811',-.028],[colour,0]];
  for(let j=0;j<lines.length;j++)for(let i=0;i<lines[j].length;i++){
    const x=w*.5+((lines.length-1)*.5-j)*size*1.278;
    const y=h*.5+(i-(lines[j].length-1)*.5)*size*1.12;
    for(const [ink,offset] of strokes){
      g.fillStyle=ink;
      if(seal)sealLetter(g,lines[j][i],x+offset*size*.41,y+offset*size,size);
      else g.fillText(lines[j][i],x+offset*size*.4,y+offset*size,size*1.172);
    }
  }
  const pixels=g.getImageData(0,0,w,h),data=pixels.data;
  const rand=randomSource(5916);
  for(let i=0;i<data.length;i+=4){
    if(!data[i+3])continue;
    const u=i/4%w,v=(i/4-u)/w;
    const dry=.843+noise(u*.124,v*.17)*.189+rand()*.151;
    data[i]*=dry;
    data[i+1]*=dry;
    data[i+2]*=dry;
    if(rand()<(seal?.016:.038))data[i+3]=0;
  }
  g.putImageData(pixels,0,0);
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=8;
  map.name='huaguo-'+lines.join('-');
  return map;
}

export function inscribe(root,lines,x,y,z,yaw,h,opts={}){
  if(typeof document==='undefined')return;
  const map=writing(lines,opts);
  const mat=new T.MeshStandardMaterial({map,alphaTest:.387,emissive:0xf8ba6a,emissiveMap:map,emissiveIntensity:.251,roughness:.828});
  const ink=new T.Mesh(new T.PlaneGeometry(h*map.image.width/map.image.height,h),mat);
  ink.position.set(x,y,z);
  ink.rotation.y=yaw;
  ink.name='huaguo-script-'+lines.join('-');
  ink.receiveShadow=true;
  root.add(ink);
  return ink;
}

export function stele(root,colliders,mat,{x,y,z,yaw=0,lines,height=3.48,tag='stele',seal=false}){
  const rows=Math.max(...lines.map(s=>s.length));
  const width=Math.max(height*.365,height*(lines.length*1.278+.57)/(rows*1.12+.63)*1.141);
  const group=new T.Group();
  group.position.set(x,y,z);
  group.rotation.y=yaw;
  group.name='huaguo-'+tag;
  root.add(group);
  const slab=(w,h,d,cy,pigment)=>{
    const geo=hewn(w,h,d,.085);
    const tone=new T.Color(pigment),col=[];
    for(let i=0;i<geo.attributes.position.count;i++)col.push(tone.r,tone.g,tone.b);
    geo.setAttribute('color',new T.Float32BufferAttribute(col,3));
    const block=new T.Mesh(geo,mat);
    block.name=group.name+'-granite';
    block.position.y=cy;
    block.castShadow=block.receiveShadow=true;
    group.add(block);
  };
  slab(width*1.272,.45,.987,.105,0x736c57);
  slab(width,.886*height,.518,.441*height+.259,0x4a4740);
  slab(width*1.135,.234,.688,height*.875+.281,0x575147);
  slab(width*.946,.13,.592,height*.875+.451,0x655c50);
  inscribe(group,lines,0,height*.446+.262,.262,0,.822*height,seal?{seal,size:320,colour:'#f2cf8c'}:{});
  const r=width*.635*Math.abs(Math.cos(yaw))+.494*Math.abs(Math.sin(yaw));
  const d=.494*Math.abs(Math.cos(yaw))+width*.635*Math.abs(Math.sin(yaw));
  colliders.push({type:'box',tag:'huaguo-'+tag,min:[x-r,y-.16,z-d],max:[x+r,y+height+.469,z+d]});
  return group;
}
