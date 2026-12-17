import { Group, Vector3 } from 'three/webgpu';
import { deckPins, pierHeight, rigBarge } from './mooring.js';
import { frame, canopy, piercedRail } from './joinery.js';

export const barge = { x:17.64,y:.05,z:72.48,yaw:-.091 };
const sides=[-1,1];
const faded=[.229,.151,.091], hemp=[.329,.215,.093];

// Berth in the east inlet, clear of the old grass shelf at z=88.
export function lakeBerth(k) {
  const f=frame(k,'mapleJetty',26.29,pierHeight,68.77,-Math.PI/2);
  const {K,DKW,BARE,BRZ,RED2,plank,cylinder,solid,post,tie,at,stoneLantern}=f;
  f.reserve(7.34,-2.5,10);
  function platform(x,z,w,d,n) {
    const count=Math.ceil(d/.262), step=d/count;
    for(let i=0;i<count;i++){
      const t=(i*23%11)*.005;
      plank([.204+t,.12+t,.065+.69*t],x,-.061,z-d*.5+step*(i+.5),w,.122,step-.011);
    }
    solid(x,-.223,z,w,.441,d);
    for(const s of sides){
      const a=x+s*(w*.5-.236);
      plank(DKW,a,-.269,z,.278,.307,d+.145);
      plank(RED2,x,-.19,z+s*d*.5,w+.108,.227,.16,K.LAC);
      for(let j=0;j<=n;j++){
        const c=z+(d*.5-.246)*(j*2/n-1);
        cylinder(DKW,a,-6.75,c,.165,6.48,K.BARE,11);
        cylinder(BRZ,a,-.752,c,.182,.123,K.BRZ,11);
        post(a,c,-6.75,-.144,.18);
        if(j<n)tie(BARE,[a,-1.559,c],[a,-.318,c+(d-.492)/n],.162,.171);
      }
    }
  }
  platform(0,0,7.19,6.47,3);
  canopy(f,4.86,4.153,0,3.84,1.075,2.132,{ridge:1.174,lights:.943});
  for(const s of sides){
    for(const d of [-1,1])at(1.84*d,2.748,s*2.081,0,()=>plank(RED2,0,0,0,1.164,.273,.144,K.LAC));
    at(s*3.395,0,0,Math.PI/2,()=>piercedRail(f,6.07,.914));
    solid(s*3.395,.46,0,.202,1.02,6.187);
    at(s*2.175,0,3.062,0,()=>piercedRail(f,2.429,.914));
    solid(s*2.175,.46,3.062,2.468,1.028,.162);
    for(const q of sides){
      plank(faded,q*1.558,.499,s*2.036,1.031,.074,.355);
      for(const a of sides)plank(DKW,q*1.558+a*.334,.234,s*2.036,.147,.472,.327);
      solid(q*1.558,.264,s*2.036,1.037,.557,.37);
    }
  }
  // A short gangway reaches the landing between the window seats.
  platform(0,3.714,1.86,.963,1);
  platform(3.053,5.175,9.114,1.971,2);
  for(const s of sides){
    const x=s===1?7.386:-1.271;
    for(const z of [4.402,5.945]){
      cylinder(DKW,x,-4.1,z,.138,4.729);
      for(let i=0;i<4;i++)cylinder(hemp,x,.328+i*.049,z,.153,.037);
      post(x,z,-4.1,.635,.153);
    }
    stoneLantern(x-s*.351,0,4.48,.613);
    post(x-s*.351,4.48,0,1.35,.265);
  }
  // The headland climbs almost six metres. Turn along the bank before
  // crossing the contour, leaving the mouths of both flights open.
  f.reserve(6.1,-3,8,6.11,-6.83);
  const step=(x,z,y,w,d)=>{
    const h=y+2.91;
    f.stone(f.STN2,x,y-h*.5,z,w,h,d,K.ASH);
    f.stone(f.STN3,x,y-.046,z,w+.016,.091,d+.018,K.PAVE);
    solid(x,y-h*.5,z,w,h,d);
  };
  for(let i=0;i<5;i++)step(0,-3.357-i*.258,.18*(i+1),1.737,.269);
  step(0,-5.334,.90,1.737,1.672);
  for(let i=0;i<18;i++)step(-.998-i*.267,-5.334,.9+.178*(i+1),.275,1.673);
  step(-6.491,-5.334,4.104,1.678,1.675);
  for(let i=0;i<13;i++)step(-6.491,-6.31-i*.312,4.104+.18*(i+1),1.676,.323);
  step(-6.491,-10.982,6.444,1.678,1.588);
  for(let i=0;i<7;i++)step(-5.511+i*.30,-10.982,6.444+.076*(i+1),.31,1.57);
  for(const z of [-6.076,-4.59]){
    const pt=(x,h)=>[x,h,z];
    for(let n=0;n<=6;n++){
      const x=-.814-n*.801,y=.907+n*.534;
      cylinder(BRZ,x,y-.328,z,.07,1.171);
      post(x,z,y-.259,y+.822,.074);
      if(n<6)for(const h of [.358,.79])
        tie(RED2,pt(x,y+h),pt(x-.801,y+.534+h),.084,.097,K.LAC);
    }
  }
}

