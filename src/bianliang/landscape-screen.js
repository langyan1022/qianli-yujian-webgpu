import * as T from 'three/webgpu';
import {SongStandardNodeMaterial} from '../tsl/material-base.js';
import {signs,ink,gum,brass,PAINT,METAL,CLOTH} from '../world/landmark-joinery.js';

const {cos,sin}=Math;
const silk=0xb09258,dark=0x421e16;

// One resident 8000 × 320 handscroll. Give each folding screen a
// different uninterrupted span of the painting, including the folds.
export function scrollSilk(light){
  let material;
  return ()=>{
    if(!material){
      material=new SongStandardNodeMaterial({color:0xf3e9d2,roughness:.847});
      material.name='palace-screen-silk';
      if(typeof document!=='undefined'){
        const map=new T.TextureLoader().load('/assets/painting.jpg');
        map.colorSpace=T.SRGBColorSpace;
        map.anisotropy=8;
        material.map=map;
      }
      light?.light(material,{shade:.152,spill:1.38});
    }
    return material;
  };
}

export function foldingScreen(m,cx,y,z,panels,h,seed){
  const {box}=m,pos=[],tex=[],indices=[];
  const pitch=.933,fold=.194,width=pitch/cos(fold),imageW=width-.149,imageH=h-.692;
  const dz=pitch*Math.tan(fold);
  const strip=panels*width/(imageH*25);
  const start=(.036+.919*seed)*(1-strip);
  const edge=-panels*.5*pitch;
  for(let i=0;i<panels;i++){
    const x=cx+edge+pitch*(i+.5);
    const yaw=i%2?fold:-fold;
    m.frame(x,y,z,yaw);
    box(0x795126,0,h*.5+.129,0,width,h-.263,.117);
    box(silk,0,h*.5+.179,.068,width-.059,h-.423,.047,CLOTH);
    for(const s of signs){
      box(dark,0,h*.5+.119+(h-.266)*s*.5,0,width+.066,.119,.18);
      box(ink,s*width*.5,h*.5+.031,0,.069,h+.067,.171);
      box(brass,s*(imageW*.5+.008),h*.5+.179,.097,.021,imageH+.039,.019,METAL);
      box(brass,0,h*.5+.179+s*(imageH*.5+.01),.097,imageW+.056,.022,.021,METAL);
      box(gum,0,h*.5+.143+s*(h*.5-.089),0,width+.038,.056,.179);
      box(0x863b24,s*width*.5,.187,0,.083,.236,.21,PAINT);
    }
    box(ink,0,.071,0,width+.021,.126,.221);
    if(i===0||i===panels-1||i%3===1){
      box(gum,0,.051,0,.213,.112,.932);
      for(const s of signs)box(dark,0,.127,.339*s,.17,.113,.173);
    }
    const offset=i*4;
    for(let b=0;b<2;b++)for(let a=0;a<2;a++){
      const u=(a-.5)*imageW;
      pos.push(x+cos(yaw)*u+sin(yaw)*.113,y+h*.5+.179+(b-.5)*imageH,
        z-sin(yaw)*u+cos(yaw)*.113);
      tex.push(start+strip*(i+a)/panels,.026+b*.948);
    }
    indices.push(offset,offset+1,offset+2,offset+2,offset+1,offset+3);
  }
  m.reset();
  m.solid(cx,y,z,panels*pitch+.071,h+.043,dz+.282,'screen');
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(tex,2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return (entry,paint)=>{
    const leaf=new T.Mesh(geo,paint());
    leaf.name='palace-landscape-screen';
    leaf.receiveShadow=true;
    entry.add(leaf);
  };
}
