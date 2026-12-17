import * as T from 'three/webgpu';
import {joinery,ink,gum,half,PI,signs,STONE,METAL,PAINT,LIME,PAVING} from '../world/landmark-joinery.js';
import {batch} from '../world/roof-carpentry.js';
import {hippedRoof} from './palace-roofs.js';

const {sin,cos,abs,max}=Math;
const radius=1.804,spring=2.149,reach=5.234,deck=5.418;
const pale=0xb5ac96,linen=0xc7b998,mortar=0x635d50;
const dressed=[0x908978,0xa59b85,0xada493,0x958e80,0x9f9886];
const amber=0xa87944,black=0x33251e,red=0x873720,glass=0x335753;
const bronze=0x766139,haze=0x587162;
const shaft=new T.CylinderGeometry(1,1,1,18),eye=new T.TorusGeometry(1,.145,6,18);
const boss=new T.SphereGeometry(1,7,4);
const lathe=(points,n=36)=>new T.LatheGeometry(points.map(([x,y])=>new T.Vector2(x,y)),n);
const body=lathe([[1.242,0],[1.273,.132],[1.045,.234],[.964,.491],[.846,1.673],
  [.827,1.96],[.762,2.137],[.602,2.223],[.513,2.342],[.25,2.387],[0,2.39]]);
const drum=lathe([[1.035,-.957],[1.137,-.84],[1.205,-.52],[1.24,0],
  [1.205,.52],[1.137,.84],[1.035,.957]]);

function cover(m,b,c){
  const g=b.finish();
  m.surface(g,c,false,1,STONE);
  g.dispose();
}

// The four vaults meet at their diagonal intersections. No flat lintel
// cuts through the crown of the arch, and the side doors open through.
function tunnel(m){
  const vault=batch(),top=batch(),cap=deck-.518;
  const R=radius,limit=R+.368,n=28;
  const pt=(j,r)=>[r*sin(j*PI/n-half),spring+r*cos(j*PI/n-half)];
  vault.strip(1,n,(i,j)=>{
    const [x,y]=pt(j,R);
    return [x,y,i?reach:abs(x)];
  });
  top.strip(1,n,(i,j)=>{
    const [x,y]=pt(j,R);
    return [x,i?cap:y,reach];
  });
  cover(m,vault,0x817965);
  cover(m,top,0x756e61);
  const tones=dressed.map(()=>batch());
  const count=19;
  for(let i=0;i<count;i++){
    const b=tones[(i*17+3)%tones.length];
    const key=i===9,hang=key?.187:.101;
    function point(u,v,w){
      const a=(i+.036+u*.928)*PI/count-half;
      const r=R+(v?limit-R+(key?.148:.044):-.052);
      return [r*sin(a),spring+r*cos(a),reach-.068+w*(hang+.068)];
    }
    b.strip(1,1,(v,u)=>point(u,v,1));
    for(const side of [0,1]){
      b.strip(1,1,(w,v)=>point(side,v,w),side===1);
      b.strip(1,1,(w,u)=>point(u,side,w),side===0);
    }
  }
  for(const [i,b] of tones.entries())cover(m,b,dressed[i]);
  const {box}=m;
  for(const f of signs){
    const u=f*(reach+radius)*.5,width=reach-radius;
    // Running bond and a dressed stone at each springing point.
    for(let j=0;j<13;j++){
      const H=cap/13,gap=width/4,shift=(j%2)*.5;
      const bottom=H*j;
      const inside=bottom<=spring?limit:Math.sqrt(max(0,limit**2-(bottom-spring)**2));
      const start=max(.02,inside+.122);
      const n=Math.ceil((reach-start)/gap);
      for(let k=0;k<n+(j%2);k++){
        const a=start+max(0,k-shift)*(reach-start)/n;
        const c=start+Math.min(n,k+1-shift)*(reach-start)/n;
        box(dressed[(j*3+k*7+2)%5],f*(a+c)*.5,bottom+.5*H,reach-.039,c-a-.019,H-.017,.126,STONE);
      }
    }
    box(0x787467,u,.191,reach-.146,width-.017,.376,.497,STONE);
    for(let j=0;j<5;j++){
      box(dressed[(j+3)%5],f*(radius+.168),spring*(j+.5)/5,reach-.181,.431,spring/5-.014,.514,STONE);
    }
    box(pale,f*(radius+.182),spring-.061,reach-.148,.59,.14,.666,STONE);
    box(0xafa691,f*(reach-.256),.224,reach-.147,.726,.447,.676,STONE);
  }
}

