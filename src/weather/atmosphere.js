import { MathUtils, Vector2 } from 'three/webgpu';
import { alignShelter, roofs, skyField, tracks } from '../tsl/weather-field.js';
import { createSnowfall } from '../tsl/snowfall.js';

const {damp,smoothstep} = MathUtils;

export function createAtmosphere(root,sim) {
  const flakes = createSnowfall(root);
  const drift = new Vector2();
  let seconds = 0, snow = 0, cloud = 0, snowCover = 0, sheltered = false;

  function change({snow:fall=0,cloud:banks=0},dt,immediate=false) {
    if (immediate) {
      snow = fall; cloud = banks; snowCover = fall;
    } else if (dt > 0) {
      cloud = damp(cloud,banks,.66,dt);
      snow = damp(snow,fall,.874,dt);
      const rate = snow > snowCover ? .128 : .079;
      snowCover = damp(snowCover,snow,rate,dt);
      if (snowCover < .001 && !fall) snowCover = 0;
    }
  }

  function update(dt,focus,wind,rain,skyColor,sun) {
    const {x,y,z} = focus;
    seconds += dt;
    // Integrate velocity, so a change of wind cannot jerk old particles.
    const travel = dt*(.32 + wind.strength*3.48 + wind.gust*.62);
    drift.x += travel*wind.dirX;
    drift.y += travel*wind.dirZ;
    skyField.shift.value.copy(drift);
    skyField.snow.value = snow;
    skyField.cover.value = snowCover;
    skyField.cloud.value = cloud;
    skyField.rain.value = rain;
    if (skyColor) skyField.air.value.copy(skyColor);
    if (sun) skyField.sun.value.copy(sun);
    const {r,g,b} = skyField.air.value;
    skyField.light.value = smoothstep(.299*r+.587*g+.114*b,.014,.441);
    if (rain > .001 || snow > .001 || snowCover > 0) {
      alignShelter(sim,x,z);
      sheltered = roofs.heightAt(x,z) > y + .14;
    } else sheltered = false;
    flakes.update(seconds,snow);
  }

  return {
    mesh:flakes.mesh, change, update,
    updateTracks(dt,player,walking) {
      tracks.update(dt,player,walking,snowCover,snow,roofs);
    },
    get footprints(){ return tracks.count; },
    get snow(){return snow;}, get cloud(){return cloud;},
    get snowCover(){return snowCover;}, get sheltered(){return sheltered;},
  };
}
