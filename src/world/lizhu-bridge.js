import { CylinderGeometry, LatheGeometry, Vector2, SphereGeometry } from 'three/webgpu';
import { joinery, signs, PI, half, STONE, PAINT, METAL, ink } from './landmark-joinery.js';
import { PLANK } from './architectural-mesh.js';
import { timberSites } from './timber-sites.js';
import { copies } from './river-craft.js';
import { paintedSigns } from './painted-plaque.js';
import { lizhuStone } from './lizhu-stone.js';
import { oldVotive } from './lizhu-relic.js';
import { lizhu } from './lizhu-plan.js';

const red=0x693923,walnut=0x51341f,tea=0x774a2c,dusk=0x332820;
const teal=0x365851,bronze=0xb1894c;
const timbers=[0x84583b,0x936949,0x895f42,0x8b5e3d,0x80583a,0x966749,0x785236];
const post=1.898, pitch=3.136, eave=4.16;
const bell=new LatheGeometry([[0,.22],[.056,.202],[.076,.15],[.079,.08],[.112,.004],[.114,-.014],[.091,-.014],[.057,.074],[0,.12]].map(p=>new Vector2(...p)),12);
const ferrule=new CylinderGeometry(.132,.132,.086,12);
const drop=new SphereGeometry(1,9,6);

function gallery(m,y){
  const {box,part,near}=m;
  const colors=timbers;
  box(ink,0,y-.123,0,22.4,.148,4.81);
  const count=near?16:1;
  const w=4.66/count;
  for(let k=0;k<count;k++){
    const z=(k+.5)*w-2.33;
    const n=near?4:1;
    for(let i=0;i<n;i++){
      const a=i?(i-2)*5.52+1.247*(k%3-1):-11.2;
      const b=i===n-1?11.2:(i-1)*5.52+1.247*(k%3-1);
      box(colors[(i*3+k)%7],(a+b)*.5,y-.052,z,b-a-.008,.104,w-.006,PLANK);
      if(near&&i)box(dusk,a+.049,y+.001,z,.021,.002,.021,METAL);
    }
  }
  // Seven bays. Tie the two longitudinal beams together at every pair
  // of columns. Leave the upper part open to the light over the pool.
  for(let i=0;i<=7;i++){
    const x=(i-3.5)*pitch;
    for(const s of signs){
      m.post(x,s*post,y,eave,.161,i%2?red:walnut);
      if(!near)continue;
      m.frame(x,y,s*post,s<0?PI:0);
      m.bracket(0,eave-.183,0,red,teal);
      m.strut([0,2.326,0],[0,3.49,-.982],.121,.131,tea);
      for(const t of signs)if(Math.abs(x+t*s*1.03)<11.1)
        m.strut([0,2.432,0],[t*.949,3.516,0],.108,.162,tea);
      part(ferrule,0x8c6c42,0,.352,0,1.241,.69,1.241,0,0,0,METAL);
      m.reset();
    }
    box(red,x,y+3.679,0,.203,.313,4.62);
    box(ink,x,y+3.89,0,.309,.137,5.13);
    box(tea,x,y+4.059,0,.275,.207,2.706);
    if(near)for(const s of signs){
      box(teal,x,y+3.613,s*1.12,.221,.065,1.482,PAINT);
      box(bronze,x,y+3.651,s*1.184,.223,.013,1.343,METAL);
    }
  }
  for(const s of signs){
    box(ink,0,y+3.981,s*post,22.971,.361,.253);
    box(red,0,y+3.586,s*post,22.305,.249,.171);
    box(teal,0,y+3.426,s*post,22.026,.078,.143,PAINT);
    box(tea,0,y+.103,s*2.181,22.393,.211,.239);
    box(walnut,0,y+1.012,s*post,22.195,.107,.153);
    box(tea,0,y+.398,s*1.781,22.128,.127,.532);
    box(ink,0,y+.211,s*post,22.278,.201,.167);
    m.solid(0,y,s*1.793,22.121,1.075,.524,'rail');
    for(let i=-3;i<=3;i++){
      const x=i*pitch;
      if(!near)continue;
      const z=s*post;
      for(let j=-6;j<=6;j++){
        box(j%3?tea:walnut,x+j*.211,y+.157,z,.179,.308,.081);
        if(i===-3||i===3||j%3===0)box(red,x+j*.211,y+.731,z,.053,.536,.058);
        box(j%3?red:tea,x+j*.21,y+3.742,z,.048,.157,.056);
      }
      for(let j=-1;j<=1;j++){
        const q=x+j*.63;
        for(const d of signs){
          m.strut([q,y+.482,z],[q+.288*d,y+.727,z],.037,.041,tea);
          m.strut([q,y+.961,z],[q+.288*d,y+.727,z],.037,.041,tea);
        }
      }
      if(Math.abs(i)===3||i===0){
        box(walnut,x,y+3.301,z+s*.031,.037,.577,.047);
        m.light(x,y+2.737,z+s*.031,.194);
      }
    }
    m.frame(s*10.989,y,0,s*half);
    m.box(ink,0,3.164,.185,2.167,.651,.147);
    m.box(0xb78c4e,0,3.164,.265,2.101,.589,.026,METAL);
    for(const t of signs)m.box(tea,t*.773,3.582,.205,.116,.453,.111);
    m.reset();
    if(near)for(const t of signs){
      const x=11.81*s,z=2.853*t;
      box(ink,x,y+4.053,z,.021,.771,.021);
      part(bell,0x8a6536,x,y+3.637,z,1,1,1,0,0,0,METAL);
      part(drop,0x674832,x,y+3.563,z,.042,.049,.042);
      box(bronze,x,y+3.449,z,.086,.157,.018,METAL,0,.78*t,.065);
    }
  }
  for(const u of [-1.3,-.65,0,.65,1.3])box(walnut,0,y+4.054,u,22.17,.164,.106);
  box(0x573a24,0,y+4.176,0,22.645,.112,4.739);
  m.roof(0,y+eave,0,24.387,6.544,1.676,{gable:true,tone:0x4e5551,trim:0x3a3830,end:.711});
  // A raised ridge light marks the middle of the span from either bank.
  box(walnut,0,y+5.874,0,4.461,.839,2.149);
  for(const s of signs){
    box(teal,0,y+6.146,s*1.084,4.624,.141,.107,PAINT);
    if(near)for(let j=-11;j<=11;j++)
      box(j%5?tea:ink,j*.19,y+5.855,s*1.124,.054,.516,.064);
  }
  m.roof(0,y+6.19,0,6.678,4.349,1.36,{tone:0x485451,trim:0x3b4038});
}

export function lizhuStructure(near){
  const m=joinery(near);
  lizhuStone(m);
  gallery(m,lizhu.deck);
  return {geometry:m.finish(),...m.site};
}

export function buildLizhuBridge(colliders,lighting,materials){
  const {x,z,deck}=lizhu;
  const court=timberSites('lizhu-covered-bridge',[{x,z,yaw:0}],colliders,lighting,()=>({
    prefix:'lizhu',label:'驪珠廊橋',
    draw(p,group,place){place('timber-and-ashlar',lizhuStructure);},
  }),materials);
  const board=paintedSigns(['驪珠橋'],[0,0],2.047,.542,lighting,'lizhu');
  if(board)copies(court.root,board.name,board.geometry,board.material,
    signs.map(s=>[x+s*11.276,deck+3.164,z,s*half]),false);
  court.relic=oldVotive(court.root,colliders);
  return court;
}
