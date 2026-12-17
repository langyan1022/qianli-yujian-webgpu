import {sampleArcPolyline} from '../bianliang-traffic-graph.js';
import {courtRoute,walkCourt} from './court-procession.js';
import {goldIsland,jadeIsland,dock,wharfPiers} from './western-lakes.js';

const {PI,sin,cos}=Math;
const family=['scholar','merchant','lady','child','townsfolk','lady',
  'merchant','scholar','lady','townsfolk','child','lady'];
const silks=[0x934331,0x956c42,0x457c77,0xdac499,0xa25551,0x4e7351,
  0x586a80,0xb88449,0x7c9069,0xedc888,0x765462,0x486465];

export function westernRoutes(){
  // A narrow two-way passage through the two gates. On the open spans
  // let each party drift nearer the parapet before returning to the axis.
  const runs=[
    courtRoute('jinming',goldIsland.z,1,-1523,-1740.13,[
      [0,1.91,-1523],[0,1.263,-1533],[0,1.427,-1575],
      [0,1.117,-1611],[0,.915,-1617],[0,.915,-1623],
      [0,1.427,-1633],[0,1.36,-1667],[0,.876,-1677],[0,.876,-1692],
      [0,.731,-1702],[0,.731,-1718],[0,.891,-1728],[0,.91,-1740.13],
    ],31,1.129,true),
    courtRoute('qionglin',jadeIsland.z,1,-1526,-1686.66,[
      [0,1.481,-1526],[0,1.092,-1543],[0,1.276,-1596],
      [0,1.197,-1652],[0,.837,-1677],[0,.773,-1686.66],
    ],23,1.072,true),
  ];
  for(const [i,p] of wharfPiers.entries()){
    const x=p.x+dock.x;
    runs.push(courtRoute('wharf-'+i,x,1,275.746,240.966,[
      [0,.494,275.746],[0,.468,248],[0,.53,240.966],
    ],i%3===0?2:1,.816+i*.059));
  }
  // Keep clear of patrol turns, the visitors waiting on the octagons
  // and the heavy cart road between the two gardens.
  runs.push(
    courtRoute('gold-inlet',-1524,1,354.3,277.18,[
      [0,.982,354.3],[0,.885,339],[0,.993,316],[0,.866,293],[-.573,.853,277.18],
    ],12,1.038),
    courtRoute('quay-walk',238,1,-1542.88,-1667.48,[
      [18.429,.857,-1542.88],[16.239,.87,-1558],[14.395,.768,-1583],
      [8.742,.972,-1611],[3.923,.911,-1637],[.8,.754,-1656],[.351,.681,-1667.48],
    ],16,1.155,true),
    courtRoute('drum-walk',-1537,1,505.728,461.718,[
      [.533,.876,505.728],[-.644,.894,491],[-.86,.791,471],[.096,.843,461.718],
    ],7,1.057),
    courtRoute('orchard-inlet',-1526,1,691.664,535.241,[
      [.631,.915,691.664],[-.48,.813,672],[0,.971,659],[0,.84,636],[0,.951,613],
      [-.836,.975,591.69],[-3.972,.93,571],[-8.71,.82,555],[-10.19,.829,535.241],
    ],22,1.076),
  );
  return runs;
}

