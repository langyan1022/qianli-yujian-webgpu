import * as T from 'three/webgpu';

// Original choreography in 32 beats. Positive Z is downstage. The lead
// alternates between hands and the return turn unwinds the first one.
export const beatSeconds=2/3;
const {sin,cos,PI,max,min,atan2,acos}=Math;
const {lerp,clamp}=T.MathUtils;
const tau=PI*2,V=()=>new T.Vector3(),Q=()=>new T.Quaternion();
const yAxis=new T.Vector3(0,1,0);
const ease=u=>u*u*(3-2*u);
const smooth=(start,end,t)=>ease(clamp((t-start)/(end-start),0,1));

function facing(b,turn){
  const cycle=b-32*Math.floor(b/32);
  return turn*(.182*sin(b*PI/4)+tau*(smooth(4,13,cycle)-smooth(19,28,cycle)));
}
const across=(b,turn)=>turn*.112*sin(b*PI/8);
const along=b=>.075*sin(b*PI/4);

function ankleAt(foot,b,side,turn,spec){
  // Plant for a full beat, then travel to the next mark while the
  // opposite shoe is fixed. No group rotation about a remote pivot.
  const start=side===turn?0:1;
  const i=start+2*Math.floor((b-start)/2);
  const u=min(1,b-i),travel=ease(u),lift=sin(u*PI)**2;
  const a=i-.5,d=i+1.5;
  const home=spec.heading??0,yaw=lerp(facing(a,turn),facing(d,turn),travel)+home;
  const u0=lerp(across(a,turn),across(d,turn),travel),v0=lerp(along(a),along(d),travel);
  const x=spec.x+u0*cos(home)+v0*sin(home),z=spec.z-u0*sin(home)+v0*cos(home);
  const step=.136+.017*lift,advance=.027*lift;
  const f=foot.pin;
  f.x=x+side*step*cos(yaw)+advance*sin(yaw);
  f.z=z-side*step*sin(yaw)+advance*cos(yaw);
  f.y=spec.y+foot.height+.049*lift;
  foot.yaw=yaw+side*.183;
  foot.lift=lift;
}

const centre=V(),axis=V(),pole=V(),joint=V(),v=V(),q=Q(),inv=Q(),dir=V(),goal=V();
const unit=V(),src=V(),base=V(),cross=V(),offset=V();
function point(bone,child,dest){
  base.setFromMatrixPosition(bone.matrixWorld);
  src.setFromMatrixPosition(child.matrixWorld).sub(base).normalize();
  unit.copy(dest).sub(base).normalize();
  bone.parent.getWorldQuaternion(inv).invert();
  q.setFromUnitVectors(src.applyQuaternion(inv),unit.applyQuaternion(inv));
  bone.quaternion.premultiply(q);
  bone.updateWorldMatrix(false,true);
}
function chain(a,b,c,target,bend){
  axis.copy(target).sub(centre.setFromMatrixPosition(a.matrixWorld));
  const hi=b.position.length(),lo=c.position.length();
  const l=clamp(axis.length(),Math.abs(hi-lo)+.0001,hi+lo-.0001);
  axis.normalize();
  pole.copy(bend).addScaledVector(axis,-axis.dot(bend));
  if(pole.lengthSq()<1e-8)pole.crossVectors(axis,yAxis);
  pole.normalize();
  const f=.5*(hi*hi-lo*lo+l*l)/l;
  joint.copy(centre).addScaledVector(axis,f).addScaledVector(pole,Math.sqrt(max(0,hi*hi-f*f)));
  point(a,b,joint);
  point(b,c,target);
}

function bind(p){
  const n=p.rig.nodes;
  p.actor.updateWorldMatrix(true,true);
  const feet=['L','R'].map(k=>{
    const end=n['foot'+k];
    return {thigh:n['thigh'+k],shin:n['calf'+k],end,
      height:end.getWorldPosition(v).y,flat:end.getWorldQuaternion(Q()),pin:V()};
  });
  return {feet,hip:n.pelvis.getWorldPosition(v).y,
    saved:p.skin.skeleton.bones.map(bone=>({bone,q:bone.quaternion.clone(),p:bone.position.clone()}))};
}

