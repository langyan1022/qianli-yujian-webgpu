import * as THREE from 'three/webgpu';
import {part} from './painted-part.js';
import {loft,markings,featherMap,comb} from './pond-plumage.js';

const {PI,sin,cos,min,max,abs,hypot}=Math;
const sides=[-1,1];
const color=c=>new THREE.Color(c);

// Separate scalloped coverts following the round of the wing. A single
// curved shell per feather is enough, as the back is buried in the wing.
function covert(m,male,i,j){
  const p=[],rgb=[],uv=[],indices=[];
  const dark=color(male?0x8b7964:0x563b28);
  const buff=color(male?0xded5b9:0xe1b77b);
  const root=.087-.047*i-.012*cos(j*.671+i);
  const span=.091+.013*i;
  for(let k=0;k<=7;k++){
    const f=k/7,z=root-span*f;
    const curve=(z+.035)/.177;
    const rise=Math.sqrt(max(.022,1-curve*curve));
    const width=.242*(.032+(1-f)**.347);
    for(let a=0;a<=6;a++){
      const t=(a-3)/3;
      const angle=.058+j*.23+i*.046+t*width;
      const lift=.0021*(1-t*t)+.0009*(3-i)+.0029*sin(PI*f);
      const x=.051+.192*(z+.081)+(.037*rise+lift)*sin(angle);
      const y=.078+.164*(z+.068)+(.047*rise+lift)*cos(angle);
      const c=dark.clone().lerp(buff,(k===7||abs(t)>.87)?.881:(a===3?.476:male?.404:.129));
      c.multiplyScalar(1+.147*sin(j*13.8+i));
      p.push(x*m,y,z);
      rgb.push(c.r,c.g,c.b);
      uv.push(f*.53,t*.12);
      if(!k||!a)continue;
      const n=k*7+a;
      if(m>0)indices.push(n-8,n-7,n,n-8,n,n-1);
      else indices.push(n-8,n,n-7,n-8,n-1,n);
    }
  }
  const g=new THREE.BufferGeometry();
  g.setIndex(indices);
  g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.computeVertexNormals();
  return g;
}

