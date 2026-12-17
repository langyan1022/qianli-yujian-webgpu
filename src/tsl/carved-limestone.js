import {clamp,diffuseColor,dot,float,mix,normalWorldGeometry,positionWorld,vec3} from 'three/tsl';
import {GLOBAL_WIND_UNIFORMS} from '../wind-field.js';
import {SongStandardNodeMaterial,tslNoise2} from './material-base.js';
import {scan,surfaceNormal,surfaceRoughness} from './surface-maps.js';

// On a round face a dominant-axis projection leaves visible seams on
// the brow and both lips. Project the stone on all three axes in metres.
// The sculpt's own colour attribute contains the recessed shadows.
export function carvedLimestone(){
  const mat=new SongStandardNodeMaterial({snowProfile:'roof',vertexColors:true});
  mat.name='weathered-gate-limestone';
  const n=normalWorldGeometry,p=positionWorld.mul(1.14);
  const squared=n.mul(n),weights=squared.mul(squared);
  const w=weights.div(dot(weights,vec3(1)));
  const a=scan('aerial_rocks_02',p.zy);
  const b=scan('aerial_rocks_02',p.xz);
  const c=scan('aerial_rocks_02',p.xy);
  const blend=(u,v,q)=>u.mul(w.x).add(v.mul(w.y)).add(q.mul(w.z));
  const grain=blend(a.albedo,b.albedo,c.albedo);
  const grit=blend(vec3(0,a.xy.y,a.xy.x),vec3(b.xy.x,0,b.xy.y),vec3(c.xy,0));
  const variation=tslNoise2(p.xz.mul(2.356).add(p.y.mul(1.557)));
  const wet=GLOBAL_WIND_UNIFORMS.uRainIntensity.mul(.674);
  mat.normalNode=surfaceNormal(grit.mul(.134));
  mat.roughnessNode=surfaceRoughness(blend(a.roughness,b.roughness,c.roughness).mul(.646).add(.298),wet);
  const fleck=clamp(dot(grain,vec3(.496,.591,.562)).add(.811),.821,1.212);
  mat.postDiffuseColorNode=()=>diffuseColor.rgb.mul(fleck).mul(mix(.899,1.061,variation))
    .mul(float(1).sub(wet.mul(.322)));
  return mat;
}
