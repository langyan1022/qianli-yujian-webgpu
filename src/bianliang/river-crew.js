import * as T from 'three/webgpu';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {cityRig,placeArms,placeLegs,poseTorso} from '../boat.js';

const {PI,sin,cos,min,max,hypot}=Math;
const v=(x,y,z)=>new T.Vector3(x,y,z);
const up=v(0,1,0),decks=.178;
const skins=new Map();
const seal=new T.RingGeometry(.24,.34,24);

// All parts are already in their joint's local coordinates. One indexed,
// rigid-weight skin per crew member keeps the same pivots and finger grips
// with one shadow submission. Only joint transforms vary between skiffs.
function clothe(rig,materials){
  const parts=[],bones=[];
  rig.root.traverse(o=>{
    if(!o.isMesh)return;
    parts.push(o);
    if(!bones.includes(o.parent))bones.push(o.parent);
  });
  if(!skins.has(rig.action)){
    const children=parts.map(o=>{
      const geo=o.geometry.clone(),i=bones.indexOf(o.parent);
      const n=geo.attributes.position.count;
      const indices=new Uint16Array(n*4),weights=new Float32Array(n*4);
      const c=geo.attributes.color,tint=o.material.color;
      for(let j=0;j<n;j++){
        indices[j*4]=i;
        weights[j*4]=1;
        if(!o.material.vertexColors)c.setXYZ(j,tint.r,tint.g,tint.b);
      }
      geo.setAttribute('skinIndex',new T.Uint16BufferAttribute(indices,4));
      geo.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4));
      return geo;
    });
    skins.set(rig.action,mergeGeometries(children));
    for(const geo of children)geo.dispose();
  }
  for(const o of parts)o.removeFromParent();
  const shell=new T.SkinnedMesh(skins.get(rig.action),materials.cloth);
  shell.name='boatman-'+rig.action;
  shell.bind(new T.Skeleton(bones,bones.map(()=>new T.Matrix4())),new T.Matrix4());
  shell.castShadow=shell.receiveShadow=true;
  shell.boundingSphere=new T.Sphere(v(0,.44,0),8);
  rig.root.add(shell);
  return shell;
}

// These controls are in metres relative to the finished deck. A longer
// hull changes the stance and reach to the oarlock, never the man's height.
function scull(rig,a,s){
  const sweep=sin(a),z=3.02*s-1.352;
  const x=-.039*sweep;
  const grip=v(.159*sweep,1.341+.035*cos(a*2),z+.207);
  // A deeper hull raises the lock above the water. Extend only the
  // outboard lever, keeping handles, fingers and joint lengths in metres.
  const reach=1+.707*max(0,s-1.02);
  rig.oar.scale.y=reach;
  for(let j=0;j<2;j++){
    const {node}=rig.hands[j];
    node.position.y=3.6-(j?.304:.115)/reach;
    node.scale.y=1/reach;
  }
  const pivot=v(0,.442*s,3.02*s);
  const axis=grip.clone().sub(pivot).normalize();
  const tip=grip.clone().addScaledVector(axis,-3.6*reach);
  rig.oar.position.copy(tip);
  rig.oar.quaternion.setFromUnitVectors(up,axis);
  rig.oar.rotateY(.39*sweep);
  poseTorso(rig,{hips:v(x,.827,z),yaw:0,lean:.218+.035*cos(a*2),
    twist:.181*sweep,roll:.032*sweep,neckPitch:.16,neckYaw:-.065+.103*sweep});
  placeLegs(rig,rig.root,[v(-.161,.078,z+.139),v(.162,.078,z-.091)],0,[v(-.25,0,1),v(.25,0,1)]);
  return tip;
}