function mallard(kind){
  const male=kind==='drake',young=kind==='down';
  const dark=male?0x393d39:young?0x57412f:0x513828;
  const light=male?0xded9c2:young?0xf8da83:0xdcb97c;
  const back=male?0x7c7465:young?0x795030:0x6a4630;
  const breast=male?0x7e3d29:young?0xffdc87:0xb68b59;
  const body=part((_,place)=>{
    const {bulge,trace}=markings(place);
    place(loft([
      [-.267,.094,.002,.001],[-.226,.069,.043,.024],[-.155,.047,.073,.062],
      [-.082,.039,.096,.085],[.016,.031,.102,.087],[.097,.027,.088,.084],
      [.162,.034,.063,.065],[.19,.042,.028,.028],[.194,.043,.001,.001],
    ],32,(v,x,y,z,i,j)=>{
      const a=z>.062?breast:z<-.15?dark:light;
      const s=sin(i*132.13+j*1132.77+sin(i*91.22+j*12.33)*17.46);
      const base=color(a).lerp(color(back),max(0,min(1,(v-.14)*2.33)));
      if(!male&&y>0&&s<-.32)base.lerp(color(dark),young?.096:.423);
      if(z<-.143&&abs(v)<.235)base.lerp(color(light),.57);
      return base.multiplyScalar(.975+s*(male?.065:.15));
    },5),0xffffff,0,0,0);
    for(const side of sides){
      const m=side;
      if(young){
        bulge(dark,.059*m,.073,-.064,.028,.033,.084,.242,.169*m);
        bulge(light,.076*m,.067,-.045,.014,.019,.027);
        bulge(light,.064*m,.067,-.121,.012,.013,.018);
        continue;
      }
      // The outer primaries overlap, with a single band of blue
      // secondaries between cream bars (the mallard speculum).
      bulge(back,.061*m,.076,-.063,.032,.043,.128,.158,.208*m);
      for(let j=0;j<8;j++){
        const t=j/7;
        const quill=j===7||j===3?light:j>3?0x234574:j<2?dark:0x64554a;
        const y=.11-t*.061,x=(.034+.051*t)*m,z=-.131+t*.036;
        bulge(quill,x,y,z,.011,.007,.103,.128,.281*m,-.481*m);
      }
      for(let i=0;i<3;i++)for(let j=0;j<7;j++)
        place(covert(m,male,i,j),back,0,0,0);
      if(male)trace(dark,.004,[.014*m,.096,-.177],[.012*m,.123,-.204],[.008*m,.127,-.177],[.006*m,.117,-.183]);
    }
  });

  const head=part((_,place)=>{
    const {bulge,trace}=markings(place);
    const tuft=young?1.087:1;
    const crown=male?0x0d3133:dark;
    place(loft([
      [.034,-.105,.025,.025],[.072,-.109,.059,.063],[.105,-.112,.052,.052],
      [.121,-.116,.046,.046],[.128,-.121,.044,.044],[.14,-.125,.043,.045],
      [.163,-.133,.041,.044],[.182,-.145,.039,.039],[.201,-.156,.026,.026],
    ],28,(_,x,z,y,i,j)=>{
      const t=male?y>.136?0x105144:y>.129?0xfffbe4:breast:y>.122?light:breast;
      return color(t).multiplyScalar(.964+.081*cos(i*82.116+j*41.13));
    },5),light,0,0,0,-PI/2);
    place(loft([
      [-.065,.007,.002,.004],[-.049,.007,.034,.045],[-.019,.004,.048,.061],
      [.009,.002,.048,.058],[.033,-.002,.041,.047],[.048,-.006,.026,.029],[.054,-.008,.009,.014],
    ],32,(v,x,y,z,i,j)=>{
      const line=y+.004-z*.164;
      const c=male?(v>.44?crown:0x125845):v>.58||abs(line)<.009?crown:light;
      const s=sin(i*113.71+sin(j*7.53)*8.5);
      return color(c).multiplyScalar(.996+s*(young||male?.067:.163));
    },5).scale(tuft,tuft,tuft),light,0,.192,.173);
    const bill=male?0xdbb744:young?0x6b4c38:0xb06930;
    place(loft([
      [.194,.181,.009,.011],[.212,.181,.021,.024],[.234,.174,.02,.016],
      [.267,.166,.022,.009],[.283,.165,.019,.009],[.296,.164,.011,.006],[.299,.163,.001,.002],
    ],24,(v,x,y,z)=>{
      if(z>.291&&abs(x)<.008)return color(0x241f1a);
      if(v<-.21)return color(bill).multiplyScalar(.487);
      return color(!male&&!young&&v>.67&&z<.267?0x543c27:bill);
    }),bill,0,0,0);
    for(const m of sides){
      trace(0x35261b,.00145,[.019*m,.172,.221],[.02*m,.165,.248],[.021*m,.163,.272],[.015*m,.162,.289]);
      bulge(0x35251c,.009*m,.189,.237,.002,.00163,.0047,.325);
      const dx=.0457*m*tuft;
      if(!male){
        trace(dark,.0043,[dx,.196,.186],[dx*.979,.193,.155],[dx*.782,.188,.124]);
        trace(light,.0031,[dx*.94,.209,.194],[dx,.21,.168],[dx*.823,.205,.13]);
      }
      const scale=young?1.22:1;
      bulge(0xd7b975,dx,.198,.189,.00365,.00821*scale,.0083*scale,0,-.309*m);
      bulge(0x18120e,dx*1.028,.198,.189,.0042,.00727*scale,.00741*scale,0,-.311*m);
      bulge(0xfffbdf,dx*1.099,.2,.192,.00155,.00169,.00163);
    }
  });
  comb(body,young?8.21:4.37);
  comb(head,young?13.912:12.63);
  return {body,head};
}

// Two fading crests on each side, laid on the pond surface. The forward
// apex sits below the breast. Contacts with the bill disturb the actual
// reflection separately in field-mirror.
function bowWaves(){
  const p=[],uv=[],rgba=[],indices=[];
  for(const s of sides)for(let k=0;k<3;k++){
    const begin=p.length/3;
    for(let i=0;i<=18;i++){
      const u=i/18;
      const a=Math.sqrt(u);
      const y=.00273+k*.00027;
      const z=.171-.951*u-k*.118;
      const w=.024+.296*a+k*.014+.013*sin(u*9.884+1.72*k);
      const fade=(1-u)**2*(1-.21*k)*min(1,u*19);
      for(let j=0;j<4;j++){
        p.push(s*(w+(j-1.45)*(.011+.018*u)),y,z);
        uv.push(u,j/3);
        rgba.push(...(j===1?[.85,.898,.786,fade*.387]:[.046,.065,.033,j===2?fade*.474:0]));
        if(!i||!j)continue;
        const v=begin+i*4+j;
        indices.push(v-5,v-4,v,v-5,v,v-1);
      }
    }
  }
  const g=new THREE.BufferGeometry();
  g.setIndex(indices);
  g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setAttribute('color',new THREE.Float32BufferAttribute(rgba,4));
  g.computeVertexNormals();
  return g;
}

