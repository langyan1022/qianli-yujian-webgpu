import * as THREE from 'three/webgpu';
import {addDougongBracketRow, getCurvedXieshanRoofGeometries,getCurvedXuanshanRoofGeometries} from '../song-architecture-kit.js';

const up=new THREE.Vector3(0,1,0);
const post=new THREE.CylinderGeometry(.9,1,1,10);
const rail=new THREE.BoxGeometry(1,1,1);
post.userData.shared=rail.userData.shared=true;

function frame(group) {
  function piece(geo,material,x,y,z,w,h,d) {
    const m=new THREE.Mesh(geo,material);
    m.position.set(x,y,z);
    m.scale.set(w,h,d);
    m.receiveShadow=m.castShadow=true;
    group.add(m);
    return m;
  }
  function beam(material,a,b,thickness) {
    const dir=new THREE.Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]);
    const m=piece(rail,material,(a[0]+b[0])*.5,(a[1]+b[1])*.5,(a[2]+b[2])*.5,
      thickness,dir.length(),thickness);
    m.quaternion.setFromUnitVectors(up,dir.normalize());
  }
  return {piece,beam};
}

function cover(parent,wood,tile,w,d,h,y) {
  // The roof kit runs its ridge down local Z. Align it with the facade.
  const {tileGeom,trimGeom}=getCurvedXieshanRoofGeometries(d,w,h);
  for (const [geo,material] of [[tileGeom,tile],[trimGeom,wood]]) {
    const obj=new THREE.Mesh(geo,material);
    obj.rotation.y=Math.PI*.5;
    obj.position.y=y;
    obj.receiveShadow=obj.castShadow=true;
    parent.add(obj);
  }
}

export function timberLookout(parent,x,z,y,km,wm) {
  const g=new THREE.Group();
  g.name='riverside-timber-pavilion';
  g.position.set(x,y,z);
  parent.add(g);
  const {piece,beam}=frame(g);
  const dark=km.cypressDark,timber=km.cedarWarm,aged=wm.palisadeWood;
  // Continuous corner posts rise through the floor into the eave plates.
  for (const s of [-1,1])for(const t of [-1,1]) {
    const a=s*1.33,b=t*1.33;
    piece(rail,km.ashlarDark,a,.205,b,.53,.40,.53);
    piece(post,km.bluestone,a,.466,b,.226,.175,.226);
    piece(post,dark,a,4.103,b,.153,7.49,.153);
    for(const h of [.61,2.83,4.93,5.55,7.35])piece(post,timber,a,h,b,.16,.101,.16);
    piece(rail,dark,a,7.553,b,.334,.152,.334);
    piece(rail,timber,a,7.69,b,.411,.14,.411);
  }
  piece(rail,timber,0,5.35,0,3.61,.24,3.61);
  for(const s of [-1,1]) {
    for(const alongX of [true,false]) {
      const at=(u,h,v)=>alongX?[u,h,v*s]:[v*s,h,u];
      const bar=(mat,u,h,v,w,height,depth)=>piece(rail,mat,...at(u,h,v),
        alongX?w:depth,height,alongX?depth:w);
      for (const direction of [-1,1]){
        const offset=direction>0?.05:-.055;
        beam(aged,at(direction*1.31,.82,1.33+offset),at(-direction*1.31,4.91,1.33+offset),.111);
        beam(timber,at(direction*1.33,4.172,1.33),at(direction*.48,5.085,1.33),.132);
        beam(timber,at(direction*1.33,6.995,1.33),at(direction*.75,7.566,1.33),.084);
      }
      bar(dark,0,2.83,1.33,3.08,.139,.136);
      bar(dark,0,5.132,1.33,3.86,.21,.218);
      bar(dark,0,5.331,1.804,3.67,.186,.106);
      for (let i=-5;i<=5;i++){
        bar(timber,i*.284,5.129,1.714,.095,.158,.59);
        bar(aged,i*.294,5.889,1.64,.282,.68,.066);
      }
      for(const i of [-1,0,1])bar(timber,1.631*i,5.936,1.64,.129,.976,.132);
      for(const h of [5.61,6.24])bar(dark,0,h,1.648,3.476,.112,.148);
      bar(timber,0,6.317,1.648,3.518,.048,.152);
      bar(dark,0,7.532,1.33,3.73,.178,.171);
      bar(timber,0,7.78,1.758,4.31,.172,.165);
    }
  }
  piece(rail,dark,0,7.799,0,4.17,.169,4.17);
  addDougongBracketRow(g,{width:2.67,depth:2.67,y:7.473,countX:3,countZ:3,scale:.52,mat:timber});
  cover(g,dark,km.greyTile,4.81,4.81,1.28,7.732);
  return g;
}

