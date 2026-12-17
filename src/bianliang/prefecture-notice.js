import * as T from 'three/webgpu';
import {SongStandardNodeMaterial} from '../tsl/material-base.js';
import {ink,gum,signs,brass,METAL,CLOTH} from '../world/landmark-joinery.js';

// The public copy, the clerk's register and the petition on the magistrate's
// desk concern the same missing stones at the west end of the bridge.
export const proclamations=[
  {x:1.083,w:.893,h:1.155,y:1.399,a:-.022,title:'報修',
    lines:['橋西柳岸雨後','缺石三十步','鄰人持圖入府','俟水落再勘','陳五郎等具名'],
    text:'桥西的柳岸缺了三十步堤石。街坊们已经把图送到堂前。'},
  {x:.026,w:1.019,h:1.339,y:1.435,a:.013,title:'開封府榜',
    lines:['汴河春漲未平','橋西修治堤岸','來往車馬行人','暫從東街繞行','沿岸商旅船戶','泊舟請避工所'],
    text:'桥西修堤，车马暂从东街绕行。沿岸舟船请避开工地。'},
  {x:-1.017,w:.866,h:1.102,y:1.479,a:.048,title:'招領',
    lines:['拾得青布一包','內有書卷數冊','遺失人可持憑','來西廊認領','日入以前'],
    text:'有人捡到一包书卷，外裹青布。失主可在日落前来西廊认领。'},
];

function write(sheet){
  const canvas=document.createElement('canvas');
  const w=canvas.width=512,h=canvas.height=Math.round(w*sheet.h/sheet.w);
  const c=canvas.getContext('2d');
  const wash=c.createLinearGradient(0,0,w,h*.237);
  for(const [t,a] of [[0,'#b5986e'],[.085,'#e0c695'],[.54,'#e4cda2'],[.944,'#dbc18e'],[1,'#c6a171']])wash.addColorStop(t,a);
  c.fillStyle=wash;c.fillRect(0,0,w,h);
  for(let j=0;j<7;j++){
    const y=h*(j+.773)/7;
    const fold=c.createLinearGradient(0,y-7,0,y+7);
    fold.addColorStop(0,'rgba(255,245,195,0)');
    fold.addColorStop(.51,'rgba(255,245,195,.135)');
    fold.addColorStop(.58,'rgba(93,69,49,.121)');
    fold.addColorStop(1,'rgba(93,69,49,0)');
    c.fillStyle=fold;c.fillRect(0,y-7,w,14);
  }
  c.fillStyle='rgba(83,57,38,.043)';
  for(let j=0;j<12902;j++)c.fillRect((j*51.4923)%w,(j*j*13.547)%h,1.271+j%3,.871);
  c.lineWidth=2.4;c.strokeStyle='#925634';
  for(const b of [23,28])c.strokeRect(b,b,w-2*b,h-2*b);
  c.textAlign='center';c.textBaseline='middle';
  function column(str,x,y,size,pitch,tone){
    c.fillStyle=tone;c.font='600 '+size+'px "STKaiti","KaiTi","FangSong","Noto Serif SC",serif';
    for(const [i,ch] of [...str].entries())c.fillText(ch,x,y+i*pitch);
  }
  column(sheet.title,426,94,69,87,'#4f2c1f');
  const col=321/sheet.lines.length;
  for(const [i,line] of sheet.lines.entries()){
    const x=362-(i+.5)*col;
    c.strokeStyle='rgba(142,70,45,.36)';c.lineWidth=1.176;
    c.strokeRect(x+col*.5,29,.21,h-58);
    column(line,x,124+(i===sheet.lines.length-1?64:0),44,62,'#37291e');
  }
  c.save();c.translate(85,h-91);c.rotate(-.084);
  c.strokeStyle='#a23823';c.lineWidth=4.4;c.strokeRect(-43,-43,86,86);
  column('開封',20,-19,36,39,'#a23823');column('府記',-18,-19,36,39,'#a23823');c.restore();
  const texture=new T.CanvasTexture(canvas);
  texture.colorSpace=T.SRGBColorSpace;
  texture.anisotropy=6;
  return texture;
}

export function noticeCase(m,light){
  const {box}=m;
  box(ink,0,1.434,-.051,3.655,1.956,.252);
  for(let j=0;j<12;j++)box(j%2?0x623620:0x643b26,(j-5.5)*.2995,1.433,.064,.29,1.857,.079);
  for(const s of signs){
    box(gum,0,1.434+s*.948,.11,3.843,.16,.192);
    box(gum,s*1.807,1.186,.068,.166,2.372,.264);
    box(brass,0,1.434+s*.857,.151,3.628,.019,.039,METAL);
    box(gum,0,.342,0,3.763,.106,.184);
    m.solid(s*1.807,0,.068,.188,2.374,.27,'notice-leg');
  }
  m.solid(0,.284,.013,3.709,2.189,.388,'notice');
  for(const sheet of proclamations){
    const {x,y,w,h,a}=sheet;
    box(0xd1b888,x,y,.112,w+.012,h+.011,.018,CLOTH,0,0,a);
    for(const s of signs)box(brass,x+s*(w*.5-.058)-a*h*.477,y+h*.5-.041+s*w*.46*a,
      .129,.019,.022,.037,METAL);
  }
  return entry=>{
    if(typeof document==='undefined')return;
    for(const sheet of proclamations){
      const mat=new SongStandardNodeMaterial({map:write(sheet),roughness:.948});
      light?.light(mat,{shade:.219,spill:1.511});
      const inked=new T.Mesh(new T.PlaneGeometry(sheet.w,sheet.h),mat);
      inked.name='prefecture-notice-'+sheet.title;
      inked.receiveShadow=true;
      inked.rotation.z=sheet.a;
      inked.position.set(sheet.x,sheet.y,.124);
      entry.add(inked);
    }
  };
}
