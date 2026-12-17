import * as THREE from 'three/webgpu';
import {carve,brass,bark,cedar,dark} from './river-craft.js';
import {hamper,produce} from './handcart-art.js';
import {pottery,teaPot} from './shop-wares.js';
import {plank} from './market-trestle.js';

const {sin,cos,PI}=Math;
const porcelain=0xc0c6ab,clay=0x874329,willow=0xa77940,straw=0xc49255,leaf=0x618036;
const palette=[0x8a4032,0xe2cd9c,0x3e6667,0x818547,0xb38b55];

function bun({oval,post,span},x,y,z){
  oval(.059,.04,.059,0xe9dbb7,x,y+.041,z,0,11);
  for(let i=0;i<7;i++){
    const a=i*2*PI/7,b=a+.316;
    span([x+sin(a)*.037,y+.063,z+cos(a)*.037],[x+sin(b)*.012,y+.081,z+cos(b)*.012],
      .009,.012,i%2?0xe5dbbd:0xf3e6c3,6);
  }
  post(.009,.005,0xc39053,x,y+.081,z,9);
}

function dimSum(kit){
  const {post,turn,put,box}=kit;
  for(const s of [-1,1]){
    const x=s*.638,z=.003;
    const n=s===1?1:2;
    post(.257,.084,dark,x,plank+.043,z,24);
    for(let i=0;i<n;i++){
      const y=plank+.084+i*.113;
      turn([[0,0],[.274,0],[.274,.112],[.261,.111],[.259,.019],[0,.019]],
        i%2===0?willow:straw,x,y,z,24);
      for(const h of [.018,.094])put(new THREE.TorusGeometry(.274,.006,5,24),0x75442a,x,y+h,z,PI/2);
      box(.038,.106,.008,0xe1c897,x,y+.06,z+.276);
    }
    const top=plank+.084+n*.113;
    if(s===1){
      post(.257,.012,straw,x,top-.059,z,24);
      bun(kit,x,top-.05,z);
      for(let i=0;i<7;i++){
        const a=i*2*PI/7;
        bun(kit,x+.162*sin(a),top-.05,z+.162*cos(a));
      }
    }else{
      post(.276,.097,willow,x,top+.051,z,24,.283);
      post(.255,.023,straw,x,top+.101,z,24,.26);
      for(const h of [-1,1])box(.024,.072,.035,bark,x+h*.069,top+.131,z);
      box(.196,.023,.033,bark,x,top+.167,z);
    }
  }
  box(.346,.027,.256,cedar,0,plank+.014,.149);
  for(const x of [-.079,.079])bun(kit,x,plank+.027,.153);
}

function greenTop({panel},x,y,z,angle,l,width,k){
  const f=(u,v)=>{
    const a=angle+.217*v;
    const r=l*(.117*v+.582*v*v),b=(u-.5)*width*sin(PI*v)**.672;
    return [x+r*sin(a)+b*cos(a),y+l*(1.435*v-.693*v*v)+l*(u-.5)**2*.154*v,z+r*cos(a)-b*sin(a)];
  };
  panel(4,6,f,[0x47752b,leaf,0x749133][k%3],(u,v,i,j,c)=>c.multiplyScalar(i===2?1.373:.816+.158*v));
}

function radish(kit,x,y,z,k){
  const {oval,strand}=kit;
  const t=PI*.28*sin(k*4.117);
  oval(.035,.091,.036,k%3===1?0xc5844d:0xe0d5b0,x,y,z,t,8);
  const a=x-.066*sin(t),b=y+.075*cos(t);
  strand([[a,b,z],[a+.01,b+.044,z-.01],[a-.021,b+.111,z-.029]],.009,leaf,5,4);
  for(let j=0;j<3;j++)greenTop(kit,a,b+.026,z,k+j*2.14,.179+j*.03,.088,k+j);
}

function vegetableStand(kit){
  for(const s of [-1,1]){
    const x=s*.749;
    hamper(kit,x,-.118,plank);
    for(let i=0;i<7;i++)radish(kit,x+.094*cos(i*2.427),plank+.213+.025*(i%2),-.118+.098*sin(i*2.427),i);
    hamper(kit,x,.226,plank);
    for(let i=0;i<11;i++){
      const a=i*2.4,r=.135*Math.sqrt(i/11);
      kit.oval(.046,.052,.042,i%2?0x51354c:0x3e293c,x+sin(a)*r,plank+.279-.008*i,.226+cos(a)*r,.286*sin(i),8);
    }
    for(let i=0;i<4;i++){
      const j=i%2;
      kit.oval(.106,.096,.104,0x748b45,s*(.202+.165*j),plank+.096,.023+.16*(i>>1),.167,9);
      for(let k=0;k<6;k++){
        greenTop(kit,s*(.202+.165*j),plank+.014,.023+.16*(i>>1),k*1.047,.208,.154,k);
      }
    }
  }
}

