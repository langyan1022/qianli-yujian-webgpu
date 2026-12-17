import { Vector3 } from 'three/webgpu';
import { canopy, frame } from './joinery.js';

const tau = Math.PI*2;
const moss = [.165,.192,.161], patina = [.108,.154,.126];
export const summit = {x:8.7,y:104.76,z:-64.4};
export const shrine = {x:10.25,y:23.42,z:-39.25};
const corners=n=>Array.from({length:n},(_,i)=>tau*i/n);
function granite(f,profile,colour,top=true) {
  f.paint(colour,f.K.MONO,{tri:1});
  f.lathe(f.sb,profile,0,0,0,{flat:true,seg:8,a0:Math.PI/8,capT:top,capB:true});
}
function band(f,r,y,thickness,colour,kind=f.K.GILT) {
  f.paint(colour,kind);
  f.lathe(f.tb,[[r-.017,y],[r+.016,y+.018],[r+.016,y+thickness-.015],[r-.018,y+thickness]],
    0,0,0,{seg:48});
}

export function summitCourt(kit) {
  const {x,y,z}=summit;
  const f=frame(kit,'starCourt',x,y,z,-.16);
  const {K,BARE,STN,STN2,STN3,DKW,GRN,at,plank,balus,tie,post,solid,stoneLantern}=f;
  f.reserve(6,-9,13);
  // The real crest is a cluster of unequal basalt columns. The masonry core
  // seats in it, the eaves of the terrace stand on eight cantilevered frames.
  // The exposed crest varies between 101.9 and 104.1 m within the core.
  // Keep the piers inside this shelf. Only the timber corbels overhang it.
  for(let i=0;i<6;i++){
    const h=-3.81+i*.51,r=3.02-i*.063;
    granite(f,[[r-.045,h],[r,h+.035],[r-.036,h+.478],[r-.071,h+.515]],
      [STN2,moss,STN2,STN,moss,STN2][i]);
  }
  granite(f,[[2.82,-.889],[3.22,-.681],[3.22,-.488]],STN);
  granite(f,[[4.46,-.634],[5.17,-.42],[5.32,-.36],[5.32,-.19]],moss);
  granite(f,[[5.41,-.19],[5.51,-.045],[5.51,0]],STN3);
  post(0,0,-3.81,-.42,2.78);
  post(0,0,-.90,0,5.04);
  for(const a of corners(8)) {
    at(0,0,0,a,()=>{
      plank(DKW,0,-.694,4.536,3.812,.246,.286);
      for(const s of [-1,1]){
        const d=.899*s;
        plank(DKW,d,-.807,3.523,.274,.384,3.037);
        tie(BARE,[d,-2.665,2.304],[d,-.824,4.642],.256,.267);
        plank(DKW,d,-1.127,4.105,.352,.197,.94);
        plank(GRN,d,-.783,5.047,.281,.297,.064,K.POLY);
        plank(f.BRZ,d,-.799,4.903,.31,.435,.074,K.BRZ);
        plank(DKW,d,-1.678,2.486,.306,1.904,.296);
      }
    });
    const v=.5*(Math.PI/4),r=5.165;
    balus([[r*Math.sin(a-v),r*Math.cos(a-v)],[r*Math.sin(a+v),r*Math.cos(a+v)]],0);
    for(let i=-2;i<=2;i++)post(r*Math.sin(a+i*v*.4),r*Math.cos(a+i*v*.4),0,.941,.38);
  }
  for(const sign of [-1,1]){
    stoneLantern(3.87*sign,0,1.42,.85);
    post(3.87*sign,1.42,0,1.81,.38);
    f.stone(STN,sign*2.23,.267,0,.322,.534,3.73,K.MONO);
    f.plank(BARE,sign*2.23,.547,0,.447,.09,3.78);
    solid(sign*2.23,.303,0,.438,.60,3.78);
  }
  canopy(f,4.49,4.49,.002,4.08,1.31,2.785,{lift:.937,radius:.184});
  // Circular stone table supporting the brass armillary in the centre.
  f.paint(STN,K.MONO);
  f.lathe(f.sb,[[.62,0],[.65,.11],[.42,.23],[.328,.38],[.39,.694],[.68,.776],[.696,.871]],
    0,0,0,{seg:16,capT:1});
  post(0,0,0,2.33,.733);
}

