import {attribute,mix,positionLocal,select} from 'three/tsl';
import {rose as roseScale,raceme,shed} from '../tsl/seasonal-foliage.js';
import {SongStandardNodeMaterial} from '../tsl/material-base.js';
import * as T from 'three/webgpu';
import { home } from './retreat-plan.js';

const {cos,sin,PI}=Math;
const V=(x,y,z)=>new T.Vector3(x,y,z);

// Merge the canes, leaflets and individual petals into a single opaque
// batch. The underside is visible while walking under the arch and pergola.
export function climbers(parent){
  const pos=[],rgb=[],indices=[],anchors=[];
  let pivot,kind=0;
  let seed=219744;
  const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296;
  const tone=new T.Color();
  function vertex(p,color,k=1){
    const n=pos.length/3;
    pos.push(p.x,p.y,p.z);
    if(kind)anchors.push(pivot.x,pivot.y,pivot.z,kind);
    else anchors.push(p.x,p.y,p.z,0);
    tone.setHex(color).multiplyScalar(k);
    rgb.push(tone.r,tone.g,tone.b);
    return n;
  }
  function twig(a,b,r,color){
    const axis=b.clone().sub(a).normalize();
    const u=axis.clone().cross(Math.abs(axis.y)<.96?V(0,1,0):V(1,0,0)).normalize();
    const v=axis.clone().cross(u);
    const n=pos.length/3;
    for(let j=0;j<5;j++){
      const t=2*PI*j/5;
      const d=u.clone().multiplyScalar(cos(t)*r).addScaledVector(v,sin(t)*r);
      const k=n+2*j,l=n+(2*j+2)%10;
      vertex(a.clone().add(d),color,.795);
      vertex(b.clone().addScaledVector(d,.913),color);
      indices.push(k,l,k+1,k+1,l,l+1);
    }
  }
  function leaf(p,a,f,dy,color){
    pivot=p;kind=1;
    const d=V(cos(a),dy,sin(a)).normalize().multiplyScalar(f);
    const w=V(-sin(a),rnd()*.36-.18,cos(a)).multiplyScalar(.262*f);
    const q=p.clone().addScaledVector(d,.479);
    const h=q.clone().add(V(0,.177*f,0));
    const n=vertex(p,color,.438);
    vertex(h,color,1.18);
    vertex(q.clone().add(w),color,.81);
    vertex(p.clone().add(d),color,1.147);
    vertex(q.clone().sub(w),color,.796);
    indices.push(n,n+2,n+1,n+1,n+2,n+3,n+3,n+4,n+1,n+1,n+4,n);
    kind=0;
  }
  function spray(p,a,k){
    const q=p.clone().add(V(.269*k*cos(a),(.367*rnd()-.279)*k,.269*k*sin(a)));
    twig(p,q,.0063*k,0x5b642c);
    for(let i=0;i<7;i++){
      const o=p.clone().lerp(q,(i+1)/7);
      leaf(o,a+(i===6?0:(i%2?1:-1)*(.86+.665*rnd())),(.123+.112*rnd())*k,
        .71*rnd()-.627,[0x668334,0x77a04b,0x476831,0x73963e,0x92ad49][Math.floor(5*rnd())]);
    }
  }
  function rose(p,angle,size){
    pivot=p;kind=2;
    const w=V(cos(angle),0,sin(angle));
    const normal=V(-sin(angle),rnd()*.876-.128,cos(angle)).normalize();
    const v=normal.clone().cross(w);
    const pink=rnd();
    const petal=pink<.256?0xfff1da:pink<.664?0xffb8b5:0xec8091;
    const radial=(a,r,h)=>p.clone().addScaledVector(normal,h*size)
      .addScaledVector(w,cos(a)*size*r).addScaledVector(v,sin(a)*size*r);
    for(let i=0;i<14;i++){
      const a=i*2.39996;
      const r=1-i*.055,h=.126+.036*i;
      const n=vertex(radial(a,r*.093,h-.322),0xb44954);
      vertex(radial(a-.523,r*.752,h-.124),petal,.81);
      vertex(radial(a-.308,r,h+.071),petal,1.216);
      vertex(radial(a+.276,r,h+.104),petal,1.286);
      vertex(radial(a+.546,r*.761,h-.094),petal);
      vertex(radial(a,r*.63,h-.199),petal,.69);
      indices.push(n,n+1,n+5,n+1,n+2,n+5,n+2,n+3,n+5,n+3,n+4,n+5,n+4,n,n+5);
    }
    const n=vertex(radial(0,0,.669),0xfde497);
    for(let i=0;i<6;i++){
      vertex(radial(i*PI/3,.143,.623),0xd7882c);
      indices.push(n,n+1+i,n+1+(i+1)%6);
    }
    kind=0;
  }
  function wisteria(p,length){
    pivot=p;kind=3;
    const color=[0xc3a9ec,0xb39add,0x977acf,0xbba8ee][Math.floor(rnd()*4)];
    const drift=V(rnd()*.172-.086,0,rnd()*.223-.11);
    const stem=t=>p.clone().addScaledVector(drift,t*t).add(V(0,-length*t,0));
    for(let k=0;k<4;k++)twig(stem(k*.25),stem((k+1)*.25),.0061-k*.0011,0x6e813c);
    const count=length*46;
    for(let j=0;j<count;j++){
      const t=j/count,a=j*2.4;
      const f=(.066+.059*rnd())*(1-.763*t);
      const o=stem(t);
      const d=V(cos(a),-.786-.82*t,sin(a)).multiplyScalar(f);
      const w=V(-sin(a),.13,cos(a)).multiplyScalar(.581*f);
      const q=o.clone().add(d);
      const top=q.clone().add(V(0,f*.314,0));
      const n=vertex(o,0x75519d);
      vertex(q.clone().sub(w),color,.893);
      vertex(top.clone().addScaledVector(d,.221),color,1.273);
      vertex(q.clone().add(w),color,.956);
      vertex(q.clone().add(V(0,-.61*f,0)),0xe9d7ff,1.056);
      vertex(o.clone().addScaledVector(d,.8),0x775bbb);
      indices.push(n,n+2,n+1,n,n+3,n+2,n+1,n+2,n+5,n+2,n+3,n+5,n+3,n+4,n+5,n+5,n+4,n+1,n+4,n,n+1,n,n+4,n+3);
    }
    kind=0;
  }
  // The rose runners climb opposite jambs at different speeds. Keep the
  // underside of the central span above a standing figure and ponytail.
  for(const side of [-1,1])for(let k=0;k<3;k++){
    const base=-6.68+(k===1?.314:-.318);
    let a=V(side*1.55,0,base);
    const length=k===0?1.88:k===1?1.63:1.002;
    for(let j=1;j<33;j++){
      const t=Math.max(0,j-12)*length/20;
      const radius=1.554+.077*cos(j*.98+4*k);
      const b=V(side*cos(t)*radius,Math.min(j/12,1)*1.657+sin(t)*radius,base+.092*sin(j*.98+4*k));
      twig(a,b,.026-j*.00051,0x62492a);
      if(j>1&&rnd()>.273)spray(b,PI*(k===1?.5:1.5)+rnd()*3.246-1.623,.674+.227*rnd());
      if(j>3&&rnd()>.692){
        const p=b.clone().add(V(.187*rnd()-.089,.204*rnd()-.027,(k===1?1:-1)*.181));
        twig(b,p,.006,0x596e32);
        rose(p,(k===1?0:PI)+.876*rnd()-.457,.071+rnd()*.058);
      }
      a=b;
    }
  }
  for(let i=0;i<4;i++){
    const x=i%2?-7.467:-5.526,z=i<2?-5.551:-2.71;
    let a=V(x,.015,z);
    for(let j=1;j<=16;j++){
      const b=V(x+.112*cos(j*.969+i),j*.173,z+.111*sin(j*.969+i));
      twig(a,b,.034,0x705030);
      if(j>1&&rnd()>.417)spray(b,rnd()*PI*2,.917);
      a=b;
    }
    for(let k=0;k<3;k++){
      let prev=a;
      const dx=((i%2?1:-1)*(1.427+rnd()*1.05)),dz=(i<2?1:-1)*(.247+k*1.193);
      for(let j=1;j<=14;j++){
        const p=V(x+j*dx/14+.172*sin(j+2*k),2.842+.064*sin(j*2+k),z+j*dz/14);
        twig(prev,p,.023-.00102*j,0x765031);
        spray(p,rnd()*PI*2,1.036+.513*rnd());
        if(rnd()>.69)wisteria(p,.426+rnd()*.834);
        prev=p;
      }
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  g.setIndex(indices);g.computeVertexNormals();g.computeBoundingSphere();
  // Scale each flower or leaf about its attachment; retain the woody canes
  // all year, even when the hanging wisteria has receded into the trellis.
  g.setAttribute('budAnchor',new T.Float32BufferAttribute(anchors,4));
  const pin=attribute('budAnchor','vec4');
  const open=select(pin.w.lessThan(1.5),shed.mul(.94).oneMinus(),
    select(pin.w.lessThan(2.5),roseScale,raceme));
  const mat=new SongStandardNodeMaterial({side:T.DoubleSide,vertexColors:true,roughness:.799,snowProfile:'leaves'});
  mat.positionNode=mix(pin.xyz,positionLocal,open);
  const vines=new T.Mesh(g,mat);
  vines.castShadow=vines.receiveShadow=true;
  vines.position.set(home.x,home.y,home.z);
  vines.name='tinglan-wisteria-and-roses';
  parent.add(vines);
}
