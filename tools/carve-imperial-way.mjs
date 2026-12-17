// Offline height carving. Run with sharp on NODE_PATH. Coordinates are
// hundredths of a metre on the largest imperial way. RGB stores two
// tangent gradients and a baked cavity term. No colour or baked sunlight.
import {createRequire} from 'node:module';
import {mkdir} from 'node:fs/promises';
import {join} from 'node:path';

const sharp=createRequire(import.meta.url)('sharp');
const output=process.argv[2]??'public/assets/surfaces';
const {min,max,sin,cos,atan2,sqrt,abs,ceil,round,PI,hypot}=Math;
const k=2,w=720,h=1280,W=w*k,H=h*k,N=W*H;
const body=new Float32Array(N),etch=new Float32Array(N);
const layer=new Float32Array(N);
let height=body;
const total=2*PI;
function bead(x,y,r,level,b=0){
  const l=(w/2+x)*k,t=y*k,R=max(r*k,.841),rr=1/(R*R);
  const lo=max(0,ceil(l-R)),hi=min(W-1,Math.floor(l+R));
  for(let j=max(0,ceil(t-R)),end=min(H-1,t+R);j<=end;j++){
    const a=1-(j-t)*(j-t)*rr;
    for(let i=lo;i<=hi;i++){
      const m=a-(i-l)*(i-l)*rr;
      if(m<=0)continue;
      const d=j*W+i;
      const score=b+level*sqrt(m);
      if(score>height[d])height[d]=score;
    }
  }
}
// Arc-length samples along a Catmull-Rom spline, including the width
// profile. Interpolate the carved section separately from the line.
function spline(points,draw,initial=0){
  let length=initial;
  const mix=(a,b,c,d,t)=>b+.5*t*((c-a)+t*((2*a-5*b+4*c-d)+t*(-a+3*b-3*c+d)));
  let [px,py]=points[0];
  for(let i=1;i<points.length;i++){
    const [a,b,c,d]=[points[max(0,i-2)],points[i-1],points[i],points[min(points.length-1,i+1)]];
    const steps=max(3,ceil(hypot(c[0]-b[0],c[1]-b[1])*2.4));
    for(let j=1;j<=steps;j++){
      const t=j/steps;
      const x=mix(a[0],b[0],c[0],d[0],t),y=mix(a[1],b[1],c[1],d[1],t);
      length+=hypot(x-px,y-py);
      const r=b[2]?mix(a[2],b[2],c[2],d[2],t):1;
      draw(x,y,r,length,atan2(y-py,x-px));
      px=x;py=y;
    }
  }
  return length;
}
function stroke(points,width,peak,base=0){
  spline(points,(x,y,r)=>bead(x,y,r*width,peak*min(1,r),base));
}
function spiral(x,y,r,s,bearing=0,wrap=.865,squash=.783){
  return Array.from({length:33},(_,i)=>{
    const t=i/32,a=bearing+s*t*total*wrap,f=1-.944*t;
    return [x+f*r*cos(a),y+f*r*sin(a)*squash,1-.47*t];
  });
}

function meander(){
  // Two running key strips, bounded by a fillet and a chisel cut.
  for(const s of [-1,1]){
    for(const axis of [0,1]){
      const reach=axis?w:h,along=axis?h:w;
      const edge=(u,v)=>axis?[u-w/2,h/2+s*(h/2-v)]:[s*(w/2-v),u];
      const count=axis?12:23,unit=(reach-104)/count;
      for(let i=0;i<count;i++){
        const a=52+unit*i;
        const shape=[[0,44],[0,13],[.879,13],[.879,36],[.36,36],[.36,22],[.605,22],[.605,28]];
        for(let j=1;j<shape.length;j++){
          const coords=shape.slice(j-1,j+1).map(([u,v])=>edge(u*unit+a,v));
          stroke(coords,2.4,2.52);
        }
        stroke([edge(a+unit*.174,22),edge(a+unit*.174,44)],2.26,2.47);
        stroke([edge(a+.174*unit,44),edge(a+unit,44)],2.26,2.47);
      }
      for(const [v,r,l] of [[4,3.44,2.51],[8,1.25,1.14],[50,3.38,4.06],[55,1.37,2.17]])
        stroke([edge(v,v),edge(reach-v,v)],r,l);
    }
    for(const y of [27,h-27]){
      const x=s*333;
      for(let j=0;j<8;j++){
        const a=j*PI/4;
        stroke([[x+4*cos(a),y+4*sin(a)],[x+14*cos(a),y+14*sin(a)]],4.87,3.851);
      }
      bead(x,y,7.87,6.941);
    }
  }
  for(let y=59;y<h-58;y+=10.638)for(const s of [-1,1])bead(298*s,y,4.38,2.891);
}