function teaStand(kit){
  for(const s of [-1,1]){
    const x=.651*s;
    kit.block(.838,.024,.562,0x6e3523,x,plank+.012,.023,.009);
    teaPot(kit,x,plank+.026,-.088,1.284,s>0?clay:0x689380);
    for(let k=-1;k<=1;k++){
      const a=x+.22*k;
      pottery(kit,'bowl',a,plank+.025,.189,.676,porcelain,{n:16});
      kit.post(.076,.004,0x854d24,a,plank+.084,.189,14);
    }
  }
  pottery(kit,'tea',0,plank,.112,1.18,0x3a5749,{cap:true});
}
function roundFan(kit,x,y,z,k,scale,stem){
  const {put,span,oval}=kit;
  const radius=.149*scale;
  span([x,y-(stem?.357:.217)*scale,z],[x,y-.081*scale,z],.009,.008,bark,9);
  span([x,y-.192*scale,z],[x,y-.135*scale,z],.012,.012,brass,10);
  if(stem){
    span([x,y-.456*scale,z],[x,y-.354*scale,z],.007,.006,bark,5);
    span([x,y-.525*scale,z],[x,y-.456*scale,z],.024,.011,0x982e21,8);
  }
  put(new THREE.CircleGeometry(radius,27),palette[k%5],x,y,z);
  put(new THREE.TorusGeometry(radius,.006*scale,5,28),willow,x,y,z);
  const a=k%2?1:-1;
  function at(u,v){return [x+radius*a*u,y+v*radius,z+.003];}
  span(at(-.61,-.74),at(-.254,-.223),.006,.008,dark);
  span(at(-.254,-.223),at(.41,.17),.005,.006,dark);
  span(at(-.254,-.223),at(-.311,.481),.004,.005,dark);
  for(const [u,v] of [[-.29,.461],[-.212,.256],[.41,.178],[.194,.236],[.117,-.064]]){
    for(let i=0;i<5;i++){
      const pt=at(u+.068*sin(i*1.257),v+.069*cos(i*1.257));
      oval(.008*scale,.01*scale,.004,i%3?0xeec5a7:0xb44629,...pt,-i*1.257,6);
    }
  }
}

function fans(kit){
  for(const s of [-1,1]){
    kit.block(.74,.097,.362,cedar,s*.599,plank+.048,.017,.012);
    for(let k=-1;k<=1;k++){
      roundFan(kit,s*.599+k*.241,plank+.316+.036*k,.086*Math.abs(k),s+k+2,.927,false);
    }
  }
  for(let i=0;i<4;i++){
    const a=i*.023,b=plank+.029+i*.052;
    kit.span([.052,b,.074],[.411,b,.087+a],.025,.026,i%2?0x9d3a2c:straw,10);
    kit.span([.019,b,.074],[.44,b,.089+a],.012,.012,bark,9);
  }
}

export function streetGoods(kind){
  return carve(kit=>{
    if(kind==='fruit'){
      for(const s of [-1,1])for(let i=0;i<2;i++){
        produce(kit,s*(.428+i*.364),-.173,i===0,plank);
        produce(kit,s*(.49+i*.365),.189,i===1,plank);
      }
    }else if(kind==='bao')dimSum(kit);
    else if(kind==='greens')vegetableStand(kit);
    else if(kind==='paper')fans(kit);
    else teaStand(kit);
  });
}

// The origin is the place the fingers wrap around. Keep a clear grip
// below the fan and on the wooden tongue under the sample plate.
export function sampleInHand(kind){
  return carve(kit=>{
    if(kind==='paper'){
      roundFan(kit,0,.249,0,1,.914,true);
      return;
    }
    kit.span([-.09,0,0],[.09,0,0],.017,.016,bark,10);
    for(const s of [-1,1]){
      kit.span([s*.078,0,0],[s*.078,.067,0],.012,.013,brass,8);
    }
    pottery(kit,'plate',0,.049,0,.763,0x68421d,{n:18});
    if(kind==='tea'){
      pottery(kit,'bowl',0,.068,0,.65,porcelain,{n:20});
      kit.post(.068,.004,0x915325,0,.125,0,18);
    }else if(kind==='greens'){
      kit.oval(.079,.031,.082,leaf,0,.098,0,0,9);
      for(let i=0;i<7;i++)greenTop(kit,0,.089,0,.896*i,.138,.096,i);
    }else if(kind==='fruit'){
      for(const s of [-1,1]){
        kit.oval(.045,.047,.046,s>0?0xd56820:0x81983d,s*.048,.117,0,.036,9);
        kit.span([s*.048,.159,0],[s*.06,.181,.007],.006,.004,bark,5);
      }
    }else bun(kit,0,.067,0);
  });
}

export function purse(){
  return carve(({turn,span,put})=>{
    span([-.074,0,0],[.074,0,0],.01,.012,bark,8);
    for(const s of [-1,1])span([.065*s,0,0],[.024*s,-.066,0],.007,.008,willow,6);
    turn([[.021,0],[.071,.012],[.084,.078],[.029,.123],[.052,.146],[0,.148]],
      0x765341,0,-.207,0,13);
    put(new THREE.TorusGeometry(.042,.009,6,11),brass,0,-.099,0,PI/2);
  });
}
