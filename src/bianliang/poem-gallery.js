import * as T from 'three/webgpu';
import {GLOBAL_WIND_UNIFORMS} from '../wind-field.js';
import {SongStandardNodeMaterial} from '../tsl/material-base.js';
import {joinery,signs,brass,ink,cedar,gum,PAINT,METAL,STONE} from '../world/landmark-joinery.js';
import {hang,musicBeam} from './music-gate.js';
import {swag} from './wine-drapery.js';

const {sin,cos,PI}=Math;
const poems=[
  ['水調春潮','晚來新漲碧於苔','風捲浮雲水面開','一曲橫笛聲未了','橋西幾點白帆來'],
  ['汴水歸舟','暮煙初合小舟還','一棹穿花過柳灣','水上千燈風不定','隔簾人語落波間'],
];

function inkstone(side,light){
  const mat=new SongStandardNodeMaterial({color:0xf7efe1,roughness:.838});
  mat.name='riverside-verses';
  light?.light(mat,{shade:.243,spill:1.247});
  if(typeof document==='undefined')return mat;
  const page=document.createElement('canvas');
  page.width=1536;page.height=864;
  const c=page.getContext('2d');
  const dye=c.createLinearGradient(0,0,1536,864);
  dye.addColorStop(0,'#14282b');
  dye.addColorStop(.5,'#364640');
  dye.addColorStop(1,'#1d2d2c');
  c.fillStyle=dye;
  c.fillRect(0,0,1536,864);
  for(let i=0;i<18841;i++){
    c.fillStyle=i%5?'rgba(13,26,19,.127)':'rgba(234,189,132,.056)';
    c.fillRect((913*i*i+.371*i)%1536,(127.16*i*i+.665*i)%864,4+(i%9)*.622,2);
  }
  // The ripples are engraved below the poem, against a worn green
  // ground. The empty left margin holds the river, boat and moon.
  c.strokeStyle='rgba(192,159,111,.596)';
  c.lineWidth=2.211;
  for(let j=0;j<20;j++){
    c.beginPath();
    for(let i=0;i<=1400;i+=4){
      const y=544+9.847*j+.0065*i+25*sin(i*.0237+.244*j)+18*cos(i*.037-j*.151)+.104*i+22*sin(j*.94);
      c.lineTo(65+i,y);
    }
    c.stroke();
  }
  c.fillStyle='#c69e62';
  c.beginPath();c.arc(321,219,78,0,2*PI);c.fill();
  c.strokeStyle='#d6b47f';
  c.lineWidth=4;
  c.beginPath();c.moveTo(147,548);c.bezierCurveTo(297,591,475,587,534,544);c.quadraticCurveTo(462,621,196,593);
  c.closePath();c.fill();
  c.beginPath();c.moveTo(321,562);c.lineTo(345,258);c.stroke();
  c.beginPath();c.moveTo(350,276);c.quadraticCurveTo(513,424,446,516);c.lineTo(332,522);c.closePath();c.fill();
  for(let i=0;i<9;i++){
    c.beginPath();c.moveTo(328+i*2,513-i*26);c.lineTo(451+i*4-i*i*1.928,507-i*26);c.lineWidth=2;
    c.strokeStyle='#816339';c.stroke();
  }
  const lines=poems[side>0?1:0];
  c.textAlign='center';c.textBaseline='middle';
  for(const [i,col] of lines.entries()){
    c.font=(i?'81':'103')+'px "Ma Shan Zheng","STKaiti","KaiTi","Kaiti SC",serif';
    [...col].forEach((ch,j)=>{
      const x=1354-166*i+3*cos(j*8.9),y=147+(i?91:119)*j+4*sin(i*4.67+j);
      c.fillStyle='#132220';c.fillText(ch,x+3,y+4);
      c.fillStyle=i?'#e2c190':'#f1ca79';c.fillText(ch,x,y);
    });
  }
  c.strokeStyle='#b2996c';
  c.lineWidth=4;c.strokeRect(34,31,1468,802);
  c.lineWidth=2;c.strokeRect(46,42,1444,780);
  c.fillStyle='#a44626';c.fillRect(517,417,84,84);
  c.font='36px "STKaiti","KaiTi",serif';c.fillStyle='#f3d3a7';
  [...'汴水樂樓'].forEach((a,i)=>c.fillText(a,577-38*(i>>1),444+35*(i%2)));
  const tex=new T.CanvasTexture(page);tex.anisotropy=8;tex.colorSpace=T.SRGBColorSpace;
  mat.map=tex;
  return mat;
}

