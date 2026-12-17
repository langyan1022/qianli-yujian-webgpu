import * as THREE from 'three/webgpu';
import {
  Fn,abs as magnitude,clamp,dot,float,length,max as greater,positionGeometry,positionLocal,
  sin as wave,smoothstep,uniform,vec3,
} from 'three/tsl';
import {GLOBAL_WIND_UNIFORMS} from '../wind-field.js';
import {part} from './painted-part.js';
import {bankClearance} from './pond-family.js';

const {PI,sin,cos,abs,min,max,hypot}=Math;
const noise=t=>THREE.MathUtils.euclideanModulo(sin(314.837*t+1.211)*2669.31,1);

// Folded blades grow in fans around a rhizome. The outer ones bend
// back into the water. Leave old straw among the current year's shoots.
function sedges(seed,tall){
  const positions=[],uv=[],indices=[],rgb=[];
  function vertex(x,y,z,t,u,tone){
    positions.push(x,y,z);
    uv.push(u,t);
    rgb.push(tone.r,tone.g,tone.b);
  }
  for(let i=0;i<(tall?39:31);i++){
    const n=seed+13.18*i,a=PI*2*noise(n+.771);
    const r=.232*Math.sqrt(noise(n));
    const u=cos(a),v=sin(a);
    const x=r*u,z=r*v;
    const dry=noise(n+1.21)<.233;
    const h=(tall?.981:.51)*(1.152-r*2.38)*(.504+.642*noise(n+2.231));
    const w=(.007+noise(n+7.18)*.012)*(tall?1:.67);
    const reach=(.117+r*1.61)*(.641+.433*noise(n+3.95));
    const fall=r>.189?max(.126,h*.71):.016;
    const start=positions.length/3;
    const tint=new THREE.Color(dry?0x89643a:0x445025);
    const tip=new THREE.Color(dry?0xe9cc86:0xb7ba59).multiplyScalar(.61+.41*noise(n+.297));
    const segments=tall?5:4;
    for(let j=0;j<=segments;j++){
      const t=j/segments;
      const height=-.166+t*(h+.166)-fall*t**3;
      const d=reach*t*t,twist=t*.841;
      const span=w*(1.112-t*t);
      const tone=tint.clone().lerp(tip,t*.921).multiplyScalar(.484+t*.633);
      for(let s=-1;s<=1;s++){
        const across=span*s;
        const fold=s?0:span*.436;
        vertex(x+u*(d+fold)-sin(a+twist)*across,height,
          z+v*(d+fold)+cos(a+twist)*across,t,(s+1)*.5,tone);
        if(j&&s>-1){
          const p=start+3*j+s+1;
          indices.push(p-4,p-3,p,p-4,p,p-1);
        }
      }
    }
  }
  const g=new THREE.BufferGeometry();
  g.setIndex(indices);
  g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.computeVertexNormals();
  if(!tall)return g;
  return part((_,place)=>{
    place(g,0x849047,0,0,0);
    for(let k=0;k<4;k++){
      const a=seed+3.67*k,x=.169*cos(a),z=.169*sin(a);
      const h=.823+.376*noise(a+.151);
      const lean=.168*sin(4.99*a);
      const stem=(w1,w2,l,y,color)=>{
        place(new THREE.CylinderGeometry(w1,w2,l,6),color,x,y*cos(lean),z+y*sin(lean),lean);
      };
      stem(.004,.008,h+.33,(h+.04)*.5,0x778237);
      stem(.013,.014,.17,h,0x562e18);
      stem(.001,.004,.116,h+.135,0xc29454);
    }
  });
}

