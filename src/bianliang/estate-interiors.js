import {joinery,signs,half,gum,ink,brass,CLOTH,PAINT,METAL} from '../world/landmark-joinery.js';
import {homePlaces,residence as g,atEstate} from './estate-plan.js';
import {foldingScreen} from './landscape-screen.js';
import {furnishingKit} from './furnishing-kit.js';
import {teapoy} from './music-seats.js';
import {silkBench} from './silk-bench.js';
import {brocades} from './music-brocade.js';
import {footed,scroll} from './court-cabinetry.js';

const {axis,centre,low,high,rise,rear}=g;
const shelves=['shelf','folios','crockery'];

function chest(m,x,y,z,i){
  const {box}=m;
  footed(m,x,z,y,2.751,.761,.952);
  for(let j=-1;j<=1;j++){
    for(const s of signs){
      const v=y+.431+s*.181;
      box(0x864e2e,x+j*.857,v,z+.386,.843,.351,.046);
      box(ink,x+j*.857,v,z+.417,.229,.114,.048);
      box(brass,x+j*.857,v,z+.449,.118,.083,.072,METAL);
    }
  }
  for(let j=0;j<4;j++)scroll(m,x-.793+j*.171,y+1.034,z,.601);
  for(let j=0;j<i+3;j++){
    const t=.988+j*.056;
    box(j%2?0x595c4d:0x415358,x+.673,y+t,z,.495,.057,.628,CLOTH);
    box(0xceb68d,x+.674,y+t,z+.042,.483,.038,.571,CLOTH);
  }
}

// Light screens and turned objects are shared across addresses. The
// corner bookcases and the two outside lodges leave the axial doors free.
function furnish(kit,inventory,runner,p,places){
  const m=joinery(true),{box}=m;
  const set=inventory(m,'home'+p.style),mount=[];
  const offset=rear-centre;
  const pic=(x,y,z,w,h,seed)=>mount.push(foldingScreen(m,x,y,z,w,h,seed));
  for(const s of signs){
    const seed=(p.i*.31+(s>0?.41:.57))%1;
    const i=(p.variant+(s>0?1:0))%3;
    pic(5.274*s,rise,-3.016,5,3.026,seed);
    chest(m,8.741*s,rise,-2.928,i);
    set.put('lamp',2.493*s,rise,2.998);
    set.put('lamp',8.894*s,rise,2.671);
    set.put(shelves[i],9.505*s,rise,-.128,-s*half);
    set.put('lamp',7.762*s,high,offset+2.588);
    set.put('lamp',7.729*s,low,offset+2.562);
    set.put(shelves[(i+1)%3],5.582*s,low,offset-2.734);
    set.put(s>0?'shelf':'folios',5.777*s,high,offset-2.64);
    if(s===p.sign*p.side)chest(m,s*4.755,high,offset+2.593,i);
    // Gilt brackets hold a gathered valance above each end of the rug.
    for(let j=-2;j<=2;j++){
      box(gum,5.542*s,rise+4.444,j*1.517,6.762,.183,.142);
      box(brass,5.542*s,rise+4.339,j*1.517,.438,.056,.216,METAL);
    }
    box(p.tone.drape,s*2.984,rise+3.922,0,.182,.764,6.134,CLOTH);
    box(0xc59452,s*2.984,rise+3.582,0,.211,.047,6.142,PAINT);
    for(let j=0;j<33;j++){
      box(j%3===1?p.tone.drape:0x5c3029,s*2.984,rise+3.941,(j-16)*.186,.244,.81,.071,CLOTH);
    }
  }
  pic(0,high,offset-2.761,6,2.873,(p.i*.233+.15)%1);
  chest(m,0,low,offset-2.751,p.variant);
  for(const [u,h,v,yaw] of [...places.writing,places.steward]){
    set.put('writing',p.sign*(u-axis),h,v-centre,yaw);
  }
  // Documents are sorted on one side of the gate. The other lodge
  // holds deliveries. The desk faces the visitor instead of the wall.
  chest(m,p.sign*17.741,g.yard,23.771-centre,p.style);
  for(const s of signs){
    const x=p.sign*s*17.741,z=18.068-centre;
    box(ink,x,g.yard+.174,z,1.848,.347,1.105);
    box(0x754222,x,g.yard+.371,z,1.911,.073,1.185);
    m.solid(x,g.yard,z,1.9,.434,1.18,'cedar-case');
    for(let j=-2;j<=2;j++)scroll(m,x+.21*j,g.yard+.486,z,.88);
    set.put('lamp',x+1.098*p.sign*s,g.yard,17.637-centre);
  }
  const {x,z}=atEstate(p,axis,centre);
  kit.landmark(x,g.base,z,0,36,'estate-furniture',()=>({
    geometry:m.finish(),site:m.site,
    bind(root,material){
      set.mount(root,material);
      for(const leaf of mount)leaf(root,kit.paint);
      for(const s of signs)runner(root,s*5.54,rise+.008,0,2.276,s===p.side,48);
    },
  }));
}

export function estateInteriors(ctx){
  const kit=ctx.palaces;
  const inventory=furnishingKit(ctx.settlementLight);
  const runner=brocades(ctx.settlementLight);
  const tea=[teapoy(3),teapoy(11),teapoy(27)];
  const stands=tea.map((_,i)=>silkBench(ctx.settlementLight,i));
  return p=>{
    const plan=homePlaces(p);
    furnish(kit,inventory,runner,p,plan);
    const place=([u,y,v],name,form)=>{
      const {x,z}=atEstate(p,u,v);
      kit.landmark(x,g.base+y,z,0,2.258,name,()=>form);
    };
    place(plan.stitches,'estate-silk-bench',stands[p.style]);
    for(const [i,at] of plan.tea.entries())place(at,'estate-tea',tea[(p.variant+i)%3]);
  };
}