function dais(m,detail){
  const {box}=m,w=reach-radius;
  for(const f of signs)for(const s of signs){
    const x=f*(reach+radius)*.5,z=s*(reach+radius)*.5;
    box(mortar,x,(deck-1.29)*.5,z,w,deck+.242,w,STONE);
    m.solid(x,-.58,z,w+.15,deck+.58,w+.15,'tower-pier');
  }
  m.solid(0,spring+radius-.08,0,reach*2,deck-spring-radius+.08,reach*2,'tower-deck');
  box(0x766d5f,0,spring+radius+.411,0,reach*2-.108,.78,reach*2-.108,STONE);
  box(pale,0,deck-.45,0,2*reach+.21,.149,2*reach+.21,STONE);
  box(0x534b45,0,deck-.344,0,2*reach+.34,.069,2*reach+.34,STONE);
  box(pale,0,deck-.146,0,2*reach+.592,.292,2*reach+.592,PAVING);
  for(let k=0;k<4;k++){
    const a=k*half;
    m.frame(0,0,0,a);detail.face(0,0,0,a);
    tunnel(m);
    const r=reach-.139;
    box(pale,0,deck+.124,r,r*2,.249,.219,STONE);
    box(linen,0,deck+1.03,r,r*2,.167,.221,STONE);
    for(let j=-2;j<2;j++){
      const u=r*j/2;
      box(pale,u,deck+.617,r,.282,1.254,.282,STONE);
      box(pale,u,deck+1.211,r,.327,.1,.327,STONE);
      detail.add('pierCap',u,deck+1.259,r,.716);
      detail.add('fret',u+r*.25,deck+.596,r,.802,1.441,1);
    }
    for(const f of signs){
      box(dressed[2],f*4.211,deck-.573,r+.29,.321,.24,.541,STONE);
      box(pale,f*4.211,deck-.621,r+.475,.4,.141,.369,STONE);
    }
  }
  m.reset();
}

export function bronzeBell(m,x,y,z,s){
  const {part}=m;
  part(body,bronze,x,y,z,s,s,s,0,0,0,METAL);
  for(const [h,r,t] of [[.014,1.24,.061],[.316,1.051,.065],[.579,.973,.085],[1.584,.899,.064],
    [1.752,.879,.051],[2.023,.856,.088],[2.28,.621,.068]]){
    part(shaft,h<.1?haze:amber,x,y+s*h,z,r*s,t*s,r*s,0,0,0,METAL);
  }
  for(let i=0;i<8;i++){
    const a=i*PI/4;
    const r=.93*s,u=sin(a),v=cos(a);
    part(boss,haze,x+u*r,y+s*1.114,z+v*r,s*.036,s*.6,s*.034,0,a,0,METAL);
    for(let j=0;j<4;j++){
      const d=a+PI/8,t=(.972-j*.019)*s;
      part(boss,amber,x+sin(d)*t,y+s*(.823+j*.183),z+cos(d)*t,s*.064,s*.066,s*.059,0,d,0,METAL);
    }
  }
  part(eye,bronze,x,y+2.556*s,z,.26*s,.336*s,.419*s,0,0,0,METAL);
}

function instrument(m,bell){
  const {box,part}=m;
  if(bell){
    for(const s of signs){
      box(red,s*1.929,deck+2.168,0,.336,4.338,.418,PAINT);
      box(ink,s*1.929,deck+.166,0,.531,.332,1.154);
      m.strut([s*1.927,deck+3.151,0],[s*1.281,deck+3.934,0],.159,.19,red);
    }
    box(ink,0,deck+4.039,0,4.924,.348,.418);
    bronzeBell(m,0,deck+.955,0,1.111);
    part(shaft,0x79502d,2.577,deck+1.632,0,.149,2.69,.149,0,0,half);
    for(const s of signs){
      const x=2.579+s*.855;
      part(shaft,0x45392b,x,deck+1.632,0,.174,.113,.174,0,0,half,METAL);
      m.strut([x,deck+1.763,0],[x+.068,deck+4.411,0],.057,.056,ink);
    }
    return;
  }
  for(const s of signs){
    box(ink,s*1.018,deck+.123,0,.44,.246,2.635);
    box(red,s*1.018,deck+.748,0,.314,1.482,.634,PAINT);
    box(gum,0,deck+.63,s*.33,2.489,.202,.169);
    m.strut([s*1.011,deck+.832,0],[s*.652,deck+1.136,0],.201,.286,ink);
    part(shaft,0xcdaa77,0,deck+2.136,s*.935,1.06,.147,1.06,half,0,0,LIME);
    part(eye,ink,0,deck+2.136,s*.953,1.04,1.04,.375);
    for(let i=0;i<36;i++){
      const a=i*PI/18;
      part(boss,amber,.946*sin(a),deck+2.136+.946*cos(a),s*1.021,.047,.046,.042,0,0,0,METAL);
    }
  }
  part(drum,0x9a3523,0,deck+2.136,0,1,1,1,half,0,0,PAINT);
}

