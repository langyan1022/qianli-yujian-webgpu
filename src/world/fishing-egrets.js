import * as T from 'three/webgpu';
import {part} from './painted-part.js';
import {loft,markings,featherMap,comb} from './pond-plumage.js';

const {sin,cos,PI,min,max,hypot}=Math;
const bone=0xefece0,white=0xfbf7ee,silver=0xcbd1cc,ivory=0xe0e1d7;
const leg=0x30342e,toe=0x887338;
const sides=[-1,1];
const joints=[[0,.488,.12],[0,.622,.061],[0,.811,.146]];

function standing(){
  return part((_,place)=>{
    const {trace,bulge}=markings(place);
    for(const d of sides){
      const x=d*.043,z=d*.038;
      trace(leg,.008,[x,.022,0],[x+d*.004,.099,z*.33],[x,.213,z]);
      bulge(0x4b4736,x,.212,z,.0114,.013,.014);
      trace(leg,.011,[x,.211,z],[x,.31,z*.4],[x,.394,.029]);
      bulge(ivory,x,.371,.019,.029,.059,.035,-.119);
      for(const u of [-1,0,1]){
        trace(toe,.0037,[x,.025,0],[x+u*.014,.009,.027],[x+u*.033,.003,u?.069:.086]);
      }
      trace(toe,.0037,[x,.019,0],[x,.005,-.033],[x,.003,-.049]);
    }
    const core=loft([
      [-.296,.384,.002,.003],[-.201,.403,.053,.028],[-.086,.451,.098,.079],
      [.006,.46,.093,.113],[.084,.451,.078,.091],[.125,.467,.058,.058],[.164,.487,.003,.002],
    ],21,h=>new T.Color(h>.31?white:h<-.49?silver:bone),4);
    place(core,white,0,0,0);
    for(const d of sides){
      bulge(ivory,d*.07,.47,-.043,.044,.076,.163,-.172,-d*.05);
      // Two overlapping courses of primaries tapering behind the hip.
      for(let i=0;i<9;i++){
        const arc=sin(i*.388);
        bulge(i%3?bone:ivory,d*(.066+arc*.028),.43+.0093*i,-.112+i*.009,.017,.018,.158-.004*i,
          -.214-i*.009,d*.25-.027*d*i,0,9);
        bulge(i%2?white:bone,d*(.077+arc*.028),.452+.0098*i,-.039+i*.008,.012,.018,.107,
          -.171,d*.118,0,9);
      }
      for(let i=0;i<6;i++){
        const k=d*(.029+i*.008);
        trace(i%2?ivory:white,.0037,[k,.539,.014],[k*1.12,.533,-.096],
          [k*1.31,.498,-.194],[k*.86,.473,-.248-i*.015]);
      }
      for(let j=0;j<5;j++){
        const k=d*(.002+j*.01);
        trace(white,.0046,[k,.475,.129],[k*.8,.408,.123],[k*.5,.363,.117-j*.005]);
      }
    }
    bulge(bone,0,.488,.12,.052,.053,.048);
  });
}

// Each of the two neck curves carries its own tapered cross sections.
// Rounded, overlapping ends cover both joints at full extension.
function neck(upper){
  const base=upper?joints[1]:joints[0];
  const steps=upper?[
    [0,.622,.061,.024],[0,.651,.042,.023],[0,.686,.039,.021],
    [0,.742,.064,.019],[0,.791,.103,.021],[0,.811,.146,.025],
  ]:[
    [0,.488,.12,.046],[0,.527,.139,.038],[0,.56,.121,.034],
    [0,.596,.085,.028],[0,.622,.061,.024],
  ];
  return part((_,place)=>{
    const {bulge}=markings(place);
    const curve=new T.CatmullRomCurve3(steps.map(([x,y,z])=>new T.Vector3(x-base[0],y-base[1],z-base[2])));
    const tube=new T.TubeGeometry(curve,29,.033,12);
    const p=tube.attributes.position,node=new T.Vector3();
    for(let i=0;i<30;i++){
      const t=i/29,c=curve.getPointAt(t),u=t*(steps.length-1),a=min(steps.length-2,Math.floor(u));
      const r=T.MathUtils.lerp(steps[a][3],steps[a+1][3],u-a);
      for(let j=i*13;j<i*13+13;j++){
        node.fromBufferAttribute(p,j).sub(c).multiplyScalar(r/.033).add(c);
        p.setXYZ(j,node.x,node.y,node.z);
      }
    }
    tube.computeVertexNormals();
    place(tube,white,0,0,0);
    const r=steps[0][3];
    bulge(white,0,0,0,r,r,r);
  });
}

