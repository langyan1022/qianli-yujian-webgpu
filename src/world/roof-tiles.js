import * as THREE from 'three/webgpu';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { TILE_PITCH, TILE_RUN } from './roof-carpentry.js';
import { xieshanProfile } from './xieshan-roof.js';

const PI=Math.PI;
const shade=0x383a37,cedar=0x8c5234,honey=0xc99455,red=0x763f2a;
const darkClay=0x394043,oldClay=0x606563;
const pan=[0x4c5657,0x485356,0x414e54,0x485151,0x525c60,0x58625e];
const up=new THREE.Vector3(0,1,0);

export function member(place,a,b,w,d,tint) {
  const start=new THREE.Vector3(...a),end=new THREE.Vector3(...b);
  const delta=end.clone().sub(start);
  const bar=new THREE.BoxGeometry(w,delta.length()+.017,d);
  bar.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up,delta.normalize()));
  place(bar,tint,...start.lerp(end,.5).toArray());
}

// Section the *tessellated* roof at a fixed horizontal spacing. Near the
// corners a course begins part way down the hip instead of fanning out.
function makeRows(p,side) {
  const rows=[];
  for(let i=side?0:4;i<=10;i++){
    const band=[];
    for(let j=0;j<=8;j++){
      const u=2*j/8-1;
      if(side){
        const [x,y,z]=p.sidePlane(1,p.mainStep(i),-u);
        band.push([-z,y,x]);
      }else band.push(p.endPlane(1,(i-4)/6,u));
    }
    rows.push(band);
  }
  return rows;
}

const lerp=(a,b,t)=>a.map((c,i)=>c+(b[i]-c)*t);
function atX(a,b,x) {return lerp(a,b,(x-a[0])/(b[0]-a[0]));}
function section(x,rows){
  const path=[];
  for(let i=0;i<rows.length;i++){
    const line=rows[i];
    if(x<line[0][0]||x>line.at(-1)[0])continue;
    if(!path.length&&i>0){
      const j=x<0?0:line.length-1;
      const hip=atX(rows[i-1][j],line[j],x);
      if(hip[2]<line[j][2]-.014)path.push(hip);
    }
    let j=1;
    while(line[j][0]<x)j++;
    path.push(atX(line[j-1],line[j],x));
  }
  return path;
}