function figurehead(f) {
  const {K,BARE,BRZ,GRN,GOLD,RED2,tb,paint,sweep,ngon,plank,lathe}=f;
  const path=(points,colour,kind,size,taper)=>{
    paint(colour,kind);
    sweep(tb,points.map(p=>new Vector3(...p)),ngon(size,9),{cap:1,round:1,sc:t=>1-taper*t});
  };
  f.at(0,1.225,-6.387,0,()=>{
    path([[0,-.15,.57],[0,.24,.3],[0,.72,.22],[0,1.111,.03],[0,1.386,-.396],[0,1.312,-.754]],GRN,K.POLY,.424,.43);
    path([[0,1.402,-.291],[0,1.274,-.721],[0,1.26,-1.105],[0,1.416,-1.248]],GOLD,K.GILT,.259,.367);
    path([[0,1.043,-.519],[0,.941,-.938],[0,.995,-1.243]],RED2,K.LAC,.17,.52);
    for(const s of sides){
      const sn=(...points)=>points.map(([x,y,z])=>[x*s,y,z]);
      path(sn([.185,1.555,-.325],[.309,1.844,.026],[.343,2.142,.425],[.474,2.36,.522]),BARE,K.BARE,.094,.887);
      path(sn([.307,1.881,.018],[.427,1.988,-.126],[.536,2.113,-.092]),GOLD,K.GILT,.053,.881);
      path(sn([.16,1.3,-1.189],[.344,1.26,-1.41],[.561,1.03,-1.265],[.716,.977,-.849],[.855,1.178,-.611]),GOLD,K.GILT,.037,.764);
      path(sn([.192,1.327,-.781],[.265,1.536,-.584],[.308,1.572,-.417],[.306,1.488,.037]),GOLD,K.GILT,.081,.54);
      paint(BRZ,K.BRZ);
      lathe(tb,[[.02,-.103],[.098,-.06],[.11,.013],[.093,.078],[.012,.103]],.24*s,1.368,-.624,{seg:11});
      for(let j=0;j<5;j++) {
        const h=.256+j*.181;
        path(sn([.305,h,.065],[.371,h+.224,.227],[.391,h+.319,.429]),j%2?GOLD:BRZ,K.GILT,.063,.77);
      }
    }
    plank(BRZ,0,.805,.229,.662,.08,.59,K.BRZ);
  });
}

