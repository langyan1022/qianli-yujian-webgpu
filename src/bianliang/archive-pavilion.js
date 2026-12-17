import {half,signs,ink,brass,gum,PAINT,METAL} from '../world/landmark-joinery.js';
import {hippedRoof} from './palace-roofs.js';

const {sin,cos,round,min,max}=Math;
const red=0x813524,rail=0x933f2b,slate=0x28524e,umber=0x442b20,blue=0x24444a;

export const storeyRise=2.876;
const storeyHeight=5.958;
export const storeyLift=storeyRise+storeyHeight;

function balustrade(m,x,y,z,w){
  const {box}=m;
  box(rail,x,y+.998,z,w,.139,.179,PAINT);
  box(gum,x,y+.214,z,w,.128,.127);
  box(red,x,y+.834,z,w,.079,.143,PAINT);
  for(let i=-1;i<=1;i++){
    const u=x+w*i/3,span=w/3;
    box(0x713527,u-span*.5,y+.555,z,.075,.762,.101,PAINT);
    for(const s of signs)for(const t of signs){
      m.strut([u,y+.541+.276*s,z],[u+span*.467*t,y+.541,z],.066,.078,rail,PAINT);
    }
    box(0xab7946,u,y+.543,z,.097,.117,.095,METAL);
  }
}

function room(m,details,p,base,w,d,k){
  const {box}=m;
  const h=storeyHeight,walk=1.844;
  const wall=h-1.293;
  box(0x413028,0,base+h*.5-.311,0,w-2*walk,h+.712,d-2*walk);
  box(ink,0,base-.124,0,w+.586,.528,d+.613);
  box(0x785140,0,base+.147,0,w+.722,.107,d+.752);
  box(umber,0,base+h-.388,0,w+2.438,.493,d+2.45);
  for(let side=0;side<4;side++){
    const yaw=side*half,ox=sin(yaw)*(side%2?w:d)*.5,oz=cos(yaw)*(side%2?w:d)*.5;
    const width=side%2?d:w,cols=max(3,2*round((width/5.331-1)*.5)+1);
    const gap=width/cols;
    m.frame(ox,base,oz,yaw);
    details.face(ox,base,oz,yaw);
    box(red,0,-.257,.283,width+.751,.273,.215,PAINT);
    box(blue,0,-.493,.114,width+.534,.234,.271,PAINT);
    box(slate,0,h-.796,0,width+.454,1.322,.364,PAINT);
    box(gum,0,h-1.438,0,width+.646,.187,.513);
    box(0xb48852,0,h-1.513,.25,width+.666,.054,.057,METAL);
    box(red,0,h-.452,1.279,width+2.951,.183,.227,PAINT);
    box(blue,0,h-.301,1.879,width+3.987,.199,.156,PAINT);
    for(let i=0;i<=cols;i++){
      const x=i*gap-width*.5;
      if(side%2===0||i!==0&&i!==cols){
        box(red,x,wall*.5,0,.325,wall,.325,PAINT);
        box(gum,x,.361,0,.42,.315,.42);
        details.add('corbel',x,wall-.085,0,.666);
        details.add('corbel',x,-.863,-.117,.442,.389,.494);
      }
      if(i===cols)continue;
      const end=min(x+gap,width*.5-walk+.064),start=max(x,-width*.5+walk-.064);
      const mid=x+gap*.5,bay=end-start,u=(end+start)*.5;
      details.add('beam',mid,h-1.192,.132,(gap-.257)/6,.673,.674);
      details.add('corbel',mid,wall+.053,.017,.527);
      box(0x74321f,u,.792,-walk+.08,bay,1.246,.178,PAINT);
      box(gum,u,1.392,-walk+.19,bay,.156,.166);
      box(p.paper,u,2.858,-walk+.061,bay-.167,2.876,.085,-round(bay/.132));
      const panes=max(2,round(bay/1.186));
      for(let j=0;j<=panes;j++){
        box(j%panes?gum:red,start+j*bay/panes,2.473,-walk+.142,j%panes?.079:.183,4.32,.125);
      }
      box(ink,u,3.723,-walk+.159,bay,.097,.169);
      box(slate,u,wall-.233,-walk+.157,bay,.337,.177,PAINT);
      balustrade(m,mid,.211,.214,gap);
      if((i===0||i+1===cols)&&!(side%2)){
        const r=.339;
        box(brass,mid,wall-.337,.283,.122,.074,1.482,METAL);
        details.add('lantern',mid,wall-1.133,.917,r);
        m.site.lights.push([ox+cos(yaw)*mid+sin(yaw)*.917,base+wall-1.133,
          oz-sin(yaw)*mid+cos(yaw)*.917,r]);
      }
    }
    if(!(side%2)){
      for(const s of signs)details.add('windBell',s*(width*.5+2.285),h+.16*k,2.29,.843);
    }
  }
  m.reset();
}

// A narrow waist holds the gallery above the lower roof. Tier elevations
// are also used by the hall's roof collision volume.
export function archivePavilion(m,detail,p,wide,deep){
  let w=p.w-6.796,d=p.d-5.713,e=p.eaves;
  const k=p.k;
  for(let i=0;i<p.levels;i++){
    const width=i===0?wide:w+7.38,depth=i===0?deep:d+6.911;
    if(i>0){w-=2.424;d-=1.912;}
    hippedRoof(m,detail,e,width,depth,storeyRise,p.tile,p.glaze,w-.396,d-.421);
    room(m,detail,p,e+storeyRise,w,d,k);
    e+=storeyLift;
  }
  hippedRoof(m,detail,e,w+5.861,d+5.866,p.high,p.tile,p.glaze);
}
