import * as THREE from 'three/webgpu';
import {part} from './painted-part.js';

const full=Math.PI*2;
const barley=0xd0ac70;
function turn(sections,count=32,chips=.0) {
  const g=new THREE.LatheGeometry(sections.map(p=>new THREE.Vector2(...p)),count);
  if (chips) {
    const p=g.attributes.position;
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
      const worn=Math.sin(36*x+78*z+11*y)*Math.cos(46*z-29*y);
      const f=1+chips*worn;
      p.setXYZ(i,x*f,y+chips*.048*worn,z*f);
    }
    g.computeVertexNormals();
  }
  return g;
}

function dust(geom,seed) {
  const p=geom.attributes.position, colors=[];
  const c=new THREE.Color();
  for(let i=0;i<p.count;i++) {
    const j=i+seed;
    c.setHex([0xb3884e,barley,0xcaa772,0xb98d46][j%4]);
    c.multiplyScalar(.85+.13*Math.cos(j));
    colors.push(c.r,c.g,c.b);
  }
  geom.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  return geom;
}

export function millBase(){
  return part((box,place)=>{
    // A timber trestle, two pegged ties on each side and stone pads that
    // descend into the earth on uneven sites.
    for (const s of [-1,1]) {
      for (const k of [-1,1]) {
        place(new THREE.CylinderGeometry(.113,.139,.211,9),0x6b6b60,s*.229,-.03,k*.242);
        box(.103,.515,.114,0x624525,s*.216,.317,k*.216,.063*k,0,-.057*s);
        box(.03,.042,.055,0x9a7043,s*.273,.37,k*.211);
      }
      box(.59,.082,.102,0x93673c,0,.328,s*.218);
      box(.099,.055,.565,0x775135,s*.214,.245,0);
      box(.127,.096,.704,0x83572e,s*.183,.526,0);
    }
    // Catching pan with stepped lip. Lower stone, bearing and raised bed.
    place(turn([[.012,.563],[.32,.563],[.448,.592],[.473,.608],[.476,.699],
      [.47,.709],[.439,.711],[.431,.696],[.426,.647],[.352,.634],
      [.333,.648],[.326,.716],[.319,.726],[.008,.726]],44,.01),0x817f71,0,0,0);
    place(new THREE.CylinderGeometry(.31,.314,.017,36),0x484236,0,.733,0);
    // Carved outlet directs the meal into a small red clay receiving pot.
    box(.142,.045,.207,0x827d6c,0,.638,.537,.136);
    for(const s of [-1,1])box(.026,.056,.195,0x747161,s*.062,.672,.537,.136);
    place(turn([[.105,-.057],[.121,.029],[.145,.154],[.142,.263],
      [.158,.283],[.158,.3],[.129,.3],[.128,.258],[.114,.118]],20),0x75402b,0,0,.603);
    place(new THREE.CircleGeometry(.126,20),0x472b1b,0,.237,.603,-Math.PI*.5);
    place(new THREE.SphereGeometry(1,13,6).scale(.119,.032,.117),0xc09861,0,.24,.603);
    for(let i=0;i<24;i++){
      const f=i*2.39996;
      const x=Math.cos(f)*.375,z=Math.sin(f)*.375;
      place(new THREE.SphereGeometry(1,6,4).scale(.027,.008+.006*Math.sin(i),.047),
        0xc1a678,x,.644,z,0,-f);
    }
  });
}

export const CRANK=.161;
export function millRunner(){
  return part((box,place)=>{
    // Mill eye and ring around the wooden spindle, a worn bevel and grips.
    place(turn([[.046,.741],[.302,.741],[.313,.754],[.315,.871],[.303,.89],
      [.126,.894],[.116,.881],[.111,.841],[.091,.823],[.046,.823]],48,.009),0x969485,0,0,0);
    place(new THREE.CylinderGeometry(.115,.115,.032,24),0x4e483b,0,.821,0);
    place(dust(new THREE.CylinderGeometry(.107,.11,.016,28),1),barley,0,.856,0);
    place(new THREE.CylinderGeometry(.033,.039,.214,14),0x574022,0,.827,0);
    for(let i=0;i<27;i++){
      const a=i*2.39996,r=.047+Math.sqrt(i)*.011;
      place(dust(new THREE.SphereGeometry(.008,5,3).scale(1,.75,1.51),i),barley,
        r*Math.cos(a),.866,r*Math.sin(a),0,a*4);
    }
    for(let i=0;i<16;i++){
      const a=i*full/16;
      box(.061,.034,.005,0x666352,.314*Math.sin(a),.783,.314*Math.cos(a),0,a);
    }
    place(turn([[.043,.876],[.043,.926],[.024,.947],[.023,1.093],
      [.031,1.107],[.03,1.134],[.018,1.145],[.002,1.145]],14),0x714328,CRANK,0,0);
    for(const h of [.924,1.107])
      place(new THREE.TorusGeometry(.033,.0045,4,14),0x443531,CRANK,h,0,Math.PI*.5);
  });
}

