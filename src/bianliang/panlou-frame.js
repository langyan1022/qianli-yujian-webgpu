import {signs,ink,gum,brass,cedar,half,PAINT,METAL} from '../world/landmark-joinery.js';
import {hang} from './music-gate.js';
import {beadFringe,swag,streamer} from './wine-drapery.js';
import {hall} from './panlou-plan.js';

const {abs,cos,sin,ceil}=Math;
const cinnabar=0x732819,light=0xa57243;

function pane(m,site,x,w,h){
  const {box}=m,base=.936;
  const z=.011,top=h-1.262;
  box(site.pillar,x,.435,0,w,.872,.194,PAINT);
  box(ink,x,.865,.035,w+.041,.124,.256);
  box(site.trim,x,h-.526,0,w,1.084,.173,PAINT);
  m.screen(x,(base+top)/2,z,w-.133,top-base,site.paper);
  m.screen(x,h-.644,.084,w-.131,.636,0x967145);
  m.solid(x,0,0,w,h,.238,'panlou-window');
  if(!m.near)return;
  for(const f of signs){
    const v=f*.111;
    const n=Math.max(2,ceil(w/1.256));
    for(let j=0;j<n;j++){
      const u=x+w*((j+.5)/n-.5);
      box(gum,u,.457,v,w/n-.103,.592,.071);
      box(cinnabar,u,.462,v*1.283,w/n-.194,.464,.046,PAINT);
      if(site.id==='peach'){
        for(const a of signs)box(brass,u+a*.096,.457,v*1.57,.227,.018,.012,METAL,0,0,-a*.459);
      }else box(site.trim,u,.457,v*1.59,.229,.227,.015,PAINT,0,0,half*.5);
    }
    for(const y of [top+.092,h-.241,base-.066]){
      box(gum,x,y,v,w,.117,.107);
      box(brass,x,y+.019,v*1.479,w-.045,.02,.023,METAL);
    }
  }
}

function foldingDoors(m,site,x,w,h,grand){
  const {box}=m;
  const ht=h-1.109;
  for(const s of signs){
    // Offset open leaves in pairs. Set the hard stop on the jamb,
    // not across the space where a visitor steps into the room.
    const u=x+s*(w*.5-.277);
    box(gum,u,ht*.5,0,.184,ht,.324);
    m.solid(u,0,-.093,.414,h,.568,'panlou-jamb');
    if(!m.near)continue;
    for(let j=0;j<2;j++){
      const a=u+s*(j-.5)*.19,b=-.154+j*.103;
      box(site.red,a,ht*.5,b,.16,ht,.465,PAINT);
      box(ink,a,.564,b+.246,.166,.778,.052);
      for(let k=0;k<7;k++){
        box(j?cedar:brass,a,ht-.387-k*.278,b+.239,.074,.044,.038,METAL);
      }
    }
  }
  m.screen(x,h-.576,.015,w-.193,.751,site.paper);
  box(gum,x,ht,0,w,.209,.273);
  m.solid(x,ht-.102,0,w,h-ht+.106,.287,'panlou-lintel');
  if(m.near&&grand)beadFringe(m,x,ht-.066,.166,w-.76,.325);
}

export function partitions(m,site,side,upper){
  const angle=side*half,short=side%2===1;
  const floor=upper?hall.high:hall.low,h=(upper?11.358:5.671)-floor;
  const span=short?(upper?4.596:5.359):(upper?10.543:11.614);
  const depth=short?(upper?10.543:11.614):(upper?4.596:5.359);
  const count=short?3:5,w=span*2/count;
  m.frame(depth*sin(angle),floor,depth*cos(angle),angle);
  const {box}=m;
  for(let j=0;j<count;j++){
    const i=j-(count-1)*.5,x=i*w;
    const door=i===0&&(upper||!short)||!side&&abs(i)===2;
    if(door)foldingDoors(m,site,x,w,h,!short&&i===0&&!side);
    else pane(m,site,x,w,h);
    if((!short&&abs(i)===1)||(short&&i!==0)){
      for(const s of signs)box(site.pillar,x+s*(w*.5-.181),h*.5,.084,.136,h,.253,PAINT);
    }
  }
  for(let j=short?1:0;j<=(short?count-1:count);j++){
    m.post(-span+j*w,0,0,h,.162,site.pillar);
  }
  box(ink,0,h-.083,0,2*span+.381,.252,.4);
  m.reset();
}

