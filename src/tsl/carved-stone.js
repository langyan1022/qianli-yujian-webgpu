import {abs,clamp,sign,vec2,diffuseColor,dot,float,modelWorldMatrix,positionWorld,texture,uv,vec3,vec4} from 'three/tsl';
import {SongStandardNodeMaterial} from './material-base.js';
import {horizontalGradient,scan,surfaceMap,surfaceNormal,surfaceRoughness} from './surface-maps.js';
import {GLOBAL_WIND_UNIFORMS} from '../wind-field.js';

// The front of the stone has +X to the viewer's right and +Y uphill.
// The carver stored gradients in raster order, where Y increases downhill.
// Keep the grain metric and the design in the full frame of each stone.
export function carvedStone(light){
  const mat=new SongStandardNodeMaterial({color:0xbab5a7,snowProfile:'roof'});
  mat.name='sung-stone-relief';
  const u=uv().x.sub(1);
  const relief=texture(surfaceMap('ceremonial-way',true),vec2(abs(u),uv().y));
  const x=relief.r.mul(255/127).sub(128/127).mul(sign(u));
  const y=float(128/127).sub(relief.g.mul(255/127));
  const grain=scan('marble_cliff_06',positionWorld.xz.div(1.567));
  const vein=clamp(dot(grain.albedo,vec3(.467,.528,.478)).add(.756),.735,1.19);
  const world=modelWorldMatrix.mul(vec4(x,y,0,0)).xyz;
  const wet=GLOBAL_WIND_UNIFORMS.uRainIntensity.mul(.78);
  mat.normalNode=surfaceNormal(world.mul(1.38).add(horizontalGradient(grain.xy.mul(.223))));
  mat.roughnessNode=surfaceRoughness(grain.roughness.mul(.718).add(.184),wet);
  mat.postDiffuseColorNode=()=>diffuseColor.rgb.mul(vein)
    .mul(relief.b.mul(1.535).sub(.247)).mul(float(1).sub(wet.mul(.392)));
  light?.light(mat,{shade:.19,spill:1.29});
  return mat;
}
