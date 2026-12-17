import { Data3DTexture, LinearFilter, RepeatWrapping, RGFormat } from 'three/webgpu';
import {
  Fn, If, Loop, clamp, dot, exp, float, getViewPosition, int, interleavedGradientNoise,
  length, max, min, mix, normalize, screenCoordinate, smoothstep, texture3D,
  uniform, uv, vec3, vec4,
} from 'three/tsl';
import { skyField } from './weather-field.js';

// Periodic 3D density and its overhead sample for light scattering. Baking
// this small volume once avoids evaluating a noise octave at every ray step.
function makeDensity() {
  const size = 64, plane = size*size;
  let state = 71483;
  const rand = () => (state = (Math.imul(state,1664525)+1013904223) >>> 0)/4294967296;
  const sum = new Float32Array(plane*size);
  const blend = (a,b,w) => a+(b-a)*w;
  for (const [n,gain] of [[4,.527],[9,.278],[19,.141],[37,.054]]) {
    const grid = Float32Array.from({length:n*n*n},rand);
    const q = Array.from({length:size},(_,i) => {
      const v = i*n/size, a = Math.floor(v), f = v-a;
      return [a,(a+1)%n,f*f*(3-2*f)];
    });
    let index = 0;
    for (const [z,Z,fz] of q) for (const [y,Y,fy] of q) {
      const a = (z*n+y)*n, b = (z*n+Y)*n, c = (Z*n+y)*n, d = (Z*n+Y)*n;
      for (let x = 0; x < size; x++) {
        const [i,j,w] = q[x];
        const bottom = blend(blend(grid[a+i],grid[a+j],w),blend(grid[b+i],grid[b+j],w),fy);
        const top = blend(blend(grid[c+i],grid[c+j],w),blend(grid[d+i],grid[d+j],w),fy);
        sum[index++] += blend(bottom,top,fz)*gain;
      }
    }
  }
  const data = new Uint8Array(sum.length*2);
  for (let i = 0; i < sum.length; i++) {
    const j = (i%plane+size*5)%plane;
    data[2*i] = sum[i]*255;
    data[2*i+1] = sum[i-i%plane+j]*255;
  }
  const map = new Data3DTexture(data,size,size,size);
  map.name = 'stratus-density';
  map.format = RGFormat;
  map.wrapS = map.wrapT = map.wrapR = RepeatWrapping;
  map.minFilter = map.magFilter = LinearFilter;
  map.needsUpdate = true;
  return map;
}

let density;

// Integrate only the visible segment of the ray. The low layer pools on
// water and in streets, the high one crosses the saddles between peaks.
// The camera used by the final pass is an orthographic quad camera. Read
// matrices from the actual scene camera to keep flight and zoom coherent.
export function cloudBanks(camera,depth,colour) {
  const world = uniform(camera.matrixWorld);
  const inverse = uniform(camera.projectionMatrixInverse);
  density ??= makeDensity();
  const {snow,cloud,light,shift,air,sun} = skyField;
  const count = 20;
  const gaussian = (y,c,w) => {
    const q = y.sub(c).div(w);
    return exp(q.mul(q).negate());
  };
  return Fn(() => {
    const out = colour.toVar();
    If(max(cloud,snow).greaterThan(.001),()=>{
      const p = getViewPosition(uv(),depth.r,inverse);
      const eye = world.element(3).xyz;
      const dir = normalize(world.mul(vec4(p,0)).xyz);
      const down = max(dir.y.negate(),.0001);
      const begin = max(1.24,eye.y.sub(176).div(down));
      const water = max(0,eye.y.add(.44)).div(down);
      const top = max(0,float(176).sub(eye.y)).div(max(dir.y,.0001));
      const far = dir.y.greaterThan(0).select(top,water);
      const end = min(min(length(p),far),begin.add(1190));
      const span = max(end.sub(begin),0);
      const jitter = interleavedGradientNoise(screenCoordinate).mul(.82).add(.09);
      const drift = vec3(shift.x,0,shift.y).mul(1.43);
      const tau = float(1).toVar();
      const glow = float(0).toVar();
      const forward = max(0,dot(sun,dir));
      const daylight = forward.pow(6).mul(light).mul(.24).add(1);
      If(span.greaterThan(.02),()=>{
        Loop({end:int(count),type:'int',condition:'<'},({i})=>{
          // Sample quadratically near the eye and integrate exact step widths.
          const k = float(i);
          const left = k.div(count);
          const width = k.mul(2).add(1).mul(span).div(count*count);
          const t = begin.add(span.mul(left.mul(left))).add(width.mul(jitter));
          const pos = eye.add(dir.mul(t));
          const q = pos.sub(drift).mul(vec3(.00266,.0131,.00266));
          const field = texture3D(density,q).level(0);
          const n = field.r;
          const clumps = smoothstep(.358,.719,n);
          const h = pos.y;
          const low = gaussian(h,n.mul(11.8).add(1.07),10.24);
          const high = gaussian(h,n.mul(29).add(47),23);
          const wet = low.mul(.0104).add(high.mul(.0086));
          const fog = wet.mul(clumps.mul(1.24).add(.056)).add(.00026).mul(cloud);
          const ice = low.mul(.0034).add(.00132).mul(clumps.mul(.52).add(.707)).mul(snow);
          const extinction = fog.add(ice).mul(width).mul(smoothstep(2,16,t));
          const transmittance = exp(extinction.negate());
          const scatter = clamp(n.sub(field.g).mul(.647).add(.953),.672,1.224);
          glow.addAssign(tau.mul(transmittance.oneMinus()).mul(scatter));
          tau.mulAssign(transmittance);
        });
      });
      const tint = mix(air,air.mul(vec3(.914,.974,1.04)),snow);
      out.assign(out.mul(tau).add(tint.mul(glow).mul(daylight)));
    });
    return out;
  })();
}
