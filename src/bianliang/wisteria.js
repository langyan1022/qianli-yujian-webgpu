import * as T from 'three/webgpu';
import {joinery,signs,ink,oak,gum,brass,METAL,STONE} from '../world/landmark-joinery.js';
import {twigWind} from '../tsl/orchard-node.js';
import {createSeededRng} from './bianliang-static-merge.js';
import {hang} from './music-gate.js';

const {sin,cos,PI}=Math;
const spacing=3.342,rim=2.13,tie=3.427;
const green=[0x44522e,0x556932,0x44612d,0x667538,0x899547,0x799044,0x3a512e];
const petals=[0xaa82b5,0x8e70a8,0xcab3da,0xe9ddee,0xa79cc7,0xac96ca,0x7e6598];

// Separate the soft shoots from the load-bearing wood. A single mesh
// carries every leaflet, stalk and pendant raceme on this walk. The UV
// in its second component weights the movement from root to tip.
function shoots(rng){
  const pos=[],indices=[],rgb=[],uv=[],tone=new T.Color();
  const pick=a=>a[Math.floor(rng()*a.length)];
  const v=(x,y,z,col,light,tip)=>{
    const i=pos.length/3;
    pos.push(x,y,z);
    tone.setHex(col).multiplyScalar(light);
    rgb.push(tone.r,tone.g,tone.b);
    uv.push(0,tip*.486);
    return i;
  };
  function twig(x,y,z,u,b,w,d,k){
    const a=v(x-d,y,z-d,0x513b26,.84,0);
    v(x+d,y,z+d,0x5f4a2e,.92,0);
    v(u-d,b,w-d,0x755f36,.81,k);
    v(u+d,b,w+d,0x866e3e,.94,k);
    indices.push(a,a+2,a+1,a+1,a+2,a+3);
  }
  function sprig(x,y,z,theta,L,dy){
    const dx=L*cos(theta),dz=L*sin(theta);
    twig(x,y,z,x+dx,y+dy,z+dz,.006,.57);
    const c=pick(green);
    for(let i=0;i<9;i++){
      const f=.16+i*.104,s=i%2?1:-1;
      const a=theta+(i===8?0:s*(1.32-.68*f+.22*rng()));
      const b=.136+.083*rng(),h=.171*rng()-.082;
      const w=.035+.033*rng(),u=x+dx*f,q=y+dy*f,t=z+dz*f;
      const r=v(u,q,t,c,.395,.57*f);
      for(const side of [-1,0,1]){
        const d=w*side;
        v(u+.47*b*cos(a)-d*sin(a),q+.57*h+.03*Math.abs(side),t+.47*b*sin(a)+d*cos(a),
          c,.741+.115*side+.41*rng(),.29+.56*f);
      }
      v(u+b*cos(a),q+h-.031,t+b*sin(a),c,1.27,.47+.53*f);
      indices.push(r,r+1,r+2,r,r+2,r+3,r+4,r+2,r+1,r+4,r+3,r+2);
    }
  }
  function flowers(x,y,z,L){
    // Long sparse tips, tighter pairs of open flowers at the shoulder.
    const theta=rng()*6.283,dx=.093*cos(theta),dz=.093*sin(theta);
    const hue=pick(petals);
    twig(x,y,z,x+dx,y-L,z+dz,.004,.972);
    for(let i=0,n=Math.ceil(51*L);i<=n;i++){
      const t=(i+.34*rng())/(n+1),s=.154+.83*t;
      const a=theta+i*2.4024+.13*rng(),r=(1.21-t*t)*(.067+.043*rng());
      const cx=cos(a)*r,cz=sin(a)*r,u=x+dx*s,q=y-L*s,w=z+dz*s;
      const k=v(u,q,w,hue,.56,s);
      const tint=rng()>.65?hue:pick(petals);
      v(u+.36*cx-.435*cz,q-.041,w+.36*cz+.435*cx,tint,.91,s);
      v(u+cx,q-.022,w+cz,tint,1.63,s);
      v(u+.36*cx+.435*cz,q-.041,w+.36*cz-.435*cx,tint,1.047,s);
      v(u+.68*cx,q-.087+.03*t,w+.68*cz,hue,.861,s);
      v(u+.31*cx,q-.065,w+.31*cz,hue,.649,s);
      indices.push(k,k+1,k+2,k,k+2,k+3,k+1,k+4,k+2,k+2,k+4,k+3,
        k+1,k+5,k+4,k+3,k+4,k+5);
    }
  }
  return {sprig,flowers,finish(){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    g.setIndex(indices);
    g.computeVertexNormals();g.computeBoundingSphere();
    const mat=new T.MeshStandardNodeMaterial({side:T.DoubleSide,vertexColors:true,roughness:.831});
    mat.positionNode=twigWind();
    const cluster=new T.Mesh(g,mat);
    cluster.name='wisteria-in-bloom';
    cluster.receiveShadow=true;
    return root=>{
      root.add(cluster);
      return eye=>{
        const d=(root.position.x-eye.x)**2+(root.position.z-eye.z)**2+(root.position.y-(eye.y??5))**2;
        cluster.visible=d<122**2;
        cluster.castShadow=d<37**2;
      };
    };
  }};
}

