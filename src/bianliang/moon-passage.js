import * as T from 'three/webgpu';
import {joinery,signs,ink,STONE,LIME} from '../world/landmark-joinery.js';
import {coping} from './garden-boundary.js';

const {PI,sin,cos,asin,sqrt,round}=Math;
const rise=1.467,radius=1.812,lip=radius+.261;
const top=3.989,span=2.417;
const grey=[0x776d60,0x887f6f,0x7f7567,0x857968,0x8e816d];

function slab(m,outline,depth,color,finish){
  const src=new T.Shape(outline.map(([x,y])=>new T.Vector2(x,y)));
  const geom=new T.ExtrudeGeometry(src,{depth,bevelEnabled:false});
  geom.translate(0,0,-depth*.5);
  m.surface(geom,color,false,1,finish);
  geom.dispose();
}

// Cut the bottom of the ring flush with the paving. The same arc
// defines the masonry, the limits of the walk and the overhead lintel.
function portal(m){
  const angle=asin(rise/radius),arc=PI+angle*2,at=(a,r)=>[cos(a)*r,rise+r*sin(a)];
  const shape=[[span,0],[span,top],[-span,top],[-span,0]];
  const count=33;
  for(let i=0;i<=count*2;i++)shape.push(at(PI+angle-arc*i/(count*2),radius+.116));
  slab(m,shape,.569,0xccbf9f,LIME);
  for(let i=0;i<count;i++){
    const a=-angle+arc*i/count+.003,b=a+arc/count-.006;
    const stone=[at(a,radius),at((a+b)*.5,radius),at(b,radius),at(b,lip),at((a+b)*.5,lip),at(a,lip)];
    slab(m,stone,.692+.012*sin(i*31),grey[(i*3)%5],STONE);
  }
  for(const [r,d,hue] of [[radius+.016,.723,0x585546],[lip-.011,.639,0x786b59]]){
    const band=[];
    for(let i=0;i<=80;i++)band.push(at(-angle+arc*i/80,r));
    for(let i=80;i>=0;i--)band.push(at(-angle+arc*i/80,r+.038));
    slab(m,band,d,hue,STONE);
  }
  const left=h=>sqrt(radius**2-(h-rise)**2);
  for(const s of signs){
    const y=i=>i<9?rise*i/9:rise+radius*sin((i-9)*PI/22);
    for(let i=0;i<20;i++){
      const a=y(i),h=y(i+1);
      const edge=left((a+h)*.5);
      m.solid(s*(span+edge)*.5,a,0,span-edge,h-a,.699,'moon-jamb');
    }
  }
  m.solid(0,rise+radius,0,span*2,top+.267-rise-radius,.789,'moon-crown');
}

// Open timber tracery, so the tree behind the wall is visible from
// the lane. Clip the diagonals at the inside edges of the sash.
function screen(m,x,w){
  const {box,strut}=m;
  const a=w*.5-.163,b=.771,y=2.071;
  for(const s of signs){
    box(ink,x+s*(a+.08),y,0,.16,b*2+.318,.467);
    box(0x534739,x,y+s*(b+.08),0,2*a,.16,.466);
    for(const t of signs){
      box(0x927e57,x+s*(a+.034),y,.232*t,.034,2*b+.079,.052);
      box(0x927e57,x,y+s*(b+.038),.23*t,2*a,.04,.053);
    }
  }
  const pitch=.432;
  for(const s of signs){
    for(let j=-8;j<=8;j++){
      const c=pitch*j;
      const u=Math.max(-a,c-b),v=Math.min(a,c+b);
      if(v-u<.016)continue;
      strut([x+u,y+(u-c)*s,s*.026],[x+v,y+(v-c)*s,s*.026],.049,.057,0x514034);
    }
  }
}

function wings(m,length,windows){
  const {box}=m;
  const n=Math.max(1,round((length*.5-span)/3.897));
  const step=(length*.5-span)/n;
  for(const s of signs){
    const w=length*.5-span,x=s*(span+w*.5);
    m.solid(x,-.49,0,w,top+.777,.651,'moon-wall');
    box(0x746a56,x,-.036,0,w,.877,.624,STONE);
    box(0x908373,x,.418,0,w,.124,.743,STONE);
    const base=windows?1.142:top;
    box(0xcfc2a2,x,(base+.45)*.5,0,w,base-.45,.553,LIME);
    if(!windows)continue;
    box(0xcdbe9e,x,(top+3)*.5,0,w,top-3,.553,LIME);
    for(let i=0;i<n;i++){
      const u=s*(span+step*(i+.5)),h=1.858;
      const win=Math.min(2.718,step*.713),d=(step-win)*.5;
      for(const k of signs){
        box(i%2?0xccbc9c:0xccbd9e,u+k*(win+d)*.5,2.071,0,d,h,.553,LIME);
      }
      box(0x8c806e,u,base-.034,0,win+.278,.126,.719,STONE);
      box(0x857967,u,3.049,0,win+.278,.103,.666,STONE);
      screen(m,u,win);
    }
  }
}

export function moonPassage(length=12.786,windows=true){
  const m=joinery(true);
  portal(m);
  wings(m,length,windows);
  m.box(ink,0,top-.146,0,length,.232,.709);
  m.box(0x494b44,0,top+.129,0,length,.252,.316,STONE);
  coping(m,length+.327,.814,top+.381,.368);
  return {geometry:m.finish(),site:m.site};
}