function cloud(x,y,s,r){
  const bend=(w,d)=>[
    [-1.64,.48],[-.53,.27],[-.93,-.037],[-.759,-.462],[-.43,-.458],[-.28,-.897],
    [.282,-1.033],[.61,-.68],[.586,-.432],[.974,-.499],[1.245,-.183],[1.039,.287],
    [.494,.34],[.194,.111],[.332,-.228],[.583,-.139],[.508,.063],
  ].map(([a,b])=>[x+s*r*w*a,y+r*(d+w*b)]);
  stroke(bend(1,0),r*.158,3.49);
  stroke(bend(1.082,-.151),r*.063,2.08);
  stroke([[x+s*r,y+.48*r],[x-.559*r*s,y+.463*r],[x-s*r*2,y+.937*r]],r*.067,1.93);
  stroke([[x-.384*r*s,y-.38*r],[x-.237*r*s,y-.57*r],[x+.076*r*s,y-.58*r],[x+.096*r*s,y-.392*r],[x-.091*r*s,y-.351*r]],r*.094,2.74);
}
function sea(){
  for(let i=-3;i<=3;i++){
    const x=i*78,y=1154+(i%2)*21;
    for(let j=0;j<7;j++){
      const r=32-j*3.428;
      const curl=spiral(x,y,r,-1,PI*.29,.96);
      const line=[[max(-285,x-69),y+37+j*3.76],[x-7,y+23+j*2.76],[x+18,y+16+j],...curl];
      stroke(line,1.96,2.54+(j%2)*.862);
    }
    for(let j=0;j<5;j++){
      const t=y+29+j*6.1;
      stroke([[x-49,t+8],[x-21,t+4],[x+46,t-7]],1.806,2.396);
    }
    for(let j=0;j<4;j++)bead(x-33+j*3.7,y-27+j*4.1,2.45,2.18);
  }
}