// A notched, radial leaf and two rings of petals. The small pad clusters
// sit well inside the bank and outside the flock's usable water.
function lilies(){
  const p=[],rgb=[],uv=[],ids=[];
  function radial(x,y,z,n,m,start,stop,point){
    const i0=p.length/3;
    for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
      const a=start+(stop-start)*i/n,t=j/m;
      const [u,h,v,c]=point(a,t);
      p.push(x+u,y+h,z+v);
      rgb.push(c.r,c.g,c.b);
      uv.push(i/n,t);
      if(!j||!i)continue;
      const q=i0+j*(n+1)+i;
      ids.push(q-n-2,q-n-1,q,q-n-2,q,q-1);
    }
  }
  for(let i=0;i<7;i++){
    const a=2.397*i,d=.165*Math.sqrt(i),r=.114+.047*noise(a+.11);
    const x=cos(a)*d,z=sin(a)*d;
    const green=new THREE.Color(i%3===1?0x657833:0x477453);
    radial(x,.00283+i*.000416,z,24,3,a+.161,a+PI*2-.161,(v,t)=>{
      const l=t*r*(1+.08*sin(3*v+5*i));
      const y=.009*t*t+.0027*cos(v*6.41)*t;
      const shade=green.clone().multiplyScalar(.746+.286*t+.098*cos(8*v));
      return [cos(v)*l,y,sin(v)*l,shade];
    });
  }
  for(let i=0;i<17;i++){
    const a=i*PI*.7913,k=i<9?1:.69;
    radial(.063,.046,.058,4,3,a-.572,a+.572,(v,t)=>{
      const u=a+(v-a)*(.02+sin(PI*t));
      const r=.012+t*.079*k;
      const h=.085*t*t/k-.023*t;
      const shade=new THREE.Color(0xd09d53).lerp(new THREE.Color(0xf6e8cd),min(1,t*2.1));
      return [cos(u)*r,h,sin(u)*r,shade];
    });
  }
  const g=new THREE.BufferGeometry();
  g.setIndex(ids);
  g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.computeVertexNormals();
  return g;
}

function margins(site,forms,fields){
  const {banks:[ring],x,z,water,stage,seed,family}=site;
  const sets=forms.map(geometry=>({geometry,transforms:[]}));
  const p=new THREE.Object3D();
  const petal=new THREE.Vector3();
  function place(kind,a,b,yaw,w,h){
    if(abs((a-stage.x)*stage.c-(b-stage.z)*stage.s)<stage.kit.half+.799&&
       abs((a-stage.x)*stage.s+(b-stage.z)*stage.c)<stage.kit.end+1.66)return;
    // A raised strip can be above the water even inside the wet outline.
    // Shift the roots a little towards the bed before testing clearances.
    const d=hypot(a-x,b-z);
    if(fields&&!fields.flooded(a,b)&&d>.29){
      a+=(x-a)*.229/d;
      b+=(z-b)*.229/d;
    }
    if(fields&&!fields.flooded(a,b))return;
    if(family&&hypot(a-x,b-z)<family.limit+.461+(kind===2?.57:.339)*w)return;
    p.position.set(a,water,b);
    p.scale.set(w,h,w);
    p.rotation.y=yaw;
    p.updateMatrix();
    if(kind===2&&fields){
      const pos=forms[kind].attributes.position;
      for(let i=0;i<pos.count;i++){
        petal.fromBufferAttribute(pos,i).applyMatrix4(p.matrix);
        if(!fields.flooded(petal.x,petal.z))return;
      }
    }
    sets[kind].transforms.push(p.matrix.clone());
  }
  for(let i=0;i<ring.length;i++){
    const [ax,az]=ring[i],[bx,bz]=ring[(i+1)%ring.length];
    const n=13.77*seed+i;
    const dx=bx-ax,dz=bz-az;
    const d=hypot(x-ax,z-az);
    const r=(x-ax)/d,s=(z-az)/d;
    // Alternate stretches of open shore with dense stands.
    const damp=.517+.28*sin(seed+i*.353)+.134*cos(i*.618+seed*3.1);
    if(noise(n+.131)>damp)continue;
    const t=noise(n+.714),yaw=PI*2*noise(n+.562);
    const w=.482+.778*noise(n+.746);
    const tall=noise(n+.265)<.313;
    const inset=tall?.126:.056;
    place(tall?0:1,ax+t*dx+r*inset,az+t*dz+s*inset,yaw,w,.547+w*.394);
    if(damp>.691&&noise(n+.41)>.42){
      const reach=.88+noise(n+.312)*.785;
      const w=1.174-.48*noise(n+.966);
      // At a pointed inlet an adjacent edge can be closer than the
      // one we sampled. Keep the entire rosette in the water.
      for(let j=0;j<4;j++){
        const inset=reach+.22*j,a=ax+r*inset,b=az+s*inset;
        if(inset>=d||bankClearance(a,b,ring)<w*.589+.01)continue;
        place(2,a,b,-yaw,w,.877);
        break;
      }
    }
  }
  return sets.filter(g=>g.transforms.length);
}

