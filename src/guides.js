import * as THREE from 'three/webgpu';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {FLIGHT} from './config.js';

const clamp=THREE.MathUtils.clamp;
const damp=(value,target,rate,dt)=>THREE.MathUtils.lerp(value,target,1-Math.exp(-rate*dt));
const angleDifference=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));

function mergePlumage(parent){
  const batches=new Map();
  for(const child of [...parent.children]){
    if(!child.isMesh||child.userData.flexible)continue;
    child.updateMatrix();
    if(!batches.has(child.material))batches.set(child.material,[]);
    batches.get(child.material).push(child.geometry.clone().applyMatrix4(child.matrix));parent.remove(child);
  }
  for(const [material,geometries] of batches){
    parent.add(new THREE.Mesh(mergeGeometries(geometries),material));
    for(const geometry of geometries)geometry.dispose();
  }
}

function featherGeometry(){
  const positions=[],indices=[];
  const rows=13;
  for(let i=0;i<rows;i++){
    const t=i/(rows-1),width=Math.pow(Math.sin(Math.PI*t),.65)*(.58-.19*t);
    const curve=.065*Math.sin(Math.PI*t)-.07*t*t;
    positions.push(-width,curve,t,0,curve+.035*Math.sin(Math.PI*t),t,width,curve,t);
    if(i<rows-1){const n=i*3;indices.push(n,n+3,n+1,n+1,n+3,n+4,n+1,n+4,n+2,n+2,n+4,n+5);}
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setIndex(indices);geometry.computeVertexNormals();
  return geometry;
}

function wingPanel(length,rootChord,tipChord,side){
  const positions=[],indices=[];
  for(let i=0;i<=8;i++){
    const t=i/8,chord=THREE.MathUtils.lerp(rootChord,tipChord,t),sweep=.15*t*t;
    for(let j=0;j<=4;j++){
      const v=j/4;
      positions.push(side*length*t,.055*Math.sin(v*Math.PI)*(1-t*.4),sweep+(v-.32)*chord);
      if(i<8&&j<4){const n=i*5+j;indices.push(n,n+5,n+1,n+1,n+5,n+6);}
    }
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setIndex(indices);geometry.computeVertexNormals();
  return geometry;
}

function taperedCurve(points,radii,material){
  const curve=new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p)));
  const segments=32,sides=10,frames=curve.computeFrenetFrames(segments,false),positions=[],indices=[];
  for(let i=0;i<=segments;i++){
    const t=i/segments,p=curve.getPoint(t),r=THREE.MathUtils.lerp(radii[0],radii[1],t);
    for(let j=0;j<=sides;j++){
      const angle=j/sides*Math.PI*2,c=Math.cos(angle)*r,s=Math.sin(angle)*r;
      positions.push(p.x+frames.normals[i].x*c+frames.binormals[i].x*s,p.y+frames.normals[i].y*c+frames.binormals[i].y*s,p.z+frames.normals[i].z*c+frames.binormals[i].z*s);
      if(i<segments&&j<sides){const n=i*(sides+1)+j;indices.push(n,n+sides+1,n+1,n+1,n+sides+1,n+sides+2);}
    }
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.setIndex(indices);geometry.computeVertexNormals();
  return new THREE.Mesh(geometry,material);
}