function tripod(f) {
  const {K,BRZ,GOLD,at,paint,lathe,tb,plank,sweep,ngon}=f;
  const oldGold=[.418,.242,.063];
  for(const a of corners(3))at(0,0,0,a,()=>{
    paint(BRZ,K.BRZ);
    lathe(tb,[[.202,0],[.24,.094],[.22,.185],[.125,.304],[.139,.707],[.198,1.064],
      [.302,1.272]],0,0,1.013,{seg:12,capB:true});
    paint(oldGold,K.GILT);
    lathe(tb,[[.172,.217],[.179,.266],[.154,.292]],0,0,1.013,{seg:12});
  });
  paint(patina,K.BRZ);
  lathe(tb,[[.05,.835],[.82,.895],[1.21,1.023],[1.479,1.31],[1.564,1.701],[1.533,1.996],
    [1.438,2.18],[1.398,2.434],[1.514,2.48],[1.562,2.577],[1.58,2.681],[1.352,2.676],
    [1.287,2.621],[1.214,2.146],[.31,1.965]],0,0,0,{seg:56,capT:true,capB:true});
  band(f,1.579,1.615,.088,oldGold);
  band(f,1.542,1.97,.095,oldGold);
  band(f,1.574,2.588,.065,GOLD);
  for(const a of corners(36))at(0,0,0,a,()=>{
    plank(oldGold,0,1.838,1.554,.061,.281,.061,K.GILT);
    f.tie(BRZ,[-.069,1.303,1.466],[0,1.59,1.571],.057,.088,K.BRZ);
    f.tie(BRZ,[.069,1.303,1.466],[0,1.59,1.571],.057,.088,K.BRZ);
  });
  for(const s of [-1,1]){
    const points=[[-.446,2.56],[-.555,2.94],[-.531,3.469],[-.436,3.56],
      [.436,3.56],[.531,3.469],[.555,2.94],[.446,2.56]];
    paint(BRZ,K.BRZ);
    sweep(tb,points.map(([v,h])=>new Vector3(1.38*s,h,v)),ngon(.121,8),{round:1});
    plank(oldGold,s*1.38,3.563,0,.247,.255,.139,K.GILT);
  }
  f.burners.push(new Vector3(0,2.51,0).applyMatrix4(f.S.M));
  f.post(0,0,0,3.47,1.612);
}

function cloudColumn(f,angle) {
  const {BRZ,STN,GRN,K,GOLD,paint,lathe,tb,sb,ngon,sweep}=f;
  f.at(0,0,0,angle,()=>f.at(0,0,5.41,0,()=>{
    paint(STN,K.MONO);
    lathe(sb,[[.593,0],[.626,.201],[.469,.34],[.53,.491],[.5,.59],[.363,.71]],
      0,0,0,{seg:12,capT:true});
    paint(f.RED2,K.LAC);
    lathe(tb,[[.348,.64],[.327,2.34],[.297,4.945]],0,0,0,{seg:16});
    paint(GRN,K.POLY);
    lathe(tb,[[.321,4.698],[.377,4.768],[.388,4.87],[.316,4.932],[.469,5.118],
      [.474,5.232],[.19,5.296]],0,0,0,{seg:16,capT:true});
    for(const h of [.746,4.685,5.148])band(f,h>5?.478:.355,h,.072,GOLD);
    // Twin champlevé bands wind around the lacquer, ending in cloud scrolls.
    for(const s of [-1,1]){
      const helix=[];
      for(let j=0;j<=56;j++){
        const t=j/56,phase=t*tau*1.81+angle+s*.207,r=.344-t*.036;
        helix.push(new Vector3(Math.sin(phase)*r,.882+3.676*t,Math.cos(phase)*r));
      }
      paint(s>0?GOLD:BRZ,s>0?K.GILT:K.BRZ);
      sweep(tb,helix,ngon(s>0?.031:.052,6),{round:1});
    }
    f.glowBox(.263,5.289,5.749,6);
    paint(BRZ,K.BRZ);
    lathe(tb,[[.363,5.732],[.389,5.778],[.261,5.83],[.132,5.99],[.093,6.12],[.016,6.225]],
      0,0,0,{seg:8,capB:true,capT:true});
    for(const a of corners(6)) f.cylinder(BRZ,.253*Math.sin(a),5.239,.253*Math.cos(a),.027,.5,K.BRZ,6);
  }));
  f.post(Math.sin(angle)*5.41,Math.cos(angle)*5.41,0,6.18,.433);
}

export function offeringCourt(kit) {
  const {x,y,z}=shrine;
  const f=frame(kit,'shrineCourt',x,y,z);
  const {STN,STN2,STN3,BRZ,K,at,balus,solid,stairs}=f;
  f.reserve(11.23,-4,18,0,0,7.92);
  f.reserve(6.2,-4,16,-1,10.17,4.47);
  granite(f,[[7.94,-3.8],[7.94,-1.52],[7.7,-1.325],[7.417,-1.242]],STN2);
  granite(f,[[7.473,-1.292],[7.484,-1.112],[7.226,-1.036],[7.075,-.51],[7.179,-.372]],STN);
  granite(f,[[7.129,-.377],[7.326,-.221],[7.326,0]],STN3);
  f.post(0,0,-3.8,.004,6.816);
  for(const a of corners(8)){
    cloudColumn(f,a+Math.PI/8);
    const r=6.631,t=Math.PI/8;
    if(a===0)continue;
    balus([[r*Math.sin(a-t),r*Math.cos(a-t)],[r*Math.sin(a+t),r*Math.cos(a+t)]],0);
    for(let i=-3;i<=3;i++)f.post(r*Math.sin(a+i*t/3),r*Math.cos(a+i*t/3),0,.91,.34);
  }
  at(0,0,6.776,0,()=>stairs(11,.214,.36,4.361));
  for(let i=0;i<10;i++)solid(0,-1.58-.107*i,6.96+.36*i,5.22,2.85-.214*i,.38);
  for(const radius of [2.172,2.385,3.94,4.016])band(f,radius,.006,.042,BRZ,K.BRZ);
  for(const a of corners(64))at(0,0,0,a,()=>f.plank(BRZ,0,.011,3.161,.043,.038,.443,K.BRZ));
  tripod(f);
}
