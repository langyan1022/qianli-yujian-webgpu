import * as THREE from 'three/webgpu';
import { part } from './painted-part.js';

const {sin,cos,PI}=Math;
const hide=0x563427,edge=0x341d17,buckskin=0x99613a,ring=0xb88842;
const colors=[0x74342a,0x2b5256,0x374654,0xa25934];
const trims=[0xe1ac55,0xd1b97d,0xbb8441,0xd1a556];
const v=(x,y,z)=>new THREE.Vector3(x,y,z);

function pipe(place,points,tint,radius,n=18,closed=false) {
  const path=new THREE.CatmullRomCurve3(points.map(a=>v(...a)),closed);
  place(new THREE.TubeGeometry(path,n,radius,5,closed),tint,0,0,0);
}

// Interpolate the same cross-sections as the body loft in build-river-horse.
// Rows follow the back. The blanket drapes to the ribs, clear of the leg.
const ribs=[
  [-.526,.297,1.466,.784],[-.414,.302,1.446,.784],[-.276,.283,1.408,.79],
  [-.165,.292,1.391,.762],[-.025,.317,1.393,.713],[.116,.315,1.417,.694],
  [.244,.283,1.465,.695],[.313,.271,1.487,.712],
];

function at(angle,z,d) {
  const i=THREE.MathUtils.clamp(ribs.findIndex(s=>s[0]>z),1,ribs.length-1);
  const a=ribs[i-1],b=ribs[i];
  const sample=k=>a[k]+(b[k]-a[k])*(z-a[0])/(b[0]-a[0]);
  const width=sample(1)+d,top=sample(2),base=sample(3);
  return [width*sin(angle),(top+base)*.5+((top-base)*.5+d)*cos(angle),z];
}