// Long-bodied ascending dragon. The scales follow the tangent of the
// spine and diminish along the tail. The mane is cut in three layers.
function dragon(){
  const spine=[
    [67,1033,3],[81,1013,6],[131,1041,10],[195,993,13],[143,925,17],
    [-99,899,24],[-163,823,27],[-76,747,31],[115,672,35],[151,575,38],
    [58,508,38],[-109,514,40],[-168,434,39],[-98,339,38],[82,297,37],[116,228,36],[22,193,33],
  ];
  const fins=[],scales=[],neck=[];
  let next=6,prev=0;
  spline(spine,(x,y,r,length,a)=>{
    if(length<prev+.892)return;
    prev=length;
    bead(x,y,r,14*min(r/29,1),1.13);
    const xy=(u,v)=>[x+u*cos(a)-v*sin(a),y+v*cos(a)+u*sin(a)];
    if(y>284)neck.push(xy(0,-r*.644));
    if(length<next||y<273)return;
    const gap=max(3.6,.417*r);
    next=length+gap;
    for(let j=-2;j<=3;j++){
      const v=r*(j/4+.042),d=(j%2?gap*.5:0);
      scales.push([xy(-d,v-r*.131),xy(-d-.347*gap,v-r*.115),
        xy(-d-.573*gap,v),xy(-d-.347*gap,v+r*.115),xy(-d,v+r*.131)]);
    }
    const u=xy(0,r*.912),v=xy(-gap*.584,r*1.106),tip=xy(-gap*1.626,r*1.308);
    fins.push([[...u,1],[...v,.782],[...tip,.175]]);
  });
  for(const line of fins)stroke(line,5.59,5.49,1.616);
  height=etch;
  for(const line of scales)stroke(line,1.04,1.822);
  for(let i=2;i<neck.length-3;i+=9){
    const [x,y]=neck[i],a=atan2(neck[i+2][1]-y,neck[i+2][0]-x);
    const r=min(1,i/274);
    stroke([[x,y],[x+3.68*cos(a)+9.558*r*sin(a),y+3.68*sin(a)-9.558*r*cos(a)]],.834,1.484);
  }
  height=layer;
  for(let j=1;j<neck.length;j+=2)
    stroke([neck[j-1],neck[min(neck.length-1,j+1)]],1.486,1.94);
  height=body;
  // Flame-shaped caudal fin.
  for(let j=0;j<6;j++){
    const f=j/5;
    stroke([[99,1018,1],[60-f*10,1004+f*54,.97],[-14,1000+f*76,.662],
      [-72-f*67,1056+f*19,.45],[-147-f*37,1033+f*44,.076]],5.4,6.8);
  }
}
function foot(points,angle){
  stroke(points,21.717,14.87,2.19);
  const root=points[0],elbow=points[1];
  bead(elbow[0],elbow[1],21.352,17.55);
  bead(root[0],root[1],34.85,16.677);
  const a=atan2(elbow[1]-root[1],elbow[0]-root[0]);
  for(let j=-1;j<=1;j++){
    const v=a+j*.422+.593;
    stroke([[elbow[0],elbow[1],1],[elbow[0]+27*cos(v),elbow[1]+27*sin(v),.743],
      [elbow[0]+46*cos(v-.201),elbow[1]+46*sin(v-.201),.138]],7.194,7.132);
  }
  const [x,y]=points.at(-1);
  const xy=(u,v,r)=>[x+u*cos(angle)-v*sin(angle),y+v*cos(angle)+u*sin(angle),r];
  bead(x,y,19.5,14.68);
  for(let j=-1;j<3;j++){
    const s=j-1;
    const u=j===-1?-.176:1-abs(s)*.149;
    const toe=[xy(3,s*6,1),xy(u*25,s*15,.87),xy(u*39,s*24,.52)];
    stroke(toe,7.94,11.1);
    stroke([toe[2],xy(54*u,s*26,.51),xy(58*u+12,s*26-11,.038)],7.14,10.41);
    const [a,b]=toe[1];
    bead(a,b,6.74,11.5);
    height=etch;
    stroke(toe,1.19,2.1);
    height=body;
  }
  height=layer;
  for(const side of [-1,1])stroke(points.map(([x,y,r])=>[x+4.31*side,y-3.43*side,r]),1.38,2.63);
  height=body;
}
function head(){
  // Antlers
  for(const s of [-1,1]){
    const x=19+s*23,y=166+s*4;
    stroke([[x,y,1.2],[x+26,139,1],[x+95,121,.54],[x+123,84,.109]],9.3,13.62);
    stroke([[x+52,134,.93],[x+63,106,.71],[x+55,78,.054]],7.61,10.665);
    stroke([[x+102,114,1],[x+129,118,.566],[x+155,99,.09]],5.901,9.6);
  }
  for(let i=0;i<8;i++){
    const v=i/7;
    const locks=[[10,174+v*43,1],[57,151+94*v,.898],[113+v*12,159+125*v,.788],
      [166+17*v,148+132*v,.494],[202,115+105*v,.063]];
    stroke(locks,12.314,14.692);
    height=layer;
    stroke(locks,2.039,3.706);
    height=body;
  }
  for(let i=0;i<5;i++){
    const q=i/4;
    stroke([[10,190+q*14,1],[52,164+53*q,.97],[87,191+73*q,.893],[144,201+73*q,.33],[162,201+73*q,.053]],9.135,13.51);
  }
  for(let j=0;j<6;j++){
    const t=j/5;
    stroke([[20,197,1],[19-12*t,250,.815],[71-122*t,258+44*t,.499],
        [84-96*t,281+38*t,.047]],10.54,13.866);
  }
  // Jaw, narrow muzzle, cheekbone and brow
  bead(-8,190,51.458,20.764);
  stroke([[-8,187,1],[-40,181,.89],[-74,166,.745],[-91,162,.899]],28.1,19.4);
  stroke([[-11,211,1],[-45,219,.834],[-75,213,.545],[-101,199,.164]],15.944,15.715);
  bead(-94,158,17.284,23.218);
  stroke([[-6,225,1],[-57,236,.745],[-86,243,.172]],11.47,12.12);
  bead(-27,165,17.763,22.861,2);
  stroke([[-61,146,.111],[-39,152,1],[-9,146,.736],[26,113,.113]],11.745,18.95);
  stroke([[-88,147,.737],[-94,137,.999],[-105,131,.103]],7.479,11.82);
  height=etch;
  for(const t of [0,1,2,3]){
    const x=-83+t*12;
    stroke([[x-1,181+t*3,1],[x-3,195+t*3,.12]],4.26,6.073);
    stroke([[x+2,213,1],[x+4,206,.176]],3.78,5.77);
  }
  stroke([[-45,146,.424],[-35,159,1],[-11,152,.925],[6,121,.065]],5.477,7.327);
  stroke([[-31,149,.718],[-10,138,.801],[-5,111,.083]],4.77,6.13);
  stroke([[-91,153,.419],[-64,145,.865],[-47,156,.64]],4.28,4.44);
  bead(-30,165,8.361,6.643);
  for(let i=0;i<3;i++){
    stroke([[2+i*9,168,.597],[22+i*7,179,.96],[15+i*8,204,.235]],3.419,5.167);
  }
  height=layer;
  bead(-33.1,164.1,4.241,11.276);
  bead(-98,154,4.7,8.184);
  stroke([[-46,156,.641],[-41,170,1],[-23,178,.892],[-14,165,.221]],3.28,5.21);
  stroke([[-99,174,.313],[-61,185,.9],[-37,201,.876],[-12,199,.25]],2.479,5.642);
  height=body;
  // Two curling whiskers around the pearl.
  stroke([[-93,168,1],[-133,187,.876],[-171,212,.803],[-221,190,.543],[-257,194,.312],[-241,218,.062]],4.96,8.966);
  stroke([[-73,216,1],[-114,231,.795],[-138,249,.684],[-131,265,.41],[-120,254,.067]],5.331,8.913);
  bead(-176,138,34.7,19.399);
  for(let i=0;i<9;i++){
    const a=i*total/9;
    stroke([[0,33,1],[6,43,.696],[.6,59,.111]].map(([x,y,r])=>
      [-176+x*cos(a)-y*sin(a),138+y*cos(a)+x*sin(a),r]),5.714,8.991);
  }
}
function draw(){
  meander();
  for(const p of [[235,106,1,28],[-246,334,-1,31],[-11,400,1,39],[143,388,-1,33],
    [-248,464,-1,33],[-128,623,1,46],[-26,663,-1,29],[221,513,1,43],[222,706,1,38],
    [151,838,1,54],[-30,832,-1,33],[-198,856,-1,38],[-88,967,-1,43],[213,1098,1,38],
    [52,1106,-1,23],[-163,1098,1,24],[-248,742,-1,29],[-245,103,-1,22]])cloud(...p);
  for(const [x,y,s] of [[-93,118,1],[254,271,-1],[-57,481,1],[-241,745,1],[24,602,-1],[172,799,-1],[-275,908,1],[270,933,-1],[-122,1131,1]]){
    for(let i=0;i<3;i++){
      stroke([[x,y+i*7,.077],[x+s*41,y-19+i*8,1],[x+s*83,y-19+i*6,.784],[x+s*113,y-44+i*7,.169]],2.472,3.735);
    }
  }
  sea();
  dragon();
  foot([[-22,328,1.27],[-99,284,.774],[-171,311,.631],[-191,285,.761]],-2.4);
  foot([[-136,491,1.176],[-184,574,.763],[-240,569,.811],[-231,631,.674]],1.624);
  foot([[126,541,1.27],[180,492,.753],[159,452,.607],[211,416,.726]],-.611);
  foot([[-37,727,1.224],[-20,786,.784],[40,790,.722],[66,824,.841]],1.893);
  head();
}