// Height, sideways reach and forward reach are expressed from the
// shoulder joint. One arm leads the outward sweep, the other follows
// through the arc with a lower elbow and a small turn of the wrist.
function gesture(p,k,beat,side,turn){
  const {arm,elbow,wrist}=p.rig.arms[k];
  const b=beat+(side===turn?0:2.67),a=b*PI/4;
  const up=sin(a+.26*sin(.5*a)),wide=cos(a),roll=sin(b*PI/8);
  const span=.428+.098*cos(2*a-.48);
  v.set(side*(.462+.301*wide-.115*roll),up*.841+.127*sin(2*a),.267+.151*roll-.121*wide)
    .normalize().multiplyScalar(span);
  const root=p.actor.matrixWorld;
  dir.copy(v).transformDirection(root);
  goal.setFromMatrixPosition(arm.matrixWorld).addScaledVector(dir,span);
  v.set(side*(.824-.165*wide),-.97,.036-.349*wide).transformDirection(root);
  chain(arm,elbow,wrist,goal,v);
  // Lead the arc with the palm, never break the wrist backwards.
  dir.setFromMatrixPosition(wrist.matrixWorld).sub(offset.setFromMatrixPosition(elbow.matrixWorld)).normalize();
  v.set(side*.54,.721*cos(a),.469).transformDirection(root);
  cross.crossVectors(dir,v);
  const angle=min(.407,acos(clamp(v.dot(dir),-1,1))*.34);
  if(cross.lengthSq()>1e-7){
    inv.copy(elbow.getWorldQuaternion(q)).invert();
    cross.normalize().applyQuaternion(inv);
    wrist.quaternion.premultiply(q.setFromAxisAngle(cross,angle));
  }
  wrist.rotateY(side*(.259*sin(2*a)-.186));
  wrist.updateWorldMatrix(false,true);
}

export function dancePose(p,time,spec){
  const dance=p.dance??=bind(p);
  const {feet,hip,saved}=dance,{actor}=p;
  for(const s of saved){
    s.bone.quaternion.copy(s.q);s.bone.position.copy(s.p);
  }
  const n=p.rig.nodes,beat=time/beatSeconds+spec.phase,turn=spec.turn;
  const yaw=facing(beat,turn)+(spec.heading??0);
  const [l,r]=feet;
  ankleAt(l,beat,1,turn,spec);
  ankleAt(r,beat,-1,turn,spec);
  const balance=.5-.204*turn*sin(beat*PI);
  actor.position.lerpVectors(r.pin,l.pin,balance);
  actor.position.y=spec.y;
  actor.rotation.y=yaw;
  actor.updateWorldMatrix(true,true);
  const bend=.029+.012*cos(beat*PI)+.014*sin(beat*PI/4)**2;
  v.set(0,hip-bend,0).applyMatrix4(actor.matrixWorld);
  n.pelvis.position.copy(n.pelvis.parent.worldToLocal(v));
  n.spine.rotateZ(turn*.129*sin(beat*PI/4+.32));
  n.spine.rotateX(.074*cos(beat*PI/4));
  n.chest.rotateY(turn*.274*sin(beat*PI/4+.635));
  n.head.rotateY(.246*turn*sin(beat*PI/4+1.213));
  n.head.rotateX(.078*sin(beat*PI/2-.49));
  actor.updateWorldMatrix(false,true);
  for(const [k,f] of feet.entries()){
    const s=k?-1:1;
    const angle=atan2(sin(f.yaw-yaw),cos(f.yaw-yaw));
    v.set(.103*s,0,1).applyAxisAngle(yAxis,yaw+angle*.444);
    chain(f.thigh,f.shin,f.end,f.pin,v);
    f.shin.getWorldQuaternion(inv).invert();
    f.end.quaternion.copy(inv).multiply(q.setFromAxisAngle(yAxis,f.yaw)).multiply(f.flat);
    f.end.updateWorldMatrix(false,true);
    gesture(p,k,beat,s,turn);
  }
  return dance;
}
