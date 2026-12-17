import * as T from 'three/webgpu';
import {joinery,signs,STONE,PAVING,METAL,gum,ink,brass} from '../world/landmark-joinery.js';
import {registerWalkableRamp,registerWalkablePlatform} from '../walkable-surfaces.js';
import {gardenHills} from './garden-hills.js';

const ball=new T.SphereGeometry(1,8,5);
const {hypot,atan2,ceil,cos,sin,min,max,floor}=Math;
const ashlar=[0x948a78,0x897f6d,0x928574,0x9c927e,0x857d73,0x937f71];

function fence(m,x,y,run,rise,side){
  const {box,part}=m;
  const n=ceil(run/2.805),angle=-atan2(rise,run),length=hypot(run,rise);
  const rail=side>0?0x725041:0x74614c;
  box(0x706757,x,y+rise*.5-.143,.5*run,.326,.386,length,STONE,angle);
  box(0xaaa18a,x,y+rise*.5+.091,.5*run,.323,.099,length,STONE,angle);
  box(rail,x,y+rise*.5+.983,.5*run,.105,.102,length,0,angle);
  box(gum,x,y+rise*.5+.799,.5*run,.065,.078,length,0,angle);
  box(rail,x,y+rise*.5+.344,.5*run,.084,.085,length,0,angle);
  for(let k=0;k<=n;k++){
    const z=k*run/n,b=y+rise*k/n;
    box(0x8f8677,x,b+.168,z,.266,.33,.249,STONE);
    box(rail,x,b+.621,z,.158,1.037,.157);
    box(ink,x,b+1.064,z,.192,.068,.194);
    part(ball,brass,x,b+1.169,z,.054,.078,.054,0,0,0,METAL);
    if(k===n)continue;
    const d=run/n;
    m.solid(x,b-.535,z+d*.5,.291,1.624+rise/n,d+.096,'mountain-rail');
    for(let j=1;j<6;j++){
      box(rail,x,b+.569+(rise/n)*j/6,z+d*j/6,.041,.486,.047);
    }
  }
}

function landing(m,h,i){
  const {box}=m,t=h.stops[i],a=h.flights[i-1],b=h.flights[i],r=h.half;
  const u=t.x-h.x,v=t.z-h.z;
  m.frame(u,t.y,v);
  box(0x726753,0,-.602,0,r*2,1.027,r*2,STONE);
  box(0x998e7a,0,-.073,0,r*2,.146,r*2,PAVING);
  const outside=[a.turn,b.turn+Math.PI];
  for(const turn of outside){
    m.frame(u+(r-.172)*sin(turn),t.y,v+(r-.172)*cos(turn),turn);
    m.rail(0,0,0,2*r-.185,0x694434,.982);
    box(0xada28e,0,.084,0,2*r-.006,.166,.29,STONE);
  }
  const lampX=u+(r-.242)*(a.ux-b.ux),lampZ=v+(r-.242)*(a.uz-b.uz);
  m.frame(lampX,t.y,lampZ,b.turn);
  box(0x897d6a,0,.191,0,.593,.412,.619,STONE);
  box(0xa49984,0,.443,0,.676,.094,.674,STONE);
  box(gum,0,.899,0,.195,.881,.204);
  box(ink,0,1.326,0,.552,.124,.562);
  m.light(0,1.735,0,.223);
  for(const i of signs)for(const j of signs)box(ink,i*.214,1.721,j*.214,.035,.756,.035);
  box(gum,0,2.109,0,.549,.111,.554);
  box(0x444e4c,0,2.202,0,.735,.091,.726,STONE);
  box(0x4e5854,0,2.292,0,.516,.099,.526,STONE);
  m.part(ball,brass,0,2.419,0,.078,.14,.078,0,0,0,METAL);
  m.solid(0,0,0,.645,2.411,.645,'stair-lamp');
}

// Both flat treads at a flight's ends are at the landing elevations.
// Keep the indexing shared by sole contact, cloth clearance and geometry.
export function stepAt(f,v){
  return f.a.y+min(f.steps,max(0,floor(v/f.tread+1e-8)))*f.riser;
}

export function hillStairs(h){
  const m=joinery(true);
  for(let i=1;i<h.stops.length-1;i++)landing(m,h,i);
  for(const f of h.flights){
    const {u,v,turn,a,run,tread,rise}=f;
    m.frame(u-h.x,0,v-h.z,turn);
    for(let j=0;j<=f.steps;j++){
      const z=(j+.5)*tread,y=stepAt(f,z);
      const col=ashlar[(j+floor(u+v+32768))%ashlar.length];
      // A separate cap ends flush with the face of each riser.
      m.box(0x756d61,0,y-.395,z,h.half*2,.666,tread,STONE);
      m.box(col,0,y-.031,z,h.half*2,.062,tread,STONE);
    }
    for(const s of signs)fence(m,s*(h.half-.154),a.y,run,rise,s);
  }
  m.reset();
  return {geometry:m.finish(),site:m.site};
}

export function hillWalks(kit){
  kit.hillWalks=[];
  for(const h of gardenHills){
    const entry=kit.landmark(h.x,0,h.z,0,max(h.rx,h.rz),'garden-steps-'+h.name,()=>hillStairs(h));
    for(const t of h.stops.slice(1,-1)){
      registerWalkablePlatform(entry,{x:t.x-h.x,z:t.z-h.z,width:h.half*2,depth:h.half*2,
        exact:true,baseY:t.y-1.116,topY:t.y});
    }
    for(const f of h.flights){
      const anchor=new T.Object3D();
      anchor.position.set(f.u-h.x,0,f.v-h.z);
      anchor.rotation.y=f.turn;
      entry.add(anchor);
      registerWalkableRamp(anchor,{width:h.half*2,zStart:0,zEnd:f.run,yStart:f.a.y,yEnd:f.b.y,
        stepPad:0,treadHeight(u,v){
          if(Math.abs(u)>h.half+.00001||v<-.00001||v>f.run+.00001)return null;
          return stepAt(f,v);
        },
      });
    }
    kit.hillWalks.push({entry,h});
  }
}