export function lakeVisitors(small=false){
  const people=[];
  function add(role,location,heading,tier,zone,circuit=null,distance=0){
    const index=people.length,phase=(index*.7548776662%1)*2*PI;
    const [x,z]=location,a=heading;
    const vessel=zone==='dock';
    const scale=(role==='child'?1.143:vessel?1.294:1.262)+.043*sin(phase);
    people.push({lake:zone,role,tier,phase,scale,
      tint:silks[(index*7+Math.floor(index/3)+5)%silks.length],
      mode:'walk',loop:true,x0:x,z0:z,x1:x,z1:z,t:0,dir:1,
      ux:sin(a),uz:cos(a),curX:x,curZ:z,baseYaw:a,curYaw:a,
      court:circuit,distance,len:circuit?.poly.totalLen??0,segment:0,
      speed:circuit?circuit.pace/circuit.poly.totalLen:0,
      carryLantern:!vessel&&tier===0&&!!circuit});
  }
  for(const circuit of westernRoutes()){
    const wharf=circuit.id.startsWith('wharf');
    const n=small&&!wharf?Math.ceil(circuit.count*.635):circuit.count;
    const {poly}=circuit,len=poly.totalLen;
    const phase=wharf?.082+people.length*.213%1:.079;
    for(let j=0;j<n;j++){
      // Keep small parties together, including when the game clock
      // crosses a shift boundary. Never overlap the two waypoints.
      const pair=Math.floor(j*.5);
      const t=wharf?j/n:(2*pair+.239*sin(pair*8.1))/n;
      const d=((phase+t)*len+(wharf||!(j%2)?0:1.794+.173*cos(j)))%len;
      const p=sampleArcPolyline(poly,d,{});
      const tier=wharf?j+1:[1,2,1,0,3,2,1,3,0,2,1][pair%11];
      const role=wharf?(j?'merchant':'porter'):family[(j+(circuit.id==='jinming'?0:4))%family.length];
      add(role,[p.x,p.z],p.yaw,tier,wharf?'dock':circuit.id,circuit,d);
      people.at(-1).segment=p.segIdx;
    }
  }
  // People watch the boats and talk in little clusters. Leave landing
  // zones, parapet lamps and the sloping approaches unobstructed.
  for(const [x,z,face,roles] of [
    [-1554.87,382.605,PI,['lady','child']],
    [-1584.28,387.694,0,['scholar','merchant']],
    [-1639.78,382.467,PI,['townsfolk','lady','child']],
    [-1668.18,387.259,0,['scholar','lady']],
    [-1681.62,395.868,.519,['parasolLady','child']],
    [-1699.15,412.394,.17,['lady','townsfolk']],
    [-1722.33,357.28,-2.856,['scholar','merchant']],
    [-1694.257,399.475,.924,['scholar','townsfolk']],
    [-1737.271,375.041,-1.792,['merchant','scholar']],
    [-1565.374,702.332,.1,['scholar','lady']],
    [-1612.657,697.74,-3.052,['townsfolk','child']],
    [-1652.12,702.245,.103,['merchant','scholar']],
    [-1665.842,692.35,2.192,['lady','child']],
    [-1680.579,718.065,1.048,['scholar','lady']],
    [-1546.885,429.633,-1.593,['scholar','merchant']],
    [-1534.105,434.033,1.242,['lady','child']],
  ]){
    if(small&&x< -1700)continue;
    for(const [j,role] of roles.entries()){
      const d=(j-.5*(roles.length-1))*1.097;
      const axis=z<551?'jinming':'qionglin';
      add(role,[x+cos(face)*d,z-sin(face)*d],face-.46*d,x< -1659?1:2,axis);
    }
  }
  for(const side of [-1,1])for(const f of [-1,1]){
    const z=jadeIsland.z+side*8.814+f*1.141;
    for(let i=0;i<(small?1:3);i++){
      const x=jadeIsland.x+16.381+(i-1)*1.887+side*.236;
      const role=i===2?'palaceAttendant':f===side?'courtOfficial':'scholar';
      add(role,[x,z],(f>0?PI:0)+(i-1)*f*.43,2,'banquet');
    }
  }
  return people;
}

export function lakeDuty(p,hour,near){
  const start=p.lake==='dock'?5.1:p.lake==='banquet'?9.23:6.24;
  const end=p.lake==='dock'?18.95:p.lake==='banquet'?19.1:21.36;
  const level=hour<start||hour>=end?-1:hour<start+1.52||hour>=end-1.29?1:
    hour<9.547||hour>=17.737?2:3;
  if(p.offStreet==null||!near)p.offStreet=p.tier>level;
  return !p.offStreet;
}

export function walkLake(p,t,sample){
  if(p.court){
    // One clock for every role, including people currently off duty.
    // A party stays together across crowd LOD and a full day/night cycle.
    const elapsed=t-(p.lastLakeTime??0);
    p.lastLakeTime=t;
    return walkCourt(p,elapsed,1,sample);
  }
  p.curYaw=p.baseYaw+.138*sin(t*.813+p.phase)+.113*sin(t*.38-p.phase*1.426);
  return 0;
}
