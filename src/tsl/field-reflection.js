import * as THREE from 'three/webgpu';
import {
  Fn, If, Loop, abs, clamp, cos, exp, float, floor, fract, length, max, min, mix,
  normalize, positionWorld, sin, smoothstep, texture, uniform, uniformArray, vec2, vec3, vec4,
} from 'three/tsl';
import {tslHash21,tslNoise2} from './material-base.js';
import {GLOBAL_WIND_UNIFORMS} from '../wind-field.js';

// All basins in the main scroll share one narrow render target. A reflected
// silhouette is mirrored at its own water level, then projected into this
// view. We do not capture a second world or use one camera per terrace.
export const fieldImage=new THREE.RenderTarget(576,324,{depthBuffer:true});
fieldImage.texture.name='paddy-reflected-silhouettes';
export const fieldProjection=uniform(new THREE.Matrix4());
export const fieldMix=uniform(0);
export const fieldRings=Array.from({length:12},()=>new THREE.Vector4());
const rings=uniformArray(fieldRings,'vec4');

export const surfaceWake=Fn(([time])=>{
  const at=positionWorld.xz;
  const movement=vec2(0).toVar();
  If(fieldMix.greaterThan(0),()=>{
    Loop(fieldRings.length,({i})=>{
      const ring=rings.element(i);
      const offset=at.sub(ring.xy);
      If(ring.w.greaterThan(.001).and(max(abs(offset.x),abs(offset.y)).lessThan(1.52)),()=>{
        const r=max(.001,length(offset));
        const wave=r.sub(ring.z.mul(1.12).add(.075));
        const phase=sin(wave.mul(43));
        const size=exp(wave.mul(wave).mul(-37)).mul(ring.w).mul(.17);
        movement.addAssign(offset.div(r).mul(phase).mul(size));
      });
    });
  });
  const rain=GLOBAL_WIND_UNIFORMS.uRainIntensity;
  If(rain.greaterThan(.025),()=>{
    const grid=at.mul(1.61);
    const seed=tslHash21(floor(grid));
    const life=fract(seed.mul(21.37).add(time.mul(1.633)));
    const delta=fract(grid).sub(vec2(seed,fract(seed.mul(7.32))).mul(.24).add(.38));
    const dist=max(.001,length(delta));
    const pulse=dist.sub(life.mul(.343));
    const drop=exp(pulse.mul(pulse).mul(-256)).mul(cos(pulse.mul(91))).mul(float(1).sub(life));
    movement.addAssign(delta.div(dist).mul(drop).mul(rain).mul(.121));
  });
  return movement;
});

export const reflectedSky=Fn(([eye,waves,fresnel,grain])=>{
  const direction=normalize(eye);
  const sky=direction.xz.negate().add(waves.mul(.263));
  const height=clamp(direction.y.add(waves.y.mul(.417)),0,1);
  const ridges=tslNoise2(sky.mul(6.83)).mul(.191)
    .add(tslNoise2(sky.mul(23.53)).mul(.071)).add(.038);
  const ridge=smoothstep(ridges.sub(.077),ridges.add(.053),height);
  const mist=tslNoise2(sky.mul(2.12).add(height.mul(2.91)));
  const upper=mix(vec3(.112,.244,.331),vec3(.49,.591,.562),mist);
  const glow=mix(vec3(.528,.565,.538),upper,smoothstep(.009,.579,height));
  const distant=mix(vec3(.072,.151,.151),vec3(.236,.399,.378),grain);
  const fill=mix(distant,glow,ridge).toVar();
  If(fieldMix.greaterThan(0),()=>{
    const projected=fieldProjection.mul(vec4(positionWorld,1));
    const coord=projected.xy.div(max(projected.w,.01)).mul(vec2(.5,-.5)).add(.5);
    const edge=max(abs(coord.x.sub(.5)),abs(coord.y.sub(.5)));
    const visible=float(1).sub(smoothstep(.464,.505,edge));
    const shift=waves.mul(vec2(.123,.221)).mul(float(1).sub(fresnel.mul(.428)));
    const sample=clamp(coord.add(shift),vec2(.002),vec2(.998));
    const blur=vec2(0,min(.011,abs(waves.y).mul(.301).add(.0018)));
    const read=at=>texture(fieldImage.texture,at).level(0);
    const surface=read(sample).mul(.54).add(read(sample.sub(blur)).add(read(sample.add(blur))).mul(.23));
    const opacity=fieldMix.mul(visible).mul(.883);
    fill.assign(fill.mul(float(1).sub(surface.a.mul(opacity))).add(surface.rgb.mul(opacity)));
  });
  return fill;
});
