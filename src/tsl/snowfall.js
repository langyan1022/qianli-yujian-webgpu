import * as THREE from 'three/webgpu';
import {
  Fn, abs, attribute, cameraPosition, cameraWorldMatrix, cos, dot, float, fract, length,
  max, min, mix, positionGeometry, sin, smoothstep, uniform, uv, varying, vec2, vec3,
} from 'three/tsl';
import { roofHeight, skyField } from './weather-field.js';

// Three overlapping world-space volumes keep the nearest flakes legible
// without turning the far bank into a wall of white points. Traversal uses
// the camera only for wrapping. A camera pan never drags the snow with it.
function makeSeeds() {
  const bands = [[2140,10],[5790,26],[9130,64]];
  const count = bands.reduce((sum,[n]) => sum+n,0);
  const data = new Float32Array(count*4);
  let seed = 310462, i = 0;
  const random = () => ((seed = (Math.imul(seed,1664525) + 1013904223) >>> 0)/4294967296);
  for (const [n,span] of bands) for (let j = 0; j < n; j++) {
    data[i++] = random(); data[i++] = random(); data[i++] = random(); data[i++] = span;
  }
  return new THREE.InstancedBufferAttribute(data,4);
}

export function createSnowfall(root) {
  const geometry = new THREE.InstancedBufferGeometry();
  const quad = new THREE.PlaneGeometry(2,2);
  geometry.setIndex(quad.index);
  for (const name of ['position','uv']) geometry.setAttribute(name,quad.getAttribute(name));
  const seeds = makeSeeds();
  geometry.setAttribute('flakeSeed',seeds);
  geometry.instanceCount = seeds.count;

  const clock = uniform(0);
  const seed = attribute('flakeSeed','vec4');
  const amplitude = fract(seed.y.mul(147.112).add(seed.z.mul(71.752)));
  const speed = mix(.59,1.664,amplitude);
  const phase = seed.z.mul(87.816).add(seed.x.mul(44.762));
  const t = clock.mul(speed);
  const turn = t.mul(2.715).add(phase);
  const sway = t.mul(1.473).add(phase);
  const span = vec3(1,.77,1).mul(seed.w);
  const shift = skyField.shift.mul(speed.mul(.723));
  const advection = vec3(
    shift.x.add(sin(sway).mul(.251)).add(cos(turn).mul(.044)),
    t.negate().add(cos(sway).mul(.063)),
    shift.y.add(cos(sway.mul(.765)).mul(.167)).add(sin(turn).mul(.037)),
  );
  const rel = fract(seed.xyz.add(advection.sub(cameraPosition).div(span)).add(.5)).sub(.5).mul(span);
  const center = rel.add(cameraPosition);
  const dist = length(rel);
  const twist = abs(sin(turn));
  const fade = Fn(() => {
    const limit = max(length(rel.xz),abs(rel.y).div(.77)).div(seed.w);
    const body = smoothstep(.47,1.67,dist).mul(smoothstep(.343,.499,limit).oneMinus());
    const open = smoothstep(.016,.29,center.y.sub(roofHeight(center)));
    const visible = smoothstep(seed.x.mul(.962),seed.x.mul(.962).add(.057),skyField.snow);
    return body.mul(open).mul(visible).mul(twist.mul(.36).add(.57));
  });
  const alpha = varying(fade(),'snowLight');
  const material = new THREE.MeshBasicNodeMaterial({
    transparent:true, depthWrite:false, side:THREE.FrontSide, fog:false,
  });
  material.positionNode = Fn(() => {
    const radius = min(mix(.0062,.0198,amplitude).add(dist.mul(.00058)),dist.mul(.0052));
    const q = positionGeometry.xy.mul(vec2(.61,.86).add(vec2(.34,.07).mul(twist)));
    const w = sin(turn), h = cos(turn);
    const right = cameraWorldMatrix.element(0).xyz;
    const up = cameraWorldMatrix.element(1).xyz;
    const dx = right.mul(q.x.mul(h).sub(q.y.mul(w)));
    const dy = up.mul(q.y.mul(h).add(q.x.mul(w)));
    return center.add(dx.add(dy).mul(radius));
  })();
  material.colorNode = mix(vec3(.391,.472,.572),vec3(1.74,1.85,1.91),skyField.light);
  material.opacityNode = Fn(() => {
    const q = uv().sub(.5).mul(2);
    const d = dot(q,q);
    const a = smoothstep(.016,.911,d).oneMinus().mul(alpha);
    a.lessThan(float(.005)).discard();
    return a;
  })();
  const mesh = new THREE.Mesh(geometry,material);
  mesh.name = 'windborne-snow';
  mesh.frustumCulled = false;
  mesh.renderOrder = 169;
  mesh.visible = false;
  root.add(mesh);
  return {mesh,update(time,amount) {
    mesh.visible = amount > .002; clock.value = time;
  }};
}