function leather(place,start,end,z0,z1,d,tint,m=22,n=11){
  const p=[],uv=[],ix=[];
  for(let j=0;j<=n;j++)for(let i=0;i<=m;i++){
    const a=start+(end-start)*i/m,z=z0+(z1-z0)*j/n;
    const curl=.014*sin(12*z+a)*Math.max(0,Math.abs(a)-1);
    p.push(...at(a,z,d+curl));uv.push(i/m,j/n);
    const k=i+j*(m+1);
    if(i<m&&j<n)ix.push(k,k+m+1,k+1,k+1,k+m+1,k+m+2);
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geo.setIndex(ix);
  geo.computeVertexNormals();
  place(geo,tint,0,0,0);
}

function pad(kind,cart) {
  const fabric=colors[kind],gold=trims[kind];
  return part((box,place)=>{
    if(cart) {
      leather(place,-1.41,1.41,.023,.253,.024,fabric);
      leather(place,-1.44,1.44,.042,.064,.032,gold,22,2);
    } else {
      leather(place,-1.762,1.762,-.492,.211,.033,fabric,28,17);
      for(const side of [-1,1]){
        const a=1.679*side;
        leather(place,a-.027,a+.027,-.495,.21,.041,gold,2,17);
        leather(place,a-.072,a-.059,-.49,.21,.042,buckskin,2,17);
        for(const z of [-.477,.184]){
          leather(place,-1.754,1.754,z,z+.026,.04,buckskin,28,1);
          leather(place,-1.754,1.754,z+.008,z+.015,.046,gold,28,1);
        }
        for(let i=0;i<5;i++){
          const z=-.421+.056*i;
          const [x,y]=at(side*1.343,z,.044);
          box(.021,.042,.042,gold,x,y,z,PI*.25,0,side*.23);
          box(.028,.021,.021,edge,x,y,z,PI*.25,0,side*.23);
        }
        for(const z of [-.423,-.35,-.278]){
          const [x,y]=at(a,z,.033);
          place(new THREE.SphereGeometry(.018,7,6),ring,x,y-.032,z);
          place(new THREE.CylinderGeometry(.009,.019,.074,8),fabric,x,y-.081,z);
        }
      }
      // Felt flaps, leather seat, cantle, pommel and a rolled travelling rug.
      leather(place,-1.169,1.169,-.311,.149,.058,hide);
      place(new THREE.SphereGeometry(1,20,12).scale(.208,.077,.27),buckskin,0,1.467,-.113);
      for(const [z,r,y] of [[-.342,.187,1.462],[.108,.139,1.484]]){
        const trim=[];
        for(let j=0;j<=12;j++){
          const a=-1.32+2.64*j/12;
          trim.push([r*sin(a),y+.122*cos(a),z]);
        }
        pipe(place,trim,edge,.041);
        for(const p of trim)p[1]+=.038;
        pipe(place,trim,ring,.0067);
      }
      place(new THREE.CylinderGeometry(.074,.074,.534,15),0x74694c,0,1.478,-.425,0,0,PI*.5);
      for(const sign of [-1,1]){
        for(const x of [.133,.24]){
          place(new THREE.CylinderGeometry(.079,.079,.029,13),hide,x*sign,1.478,-.425,0,0,PI*.5);
        }
      }
    }
    leather(place,-PI,PI,.044,.122,.047,edge,32,4);
    leather(place,-PI,PI,.057,.111,.055,hide,32,2);
    for(const s of [-1,1]){
      place(new THREE.TorusGeometry(.063,.013,6,16),ring,.373*s,1.061,.093,0,PI/2);
      const trace=cart?-.812:-.333;
      pipe(place,[[.331*s,1.317,trace],[.367*s,1.173,-.141],[.376*s,1.068,.072]],hide,.022);
      pipe(place,[[.379*s,1.067,.112],[.352*s,1.056,.419],[.218*s,1.054,.67],[0,1.074,.743]],hide,.034);
      for(let i=0;i<3;i++)place(new THREE.SphereGeometry(.019,7,5),ring,
        s*(.331-.078*i),1.052,.557+i*.093);
    }
  });
}

function bridle() {
  return part((box,place)=>{
    const band=[];
    for(let j=0;j<24;j++){
      const a=2*PI*j/24;
      band.push([.121*sin(a),1.489+.067*cos(a),1.111+.12*cos(a)]);
    }
    pipe(place,band,hide,.018,27,true);
    pipe(place,[[.154,1.78,.859],[.132,1.823,.946],[0,1.823,1.008],[-.132,1.823,.946],[-.154,1.78,.859]],edge,.022);
    for(const s of [-1,1]){
      pipe(place,[[s*.114,1.454,1.107],[s*.143,1.613,.966],[s*.157,1.723,.895],
        [s*.123,1.854,.817],[0,1.89,.808]],hide,.017);
      pipe(place,[[s*.14,1.76,.861],[s*.154,1.623,.84],[s*.14,1.572,.872]],edge,.012);
      place(new THREE.SphereGeometry(.029,8,6),ring,s*.157,1.716,.899);
      place(new THREE.TorusGeometry(.037,.008,6,17),ring,s*.114,1.454,1.113,0,PI*.5);
    }
    box(.057,.057,.019,ring,0,1.813,1.026,0,0,PI*.25);
  });
}

// Attach in rest-space coordinates before the mixer starts. The bit ring
// follows the head independently from the reins and the saddle.
export function restFrame(obj,name) {
  const parent=obj.getObjectByName(name);
  const frame=new THREE.Group();
  obj.updateWorldMatrix(true,true);
  const rel=new THREE.Matrix4().copy(parent.matrixWorld).invert().multiply(obj.matrixWorld);
  rel.decompose(frame.position,frame.quaternion,frame.scale);
  frame.name=name+'-harness';
  parent.add(frame);
  return frame;
}

export function tackKit() {
  const byColor=new Map();
  const head=bridle();
  const trim=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.775,side:THREE.DoubleSide});
  trim.name='bridle-and-pad';
  return function outfit(obj,kind,cart) {
    const key=kind+(cart?4:0);
    if(!byColor.has(key))byColor.set(key,pad(kind,cart));
    const back=restFrame(obj,'Body'),bridleFrame=restFrame(obj,'Head');
    const blanket=new THREE.Mesh(byColor.get(key),trim),halter=new THREE.Mesh(head,trim);
    blanket.castShadow=blanket.receiveShadow=true;
    halter.castShadow=halter.receiveShadow=true;
    blanket.name=cart?'carriage-breastplate':'riding-saddle';
    halter.name='bridle';
    back.add(blanket);bridleFrame.add(halter);
    return {back,bridleFrame};
  };
}

export function stirrup() {
  return part((box,place)=>{
    const shape=[[-.062,-.026],[-.073,.035],[-.042,.131],[0,.166],[.047,.129],[.068,.024],[.058,-.026]];
    pipe(place,shape.map(([x,y])=>[x,y,0]),ring,.0095,18,true);
    box(.147,.016,.088,hide,0,-.022,0);
    box(.026,.031,.028,edge,0,.156,0);
  });
}
