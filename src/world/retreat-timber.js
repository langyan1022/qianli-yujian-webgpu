import * as T from 'three/webgpu';
import { signs,half,ink,gum,oak,STRAW,STONE,LIGHT,PAINT } from './landmark-joinery.js';
const reed=new T.CylinderGeometry(.964,1,1,9);
const cap=new T.CylinderGeometry(1,1,1,10);
const clay=new T.SphereGeometry(1,14,8);
const rope=0x785334;

// Bamboo is tapered between joints. Roll a dark node under the projecting
// rim and keep the cut ends warm, even when the shaft is still green.
export function cane(m,x,y,z,length,r,axis='y',tone=0x939251,joints=true){
  const rx=axis==='z'?half:0,rz=axis==='x'?half:0;
  m.part(reed,tone,x,y,z,r,length,r,rx,0,rz);
  if(!m.near||!joints)return;
  const n=Math.ceil(length/(r*3+.274));
  for(let i=0;i<n;i++){
    const h=length*((i+.338)/n-.5);
    const u=x+(rz?h:0),v=y+(!rx&&!rz?h:0),w=z+(rx?h:0);
    m.part(cap,0x60512e,u,v,w,r*1.092,.014,r*1.092,rx,0,rz);
    m.part(cap,0xa8a166,u+(rz?.01:0),v+(!rx&&!rz?.01:0),w+(rx?.01:0),r*1.137,.009,r*1.137,rx,0,rz);
  }
}

export function lantern(m,x,y,z,r=.169){
  if(!m.near)return;
  m.source(x,y,z,r);
  m.part(clay,0xe7bb72,x,y,z,r,1.51*r,r,0,0,0,LIGHT);
  for(const s of signs)m.part(cap,ink,x,y+s*1.389*r,z,r*.574,r*.243,r*.574);
  for(let j=-4;j<=4;j++)m.part(cap,0x916643,x,y+j*.291*r,z,
    r*Math.sqrt(1-(j*.189)**2)*1.014,.005,r*Math.sqrt(1-(j*.189)**2)*1.014);
  m.part(reed,gum,x,y+r*2.625,z,.008,r*2.585,.008);
  m.part(cap,0x61432d,x,y-1.959*r,z,.016,r*.968,.016);
}

export function blind(m,x,y,z,w,h,rolled=false){
  m.solid(x,y-h-.071,z,w,h+.106,.149,'blind');
  const n=m.near?Math.ceil(h/.039):1;
  for(let j=0;j<n;j++){
    const b=j%5;
    m.box([0xa7925d,0xa48d53,0xbfa164,0xac8d5d,0xbb9d60][b],x,y-(j+.5)*h/n,z,w,h/n*.911,.024);
  }
  if(rolled)cane(m,x,y-h,z,w,.072,'x',0xbca372);
  for(const s of signs){
    m.box(rope,x+s*w*.369,y-h*.5,z,.018,h+.082,.044);
    if(rolled)m.part(cap,rope,x+w*.369*s,y-h,z,.077,.027,.077,0,0,half);
  }
  cane(m,x,y,z,w+.116,.033,'x',0x765737);
}

// Cross ties and rake rafters under the straw are visible from a low seat.
export function rafters(m,x,z,h,w,d,rise,turn=0){
  m.frame(x,0,z,turn);
  const r=d*.5-.21;
  for(const s of signs){
    m.box(gum,0,h-.139,s*r,w-.36,.146,.15);
    if(m.near)for(let i=-15;i<=15;i++){
      const u=i*(w-.864)/30;
      m.strut([u,h-.151,r*s],[u,h+rise*.277-.132,r*.589*s],.053,.056,oak);
    }
  }
  m.box(ink,0,h+rise-.243,0,w-.331,.168,.221);
  for(const a of [-.401,-.134,.134,.401]){
    const u=w*a;
    m.box(0x60412c,u,h-.236,0,.165,.229,d-.545);
    m.box(gum,u,h+(rise-.438)/2,0,.124,rise-.042,.146);
    for(const s of signs)m.strut([u,h-.192,s*r],[u,h+rise*.968-.194,0],.098,.122,oak);
  }
  m.reset();
}

export function wicket(m){
  const z=-6.68;
  // Two bent hoops surround an open, full-height passage. The overhead
  // laths carry climbing roses and leave the path clear on both sides.
  for(const s of signs){
    const x=s*1.546;
    m.solid(x,0,z,.186,2.413,.878,'post');
    for(const v of [-.326,.326]){
      cane(m,x,.858,z+v,2.052,.079,'y',0x92814a);
      m.part(cap,0x726554,x,.089,z+v,.129,.243,.129,0,0,0,STONE);
      for(const k of [.264,1.425,1.686])m.part(cap,rope,x,k,z+v,.089,.071,.089);
    }
    for(const h of [.274,.914,1.442,1.719])cane(m,x,h,z,.936,.046,'z');
  }
  for(const v of [-.326,.326]){
    const arch=new T.TorusGeometry(1.546,.067,8,36,Math.PI);
    m.part(arch,0x916d39,0,1.657,z+v);
    if(m.near)m.part(arch,0xad844c,0,1.673,z+v,.926,.927,.76);
  }
  for(let j=0;j<=14;j++){
    const t=Math.PI*j/14,x=1.546*Math.cos(t),y=1.657+1.542*Math.sin(t);
    cane(m,x,y,z,.941,.031,'z',0xbba66a,false);
    if(m.near)for(const s of signs)m.part(cap,rope,x,y,z+s*.326,.074,.056,.074,half);
  }
  m.solid(0,2.864,z,2.131,.336,.813,'lintel');
  for(const s of signs)m.solid(s*1.263,2.355,z,.609,.524,.784,'lintel');
}

export function hurdle(m,x,z,w,turn=0,h=1){
  m.frame(x,0,z,turn);
  m.solid(0,-.169,0,w,h+.162,.104,'fence');
  const n=Math.ceil(w/1.337);
  for(let j=0;j<=n;j++){
    const a=w*(j/n-.5);
    cane(m,a,h*.471,0,h+.391,.058,'y',j%2?0x8d985c:0x9d9552);
    for(const y of [.228,h-.08])m.part(cap,rope,a,y,0,.076,.066,.076);
  }
  for(const y of [.228,h-.08])cane(m,0,y,.047,w+.163,.051,'x');
  if(m.near)for(let j=0;j<n*3;j++){
    const b=w/(n*3),u=-w/2+j*b;
    for(const s of signs)m.strut([u+(s>0?0:b),.187,s*.024],[u+(s>0?b:0),h-.034,s*.034],.029,.032,s>0?0xaa955d:0x848048,PAINT);
  }
  m.reset();
}

export function arbor(m) {
  // A slender pergola along the west edge. Dappled shade falls on the
  // back of the recliner, leaving the footrest and path out in the sun.
  for(const x of [-7.467,-5.526])for(const z of [-5.551,-2.71]){
    cane(m,x,1.378,z,3.117,.08);
    m.solid(x,0,z,.162,2.88,.162,'post');
    m.part(cap,rope,x,2.659,z,.093,.105,.093);
    m.part(cap,0x807364,x,.091,z,.143,.234,.143,0,0,0,STONE);
  }
  for(const x of [-7.467,-5.526])cane(m,x,2.674,-4.13,3.592,.067,'z');
  for(let j=0;j<10;j++)cane(m,-6.422,2.775,-5.788+j*.371,2.986,.049,'x',0x8e7c44);
  m.solid(-6.422,2.623,-4.131,2.94,.234,3.694,'trellis');
}
