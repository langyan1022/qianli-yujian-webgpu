import {courtRoute,roundCircuit} from './court-procession.js';
import {sampleArcPolyline} from '../bianliang-traffic-graph.js';

// The rear lane is just over four metres wide. Horses and pack animals
// follow the same direction around the court and wait at the tea house.
export function deliveryCircuit(){
  const west=-284.546,east=-225.667,north=268.89,south=346.921;
  return roundCircuit([[west,304.413],[west,north],[east,north],[east,south],[west,south]],3.131);
}

export function deliveryAnimals(preview){
  const poly=deliveryCircuit();
  const fleet=[];
  const phases=preview?[.134,.442,.776]:[.022,.207,.384,.591,.805];
  for(const [i,phase] of phases.entries()){
    const ridden=i===1||i===3;
    const kind=ridden?'rider':'donkey';
    const dist=poly.totalLen*phase,p=sampleArcPolyline(poly,dist,{});
    fleet.push({kind,poly,dist,localDelivery:true,socialClass:ridden?'merchant':'donkey',
      yaw:p.yaw,ux:p.ux,uz:p.uz,segIdx:p.segIdx,curX:p.x,curZ:p.z,
      cruiseSpeed:ridden?3.568:2.919,halfLen:ridden?1.75:1.45,halfW:ridden?.72:.62,
      scale:ridden?1.288:1.326,physR:.85,motion:'lane',moving:true,dwellTimer:0,stuckTimer:0,
      phase:i*2.39996,rate:6.4,gaitAmp:.18,nodAmp:.08,
      tint:[0xe4dcd0,0x416464,0xffffff,0x83422f,0xc8bfb2][i]});
  }
  return fleet;
}

const life=hour=>hour<5||hour>=23?0:hour<7?1:hour<10.5?2:hour<19.25?3:2;
export function streetCircuits(){
  const routes=[];
  function lane(id,x,a,b,r,count,pace,across=false){
    const route=courtRoute(id,x,1,a,b,[[0,r,a],[0,r,b]],count,pace,across);
    route.shift=life;
    routes.push(route);
    return route;
  }
  const west=lane('ink-row',-287.953,340.547,274.237,.634,10,.934);
  west.watch={at:340.547-318.367,x:-295.235,z:318.367,seconds:1.993};
  const east=lane('book-row',-222.248,341.933,274.42,.643,11,.932);
  east.watch={at:east.poly.totalLen*.5+21.871,x:-214.163,z:296.291,seconds:2.676};
  lane('west-alley',-306.451,340.973,256.842,.628,7,1.012);
  lane('east-alley',-205.824,341.633,256.323,.61,8,1.118);
  // The wine shop projects into the street at the east end. Bend
  // away from its threshold just east of the animals' turning circle.
  const south=courtRoute('paper-row',350.226,1,-196.154,-325.424,[
    [-2.615,.721,-196.154],[-2.615,.721,-215.712],[0,.955,-224.19],[0,.955,-325.424],
  ],19,1.08,true);
  south.shift=life;
  routes.push(south);
  south.watch={at:101.9,x:-298.148,z:360.763,seconds:2.837};
  lane('river-view',-253.623,381.799,354.881,.918,6,.919);
  return routes;
}