// Keep the runner angle and the hand target on one clock, even if the player
// starts a conversation halfway through a turn. The lower stones are static.
export function createMillers(root,buildings,material,surfaceAt,clear) {
  const mills=[],millers=[];
  for(const h of buildings) {
    const m=h.metrics?.design?.mill;
    if(!m)continue;
    const yaw=h.group.rotation.y,c=Math.cos(yaw),s=Math.sin(yaw);
    const x=h.group.position.x+m.u*c+m.v*s;
    const z=h.group.position.z-m.u*s+m.v*c;
    const y=h.baseY+m.y;
    const rate=1.59+.41*Math.sin(x);
    const entry={x,y,z,rate,yaw,angle:m.angle,actor:null};
    mills.push(entry);
    const ox=x-.757*c-.122*s,oz=z+.757*s-.122*c;
    const floor=surfaceAt(ox,oz);
    if(m.u<2.245 || Math.abs(floor-y)>.087 || !clear(ox,floor,oz))continue;
    const actor=new THREE.Group();
    actor.name='mill-grain';
    const turn=yaw+Math.PI*.5;
    const early=Math.sin(x+z)>.02;
    actor.position.set(ox,floor+.012,oz);
    const path={turn,opens:early?5.84:9.63,closes:early?13.17:18.72};
    // The outer lip is fixed while the inner stone turns. The free hand
    // can steady the body without crossing the moving stone or handle.
    const rim={
      tip:new THREE.Vector3(x-.373*c-.268*s,y+.737,z+.373*s-.268*c),
      axis:new THREE.Vector3(-.585*c+.811*s,0,.585*s+.811*c),
      support:true,
    };
    const grip={tip:new THREE.Vector3(),axis:new THREE.Vector3(0,1,0),reach:0,rim};
    actor.userData={working:true,carrying:false,heading:turn,
      chore:actor.name,pose:actor.name,phase:m.angle/full,effort:1,grip,path};
    millers.push(actor);
    entry.actor=actor;
  }
  if(!mills.length)return {millers,update(){}};
  const runner=new THREE.InstancedMesh(millRunner(),material??new THREE.MeshStandardMaterial({
    vertexColors:true,roughness:.82,side:THREE.DoubleSide
  }),mills.length);
  runner.name='turning-millstones';
  runner.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  runner.count=0;
  runner.frustumCulled=false;
  runner.receiveShadow=runner.castShadow=true;
  runner.layers.enable(30);
  root.add(runner);
  const transform=new THREE.Matrix4();
  function update(dt,viewer,talking){
    let n=0;
    for(const m of mills) {
      const {x,y,z,actor}=m;
      if(viewer && (viewer.x-x)**2+(viewer.z-z)**2>116**2)continue;
      if(actor && !actor.userData.indoors && !talking(actor)){
        const {grip}=actor.userData;
        const speed=m.rate*(1-.13*Math.cos(m.angle));
        m.angle=(m.angle+speed*dt)%full;
        const a=m.angle+m.yaw;
        grip.tip.set(x+Math.cos(a)*CRANK,y+1.03,z-Math.sin(a)*CRANK);
        grip.reach=.5+.5*Math.cos(m.angle);
      }
      transform.makeRotationY(m.yaw+m.angle).setPosition(x,y,z);
      runner.setMatrixAt(n++,transform);
    }
    runner.visible=n>0;
    runner.count=n;
    if(n)runner.instanceMatrix.needsUpdate=true;
  }
  return {millers,update};
}
