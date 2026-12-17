import {fieldPath} from './paddy-paths.js';

const {abs,hypot,min,atan2,PI}=Math;

function room(plot) {
  const {midX:x,midZ:z,p00,p10,p11,p01}=plot;
  const corners=[p00,p10,p11,p01];
  return min(...corners.map(([a,b],i)=>{
    const [c,d]=corners[(i+1)%4];
    return abs((c-a)*(z-b)-(d-b)*(x-a))/(hypot(c-a,d-b)||1);
  }));
}

// Choose a fallow plot for the buffalo and a neighbouring one at the
// transplanting stage. Keep a short open lane between the rows for feet.
export function fieldWork(plots,seed,rank) {
  if(!plots.length)return null;
  for(const p of plots) {
    p.room=room(p);
    p.roll=rank(p);
  }
  const merit=p=>min(7,p.room)+(p.roll<.16?2.33:0);
  const fallow=plots.reduce((a,b)=>merit(a)>=merit(b)?a:b);
  const {midX:x,midZ:z,waterY}=fallow;
  const others=plots.filter(p=>p!==fallow && p.room>1.9);
  const score=p=>min(5,p.room)-hypot(p.midX-x,p.midZ-z)*.091+
    (p.roll>=.16&&p.roll<.58?1.58:0);
  const nursery=others.length ? others.reduce((a,b)=>score(a)>=score(b)?a:b) : null;
  const r=min(3.95,fallow.room-2.32);
  const phase=(abs(seed*13.721)%1)*PI*2;
  const base={scale:.925+.062*Math.cos(phase),phase,tint:0xffffff,
    isWilderness:false,paddy:true,bed:waterY-.073};
  const ox=fallow.room<1.86 ? null : r<1.54 ?
    {...base,mode:'static',x,y:base.bed,z,yaw:phase} :
    {...base,mode:'orbit',cx:x,cz:z,rx:r,rz:r*.893,speed:.44+.08*Math.sin(phase)};
  let line;
  if(nursery) {
    const {midX,midZ,p00,p10}=nursery;
    const u=p10[0]-p00[0],v=p10[1]-p00[1],size=hypot(u,v)||1;
    line={x:midX,z:midZ,dx:u/size,dz:v/size,half:min(3.6,nursery.room-1.05),water:nursery.waterY};
  }
  return {fallow,nursery,site:{seed,x,z,ox,line},open(sx,sz){
    const dx=sx-line.x,dz=sz-line.z;
    return abs(dx*line.dx+dz*line.dz)<line.half+.446 && abs(dx*line.dz-dz*line.dx)<.409;
  }};
}

function watchBank(site,ground,heroHeight) {
  const fields=ground.fields;
  let best=null,top=-Infinity;
  for(const edge of site.banks) {
    if(edge.length<4)continue;
    const [x,z]=edge[edge.length>>1];
    const dist=hypot(x-site.x,z-site.z);
    const score=min(hypot(edge.at(-1)[0]-edge[0][0],edge.at(-1)[1]-edge[0][1]),17)-dist*.734;
    if(score<top)continue;
    // Stay off the end junctions. Work next to the basin, not on a
    // sluice handle, by the wheel or on a bridge over the water.
    const points=edge.slice(1,-1).map(([a,b])=>[a,heroHeight(a,b),b]);
    let clear=true;
    for(let i=0;i<points.length-1&&clear;i++) {
      const [ax,ay,az]=points[i],[bx,by,bz]=points[i+1];
      if(abs(ay-by)>.142||ground.collisionGuard?.segmentHitsObstacle(ax,az,bx,bz,.342,'walker')) {
        clear=false;
        break;
      }
      const n=Math.ceil(hypot(bx-ax,bz-az)/.38);
      for(let j=0;j<=n;j++) {
        const u=ax+(bx-ax)*j/n,v=az+(bz-az)*j/n;
        if(fields.flooded(u,v)||abs(fields.sample(u,v)-ay)>.137||
          ground.fieldCrossings?.some(d=>(u-d.x)**2+(v-d.z)**2<2.16**2)) {
          clear=false;
          break;
        }
      }
    }
    if(!clear)continue;
    const turn=atan2(site.x-x,site.z-z);
    const path=fieldPath(points,{turn,speed:1.014,pause:4.821,phase:abs(.617*site.seed)%1,
      opens:5.28,closes:19.61,purpose:'inspect-rice'});
    if(path.length<2.35)continue;
    best=path;top=score;
  }
  return best;
}

export function paddyRounds(ground,heroHeight) {
  const trips=[];
  for(const site of ground.riceWork??[]) {
    const bank=watchBank(site,ground,heroHeight);
    if(bank)trips.push(bank);
    if(!site.line)continue;
    const {x,z,dx,dz,half,water}=site.line;
    const points=[-half,0,half].map(t=>[x+t*dx,water,z+t*dz]);
    const path=fieldPath(points,{turn:atan2(-dz,dx),speed:.624,pause:8.125,wade:.073,
      phase:abs(.3791*site.seed)%1,opens:5.91,closes:18.844,purpose:'plant-rice'});
    if(points.every(([a,,b])=>ground.fields.flooded(a,b)))trips.push(path);
  }
  return trips;
}

// A worker on a narrow dyke must wait instead of stepping into the ditch.
// Delay the path clock, as for a conversation, so resuming never teleports.
export function waitOnBank(actor,hero,dt){
  const a=actor.userData;
  a.waiting=false;
  if(!hero||dt<=0)return;
  const {x,y,z}=actor.position;
  const dx=hero.x-x,dz=hero.z-z;
  if(Math.abs(hero.y-y)>1.46||dx*dx+dz*dz>1.66**2)return;
  const s=Math.sin(a.heading),c=Math.cos(a.heading);
  if(dx*s+dz*c<.12||Math.abs(dx*c-dz*s)>.81)return;
  a.waiting=true;
  a.restTime=(a.restTime??0)+dt;
}
