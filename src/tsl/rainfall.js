import * as THREE from 'three/webgpu';
import {
  Fn, abs, attribute, cameraPosition, cross, float, fract, length, mix, normalize,
  positionGeometry, sin, smoothstep, uniform, uv, varying, vec3,
} from 'three/tsl';
import { roofHeight, skyField } from './weather-field.js';

// Integrate rain travel instead of multiplying the current velocity by
// elapsed world time. The latter accelerates and reverses the rain after a
// few minutes of changing wind. Both realms use the same roof rejection.
export function createRainfall(parent,{dropCount=4900,name='weather-rain-streaks'}={}) {
  const geometry = new THREE.InstancedBufferGeometry();
  const plane = new THREE.PlaneGeometry(2,1);
  geometry.setIndex(plane.index);
  for (const field of ['position','uv']) geometry.setAttribute(field,plane.getAttribute(field));
  let s = 77103;
  const rand = () => (s = (Math.imul(s,1664525)+1013904223) >>> 0)/4294967296;
  const seeds = Float32Array.from({length:dropCount*4},rand);
  geometry.setAttribute('rainSeed',new THREE.InstancedBufferAttribute(seeds,4));
  geometry.instanceCount = dropCount;
  const intensity = uniform(0);
  const travel = uniform(new THREE.Vector3());
  const velocity = uniform(new THREE.Vector3());
  const seed = attribute('rainSeed','vec4');
  const speed = seed.z.mul(.36).add(.81);
  const span = mix(vec3(31,22,31),vec3(126,71,126),smoothstep(.259,.281,seed.y));
  const d = travel.mul(speed).sub(cameraPosition);
  const rel = fract(vec3(seed.x,fract(seed.y.mul(71.519)),seed.z).add(d.div(span)).add(.5)).sub(.5).mul(span);
  const start = cameraPosition.add(rel);
  const dir = normalize(velocity);
  const amount = varying(Fn(() => {
    const active = smoothstep(seed.w.mul(.96),seed.w.mul(.96).add(.086),intensity);
    const veil = smoothstep(.327,.496,length(rel.xz).div(span.x)).oneMinus();
    const focus = smoothstep(.71,2.77,length(rel));
    const clear = smoothstep(.008,.29,start.y.sub(roofHeight(start)));
    return active.mul(veil).mul(focus).mul(clear).mul(intensity.mul(.248).add(.237));
  })(),'rainAlpha');
  const mat = new THREE.MeshBasicNodeMaterial({
    transparent:true,depthWrite:false,side:THREE.DoubleSide,fog:false,
  });
  mat.forceSinglePass = true;
  mat.positionNode = Fn(() => {
    const across = normalize(cross(dir,rel.negate()).add(vec3(.0001,0,0)));
    const size = mix(.29,.792,intensity).mul(speed);
    const width = length(rel).mul(.00034).add(.0047);
    return start.sub(dir.mul(positionGeometry.y.add(.5).mul(size))).add(across.mul(positionGeometry.x.mul(width)));
  })();
  mat.colorNode = mix(vec3(.264,.32,.417),vec3(.84,.91,.92),skyField.light);
  mat.opacityNode = Fn(() => {
    const across = float(1).sub(abs(uv().x.mul(2).sub(1)));
    const a = amount.mul(across).mul(sin(uv().y.mul(Math.PI)));
    a.lessThan(.002).discard();
    return a;
  })();
  const mesh = new THREE.Mesh(geometry,mat);
  mesh.name = name;
  mesh.frustumCulled = false;
  mesh.renderOrder = 8;
  mesh.visible = false;
  parent.add(mesh);
  return {mesh,update(dt,wind,rain){
    mesh.visible = rain > .015;
    if (!mesh.visible) return;
    const speed = 1.21 + wind.strength*8.65;
    velocity.value.set(wind.dirX*speed,-13-rain*9.79,wind.dirZ*speed);
    travel.value.addScaledVector(velocity.value,dt);
    intensity.value = rain;
  }};
}
