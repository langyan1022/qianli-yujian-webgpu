import {compileArcPolyline} from '../bianliang-traffic-graph.js';
import {courtRoute,courtRoster,roundCircuit} from './court-procession.js';
import {watchAt} from './academy-visitors.js';
import {houses,hall as g,riverDeckAt,houseOpen,place} from './panlou-plan.js';

const roles=['merchant','townsfolk','lady','scholar','lady','child','scholar','merchant','lady','townsfolk'];
const silk=[0x6f5e4e,0x855543,0x54634a,0xb18243,0x58444e,0x536764,0x86342c,0x4e4b42];
const deck=(x,z)=>riverDeckAt(x,z,g.base+g.high);

function arrivals(p){
  const busy=p.id==='pan';
  const lines=[];
  for(const s of [-1,1]){
    const entry=courtRoute('entrance',0,s,28.675,5.732,
      [[1.904,.644,28.675],[1.816,.677,19.174],[1.925,.661,5.732]],6,1.021+.061*s);
    watchAt(entry,20.611,0,1.83,2.817);
    const lane=busy?8.583:12.313,r=p.id==='peach'?.526:.657;
    const start=p.id==='peach'?28.416:25.698;
    const aisle=courtRoute(busy?'stalls':p.id==='peach'?'wisteria':'poetry',0,s,start,6.032,
      [[lane,r,start],[lane,r,6.032]],busy?7:5,.91-.043*s);
    const look=busy?(s<0?13.102:18.736):16.187;
    watchAt(aisle,aisle.poly.totalLen*.5+look-6.032,s*(busy?11.78:14.11),look,busy?3.162:3.892);
    // Stop only on the landing, never in the middle of a rising flight.
    const a=g.flightX,b=g.axis-.347;
    const rise=courtRoute('stairs',0,s,10.884,b,
      [[a,.583,10.884],[a,.583,b]],3,.717-.047*s);
    watchAt(rise,10.884-b+.899,0,g.axis,1.963);
    rise.floor=deck;
    lines.push(entry,aisle,rise);
  }
  const x=12.263,z=5.982,y=g.axis;
  const balcony={id:'balcony',count:9,pace:.84,floor:deck,
    poly:roundCircuit([[-x,y+z],[x,y+z],[x,y-z],[-x,y-z]],1.288)};
  watchAt(balcony,12.708,0,23.081,4.925);
  lines.push(balcony);
  for(const line of lines){
    line.music=true;
    line.site=p;
    line.shift=h=>houseOpen(p,h)?h<7.31||h>22.38?0:
      h<9.316||h>21.18?1:h>14.363&&h<16.33?2:3:-1;
    const xy=([u,v])=>{
      const at=place(p,u,v);
      return [at.x,at.z];
    };
    line.poly=compileArcPolyline(line.poly.points.map(xy));
    const w=line.watch;
    [w.x,w.z]=xy([w.x,w.z]);
  }
  return lines;
}

export function riverVisitors(small=false){
  const routes=houses.flatMap(arrivals);
  return courtRoster(small,routes).map((p,i)=>{
    const role=roles[(i+Math.floor(i/3)+2)%roles.length];
    return {...p,role,tint:silk[i%silk.length],phase:i*2.412%(2*Math.PI),
      scale:(role==='child'?1.124:1.298)+.05*Math.sin(i*2.186),
      carryLantern:i%6===2&&role!=='child'&&p.court.id!=='stairs'};
  });
}