function boat(f) {
  const {K,DKW,RED2,GRN,GOLD,BRZ,plank,cylinder,tie,at,leaf,roof,solid,post,glowBox}=f;
  // Curved sheer, rising bow and a run of narrow planks over the ribs.
  function section(t) {
    const a=Math.abs(t);
    return [Math.max(.168,2.026-.47*a*a-1.361*a**6),.917+.45*a**6,6.78*t];
  }
  for(let i=0;i<44;i++){
    const [x,y,z]=section(i/22-1),[a,b,c]=section((i+1)/22-1);
    const w=x+a, h=(y+b)/2, u=(z+c)/2;
    plank(i%3?faded:f.BARE,0,h-.076,u,w,.148,c-z-.01);
    plank(DKW,0,h-.638,u,w*.806,1.012,c-z+.012);
    if(i%4===1)plank(BRZ,0,h-.222,u,w+.068,.226,.189,K.BRZ);
    for(const s of sides){
      for(let j=0;j<8;j++){
        const height=.109+j*.169,k=1-.012*j-.0046*j*j;
        const tone=j<5?[.12+j*.007,.055+j*.005,.028]:[.065,.049,.032];
        tie(tone,[s*x*k,y-height,z],[s*a*k,b-height,c],.173,.183);
      }
      tie(RED2,[s*x,y-.037,z],[s*a,b-.037,c],.155,.174,K.LAC);
      tie(GOLD,[s*x,y-.212,z],[s*a,b-.212,c],.045,.212,K.GILT);
    }
    if(i%2===0)solid(0,h-.527,u+.15,w+.19,1.057,.69);
  }
  for(const s of sides){
    at(s*1.91,.956,.357,Math.PI/2,()=>piercedRail(f,6.59,.691,1.1));
    solid(s*1.91,1.316,.357,.168,.755,6.65);
    at(s*1.275,0,.287,Math.PI/2,()=>{
      for(let i=-3;i<=3;i++) {
        const x=i*1.074;
        cylinder(RED2,x,.896,0,.092,2.439,K.LAC);
        if(i===3)continue;
        for(let j=0;j<2;j++){
          const a=x+j*.537;
          if(s<0)at(a+.2685,0,0,Math.PI,()=>leaf(-.268,.268,.944,2.851,.022,.614,.612,0,2.03,-.268,.944));
          else leaf(a,a+.535,.944,2.851,.022,.614,.642,x+.536,2.013,x,.944);
        }
      }
      at(0,3.027,0,0,()=>f.beam(6.596,.279,.196));
      plank(GRN,0,3.248,0,6.793,.193,.321,K.POLY);
      for(const q of sides)for(const k of [1,3]){
        const x=q*k*1.074;
        at(x,0,s*.481,0,()=>{
          cylinder(BRZ,0,2.779,0,.017,.671,K.BRZ);
          glowBox(.16,2.353,2.836,6);
          for(const h of [2.335,2.819])cylinder(RED2,0,h,0,.167,.057,K.LAC);
          for(const j of [-1,1])cylinder(GOLD,j*.11,2.36,s*.083,.009,.46,K.GILT,6);
        });
      }
    });
    at(0,0,.287+3.211*s,s===1?0:Math.PI,()=>{
      for(const j of [-1,0,1])leaf(j*.787-.392,j*.787+.392,.945,2.874,0,.546,.533,.047,1.86,-1.145,.942);
      at(0,3.027,0,0,()=>f.beam(2.58,.27,.217));
    });
  }
  solid(0,2.14,.287,2.766,2.485,6.608);
  solid(0,3.841,.287,4.053,1.148,8.107);
  solid(0,4.621,.287,1.91,.706,5.43);
  at(0,0,.287,Math.PI/2,()=>roof(8.113,4.157,1.453,3.44,{lift:.421,ov:.685,rl:1.962}));
  for(const s of sides){
    for(let j=0;j<2;j++){
      const x=s*(.437+.073*j),z=4.372+.534*j;
      cylinder(f.BARE,x,.995,z,.239,.376);
      for(const h of [1.037,1.24,1.341])cylinder(BRZ,x,h,z,.244,.022,K.BRZ);
    }
    post(s*.474,4.651,.935,1.413,.51);
  }
  deckPins(f);
  figurehead(f);
  post(0,-6.6,1.15,3.27,.649);
}

const channels=['tim','stone','roof','paper'];
export function mooredBarge(k) {
  const {x,y,z,yaw}=barge;
  const f=frame(k,'dragonBarge',x,y,z,yaw);
  // Extract only these four new ranges into a common pivot. Static masonry
  // stays merged and the water, shadows and film share the moving hull.
  const pivot=new Group();
  pivot.name='dragon-barge';
  pivot.position.set(x,y,z);
  const base=channels.map(key=>[k.B[key].n,k.B[key].ni]);
  const first=k.colliders.length;
  boat(f);
  const body=k.colliders.slice(first).map(c=>{
    const x=c.kind==='obb'?c.ox+c.lx*c.cosY+c.lz*c.sinY:c.x;
    return {c,x,oy:c.oy,y0:c.y0,y1:c.y1};
  });
  const ropes=rigBarge(k,barge);
  let rig;
  const layout={P:3,N:3,U:2,C:4,X:4};
  channels.forEach((key,i)=>{
    const b=k.B[key],[start,offset]=base[i];
    if(b.n===start)return;
    const part={n:b.n-start,ni:b.ni-offset,I:b.I.slice(offset,b.ni)};
    for(let j=0;j<part.ni;j++)part.I[j]-=start;
    for(const [name,size] of Object.entries(layout))part[name]=b[name].slice(start*size,b.n*size);
    const m=k.mesh(pivot,part,k.mats[key],true,true);
    m.position.set(-x,-y,-z);
    m.userData.boat=true;
    if(key==='tim')rig=ropes(m.geometry.attributes.position,start);
    b.n=start;
    b.ni=offset;
  });
  k.scene.add(pivot);
  return time=>{
    const dy=.045*Math.sin(time*1.274)+.011*Math.cos(time*2.728);
    pivot.position.y=y+dy;
    pivot.rotation.z=.0079*Math.sin(time*1.118);
    rig(dy,pivot.rotation.z);
    const sin=Math.sin(pivot.rotation.z);
    for(const {c,x:centre,oy,y0,y1} of body){
      const offset=dy+(centre-x)*sin;
      if(c.kind==='obb')c.oy=oy+offset;
      else {c.y0=y0+offset;c.y1=y1+offset;}
    }
  };
}
