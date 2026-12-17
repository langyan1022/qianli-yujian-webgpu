import * as T from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const count=24, step=2*Math.PI/count;
const height=r=>1.233-.112*r-.123*r*r+.014*r**8;
const radius=.54;

// A single shared frame and one continuous sheet. Ribs, hub and runner
// bake into the shaft so a parasol still costs three draws including its cap.
export function paperParasol(){
  const spine=[new T.CylinderGeometry(.009,.011,1.261,8).translate(0,.5955,0),
    new T.CylinderGeometry(.022,.017,.075,10).translate(0,.881,0),
    new T.CylinderGeometry(.036,.026,.038,10).translate(0,1.204,0)];
  const up=new T.Vector3(0,1,0);
  const rod=(a,b,thickness)=>{
    const axis=b.clone().sub(a),length=axis.length();
    const g=new T.CylinderGeometry(thickness*.75,thickness,length,4,1,true);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(up,axis.normalize()));
    spine.push(g.translate((a.x+b.x)/2,(a.y+b.y)/2,(a.z+b.z)/2));
  };
  const vertices=[],uv=[],faces=[],rings=[.032,.19,.39,.58,.76,.9,.972,1];
  const slices=count*2;
  for(let i=0;i<slices;i++){
    const angle=step*i*.5,cs=Math.cos(angle),sn=Math.sin(angle);
    const point=r=>new T.Vector3(radius*cs*r,height(r)-.006,radius*sn*r);
    if(i%2===0){
      const hinge=point(.39);
      rod(new T.Vector3(0,.887,0),hinge,.0037);
      rod(point(.03),hinge,.0044);
      rod(hinge,point(.76),.0042);
      rod(point(.76),point(1),.0038);
    }
  }
  for(let j=0;j<rings.length;j++)for(let i=0;i<slices;i++){
    const angle=step*i*.5,x=Math.cos(angle),z=Math.sin(angle),r=rings[j];
    const span=radius*r*(i%2?.992:1);
    vertices.push(span*x,height(r)-(i%2?.006*r:0),span*z);
    uv.push(.5+.49*r*x,.5-.49*r*z);
    if(!j)continue;
    const a=(j-1)*slices+i,b=(j-1)*slices+(i+1)%slices;
    faces.push(a,b,a+slices,b,b+slices,a+slices);
  }
  const sheet=new T.BufferGeometry();
  sheet.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  sheet.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  sheet.setIndex(faces);
  sheet.computeVertexNormals();
  const pole=mergeGeometries(spine);
  for(const piece of spine)piece.dispose();
  return {sheet,pole};
}

// Oil-darkened folds and a sparse spray of plum on unbleached paper.
// The same neutral dye mask takes each passer-by's existing colour.
let paper;
export function parasolPaper(){
  if(paper || typeof document==='undefined')return paper||null;
  const c=document.createElement('canvas');
  c.width=c.height=512;
  const g=c.getContext('2d');
  g.translate(256,256);
  const stain=g.createRadialGradient(0,0,3,0,0,252);
  for(const [t,color] of [[0,'#ad8664'],[.18,'#e2c498'],[.64,'#fff9e3'],[.97,'#efd3ad'],[1,'#70412a']])
    stain.addColorStop(t,color);
  g.fillStyle=stain;g.fillRect(-256,-256,512,512);
  const stroke=(color,width)=>{g.strokeStyle=color;g.lineWidth=width;g.stroke();};
  g.save();
  for(let i=0;i<count;i++){
    g.rotate(step);
    for(let j=0;j<5;j++){
      g.beginPath();g.moveTo(6,0);g.lineTo(253,j-2);
      stroke(j===2?'#8246278f':j<2?'#cc90564c':'#fffad16c',j===2?1.7:1.1);
    }
    g.beginPath();g.arc(0,0,232,.018,step-.018);
    stroke('#9a5c3985',1.6);
  }
  g.restore();
  for(const [r,w] of [[19,4],[29,1],[237,1],[244,5],[250,2]]){
    g.beginPath();g.arc(0,0,r,0,Math.PI*2);stroke('#774128cf',w);
  }
  function blossom(x,y,size){
    g.save();g.translate(x,y);
    for(let i=0;i<5;i++){
      g.rotate(Math.PI*.4);
      g.beginPath();g.ellipse(0,size*.65,size*.49,size*.59,0,0,Math.PI*2);
      g.fillStyle='#bc53499c';g.fill();stroke('#97362d9d',.7);
    }
    g.fillStyle='#ffdc87';g.beginPath();g.arc(0,0,size*.27,0,Math.PI*2);g.fill();
    g.restore();
  }
  for(let j=0;j<3;j++){
    g.rotate(Math.PI*2/3);
    g.beginPath();g.moveTo(202,126);g.quadraticCurveTo(189,64,139,39);g.lineTo(113,9);
    stroke('#663a25c9',3.7);
    g.beginPath();g.moveTo(173,63);g.quadraticCurveTo(172,35,187,12);
    g.moveTo(154,50);g.lineTo(119,56);g.lineTo(95,45);stroke('#734327d6',1.45);
    for(const spot of [[136,36,9],[124,54,6],[104,49,5],[117,18,5],[186,14,8],[174,39,4],[169,56,7]])
      blossom(...spot);
  }
  paper=new T.CanvasTexture(c);
  paper.name='oiled-plum-paper';
  paper.colorSpace=T.SRGBColorSpace;
  paper.anisotropy=4;
  return paper;
}
