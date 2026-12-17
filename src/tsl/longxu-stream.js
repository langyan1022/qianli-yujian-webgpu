import { DoubleSide } from 'three/webgpu';
import {
  abs, attribute, clamp, cos, float, length, max, min, mix, positionWorld,
  cameraPosition, normalize, sin, smoothstep, vec2, vec3,
} from 'three/tsl';
import { SongStandardNodeMaterial, tslNoise2 } from './material-base.js';
import { SONG_TERRAIN_TIME_UNIFORM as time, SONG_MOUNTAIN_LIGHT_UNIFORMS } from './terrain-foliage-node.js';
import { reflectedSky, surfaceWake } from './field-reflection.js';

// Lateral distance, river station and measured depth come from the channel
// survey. Long streaks gather above the lip and break up in the tailrace.
export function streamPoolMaterial(pulse=float(0)){
  const mat=new SongStandardNodeMaterial({
    side:DoubleSide,roughness:.264,metalness:.03,transparent:true,depthWrite:true,snowProfile:null,
  });
  mat.name='longxu-clear-pool';
  const a=attribute('channel','vec3');
  const at=positionWorld.xz;
  const eye=normalize(cameraPosition.sub(positionWorld));
  const rim=float(1).sub(clamp(eye.y,0,1)).pow(3);
  const depth=smoothstep(.038,1.328,a.z), flow=smoothstep(7.12,10.88,abs(a.y));
  const current=at.sub(vec2(0,time.mul(.4)));
  const chute=at.sub(vec2(0,time.mul(1.545)));
  const first=tslNoise2(current.mul(vec2(3.705,1.514)));
  const second=tslNoise2(at.mul(vec2(9.6,4.73)).add(vec2(time.mul(.327),time.mul(-.684))));
  const grain=mix(tslNoise2(current.mul(vec2(19.4,5.443)).add(first.mul(1.914))),
    tslNoise2(chute.mul(vec2(16.583,4.055)).add(first.mul(1.411))),flow);
  const turbulence=mix(first,second,.427);
  const mark=length(a.xy);
  const echo=sin(mark.mul(12.23).sub(time.mul(8.87))).mul(pulse)
    .mul(float(1).sub(smoothstep(.46,5.34,mark)));
  const ripple=sin(mark.mul(23).sub(time.mul(4.17))).mul(float(1).sub(smoothstep(.16,1.941,mark)))
    .add(echo.mul(6.1));
  const waves=vec2(
    turbulence.sub(.5).mul(.077).add(ripple.mul(.006)),
    grain.sub(.5).mul(.055).add(first.sub(.5).mul(.072)),
  ).add(surfaceWake(time).mul(.12));
  const sky=reflectedSky(eye,waves,rim,first);
  const daylight=float(1).sub(SONG_MOUNTAIN_LIGHT_UNIFORMS.uNightFactor.mul(.874));
  const shade=mix(.29,.87,smoothstep(1.611,5.172,abs(a.y)));
  const shore=mix(vec3(.08,.261,.194),vec3(.171,.311,.239),turbulence);
  const water=mix(shore,vec3(.006,.107,.096),depth);
  const spray=flow.mul(smoothstep(.48,.864,grain.mul(.614).add(first.mul(.51))));
  const seam=float(1).sub(smoothstep(.018,.168,a.z)).mul(grain).mul(.44);
  const froth=clamp(max(seam,spray).add(ripple.mul(.018)),0,1);
  const glass=mix(.163,.687,rim).mul(float(1).sub(flow.mul(.7)));
  const glints=smoothstep(.79,.933,second.mul(.66).add(grain.mul(.46))).mul(.097);
  mat.colorNode=mix(water.mul(shade),vec3(.468,.637,.625),froth);
  mat.emissiveNode=sky.mul(glass).add(vec3(.596,.826,.795).mul(glints)).mul(daylight)
    .add(vec3(.044,.15,.133).mul(max(0,echo)));
  mat.opacityNode=min(1,mix(.241,.978,depth).add(froth.mul(.683)).add(rim.mul(.251)));
  return mat;
}
