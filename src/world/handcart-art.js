import * as THREE from 'three/webgpu';
import {carve, cedar, bark, dark, brass, paintedWood, solid} from './river-craft.js';

const {cos,sin,PI}=Math;
const TAU=2*PI;
const iron=0x403932,rattan=0xbf8c4f,rope=0xc4a166,straw=0xac7d45,chestnut=0x9c5934;
export const rimRadius=.416,footprint=1.392,gripHeight=.519,gripBack=1.032,gripWidth=.296;
const deck=.147;

// The ring, felloe, hub, tenons and spoke wedges all rotate about the axle.
// The two platforms straddle the single wheel, leaving its crown exposed.
function wheel(){
  return carve(({span,put,block})=>{
    function ring(r,w,tint,x=0,steps=42){
      put(new THREE.TorusGeometry(r,w,7,steps),tint,x,0,0,0,PI/2);
    }
    ring(rimRadius-.016,.016,iron);
    ring(.376,.031,bark);
    for(const side of [-1,1]){
      ring(.388,.009,iron,.021*side);
      ring(.369,.009,cedar,.024*side);
    }
    for(let i=0;i<14;i++){
      const a=TAU*i/14,y=cos(a),z=sin(a);
      block(.032,.332,.031,i%3===0?chestnut:cedar,0,y*.209,z*.209,.005,a);
      span([-.031,.378*y,.378*z],[.031,.378*y,.378*z],.009,.009,brass,6);
    }
    span([-.106,0,0],[.106,0,0],.071,.071,cedar,14);
    for(const s of [-1,1]){
      ring(.069,.008,iron,s*.063,14);
      ring(.062,.011,dark,s*.102,14);
    }
  });
}

function frame({span,block,box,put}){
  span([-.528,0,0],[.528,0,0],.033,.033,iron,10);
  for(const s of [-1,1]){
    const x=s*gripWidth;
    const hue=s<0?chestnut:cedar;
    // The hand holds the narrow, transverse end of each ash shaft.
    span([x,gripHeight,-gripBack+.08],[s*.16,.075,-.432],.041,.035,hue,9);
    span([x,gripHeight,-gripBack],[x,gripHeight,-gripBack+.09],.034,.038,hue,9);
    span([x-.104,gripHeight,-gripBack],[x+.104,gripHeight,-gripBack],.024,.024,hue,12);
    for(const h of [-1,1]){
      const edge=x+h*.094;
      span([edge-.009,gripHeight,-gripBack],[edge+.009,gripHeight,-gripBack],.027,.027,brass,9);
    }
    for(let k=0;k<10;k++){
      put(new THREE.TorusGeometry(.024,.0038,4,9),k%2?rope:straw,x+(k-4.5)*.009,gripHeight,-gripBack,0,PI/2);
    }
    block(.087,.088,1.071,hue,s*.161,.058,.009,.012);
    block(.071,.06,1.02,bark,s*.445,.075,.009,.01);
    block(.095,.14,.166,dark,s*.161,.015,0,.013);
    for(const z of [-.421,.423]){
      block(.415,.044,.048,cedar,s*.301,.068,z,.007);
      span([s*.418,.071,z],[s*.296,0,0],.045,.048,bark);
      span([s*.422,.076,z],[s*.455,.295,z],.017,.021,hue,7);
    }
    for(let n=0;n<4;n++){
      block(.095,.044,.945,[bark,cedar,hue,cedar][n],s*(.154+n*.1),deck-.022,0,.005);
    }
    block(.033,.041,.957,hue,s*.481,.215,0,.007);
    for(const z of [-.43,.43]){
      span([s*.43,.095,z],[s*.303,-.242,z*.768],.021,.03,bark,7);
    }
    box(.068,.059,.088,bark,s*.483,0,0);
    span([s*.495,-.062,-.008],[s*.495,.062,.008],.012,.012,brass,7);
  }
  for(const z of [-.491,.491])block(.98,.052,.054,bark,0,.089,z,.009);
  // A rounded wooden fender and the two straps keep cloth clear of the rim.
  for(let i=0;i<19;i++){
    const a=PI*(i-9)/20;
    box(.162,.024,.079,i%3===0?chestnut:cedar,0,cos(a)*.468,sin(a)*.468,a);
  }
  for(const side of [-1,1]){
    put(new THREE.TorusGeometry(.481,.01,5,26,PI),bark,side*.071,0,0,0,PI/2);
    for(const s of [-1,1]){
      span([side*.079,.336,s*.324],[side*.169,.129,s*.329],.028,.041,bark);
    }
  }
}

