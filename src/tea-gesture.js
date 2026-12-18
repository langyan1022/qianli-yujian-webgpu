import { MathUtils, Quaternion, Vector3 } from 'three/webgpu';

// Both hands, the porcelain and the lip of the vessel share this frame.
// Coordinates are in metres relative to the seated character, facing -Z.
const {lerp}=MathUtils;
const axis=new Vector3(1,0,0);
const spin=new Quaternion(),world=new Quaternion(),center=new Vector3();

export function setVessel(position,rotation,meal,sip,tilt,guest){
  const angle=tilt*(meal?.392:.55);
  const lipY=guest?1.138:1.181;
  const lipZ=guest?-.127:-.109;
  const radius=meal?.09:.05,rise=meal?.041:.032;
  // As the bowl tilts, pivot on the near rim, not on the base.
  const rimY=rise*Math.cos(angle)-radius*Math.sin(angle);
  const rimZ=radius*Math.cos(angle)+rise*Math.sin(angle);
  const arc=4*sip*(1-sip);
  position.set(0,lerp(meal?.798:.779,lipY-rimY,sip)+.041*arc,
    lerp(meal?-.497:-.478,lipZ-rimZ,sip)-.043*arc);
  rotation.setFromAxisAngle(axis,angle);
}

// Fitted against the two sets of skinned palms. The hero has different
// left and right wrist axes, while the resident's rig is mirrored.
const hands=[
  {q:new Quaternion(-.6265,-.3199,-.1435,.6961).normalize(),x:.082,y:-.012,z:.049,wide:.118},
  {q:new Quaternion(-.3897,.9074,.0339,-.1537).normalize(),x:.098,y:-.012,z:.076,wide:.1395},
  ...[-1,1].map(side=>({
    q:new Quaternion(.3959,side*.1924,-side*.4279,.7894).normalize(),x:.109,y:-.009,z:.086,wide:.150,
  })),
];

export function cupGrip(target,orientation,side,meal,sip,tilt,guest){
  const grip=hands[(guest?2:0)+(side>0?1:0)];
  setVessel(center,spin,meal,sip,tilt,guest);
  target.set(side*(meal?grip.wide:grip.x),grip.y,grip.z+(guest&&meal?.014:0))
    .applyQuaternion(spin).add(center);
  orientation.multiplyQuaternions(spin,grip.q);
}

export function turnWrist(root,hand,orientation,weight=1){
  hand.parent.getWorldQuaternion(spin).invert().multiply(root.getWorldQuaternion(world)).multiply(orientation);
  hand.quaternion.slerp(spin,weight);
}
