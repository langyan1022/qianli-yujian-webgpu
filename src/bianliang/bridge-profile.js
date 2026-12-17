import { BIANLIANG_SPEC } from '../bianliang-terrain-water.js';

export const BRIDGE_BASE=BIANLIANG_SPEC.cityGroundY+.14;
export const WALK_OFFSET=.035;
export const DECK_CLEARANCE=.003;
export const AVENUE_Y=2.885;
export const SIDE_STREET_Y=2.773;
export const DITCH_PLATEAU=3.28;
export const DITCH_RUN=2;
export const DITCH_CROSSINGS=[[199,20],[412,10],[520,10],[1140,9]];
export const AVENUE_SPANS=[[152,424],[496,832],[888,1516]];
// The carriageway begins under the gate. Leave the apron across all
// five bays dry before daylighting the culverts beside the avenue.
export const DITCH_HEAD=167.35;
export const DITCH_SPANS=[[DITCH_HEAD,AVENUE_SPANS[0][1]],...AVENUE_SPANS.slice(1)];
export const APRON_RUN=7.65;
const sill=4.14;
export const APRON_KNOTS=[0,sill,APRON_RUN];
export function apronLevel(distance){
  // Dress the stone seat of the timber bow and taper onto the old road.
  if(distance<=sill)return 2.628+distance*.002;
  return 2.63628-(2.63628-2.349)*Math.min(1,(distance-sill)/(APRON_RUN-sill));
}


export function ditchLevel(x,dz){
  const ax=Math.abs(x);
  if(dz<=0){
    if(ax>15.45)return null;
    const across=Math.min(1,(15.45-ax)/1.60);
    return SIDE_STREET_Y+across*(DITCH_PLATEAU-SIDE_STREET_Y);
  }
  if(dz>DITCH_RUN||ax>8.85)return null;
  return DITCH_PLATEAU+(AVENUE_Y-DITCH_PLATEAU)*dz/DITCH_RUN;
}

// Street grades refer to the tops of paved roads, including the small
// sole offset. Beyond the moat the plain drops forty centimetres. Keep
// each end independent, including the two banks of the garden lake.
function landing(bridge,dir,across){
  const {bx,bz,alongZ}=bridge;
  if(bx===0&&alongZ&&bz<1516){
    const t=Math.min(1,Math.max(0,(Math.abs(across)-8.7)/5.15));
    return AVENUE_Y+(SIDE_STREET_Y-AVENUE_Y)*t;
  }
  if(bx===265&&bz===-712)return 3.30;
  if(bx===1660&&bz===1060)return apronLevel(0);
  if(bx===-820&&bz===1940)return dir<0?2.661:2.633;
  if(bx===120&&bz===-776&&dir>0)return 2.862;
  if(Math.abs(bz)===1598){
    const city=bx===0?2.767:2.759;
    return city-(dir*bz>0?.4:0);
  }
  if(Math.abs(bx)===1478)return dir*bx>0?2.308:2.704;
  if(!alongZ){
    if(bz===-90&&dir*bx<0)return 2.81;
    if(bz===-712&&dir>0)return 2.808;
    return 2.703;
  }
  return 2.766;
}

// A cubic easement blends the last metres into each bank, keeping
// the original crown and the navigation clearance at the river axis.
export function bridgeHeight(bridge,z,across=0){
  const wave=(bridge.archRise??bridge.rise)*Math.cos(Math.PI*z/bridge.span);
  const base=BRIDGE_BASE+WALK_OFFSET;
  const distance=bridge.span*.5-Math.abs(z);
  const easing=Math.min(11,bridge.span*.297);
  if(distance>=easing)return base+wave;
  const t=Math.min(1,1-distance/easing);
  return base+wave+(landing(bridge,Math.sign(z),across)-base)*t*t*(3-2*t);
}

export function courses(bridge){
  const {span,archRise}=bridge;
  const n=2*Math.ceil(Math.max(18,span*.59,Math.PI*Math.sqrt(archRise/.009)/2));
  return Array.from({length:n+1},(_,i)=>span*(i/n-.5));
}
