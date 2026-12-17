import * as T from 'three/webgpu';
import { noise, mountain, curtainZ, portalHeight, smooth, lerp, poolMetric, riverX, riverWidth } from './survey.js';

const {abs,sin,max,min}=Math;

// The same diagonal is used by the height sampler and the rendered face.
export function grid(columns,rows,plot,flip=false){
  const p=new Float32Array((columns+1)*(rows+1)*3);
  const uv=new Float32Array((columns+1)*(rows+1)*2);
  const triangles=[];
  let n=0;
  for(let j=0;j<=rows;j++)for(let i=0;i<=columns;i++){
    const a=i/columns,b=j/rows;
    const pt=plot(a,b,i,j);
    p.set(pt,n*3);
    uv[2*n]=a;uv[2*n+1]=b;
    if(i&&j){
      const k=n-columns-2;
      if(!flip)triangles.push(k,n-1,k+1, n-1,n,k+1);
      else triangles.push(k,k+1,n-1, n-1,k+1,n);
    }
    n++;
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.BufferAttribute(p,3));
  g.setAttribute('uv',new T.BufferAttribute(uv,2));
  g.setIndex(triangles);
  g.computeVertexNormals();
  g.computeBoundingBox();
  return g;
}

function coordinates(sections,distant){
  const t=[sections[0]];
  for(let i=1;i<sections.length;i++){
    const [b,n]=sections[i],a=t.at(-1);
    const steps=distant?Math.max(2,Math.round(n*.235)):n;
    for(let k=1;k<=steps;k++)t.push(lerp(a,b,k/steps));
  }
  return t;
}

function locate(a,n){
  let lo=0,hi=a.length-1;
  while(lo+1<hi){
    const m=(lo+hi)>>>1;
    if(n<a[m])hi=m;
    else lo=m;
  }
  return lo;
}

function topography(xs,ds,back,trail){
  const w=xs.length;
  const g=grid(w-1,ds.length-1,(_a,_b,i,j)=>{
    const x=xs[i],z=curtainZ(x)+(back?-ds[j]:ds[j]);
    const y=mountain(x,z,back,trail);
    return [x,y,z];
  },back);
  const p=g.attributes.position;
  function at(x,z){
    const i=locate(xs,x),u=(x-xs[i])/(xs[i+1]-xs[i]);
    const d=abs(z-lerp(p.getZ(i),p.getZ(i+1),u));
    const j=locate(ds,d),v=(d-ds[j])/(ds[j+1]-ds[j]);
    const k=i+j*w;
    if(u+v<=1)return (1-u-v)*p.getY(k)+u*p.getY(k+1)+v*p.getY(k+w);
    return (u+v-1)*p.getY(k+w+1)+(1-u)*p.getY(k+w)+(1-v)*p.getY(k+1);
  }
  const seam=i=>p.getY(i);
  return {g,at,seam};
}

function precipice(xs,front,rear,far){
  return grid(xs.length-1,far?23:111,(_a,b,i)=>{
    const x=xs[i];
    const low=max(front.seam(i),portalHeight(x)),high=rear.seam(i);
    if(abs(x)>78)return [x,front.seam(i),curtainZ(x)];
    const ht=lerp(low,high,b);
    const mask=Math.pow(max(0,sin(b*Math.PI)),.627);
    const overhang=1.47*noise(x*.17,ht*.054)+.422*noise(x*.816,ht*.139);
    const plate=sin(ht*.498+x*.094)+.522*sin(ht*1.113-x*.26);
    // The recessed grotto is cut into the solid front face. Keep the
    // ends of the vertical section welded to the lip and mouth.
    return [x+mask*min(.215,abs(x)*.012)*noise(x*.145,ht*.264),
      ht+.58*mask*noise(x*.063,ht*.073),
      curtainZ(x)+mask*(overhang+plate*.36+abs(x)*.028)];
  },true);
}

function pigment(g,far,wall){
  const p=g.attributes.position,n=g.attributes.normal;
  const colour=new Float32Array(3*p.count),land=new Float32Array(3*p.count);
  const moss=new T.Color(far?0x4b7750:0x799955);
  const grass=new T.Color(far?0x789555:0xadb762);
  const rock=new T.Color(far?0x536669:0x786e5f);
  const deep=new T.Color(far?0x194746:0x4d5d53);
  const c=new T.Color(),v=new T.Color();
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),z=p.getZ(i),y=p.getY(i);
    const l=noise(x*.041+3.1,z*.047-y*.013);
    const fine=noise(x*.389+y*.106,z*.267);
    const green=wall?0:smooth(n.getY(i)+.15*l+.068*fine,.538,.911);
    const moisture=wall?1-smooth(abs(x+1.42),9,21):1-smooth(y,0,4.3);
    const shade=(.92+.18*l+.092*fine)*(.813+smooth(y,0,120)*.229);
    c.copy(rock).lerp(deep,.624-.287*l).lerp(v.copy(moss).lerp(grass,.384+l*.36),green);
    c.multiplyScalar(shade*(1-.27*moisture)).toArray(colour,i*3);
    const bank=wall?0:max(1-smooth(abs(poolMetric(x,z)-1),.059,.239),
      z>7?1-smooth(abs(abs(x-riverX(z))-riverWidth(z)),.73,2.8):0);
    land.set([green,bank,moisture],3*i);
  }
  g.setAttribute('color',new T.BufferAttribute(colour,3));
  g.setAttribute('habitat',new T.BufferAttribute(land,3));
}

export function surveyIsland(trail=null,distant=false){
  // Dense quadrants on the walking route and around the mouth. The ridge
  // and sea apron are gradually coarser, without neighbouring T-junctions.
  const xs=coordinates([-223,[-96,70],[-49,51],[-14.23,66],[17.23,90],[65,83],[126,82],[225,55]],distant);
  const fd=coordinates([0,[39,95],[87,86],[183,73],[245,19]],distant);
  const rd=coordinates([0,[32,41],[175,166],[260,38]],distant);
  const front=topography(xs,fd,false,trail);
  const rear=topography(xs,rd,true,trail);
  const cliff=precipice(xs,front,rear,distant);
  pigment(front.g,distant,false);
  pigment(rear.g,distant,false);
  pigment(cliff,distant,true);
  function ground(x,z){
    if(x<=xs[0]||x>=xs.at(-1)||z< -269||z>211)return -5.25;
    const i=locate(xs,x),u=(x-xs[i])/(xs[i+1]-xs[i]);
    const edge=lerp(curtainZ(xs[i]),curtainZ(xs[i+1]),u);
    return z<edge?rear.at(x,z):front.at(x,z);
  }
  function mesh(root,mat){
    const parts=[];
    for(const [name,geo] of [['foothills',front.g],['ridge',rear.g],['cliff',cliff]]){
      const node=new T.Mesh(geo,mat);
      node.name='huaguo-'+name;
      node.receiveShadow=!distant;
      node.castShadow=!distant;
      root.add(node);
      parts.push(node);
    }
    return parts;
  }
  return {ground,mesh,front:front.g,rear:rear.g,cliff};
}
