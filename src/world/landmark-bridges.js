import { batch } from './roof-carpentry.js';
import { STONE,ash,cedar,jade,oak,red,signs } from './landmark-joinery.js';

const {abs,hypot,atan2,sqrt}=Math;
const gallery={half:4.96,radius:3.025,width:2.371,landing:1.55,rise:1.918};
const stone={half:7.635,radius:5.872,width:2.321,landing:.42,rise:2.849};
export function bridgePlan(id){
  if(id==='song-covered-arch-bridge')return gallery;
  if(id==='song-stone-arch-bridge')return stone;
  return null;
}

// A slightly flattened crown and a level last course at both landings.
// The same profile drives the paving, parapets and walkable surface.
export function deckAt(p,x){
  const t=Math.min(1,abs(x)/p.half);
  return p.landing+p.rise*(1-t*t*(3-2*t));
}
export function soffitAt(p,x){
  const t=Math.min(1,abs(x)/p.radius);
  // Raise the spring line too. Raising only the crown pinches the opening
  // on both sides, leaving the water to cover the lower voussoirs.
  if(p===gallery)return p.landing-.46+(p.rise-.13)*sqrt(1-t*t);
  return -2.424+(p.landing+p.rise+1.701)*sqrt(1-t*t);
}
function lintel(b,x,end,y,top,z,depth,w,h,tone,finish=STONE){
  b.box(tone,(x+end)/2,(y+top)*.5,z,hypot(end-x,top-y)+w,h,depth,finish,0,0,atan2(top-y,end-x));
}

export function bridge(b,covered){
  const p=covered?gallery:stone;
  const {width:z,radius,half}=p;
  const arch=batch(),n=b.near?48:24;
  const span=i=>(i*2/n-1)*half;
  const inner=i=>radius*Math.sin((i/n-.5)*Math.PI);
  // Springing, spandrels, slab bed and the shaded underside of the arch.
  arch.strip(n,1,(i,j)=>{
    const x=inner(i);
    return [x,soffitAt(p,x),(2*j-1)*z];
  },true);
  arch.strip(n,1,(i,j)=>{
    const x=span(i);
    return [x,deckAt(p,x)-.017,(2*j-1)*z];
  });
  for(const s of signs){
    arch.strip(n+6,1,(i,j)=>{
      const x=i<3?-half+(half-radius)*i/3:i>n+3?radius+(half-radius)*(i-3-n)/3:inner(i-3);
      return [x,j?deckAt(p,x)-.046:soffitAt(p,x),s*z];
    },s===1);
    b.box(0x69665b,s*(radius+half)*.5,(p.landing-2.47)*.5,0,half-radius,p.landing+2.33,z*2+.156,STONE);
  }
  b.surface(arch.finish(),0x76766a,false,1,STONE);
  for(let i=0;i<n;i++){
    const a=span(i),c=span(i+1);
    const y=deckAt(p,a),h=deckAt(p,c);
    lintel(b,a,c,y-.086,h-.086,0,z*2+.188,-.004,.172,i%3?ash:0x999185);
    if(!b.near)continue;
    const x=inner(i),u=inner(i+1);
    for(const s of signs){
      lintel(b,x,u,soffitAt(p,x)+.102,soffitAt(p,u)+.102,s*z,.209,-.009,.309,
        i%5?0xa39c86:0x938e7f);
    }
  }
  const count=covered?6:12,at=i=>half*(i*2/count-1);
  for(const s of signs){
    const line=s*(z-.118);
    for(let i=0;i<=count;i++){
      const x=at(i),y=deckAt(p,x);
      const postTone=covered?cedar:0xaba390;
      b.box(postTone,x,y+.513,line,.228,1.076,.224,covered?0:STONE);
      b.box(covered?red:ash,x,y+1.048,line,.288,.118,.284,covered?0:STONE);
      if(!covered&&b.near){
        b.box(0xb7af9a,x,y+1.169,line,.178,.167,.178,STONE,0,.28);
        b.box(ash,x,y+.087,line,.33,.216,.331,STONE);
      }
      if(i===count)continue;
      const u=at(i+1),v=deckAt(p,u);
      b.solid((x+u)*.5,Math.min(y,v)-.054,line,u-x,1.154+abs(v-y),.191,'rail');
      for(const h of [.146,.862])
        lintel(b,x,u,y+h,v+h,line,.161,.039,.138,postTone,covered?0:STONE);
      if(b.near)for(let j=1;j<5;j++){
        const t=j/5;
        b.box(covered?oak:ash,x+(u-x)*t,y+(v-y)*t+.492,line,.066,.704,.072,covered?0:STONE);
      }
    }
  }
  if(!covered)return;
  const h=p.landing+p.rise;
  // The covered crossing has a high central bay and two shallower eaves.
  for(const s of signs){
    for(const x of [-4.278,-1.759,1.759,4.278]){
      const y=deckAt(p,x);
      const top=abs(x)<2?h+2.798:h+2.152;
      b.post(x,s*2.018,y,top-y,.146,red);
      b.frame(x,top,2.018*s,s>0?0:Math.PI);
      b.bracket(0,-.093,0,red,jade);
      b.reset();
      if(Math.abs(x)>2)b.light(Math.sign(x)*4.109,h+1.532,s*1.699,.211);
    }
    b.box(red,0,h+2.605,s*2.018,3.938,.261,.221);
    b.box(jade,0,h+2.438,s*2.018,3.72,.091,.234);
    b.box(cedar,0,h+2.192,s*2.018,3.71,.082,.154);
    if(b.near)for(let i=-8;i<=8;i++){
      b.box(0xa76b3c,.2*i,h+2.301,s*2.018,.035,.186,.056);
    }
    // Side bays close the exposed triangular ends above the lanterns.
    for(const side of signs){
      b.box(red,side*3.04,h+1.938,s*2.018,2.565,.238,.223);
      b.box(jade,side*3.04,h+1.768,s*2.018,2.524,.103,.144);
      b.box(cedar,side*3.04,h+1.531,s*2.018,2.534,.078,.102);
      if(b.near)for(let j=0;j<11;j++){
        b.box(oak,side*(2.04+j*.201),h+1.648,s*2.018,.058,.224,.104);
      }
    }
    b.box(cedar,s*4.263,h+2.01,0,.189,.236,4.562);
    b.box(cedar,s*1.764,h+2.67,0,.239,.241,4.634);
    b.solid(s*4.263,h+1.891,0,.19,.236,4.562,'lintel');
    b.solid(s*1.764,h+2.545,0,.24,.244,4.634,'lintel');
    b.roof(s*3.305,h+2.063,0,3.416,5.633,.852,{gable:false,edge:false});
  }
  b.roof(0,h+2.731,0,5.597,7.119,1.525,{turn:Math.PI*.5});
}
