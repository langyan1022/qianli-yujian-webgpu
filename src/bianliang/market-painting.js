import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { plaqueGlyphs } from '../plaque.js';

// Paint the rear screen and front tablet onto a single sheet, in separate
// regions so the sign can keep a crisp, right-to-left inscription.
function paint(ctx){
  let seed=187;
  const random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
  function wash(top,bottom,h){
    const g=ctx.createLinearGradient(0,0,0,h);
    g.addColorStop(0,top);g.addColorStop(1,bottom);
    return g;
  }
  ctx.fillStyle=wash('#ac8d65','#e9d6a4',575);
  ctx.fillRect(0,0,1536,776);
  ctx.fillStyle='#ae4630';
  ctx.beginPath();
  ctx.arc(959,203,92,0,Math.PI*2);
  ctx.fill();
  function ridge(line,color,base){
    const points=[];
    function breakUp(a,b){
      if(b[0]-a[0]<3){points.push(b);return;}
      const d=b[0]-a[0],u=.37+random()*.261;
      const middle=[a[0]+d*u,(b[1]-a[1])*u+a[1]+d*(random()-.48)*.309];
      breakUp(a,middle);breakUp(middle,b);
    }
    for(let i=1;i<line.length;i++)breakUp(line[i-1],line[i]);
    ctx.beginPath();ctx.moveTo(-8,base+24);
    for(const [x,y] of points)ctx.lineTo(x,y);
    ctx.lineTo(1544,base+24);ctx.closePath();
    ctx.fillStyle=wash(color,'#d9c091',base);
    ctx.fill();
    ctx.save();ctx.clip();
    for(const [x,y] of points){
      ctx.fillStyle=color;
      ctx.globalAlpha=.06+random()*.214;
      for(let i=0;i<8;i++)ctx.fillRect(x+i*1.75,y+i*6,random()*6,random()*57);
    }
    ctx.restore();
  }
  ridge([[-8,352],[154,145],[244,282],[315,224],[398,344],[559,211],[612,248],[751,113],[793,226],[861,249],[984,405],[1132,271],[1411,130],[1546,160]],'#39695f',514);
  ridge([[-8,156],[168,248],[228,218],[310,372],[396,315],[454,368],[493,322],[623,467],[790,346],[838,382],[966,407],[1140,314],[1180,240],[1251,207],[1336,352],[1544,278]],'#114944',582);
  ctx.fillStyle=wash('#d5c294','#85a089',768);
  ctx.fillRect(0,580,1536,196);
  for(let j=0;j<260;j++){
    ctx.fillStyle=j%3===0?'#62786799':'#dcd09e';
    ctx.fillRect(random()*1536,580+random()*187,random()*97,random()*4);
  }
  ridge([[-8,241],[195,359],[252,411],[332,433],[375,488],[503,545],[567,542],[643,608]],'#003933',634);
  ridge([[962,626],[1054,551],[1111,566],[1228,424],[1293,482],[1321,424],[1427,362],[1549,318]],'#083932',655);
  ctx.strokeStyle='#25372e';
  for(let i=0;i<9;i++){
    const x=743+random()*260,y=230+random()*117,w=13+random()*17;
    ctx.lineWidth=1+w*.113;
    ctx.beginPath();ctx.moveTo(x-w,y-w*.34);
    ctx.quadraticCurveTo(x-w*.2,y-w*.41,x,y);
    ctx.quadraticCurveTo(x+w*.35,y-w*.69,x+w,y-w*.33);
    ctx.stroke();
  }
  ctx.fillStyle='#433324';
  ctx.beginPath();ctx.moveTo(596,626);ctx.quadraticCurveTo(669,647,741,627);
  ctx.lineTo(715,649);ctx.lineTo(619,649);ctx.fill();
  ctx.fillRect(663,445,5,193);
  ctx.fillStyle='#f1d997';
  ctx.beginPath();ctx.moveTo(652,466);ctx.quadraticCurveTo(608,545,613,588);
  ctx.lineTo(657,591);ctx.closePath();ctx.fill();
  for(let i=0;i<30000;i++){
    ctx.fillStyle=i%2?'#53372718':'#e6daba13';
    ctx.fillRect(random()*1536,random()*775,1+random()*2,1+random()*3);
  }
  ctx.fillStyle='#1f261f';ctx.fillRect(0,776,1536,248);
  ctx.fillStyle='#e7bf76';
  ctx.font='bold 184px STKaiti, KaiTi, SimSun, serif';
  ctx.textAlign='center';ctx.textBaseline='middle';
  for(const [i,glyph] of plaqueGlyphs('汴水清音').entries()){
    ctx.fillText(glyph,112+180*i,910,169);
  }
}

export function stagePainting(){
  if(typeof document==='undefined')return;
  const c=document.createElement('canvas');
  c.width=1536;c.height=1024;
  const ctx=c.getContext('2d');
  if(!ctx)return;
  paint(ctx);
  const map=new THREE.CanvasTexture(c);
  map.colorSpace=THREE.SRGBColorSpace;
  map.anisotropy=4;
  const mat=new THREE.MeshStandardMaterial({map,emissiveMap:map,emissive:0xffffff,emissiveIntensity:.168,roughness:.91});
  function plane(x,y,z,w,h,u,v,du,dv){
    const g=new THREE.PlaneGeometry(w,h);
    g.translate(x,y,z);
    const tex=g.attributes.uv;
    for(let k=0;k<tex.count;k++)tex.setXY(k,(u+du*tex.getX(k))/c.width,1-(v+dv*(1-tex.getY(k)))/c.height);
    return g;
  }
  const geometry=mergeGeometries([
    plane(0,3.587,-13.393,5.626,2.774,6,4,1524,762),
    plane(0,5.576,-7.397,2.657,.782,6,788,752,227),
  ]);
  return {geometry,mat};
}
