// Spectrum《气运金龙》在传送阵中的实现。原雕塑坐标为 +X 向前、+Y 向下，
// 头部挂点转换为 Three.js 的 +Z 向前、+Y 向上，便于两地共用同一龙珠。
import * as THREE from 'three/webgpu';
import { createLoongStardust, createLoongSculptDust } from './loong-stardust.js';
import { createEtherealLoongTSLMaterial } from './tsl/vfx-flight-aura-node.js';

const N = 88, SCALE = 15.1, TAU = Math.PI * 2;
const { sin: sn, cos: cs, exp } = Math;
const { smoothstep, lerp } = THREE.MathUtils;
const vector = () => new THREE.Vector3();

function threadGeometry(rows, strips) {
  const g = new THREE.BufferGeometry();
  const count = strips*(rows+1)*2;
  g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(count*3),3).setUsage(THREE.DynamicDrawUsage));
  const uv = [], indices = [];
  for (let strip = 0; strip < strips; strip++) {
    for (let i = 0; i <= rows; i++) {
      uv.push(i/rows,strip/strips,i/rows,strip/strips);
      if (i === rows) continue;
      const a = (strip*(rows+1)+i)*2;
      indices.push(a,a+2,a+1,a+1,a+2,a+3);
    }
  }
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setIndex(indices);
  return g;
}

// 背鬃、尾穗和周身游丝共一个动态带状网格，按 mane.vert 的六束分流和尾焰包络采样。
function createThreads(frames) {
  const strips = 180, steps = 19;
  const g = threadGeometry(steps,strips);
  const { position } = g.attributes;
  const p = vector(), up = vector(), side = vector();
  function update(time) {
    for (let i = 0; i < strips; i++) {
      const ridge = i < 58, plume = i >= 148;
      const seed = (i*.61803399)%1, other = (i*.41313)%1;
      const u = ridge ? .025+Math.floor(i/2)/33 : plume ? .8+.15*other : .42*other;
      const length = ridge ? .06+.045*seed : plume ? .18+.11*seed : .49+.15*seed;
      for (let k = 0; k <= steps; k++) {
        const s = k/steps, phase = time*3-u*13-s*5, v = u+s*length;
        const j = Math.min(N-1, Math.floor(N*v)), f = Math.min(1,N*v-j);
        const a = frames[j], b = frames[j+1];
        up.lerpVectors(a.up,b.up,f);
        side.lerpVectors(a.side,b.side,f);
        const curl = ridge ? .45*(other-.5)+.26*sn(time*2.4-u*11-s*2)
          : TAU*(plume ? seed : (i%6)/6)+.42*sn(phase+seed*6)+.28*cs(8*s-time);
        const envelope = sn(s*2.78);
        const flare = ridge ? (.53+.31*seed)*(1-.66*u)*sn(s**.72*2.5) : plume ? (.6+.73*seed)*envelope : .15+.21*sn(phase);
        const r = lerp(a.radius,b.radius,f)+flare;
        p.lerpVectors(a.p,b.p,f).addScaledVector(up,cs(curl)*r).addScaledVector(side,sn(curl)*r);
        if (v>1) p.addScaledVector(b.forward,-(v-1)*SCALE);
        const w = (ridge ? .027 : plume ? .025 : .012)*(.22+seed)*(1-s*s);
        side.multiplyScalar(cs(curl)).addScaledVector(up,-sn(curl)+(ridge ? .8 : .25)).multiplyScalar(w);
        const h = (i*(steps+1)+k)*2;
        position.setXYZ(h,p.x-side.x,p.y-side.y,p.z-side.z);
        position.setXYZ(h+1,p.x+side.x,p.y+side.y,p.z+side.z);
      }
    }
    position.needsUpdate = true;
  }
  return {g,update};
}

