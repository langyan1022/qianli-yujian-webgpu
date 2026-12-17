import * as T from 'three/webgpu';
import {SongStandardNodeMaterial} from '../tsl/material-base.js';

const {PI,sin,cos}=Math;
const gold='#d2a964',dark='#3b2821',paper='#dcc599',rose='#a8432d',blue='#284543';
const tau=PI*2;

// A circular woven field with lotus palmettes, scrolling stems and a
// repeated key fret. The centre of the cloth is continuous under turns.
function pattern(jade){
  const cloth=document.createElement('canvas'),c=cloth.getContext('2d');
  cloth.width=cloth.height=1024;
  const base=jade?'#23524d':'#822823',leaf=jade?'#973829':'#3c6254';
  c.translate(512,512);
  c.lineCap='round';
  function disk(r,col,x=0,y=0){
    c.beginPath();c.arc(x,y,r,0,tau);c.fillStyle=col;c.fill();
  }
  function ring(n,fn,offset=0){
    for(let i=0;i<n;i++){
      c.save();
      c.rotate((i+offset)*tau/n);
      fn(i);
      c.restore();
    }
  }
  function flower(x,y,r,color,n=8){
    c.save();c.translate(x,y);c.scale(r,r);
    ring(n,i=>{
      c.beginPath();c.moveTo(0,.1);
      c.bezierCurveTo(-.46,.54,-.27,.83,0,.996);
      c.bezierCurveTo(.27,.83,.46,.54,0,.1);
      c.fillStyle=i%2?color:paper;c.fill();
      c.lineWidth=.043;c.strokeStyle=dark;c.stroke();
      c.beginPath();c.moveTo(0,.31);c.lineTo(.024,.65);
      c.strokeStyle=base;c.stroke();
    });
    disk(.314,base);disk(.218,gold);disk(.123,leaf);
    c.restore();
  }
  function curl(x,y,r,flip){
    c.save();c.translate(x,y);c.scale(flip*r,r);
    c.beginPath();c.moveTo(0,-.97);
    c.bezierCurveTo(-.94,-.914,-.976,.31,-.096,.375);
    c.bezierCurveTo(.59,.426,.501,-.48,.062,-.476);
    c.bezierCurveTo(-.304,-.469,-.304,-.048,0,-.11);
    c.lineWidth=.069;c.strokeStyle=gold;c.stroke();
    disk(.095,paper,0,-.11);
    c.restore();
  }
  for(const [r,col] of [[740,dark],[503,gold],[496,base],[486,gold],[481,blue],[447,gold],
    [442,dark],[434,leaf],[379,dark],[374,paper],[368,base],[350,blue],[347,base],
    [245,blue],[236,gold],[231,base],[212,leaf],[206,dark],[201,base],[127,gold],
    [116,blue],[91,dark],[87,leaf]])disk(r,col);
  ring(72,i=>{
    c.beginPath();
    c.moveTo(-21,474);c.lineTo(14,474);c.lineTo(14,454);c.lineTo(-12,454);
    c.lineTo(-12,465);c.lineTo(4,465);
    c.strokeStyle=i%2?gold:paper;c.lineWidth=4.7;c.lineJoin='miter';c.stroke();
  });
  ring(40,i=>{
    if(i%2)flower(0,406,26,gold);
    else{curl(3,410,26,1);curl(-3,402,-26,1);}
    disk(3.5,gold,0,359);
  });
  ring(16,i=>{
    c.beginPath();c.moveTo(-58,309);c.quadraticCurveTo(0,376,58,309);
    c.quadraticCurveTo(25,288,0,248);c.quadraticCurveTo(-25,288,-58,309);
    c.fillStyle=i%2?leaf:blue;c.fill();c.strokeStyle=gold;c.lineWidth=3.1;c.stroke();
    flower(0,301,39,i%2?gold:rose);
    for(const f of [-1,1])curl(f*33,274,21,-f);
    disk(3.6,gold,0,222);
  });
  ring(16,()=>flower(0,161,30,leaf),.5);
  ring(24,()=>disk(4.8,gold,0,104));
  flower(0,0,79,gold,12);
  ring(8,i=>disk(5.2,i%2?rose:blue,0,74));
  c.globalAlpha=.067;
  for(let i=-512;i<512;i+=3){
    c.fillStyle=i%2?dark:paper;
    c.fillRect(-512,i,1024,1);c.fillRect(i,-512,1,1024);
  }
  // Slight differences in the yarn keep the dye from reading as metal.
  for(let y=-511;y<512;y+=7){
    c.globalAlpha=.012+.038*(.5+.5*sin(y*4.732));
    c.fillStyle=cos(y*.913)>0?paper:dark;
    c.fillRect(-512,y,1024,2+2*sin(y*.761));
  }
  const map=new T.CanvasTexture(cloth);
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
  return map;
}

export function brocades(light){
  const cloth=[];
  return function danceCarpet(group,x,y,z,r,jade=false,sides=64){
    const index=jade?1:0;
    if(!cloth[index]){
      const mat=new SongStandardNodeMaterial({color:jade?0x285653:0x852a24,roughness:.898});
      if(typeof document!=='undefined'){
        mat.map=pattern(jade);
        mat.color.set(0xffffff);
      }
      mat.name=jade?'peacock-blue-damask':'madder-damask';
      light?.light(mat,{shade:.357,spill:1.27});
      cloth[index]=mat;
    }
    const face=new T.CircleGeometry(r,sides,PI/sides).rotateX(-PI/2);
    const rug=new T.Mesh(face,cloth[index]);
    rug.name='woven-lotus-medallion';
    rug.receiveShadow=true;
    rug.position.set(x,y,z);
    group.add(rug);
  };
}
