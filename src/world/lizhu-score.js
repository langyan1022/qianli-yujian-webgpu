import {MathUtils,Matrix4,Quaternion,Vector3} from 'three/webgpu';
import {lizhu} from './lizhu-plan.js';

const {sin,cos,hypot}=Math;
const {smoothstep:sm,lerp}=MathUtils;
const beat=(t,a,b,c,d)=>sm(t,a,b)*(1-sm(t,c,d));
export const meetingLength=15;
export const home={x:lizhu.x+.817,y:lizhu.deck,z:lizhu.z-1.013,yaw:-1.129};
export const traveller=[lizhu.x-.865,lizhu.deck,lizhu.z+.117];
export const immortal=[lizhu.x+.817,lizhu.deck,lizhu.z-.057];
export const stageYaw=Math.atan2(immortal[0]-traveller[0],traveller[2]-immortal[2]);

export function canMeet(p){
  const [x,y,z]=p.position;
  if(p.walkAirborne||Math.abs(y-home.y)>.281||Math.abs(z-lizhu.z)>1.531)return false;
  const dx=home.x-x,dz=home.z-z,d=hypot(dx,dz);
  return d<=4.32&&(d<1.728||dx*sin(p.yaw)-dz*cos(p.yaw)>.373*d);
}

// A long camera move across the railing would run through the timber.
// Cut between sides of the arch, staying on the same side of the actors.
const shots=[
  // start, end, camera, target, vertical focal angle, motion at end of shot
  [0,1.24,[-.196,1.118,1.825],[.043,.951,.05],66.1,[.179,-.031,-.039]],
  [1.24,3.351,[-.893,1.632,.597],[.807,1.474,-.039],22.4,[.201,-.027,-.039]],
  [3.351,5.452,[-1.236,-4.192,4.642],[.066,-3.316,0],43.38,[.852,.289,-.616]],
  [5.452,7.04,[.719,1.597,.714],[-.789,1.508,.069],26.9,[-.123,.024,-.058]],
  [7.04,8.819,[.064,1.372,2.262],[.013,1.259,.073],40.1,[-.283,.085,-.36]],
  [8.819,10.844,[-.514,1.495,.66],[.708,1.449,-.017],26.52,[.089,.11,-.112]],
  [10.844,12.748,[.085,1.543,1.484],[-.017,1.337,.078],46.74,[-.189,-.089,.077]],
  [12.748,15,[.147,1.129,1.727],[.008,.933,.115],65.497,[-.231,.056,.085]],
];
export function frameMeeting(camera,t){
  const i=shots.findIndex(s=>t<s[1]);
  const k=i<0?shots.length-1:i;
  const [a,b,from,to,fov,travel]=shots[k];
  const u=MathUtils.clamp((t-a)/(b-a),0,1),p=lerp(u,sm(u,0,1),.55);
  camera.position.set(lizhu.x+from[0]+p*travel[0],lizhu.deck+from[1]+p*travel[1],lizhu.z+from[2]+p*travel[2]);
  camera.up.set(0,1,0);
  camera.lookAt(lizhu.x+to[0],lizhu.deck+to[1],lizhu.z+to[2]);
  // The handoff and the reply both need room for two faces. Wide master
  // shots can give up some scenery at the sides of a portrait viewport.
  const twoShot=k===4||k===6, master=k===0||k===7;
  const minimumAspect=twoShot?1.758:1.116;
  const crop=Math.max(1,minimumAspect/Math.max(.415,camera.aspect));
  const vertical=2*Math.atan(Math.tan(fov*Math.PI/360)*crop)*180/Math.PI;
  camera.fov=Math.min(master||twoShot?124:85,vertical);
  camera.updateProjectionMatrix();
  return k;
}

export const words=[
  [1.149,3.41,'剑仙子','别急着过桥。听。'],
  [5.038,7.114,'少侠','水声里……还有一声？'],
  [8.841,12.681,'剑仙子','嗯。桥下那截老剑条，在应你呢。'],
];
// The sound of the rapids recedes as she asks the traveller to listen.
// Let it return between the two phrases, then leave space for the handoff.
export function streamMix(t){
  return 1-.94*beat(t,2.423,3.287,5.229,6.994)-.473*beat(t,9.943,10.815,12.644,14.839);
}

