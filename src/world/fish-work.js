import * as THREE from 'three/webgpu';
import {ink,gum,cedar,brass,oak,signs,PI,METAL,STRAW,CLOTH} from './landmark-joinery.js';
import {rope} from './quay-frame.js';

const {sin,cos}=Math;
const hoop=new THREE.TorusGeometry(1,.061,5,26);
const tea=0x674525, flax=0xc29c66, straw=0xad7737;
const spindle=new THREE.CylinderGeometry(.91,1,1,8);
const body=new THREE.SphereGeometry(1,9,6);
const tail=new THREE.ConeGeometry(1,1,5);
const flat=new THREE.CylinderGeometry(1,1,1,18);
const jar=new THREE.LatheGeometry([[0,0],[.164,0],[.205,.117],[.232,.304],[.222,.393],
  [.147,.461],[.126,.478],[.126,.508],[.149,.532],[.099,.532],[.099,.494]]
  .map(([r,h])=>new THREE.Vector2(r,h)),15);
const bowl=new THREE.LatheGeometry([[0,0],[.056,0],[.093,.028],[.147,.09],
  [.153,.108],[.132,.108],[.081,.04],[0,.033]].map(([r,h])=>new THREE.Vector2(r,h)),14);

// The split cane ribs run over the mouth of the trap. The two rings at
// that end are smaller, with a second cone pointing back into the basket.
export function creel(m,x,z){
  const r=.232;
  const rings=[[.022,.73],[.094,.955],[.291,1],[.444,.776],[.527,.455],[.41,.23]];
  for(const [h,s] of rings)m.part(hoop,tea,x,h,z,r*s,r*s,r*s,PI/2);
  for(let i=0;i<26;i++){
    const a=2*PI*i/26;
    const path=rings.map(([h,s])=>[x+r*s*cos(a),h,z+r*s*sin(a)]);
    for(let j=1;j<path.length;j++){
      m.strut(path[j-1],path[j],.028,.012,i%2?straw:flax);
    }
  }
  for(let i=0;i<6;i++){
    const t=PI*i/6;
    m.strut([x+r*.688*cos(t),.017,z+r*.688*sin(t)],
      [x-r*.688*cos(t),.017,z-r*.688*sin(t)],.036,.019,tea);
  }
}
export function crock(m,x,z,size,tone=0x515b4a,sealed=true){
  m.part(jar,tone,x,0,z,size,size,size,0,0,0,METAL);
  m.part(flat,ink,x,.472*size,z,.104*size,.011,.104*size);
  if(sealed){
    m.part(flat,0x813b22,x,.536*size,z,.163*size,.048,.163*size,0,0,0,CLOTH);
    m.part(hoop,flax,x,.503*size,z,.142*size,.142*size,.142*size,PI/2);
  }
  m.solid(x,0,z,.42*size,.53*size,.42*size,'crock');
}

function basket(m,x,y,z,r){
  m.part(flat,0xb88b4e,x,y+.026,z,r,.051,r,0,0,0,STRAW);
  for(let i=0;i<3;i++)m.part(hoop,i%2?flax:tea,x,y+.03+.031*i,z,r+i*.011,r+i*.011,r*.778,PI/2);
}

// A split tail and dark spine distinguish the catch even when seen
// edge-on hanging from the bamboo crosspiece.
function catchFish(m,x,y,z,len,turn,hanging,i){
  const dark=[0x374c49,0x3c5259,0x434130][i%3];
  const flank=[0xb0aaa0,0xa5a796,0xaca37e][i%3];
  const spin=hanging?0:PI/2;
  if(hanging){
    m.part(body,flank,x,y,z,.131*len,.371*len,.081*len,0,turn);
    m.part(body,dark,x+.087*len,y+.018*len,z,.058*len,.321*len,.068*len,0,turn);
    for(const s of signs){
      m.part(tail,dark,x+s*.046*len,y-.419*len,z,.089*len,.236*len,.047*len,0,turn,-s*.46);
      m.part(body,ink,x-.032*len,y+.227*len,z+s*.063*len,.019*len,.019*len,.019*len);
    }
  }else{
    const px=x+cos(turn)*.083*len;
    m.part(body,flank,x,y,z,.122*len,.38*len,.066*len,spin,0,-turn);
    m.part(body,dark,px,y+.007,z-sin(turn)*.083*len,.053*len,.322*len,.054*len,spin,0,-turn);
    m.part(tail,dark,x-sin(turn)*.435*len,y,z-cos(turn)*.435*len,.139*len,.221*len,.044*len,spin,0,-turn);
  }
}

export const netHeight=1.898,seineWidth=2.044,dryingHeight=1.736;
// A worker follows the very same slack edge used to draw the net.
export function netCord(t,w,salt){
  const slack=sin(PI*t);
  return [(t-.5)*seineWidth,netHeight-.093-.157*slack-w*(.938+.14*slack),
    .053*sin(13*t+w+salt)+.135*sin(w*PI)];
}

