import {stairCuts} from './fanlou-plan.js';

// Each house faces the street to the south. The ceremonial axis remains
// straight through the four courts. Flip the layout, never the writing.
const plots=[
  [-645,-240,1,'尚書第','懷遠堂','臨池閣','蘭亭'],
  [-645,58,-1,'太師第','世德堂','澄懷樓','聽雨亭'],
  [-645,-455,1,'翰林第','讀易堂','芸香閣','松風亭'],
  [-510,-240,-1,'學士第','見山堂','聽松樓','漱玉亭'],
  [645,-260,1,'御史第','清節堂','竹裏樓','留月亭'],
  [645,58,1,'侍郎第','承蔭堂','知春閣','問花亭'],
  [645,-455,-1,'樞密第','靜遠堂','鳴玉樓','枕流亭'],
  [335,-310,1,'尚書第','玉蘭堂','倚雲閣','看竹亭'],
  [-955,760,-1,'翰林第','傳經堂','萬卷樓','荷風亭'],
  [955,290,1,'太師第','清暉堂','飛霞樓','竹露亭'],
  [955,-520,-1,'學士第','春草堂','小山閣','望雪亭'],
  [-210,-955,1,'侍郎第','棠棣堂','映雪樓','洗硯亭'],
];

const palettes=[
  {wood:0x75402a,red:0x8c3c23,trim:0x3f6057,roof:0x404944,wall:0xd2c19e,drape:0x67413a},
  {wood:0x5c3024,red:0x8f3320,trim:0x255b56,roof:0x2f4548,wall:0xd1b394,drape:0x963f39},
  {wood:0x573929,red:0x74452c,trim:0x4f5c4b,roof:0x41494a,wall:0xd5c7ad,drape:0x405655},
];
export const residence={
  base:2.6,yard:.127,halfX:42.713,halfZ:30.647,wallX:41.937,front:28.425,back:-29.89,
  axis:-16.847,second:14.462,centre:-2.678,split:7.682,
  rise:.951,hallX:12.413,hallZ:6.117,
  rear:-21.654,low:.457,high:5.431,libraryX:10.649,libraryZ:5.382,
  landing:1.733,rail:1.367,ascent:14.576,deck:16.155,
  garden:24.824,summer:-21.163,water:1.321,bank:1.589,
};
const g=residence;
export const groundY=g.base+g.yard;
export const estates=plots.map(([x,z,sign,label,hall,library,pavilion],i)=>{
  const style=i%3,variant=(i+Math.floor(i/3))%3;
  const side=i%2?-1:1;
  const u=g.garden+side*.371;
  const w=[15.547,17.011,16.376][style];
  const d=[23.714,21.836,22.353][variant];
  const y=groundY;
  const pond={x:x+sign*u,z:z+g.water,w,d,cut:Math.min(w,d)*.221,y,
    water:y+.455,bed:y+.053,lip:y+.659,estate:true};
  const span=w*.5+4.074;
  return {x,z,i,sign,label,hall,library,pavilion,style,variant,side,
    tone:palettes[style],pond,span,u,arch:[1.614,1.843,1.697][variant]};
});

export function atEstate(p,u,v){
  return {x:p.x+p.sign*u,z:p.z+v};
}
function steps(top,count,length,rest=0){
  return {...stairCuts(top,g.yard,count,length,rest),base:g.base,yard:g.yard,name:'estate-stairs'};
}
export const formalFlight=steps(g.rise,5,.376);
export const rearFlight=steps(g.low,2,.388);
export const loftFlight=steps(g.high,32,.329,1.017);

// Furniture and residents share the same placement, including mirrored
// houses. All coordinates below refer to the centre of the piece.
export const homeFrame={table:.879,seat:.513,offset:.594,board:2.172};

export function homePlaces(p){
  const {axis:a,rear:b,centre:v,low,high,rise}=residence;
  const s=p.side;
  const tea=[[a-5.54,rise,v],[a+5.54,rise,v]];
  if(p.variant!==1)tea.push([a-4.72*s,low,b-.681]);
  const writing=[[a-4.477*s,high,b+2.013]];
  // The two upper doorways have a clear sightline. Even the benches
  // stay outside the central passage between the galleries.
  const stitches=[a+4.427*s,low,b+.393];
  const steward=[a-17.741,g.yard,20.578+2.513,Math.PI/2*p.sign];
  return {tea,writing,stitches,steward};
}

export function bridgeRise(p,distance){
  const t=distance/p.span;
  return Math.max(0,p.arch*(1-t*t));
}

// A single 64 m cell lookup serves foot probes, pathing and the
// bridge. Insert each address into every cell its buildings touch.
const key=(x,z)=>Math.floor(x/64)*1024+Math.floor(z/64);
const areas=new Map();
for(const site of estates){
  for(let i=Math.floor((site.x-45)/64);i<=Math.floor((site.x+45)/64);i++){
    for(let j=Math.floor((site.z-32)/64);j<=Math.floor((site.z+32)/64);j++){
      const k=i*1024+j;
      if(!areas.has(k))areas.set(k,[]);
      areas.get(k).push(site);
    }
  }
}
export function residenceAt(x,z){
  const entries=areas.get(key(x,z));
  if(!entries)return null;
  for(const p of entries)if(Math.abs(x-p.x)<45&&Math.abs(z-p.z)<32)return p;
  return null;
}

export function estateSpanAt(x,z){
  const p=residenceAt(x,z);
  if(!p||Math.abs(z-p.pond.z)>g.bank+.034||Math.abs(x-p.pond.x)>p.span+.015)return null;
  return groundY+bridgeRise(p,x-p.pond.x);
}

export function estateDeckAt(x,z,foot){
  const top=g.base+g.high;
  if(!Number.isFinite(foot)||foot<top-.458)return null;
  const p=residenceAt(x,z);
  if(!p)return null;
  const u=(x-p.x)*p.sign-g.axis,v=Math.abs(z-p.z-g.rear);
  if(v<=g.libraryZ+.015&&Math.abs(u)<=g.libraryX+.012)return top;
  if(v<=g.landing+.012&&u<=0&&u>=-g.deck-.015)return top;
  return null;
}