export function gateGallery(parent,z,km) {
  const g=new THREE.Group();
  g.position.z=z;
  parent.add(g);
  const {piece,beam}=frame(g);
  for (const sign of [-1,1]) {
    for(const x of [-4.28,-2.56,2.56,4.28]){
      piece(post,km.vermilion,x,5.91,sign*1.122,.126,2.17,.126);
      beam(km.cedarWarm,[x,6.433,sign*1.122],[x-Math.sign(x)*.48,6.878,sign*1.122],.129);
    }
    for(const h of [5.72,6.87])piece(rail,km.cypressDark,0,h,sign*1.18,9.89,.169,.171);
    piece(rail,km.cedarWarm,0,7.163,sign*1.56,10.24,.174,.179);
    for(const x of [-6.8,6.8]){
      piece(rail,km.cypressDark,x,3.943,sign*1.617,4.68,.21,.22);
      piece(rail,km.cedarWarm,x,5.13,sign*1.617,3.57,.085,.131);
      piece(rail,km.cypressDark,x,6.823,sign*1.568,4.41,.221,.246);
      for(let i=-5;i<=5;i++)piece(rail,km.vermilion,x+.288*i,4.59,sign*1.617,.065,1,.062);
    }
  }
  piece(rail,km.cypressDark,0,7.141,0,9.41,.205,3.25);
  for(const x of [-6.8,6.8])piece(rail,km.cypressDark,x,6.905,0,4.41,.188,3.861);
  addDougongBracketRow(g,{width:8.56,depth:2.32,y:6.831,countX:6,countZ:3,scale:.63,mat:km.vermilion});
  cover(g,km.cypressDark,km.greyTile,10.08,4.33,1.29,7.091);
}

