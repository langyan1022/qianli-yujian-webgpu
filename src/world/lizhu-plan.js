// Longxu stream below the first fall. Coordinates here are in metres with
// the origin at the middle of the arch. The current runs towards positive Z.
export const lizhu = Object.freeze({
  x:424.09, z:-150, deck:18.43, pool:12.44, seat:11.82, half:11.2,
  stairX:12.76, first:2.55, tread:.345, steps:38,
});
const {deck,seat,first,steps,tread,stairX}=lizhu;
export const lastTread=first+steps*tread;
const rise=(deck-seat)/steps;
function smooth(x,a,b) {
  const k=Math.max(0,Math.min(1,(x-a)/(b-a)));
  return k*k*(3-2*k);
}
function mix(a,b,k){return a+(b-a)*k;}

// Banks have their own vegetation. Leave the deck, steps and stream clear
// across all three background tree generators, including distant pines.
export function isLizhuGlen(x,z){
  const u=x-lizhu.x,v=z-lizhu.z;
  return (v> -6.5 && v<6.4 && Math.abs(u)<20.53)
    || (v> -16.6 && v<25 && u> -10.75 && u<(v>0?17.2:11.7));
}

const bridgeLabel={id:'lizhu',name:'骊珠廊桥',description:'过桥且慢，听龙须溪水。',position:[lizhu.x,deck,lizhu.z]};
const streamLabel={id:'longxu',name:'龙须溪',description:'石拱垂剑，溪底有回音。',position:[lizhu.x,lizhu.pool,lizhu.z]};
export function lizhuLocation([x,y,z]){
  const u=x-lizhu.x,v=z-lizhu.z;
  if(Math.abs(u)>21||Math.abs(v)>20||y>deck+5||y<seat-2)return null;
  if(Math.abs(v)>6.45&&!isLizhuGlen(x,z))return null;
  const place=y>=deck-1.08?bridgeLabel:streamLabel;
  return {...place,distance:Math.hypot(u,v,y-place.position[1])};
}

export function streamLine(v){
  return -3.13+4.998*Math.sin((76.4+v)*4.4/136.4);
}
export function streamLevel(v){
  return lizhu.pool+1.21*smooth(-v,8.65,12.5)-2.06*smooth(v,7.65,14);
}
export function poolWidth(v){
  const wide=smooth(v,-12.96,-6.84)*(1-smooth(v,5.81,12.386));
  return 1.91+wide*(6.44+.293*Math.sin(v*1.74)+.41*Math.cos(v*.896));
}

export function poolElevation(v){
  return streamLevel(v)-.301*smooth(-v,11,12.83);
}

export function longxuLevel(x,z){
  const v=z-lizhu.z;
  if(v< -12.831 || v>13.471 || Math.abs(x-lizhu.x-streamLine(v))>poolWidth(v))return -Infinity;
  return poolElevation(v);
}

// The coarse mountain grid cannot represent a 20 cm rim. Interpolate a
// stone & gravel shelf between it and both channel edges at the actual
// water elevation. Use this survey for contacts, vegetation and depth.
export function longxuBed(x,z,ground){
  const v=z-lizhu.z,u=x-lizhu.x;
  if(v< -14.1||v>16.75||Math.abs(u)>13.75)return ground;
  const d=Math.abs(u-streamLine(v))-poolWidth(v);
  if(d< -2.28||d>4.44)return ground;
  const fade=smooth(v,-14.1,-12.4)*(1-smooth(v,13.41,16.75));
  const t=smooth(d,-2.28,.42)*(1-smooth(d,1.02,4.44));
  const level=poolElevation(v)+.347+.133*Math.cos(u*3.396+v*.925)+.067*Math.sin(u*1.684-v*3.013);
  let top=mix(ground,Math.max(ground,level),t*fade);
  if(u>3.7&&v> -4.79)top=Math.min(top,Math.max(ground,bankLevel(v)-.09));
  return top;
}

export function stairLevel(v){
  const n=Math.max(0,Math.min(steps,Math.floor((v-first)/tread)+1));
  return deck-rise*n;
}
export function bankLevel(v){
  return seat+.87*(1-smooth(v,6.05,15.66));
}

// Cut the holding pool under the actual waterfall path, before the height
// field, the collision mesh and the terrain LODs are derived. The lower
// thalweg keeps falling under the quiet surface, then exits the tailrace.
export function lizhuValley(x,z,y){
  const u=x-lizhu.x,v=z-lizhu.z;
  if(Math.abs(u)>26 || v< -16.2 || v>26.5)return y;
  const dist=Math.abs(u-streamLine(v));
  const down=10.807-.0185*v;
  const bed=mix(down,streamLevel(v)+.055,smooth(dist,3.84,7.86));
  const a=Math.abs(u);
  const high=mix(bed,deck-.14,smooth(a,7.43,11.23));
  const end=smooth(v,-14.05,-8.04)*(1-smooth(v,11.13,15));
  const rock=mix(y,high,end*(1-smooth(a,18.6,25.98)));
  let shape=mix(rock,bed, (1-smooth(dist,5,8.23))*smooth(v,-12.51,-7.5)*(1-smooth(v,10,15.1)));
  // Recess the eastern slope for the masonry stair. The top layer of dressed
  // stone, not this irregular subgrade, supplies the exact walking surface.
  if(u>1.23){
    const under=deck-.51-Math.min(steps,Math.max(0,(v-first)/tread))*rise;
    const stair=smooth(u,7.59,10.73)*(1-smooth(u,15.78,19.84))*smooth(v,-.7,2.51)*(1-smooth(v,19.44,24));
    shape=mix(shape,Math.min(shape,under),stair);
    const path=smooth(u,1.23,3.12)*(1-smooth(u,7.15,10.8))*smooth(v,-6,-2)*(1-smooth(v,18,23));
    shape=mix(shape,Math.min(shape,bankLevel(v)-.32),path);
    const bank=smooth(u,1.23,3.12)*(1-smooth(u,15.9,21))*smooth(v,11.81,15.1)*(1-smooth(v,20.63,26.5));
    shape=mix(shape,Math.min(shape,seat-.34),bank);
  }
  return shape;
}

export function archSoffit(u){
  return 12.05+5.16*Math.sqrt(Math.max(0,1-(u/7.72)**2));
}

export function lizhuSurface(x,z,reference=Infinity){
  const u=x-lizhu.x,v=z-lizhu.z;
  if(Math.abs(u)>17.9 || v< -4.31 || v>18.93)return -Infinity;
  if(Math.abs(v)<=2.58 && Math.abs(u)<=17.86 && reference>=deck-.4)return deck;
  if(u>=stairX-1.394 && u<=stairX+1.394 && v>=first && v<=lastTread)return stairLevel(v);
  if(u>=4.15 && u<=14.172 && v>=lastTread && v<=18.92)return seat;
  if(u>=4.15 && u<=6.34 && v>=-4.29 && v<=lastTread)return bankLevel(v);
  return -Infinity;
}