export function pondMargins(root,sites,fields){
  const forms=[sedges(8.411,true),sedges(3.15,false),lilies()];
  forms[2].name='water-lilies';
  const sets=sites.map(p=>p.margins=margins(p,forms,fields));
  const visitor=uniform(new THREE.Vector3(0,1e4,0));
  const mat=new THREE.MeshStandardNodeMaterial({vertexColors:true,roughness:.828,side:THREE.DoubleSide});
  const {uWindDir,uWindTime,uWindStrength}=GLOBAL_WIND_UNIFORMS;
  mat.positionNode=Fn(()=>{
    const tip=clamp(positionGeometry.y,0,1);
    const phase=dot(positionLocal.xz,uWindDir).mul(1.697);
    const wavelet=wave(phase.sub(uWindTime.mul(2.12))).mul(.073).add(.051);
    const bend=tip.mul(tip).mul(uWindStrength).mul(wavelet);
    const away=positionLocal.sub(visitor);
    const r=length(away.xz);
    const contact=float(1).sub(smoothstep(.141,.69,r))
      .mul(float(1).sub(smoothstep(1.27,1.9,magnitude(away.y))));
    const shift=away.xz.div(greater(.026,r)).mul(tip).mul(contact).mul(.537).add(uWindDir.mul(bend));
    return positionLocal.add(vec3(shift.x,tip.mul(contact).mul(-.437),shift.y));
  })();
  const items=[],layers=[];
  for(const [k,geometry] of forms.entries()){
    const records=[];
    for(const group of sets.flat())if(group.geometry===geometry)records.push(...group.transforms);
    if(!records.length)continue;
    const layer=new THREE.InstancedMesh(geometry,mat,records.length);
    layer.name=['pond-cattails','pond-sedges','pond-lilies'][k];
    layer.userData.noConsolidate=true;
    layer.castShadow=k===0;
    layer.receiveShadow=true;
    layer.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    layer.visible=false;
    layer.count=0;
    root.add(layer);
    layers.push(layer);
    items.push({layer,records,order:[],range:k===0?78:52});
  }
  function step(viewer,dt,hero){
    if(hero)visitor.value.copy(hero);
    else visitor.value.y=1e4;
    if(!viewer)return;
    for(const {layer,records,order,range} of items){
      let count=0,dirty=false;
      for(let j=0;j<records.length;j++){
        const e=records[j].elements;
        if((e[12]-viewer.x)**2+(e[14]-viewer.z)**2+(e[13]-viewer.y)**2>range**2)continue;
        if(order[count]!==j){
          order[count]=j;
          layer.setMatrixAt(count,records[j]);
          dirty=true;
        }
        count++;
      }
      if(!dirty&&count===layer.count)continue;
      layer.count=count;
      layer.visible=count>0;
      if(count){
        layer.instanceMatrix.needsUpdate=true;
        layer.computeBoundingSphere();
      }
    }
  }
  return {layers,step};
}