export function buildEtherealChineseLoongRig(ritualUniforms) {
  const root = new THREE.Group(), headGroup = new THREE.Group();
  root.name = 'ritual-ethereal-chinese-loong';
  headGroup.name = 'loong-head-anchor';
  root.add(headGroup);

  const frames = Array.from({length:N+1}, () => ({
    p:vector(), forward:vector(), side:vector(), up:vector(), radius:0,
  }));
  const threads = createThreads(frames);
  const silk = new THREE.Mesh(threads.g, createEtherealLoongTSLMaterial(ritualUniforms,'silk'));
  silk.name = 'loong-flowing-crest';
  silk.frustumCulled = false;
  silk.renderOrder = 11;
  const bones = Array.from({length:12},() => new THREE.Matrix4());
  const dust = createLoongSculptDust(bones, ritualUniforms);
  const cloud = createLoongStardust(frames, ritualUniforms);
  root.add(cloud.sprite, silk, dust);
  const v = vector(), q = vector(), upAxis = new THREE.Vector3(0,1,0);
  const m = new THREE.Matrix4(), rot = new THREE.Matrix4(), identity = new THREE.Matrix4();
  const toHead = new THREE.Matrix4().set(0,0,1,0, 0,-1,0,0, 1,0,0,0, 0,0,0,1);
  function updateBody(time, launch, yaw) {
    const cy = cs(yaw), sy = sn(yaw);
    const angle = 1.24*time-.7+.13*sn(time*1.31);
    for (let j=0;j<=N;j++) {
      const u = j/N, frame = frames[j];
      const theta = angle-4.24*u;
      const wave = time*2.36-10.67*u-.41*sn(4.1*u+.36*time);
      // 抬升时收束侧摆，避免腰腹在螺旋内弯处折面。
      const r = 1+.085*sn(wave)-.1*launch;
      const x = 6.6*r*sn(theta), z = 4.3*r*cs(theta)+.68*(1-.8*launch)*sn(wave+.3);
      const y = 5.55+1.25*sn(2*theta+.5)+(.52+.84*u)*(1-.65*launch)*cs(wave)+launch*(23-14*u);
      frame.p.set(x*cy+z*sy,y,z*cy-x*sy);
      // serpent.js 的肩隆、腰、后胯和尾梢收束。
      const shape = (1-.24*u-.76*u**3.04)*(.87+.43*exp(-((u-.135)**2)*76)+.18*exp(-((u-.57)**2)*69));
      frame.radius = SCALE*(.053*shape+.0018)*(1+.049*sn(wave));
    }
    for (let j=0;j<=N;j++) {
      const u = j/N, {forward,side,up} = frames[j];
      forward.subVectors(frames[Math.max(j-1,0)].p,frames[Math.min(N,j+1)].p).normalize();
      side.crossVectors(upAxis,forward).normalize();
      side.applyAxisAngle(forward,.25*sn(time*1.14-5.4*u)+.13*cs(time*.52-3.45*u));
      up.crossVectors(forward,side).normalize();
    }
  }

  function joint(id,parent,pivot,rx,ry,rz) {
    const bone = bones[id];
    bone.makeRotationX(rx).multiply(rot.makeRotationY(ry)).multiply(rot.makeRotationZ(rz));
    q.copy(pivot).applyMatrix4(bone).negate().add(pivot);
    bone.setPosition(q).premultiply(parent);
  }
  function updatePose(progress, elapsed, portalYaw = 0) {
    const launch = smoothstep(progress,.32,.505)*(1-smoothstep(progress,.505,.82));
    const wave = elapsed*2.61, cry = launch+.32*(.5+.5*sn(wave*.94));
    updateBody(elapsed,launch,portalYaw);
    cloud.update();
    const {side,up,forward,p} = frames[0];
    m.makeBasis(side,up,forward).multiply(rot.makeRotationX(.04+.08*sn(wave)-.18*cry))
      .multiply(rot.makeRotationY(.14*sn(.77*wave)));
    headGroup.position.copy(p);
    headGroup.quaternion.setFromRotationMatrix(m);
    bones[0].copy(m).multiply(toHead).scale(v.setScalar(SCALE*.104)).setPosition(p);
    joint(1,bones[0],v.set(.724,.249,0),0,0,.075+.043*sn(wave*.81)+.29*cry);
    for (let i=0;i<4;i++) {
      const hind = i>1, sign = i%2?1:-1;
      const anchor = frames[hind?56:10], reach = sn(wave*.86+i*Math.PI+(hind?.89:0));
      const size = SCALE*(hind?.068:.091);
      bones[2+i].makeBasis(anchor.side,anchor.up,anchor.forward).multiply(toHead)
        .multiply(rot.makeRotationY(sign*((hind?-.97:-.275)+.217*reach)))
        .multiply(rot.makeRotationZ((hind?.78:.117-.32*cry)+reach*.31))
        .multiply(rot.makeRotationX(sign*((hind?.172:-.16)+.19*reach)))
        .scale(v.set(size,size,sign*size)).setPosition(anchor.p);
    }
    for (const sign of [-1,1]) {
      const index = sign===-1 ? 6 : 9;
      for (let j=0;j<3;j++) {
        const a = wave*1.42-.95*j+sign*.4;
        const at = v.set([1.79,1.37,.053][j],0,sign*[.29,.92,1.079][j]);
        joint(index+j,j?bones[index+j-1]:identity,at,.071*cs(a),.109*sn(a*.71),(.094+.045*j)*sn(a));
      }
      for (let j=0;j<3;j++) bones[index+j].premultiply(bones[0]);
    }
    threads.update(elapsed);
  }
  updatePose(0,0);
  return {root,headGroup,updatePose};
}