// Long stable. The kit's ridge follows local Z, but the six stalls run
// east to west. Match the pole heights to the actual concave tile profile.
export function stableHouse(parent,x,z,km,wm) {
  const g=new THREE.Group();
  g.name='six-stall-stable';
  g.position.set(x,0,z);
  parent.add(g);
  const {piece,beam}=frame(g);
  const wood=km.cedarWarm, dark=km.cypressDark;
  const w=24.35, d=6.5, h=1.46, eave=3.02;
  const cap=getCurvedXuanshanRoofGeometries(d,w,h);
  for (const [geo,mat] of [[cap.tileGeom,km.greyTile],[cap.trimGeom,dark],[cap.gableGeom,wood]]) {
    const roof=new THREE.Mesh(geo,mat);
    roof.rotation.y=Math.PI*.5;
    roof.position.y=eave;
    roof.castShadow=roof.receiveShadow=true;
    g.add(roof);
  }
  const rise=(u,v)=>{
    const t=Math.abs(v)/(d*.5+.18);
    const lift=h*.16*t**2.1*(Math.abs(u)/(w*.5+.34))**2.4;
    return eave+h*((1-t)**1.46+.15*t**5.2)-.03+lift;
  };
  piece(rail,km.bluestone,0,.12,0,23.6,.18,5.6);
  piece(rail,dark,0,rise(0,0)-.155,0,24.85,.226,.242);
  for(const sign of [-1,1]){
    for (const v of [1.28,2.5,3.31]){
      for(let i=-3;i<3;i++){
        const a=i*4.16,b=a+4.16;
        beam(dark,[a,rise(a,v)-.145,v*sign],[b,rise(b,v)-.145,v*sign],v>3?.168:.155);
      }
    }
    // Closely spaced common rafters under the overhang.
    for(let i=-26;i<=26;i++){
      const u=i*.472;
      beam(wood,[u,rise(u,2.5)-.061,sign*2.5],[u,rise(u,3.42)-.081,sign*3.48],.089);
    }
  }
  for(let k=-3;k<=3;k++){
    const u=k*3.6;
    piece(rail,wood,u,2.782,0,.238,.254,5.88);
    piece(rail,dark,u,3.567,0,.18,1.5,.203);
    piece(rail,wood,u,3.335,0,.192,.17,2.75);
    for(const side of [-1,1]){
      const v=side*2.4;
      piece(post,km.bluestone,u,.324,v,.225,.231,.225);
      piece(post,dark,u,1.663,v,.155,2.57,.155);
      piece(rail,wood,u,2.907,v,.42,.212,.44);
      piece(rail,dark,u,2.992,v,.61,.118,.494);
      piece(rail,wood,u,3.098,v,.92,.124,.663);
      beam(wood,[u,2.07,v],[u,2.76,v*.656],.114);
      for(const dir of [-1,1]) {
        beam(wood,[u,2.22,v],[u+dir*.804,2.91,v],.118);
      }
      beam(dark,[u,2.87,v*.83],[u,3.373,side*1.23],.132);
      for(const [a,b] of [[0,1.27],[1.27,2.5],[2.5,3.415]]){
        beam(wood,[u,rise(u,a)-.161,side*a],[u,rise(u,b)-.161,side*b],.128);
      }
    }
    // A slatted rear screen, open partitions and a clear service aisle.
    for(const y of [.557,.997,1.421])piece(rail,wood,u,y,-.559,.107,.126,3.46);
    piece(post,dark,u,.889,1.171,.088,1.36,.088);
    if(k===3)continue;
    const center=u+1.8;
    for (let j=0;j<14;j++)piece(rail,j%3?wood:dark,u+.25+j*.238,.895,2.39,.19,1.355,.087);
    for(const y of [.43,1.471,2.814])
      piece(rail,dark,center,y,2.321,3.6,.141,.115);
    // The lip is below the muzzle. Mangers have a hollow middle, feet
    // and a shallow mound of cut straw rather than a solid block.
    const trough=-1.634;
    piece(rail,dark,center,.506,trough,3.082,.086,.686);
    for(const side of [-1,1]){
      const board=piece(rail,wood,center,.672,trough+.374*side,3.082,.318,.064);
      board.rotation.x=side*.235;
      piece(rail,dark,center,.824,trough+.417*side,3.22,.061,.073);
      piece(rail,dark,center+side*1.508,.673,trough,.081,.336,.78);
      piece(rail,dark,center+side*1.187,.354,trough,.16,.29,.57);
    }
    piece(rail,wm.ropeBinding,center,.652,trough,2.94,.17,.64);
    if(k%3) {
      piece(hayMound,cutHay,center,.716,trough,1.44,.114,.324);
      piece(looseHay,cutHay,center,.719,trough,1,1,1);
    }
  }
}

const cutHay=new THREE.MeshStandardMaterial({color:0xb89454,roughness:1,side:THREE.DoubleSide});
const hayMound=new THREE.SphereGeometry(1,16,6,0,Math.PI*2,0,Math.PI*.55);
const looseHay=(()=>{
  const vertices=[];
  for(let i=0;i<338;i++){
    const a=i*2.39996,s=Math.sqrt((i+.5)/338);
    const x=1.362*s*Math.cos(a),z=.275*s*Math.sin(a);
    const y=.098*Math.sqrt(1-s*s),heading=19.38*i;
    const dx=.13*Math.cos(heading),dz=.083*Math.sin(heading);
    vertices.push(x+dx,y-.016,z+dz, x-dx,y+.035+.031*Math.cos(i),z-dz,x-.009,y+.011,z+.022);
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(new Float32Array(vertices.length/3*2),2));
  geo.computeVertexNormals();
  return geo;
})();
hayMound.userData.shared=looseHay.userData.shared=true;
