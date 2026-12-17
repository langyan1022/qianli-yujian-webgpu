import * as T from 'three/webgpu';
import {createSeededRng} from './bianliang-static-merge.js';
import {cloth} from './shadow-booth.js';

const {PI,sin,cos}=Math;

// Paint the fixed dyed gauze once. Only the moving figures, rods and
// lamp fluctuation are updated during a performance.
function gauze(){
  if(typeof document==='undefined')return null;
  const w=2048,h=876;
  const c=document.createElement('canvas');
  c.width=w;c.height=h;
  const ctx=c.getContext('2d');
  const rng=createSeededRng(23253);
  const glow=ctx.createRadialGradient(w*.489,h*.571,h*.147,w*.5,h*.557,w*.557);
  glow.addColorStop(0,'#fff5c8');
  glow.addColorStop(.477,'#ffda90');
  glow.addColorStop(.833,'#df8f4a');
  glow.addColorStop(1,'#893819');
  ctx.fillStyle=glow;
  ctx.fillRect(0,0,w,h);
  ctx.fillStyle='#fff6d7';
  ctx.beginPath();
  ctx.arc(1423,192,93,0,PI*2);
  ctx.fill();
  const ink='#52251b';
  // Mist and ink hills are carried right through the silk weave.
  for(let i=0;i<3;i++){
    ctx.fillStyle=['#be684027','#94442c27','#733c2424'][i];
    ctx.beginPath();ctx.moveTo(0,h);
    let bump=0;
    for(let x=0;x<=w;x+=3){
      const a=x*.008+i*1.637;
      bump=bump*.882+(rng()-.5)*7;
      const y=453+i*71-65*sin(a)-47*cos(a*2.105)-71*cos(x*PI/1024)+bump;
      ctx.lineTo(x,y);
    }
    ctx.lineTo(w,h);ctx.closePath();ctx.fill();
  }
  ctx.strokeStyle='#90402052';
  for(let j=0;j<389;j++){
    const x=w*rng(),y=676+rng()*166;
    ctx.lineWidth=1+2*rng();ctx.beginPath();
    ctx.moveTo(x,y);ctx.lineTo(x+11+rng()*106,y);ctx.stroke();
  }
  for(let i=0;i<2;i++){
    ctx.save();
    if(i){ctx.translate(w,0);ctx.scale(-1,1);}
    for(let j=0;j<15;j++){
      const x=25+rng()*(i?305:247),y=h-97-rng()*434;
      const bend=83*rng()+35;
      ctx.strokeStyle=i?'#702719':'#572115';
      ctx.fillStyle=ctx.strokeStyle;
      ctx.lineWidth=rng()*4+2;
      ctx.beginPath();ctx.moveTo(x-bend,h);ctx.quadraticCurveTo(x-bend*.85,y+112,x,y);ctx.stroke();
      ctx.beginPath();ctx.ellipse(x+7,y-14,rng()*5+4,35,.508,0,PI*2);ctx.fill();
      for(let k=0;k<4;k++){
        const u=x-bend*.7,v=y+81+k*49;
        ctx.beginPath();ctx.moveTo(u,v+92);
        const edge=u+(k%2===0?1:-1)*(89+rng()*106);
        ctx.quadraticCurveTo(u+20,v-47,edge,v-85);
        ctx.quadraticCurveTo((edge+u)*.5,v-85,u,v+92);ctx.fill();
      }
    }
    ctx.restore();
  }
  ctx.lineWidth=4;ctx.strokeStyle=ink;
  ctx.fillStyle='#612518';
  for(let j=0;j<2;j++){
    const edge=j?816:0;
    ctx.fillRect(0,edge,w,60);
    ctx.fillStyle='#ffb75d';
    for(let x=0;x<w;x+=86){
      ctx.beginPath();
      for(let k=0;k<6;k++){
        const a=k*PI/3;
        ctx.ellipse(x+12*cos(a),edge+30+12*sin(a),11,3.6,a,0,PI*2);
      }
      ctx.fill();
      ctx.fillRect(x+38,edge+25,9,9);
    }
    ctx.fillStyle='#612518';
  }
  ctx.strokeRect(17,73,w-34,h-146);
  const im=ctx.getImageData(0,0,w,h),pixels=im.data;
  for(let y=0,n=0;y<h;y++)for(let x=0;x<w;x++,n+=4){
    const fibre=(rng()-.5)*13+(y%4===0?-5:0)+(x%3===0?-3:0);
    for(let k=0;k<3;k++)pixels[n+k]+=fibre;
  }
  ctx.putImageData(im,0,0);
  const texture=new T.CanvasTexture(c);
  texture.colorSpace=T.SRGBColorSpace;
  texture.anisotropy=4;
  return texture;
}

export function lanternScreen(parent){
  const {width,height,sill}=cloth;
  const lamp=new T.MeshBasicMaterial({map:gauze(),toneMapped:false});
  const screen=new T.Mesh(new T.PlaneGeometry(width-.084,height-.077),lamp);
  screen.name='washe-lit-paper';
  screen.position.set(0,sill+height*.5,.021);
  parent.add(screen);
  return t=>{
    const k=.936+.014*sin(t*7.421)+.031*sin(t*4.721);
    lamp.color.setRGB(k,k*.996,k*.989);
  };
}
