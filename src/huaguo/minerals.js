import * as T from 'three/webgpu';
import {
  abs, attribute, clamp, float, max, mix, normalWorldGeometry, positionWorld,
  sin, smoothstep, uniform, vec2, vec3,
} from 'three/tsl';
import { scan, horizontalGradient, surfaceNormal, surfaceRoughness } from '../tsl/surface-maps.js';
import { tslNoise2 } from '../tsl/material-base.js';
import { poolSunlight } from './cave-light.js';
import { isle,innerPool } from './survey.js';

export const sulphur=uniform(0);

// True metre-space strata, also on the undersides of overhangs. The rock
// orientation controls the texture gradients, not the screen derivative.
export function cliffs(kind='terrain'){
  const terrain=kind==='terrain',cave=kind==='cave',slabs=kind==='slabs';
  const mat=new T.MeshStandardNodeMaterial({side:T.DoubleSide,roughness:.863});
  mat.name='huaguo-'+kind+'-mineral';
  const p=positionWorld,n=normalWorldGeometry;
  const layer=attribute('color','vec3');
  const habitat=terrain?attribute('habitat','vec3'):vec3(0);
  const drift=tslNoise2(p.xz.mul(.139).add(p.y.mul(.08)));
  const beds=p.y.negate().add(p.x.mul(.087)).add(sin(p.z.mul(.282)).mul(.196)).sub(drift.mul(.528));
  const sx=smoothstep(.29,.836,abs(n.x));
  const sy=smoothstep(.33,.893,abs(n.y));
  const front=scan('marble_cliff_06',vec2(p.x,beds).div(vec2(8.76,12.97)));
  const side=scan('marble_cliff_06',vec2(p.z.negate(),beds).div(vec2(6.93,10.76)));
  const top=scan('aerial_rocks_02',vec2(p.x,p.z.negate()).div(slabs?3.16:5.33));
  const face=mix(front.albedo,side.albedo,sx);
  const vein=mix(front.xy,side.xy,sx);
  const fault=mix(face,top.albedo,sy);
  const fine=tslNoise2(vec2(p.x.add(p.z),beds).mul(vec2(1.631,9.778)));
  const seam=sin(beds.mul(17).add(fine).add(drift.mul(2.8))).mul(.5).add(.5);
  const bands=mix(.738,1.168,drift).add(seam.pow(5).mul(.113));
  const contact=smoothstep(-24,-13,p.z).mul(float(1).sub(smoothstep(13.3,19,p.z)));
  const wet=max(float(1).sub(smoothstep(.02,1.37,p.y)),contact.mul(
    float(1).sub(smoothstep(isle.pool+.08,isle.pool+1.604,p.y))));
  const soaking=max(wet,habitat.z.mul(.766));
  const colour=fault.mul(vec3(.847,1.027,1.116)).mul(layer.mul(4.34).add(.347));
  let crust=colour.mul(bands).mul(mix(1,.588,soaking));
  let slope=mix(vec3(vein.x.mul(sx.oneMinus()),vein.y.negate(),vein.x.negate().mul(sx)),
    horizontalGradient(top.xy),sy);
  let rough=mix(mix(front.roughness,side.roughness,sx),top.roughness,sy);
  if(terrain){
    const grass=scan('grass_ground',p.xz.div(3.66));
    const dust=scan('grass_path_3',vec2(p.x,p.z.negate()).div(2.668));
    const turf=smoothstep(.215,.891,habitat.x.add(drift.sub(.5).mul(.66))).mul(habitat.y.mul(.739).oneMinus());
    const moss=grass.albedo.mul(vec3(.95,1.229,.867)).mul(mix(.687,1.471,drift));
    const shoulder=abs(p.x.sub(4.5)).add(drift.mul(.48));
    const approach=smoothstep(16,19,p.z).mul(float(1).sub(smoothstep(48,56,p.z)))
      .mul(float(1).sub(smoothstep(1.86,3.591,shoulder)));
    const turn=smoothstep(4.1,6.22,p.x).mul(float(1).sub(smoothstep(23,29,p.x)))
      .mul(float(1).sub(smoothstep(1.17,3.28,abs(p.z.sub(31)).add(drift.mul(.662)))));
    const wear=max(approach,turn);
    crust=mix(crust,mix(moss,dust.albedo.mul(1.184),wear),turf);
    slope=mix(slope,horizontalGradient(mix(grass.xy,dust.xy,wear)),turf);
    rough=mix(rough,grass.roughness,turf);
  }
  if(cave){
    const inner=smoothstep(41,65,p.z.negate());
    const damp=inner.mul(smoothstep(innerPool.y,innerPool.y+1.21,p.y.add(drift.mul(.373))).oneMinus());
    const mineral=smoothstep(.611,.789,drift.add(seam.mul(.156))).mul(smoothstep(.302,.663,fine));
    // Bluish reflected light from the subterranean pool, warm at the stele.
    const bounce=vec3(.024,.099,.121).mul(inner)
      .mul(smoothstep(14,46,p.y).oneMinus()).mul(drift.mul(.46).add(.23));
    const light=poolSunlight(p,drift.mul(.67).add(fine.mul(.33)));
    mat.emissiveNode=vec3(.073,.041,.007).mul(mineral).mul(sulphur).add(bounce.mul(.424))
      .add(vec3(.379,.674,1.07).mul(light));
    crust=crust.mul(mix(vec3(.484,.531,.512),vec3(.319,.416,.515),inner)).mul(damp.mul(.387).oneMinus());
    rough=mix(rough,.27,damp);
  }
  if(slabs)crust=crust.mul(vec3(.614,.633,.735)).add(layer.mul(vec3(.456,.526,.578)));
  if(!slabs&&!cave){
    const cool=vec3(.063,.108,.103);
    const haze=smoothstep(34,193,p.y).mul(.247);
    const streak=smoothstep(.423,.728,tslNoise2(vec2(p.x.mul(.286).add(p.z.mul(.169)),p.y.mul(.047))));
    const onFace=float(1).sub(sy).mul(smoothstep(.193,.749,drift));
    const stain=streak.mul(onFace).mul(.72);
    crust=mix(crust,crust.mul(vec3(.397,.735,.479)).add(vec3(.012,.018,.001)),stain);
    crust=mix(crust,cool,haze);
  }
  mat.colorNode=clamp(crust,0,.884);
  mat.normalNode=surfaceNormal(slope.mul(slabs?.574:1.158));
  mat.roughnessNode=surfaceRoughness(rough,soaking);
  return mat;
}