export function hamper({turn,put,span,strand},x,z,y=deck){
  turn([[.011,0],[.125,0],[.17,.19],[.161,.193],[.152,.164],[0,.149]],0x8f5d31,x,y,z,16);
  for(let i=0;i<14;i++){
    const a=i*TAU/14;
    span([x+.126*sin(a),y,z+.126*cos(a)],[x+.17*sin(a),y+.225,z+.17*cos(a)],.006,.004,rope,5);
  }
  for(let j=0;j<8;j++){
    const h=.014+j*.025;
    const line=[];
    for(let n=0;n<=28;n++){
      const a=TAU*n/28;
      const r=.131+h*.212+.005*cos(a*7+j*PI);
      line.push([x+r*sin(a),y+h,z+r*cos(a)]);
    }
    strand(line,.012,j%3?rattan:straw,4,36);
  }
  put(new THREE.TorusGeometry(.173,.013,6,20),rope,x,y+.208,z,PI/2);
}

export function produce(kit,x,z,green,baseY=deck){
  const {oval,span}=kit;
  hamper(kit,x,z,baseY);
  for(let i=0;i<13;i++){
    const a=i*2.4,r=.13*Math.sqrt(i/12),size=.039+.006*sin(i+z);
    const X=x+sin(a)*r,Y=baseY+.276-.077*i/12,Z=z+cos(a)*r;
    const tint=green?[0x687935,0x627c44,0x928c37,0xa9a351]:[0xd5742a,0xc5491e,0xde802c,0xe29939];
    oval(size,size*(green?1.16:.85),size,tint[i%4],X,Y,Z,a*.5,7);
    oval(.015,.006,.014,0x52602d,X,Y+size*.88,Z,.3,5);
    if(i%2===0)span([X,Y+size*.86,Z],[X+.006,Y+size*1.24,Z],.002,.004,dark,4);
  }
}

function jug({turn,put,strand,post},x,z,red){
  const y=deck;
  turn([[0,0],[.095,0],[.117,.018],[.147,.154],[.152,.235],[.14,.294],[.108,.333],
    [.064,.356],[.061,.399],[.07,.414],[0,.414]],red?0x753122:0x453934,x,y,z,20);
  turn([[0,.429],[.072,.424],[.086,.369],[.068,.38]],red?0xb16e35:0xa8391c,x,y,z,12);
  post(.046,.012,0x94341f,x,y+.43,z);
  for(const [r,h] of [[.152,.212],[.122,.073],[.074,.4]]){
    put(new THREE.TorusGeometry(r,.009,5,18),rope,x,y+h,z,PI/2);
  }
  for(let i=0;i<6;i++){
    const a=TAU*i/6;
    strand([[.113,.048],[.135,.111],[.156,.234],[.136,.31],[.094,.357],[.071,.377]]
      .map(([r,h])=>[x+r*cos(a),y+h,z+r*sin(a)]),.006,straw,4,9);
  }
}

function bolts({block,span,strand},x,idx){
  const cloth=[0x436576,0x9d4836,0xd2b182,0x868054,0x51655e,0xc69a68];
  for(let j=0;j<4;j++){
    const shade=cloth[(idx*2+j)%cloth.length];
    const y=deck+.052+j*.093;
    const ox=x+.006*cos(idx+j);
    block(.304,.096,.632,shade,ox,y,.009*j,.023);
    span([ox-.142,y+.004,.315+.009*j],[ox+.142,y+.004,.315+.009*j],.047,.047,shade,12);
    block(.309,.005,.602,0xe2c69a,ox,y+.015,.02+.009*j,.001);
  }
  for(const s of [-1,1]){
    for(const dz of [-.006,.006]){
      const p=[[-.159,-.01],[-.16,.357],[-.13,.384],[.13,.384],[.16,.357],[.161,-.01]];
      strand(p.map(([a,b])=>[x+a,deck+b,.209*s+dz]),.006,straw,5,15);
    }
  }
}

function cargo(kit,kind){
  for(let n=0;n<2;n++){
    const x=n ? .293 : -.293;
    if(kind===2)bolts(kit,x,n);
    else for(const z of [-.217,.217]){
      if(kind===1)jug(kit,x,z,x*z>0);
      else produce(kit,x,z,x*z>0);
    }
  }
}

export function barrowKit(){
  const wheelPart=wheel(),wood=paintedWood();
  const bodies=new Map();
  return (parent,kind)=>{
    if(!bodies.has(kind)){
      bodies.set(kind,carve(kit=>{frame(kit);cargo(kit,kind);}));
    }
    const chassis=solid(parent,['market-fruit','wine-jars','silk-bolts'][kind],bodies.get(kind),wood);
    const rolling=solid(parent,'ash-wheel-and-iron-tyre',wheelPart,wood);
    return {chassis,rolling};
  };
}
