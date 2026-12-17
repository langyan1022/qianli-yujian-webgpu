import * as THREE from 'three/webgpu';
import { cos, float, Fn, positionLocal, sin, vec3 } from 'three/tsl';
import { SongStandardNodeMaterial } from '../tsl/material-base.js';
import { GLOBAL_WIND_UNIFORMS } from '../wind-field.js';
import { xieshanProfile } from './xieshan-roof.js';

function bellCasting(part){
  return part((box,place)=>{
    const bronze=0x996334,edge=0xc78e43,patina=0x567066;
    const points=[
      [.113,-.293],[.109,-.275],[.093,-.231],[.082,-.149],[.064,-.116],[.043,-.101],
      [.009,-.094],[.007,-.083],[.051,-.085],[.074,-.099],[.092,-.144],[.101,-.222],
      [.117,-.259],[.132,-.277],[.132,-.299],[.113,-.293],
    ];
    const lathe=new THREE.LatheGeometry(points.map(a=>new THREE.Vector2(...a)),18);
    place(lathe,bronze,0,0,0);
    for(const [y,r,tint] of [[-.136,.092,patina],[-.167,.097,edge],[-.224,.104,patina],[-.279,.134,edge]]){
      place(new THREE.TorusGeometry(r,.006,5,18),tint,0,y,0,Math.PI/2);
    }
    place(new THREE.TorusGeometry(.039,.009,6,12),bronze,0,-.046,0);
    place(new THREE.CylinderGeometry(.006,.005,.406,8),0x4c3320,0,-.262,0);
    place(new THREE.SphereGeometry(.024,8,5),edge,0,-.296,0);
    // A flattened leaf catches the wind below the lip.
    const leaf=new THREE.Shape();
    leaf.moveTo(0,0);
    leaf.quadraticCurveTo(-.114,-.073,0,-.203);
    leaf.quadraticCurveTo(.114,-.073,0,0);
    place(new THREE.ShapeGeometry(leaf,6),patina,0,-.441,0);
    box(.004,.188,.005,bronze,0,-.54,.001);
  });
}

export function addEaveBells(part,recipes,light){
  const {uWindTime:t,uWindDir:dir,uWindStrength:air,uWindGust:gust}=GLOBAL_WIND_UNIFORMS;
  const metal=new SongStandardNodeMaterial({vertexColors:true,side:THREE.DoubleSide,metalness:.345,roughness:.519});
  metal.name='pavilion-bronze';
  // Keep the suspension ring fixed at local zero, rotating the whole
  // casting along a pendulum arc. Wind direction is in the pavilion frame.
  metal.localPositionNode=Fn(()=>{
    const v=positionLocal;
    const a=air.mul(.213).mul(float(.76).add(sin(t.mul(5.27)).mul(.78))
      .add(sin(t.mul(3.19)).mul(.42)).add(gust.mul(1.13)));
    const c=cos(a),s=sin(a);
    const horizontal=v.xz.dot(dir);
    const move=horizontal.mul(c.sub(1)).sub(v.y.mul(s));
    return vec3(v.x.add(dir.x.mul(move)),v.y.mul(c).add(horizontal.mul(s)),v.z.add(dir.y.mul(move)));
  });
  light?.light(metal,{shade:.08,spill:1.38});
  const bell={name:'pavilion-bell',geometry:bellCasting(part),material:metal,matrices:[]};
  recipes.push(bell);
  const roof=xieshanProfile(10.8,9.6,2.5);
  const [x,y,z]=roof.sidePlane(1,1,1);
  return place=>{
    for(const u of [-1,1])for(const w of [-1,1]){
      place(bell,u*(x-.135),4.7+y-roof.thick-.059,w*(z-.118));
    }
  };
}
