import * as T from 'three/webgpu';
import {joinery,signs,ink,gum,cedar,brass,CLOTH,METAL,PAINT,half,PI}
  from '../world/landmark-joinery.js';
import {SongStandardNodeMaterial} from '../tsl/material-base.js';
import {homeFrame as loom} from './estate-plan.js';
import {footed} from './court-cabinetry.js';

const {cos,sin}=Math;
const spindle=new T.CylinderGeometry(1,1,1,16);
const skeins=[0xad4734,0xc9934c,0x527364,0x823046,0xd5b579,0x5e6175];
const paper=new T.PlaneGeometry(1.08,.511).rotateX(-half);

// Draw the silk once per dye lot. The long and short radial stitches
// have the same direction as each petal, with a darker mass at the root.
function needlework(kind){
  const canvas=document.createElement('canvas');
  canvas.width=1296;canvas.height=614;
  const c=canvas.getContext('2d');
  c.fillStyle=['#334f48','#613c36','#d1b889'][kind];
  c.fillRect(0,0,1296,614);
  c.lineWidth=1;
  for(let i=-50;i<=665;i+=3){
    c.strokeStyle=i%2?'#f7dba819':'#51372a36';
    c.beginPath();c.moveTo(0,i);c.lineTo(1296,i+1.21);c.stroke();
  }
  c.fillStyle='#dfcda414';
  for(let i=0;i<1296;i+=4)c.fillRect(i,0,1,614);
  c.translate(648,307);
  const flowers=[
    ['#752f33','#ce5845','#ffbc89'],
    ['#644024','#d4a24e','#ffe098'],
    ['#5c2833','#b34439','#e98d6d'],
  ][kind];
  const greens=kind===0?['#3d4532','#73924e','#bac187']:['#273f3c','#527463','#a8b579'];
  function petal(x,y,a,r,w,palette){
    c.save();c.translate(x,y);c.rotate(a);
    const fade=c.createLinearGradient(0,0,r,0);
    palette.forEach((col,i)=>fade.addColorStop(i/2,col));
    c.fillStyle=fade;c.beginPath();
    c.moveTo(0,0);c.bezierCurveTo(r*.51,w*.88,r*1.07,w*.673,r,0);
    c.bezierCurveTo(r*.98,-w*.67,r*.733,-w*.746,0,0);
    c.fill();
    for(let i=0;i<=34;i++){
      const k=i/34*2-1;
      c.beginPath();c.lineWidth=i%3?.937:1.485;
      c.moveTo(r*(.084+.101*sin(i*3)),0);
      c.quadraticCurveTo(r*.613,k*w*.654,r*(.992-.14*k*k),k*w*.317);
      c.strokeStyle=i%2?'#ffde9e78':'#3719195d';
      c.stroke();
    }
    c.restore();
  }
  for(const s of signs){
    c.beginPath();
    c.strokeStyle='#ae9452';c.lineWidth=6;
    c.moveTo(-11*s,-88);c.bezierCurveTo(218*s,322,302*s,-127,618*s,63*s);c.stroke();
    for(let i=0;i<6;i++){
      const x=s*(227+i*62),y=42*s+38*cos(i*.733);
      petal(x,y,.392+(i%2?1.128:-1.538)*s,101+43*sin(i*2.451),76,greens);
    }
  }
  function bloom(x,y,r,phase){
    for(let j=0;j<3;j++){
      const n=11-2*j;
      for(let i=0;i<n;i++){
        const a=phase+j*.348+PI*2*i/n;
        petal(x,y,a,r*(1-.244*j)*(.915+.064*sin(5*i+j)),r*(.742-.191*j),flowers);
      }
    }
    for(let i=0;i<39;i++){
      const a=i*2.413,w=r*.031*Math.sqrt(i);
      c.fillStyle=i%2?'#bf8d48':'#ffdb83';
      c.beginPath();c.arc(x+w*cos(a),y+w*sin(a),r*.024,0,2*PI);c.fill();
    }
  }
  bloom(298,22,175,1.82);bloom(-412,62,116,.49);bloom(-65,-17,261,kind);
  for(const s of signs){
    c.strokeStyle='#dcc37f';c.lineWidth=2;
    c.strokeRect(-611,284*s,1222,7*s);
  }
  const tex=new T.CanvasTexture(canvas);
  tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=8;
  return tex;
}

export function silkBench(light,kind){
  const m=joinery(true),{box,part}=m;
  const {seat,table:h,offset}=loom;
  footed(m,0,-offset-.049,0,.643,.525,seat-.059);
  box(0x74382e,0,seat-.031,-offset-.049,.566,.061,.464,CLOTH);
  for(const s of signs){
    const x=s*.706;
    box(ink,x,.075,0,.161,.15,.957);
    box(gum,x,h*.525,0,.123,h,.141);
    for(const k of signs){
      m.strut([x,.107,k*.338],[x,h*.644,0],.078,.074,cedar);
      if(s<0)part(spindle,gum,0,h-.026,k*.273,.035,1.663,.035,0,0,half);
      part(spindle,brass,k*.799,h-.026,s*.273,.038,.056,.038,0,0,half,METAL);
    }
    box(gum,x,h-.067,0,.096,.086,.714);
    box(cedar,x,h-.035,0,.31,.059,.517);
    m.solid(x,0,0,.145,h+.066,.757,'loom-leg');
    for(let j=0;j<3;j++){
      const z=(j-1)*.144;
      part(spindle,skeins[j+(s+1)*1.5],x-s*.054,h+.064,z,.046,.128,.046,0,0,0,CLOTH);
      for(const k of signs)part(spindle,k>0?brass:ink,x-s*.054,h+.064+k*.065,z,.055,.015,.055,0,0,0,k>0?METAL:PAINT);
    }
    box(cedar,s*.542,h-.007,0,.013,.026,.508);
  }
  m.solid(0,0,0,1.643,h+.104,.623,'silk-frame');
  box(0xc4a671,0,h-.009,0,1.093,.014,.515,CLOTH);
  const material=new SongStandardNodeMaterial({roughness:.733,color:0xfffbeb});
  if(typeof document!=='undefined')material.map=needlework(kind);
  light?.light(material,{shade:.248,spill:1.296});
  function bind(root){
    const sheet=new T.Mesh(paper,material);
    sheet.name='house-embroidery';
    sheet.position.y=h;
    sheet.receiveShadow=true;
    sheet.userData.roomPiece=true;
    root.add(sheet);
  }
  return {geometry:m.finish(),site:m.site,bind};
}