export class CraneGuide {
  constructor(scene,position){
    this.root=new THREE.Group();this.root.name='crane-guide';this.root.position.fromArray(position);this.root.scale.setScalar(.62);scene.add(this.root);
    const white=new THREE.MeshStandardMaterial({color:0xf6f3e6,roughness:.78,side:THREE.DoubleSide});
    const ivory=new THREE.MeshStandardMaterial({color:0xe5e1d0,roughness:.84,side:THREE.DoubleSide});
    const dark=new THREE.MeshStandardMaterial({color:0x1b2321,roughness:.82,side:THREE.DoubleSide});
    const charcoal=new THREE.MeshStandardMaterial({color:0x2b3633,roughness:.86,side:THREE.DoubleSide});
    const billMaterial=new THREE.MeshStandardMaterial({color:0xb8a875,roughness:.68});
    const crownMaterial=new THREE.MeshStandardMaterial({color:0xb53729,roughness:.82});
    const eyeMaterial=new THREE.MeshStandardMaterial({color:0x161b18,roughness:.24});
    const sphere=new THREE.SphereGeometry(1,22,14),feather=featherGeometry();
    const ellipsoid=(parent,material,position,scale)=>{
      const mesh=new THREE.Mesh(sphere,material);mesh.position.set(...position);mesh.scale.set(...scale);parent.add(mesh);return mesh;
    };
    ellipsoid(this.root,white,[0,0,.03],[.25,.28,.64]);
    ellipsoid(this.root,ivory,[0,-.12,.13],[.21,.19,.46]);
    ellipsoid(this.root,white,[0,.14,-.18],[.215,.195,.43]);
    ellipsoid(this.root,dark,[0,.05,.46],[.175,.11,.26]);
    this.neck=new THREE.Group();this.root.add(this.neck);
    this.neck.add(taperedCurve([[0,.13,-.38],[0,.29,-.64],[0,.37,-.9],[0,.29,-1.2],[0,.35,-1.47]],[.122,.066],white));
    this.neck.add(taperedCurve([[0,.21,-.68],[0,.3,-.9],[0,.225,-1.18],[0,.29,-1.46]],[.052,.040],dark));
    ellipsoid(this.neck,white,[0,.36,-1.52],[.104,.106,.19]);
    ellipsoid(this.neck,crownMaterial,[0,.45,-1.55],[.058,.024,.098]);
    for(const side of [-1,1]){
      ellipsoid(this.neck,dark,[side*.088,.33,-1.48],[.025,.061,.13]);
      ellipsoid(this.neck,eyeMaterial,[side*.101,.385,-1.57],[.017,.019,.019]);
    }
    const bill=new THREE.Mesh(new THREE.ConeGeometry(.045,.58,12),billMaterial);
    bill.rotation.x=-Math.PI/2;bill.position.set(0,.342,-1.95);bill.scale.z=.68;this.neck.add(bill);

    this.wings=[];
    for(const side of [-1,1]){
      const shoulder=new THREE.Group();shoulder.position.set(side*.17,.13,-.18);this.root.add(shoulder);
      const elbow=new THREE.Group();elbow.position.set(side*.71,.01,.08);shoulder.add(elbow);
      const wrist=new THREE.Group();wrist.position.set(side*.72,0,.1);elbow.add(wrist);
      shoulder.add(new THREE.Mesh(wingPanel(.76,.58,.49,side),white));
      elbow.add(new THREE.Mesh(wingPanel(.77,.49,.33,side),white));
      wrist.add(new THREE.Mesh(wingPanel(.39,.33,.13,side),ivory));
      const addFeather=(parent,material,x,y,z,width,length,rotation)=>{
        const mesh=new THREE.Mesh(feather,material);mesh.position.set(x,y,z);mesh.scale.set(width,1,length);mesh.rotation.y=rotation;parent.add(mesh);return mesh;
      };
      for(let i=0;i<7;i++){
        addFeather(shoulder,i<2?ivory:dark,side*(.13+i*.093),-.014,.14,.19,.5+i*.016,side*.13);
        addFeather(shoulder,white,side*(.1+i*.095),.036,.01,.19,.35,side*.08);
      }
      for(let i=0;i<7;i++){
        addFeather(elbow,i>3?charcoal:dark,side*(.06+i*.105),-.014,.16,.18,.55-i*.019,side*(.12+i*.032));
        addFeather(elbow,i%2?white:ivory,side*(.05+i*.105),.035,.03,.19,.32,side*.17);
      }
      const primaries=[];
      for(let i=0;i<10;i++){
        const spread=side*(.34+i*.103),mesh=addFeather(wrist,i%3===0?charcoal:dark,side*(.05+i*.04),-.022,.12-i*.014,.18,.78-i*.018,spread);
        mesh.userData.flexible=true;
        primaries.push({mesh,spread,index:i});
      }
      for(let i=0;i<4;i++)addFeather(wrist,ivory,side*(.07+i*.07),.035,.01,.18,.3,side*(.3+i*.14));
      mergePlumage(shoulder);mergePlumage(elbow);mergePlumage(wrist);
      this.wings.push({shoulder,elbow,wrist,primaries,side});
    }
    this.tail=new THREE.Group();this.tail.position.set(0,.02,.49);this.root.add(this.tail);
    for(let i=0;i<7;i++){
      const plume=new THREE.Mesh(feather,i===0||i===6?ivory:white);plume.position.x=(i-3)*.044;plume.rotation.y=(i-3)*.095;plume.scale.set(.145,1,.5-Math.abs(i-3)*.035);this.tail.add(plume);
    }
    this.legs=[];
    for(const side of [-1,1]){
      const leg=new THREE.Group();leg.position.set(side*.105,-.13,.3);this.root.add(leg);
      leg.add(taperedCurve([[0,0,0],[side*.025,-.13,.2],[side*.02,-.12,.51],[side*.025,-.16,1.04]],[.023,.012],dark));
      for(let i=0;i<3;i++)leg.add(taperedCurve([[side*.025,-.16,1.04],[(i-1)*.028+side*.025,-.18,1.21],[(i-1)*.035+side*.025,-.19,1.3]],[.009,.003],dark));
      this.legs.push(leg);
    }
    this.destination=new THREE.Vector3(...position);this.velocity=new THREE.Vector3();this.desiredVelocity=new THREE.Vector3();this.delta=new THREE.Vector3();this.orbitCenter=new THREE.Vector3();
    this.projection=new THREE.Vector3();this.cameraDirection=new THREE.Vector3();this.cameraPosition=new THREE.Vector3();this.playerPosition=new THREE.Vector3();
    this.motionTime=0;this.flapPhase=0;this.orbitPhase=0;this.orbiting=false;this.goalId=null;this.heading=0;this.bank=0;
    this.markers={x:0,y:0,inFront:false,goalMarker:{x:0,y:0,inFront:false,position:[0,0,0],distance:0},birdMarker:{x:0,y:0,inFront:false,position:[0,0,0],distance:0}};
  }

