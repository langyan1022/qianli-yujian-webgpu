import * as T from 'three/webgpu';
import {SongStandardNodeMaterial} from '../tsl/material-base.js';
import {joinery,PI,half,signs,STONE,PAINT,METAL,PAVING,ink,gum} from '../world/landmark-joinery.js';
import {registerWalkablePlatform} from '../walkable-surfaces.js';
import {hippedRoof} from './palace-roofs.js';

// Original five-character verses arranged by season, column by column.
const inscriptions=[
  ['春講','杏雨濕青衿','開窗聽遠鐘','諸生攜卷至','花落石階紅'],
  ['夏弦','池上風初定','荷香入晚堂','一聲清磬歇','魚影過迴廊'],
  ['秋讀','庭樹一枝黃','新磨硯裏霜','夜深猶對卷','燈影半書牆'],
  ['冬課','雪映南簷白','爐溫墨未冰','先生留客坐','添火話平生'],
];
const ash=0x807b6a,slate=0x45504a,ivory=0xb6ae97;
const orb=new T.SphereGeometry(1,12,8);
const column=new T.CylinderGeometry(1,1,1,12);

function rubbing(index){
  if(typeof document==='undefined')return;
  const paper=document.createElement('canvas');
  paper.width=512;paper.height=824;
  const c=paper.getContext('2d');
  const [title,...lines]=inscriptions[index];
  c.fillStyle='#59594f';c.fillRect(0,0,512,824);
  for(let i=0;i<17064;i++){
    c.fillStyle=i%3?'rgba(20,19,18,.105)':'rgba(221,208,172,.144)';
    c.fillRect(256+256*Math.sin(72.782*i),411+412*Math.cos(12.05*i),1+i%7,1+i%3);
  }
  c.strokeStyle='#b19d72';
  for(const b of [6,13])c.strokeRect(b,b,512-2*b,824-2*b);
  c.textAlign='center';c.textBaseline='middle';
  function cut(ch,x,y){
    c.fillStyle='#b5a782';c.fillText(ch,x,y+3);
    c.fillStyle='#312d2a';c.fillText(ch,x-1,y-3);
    c.fillStyle='#d3b979';c.fillText(ch,x,y);
  }
  c.font='bold 108px "STKaiti","KaiTi","FangSong",serif';
  for(let i=0;i<2;i++)cut(title[i],328-144*i,97);
  c.font='84px "STKaiti","KaiTi","FangSong",serif';
  for(let i=0;i<4;i++)for(let j=0;j<5;j++){
    cut(lines[i][j],421-111*i,238+108*j);
  }
  c.strokeStyle='#a35435';c.lineWidth=5;c.strokeRect(47,729,58,59);
  c.font='bold 45px "FangSong",serif';c.fillStyle='#a6593d';
  c.fillText('學',76,762);
  const map=new T.CanvasTexture(paper);
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=4;
  const mat=new SongStandardNodeMaterial({map,roughness:.765});
  const panel=new T.Mesh(new T.PlaneGeometry(1.443,2.323),mat);
  panel.name='stele-'+title;
  panel.position.set(0,2.804,.249);
  panel.receiveShadow=true;
  return panel;
}

function tablet(m){
  const {part,box}=m;
  box(ash,0,.508,0,3.08,.139,3.874,STONE);
  box(ivory,0,.623,0,2.917,.122,3.719,STONE);
  // Low stone tortoise. The neck projects from beneath the sloped shell.
  part(orb,0x69695e,0,.98,0,1.168,.496,1.403,0,0,0,STONE);
  part(orb,ash,0,1.091,0,1.126,.423,1.352,0,0,0,STONE);
  part(orb,ash,0,.972,1.412,.327,.271,.648,-.344,0,0,STONE);
  part(orb,0x8e8b78,0,1.175,1.827,.361,.327,.491,0,0,0,STONE);
  part(orb,0x726d5f,0,1.053,2.014,.3,.143,.331,0,0,0,STONE);
  part(orb,0x575245,0,1.088,2.214,.21,.046,.152,0,0,0,STONE);
  for(const s of signs){
    part(orb,0x484238,.294*s,1.25,1.982,.061,.087,.073,0,0,0,STONE);
    for(const f of signs){
      part(orb,ash,s*.838,.814,f*.894,.359,.178,.411,0,0,0,STONE);
      for(const k of [-1,0,1])part(orb,0x767461,s*(.863+.143*k),.769,f*1.203,.106,.087,.177,0,0,0,STONE);
    }
  }
  box(ash,0,1.37,0,2.279,.251,1.118,STONE);
  box(ivory,0,1.513,0,2.148,.101,1.023,STONE);
  box(0x777364,0,2.815,0,1.846,2.559,.476,STONE);
  for(const s of signs){
    box(ivory,s*.828,2.811,0,.102,2.474,.528,STONE);
    part(orb,0x7b776a,s*.509,4.213,0,.572,.28,.327,0,0,-s*.348,STONE);
  }
  box(ivory,0,4.069,0,2.041,.158,.683,STONE);
  part(orb,0x928d79,0,4.293,0,.661,.441,.373,0,0,0,STONE);
  part(column,0x998150,0,4.327,.349,.175,.143,.175,PI/2,0,0,METAL);
  m.solid(0,.391,0,2.969,.651,3.873,'tortoise');
  m.solid(0,.573,1.683,.754,.917,1.327,'tortoise');
  m.solid(0,.623,0,2.103,4.031,1.134,'stele');
}

function canopy(detail){
  const m=joinery(true),{box}=m;
  for(let i=0;i<3;i++){
    const size=12.547-.714*i;
    box(i===1?ash:ivory,0,.151*i+.065,0,size,.172,size,i===2?PAVING:STONE);
  }
  tablet(m);
  for(const a of [0,half,PI,-half]){
    m.frame(0,0,0,a);detail.face(0,0,0,a);
    m.post(4.443,4.443,.45,5.811,.333,0x803328);
    detail.add('columnBase',4.443,.451,4.443,.368);
    box(gum,0,5.819,4.443,9.635,.592,.474);
    box(ink,0,6.21,4.443,10.326,.227,.514);
    box(0x3e6960,0,6.348,5.207,10.632,.244,.329,PAINT);
    for(const s of signs){
      detail.add('beam',s*2.217,5.813,4.683,.647,.874,.794);
      m.strut([s*4.41,4.267,4.443],[s*3.016,5.642,4.443],.241,.241,gum);
    }
    for(let i=-2;i<2;i++)detail.add('corbel',2.221*i,5.959,4.468,.567);
    box(ink,0,6.122,4.261,.088,.114,1.267);
    detail.add('lantern',0,5.136,3.768,.421);
    m.site.lights.push([3.768*Math.sin(a),5.136,3.768*Math.cos(a),.421]);
  }
  m.reset();
  box(ink,0,6.23,0,9.782,.196,9.782);
  box(0x425e52,0,6.116,0,6.719,.176,6.719,PAINT);
  hippedRoof(m,detail,6.819,13.06,13.06,4.176,slate,0x426456);
  m.solid(0,5.548,0,10.261,4.871,10.261,'pavilion-roof');
  return {geometry:m.finish(),site:m.site};
}

export function stelePavilion(kit,x,y,z,yaw,index){
  const entry=kit.landmark(x,y,z,yaw,9.71,'stele-pavilion',canopy);
  const panel=rubbing(index);
  if(panel)entry.add(panel);
  for(let i=0;i<3;i++){
    const size=12.547-.714*i;
    registerWalkablePlatform(entry,{width:size,depth:size,topY:.151*(i+1),baseY:-.047,exact:true});
  }
}