function stem(m,points,radius,col){
  const path=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
  const vine=new T.TubeGeometry(path,points.length*2,radius,6,false);
  m.surface(vine,col);
  vine.dispose();
}

function train(m,rng,green,s,z){
  const twist=rng()*PI;
  for(const shift of [0,1.73]){
    const path=[];
    for(let i=0;i<=24;i++){
      const t=i/24,a=t*12.86+shift+twist;
      const r=.201+.034*cos(a*1.236+z);
      const u=s*(rim+r*cos(a)+.287*(1-t)**5+.221*t**4);
      path.push([u,.078+t*3.633,z+r*sin(a)]);
      if(i>8&&i<23&&i%3===0)green.sprig(u,path.at(-1)[1],path.at(-1)[2],a+.137,.274,-.126);
    }
    stem(m,path,shift?.026:.061,shift?0x4b3925:0x5c4831);
  }
  const x=s*(rim+.327);
  m.box(0x635945,x,.082,z,.613,.211,.622,STONE);
  m.box(0x827664,x,.216,z,.591,.097,.564,STONE);
  m.box(0x514c2b,x,.267,z,.451,.034,.463,STONE);
  m.solid(x,0,z,.632,.272,.616,'wisteria-root');
}

export function arbor(seed){
  const rng=createSeededRng(seed),green=shoots(rng);
  const m=joinery(true),{box}=m;
  const reach=spacing*2+.574;
  m.solid(0,tie-.094,0,5.061,.417,reach*2,'trellis');
  for(const s of signs){
    const x=rim*s;
    for(let k=-2;k<=2;k++){
      const z=k*spacing;
      m.post(x,z,0,tie,.128,gum);
      m.bracket(x,tie-.016,z,oak,ink);
      m.strut([x,tie-.759,z],[x-s*.8,tie-.068,z],.077,.124,ink);
      if(k%2===0)train(m,rng,green,s,z);
      else hang(m,x-s*.531,tie+.131,z,.203,.235);
    }
    box(ink,x,tie+.015,0,.227,.219,reach*2);
    box(oak,x,tie+.153,0,.193,.081,reach*2-.128);
    for(const t of signs)box(brass,x,tie+.02,t*reach,.179,.163,.017,METAL);
  }
  for(let i=-12;i<=12;i++){
    const z=i*spacing/6;
    box(i%6?oak:gum,0,tie+.186,z,5.36,.147,i%6?.083:.176);
  }
  for(let i=-4;i<=4;i++)box(i%2?ink:gum,i*.595,tie+.257,0,.075,.078,reach*2-.283);
  // Follow the same knots for the branches and their flowers. Let
  // longer trusses hang over the sides, well above a walker's head.
  for(let i=-5;i<=5;i++){
    const path=[],direction=i<0?-1:1;
    const a=rng()*PI;
    for(let j=0;j<=36;j++){
      const x=.493*i+.288*sin(.58*j+a),z=(j-18)*.393*direction;
      const y=tie+.356+.061*cos(j*.738+a);
      path.push([x,y,z]);
      const orient=a+2.442*j;
      for(let k=0;k<2;k++)green.sprig(x,y,z,orient+PI*k,.415+.348*rng(),.381*rng()-.119);
      if(rng()<(Math.abs(i)>=4?.571:.284)){
        green.flowers(x,y,z,.453+rng()**.84*(Math.abs(i)>3?.674:.481));
      }
    }
    stem(m,path,.026+.02*rng(),i%2?0x52412a:0x604925);
  }
  for(let i=-2;i<=2;i++){
    const points=[];
    for(let k=-10;k<=10;k++)points.push([k*.257,tie+.398+.04*sin(k*.9),i*spacing+.18*cos(.82*k)]);
    stem(m,points,.048,0x483622);
  }
  return {geometry:m.finish(),site:m.site,bind:green.finish()};
}
