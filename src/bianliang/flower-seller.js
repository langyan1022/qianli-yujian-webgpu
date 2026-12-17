import * as T from 'three/webgpu';

const {PI,cos,sin}=Math;
const greens=[0x465d33,0x526733,0x334d32,0x738041,0x384726];
const colors=[0xc6384f,0xe69990,0xe9cd99,0xab2648,0xe7ac96,0xd57177,0xeac19d];
const fleck=new T.IcosahedronGeometry(1);
const cylinder=new T.CylinderGeometry(1,1,1,18);
const lathe=p=>new T.LatheGeometry(p.map(([r,h])=>new T.Vector2(r,h)),24);
const vase=lathe([[0,0],[.101,.002],[.104,.024],[.081,.034],[.119,.075],[.144,.161],
  [.139,.233],[.116,.277],[.071,.318],[.057,.372],[.066,.428],[.087,.444],
  [.086,.458],[.074,.458],[.049,.412],[.045,.353],[.109,.255],[.093,.091],[0,.079]]);
const dish=lathe([[0,.007],[.044,.006],[.048,.014],[.103,.045],[.118,.064],
  [.115,.071],[.106,.069],[.097,.052],[.048,.032],[0,.028]]);
const brass=0xd69e4b;

// Cup the edges and slightly curl the lip of each petal. The inner
// whorl is both more upright and narrower than the outer guard petals.
function corolla(n,radius,h,spread,offset=0){
  const p=[],ix=[];
  for(let k=0;k<n;k++){
    const at=p.length/3;
    for(let i=0;i<=3;i++)for(let j=-2;j<=2;j++){
      const v=i/3,u=j/2;
      const a=offset+(2*k+.37)*PI/n+u*spread*(.16+.84*v**.37)+.14*v;
      const r=radius*(.097+.923*v-.216*v*u*u)*(1+.105*sin(k*7));
      const y=h*v*(1.53-.53*v+.131*cos(k*4.2))-.153*v*u*u+.038*sin(k+j*2.117)*v;
      p.push(cos(a)*r,y,sin(a)*r);
      if(j<2&&i<3){
        const b=at+i*5+j+2;
        ix.push(b,b+1,b+5,b+5,b+1,b+6);
      }
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  g.setIndex(ix);g.computeVertexNormals();
  return g;
}

const outside=corolla(7,1,.417,.593),inside=corolla(8,.718,.682,.546,.395);
export function peony(m,x,y,z,r,seed){
  const light=colors[seed%colors.length];
  const dark=new T.Color(light).multiplyScalar(.753).getHex();
  const a=seed*2.417;
  const lean=.602*cos(a),tilt=.483*sin(a);
  m.part(outside,light,x,y,z,r,r,r,lean,a,tilt,1);
  m.part(inside,dark,x,y,z,r,r,r,lean,a,tilt,1);
  const center=new T.Vector3(0,r*.478,0).applyEuler(new T.Euler(lean,a,tilt));
  m.part(fleck,brass,x+center.x,y+center.y,z+center.z,r*.241,r*.317,r*.222,lean,a,tilt,1);
}
function branch(m,x,y,z,seed,h,u,v){
  const end=[x+u,y+h,z+v];
  m.strut([x,y,z],end,.009,.011,greens[seed%5]);
  for(let i=0;i<4;i++){
    const f=.208+.182*i,a=(seed+i)*2.671;
    m.part(fleck,greens[(seed+i)%5],x+u*f+.038*cos(a),y+h*f+.024,z+v*f+.038*sin(a),
      .096,.013,.037,0,-a,.592,1);
  }
  peony(m,...end,.081+.013*sin(seed),seed);
}
export function flowerVase(m,x,y,z,id,glaze=0x709e94,k=1){
  m.part(vase,glaze,x,y,z,1,k,1,0,0,0,2);
  m.part(cylinder,0x29453c,x,y+.415*k,z,.049,.005,.049,0,0,0,2);
  for(const [a,r] of [[.034,.088],[.287,.108],[.442,.084]]){
    m.part(cylinder,0xbe9349,x,y+a*k,z,r,.012,r,0,0,0,2);
  }
  for(let i=0;i<=6;i++){
    const s=i+id,d=i?.174+.061*sin(s*6.977):.017;
    branch(m,x,y+.412*k,z,s,k*(i?.283+.087*cos(s*1.81):.418),d*cos(i*PI/3+id),d*sin(i*PI/3+id));
  }
}
export function flowerStand(m){
  const glaze=[0x80a098,0xa18b65,0x708589,0xa8af8e];
  for(const [i,[x,z,k]] of [[-1.255,-.337,.881],[-.65,-.417,1.041],[1.228,-.291,.832],[-.23,.421,.643]].entries()){
    flowerVase(m,x,0,z,8*i,glaze[i],k);
  }
  for(const s of [-1,1]){
    const x=s<0?-.989:.838,z=.541;
    m.part(cylinder,0x8a562d,x,.061,z,.325,.122,.325);
    m.part(cylinder,0xc28f56,x,.113,z,.337,.047,.337);
    m.part(cylinder,0x314328,x,.14,z,.31,.009,.31,0,0,0,1);
    for(let i=0;i<9;i++){
      const d=i?.212:0,a=i*PI/4;
      peony(m,x+d*cos(a),.161,z+d*sin(a),.093,31+i+12*s);
    }
  }
}
export function posy(m){
  m.part(dish,0x9bb0a0,0,0,0,1,1,1,0,0,0,2);
  for(let i=0;i<5;i++){
    m.part(fleck,greens[i],.064*cos(i*1.257),.067,.064*sin(i*1.257),.089,.006,.037,0,-i*1.257,.117,1);
  }
  peony(m,.007,.071,0,.103,0);
}