const hanging=new T.LatheGeometry([[0,0],[.078,-.026],[.118,-.131],[.152,-.218],
  [.184,-.251],[.178,-.272],[.144,-.249],[.093,-.133],[.062,-.082],[0,-.067]]
  .map(p=>new T.Vector2(...p)),20);
const thong=new T.CylinderGeometry(.008,.008,1,6);
const drop=new T.SphereGeometry(1,10,6);
const ring=new T.TorusGeometry(.127,.009,5,18);

function chime(){
  const m=joinery(true);
  m.part(thong,ink,0,-.096,0,1,.193,1);
  m.part(hanging,0x85663e,0,-.189,0,1,1,1,0,0,0,METAL);
  m.part(ring,brass,0,-.326,0,1,1,1,PI*.5,0,0,METAL);
  m.part(thong,0x57452d,0,-.535,0,1,.452,1);
  m.part(drop,0x6d4f26,0,-.439,0,.049,.053,.049,0,0,0,METAL);
  m.box(brass,0,-.78,0,.133,.138,.014,METAL,0,0,PI/4);
  m.box(0x6e4421,0,-.78,0,.097,.099,.018,METAL,0,0,PI/4);
  return m.finish();
}

export function poemGallery(site,side,light){
  const m=joinery(true),{box}=m;
  const pitch=4.347,edge=1.73,h=3.542,w=pitch*3,z=-edge;
  for(let i=0;i<=3;i++){
    const u=pitch*(i-1.5);
    for(const s of signs)m.post(u,s*edge,0,h+.488,.151,site.pillar);
    box(ink,u,h+.237,0,.223,.212,edge*2+1.937);
    if(i===3)continue;
    const x=u+pitch*.5;
    if(i!==1){
      m.rail(x,.022,z,pitch-.258,site.pillar,.931);
      box(gum,x,h-.038,z,pitch-.219,.223,.263);
      m.screen(x,h-.653,z,pitch-.237,.989,0x835c35);
      m.solid(x,h-1.17,z,pitch-.247,1.125,.179,'poem-screen');
      hang(m,x,h+.109,edge+.895,.224,.217);
    }
    swag(m,x,h-.128,edge+.184,pitch-.151,i===1?.446:.55,site.trim);
  }
  for(const s of signs){
    const x=1.56*s;
    box(0x726752,x,.308,z,.462,.634,.576,STONE);
    box(0xa19676,x,.617,z,.551,.128,.631,STONE);
    box(cedar,1.914*s,1.782,z,.132,2.407,.235);
    box(gum,0,1.777+s*1.136,z,4.116,.147,.296);
    box(brass,0,1.777+s*1.068,z+.131,3.754,.028,.031,METAL);
  }
  box(ink,0,1.781,z,3.721,2.192,.183);
  m.solid(0,0,z,3.98,3.047,.383,'poem-stele');
  musicBeam(m,w,h,edge,3);
  box(ink,0,h+.131,z,w+.512,.298,.227);
  box(gum,0,h+.506,0,w+.631,.159,edge*2+1.294);
  for(let j=-4;j<=4;j++)box(ink,0,h+.377,j*.648,w+.513,.154,.117);
  m.roof(0,h+.979,0,w+2.66,edge*2+3.736,2.026,{gable:true,tone:site.roof});
  return {geometry:m.finish(),site:m.site,bind(root,material){
    const verse=new T.Mesh(new T.PlaneGeometry(3.687,2.0739),inkstone(side,light));
    verse.name='water-tune-calligraphy';verse.position.set(0,1.781,z+.098);
    verse.receiveShadow=true;
    root.add(verse);
    const bells=new T.InstancedMesh(chime(),material,4);
    bells.name='eave-bells';
    root.add(bells);
    const axis=new T.Matrix4();
    const {uWindTime:t,uWindStrength:wind}=GLOBAL_WIND_UNIFORMS;
    let last=-Infinity;
    const swing=time=>{
      for(let i=0;i<4;i++){
        const a=(i+.47)*1.615+side+time*3.271;
        const bias=Math.min(.204,.026+.116*wind.value);
        axis.makeRotationZ(bias*(.48*sin(a)+.51*cos(a*.423)));
        axis.setPosition((i-1.5)*pitch,h+.676,edge+1.318);
        bells.setMatrixAt(i,axis);
      }
      bells.instanceMatrix.needsUpdate=true;
    };
    swing(0);bells.computeBoundingSphere();bells.boundingSphere.radius+=.218;
    return eye=>{
      const d=Math.hypot(root.position.x-eye.x,root.position.z-eye.z);
      bells.visible=d<78;
      if(!bells.visible||d>34&&Math.abs(t.value-last)<.081)return;
      swing(t.value);last=t.value;
    };
  }};
}
