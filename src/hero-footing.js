import { MathUtils, Matrix4, Quaternion, Vector3 } from 'three/webgpu';
import { createFlightSupport } from './hero-flight.js';

const { clamp, smoothstep } = MathUtils;
const up = new Vector3(0, 1, 0);

// 连续缓坡用切平面。石阶另外测量，断崖维持控制器的可站立高度。
function sampleSlope(surface, origin, slope) {
  const { x, y, z } = origin;
  const r = .32;
  const left = surface(x - r, z, y, .24), right = surface(x + r, z, y, .24);
  const back = surface(x, z - r, y, .24), front = surface(x, z + r, y, .24);
  const dx = (right - left) / (2 * r), dz = (front - back) / (2 * r);
  const grade = Math.hypot(dx, dz);
  if (!(grade > .005 && grade <= .42)) return false;
  const centre = (left + right + front + back) * .25;
  if (Math.abs(centre - y) > .14) return false;
  // 下坡时控制器可能尚未落到支撑面。复核中心高程，排除对角穿过台阶的误判。
  const base = Math.abs(centre - y) > .006 ? surface(x, z, y, .24) : centre;
  const error = Math.max(Math.abs(centre - base), Math.abs((left + right) * .5 - centre));
  const weight = smoothstep(grade, .005, .018) * (1 - smoothstep(grade, .34, .42)) *
    (1 - smoothstep(error, .005, .017));
  if (!(weight > 0)) return false;
  slope.set(dx * weight, y + (centre - y) * weight, dz * weight);
  return true;
}

// Detect the strongest nearby break in the height field. The steps at
// a fitted porch can have different heights, a sloping apron and a sill.
function surveyStairs(sample, origin, grade, planar) {
  const {x,y,z}=origin, r=.876;
  const l=sample(x-r,z,y,.56), h=sample(x+r,z,y,.56);
  const b=sample(x,z-r,y,.56), f=sample(x,z+r,y,.56);
  const low=Math.min(l,h,b,f,y), high=Math.max(l,h,b,f,y);
  // 4-way samples at the outer reach of a boot can miss a narrow bank
  // under both feet. The shorter baseline catches a crest between them.
  let middle=y*4,range=high-low,error=0;
  for(const s of [-1,1])for(const t of [-1,1]){
    const value=sample(x+s*.318,z+t*.318,y,.56);
    range=Math.max(range,Math.abs(value-y));
    if(planar)error=Math.max(error,Math.abs(value-y-.318*(s*grade.x+t*grade.z)));
    if(Math.abs(value-y)<.56)middle+=value-y;
  }
  if(range<.007||!Number.isFinite(range))return 0;
  const bank=()=>{
    grade.set(clamp((h-l)/(2*r),-.6,.6),y*.45+middle*.1375,clamp((f-b)/(2*r),-.6,.6));
    return -1;
  };
  if(!(high-low>.027 && y-low<.925 && high-y<.925))return bank();
  if (planar && Math.max(error,
    Math.abs(l-y+grade.x*r), Math.abs(h-y-grade.x*r),
    Math.abs(b-y+grade.z*r), Math.abs(f-y-grade.z*r)) < .006) return 0;
  const dx=h-l,dz=f-b;
  const width=Math.hypot(dx,dz)/(2*r);
  const useX=Math.abs(dx)>Math.abs(dz);
  const sign=(useX?dx:dz)<0?-1:1;
  const cross=(u,v)=>sample(x+(useX?sign*u:v),z+(useX?v:sign*u),y,.56);
  let last=cross(-r,0),score=0,ref=0,centre=0;
  for(let j=-4;j<=5;j++){
    const u=r*j/5, level=j?cross(u,0):y;
    const gain=(level-last)/(1+Math.abs(u-.1));
    if(gain>score){score=gain;ref=(last+level)*.5;}
    if(Math.abs(j)<4)centre+=level;
    last=level;
  }
  if(score<.016)return bank();
  function edge(v){
    let near=-r,far=r;
    for(let i=0;i<9;i++) {
      const t=(near+far)*.5;
      if(cross(t,v)>ref)far=t;
      else near=t;
    }
    return (near+far)*.5;
  }
  const a=edge(-.064),c=edge(.064);
  const cut=(a+c)*.5;
  const rise=cross(cut+.015,0)-cross(cut-.015,0);
  const broad=cross(cut+.062,0)-cross(cut-.062,0);
  if(!(rise>.024 && rise<.356&&rise>.62*broad))return bank();
  const drift=clamp((a-c)/.128,-1.24,1.24);
  const k=Math.max(.01,width)/Math.hypot(1,drift);
  grade.set(k*(useX?sign:drift), centre/7, k*(useX?drift:sign));
  return Math.min(1,(high-low)*6)*(1-smoothstep(Math.abs(cut),.295,r));
}

