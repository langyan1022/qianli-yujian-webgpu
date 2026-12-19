import {leafColour} from './seasonal-foliage.js';
import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RedFormat, RepeatWrapping } from 'three/webgpu';
import {
  Fn, If, abs, clamp, diffuseColor, dot, float, mix, normalWorldGeometry, positionWorld,
  smoothstep, texture, uv, vec2, vec3,
} from 'three/tsl';
import { roofHeight, skyField, trackMask } from './weather-field.js';

function makeGrain() {
  const size = 256, data = new Uint8Array(size*size);
  let seed = 8251;
  for (let i = 0; i < data.length; i++) {
    seed = (Math.imul(seed,1664525)+1013904223) >>> 0;
    data[i] = seed >>> 24;
  }
  const map = new DataTexture(data,size,size,RedFormat);
  map.name = 'snow-grain';
  map.wrapS = map.wrapT = RepeatWrapping;
  map.minFilter = LinearMipmapLinearFilter;
  map.magFilter = LinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

const grain = makeGrain();

// Snow belongs to the diffuse layer between the base surface and lighting.
// Keep tile ridges, the pores of stone and the colours of thinly dusted grass.
// A branch can catch a little powder even when its leaf cards face sideways.
export function snowColour(profile) {
  const seasonal = profile === 'leaves' || profile === 'riverbank' || profile === 'orchard';
  const plants = seasonal || profile === 'needles';
  const road = profile === 'road';
  const path = profile === 'street' || road;
  const rocky = profile === 'rock';
  const roof = profile === 'roof';
  return Fn(()=>{
    const result = (seasonal ? leafColour(diffuseColor.rgb,1,profile) : diffuseColor.rgb).toVar();
    If(skyField.cover.greaterThan(.001),()=>{
      const p = positionWorld;
      const n = normalWorldGeometry;
      const point = p.xz.add(p.y.mul(vec2(.248,.471)));
      const drift = texture(grain,point.mul(.00184)).r;
      const lumps = texture(grain,point.mul(.0113)).r;
      const grains = texture(grain,point.mul(.143)).r;
      const wind = drift.mul(.53).add(lumps.mul(.314)).add(grains.mul(.156));
      const level = plants ? abs(n.y).mul(.58).add(.426) : n.y;
      const facing = smoothstep(rocky ? .367 : .197,roof ? .756 : .894,level.add(lumps.sub(.5).mul(.38)));
      const light = clamp(dot(result,vec3(.26,.63,.11)).mul(2.76),0,1);
      // Settled snow is thin along the tread. Preserve the paired ruts
      // already in the summer road texture, with a wind-broken shoulder.
      let compression = float(0);
      if (road) {
        const centre = abs(uv().x.sub(.5).add(lumps.sub(.5).mul(.047)));
        const rut = smoothstep(.009,.054,abs(centre.sub(.203))).oneMinus();
        compression = smoothstep(.09,.439,centre).oneMinus().mul(.179).add(rut.mul(.255));
      }
      const soil = road ? .609 : path ? .748 : plants ? .591 : rocky ? .622 : roof ? .447 : .552;
      const start = float(soil).add(wind.sub(.5).mul(1.657)).sub(light.mul(.087)).add(compression);
      const melt = smoothstep(start.sub(.213),start.add(.427),skyField.cover);
      const mask = facing.mul(melt).mul(smoothstep(.051,.417,p.y));
      const offset = vec3(lumps.sub(.5),0,drift.sub(.5)).mul(.359);
      const centre = p.add(offset);
      const sky = q=>smoothstep(-.153,.017,p.y.sub(roofHeight(q)));
      const shelter = sky(centre);
      // Blown powder reaches just inside an eave. Soften the contact
      // without covering the threshold or paving deep inside a gallery.
      const sx = vec3(.37,0,.19), sz = vec3(-.19,0,.37);
      const fringe = sky(centre.add(sx)).add(sky(centre.sub(sx)))
        .add(sky(centre.add(sz))).add(sky(centre.sub(sz)));
      const open = shelter.mul(.339).add(fringe.mul(.16525));
      const powder = mix(vec3(.462,.542,.607),vec3(.857,.891,.944),
        light.mul(.367).add(grains.mul(.224)).add(lumps.mul(.283)).add(.146));
      const depth = mask.mul(open).mul(smoothstep(0,.216,skyField.cover));
      const strength = plants ? .449 : path ? .711 : rocky ? .662 : roof ? .845 : .861;
      const print = path || roof || profile === 'earth' ? trackMask(p) : float(0);
      const amount = depth.mul(strength).mul(print.mul(.694).oneMinus());
      const wet = result.mul(float(1).sub(skyField.cover.mul(path ? .426 : .158).mul(open)));
      result.assign(mix(wet,powder.mul(wind.mul(.323).add(.831)),amount));
    });
    return result;
  })();
}