function dryNet(m,x,z,salt){
  const n=17,rows=9;
  const knot=(i,j)=>{
    const [u,y,v]=netCord(i/n,j/rows,salt);
    return [x+u,y,z+v];
  };
  for(let j=0;j<rows;j++){
    for(let i=0;i<n;i++){
      m.strut(knot(i,j),knot(i+1,j+1),.011,.011,0x826849);
      m.strut(knot(i,j+1),knot(i+1,j),.011,.011,0xb19a70);
    }
  }
  for(let i=0;i<n;i++){
    if(i%3===1){
      m.part(body,0x977046,...knot(i,0),.041,.041,.072);
      m.part(body,0x453e33,...knot(i,rows),.026,.039,.031);
    }
    for(const j of [0,rows])rope(m,knot(i,j),knot(i+1,j),.019);
  }
  for(const j of [0,n]){
    const a=knot(j,0);
    rope(m,a,[a[0],netHeight+.027,z],.021);
  }
}

function drying(m,x,z,net,salt){
  const h=net?netHeight:dryingHeight;
  for(const s of signs){
    m.part(spindle,0x846734,x+s*1.048,.5*h,z,.044,h+.095,.044);
    for(let i=0;i<2;i++)m.part(hoop,flax,x+s*1.048,h-.063+i*.028,z,.057,.057,.096,PI/2);
    m.box(gum,x+s*1.048,.052,z,.113,.102,.516);
  }
  m.box(oak,x,h,z,2.343,.071,.073);
  m.solid(x,0,z,2.217,h,.324,'rack');
  if(net)dryNet(m,x,z,salt);
  else for(let j=0;j<9;j++){
    const u=x-.872+j*.218,drop=.181+.08*sin(j*4);
    const len=.528+.148*cos(j*2);
    rope(m,[u,h+.02,z],[u,h-drop,z],.011);
    catchFish(m,u,h-drop-len*.326,z,len,.64*sin(j*3.49),true,j);
  }
}

export function catchTray(m,x,y,z,r=.331){
  basket(m,x,y,z,r);
  for(let i=0;i<4;i++){
    catchFish(m,x+(i-1.5)*r*.351,y+.086+(i%2)*.012,z+r*.096*sin(i*3),r*(1.323+.126*sin(i)),.29*sin(i*2),false,i);
  }
}

export const workZ=3.546;
export const workingSide=design=>design%2===0?-1:1;
export function fishWork(m,design){
  const s=workingSide(design);
  const x=s*2.38,z=workZ;
  const table=design%3===2;
  if(table){
    trestle(m,x,z,1.741,.728,.744);
    catchTray(m,x+s*.372,.744,z);
    basket(m,x-s*.419,.744,z,.284);
  }else drying(m,x,z,design%3===0,design);
  creel(m,-x-.335,z-.104);
  m.solid(-x-.335,0,z-.104,.458,.509,.446,'basket');
  if(design%3!==0)crock(m,-x+.399,z,.993+.192*(design%2),0x575143,design%2===1);
  else{
    for(let j=0;j<6;j++){
      const a=.149+.026*j;
      m.part(hoop,tea,-x+.387,.016+j*.005,z,a,a,.263,PI/2);
    }
  }
}

function trestle(m,x,z,w,d,h){
  m.box(0x65422c,x,h-.056,z,w,.112,d);
  for(const side of signs){
    m.box(gum,x,h-.147,z+side*(d/2-.089),w-.088,.086,.078);
    for(const s of signs)m.box(0x543426,x+s*(w/2-.123),h*.461,z+side*(d/2-.122),.103,h*.917,.103);
  }
  m.solid(x,0,z,w,h,d,'table');
}

export function interior(m,design){
  const s=workingSide(design),blue=[0x40515c,0x3d5c50,0x6c4336][design%3];
  const x=-s*2.47;
  // Reed pallet, rolled quilt and pillow. Keep both centre lines open.
  trestle(m,x,-1.062,1.446,2.361,.366);
  m.box(0xb7965b,x,.411,-1.062,1.388,.093,2.27,STRAW);
  m.box(blue,x,.531,-.35,1.263,.139,.683,CLOTH);
  m.box(blue,x+.042,.629,-.391,1.249,.083,.552,CLOTH);
  m.box(0xb9ad91,x,.522,-1.892,.735,.147,.319,CLOTH);
  for(const side of signs)m.box(0xbf9758,x+side*.441,.675,-.391,.027,.011,.557,CLOTH);
  // Side cupboard and stacked soup bowls.
  const t=s*2.65;
  trestle(m,t,-1.53,1.228,1.443,.829);
  for(const a of signs){
    m.box(gum,t,.416,-1.53+a*.611,1.109,.761,.082);
    m.box(cedar,t-s*.509,.43,-1.53+a*.271,.078,.67,.513);
    m.part(body,brass,t-s*.563,.521,-1.53+a*.063,.04,.04,.04,0,0,0,METAL);
  }
  for(let j=0;j<3;j++)m.part(bowl,0xb3b49c,t,.842+j*.047,-1.261,.981,1,.981);
  m.part(jar,0x66513c,t,.841,-1.814,.883,.956,.883,0,0,0,METAL);
  trestle(m,s*2.6,.733,1.227,.938,.722);
  for(const side of signs){
    const u=s*2.614+side*.305;
    m.part(bowl,0x7c9d8d,u,.733,.758,.854,.818,.854);
    m.part(flat,0x543424,u,.801,.758,.088,.012,.088);
  }
  trestle(m,s*2.433,1.501,.669,.384,.368);
  crock(m,x,1.801,1.4,design%2?0x504031:0x405453);
  crock(m,x-s*.537,1.661,.817,0x87583f,false);
}