  reset(position){
    this.root.position.fromArray(position);this.velocity.set(0,0,0);this.goalId=null;this.orbiting=false;this.motionTime=0;this.flapPhase=0;this.bank=0;
  }

  update(dt,time,state,camera,player=state.player){
    this.root.visible=state.phase==='ready'||state.phase==='running';
    if(!this.root.visible)return null;
    const target=state.target;
    this.destination.fromArray(target.position);
    if(this.goalId!==target.id){this.goalId=target.id;this.orbiting=false;}
    if(player)this.playerPosition.fromArray(player.position);
    else this.playerPosition.copy(this.root.position);
    const playerSpeed=player?Math.hypot(...player.velocity):12;
    const gap=this.root.position.distanceTo(this.playerPosition),goalDistance=this.root.position.distanceTo(this.destination);
    const orbitRadius=clamp(target.radius*.32,1.45,7),orbitSpeed=clamp(3.8+playerSpeed*.07,3.8,6.2);
    if(goalDistance<orbitRadius+2.4&&!this.orbiting){
      this.orbiting=true;this.orbitPhase=Math.atan2(this.root.position.z-this.destination.z,this.root.position.x-this.destination.x);
    }
    if(dt>0){
      this.motionTime+=dt;
      if(this.orbiting){
        this.orbitPhase+=dt*orbitSpeed/orbitRadius;
        const c=Math.cos(this.orbitPhase),s=Math.sin(this.orbitPhase),bob=Math.min(.35,target.height*.12);
        this.orbitCenter.copy(this.destination);this.orbitCenter.x+=c*orbitRadius;this.orbitCenter.z+=s*orbitRadius;this.orbitCenter.y+=Math.sin(this.orbitPhase*2)*bob;
        this.desiredVelocity.copy(this.orbitCenter).sub(this.root.position).multiplyScalar(2.5);
        this.desiredVelocity.x-=s*orbitSpeed;this.desiredVelocity.z+=c*orbitSpeed;
        this.desiredVelocity.y+=Math.cos(this.orbitPhase*2)*bob*2*orbitSpeed/orbitRadius;
      }else{
        const lead=27+playerSpeed*.45,speed=clamp(playerSpeed+(lead-gap)*.65,2.8,FLIGHT.boostSpeed*1.14);
        this.desiredVelocity.copy(this.destination).sub(this.root.position).normalize().multiplyScalar(Math.min(speed,goalDistance*1.9));
      }
      this.velocity.lerp(this.desiredVelocity,1-Math.exp(-3.4*dt));
      this.root.position.addScaledVector(this.velocity,dt);
      const horizontal=Math.hypot(this.velocity.x,this.velocity.z);
      if(horizontal>.1){
        const targetHeading=Math.atan2(-this.velocity.x,-this.velocity.z),change=angleDifference(targetHeading,this.heading);
        this.heading+=change*(1-Math.exp(-6*dt));
        this.bank=damp(this.bank,clamp(-change*.7,-.48,.48),3.5,dt);
      }
      const flightSpeed=this.velocity.length(),pitch=clamp(Math.atan2(this.velocity.y,Math.max(1,horizontal)),-.48,.48);
      this.root.rotation.set(damp(this.root.rotation.x,pitch,4,dt),this.heading,this.bank,'YXZ');
      const glide=THREE.MathUtils.smoothstep(Math.sin(this.motionTime*.76),.1,.75)*THREE.MathUtils.smoothstep(flightSpeed,4,16)*(1-clamp(this.velocity.y*.13,0,.7));
      this.flapPhase+=dt*(4.6+clamp(this.velocity.y*.22,-.3,1.2));
      const amplitude=THREE.MathUtils.lerp(.63,.075,glide),flap=Math.sin(this.flapPhase),downstroke=flap<0?flap*1.13:flap;
      for(const {shoulder,elbow,wrist,primaries,side} of this.wings){
        shoulder.rotation.z=side*(.075+downstroke*amplitude);
        shoulder.rotation.y=side*(.04+Math.cos(this.flapPhase)*amplitude*.12);
        elbow.rotation.z=side*(.08+Math.sin(this.flapPhase-.58)*amplitude*.42);
        elbow.rotation.y=side*(-.12+(1-glide)*Math.max(0,flap)*.2);
        wrist.rotation.z=side*(.025+Math.sin(this.flapPhase-1.08)*amplitude*.32);
        wrist.rotation.y=side*(.1+Math.max(0,flap)*amplitude*.23);
        for(const {mesh,spread,index} of primaries){
          mesh.rotation.y=spread+side*(1-glide)*Math.max(0,flap)*index*.009;
          mesh.rotation.x=Math.sin(this.flapPhase-1.2-index*.1)*amplitude*.12+Math.sin(this.motionTime*11+index)*.012;
        }
      }
      this.neck.rotation.x=Math.sin(this.flapPhase-.4)*(1-glide)*.018;
      this.tail.rotation.x=-pitch*.2+Math.sin(this.flapPhase-.7)*amplitude*.08;
      this.tail.rotation.y=this.bank*.22;
      for(let i=0;i<this.legs.length;i++)this.legs[i].rotation.x=.04+Math.sin(this.flapPhase-.5+i*.2)*amplitude*.03;
    }
    camera.getWorldDirection(this.cameraDirection);camera.getWorldPosition(this.cameraPosition);
    this.projectMarker(this.destination,this.markers.goalMarker,camera);
    this.projectMarker(this.root.position,this.markers.birdMarker,camera);
    this.markers.x=this.markers.birdMarker.x;this.markers.y=this.markers.birdMarker.y;this.markers.inFront=this.markers.birdMarker.inFront;
    return this.markers;
  }

  projectMarker(point,marker,camera){
    this.projection.copy(point).project(camera);this.delta.copy(point).sub(this.cameraPosition);
    marker.x=this.projection.x;marker.y=this.projection.y;marker.inFront=this.delta.dot(this.cameraDirection)>0;
    marker.position[0]=point.x;marker.position[1]=point.y;marker.position[2]=point.z;marker.distance=point.distanceTo(this.playerPosition);
  }
}