function pole(rig,phase,s){
  const power=phase<.733,u=power?phase/.733:(1-phase)/.267;
  const t=u*u*(3-2*u);
  const z=(-1.968+.987*t)*s,x=.386*s;
  const lift=power?0:sin(PI*u)**2;
  const tip=v(1.218*s,-.682+.991*lift,-1.968*s-.412+2.443*t);
  const middle=v(x+.019,1.235-.089*sin(t*PI)+.103*lift,z-.462);
  const axis=middle.sub(tip);
  const distance=axis.length();
  rig.pole.position.copy(tip);
  rig.pole.quaternion.setFromUnitVectors(up,axis.normalize());
  // Slide the palms along the shaft as it recovers above the water.
  for(const [i,h] of rig.hands.entries())h.node.position.y=distance+(i?-.132:.132);
  poseTorso(rig,{hips:v(x,.866-.032*sin(PI*t),z),yaw:PI,lean:.11+.124*sin(PI*t),
    twist:-.109,roll:.024*cos(phase*2*PI),neckPitch:.146,neckYaw:-.051});
  // Plant alternating feet at successive stations, reversing on recovery.
  const n=2*max(2,Math.round(.987*s/.53));
  const ankles=rig.legs.map(({side},i)=>{
    const step=t*n,from=max(0,Math.floor((step-i)/2)*2+i);
    const a=step<i?0:from===i?0:from-1;
    const b=step<i?0:min(n,from+1+(from+2>n?1:0));
    const f=step<i?0:min(1,step-from);
    const q=(a+(b-a)*f*f*(3-2*f))/n;
    return v(x-.095*side,.078+.071*sin(PI*f),(-1.968+.987*q)*s);
  });
  placeLegs(rig,rig.root,ankles,PI,[v(.23,0,-1),v(-.23,0,-1)]);
  return tip;
}

function gripHands(rig,isPole){
  // Thumb/finger meshes are parented to the shaft. Resolve both wrists
  // from the actual palm offsets (opposite sides for pole and scull).
  const targets=rig.hands.map(({node},i)=>{
    const side=(isPole?1:-1)*(i?-1:1);
    return node.localToWorld(v(side*.065,0,0));
  });
  const z=isPole?.37:-.37;
  placeArms(rig,targets,[v(isPole?1:-1,-.88,z),v(isPole?-1:1,-.88,z)]);
}

// Intersect the implement with the world waterline. The surface ring
// stays horizontal as the boat heels or rolls in the wind.
function ripple(root,ring,tip,power,time){
  const w=root.localToWorld(tip.clone());
  if(w.y>=.018||w.y>=power.y){ring.visible=false;return;}
  w.lerp(power,(.018-w.y)/(power.y-w.y));
  ring.visible=true;
  ring.position.copy(root.worldToLocal(w));
  root.getWorldQuaternion(ring.quaternion).invert();
  ring.rotateX(-PI*.5);
  ring.scale.setScalar(.56+.085*sin(time*3.11));
}

// The opening camera is too far from the river to draw either crew rig.
// Use one of each on the existing shadow-only layer while the loading
// screen covers the first panorama. No second skeleton or skin buffer.
export function crewDepthSamples(root){
  const samples=new T.Group(),seen=new Set();
  root.traverse(boat=>{
    if(!boat.userData.hasLiveCrew)return;
    const skin=boat.userData.rig.skin;
    if(seen.has(skin.geometry))return;
    seen.add(skin.geometry);
    const mesh=skin.clone(false);
    mesh.layers.set(29);
    mesh.visible=mesh.castShadow=true;
    mesh.frustumCulled=mesh.matrixAutoUpdate=mesh.matrixWorldAutoUpdate=false;
    samples.add(mesh);
  });
  return samples;
}

export function mountCrew(boat,materials,action,offset){
  const rig=cityRig(materials,action);
  const isPole=action==='pole';
  rig.skin=clothe(rig,materials);
  const ring=new T.Mesh(seal,materials.water);
  ring.name='scull-ripple';
  ring.visible=false;
  rig.root.add(ring);
  boat.add(rig.root);
  const data=boat.userData;
  Object.assign(data,{rig,action,hasLiveCrew:true,travel:0,speed:1.4});
  data.animate=(time,viewer,wind)=>{
    const s=boat.scale.x;
    rig.root.scale.setScalar(1/s);
    rig.root.position.y=decks;
    boat.updateWorldMatrix(true,false);
    // Distance and time both increase monotonically even on an ellipse,
    // so the stroke never reverses when the speed changes.
    const phase=(data.travel/(isPole?6.31:5.48)+time*.143+offset)%1;
    const tip=isPole?pole(rig,phase,s):scull(rig,phase*2*PI,s);
    gripHands(rig,isPole);
    ripple(rig.root,ring,tip,rig.hands[0].node.getWorldPosition(v(0,0,0)),time);
    const yard=data.sailRig?.userData.yardPivot;
    if(yard){
      const w=wind?.strength??.35,a=offset*2*PI;
      const gust=cos(time*.82+a*1.3);
      yard.rotation.y=sin(time*(1.35+w*1.4)+a)*(.14+w*.16)+gust*.08;
      yard.rotation.x=.06+w*.12+gust*.04;
    }
  };
  return rig;
}
