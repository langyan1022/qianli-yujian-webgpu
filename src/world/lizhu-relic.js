import * as T from 'three/webgpu';
import { abs, attribute, exp, float, mix, positionLocal, sin, smoothstep, uniform, vec2, vec3 } from 'three/tsl';
import { tslNoise2 } from '../tsl/material-base.js';
import { SONG_TERRAIN_TIME_UNIFORM as clock } from '../tsl/terrain-foliage-node.js';
import { architecturalMesh } from './architectural-mesh.js';
import { lizhu } from './lizhu-plan.js';

const iron=0x392f25,bronze=0x795e36,brass=0xc29c62;

// A weathered votive in the middle of the vault. Its broad faces meet
// the two oblique views from the pool path. Chips interrupt the silhouette.
function oldIron(){
  const p=[],col=[],idx=[];
  const palette=[0xb1c6ad,0x817966,0x382c22,0x726946,0x342e25,0x6a4b32,0xc3bbb0];
  const bevel=[-1,-.759,-.285,0,.241,.722,1],depth=[0,.017,.031,.038,.031,.017,0];
  for(const s of [-1,1]){
    for(let row=0;row<=128;row++){
      const a=row/128,y=15.879-2.218*a;
      const tip=Math.min(1,(1-a)*9.43);
      const wide=(.108-.025*a+.013*Math.cos(a*4.151))*tip;
      const chip=(row===59||row===99||row===45)?.19:.014;
      const light=.8+.18*Math.sin(row*1.187+s);
      for(let k=0;k<bevel.length;k++){
        const u=bevel[k]*(1-(Math.abs(bevel[k])>.9?chip:0));
        p.push(u*wide,y,s*depth[k]*tip);
        const tone=new T.Color(palette[k]).multiplyScalar(light);
        col.push(tone.r,tone.g,tone.b);
        if(!k||!row)continue;
        const n=p.length/3-1;
        idx.push(n-8,n-1,n-7,n-7,n-1,n);
      }
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  g.setAttribute('color',new T.Float32BufferAttribute(col,3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function votive(){
  const m=architecturalMesh();
  const disc=new T.CylinderGeometry(1,1,1,16);
  const hoop=new T.TorusGeometry(1,.211,7,16);
  const bead=new T.SphereGeometry(1,12,7);
  m.part(disc,iron,0,17.176,0,.246,.131,.246);
  m.part(disc,bronze,0,17.11,0,.199,.044,.199);
  for(let i=0;i<8;i++){
    const theta=i*Math.PI*.25;
    m.part(bead,brass,.166*Math.sin(theta),17.083,.166*Math.cos(theta),.019,.017,.019);
  }
  for(let i=0;i<6;i++)m.part(hoop,i%2?iron:bronze,0,17.022-i*.094,0,.047,.081,.057,0,i*Math.PI/2);
  m.part(hoop,bronze,0,16.457,0,.103,.098,.056);
  m.part(bead,brass,0,16.376,0,.097,.047,.063);
  m.part(disc,iron,0,16.144,0,.058,.427,.052);
  for(let j=0;j<13;j++){
    m.part(disc,j%4===0?bronze:0x5d3529,0,15.945+j*.032,0,.064,.024,.062,0,0,.132);
  }
  for(const s of [-1,1]){
    m.strut([0,15.903,0],[s*.211,15.93,0],.074,.092,bronze);
    m.strut([s*.193,15.933,0],[s*.304,16.012,0],.051,.066,bronze);
    m.part(hoop,brass,.28*s,15.994,0,.043,.033,.047,0,0,s*.288);
    m.part(bead,0x487e69,0,15.898,.062*s,.064,.062,.026);
    m.box(0x90422c,s*.023,16.589,s*.034,.032,.272,.017,0,.242,s*.112);
  }
  m.part(disc,bronze,0,15.899,0,.146,.093,.068);
  const top=m.finish(),body=oldIron();
  const g=new T.BufferGeometry();
  for(const key of ['position','normal','color']){
    const array=new Float32Array(top.attributes[key].array.length+body.attributes[key].array.length);
    array.set(top.attributes[key].array);
    array.set(body.attributes[key].array,top.attributes[key].array.length);
    g.setAttribute(key,new T.BufferAttribute(array,3));
  }
  const n=top.attributes.position.count;
  g.setIndex([...top.index.array,...Array.from(body.index.array,i=>i+n)]);
  for(const part of [top,body,disc,hoop,bead])part.dispose();
  g.computeBoundingBox();
  return g;
}

export function oldVotive(root,colliders){
  const {x,z}=lizhu;
  const mat=new T.MeshStandardNodeMaterial({side:T.DoubleSide,roughness:.556,metalness:.432});
  mat.name='lizhu-oxidised-iron';
  const at=positionLocal;
  const pulse=uniform(0),edge=smoothstep(.048,.087,abs(at.x));
  const scale=at.xy.mul(vec2(48,27));
  const flake=tslNoise2(scale).mul(.751).add(tslNoise2(scale.mul(4.519)).mul(.447));
  const rust=smoothstep(.388,.799,flake);
  const band=sin(at.y.mul(4.96).add(clock.mul(1.538))).mul(.5).add(.5).pow(6);
  const plate=float(1).sub(smoothstep(15.817,15.917,at.y));
  const trace=exp(abs(at.x).mul(-268)).mul(.53).add(edge).mul(plate);
  const base=attribute('color','vec3');
  mat.colorNode=mix(base,vec3(.224,.071,.026),rust.mul(.782));
  mat.roughnessNode=rust.mul(.53).add(.31);
  mat.emissiveNode=vec3(.383,.779,.746).mul(trace.mul(
    float(.128).add(band.mul(.162)).add(pulse.mul(.908))))
    .add(vec3(.141,.087,.028).mul(rust).mul(.471));
  const mesh=new T.Mesh(votive(),mat);
  mesh.name='lizhu-suspended-jian';
  mesh.userData.label='桥下的老剑条';
  mesh.position.set(x,0,z);
  mesh.rotation.y=.637;
  mesh.castShadow=mesh.receiveShadow=true;
  root.add(mesh);
  colliders.push({type:'box',tag:'lizhu-votive',min:[x-.147,13.661,z-.127],max:[x+.147,17.22,z+.127]});
  let age=100;
  function ring(){age=0;}
  function canListen(player){
    const [a,h,b]=player.position;
    const range=Math.hypot(a-x,b-z);
    return h<=15.49&&h>=11.6&&range<=11.55&&age>=2.818;
  }
  function listen(player,chime){
    if(!canListen(player))return;
    ring();
    chime?.(x,14.7,z);
    return '水声一歇，桥下的老剑条轻轻鸣了一声。';
  }
  function update(dt,view){
    mesh.visible=(x-view.x)**2+(z-view.z)**2<179**2;
    if(age>4.8)return;
    age+=dt;
    pulse.value=Math.sin(Math.min(1,age/.313)*Math.PI*.5)*Math.exp(-age*1.261);
    if(age>4.8)pulse.value=0;
  }
  return {mesh,canListen,listen,update,pulse,ring};
}