export function towerTimber(kind,detail){
  const bell=kind==='bell';
  const m=joinery(true),{box}=m;
  dais(m,detail);
  instrument(m,bell);
  const pitch=deck+5.862,upper=pitch+1.848,cornice=upper+3.426;
  const span=3.518,posts=[-span,-1.787,1.787,span];
  const tile=bell?0x3d4a4e:0x354442;
  const green=bell?0x356352:0x335557;
  for(let k=0;k<4;k++){
    const a=k*half,ox=sin(a)*span,oz=cos(a)*span;
    m.frame(ox,0,oz,a);detail.face(ox,0,oz,a);
    for(let i=0;i<4;i++){
      const u=posts[i];
      if(!(k%2&&(i===0||i===3))){
        m.post(u,0,deck,4.734,.219,red);
        detail.add('columnBase',u,deck,0,.253);
        detail.add('corbel',u,deck+4.728,0,.61);
      }
      if(i===3)continue;
      const mid=.5*(u+posts[i+1]),gap=posts[i+1]-u;
      detail.add('beam',mid,deck+4.466,.184,(gap-.274)/6,.694,.71);
      m.strut([u+.078,deck+3.844,0],[u+.799,deck+4.342,0],.143,.161,gum);
      m.strut([posts[i+1]-.078,deck+3.844,0],[posts[i+1]-.799,deck+4.342,0],.143,.161,gum);
    }
    box(red,0,deck+4.558,0,7.45,.451,.367,PAINT);
    box(ink,0,deck+4.243,0,7.423,.193,.453);
    box(glass,0,deck+5.423,.746,8.738,.227,.249,PAINT);
    box(red,0,deck+5.531,1.444,9.843,.146,.257,PAINT);
    if(k%2===0)for(const f of signs){
      const x=f*2.684;
      box(ink,x,deck+4.178,.539,.124,.137,1.584);
      detail.add('lantern',x,deck+3.259,1.147,.393);
      m.site.lights.push([ox+cos(a)*x+sin(a)*1.147,deck+3.259,oz-sin(a)*x+cos(a)*1.147,.393]);
    }
    const fw=5.699;
    const depth=fw*.5-span;
    box(0xc5b598,0,upper+.942,depth-.177,fw,2.635,.21,LIME);
    box(red,0,upper+.276,depth,fw+.112,.62,.203,PAINT);
    box(gum,0,upper+.594,depth+.086,fw+.12,.113,.201);
    box(red,0,upper+2.278,depth,fw+.425,.575,.329,PAINT);
    box(glass,0,upper+2.873,depth+.204,fw+.639,.716,.345,PAINT);
    for(let j=-1;j<=1;j++){
      m.screen(j*fw/3,upper+1.362,depth-.026,fw/3-.149,1.384,0xb3996f);
      detail.add('beam',j*fw/3,upper+2.218,depth+.187,.254,.704,.493);
    }
    for(let i=0;i<4;i++){
      const u=fw*(i/3-.5);
      box(red,u,upper+1.115,depth,.189,2.433,.261,PAINT);
      detail.add('corbel',u,upper+2.596,depth,.448);
    }
    box(ink,0,cornice-.388,depth+1.264,fw+2.642,.16,.134);
    if(k===0){
      box(black,0,upper+1.85,depth+.256,2.626,1.124,.216);
      for(const f of signs)box(amber,0,upper+1.85+.513*f,depth+.367,2.712,.052,.076,METAL);
    }
  }
  m.reset();
  box(ink,0,deck+4.616,0,7.184,.14,7.184);
  hippedRoof(m,detail,pitch,11.12,11.12,2.135,tile,green,5.69,5.69);
  hippedRoof(m,detail,cornice,9.93,9.93,3.848,tile,green);
  // A small keeper below the ridge covers the square attic.
  m.solid(0,deck+4.422,0,7.231,10.522,7.231,'tower-attic');
  return {geometry:m.finish(),site:m.site,plan:{label:bell?'鐘樓':'鼓樓',
    board:{width:2.465,height:.958,localY:upper+1.85,localZ:3.228}}};
}
