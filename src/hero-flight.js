import { Box3, Matrix4, Quaternion, Vector3 } from 'three/webgpu';

const up = new Vector3(0,1,0);

// The two characters use the same support surface. Match the crown and its
// two sloping faces in the standing area, including the model's display scale.
export function supportAt(x,z) {
  const u = Math.min(1, Math.max(0,(z + .65) / 1.03));
  const forward = Math.min(1,Math.max(0,-z-.65));
  const width = 1.38 * (.154 + .006*u - .012*forward);
  const t = Math.abs(x) / width;
  if (t > 1) return -Infinity;
  const crown = (.044 + .001*u - .002*forward) * 1.05;
  return crown * (t <= .42 ? 1 - .32*t/.42 : .68*(1-t)/.58);
}

function fitBoot(leg,offsetZ=0,bladeZ=0) {
  const front = leg.foot.name === 'LeftFoot';
  const q = new Quaternion().setFromAxisAngle(up, Math.PI + (front ? .095 : -.255))
    .multiply(leg.bootFrame);
  const offset = new Vector3();
  const box = new Box3();
  const sample = v => offset.copy(v).multiply(leg.scale).applyQuaternion(q);
  for (const p of leg.rigid) box.expandByPoint(sample(p));
  const base = box.getCenter(new Vector3()).negate();
  base.x += front ? -.066 : .072;
  base.z += offsetZ ? offsetZ+(front ? -.185 : -.009) : (front ? -.212 : .089);
  base.y = -Infinity;
  // Calibrate once on the actual scanned sole. The deepest edge of this
  // particular boot is off centre, so an ankle-only estimate misses by cm.
  for (const p of leg.rigid) {
    sample(p);
    base.y = Math.max(base.y, supportAt(base.x+offset.x, base.z+offset.z-bladeZ) - offset.y);
  }
  base.y += .0006;
  return { q, base };
}

// Both legs share one pelvis. Work in player space so pitch, banking and
// vertical climbs do not change the stance. Only the two legs use IK.
export function createFlightSupport(legs) {
  if (legs.some(l => !l.bootFrame || !l.rigid.length)) return null;
  const inv = new Matrix4(), frame = new Quaternion(), delta = new Vector3();
  return function place(player, hero) {
    hero.rider.position.y = 0;
    hero.rider.rotation.z = hero.bank * (hero.companion?.embrace ? .015 : .084);
    player.updateWorldMatrix(true, false);
    frame.setFromRotationMatrix(inv.extractRotation(player.matrixWorld));
    inv.copy(player.matrixWorld).invert();
    let dy = hero.companion?.embrace ? .05 : -.024;
    for (const leg of legs) {
      leg.foot.updateWorldMatrix(true,false);
      leg.thigh.matrixWorld.decompose(leg.hip, leg.upperQ, leg.scale);
      leg.shin.matrixWorld.decompose(leg.knee, leg.lowerQ, leg.scale);
      leg.foot.matrixWorld.decompose(leg.ankle, leg.ankleQ, leg.scale);
      leg.upper = leg.hip.distanceTo(leg.knee);
      leg.lower = leg.knee.distanceTo(leg.ankle);
      // The passenger needs the front of the blade. Step back and solve
      // the boots on that part of the blade instead of stretching back to
      // the solo anchor. Never accumulate this offset on cached leg data.
      const seat=hero.rider.position.z;
      const {base,q} = seat ? (leg.sharedPose??=fitBoot(leg,seat,hero.sword?.position.z)) : (leg.supportPose??=fitBoot(leg));
      leg.destination.copy(base).applyMatrix4(player.matrixWorld);
      leg.ankleQ.multiplyQuaternions(frame,q);
      delta.copy(leg.hip).applyMatrix4(inv).sub(base);
      const reach = leg.upper + leg.lower - .008;
      const vertical = Math.sqrt(Math.max(0,reach*reach - delta.x**2 - delta.z**2));
      dy = Math.min(dy, vertical - delta.y);
    }
    hero.rider.position.y = Math.max(-.246,dy);
    delta.set(0,hero.rider.position.y,0).applyQuaternion(frame);
    for (const leg of legs) {
      leg.hip.add(delta);
      leg.knee.add(delta);
      leg.ankle.add(delta);
    }
  };
}
