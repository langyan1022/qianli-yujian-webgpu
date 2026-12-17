import * as THREE from 'three/webgpu';
import { closeStalks,tillers } from '../world/field-plants.js';
import { fieldMaterials } from '../tsl/tillers-node.js';
import { packedCourtyard } from '../tsl/settlement-node.js';

const TAU=2*Math.PI;
const heights={wheat:1.056,rape:1.13,greens:.725};

function bed({meshGroundAt},rect,index,p,uv,rgb,tri) {
  const [kind,x0,x1,z0,z1]=rect;
  const across=index%5===1||index%5===3;
  const w=across?z1-z0:x1-x0,d=across?x1-x0:z1-z0;
  const rows=Math.round(w/(kind==='wheat'?.471:.61));
  const pitch=w/rows;
  const nx=rows*2+2,nz=Math.ceil(d)+2;
  const offset=p.length/3;
  const phase=index*5.314;
  const drift=t=>.123*Math.sin(phase+t*.39)+.021*t-.05;
  const u0=across?z0:x0,v0=across?x0:z0;
  const point=(u,v)=>across?[v0+v,u0+u+drift(v)]:[u0+u+drift(v),v0+v];
  const elevation=(u,v)=>{
    const [x,z]=point(u,v);
    const y=meshGroundAt(x,z);
    const ridge=.058-.041*Math.cos(u/pitch*TAU);
    const taper=THREE.MathUtils.smoothstep(Math.min(v,d-v),0,1.41);
    return y+.057+(ridge-.057)*taper+.006*Math.sin(1.63*x+.791*z);
  };
  for(let j=0;j<=nz;j++){
    const v=j===0?-.39:j===nz?d+.39:d*(j-1)/(nz-2);
    for(let i=0;i<=nx;i++){
      const u=(i-1)*pitch*.5;
      const [x,z]=point(u,v);
      const edge=i===0||i===nx||j===0||j===nz;
      const y=edge?meshGroundAt(x,z)-.058-.012*Math.sin(x*1.62-z):elevation(u,v);
      const end=j<=1||j>=nz-1;
      const shade=(end?.659:i%2?.39:.731)*(.923+.105*Math.sin(j+phase));
      p.push(x,y,z);uv.push(u,v);rgb.push(shade,shade*.887,shade*.77);
      if(i<nx&&j<nz){
        const a=offset+j*(nx+1)+i,b=a+1,c=a+nx+1,h=c+1;
        if(across)tri.push(a,b,c,c,b,h);
        else tri.push(a,c,b,c,h,b);
      }
    }
  }
  return {rows,pitch,d,point,elevation,
    at(x,z){
      const v=(across?x:z)-v0;
      if(v<0||v>d)return;
      const u=(across?z:x)-u0-drift(v);
      if(u<0||u>w)return;
      const s=u/pitch;
      const ratio=1-Math.abs(2*(s-Math.floor(s))-1);
      const ground=meshGroundAt(x,z);
      const end=THREE.MathUtils.smoothstep(Math.min(v,d-v),0,1.41);
      return ground+.072+(.082*ratio-.04)*end+.006*Math.sin(1.63*x+.791*z);
    },
  };
}

function cropLayer(parent,kind,entries,geometry,mat,detail,district) {
  const mesh=new THREE.InstancedMesh(geometry,mat,entries.length);
  mesh.userData.wardRange=detail?[43,49]:[224,386];
  mesh.userData.detail=true;
  mesh.name=district+'-'+kind+(detail?'-ears':'-crop');
  mesh.receiveShadow=true;
  mesh.castShadow=detail;
  let n=0;
  for(const entry of entries){
    mesh.setMatrixAt(n,entry.matrix);
    mesh.setColorAt(n++,entry.color);
  }
  mesh.computeBoundingSphere();
  parent.add(mesh);
  return mesh;
}

export function vergeCrops(ctx,plots,district='hongqiao') {
  const west=Math.min(...plots.map(b=>b[1]))-.5,east=Math.max(...plots.map(b=>b[2]))+.5;
  const north=Math.min(...plots.map(b=>b[3]))-.5,south=Math.max(...plots.map(b=>b[4]))+.5;
  const {groundAt,root,instancedGroup,settlementLight}=ctx;
  const p=[],uv=[],rgb=[],tri=[],beds=[];
  const groups={wheat:[],rape:[],greens:[]};
  const m=new THREE.Object3D();
  let seed=8461;
  const rnd=()=>{
    seed=Math.imul(seed,1664525)+1013904223|0;
    return (seed>>>0)/4294967296;
  };
  for(const [index,rect] of plots.entries()){
    const kind=rect[0],items=groups[kind];
    const b=bed(groundAt,rect,index,p,uv,rgb,tri);
    beds.push(b);
    const greens=kind==='greens',r=.91+rnd()*.165;
    for(let row=0;row<b.rows;row++){
      const step=greens?.639:kind==='wheat'?.384:.501;
      for(let v=.237+rnd()*.27;v<b.d-.149;v+=step*(.763+rnd()*.467)){
        if(rnd()<(greens?.071:.018))continue;
        const u=(row+.44+rnd()*.12)*b.pitch;
        const [x,z]=b.point(u,v);
        const h=heights[kind]*(.83+rnd()*.27)*r;
        const sx=(greens?1.08:.93)+rnd()*.37;
        const hue=rnd(),dew=.74+.114*Math.sin(x*.98+z*.461)+.148*rnd();
        m.scale.set(sx,h,sx);
        m.rotation.y=rnd()*TAU;
        m.position.set(x,b.elevation(u,v)-.048,z);
        m.updateMatrix();
        const color=new THREE.Color(dew*(.78+.267*hue),dew*(1.116-.238*hue),dew*(.873+.135*hue));
        if(kind==='wheat')color.multiply(new THREE.Color(1.018,.845,.927));
        items.push({matrix:m.matrix.clone(),color});
      }
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
  geo.setIndex(tri);
  geo.computeVertexNormals();
  const clay=packedCourtyard();
  clay.vertexColors=true;
  clay.name=district+'-loam';
  const furrows=new THREE.Mesh(geo,clay);
  furrows.name=district+'-furrows';
  furrows.receiveShadow=true;
  root.add(furrows);
  const {grain,fine}=fieldMaterials();
  for(const mat of [clay,grain,fine])settlementLight?.light(mat,{shade:.17,spill:.81});
  const counts={};
  for(const [kind,items] of Object.entries(groups)){
    counts[kind]=items.length;
    if(!items.length)continue;
    cropLayer(instancedGroup,kind,items,tillers(kind),grain,false,district);
    cropLayer(instancedGroup,kind,items,closeStalks(kind),fine,true,district);
  }
  function at(x,z) {
    if(x<west||x>east||z<north||z>south)return;
    for(let i=0;i<plots.length;i++){
      const [,u,v,a,b]=plots[i];
      if(x<u-.5||x>v+.5||z<a-.5||z>b+.5)continue;
      const h=beds[i].at(x,z);
      if(h!==undefined)return h;
    }
  }
  return {at,counts,beds:beds.length,rows:beds.reduce((n,b)=>n+b.rows,0)};
}
