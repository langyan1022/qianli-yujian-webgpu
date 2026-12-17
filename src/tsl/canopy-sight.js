import {Vector4} from 'three/webgpu';
import {
  Fn,If,abs,cameraPosition,clamp,dot,float,fract,max,min,positionWorld,
  screenCoordinate,smoothstep,uniform,vec2,
} from 'three/tsl';

const focus=uniform(new Vector4(0,0,0,0));

export function setCanopyFocus(position,walking){
  const f=focus.value;
  if(!walking||!position){f.w=0;return;}
  f.set(position.x,position.y+.983,position.z,1);
}

// A tapered window only in the leaves between the lens and the walker.
// The capsule grows taller towards the character. Screen-space coverage
// keeps the remaining leaves in the opaque pass with ordinary depth writes.
export const visibleShoot=Fn(()=>{
  const keep=float(1).toVar();
  const ray=focus.xyz.sub(cameraPosition);
  const span=dot(ray,ray);
  const delta=positionWorld.sub(cameraPosition);
  const distance=dot(delta,delta);
  If(focus.w.greaterThan(0).and(span.lessThan(169)).and(distance.lessThan(span.add(2.8))),()=>{
    const t=clamp(dot(ray,delta).div(max(span,.001)),0,1.2);
    const gap=delta.sub(ray.mul(t));
    const vertical=max(0,abs(gap.y).sub(t.mul(.77)));
    const r=dot(gap.xz,gap.xz).add(vertical.mul(vertical));
    const clear=smoothstep(.185,.763,r);
    const beyond=smoothstep(.958,1.082,t);
    const lens=smoothstep(.174,1.109,distance);
    const weight=min(lens,max(clear,beyond));
    const noise=fract(dot(screenCoordinate.xy,vec2(.06711056,.00583715))).mul(52.982).fract();
    keep.assign(weight.sub(noise));
  });
  return keep.greaterThan(0);
})();