// Finite differences are evaluated in the domain of the final relief.
// Two neighbourhood scales preserve recesses at a distance and leave
// close-up modelling and directional shadows to the sun in the game.
function bake(){
  const data=new Uint8Array(N*3),preview=new Uint8Array(N);
  for(let i=0;i<N;i++)body[i]=max(-2,.82*body[i]+etch[i]-layer[i]);
  const scratch=new Float32Array(N);
  for(const axis of [1,W]){
    for(let i=W*3;i<N-W*3;i++){
      scratch[i]=(6*body[i]+4*(body[i-axis]+body[i+axis])+body[i-axis*2]+body[i+axis*2])/16;
    }
    body.set(scratch);
  }
  for(let i=0;i<N;i++){
    const y=Math.floor(i/W),x=i%W;
    const d=min(x,y,W-x-1,H-y-1);
    const dx=d<2?0:.43*(body[i-1]-body[i+1]);
    const dy=d<2?0:.43*(body[i-W]-body[i+W]);
    const a=1/hypot(1,dx,dy);
    const horizon=r=>.25*(body[i-r]+body[i+r]+body[i-r*W]+body[i+r*W])-body[i];
    const depth=(d>=4?horizon(4)*.386:0)+(d>=12?horizon(12)*.67:0)+(d>=32?horizon(32)*.326:0);
    const cavity=min(1,max(.432,.824-.069*depth+body[i]*.0097));
    data[i*3]=128+round(dx*125*a);
    data[i*3+1]=128+round(dy*125*a);
    data[i*3+2]=round(255*cavity);
    preview[i]=min(255,round((118+123*max(0,(.61-.53*dx-.62*dy)*a))*cavity));
  }
  return {data,preview};
}
await mkdir(output,{recursive:true});
draw();
const {data,preview}=bake();
const raw={width:W,height:H,channels:3};
await sharp(data,{raw}).webp({lossless:true,effort:5}).toFile(join(output,'ceremonial-way-nr.webp'));
if(process.argv[3])await sharp(preview,{raw:{...raw,channels:1}}).resize(675).png().toFile(process.argv[3]);