export function mallards(parent,sites){
  const groups=sites.map(p=>p.family).filter(Boolean);
  const plumage=new THREE.MeshStandardNodeMaterial({
    color:new THREE.Color(1.497,1.493,1.497),map:featherMap(),roughness:.833,vertexColors:true,
  });
  const ripple=new THREE.MeshBasicNodeMaterial({
    transparent:true,vertexColors:true,depthWrite:false,side:THREE.DoubleSide,
  });
  ripple.forceSinglePass=true;
  ripple.userData.noCastShadow=true;
  const layers=[],sets=new Map();
  function batch(label,geometry,mat,count){
    const mesh=new THREE.InstancedMesh(geometry,mat,count);
    mesh.name='pond-'+label;
    mesh.castShadow=mesh.receiveShadow=mat===plumage;
    mesh.userData.noConsolidate=true;
    mesh.frustumCulled=false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.count=0;
    mesh.visible=false;
    parent.add(mesh);
    layers.push(mesh);
    return mesh;
  }
  const ducks=groups.flatMap(g=>g.flock);
  if(!ducks.length)return {layers,step(){}};
  const wakes=batch('bow-waves',bowWaves(),ripple,ducks.length);
  for(const bird of ducks){
    const {kind}=bird;
    if(!sets.has(kind)){
      const shape=mallard(kind);
      const count=ducks.filter(b=>b.kind===kind).length;
      sets.set(kind,{
        body:batch(kind+'-body',shape.body,plumage,count),
        head:batch(kind+'-head',shape.head,plumage,count),
      });
    }
    const {body,head}=sets.get(kind);
    bird.forms=[body,head].map(layer=>({geometry:layer.geometry,matrix:new THREE.Matrix4()}));
    bird.tip=new THREE.Vector3();
  }
  const pivot=new THREE.Matrix4().makeTranslation(0,.082,.111);
  const back=pivot.clone().invert();
  const swing=new THREE.Matrix4(),wave=new THREE.Matrix4(),e=new THREE.Euler();
  const scale=new THREE.Vector3();
  function write(b,water){
    const {t,speed,yaw,tilt,nod,neck,x,z,size,travel}=b;
    const {head,body}=sets.get(b.kind);
    const stroke=sin(t*4.731+travel*7.226);
    const y=water+size*(.001+.006*sin(t*2.23)+.0027*stroke);
    const trunk=b.forms[0].matrix,skull=b.forms[1].matrix;
    trunk.makeRotationFromEuler(e.set(.071*nod+stroke*.025,yaw,tilt+.027*sin(t*2.159),'YXZ'));
    trunk.scale(scale.setScalar(size)).setPosition(x,y,z);
    swing.makeRotationFromEuler(e.set(1.045*nod+.043*sin(t*2.553)-.083*b.panic,neck,-tilt*.8,'YXZ'));
    skull.copy(trunk).multiply(pivot).multiply(swing).multiply(back);
    b.tip.set(0,.163,.295).applyMatrix4(skull);
    body.setMatrixAt(body.count++,trunk);
    head.setMatrixAt(head.count++,skull);
    if(speed>.065){
      wave.makeRotationY(yaw-tilt*.816).scale(scale.set(size,1,size*min(1.45,.306+speed*1.36)));
      wave.setPosition(x,water,z);
      wakes.setMatrixAt(wakes.count++,wave);
    }
  }
  function step(viewer,dt,hero){
    for(const m of layers)m.count=0;
    for(const g of groups){
      const {x,z,water,flock}=g;
      g.active=!!viewer&&hypot(viewer.x-x,viewer.z-z,viewer.y-water)<64+g.limit;
      if(!g.active)continue;
      g.step(min(.18,dt),hero);
      for(const b of flock)write(b,water);
    }
    for(const m of layers){
      m.visible=m.count>0;
      if(m.visible)m.instanceMatrix.needsUpdate=true;
    }
  }
  return {layers,step};
}