function galleryRail(m,site,a,b,z){
  const w=b-a;
  if(w<.081)return;
  const x=(a+b)*.5,n=Math.max(1,Math.round(w/1.651));
  const {box,strut}=m;
  m.solid(x,0,z,w,1.117,.132,'panlou-rail');
  if(!m.near){
    box(site.red,x,1.033,z,w,.129,.152,PAINT);
    box(site.pillar,x,.143,z,w,.144,.148,PAINT);
    return;
  }
  for(const [y,h,d,tone] of [[.144,.128,.138,site.pillar],[.319,.081,.093,site.trim],
    [.843,.083,.119,ink],[1.033,.107,.152,site.red],[1.107,.041,.113,light]]){
    box(tone,x,y,z,w,h,d,PAINT);
  }
  for(let j=0;j<=n;j++){
    const u=a+w*j/n;
    box(site.red,u,.597,z,.118,1.196,.123,PAINT);
    box(brass,u,1.177,z,.139,.061,.139,METAL);
    if(j===n)continue;
    const edge=w/(2*n),c=u+edge;
    for(const s of signs){
      const p=c+edge*s*.316;
      box(site.pillar,p,.579,z,.065,.559,.077);
      for(const e of signs){
        strut([c,.579+e*.203,z],[p,.579,z],.056,.069,cedar);
        strut([p,.579,z],[c+s*edge,.579+e*.213,z],.052,.068,cedar);
      }
    }
    box(site.trim,c,.579,z,.196,.196,.098,PAINT,0,0,half*.5);
  }
}

export function bayEdges(span,upper){
  // Span the three doorways and flights. An even five-bay grid
  // would put two posts in the middle of the outer stairs.
  const b=upper?6.18:6.872,c=upper?10.981:11.816,d=upper?2.811:3.062;
  return [-span,-c,-b,-d,d,b,c,span];
}

// The open side bay meets the two landings. Only the outer spans get
// railings here. An uninterrupted inner walk goes around the rooms.
export function colonnade(m,details,site,side,upper){
  const floor=upper?hall.high:hall.low;
  const angle=side*half,short=side%2===1;
  const u=upper?hall.upperX:hall.halfX,v=upper?hall.upperZ:hall.halfZ;
  const span=(short?v:u)-.359,depth=(short?u:v)-.359;
  const h=(upper?11.096:5.302)-floor;
  const edges=short?[-span,-span/3,span/3,span]:bayEdges(span,upper);
  const n=edges.length-1;
  const ox=sin(angle)*depth,oz=cos(angle)*depth;
  m.frame(ox,floor,oz,angle);
  details.face(ox,floor,oz,angle);
  const {box}=m;
  if(upper){
    if(!short)galleryRail(m,site,-span,span,.116);
    else for(const s of signs)galleryRail(m,site,s<0?-span:2.349,s<0?-2.349:span,.116);
    box(site.red,0,-.136,.289,span*2+.727,.241,.206,PAINT);
    box(site.trim,0,-.337,.253,span*2+.766,.131,.206,PAINT);
    box(brass,0,-.233,.377,span*2+.743,.03,.03,METAL);
  }
  box(ink,0,h-.059,0,span*2+.489,.581,.376);
  box(site.pillar,0,h+.179,.091,span*2+.571,.137,.324,PAINT);
  box(site.trim,0,h-.27,.068,span*2+.576,.176,.376,PAINT);
  box(brass,0,h-.262,.263,span*2+.507,.032,.021,METAL);
  for(let j=0;j<=n;j++){
    const x=edges[j];
    if(!short||j&&j<n){
      const r=upper?.166:.208;
      m.post(x,0,0,h-.093,r,site.pillar);
      details.add('columnBase',x,0,0,r*1.166);
      for(const q of signs)box(site.red,x,h-.558+.131*q,0,r*2.28,.086,r*2.353,PAINT);
    }
    // The apron roof is shallower than the high roof. Lower and
    // compress the outer brackets until their last block meets its soffit.
    const rise=upper?.546:.502,base=upper?h-.36:h-.545;
    details.add('corbel',x,base,0,.576,rise,.618);
    if(j===n||!m.near)continue;
    const w=edges[j+1]-x,mid=x+w*.5,centre=abs(mid)<.01;
    details.add('beam',mid,h-.222,.122,(w-.372)/6,.695,.668);
    if(upper||!side)details.add('corbel',mid,base+.157,.051,.396,rise-.099,.41);
    const garland=!centre&&(side===0||site.id==='peach'&&short&&upper);
    if(garland){
      const drop=site.id==='peach'?1.018:site.id==='tune'?.754:.867;
      swag(m,mid,h-.231,.224,w-.286,drop,site.cloth);
      if(upper)swag(m,mid,h-.122,.277,w-.523,drop*.623,site.trim);
      if(!side){
        const s=Math.sign(mid);
        streamer(m,x+(s>0?w-.111:.111),h-.197,.246,.362,2.288,site.cloth);
      }
    }
    if(!centre&&(!short||j===0||upper)){
      for(const f of side===0&&site.id==='pan'?signs:[1]){
        const a=mid+f*(side===0?.348:.117)*w;
        box(ink,a,h-.126,.263,.081,.088,.837);
        hang(m,a,h-.125,.679,upper?.274:.298,.286);
      }
    }
  }
  m.reset();
}