function fishingHead(){
  return part((_,place)=>{
    const {trace,bulge}=markings(place);
    bulge(white,0,0,.012,.037,.041,.064,-.079,0,0,17);
    bulge(0xd5c376,0,-.004,.054,.027,.016,.033);
    const bill=loft([
      [.034,-.009,.012,.012],[.062,-.01,.014,.014],[.127,-.015,.009,.009],
      [.188,-.021,.004,.0046],[.224,-.026,.0006,.0007],
    ],15,(h,x,y,z)=>new T.Color(z>.183?0x4f391b:h<-.15?0xc67c22:0xf2b93e));
    place(bill,0xf4b938,0,0,0);
    for(const d of sides){
      bulge(0xbb9c47,.032*d,.002,.035,.005,.009,.009);
      bulge(0xe7c850,.035*d,.002,.035,.003,.007,.007);
      bulge(0x0b171e,.037*d,.002,.035,.003,.0044,.0044);
      bulge(0xfffeee,.039*d,.004,.037,.001,.00136,.00136);
      trace(0x774526,.0011,[d*.018,-.012,.062],[d*.01,-.017,.131],[d*.004,-.023,.203]);
      trace(white,.0029,[.003*d,.031,-.025],[.012*d,.028,-.073],
        [.021*d,-.005,-.146],[.023*d,-.011,-.207]);
    }
  });
}

const ease=x=>{const t=max(0,min(1,x));return t*t*(3-2*t);};
const scale=new T.Vector3(),swing=new T.Matrix4(),rotation=new T.Euler();
const boneOffsets=joints.map(([x,y,z],i)=>{
  const [ax,ay,az]=i?joints[i-1]:[0,0,0];
  return new T.Matrix4().makeTranslation(x-ax,y-ay,z-az);
});

export function fishPose(b,t,pose,reach){
  const {x,y,z,phase,yaw,size}=b;
  const cycle=(t+phase*8.13)%(8.972+cos(phase*3));
  const watch=ease((cycle-3.1)/2.013)*ease((7.72-cycle)/1.301);
  const strike=reach??ease((cycle-5.175)/.328)*ease((6.388-cycle)/.655);
  const a=watch*(1-strike),rest=1-strike-a;
  const glance=(.33*sin(t*1.347+phase)+.138*sin(t*2.136+phase*8.31))*rest;
  // Pitch is absolute. Adjust the elbow on the downstroke to the water
  // depth at this bird's feet so the bill dips just below the surface.
  const tilt1=2.397*strike+.644*a+.047*sin(t*1.4+phase)*rest;
  const tilt2=(1.758+(y/size+.125)*5.36)*strike+.396*a-.043*cos(t*1.491+phase)*rest;
  const tilt3=1.118*strike+.592*a+.128*sin(phase+t*.973)*rest;
  pose[0].makeRotationY(yaw).scale(scale.setScalar(size)).setPosition(x,y,z);
  function bend(i,pitch,turn){
    swing.makeRotationFromEuler(rotation.set(pitch,turn,0,'YXZ'));
    pose[i+1].copy(pose[i]).multiply(boneOffsets[i]).multiply(swing);
  }
  bend(0,tilt1,glance*.55);
  bend(1,tilt2-tilt1,glance*.37);
  bend(2,tilt3-tilt2,glance);
}

export function fishingEgrets(parent,birds){
  const material=new T.MeshStandardNodeMaterial({
    map:featherMap(),color:new T.Color(1.281,1.29,1.307),roughness:.867,vertexColors:true,
  });
  const layers=[standing(),neck(false),neck(true),fishingHead()].map((g,i)=>{
    comb(g,i===0?4.633:10.8);
    const m=new T.InstancedMesh(g,material,birds.length);
    m.name='river-egret-'+['plumage','lower-neck','upper-neck','head'][i];
    m.castShadow=m.receiveShadow=true;
    m.frustumCulled=m.visible=false;
    m.userData.noConsolidate=true;
    m.instanceMatrix.setUsage(T.DynamicDrawUsage);
    m.count=0;
    parent.add(m);
    return m;
  });
  const pose=layers.map(()=>new T.Matrix4());
  function step(viewer,t){
    let count=0;
    if(viewer)for(const b of birds){
      if(hypot(b.x-viewer.x,b.z-viewer.z,viewer.y)>113)continue;
      fishPose(b,t,pose);
      for(let i=0;i<4;i++)layers[i].setMatrixAt(count,pose[i]);
      count++;
    }
    for(const mesh of layers){
      mesh.count=count;
      mesh.visible=count>0;
      if(count)mesh.instanceMatrix.needsUpdate=true;
    }
  }
  return {step,layers};
}
