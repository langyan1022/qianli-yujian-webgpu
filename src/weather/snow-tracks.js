import { DataTexture, LinearFilter, MathUtils, RedFormat, Vector3 } from 'three/webgpu';

const {smoothstep} = MathUtils;
export const TRAIL_WIDTH = 24;
const size = 768, pixels = size/TRAIL_WIDTH;
const contact = new Vector3();

// Derive the boot centre and bearing from the same rigid support vertices
// used by inverse kinematics. A stride counter alone marks airborne poses.
export function readBoot({bone,points},forwardX,forwardZ,out) {
  if (!points.length) return false;
  bone.updateWorldMatrix(true,false);
  let low = Infinity, back = Infinity, front = -Infinity, left = Infinity, right = -Infinity;
  let heelX, heelZ, toeX, toeZ;
  for (const p of points) {
    const {x,y,z} = contact.copy(p).applyMatrix4(bone.matrixWorld);
    const u = x*forwardX + z*forwardZ;
    const v = z*forwardX - x*forwardZ;
    if (u < back) {back=u; heelX=x; heelZ=z;}
    if (u > front) {front=u; toeX=x; toeZ=z;}
    low = Math.min(y,low);
    left = Math.min(left,v);
    right = Math.max(right,v);
  }
  out.x = ((front+back)*forwardX-(left+right)*forwardZ)*.5;
  out.z = ((front+back)*forwardZ+(left+right)*forwardX)*.5;
  out.y = low;
  const dx = toeX-heelX, dz = toeZ-heelZ;
  // A boot rolling up on its toe can be almost vertical. Stabilise its
  // bearing with the body axis and keep the heel in the original print.
  out.yaw = Math.atan2(dx+forwardX*.27,-dz-forwardZ*.27);
  return Number.isFinite(low);
}

export function createSnowTracks() {
  const data = new Uint8Array(size*size);
  const map = new DataTexture(data,size,size,RedFormat);
  map.name = 'snow-footfalls';
  map.minFilter = map.magFilter = LinearFilter;
  map.generateMipmaps = false;
  map.needsUpdate = true;
  const origin = new Vector3();
  const marks = [], last = [null,null], sample = {};
  const prev = [new Vector3(),new Vector3()], anchor = new Vector3();
  let following = false;
  let age = 0, refresh = 0, dirty = false;
  function paint(mark) {
    const u = (mark.x-origin.x)*pixels, v = (mark.z-origin.z)*pixels;
    if (u < -8 || v < -8 || u >= size+8 || v >= size+8 || Math.abs(mark.y-origin.y)>1.54) return;
    const c = Math.cos(mark.yaw), s = Math.sin(mark.yaw);
    const ink = 244*(1-smoothstep(age-mark.time,4,23));
    for (let j=Math.max(Math.floor(v)-7,0); j<Math.min(v+7,size); j++) {
      for (let i=Math.max(Math.floor(u)-7,0); i<Math.min(u+7,size); i++) {
        const x = (i+.5-u)/pixels, z = (j+.5-v)/pixels;
        const a = x*s-z*c, b = (x*c+z*s)*mark.side;
        const toe = ((a-.059)/.096)**2 + ((b+.004)/.062)**2;
        const arch = (a/.097)**2 + ((b-.015)/.034)**2;
        const heel = ((a+.094)/.055)**2 + (b/.048)**2;
        const shoe = Math.min(toe,arch,heel);
        const pressure = 1-smoothstep(shoe,.446,1.623);
        const index = j*size+i;
        data[index] = Math.max(data[index],Math.round(ink*pressure));
      }
    }
  }
  function stamp(k,boot) {
    const prev = last[k];
    if (prev && Math.hypot(prev.x-boot.x,prev.z-boot.z) < .354) return;
    const mark = {x:boot.x,y:boot.y,z:boot.z,yaw:boot.yaw,side:k ? -1 : 1,time:age};
    marks.push(mark);
    last[k] = mark;
    if (marks.length > 74) marks.shift();
    dirty = true;
  }
  function flush() {
    marks.length = 0;
    last.fill(null);
    following = false;
    data.fill(0);
    map.needsUpdate = true;
    dirty = false;
    refresh = age;
  }
  function update(dt,player,walking,cover,snow,roofs) {
    if (cover < .065) {
      if (marks.length) flush();
      return;
    }
    if (dt <= 0 || !player) return;
    age += dt*(.32+.82*snow);
    while (marks.length && age-marks[0].time > 23) {
      const removed = marks.shift();
      if (last[0] === removed) last[0] = null;
      if (last[1] === removed) last[1] = null;
      dirty = true;
    }
    const {x,y,z} = player.position;
    const ox = Math.round(x*.5)*2-TRAIL_WIDTH/2;
    const oz = Math.round(z*.5)*2-TRAIL_WIDTH/2;
    if (ox !== origin.x || oz !== origin.z || Math.abs(origin.y-y) > .45) {
      if (Math.hypot(origin.x-ox,origin.z-oz) > TRAIL_WIDTH && marks.length) flush();
      origin.set(ox,y,oz);
      dirty ||= marks.length>0;
    }
    const hero = player.userData.hero, soles = hero?.motion?.soles;
    const grounded = walking && soles?.length === 2 && hero.footSurfaceYAt;
    if (grounded) {
      const distance = Math.hypot(x-anchor.x,z-anchor.z);
      const limit = distance*.71 + dt*.117;
      const continuous = following && distance < .64;
      const fx = -Math.sin(player.rotation.y), fz = -Math.cos(player.rotation.y);
      for (let k=0; k<2; k++) {
        if (!readBoot(soles[k],fx,fz,sample)) continue;
        // A sliding toe can pass within millimetres of the floor during
        // swing. Require the planted boot to slow down relative to the hips.
        const motion = Math.hypot(sample.x-prev[k].x,sample.z-prev[k].z);
        prev[k].copy(sample);
        if (continuous && motion > limit) continue;
        const floor = (grounded.sole ?? grounded)(sample.x,sample.z,y,.26);
        const gap = sample.y-floor;
        if (gap > .054 || gap < -.094 || floor < .18 || roofs.heightAt(sample.x,sample.z)>floor+.154) continue;
        stamp(k,sample);
      }
    }
    following = Boolean(grounded);
    anchor.copy(player.position);
    if (!dirty && (!marks.length || age < refresh)) return;
    refresh = age+.56;
    dirty = false;
    data.fill(0);
    for (const mark of marks) paint(mark);
    map.needsUpdate = true;
  }
  return {map,origin,update,get count(){return marks.length;}};
}