export const chimes=[
  [0.24,293.66,.491],[3.549,0,1],[4.227,587.33,.683],[5.79,440,.368],
  [6.673,659.26,.431],[7.27,880,.596],[8.108,587.33,.474],
  [10.843,391.99,.382],[11.248,493.88,.469],[11.79,587.33,.619],
  [12.064,880,.358],[12.613,783.99,.614],[13.56,391.995,.518],
];

// Applied after the live idle and the feet solver. The usual motion.restore()
// removes all deltas on the next frame, including after Escape or lost focus.
export function bindTraveller(player){
  const h=player.userData.hero;
  const root=h?.glbMixer?.getRoot();
  if(!root)return null;
  const [arm,elbow,hand,head,neck,spine]=['RightArm','RightForeArm','RightHand','Head','Neck','Spine2'].map(n=>root.getObjectByName(n));
  if(![arm,elbow,hand,head,neck,spine].every(b=>b?.isBone))return null;
  const v=()=>new Vector3();
  const start=v(),middle=v(),end=v(),target=v(),pole=v(),axis=v(),a=v(),b=v();
  const q=new Quaternion(),w=new Quaternion(),parent=new Quaternion(),basis=new Matrix4();
  const y=new Vector3(0,1,0),z=new Vector3(0,0,1);
  const forward=new Vector3(sin(stageYaw),0,-cos(stageYaw)),side=new Vector3(cos(stageYaw),0,sin(stageYaw));
  const palm=v();
  function worldTurn(bone,rotation,amount=1){
    bone.parent.getWorldQuaternion(parent);
    w.copy(parent).invert().multiply(rotation).multiply(parent).multiply(bone.quaternion);
    bone.quaternion.slerp(w,amount);
  }
  function aim(bone,from,there,want,weight){
    a.subVectors(there,from).normalize();
    b.subVectors(want,from).normalize();
    worldTurn(bone,q.setFromUnitVectors(a,b),weight);
  }
  function pose(t){
    const tilt=beat(t,.84,2.317,4.598,5.774), lift=beat(t,7.355,10.29,12.643,14.639);
    const answer=beat(t,5.517,6.119,6.659,7.368);
    const bow=beat(t,12.41,13.373,13.61,14.556);
    const look=beat(t,10.294,11.369,12.258,13.127);
    worldTurn(spine,q.setFromAxisAngle(z,-.066*tilt-.062*lift-.096*bow));
    worldTurn(neck,q.setFromAxisAngle(y,-.162*tilt+.027*lift));
    worldTurn(head,q.setFromAxisAngle(z,-.222*tilt-.268*look-.111*bow+.077*answer));
    worldTurn(head,q.setFromAxisAngle(y,-.16*tilt+.047*answer));
    if(lift>0){
      arm.getWorldPosition(start);
      elbow.getWorldPosition(middle);
      hand.getWorldPosition(end);
      const l=start.distanceTo(middle),r=middle.distanceTo(end);
      target.fromArray(traveller).addScaledVector(forward,.369+.035*look).addScaledVector(side,.088);
      target.y+=1.164+.044*look+.019*sin(t*2);
      pole.fromArray(traveller).addScaledVector(side,.484).addScaledVector(forward,.109);
      pole.y+=.873;
      axis.subVectors(target,start);
      const d=MathUtils.clamp(axis.length(),Math.abs(l-r)+.01,l+r-.003);
      axis.normalize();
      const along=(l*l-r*r+d*d)/(2*d);
      pole.sub(start);pole.addScaledVector(axis,-pole.dot(axis)).normalize();
      pole.multiplyScalar(Math.sqrt(Math.max(0,l*l-along*along))).add(start).addScaledVector(axis,along);
      aim(arm,start,middle,pole,lift);
      elbow.getWorldPosition(middle);
      hand.getWorldPosition(end);
      aim(elbow,middle,end,target,lift);
      // The palm normal in this specific 23-joint hero is -local X.
      a.copy(forward).addScaledVector(y,.141).normalize();
      b.crossVectors(a,side).normalize();
      basis.makeBasis(b,a,side);
      hand.parent.getWorldQuaternion(parent);
      w.copy(parent).invert().multiply(q.setFromRotationMatrix(basis));
      hand.quaternion.slerp(w,lift);
    }
    return hand.localToWorld(palm.set(-.089,.033,.048));
  }
  return {pose,palm};
}
