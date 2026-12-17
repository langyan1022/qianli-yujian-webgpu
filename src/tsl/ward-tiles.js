import { DoubleSide } from 'three/webgpu';
import {
  abs, clamp, dFdx, dFdy, diffuseColor, dot, float, floor, fract,
  fwidth, length, max, mix, positionWorld, sign, smoothstep, uv, vec3,
} from 'three/tsl';
import { GLOBAL_WIND_UNIFORMS } from '../wind-field.js';
import { SongStandardNodeMaterial, tslNoise2 } from './material-base.js';
import { scan, surfaceNormal, surfaceRoughness } from './surface-maps.js';

// The ridge covers are 21.8 cm apart. The tile courses run downslope and
// continue round the lifted corners. Respect rotations of instanced wards.
export function tileCourses(p,t){
  const u=fract(t.x).sub(.5),v=fract(t.y);
  const lip=float(1).sub(smoothstep(.014,.181,v));
  const edge=smoothstep(.876,.99,v);
  const cap=float(1).sub(smoothstep(.124,.398,abs(u)));
  const groove=float(1).sub(smoothstep(.01,.105,abs(abs(u).sub(.342))));
  const clarity=float(1).sub(smoothstep(.127,.864,fwidth(t.x).add(fwidth(t.y).mul(.226))));
  const body=tslNoise2(floor(t).mul(1.762)).mul(.29).add(.856);
  const clay=body.mul(cap.mul(.305).add(1).sub(groove.mul(.226))).mul(edge.mul(.218).add(1).sub(lip.mul(.537)));
  const dx=dFdx(p),dy=dFdy(p),a=dFdx(t),b=dFdy(t);
  const orientation=sign(a.x.mul(b.y).sub(a.y.mul(b.x)));
  function tangent(d){
    return d.mul(orientation.div(max(1e-8,length(d))));
  }
  const cross=tangent(dx.mul(b.y).sub(dy.mul(a.y)));
  const along=tangent(dy.mul(a.x).sub(dx.mul(b.x)));
  const ridge=u.mul(3.761).mul(float(1).sub(smoothstep(.22,.417,abs(u))));
  const wave=edge.mul(.36).sub(lip.mul(.278));
  return {clay,clarity,gradient:cross.mul(ridge).add(along.mul(wave))};
}

export function wardTiles(){
  const mat=new SongStandardNodeMaterial({snowProfile:'roof',vertexColors:true,side:DoubleSide});
  mat.name='ward-lapped-clay';
  mat.sharedSurface = true;
  const p=positionWorld,t=uv();
  const wear=scan('worn_mossy_plasterwall',p.xz.add(p.y.mul(.741)).div(3.134));
  const grain=clamp(dot(wear.albedo,vec3(1.144,1.43,1.01)).add(.345),.64,1.35);
  const solid=smoothstep(-.2,0,t.y);
  const variation=tslNoise2(p.xz.mul(.459).add(p.y.mul(.51)));
  const {clay,clarity,gradient}=tileCourses(p,t);
  const intact=solid.mul(clarity);
  const shade=grain.mul(mix(.81,1.138,variation)).mul(mix(1,clay,intact));
  const rain=GLOBAL_WIND_UNIFORMS.uRainIntensity.mul(mix(.34,.942,solid));
  mat.postDiffuseColorNode=()=>diffuseColor.rgb.mul(shade).mul(float(1).sub(rain.mul(.393)));
  mat.normalNode=surfaceNormal(gradient.mul(intact).add(vec3(wear.xy.x,0,wear.xy.y).mul(.091)));
  mat.roughnessNode=surfaceRoughness(wear.roughness.mul(.812).add(.142).sub(.177),rain);
  return mat;
}
