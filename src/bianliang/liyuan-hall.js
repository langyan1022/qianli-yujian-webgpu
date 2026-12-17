import {joinery,ink,gum,brass,half,signs,STONE,METAL,PAINT} from '../world/landmark-joinery.js';
import {palaceProfile,palaceTimber} from './palace-timber.js';
import {addStoneBalustradeSeg} from './palace-terrace.js';
import {swag,streamer} from './wine-drapery.js';
import {hang} from './music-gate.js';
import {musicRoom} from './liyuan-chamber.js';

const stone=0x8c826f,lip=0xa59b83,slate=0x6c645a;
const cinnabar=0x9f3127,juniper=0x24615b;

// Retain the approach's dimensions. The inlaid centre and fourteen
// courses terminate at the outer edge, 12.4 m in front of the axis.
function terrace(m,detail,h){
  const {box}=m;
  m.dais(0,h,0,54.4,24.8,0x998f7c);
  m.solid(0,-.436,0,53.61,h+.318,24,'terrace');
  for(const s of signs){
    const start=s===1?5.117:-26.756,end=s===1?26.756:-5.117;
    addStoneBalustradeSeg(m,detail,0,h,11.98,0,start,end,true,false);
    addStoneBalustradeSeg(m,detail,s*26.756,h,0,s*half,-11.98,11.98,false,true);
    for(let i=0;i<7;i++){
      const z=12.4+(i+.5)*5.2/7;
      m.solid(s*4.86,h-2.14*(i+1)/7-.152,z,.303,1.371,.758,'stair-cheek');
    }
  }
  addStoneBalustradeSeg(m,detail,0,h,-11.98,Math.PI,-26.756,26.756,true,false);
  for(let i=0;i<4;i++){
    const turn=i*half,z=i%2?27.2:12.4,w=i%2?24.8:54.4;
    m.frame(Math.sin(turn)*z,0,Math.cos(turn)*z,turn);
    for(const [dy,d,height,tone] of [[.452,.116,.129,stone],[.616,.061,.18,slate],
      [1.697,.061,.159,slate],[1.831,.115,.123,stone],[2.047,.224,.322,lip]]){
      box(tone,0,h-dy,.021,w+d,height,d,STONE);
    }
    const n=Math.round(w/2.408);
    for(let j=0;j<n;j++){
      const x=w*((j+.5)/n-.5);
      box(j%2?0x817662:0x8d836e,x,h-1.162,.003,w/n-.044,.953,.072,STONE);
      box(stone,x,h-.823,.054,w/n-.321,.107,.06,STONE);
      for(const s of signs)box(s<0?stone:lip,x+s*w/n*.419,h-1.201,.058,.095,.672,.05,STONE);
    }
  }
  m.reset();
}

// The hall has an enclosing inner timber frame and a continuous outside
// colonnade. Its centre bay is wider than the six for the musicians.
function hall(detail,x,z,b){
  const m=joinery(true);
  terrace(m,detail,b);
  const plan=palaceProfile({x,z,width:53.452,depth:23.296,wallH:8.689,terraceH:b,
    doubleEave:true,role:'civil',room:'music',label:'梨園正殿',bays:7,centreBay:1.174});
  Object.assign(plan,{k:1.014,walk:2.134,setBack:4.172,tile:0x344b48,glaze:0x377260,
    red:0x873325,jade:0x26564e,high:7.144,lift:5.558,rise:3.137});
  const v=plan.d*.5,post=plan.opening*.5,y=plan.eaves-2.93*plan.k;
  const bay=post*2/plan.centreBay;
  for(const s of signs){
    for(let k=0;k<3;k++){
      const len=k===2?bay*.84:bay,u=s*(post+k*bay+len*.5);
      swag(m,u,y,v+.427,len-.28,1.226,k===1?juniper:cinnabar);
      if(k===1)for(const t of signs){
        const x=u+t*1.934;
        m.box(ink,x,y+.016,v+.465,.108,.193,1.446);
        hang(m,x,y,v+1.176,.323,.486);
      }
    }
    const u=s*(post+.714);
    streamer(m,u,y-.125,v+.541,.923,3.44,cinnabar);
    m.box(brass,u,y-.222,v+.657,.959,.052,.081,METAL);
    const tone=s===1?juniper:cinnabar;
    m.box(gum,s*post,y+.193,v+.14,.386,.318,.986);
    m.box(tone,s*post,y-.151,v+.178,.53,.101,.562,PAINT);
    hang(m,s*(post-.903),y+.183,v+.315,.371,.533);
  }
  return {...palaceTimber(plan,detail,m),plan};
}

export function liyuanHall(kit,x,y,z,b,rug){
  let structure;
  kit.landmark(x,y,z,0,31,'liyuan-timber',detail=>structure=hall(detail,x,z,b));
  return musicRoom(kit,structure.plan,y,rug);
}