function halfRound(path,n) {
  const pos=[],uv=[],indices=[];
  let length=.116*Math.sin(path[0][0]*37.3);
  for(let i=0;i<path.length;i++){
    const [x,y,z]=path[i];
    if(i)length+=Math.hypot(y-path[i-1][1],z-path[i-1][2]);
    for(let j=0;j<=n;j++){
      const a=j*PI/n;
      const u=-Math.cos(a),v=Math.sin(a);
      pos.push(x+.064*u,y+.067*v-.012,z);
      uv.push(j/n-2,length/TILE_RUN);
      if(i&&j){
        const k=i*(n+1)+j,q=k-n-1;
        indices.push(q-1,k-1,q,q,k-1,k);
      }
    }
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

function tileEnd(x,y,z,tint,place){
  place(new THREE.CylinderGeometry(.078,.074,.046,16,1,true).rotateX(PI/2),tint,x,y-.018,z+.068);
  place(new THREE.CircleGeometry(.078,16),oldClay,x,y-.018,z+.092);
  place(new THREE.CircleGeometry(.065,16),darkClay,x,y-.018,z+.094);
  // The raised petals slope toward a small boss around the centre.
  const petals=[],triangles=[];
  for(let k=0;k<8;k++){
    const pt=(a,r,h)=>petals.push(Math.cos(a*PI/4)*r,Math.sin(a*PI/4)*r,h);
    pt(k,.008,0);
    pt(k-.427,.034,.0005);
    pt(k,.057,.003);
    pt(k+.427,.034,.0005);
    pt(k,.031,.01);
    for(let j=0;j<4;j++)triangles.push(k*5+j,k*5+(j+1)%4,k*5+4);
  }
  const lotus=new THREE.BufferGeometry();
  lotus.setAttribute('position',new THREE.Float32BufferAttribute(petals,3));
  lotus.setAttribute('uv',new THREE.Float32BufferAttribute(petals.filter((_,k)=>k%3!==2),2));
  lotus.setIndex(triangles);
  lotus.computeVertexNormals();
  place(lotus,oldClay,x,y-.018,z+.096);
  place(new THREE.CircleGeometry(.015,8),0x89887b,x,y-.018,z+.099);
}

// Model the ribs, moulded end discs, pointed drip tiles and rafter tails
// only on the near instanced insert. The distant roof stays continuous.
export function tiledSlope(p,rows,place,plain=false){
  const extent=rows.at(-1).at(-1)[0];
  const num=Math.floor((extent-.041)/TILE_PITCH);
  for(let i=-num;i<num;i++){
    const x=(i+.5)*TILE_PITCH;
    const path=section(x,rows);
    const edge=path.at(-1);
    const [,y,z]=edge;
    path.push([x,y-.004,z+(plain?.038:.066)]);
    const tint=pan[(i+num)*17%pan.length];
    place(halfRound(path,plain?4:6),tint,0,0,0);
    if(plain){
      place(new THREE.CylinderGeometry(.075,.073,.032,10,1,true).rotateX(PI/2),tint,x,y-.012,z+.043);
      place(new THREE.CircleGeometry(.075,10),oldClay,x,y-.012,z+.059);
      place(new THREE.CircleGeometry(.058,10),darkClay,x,y-.012,z+.061);
    }else tileEnd(x,y,z,tint,place);
    if(i<num-1){
      const point=new THREE.Shape();
      point.moveTo(-.072,.021);
      point.lineTo(-.058,-.043);
      point.lineTo(0,-.114);
      point.lineTo(.058,-.043);
      point.lineTo(.072,.021);
      place(new THREE.ShapeGeometry(point),i%2?0x495458:0x434e53,x+TILE_PITCH/2,y-.008,z+.046);
    }
    if((i+num)%2===0){
      const rear=plain?[x,p.low(.668,x/p.half)[1]-.027,z*.668]:[x*.677,.014,z*.677];
      member(place,rear,[x,y-p.thick-.048,z-.085],.115,.108,i%4?cedar:red);
      place(new THREE.BoxGeometry(.112,.086,.046),honey,x,y-p.thick-.054,z-.067);
    }
  }
  const rim=rows.at(-1);
  for(let i=1;i<rim.length;i++){
    const pt=(j,lower)=>[rim[j][0],rim[j][1]-p.thick+lower,rim[j][2]-.04];
    member(place,pt(i-1,.044),pt(i,.044),.114,.103,cedar);
    member(place,pt(i-1,-.002),pt(i,-.002),.026,.116,honey);
    member(place,pt(i-1,p.thick-.053),pt(i,.129),.091,.122,shade);
  }
}

function gable(p,place) {
  const depth=p.r;
  const foot=p.endPlane(1,0,0)[1], top=p.sidePlane(1,0,1)[1];
  const reach=p.w*p.spring;
  for(let i=-12;i<=12;i++){
    const f=i/13.32, x=f*reach;
    const y=p.sidePlane(Math.sign(f)||1,p.spring*Math.abs(f),1)[1];
    const h=y-foot-.037;
    if(h>.01)place(new THREE.BoxGeometry(.143,h,.043),i%2?cedar:0x985839,x,foot+h*.5,depth+.013);
  }
  for(const [y,h,w,tint] of [[.1,.124,1,red],[.154,.021,.968,honey],[.012,.06,1.04,shade]]){
    place(new THREE.BoxGeometry(2*reach*w,h,.123),tint,0,foot+y,depth+.048);
  }
  for(const s of [-1,1]){
    function at(i,dy,z){
      const [x,y]=p.sidePlane(s,p.mainStep(i),1);
      return [x,y+dy,depth+z];
    }
    for(let i=1;i<=4;i++){
      member(place,at(i-1,-.037,.083),at(i,-.037,.083),.146,.095,red);
      member(place,at(i-1,-.094,.136),at(i,-.094,.136),.022,.014,honey);
    }
    member(place,[0,foot+.167,depth+.115],[s*reach*.459,foot+.504,depth+.115],.084,.062,red);
    member(place,[s*.613,foot+.159,depth+.106],[s*.613,foot+.837,depth+.106],.099,.061,red);
  }
  const pendant=new THREE.Shape();
  const profile=[[0,0],[.135,-.073],[.103,-.25],[.277,-.39],[.219,-.542],[.095,-.465],[.182,-.686],[0,-.93]];
  const sym=profile.concat(profile.slice(1,-1).reverse().map(([x,y])=>[-x,y]));
  sym.forEach(([x,y],i)=>pendant[i?'lineTo':'moveTo'](x,y));
  const eye=new THREE.Path();
  eye.absarc(0,-.301,.063,0,2*PI);
  pendant.holes.push(eye);
  const cut=new THREE.ExtrudeGeometry(pendant,{depth:.055,bevelThickness:.01,bevelSize:.009,bevelSegments:2,curveSegments:8});
  place(mergeVertices(cut),0xb67a3c,0,top-.01,depth+.147);
  place(new THREE.TorusGeometry(.082,.012,4,16),honey,0,top-.311,depth+.212);
  place(mergeVertices(new THREE.OctahedronGeometry(.065,0)),0x496a5a,0,top-.671,depth+.224);
}

export function pavilionTiles(part,width=10.8,depth=9.6,rise=2.5){
  const p=xieshanProfile(width,depth,rise);
  // Every part is authored facing +Z and copied to its opposite elevation.
  const half=part((_,place)=>{
    gable(p,place);
    tiledSlope(p,makeRows(p,false),place);
  });
  const long=part((_,place)=>tiledSlope(p,makeRows(p,true),place));
  const roof=part((_,place)=>{
    place(half.clone(),0,0,0,0);
    place(half,0,0,0,0,0,PI);
    place(long.clone(),0,0,0,0,0,PI/2);
    place(long,0,0,0,0,0,-PI/2);
  });
  return roof;
}
