import {lunarAngle, solarHour} from '../world-calendar.js';
// The 90-second score controls dragon choreography, banks of cloud and
// lightning. The astronomical light of a visit is independent of that loop.
const smooth = (a,b,x) => {
  const k=Math.max(0,Math.min(1,(x-a)/(b-a)));
  return k*k*(3-2*k);
};
export function valleyLight(time, light, post, calendar) {
  const hour=solarHour(time,calendar);
  const sun=Math.cos((hour-12)*Math.PI/12);
  const night=1-smooth(-.31,.07,sun);
  const twilight=(1-smooth(0,.49,Math.abs(sun)))*(1-night);
  const west=smooth(12,16,hour);
  light.night=night;
  light.moonAngle=calendar ? lunarAngle(calendar,time) : Math.PI;
  light.dusk=twilight*(.73+.27*west);
  light.duskK=0;
  light.cool+=night*.29;
  light.shaft*=1-.91*night;
  light.tint[0]=1-.79*night;
  light.tint[1]=1-.62*night-twilight*(.16+.14*west);
  light.tint[2]=1-.29*night-twilight*(.28+.22*west);
  if (calendar) {
    const heat=calendar.daylight*(1-night);
    light.shaft*=1+.23*heat;
    light.cool-=.09*heat;
    light.tint[0]*=1+.055*Math.min(0,heat);
    light.tint[2]*=1-.082*heat;
  }
  light.key=light.tint[0];
  light.lift=(1+.12*light.gloom)*(1-.24*night);
  // No film fades, end-of-reel dimming or white-out during navigation.
  post.fade=1;
  post.white=0;
  post.god=.55-.45*night;
  post.exposure=1+.06*light.flash-.11*night;
}