function legFor({ bone, points, hull=points, rigid=hull, soleNormal, bootFrame }) {
  return {
    foot: bone, shin: bone.parent, thigh: bone.parent.parent, points, hull, rigid, soleNormal, bootFrame,
    destination: new Vector3(), hip: new Vector3(), knee: new Vector3(), ankle: new Vector3(), scale: new Vector3(),
    upperQ: new Quaternion(), lowerQ: new Quaternion(), ankleQ: new Quaternion(),
    targetY: 0, lowest: 0, support: 0, upper: 0, lower: 0,
  };
}

// 缓坡保留水平步幅和离地量，跨阶时允许鞋尖先收后放。
export function createSlopeFooting(soles) {
  if (soles.length !== 2 || soles.some(({ bone, points }) =>
    !points.length || !bone.parent?.name.endsWith('Leg') || !bone.parent?.parent?.name.endsWith('UpLeg'))) return null;
  const legs = soles.map(legFor);
  const placeForFlight = createFlightSupport(legs);
  const origin = new Vector3(), slope = new Vector3(), forward = new Vector3();
  const dir = new Vector3(), bend = new Vector3(), pole = new Vector3(), point = new Vector3();
  const target = new Vector3(), kneeTarget = new Vector3(), from = new Vector3(), to = new Vector3();
  const groundQ = new Quaternion(), tilt = new Quaternion(), delta = new Quaternion(), parentQ = new Quaternion();
  const anchor = new Vector3(), plane = new Vector3();
  let previousSurface, reuse = 0, valid = false, step = false;

  // Select the outside of the boot in eight horizontal directions,
  // plus its leading point toward the next riser.
  const rim=Array.from({length:9},(_,i)=>{
    const a=i*Math.PI/4;
    return {nx:Math.cos(a),nz:Math.sin(a),high:0,x:0,z:0};
  });
  function tread(leg, sample, clearance) {
    const {ankle,ankleQ,scale}=leg;
    const advance=rim[8], d=Math.hypot(slope.x,slope.z)||1;
    advance.nx=slope.x/d;
    advance.nz=slope.z/d;
    for(const r of rim)r.high=-Infinity;
    let bottom=Infinity;
    for(const p of leg.hull){
      point.copy(p).multiply(scale).applyQuaternion(ankleQ);
      bottom=Math.min(bottom,point.y);
      for(const r of rim){
        const depth=point.x*r.nx+point.z*r.nz;
        if(depth>r.high){r.x=point.x;r.z=point.z;r.high=depth;}
      }
    }
    const x=ankle.x+advance.x, z=ankle.z+advance.z;
    const nx=advance.nx, nz=advance.nz;
    const at=t=>sample(x+nx*t,z+nz*t,origin.y,.56);
    let lo=-.157, hi=.145;
    const below=at(lo), above=at(hi), rise=above-below;
    let anticipation=-Infinity;
    if(rise>.055 && rise<.356 && Math.abs(above-origin.y)<.56){
      for(let i=0;i<6;i++){
        const t=(lo+hi)*.5;
        if(at(t)>below+rise*.5)hi=t;
        else lo=t;
      }
      // Let the toe wait at the riser while the knee lifts. Release the
      // stride only after the boot has cleared the upper corner.
      const drag=Math.min(0,lo-.023)*(1-smoothstep(-lo,.006,.127));
      leg.destination.x+=nx*drag;
      leg.destination.z+=nz*drag;
      // A rising shoe begins its arc in front of the riser. A planted
      // boot already close to a step stays flat until the stride resumes.
      const lift=smoothstep(clearance,.005,.036);
      anticipation=below+rise*smoothstep(-lo,-.004-.134*lift,.052);
    }
    let floor=-Infinity, edge=null;
    for(const r of rim){
      const y=sample(leg.destination.x+r.x+.005*r.nx,leg.destination.z+r.z+.005*r.nz,origin.y,.56);
      if(Math.abs(y-origin.y)<.56 && y>floor){floor=y;edge=r;}
    }
    if(!Number.isFinite(floor)){
      leg.support=ankle.y;
      return ankle.y;
    }
    // If only the safety margin touched the next stone, put a sliver
    // of the actual toe on the stone too. Otherwise it can hover for a
    // whole frame while the other leg is still in the air.
    if(floor-sample(leg.destination.x+edge.x,leg.destination.z+edge.z,origin.y,.56)>.03){
      leg.destination.x+=.012*edge.nx;
      leg.destination.z+=.012*edge.nz;
    }
    leg.support=floor-bottom+.003;
    return Math.max(anticipation,floor)-bottom+clearance*(1-.74*smoothstep(Math.max(anticipation,floor)-origin.y,0,.156))+.003;
  }

  const band=Array.from({length:16},(_,i)=>{
    const a=i*Math.PI/8;
    return {nx:Math.cos(a),nz:Math.sin(a),high:0,x:0,z:0};
  });
  // A bank may rise and fall within one stride. Sample each sole on its
  // own side of the crest and tilt it towards the local ground normal.
  function bank(leg,sample,clearance){
    const {ankle,ankleQ,scale,soleNormal}=leg;
    const x=ankle.x,z=ankle.z,h=origin.y;
    const patch=(a,b)=>{
      const level=sample(a,b,h,.56);
      return Math.abs(level-h)<.56?level:h;
    };
    let gx=0,gz=0;
    if(soleNormal){
      const u=x+.058*forward.x,v=z+.058*forward.z;
      const dx=patch(u+.12,v)-patch(u-.12,v);
      const dz=patch(u,v+.12)-patch(u,v-.12);
      const k=1/Math.max(.24,Math.hypot(dx,dz)*1.812);
      gx=dx*k;gz=dz*k;
      const target=to.set(-dx*k,1,-dz*k).normalize();
      delta.setFromUnitVectors(dir.copy(soleNormal).applyQuaternion(ankleQ),target);
      const weight=smoothstep(Math.hypot(gx,gz),.011,.263)*.873*(1-smoothstep(clearance,.03,.17));
      ankleQ.premultiply(tilt.identity().slerp(delta,weight));
    }
    // Lower bounds of the rigid boot in the two support planes. A few
    // angular samples alone leave gaps at the arch and the toe bevel.
    let bottom=Infinity,offset=Infinity;
    for(const r of band)r.high=-Infinity;
    for(const p of leg.hull){
      point.copy(p).multiply(scale).applyQuaternion(ankleQ);
      bottom=Math.min(bottom,point.y);
      offset=Math.min(offset,point.y-gx*point.x-gz*point.z);
      for(const r of band){
        const d=r.nx*point.x+r.nz*point.z;
        if(d>r.high){r.x=point.x;r.z=point.z;r.high=d;}
      }
    }
    let support=-Infinity;
    const contact=(u,v)=>{
      const y=sample(x+u,z+v,h,.56);
      if(Math.abs(y-h)<.56)support=Math.max(support,y-Math.max(bottom,offset+gx*u+gz*v));
    };
    for(const r of band)contact(r.x+.004*r.nx,r.z+.004*r.nz);
    for(let j=-1;j<=3;j++)contact(.048*forward.x*j,.048*forward.z*j);
    leg.support=Number.isFinite(support)?support+.004:ankle.y;
    return leg.support+clearance*(1-.66*smoothstep(leg.support-ankle.y,0,.237));
  }

  const bootTransform=new Matrix4();
  let treadPatch;
  // At the joint between the smooth stone and the stairs the highest
  // point can be under the arch, away from the perimeter of the shoe.
  function jointContact(leg){
    const {destination,ankleQ,scale}=leg;
    bootTransform.compose(target.set(destination.x,0,destination.z),ankleQ,scale);
    let support=-Infinity;
    for(const p of leg.rigid){
      point.copy(p).applyMatrix4(bootTransform);
      const top=treadPatch(point.x,point.z);
      if(Math.abs(top-origin.y)<.56)support=Math.max(support,top-point.y);
    }
    if(Number.isFinite(support)){
      leg.support=support+.003;
      leg.targetY=Math.max(leg.targetY,leg.support);
    }
  }

  function measure(leg, stairs) {
    const { thigh, shin, foot, hip, knee, ankle, scale, upperQ, lowerQ, ankleQ } = leg;
    foot.updateWorldMatrix(true, false);
    thigh.matrixWorld.decompose(hip, upperQ, scale);
    shin.matrixWorld.decompose(knee, lowerQ, scale);
    foot.matrixWorld.decompose(ankle, ankleQ, scale);
    leg.destination.copy(ankle);
    leg.upper = hip.distanceTo(knee);
    leg.lower = knee.distanceTo(ankle);
    let flat = Infinity;
    for (const p of leg.points) {
      point.copy(p).multiply(scale).applyQuaternion(ankleQ);
      flat = Math.min(flat, point.y);
    }
    const clearance = Math.max(0, ankle.y + flat - origin.y);
    if(stairs&&step<0){
      leg.targetY=bank(leg,stairs,clearance);
    }else if (stairs) {
      // Reduce toe-down roll on the planted boot. A supported heel and
      // toe can share one stone even while the other leg swings to the next.
      if(leg.soleNormal){
        // On a descent the trailing ankle is already higher than the root.
        // Subtract the rise under the heel before deciding it is mid-swing.
        const down=forward.x*slope.x+forward.z*slope.z<0;
        const lift=down?Math.max(0,stairs(ankle.x,ankle.z,origin.y,.56)-origin.y):0;
        const weight=.88*step*(1-smoothstep(clearance-lift,.012,.112));
        delta.setFromUnitVectors(dir.copy(leg.soleNormal).applyQuaternion(ankleQ),up);
        ankleQ.premultiply(tilt.identity().slerp(delta,weight));
      }
      leg.targetY=tread(leg,stairs,clearance);
    } else {
      const weight = 1 - smoothstep(clearance, .008, .17);
      tilt.identity().slerp(groundQ, weight);
      ankleQ.premultiply(tilt);
      let sole = Infinity;
      for (const p of leg.points) {
        point.copy(p).multiply(scale).applyQuaternion(ankleQ);
        sole = Math.min(sole, point.y - slope.x * point.x - slope.z * point.z);
      }
      const ground = slope.y + (ankle.x - origin.x) * slope.x + (ankle.z - origin.z) * slope.z;
      leg.targetY = Math.max(ground - sole, MathUtils.lerp(ankle.y, ground - sole + clearance, weight));
    }
    if(treadPatch&&stairs)jointContact(leg);
    // 水平跨度固定时，腿能达到的最大垂直距离。为膝关节留少许弯曲余量。
    const reachSq = (leg.upper + leg.lower - .0005) ** 2 - (leg.destination.x - hip.x) ** 2 - (leg.destination.z - hip.z) ** 2;
    leg.lowest = hip.y - Math.sqrt(Math.max(0, reachSq));
    return leg.targetY - leg.lowest;
  }

  function solve(leg, height, planted = false) {
    const { hip, knee, ankle, upper, lower, upperQ, lowerQ } = leg;
    target.copy(leg.destination);
    // If the pelvis reached its drop limit, lift vertically instead of
    // pulling a straightened rear leg horizontally into the next riser.
    if (!planted) target.y = Math.max(leg.lowest, leg.targetY - height);
    // 先记下原动画的膝盖弯曲平面。腿接近伸直时改用主角朝向，避免膝盖翻转。
    dir.subVectors(ankle, hip).normalize();
    bend.subVectors(knee, hip);
    bend.addScaledVector(dir, -bend.dot(dir));
    const amount = planted ? 0 : smoothstep(bend.length(), .008, .04) * (step>0 ? 1-.65*step : 1);
    const distance = clamp(dir.subVectors(target, hip).length(), Math.abs(upper - lower) + .001, upper + lower - .0005);
    dir.normalize();
    pole.copy(forward).addScaledVector(dir, -forward.dot(dir)).normalize();
    bend.addScaledVector(dir, -bend.dot(dir)).normalize().lerp(pole, 1 - amount).normalize();
    const along = (upper * upper - lower * lower + distance * distance) / (2 * distance);
    const out = Math.sqrt(Math.max(0, upper * upper - along * along));
    kneeTarget.copy(hip).addScaledVector(dir, along).addScaledVector(bend, out);
    target.copy(hip).addScaledVector(dir, distance);

    // 在世界空间求解后还原父子局部旋转。保持实际骨长，不改蒙皮缩放。
    delta.setFromUnitVectors(from.subVectors(knee, hip).normalize(), to.subVectors(kneeTarget, hip).normalize());
    upperQ.premultiply(delta).normalize();
    delta.setFromUnitVectors(from.subVectors(ankle, knee).normalize(), to.subVectors(target, kneeTarget).normalize());
    lowerQ.premultiply(delta).normalize();
    leg.thigh.parent.getWorldQuaternion(parentQ);
    leg.thigh.quaternion.copy(parentQ.invert()).multiply(upperQ);
    leg.shin.quaternion.copy(upperQ.invert()).multiply(lowerQ);
    leg.foot.quaternion.copy(lowerQ.invert()).multiply(leg.ankleQ).normalize();
  }

  let pelvis=NaN,following=false;
  const previous=new Vector3();
  return function align(player, hero, dt=0, flight=false) {
    if (flight) {
      pelvis=NaN;
      hero.treadPatch=null;
      if (!placeForFlight) return;
      placeForFlight(player,hero);
      forward.set(0,0,-1).transformDirection(player.matrixWorld);
      for (const leg of legs) solve(leg,0,true);
      return;
    }
    const surface = hero.footSurfaceYAt;
    hero.treadPatch=null;
    if (typeof surface !== 'function' || hero.glbClipWeights.Jump > .05 || hero.glbClipWeights.SwordFlight > .05){
      pelvis=NaN;return;
    }
    origin.setFromMatrixPosition(player.matrixWorld);
    treadPatch=surface.treadPatchAt?.(origin.x,origin.y,origin.z);
    hero.treadPatch=treadPatch;
    const continuous=Number.isFinite(pelvis)&&dt>0&&previous.distanceToSquared(origin)<.69**2;
    previous.copy(origin);
    // 地形查询还包含建筑和桥面。移动不足 8 cm 时短暂复用平面，避免静止时频繁查询。
    if (surface !== previousSurface || reuse <= 0 || anchor.distanceToSquared(origin) > .08 ** 2) {
      previousSurface = surface;
      anchor.copy(origin);
      valid = sampleSlope(surface.sole || surface, anchor, plane);
      step = surface.sole &&
        surveyStairs(surface.sole,anchor,plane,valid);
      reuse = 4;
    } else {
      reuse--;
    }
    const stairs=step!==0 && surface.sole;
    if (!valid && !stairs){
      if(!continuous||!following||Math.abs(pelvis-origin.y-hero.glbHolder.position.y)<.002){
        following=false;
        pelvis=origin.y+hero.glbHolder.position.y;
        return;
      }
      plane.set(0,origin.y,0);
    }
    slope.copy(plane);
    slope.y += (origin.x - anchor.x) * slope.x + (origin.z - anchor.z) * slope.z;
    forward.set(0, 0, -1).transformDirection(player.matrixWorld);
    groundQ.setFromUnitVectors(up, dir.set(-slope.x, 1, -slope.z).normalize());
    const { Walk, Run } = hero.glbClipWeights;
    const grade = Math.hypot(slope.x, slope.z);
    // 将重心略微降低，避免支撑腿在每次换脚时反复到达伸直极限。
    const rest = slope.y - origin.y - grade * (.09 + .18 * Walk + .14 * Run);
    const limit = Math.min(measure(legs[0],stairs), measure(legs[1],stairs));
    // On the stairs a walking stride still has a stance leg. If the
    // anticipatory lifts would overlap, cancel their shared free space.
    const extra=stairs ? (1-Run)*Math.max(0,Math.min(
      legs[0].targetY-legs[0].support, legs[1].targetY-legs[1].support)) : 0;
    for(const leg of legs)leg.targetY-=extra;
    let height = step<0 ? clamp(Math.min(slope.y-origin.y-.024,limit-extra-.018),-.225,.121)
      : stairs ? clamp(Math.min(slope.y-origin.y-.046*step,limit-extra-.022*step),-.208,.054)
      : clamp(Math.min(rest, limit - grade * .045), -.16, 0);
    // In a long step down, the front leg can be fully extended before it
    // reaches the lower tread. Keep the trailing boot planted until that
    // contact can actually take over. Treat the run's flight separately.
    const shift=hero.glbHolder.position.y;
    const base=origin.y+shift;
    if(continuous){
      const decay=Math.exp(-(20+14*Run)*dt);
      const ease=height+(pelvis-base-height)*decay;
      const reach=Math.max(legs[0].targetY-legs[0].lowest,legs[1].targetY-legs[1].lowest);
      height=clamp(Math.min(ease,reach+.006,limit+.137),-.233,.115);
      if(treadPatch&&stairs&&Run<.1){
        const supportLimit=Math.max(legs[0].support-legs[0].lowest,legs[1].support-legs[1].lowest);
        height=Math.max(-.273,Math.min(height,supportLimit+.014));
      }
      if(stairs&&following){
        const release=Math.exp(-(22+12*Run)*dt);
        for(const leg of legs)leg.targetY+=Math.max(0,leg.lastY-leg.targetY)*release;
      }
    }
    if(stairs&&Run<1){
      const gap=leg=>Math.max(leg.targetY,leg.lowest+height)-leg.support;
      const contact=Math.max(0,Math.min(gap(legs[0]),gap(legs[1])))*(1-Run);
      for(const leg of legs)leg.targetY=Math.max(leg.support,leg.targetY-contact);
    }
    following=true;
    pelvis=base+height;
    for(const leg of legs){
      leg.lastY=Math.max(leg.targetY,leg.lowest+height);
      solve(leg, height);
    }
    hero.glbHolder.position.y += height;
    return stairs ? slope : null;
  };
}
