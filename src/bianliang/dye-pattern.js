import * as T from 'three/webgpu';

const {sin,cos,PI}=Math,tau=2*PI;
export const pigments=[0x244668,0x993925,0xd09b44,0x337272,0xb66253,0x593d56];
const over=['#466a82','#b1523a','#e1b564','#598b81','#d08a74','#81526c'];
const pale=['#e6d9b1','#edc47c','#934b29','#ecd698','#f4dbae','#e2b07c'];
const cell=384,height=1024;
const base=(i)=>'#'+pigments[i].toString(16);

function rosette(c,x,y,r,p,petals=8){
  c.save();c.translate(x,y);c.scale(r,r);
  c.strokeStyle=c.fillStyle=p;
  c.lineWidth=.045;
  for(let i=0;i<petals;i++){
    c.beginPath();c.moveTo(0,.161);
    c.bezierCurveTo(-.322,.433,-.361,.811,0,.969);
    c.bezierCurveTo(.361,.811,.322,.433,0,.161);
    c.stroke();
    c.beginPath();c.ellipse(0,.648,.068,.206,0,0,tau);c.fill();
    c.rotate(tau/petals);
  }
  c.beginPath();c.arc(0,0,.104,0,tau);c.fill();c.restore();
}

function band(c,p,y){
  c.save();c.translate(0,y);
  c.fillStyle=c.strokeStyle=p;
  for(const dy of [1,-1]){
    c.fillRect(0,dy*18,cell,2);
    c.fillRect(0,dy*22,cell,1);
  }
  c.lineWidth=2.25;c.beginPath();c.moveTo(0,12);
  for(let x=0;x<cell;x+=32){
    c.lineTo(x,-11);c.lineTo(x+24,-11);c.lineTo(x+24,4);
    c.lineTo(x+9,4);c.lineTo(x+9,-4);c.lineTo(x+17,-4);
    c.moveTo(x,12);c.lineTo(x+32,12);
  }
  c.stroke();c.restore();
}

function medallion(c,p){
  c.save();c.translate(192,686);
  rosette(c,0,0,61,p);
  c.strokeStyle=c.fillStyle=p;
  for(const r of [68,92,102,139,142]){
    c.lineWidth=r===92?3:1.7;
    c.beginPath();c.arc(0,0,r,0,tau);c.stroke();
  }
  for(let i=0;i<16;i++){
    rosette(c,0,121,15,p,i%2?5:7);
    c.beginPath();c.moveTo(-15,78);
    c.bezierCurveTo(-4,97,8,61,14,77);c.stroke();
    c.beginPath();c.arc(0,84,2,0,tau);c.fill();
    c.rotate(PI/8);
  }
  c.restore();
}

function batik(c,i){
  const p=pale[i],w=cell,h=height;
  const gradient=c.createLinearGradient(0,0,0,h);
  for(const [offset,tint] of [[0,base(i)],[.424,over[i]],[.74,base(i)],[.92,over[i]],[1,base(i)]])gradient.addColorStop(offset,tint);
  c.fillStyle=gradient;c.fillRect(0,0,w,h);
  c.fillStyle=p;c.globalAlpha=.75;
  for(const x of [19,26,w-20,w-29])c.fillRect(x,0,x===26||x===w-29?2.4:1,h);
  band(c,p,957);
  c.fillRect(0,985,w,5);c.fillRect(0,997,w,1);
  c.globalAlpha=i===4?.154:.376;
  for(let y=64,j=0;y<921;y+=63,j++){
    for(let x=66+j%2*42;x<340;x+=84){
      if(i%3===0&&Math.hypot(x-192,y-686)<171)continue;
      if(i===1||i===2||i===5){
        const r=i===1?30:16;
        c.lineWidth=1.8;c.strokeStyle=p;
        c.beginPath();c.moveTo(x-r,y);c.lineTo(x,y+r);c.lineTo(x+r,y);c.lineTo(x,y-r);
        c.closePath();c.stroke();
        if(i===1||i===5)rosette(c,x,y,r*.596,p,4);
      }else rosette(c,x,y,i===4?11:19,p,6);
    }
  }
  c.globalAlpha=.824;
  if(i%3===0)medallion(c,p);
  else if(i===1||i===5){
    band(c,p,831);
    for(let x=64;x<360;x+=64)rosette(c,x,891,27,p,8);
  }
  c.globalAlpha=.075;
  for(let j=0;j<h;j+=2){
    c.fillStyle=sin(.194*j)>.1?'#f7ebbf':'#290d07';
    c.fillRect(0,j,w,1);
  }
  c.globalAlpha=.062;
  for(let j=0;j<w;j+=2){
    c.fillStyle=cos(1.576*j)>.1?'#fff8d9':'#2c1c0b';
    c.fillRect(j,0,1,h);
  }
}

// The same selvedge fits the long hanging face and the shorter return.
// A small inset keeps adjacent colours out of oblique mip samples.
export function fabricUV(array,dye,x,y){
  array.push((dye%3+(10+(cell-20)*x)/cell)/3,1-(Math.floor(dye/3)+(9+(height-18)*y)/height)/2);
}

export function makeBoltAtlas(){
  if(typeof document==='undefined')return null;
  const cloth=document.createElement('canvas');
  cloth.width=cell*3;cloth.height=height*2;
  const c=cloth.getContext('2d');
  for(let i=0;i<6;i++){
    c.save();c.translate(i%3*cell,Math.floor(i/3)*height);
    c.beginPath();c.rect(0,0,cell,height);c.clip();
    batik(c,i);c.restore();
  }
  const map=new T.CanvasTexture(cloth);
  map.name='dyer-resist-and-twill';
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
  return map;
}
