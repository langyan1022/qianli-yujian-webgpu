import * as T from 'three/webgpu';
import {SongStandardNodeMaterial} from '../tsl/material-base.js';
import {dressQuarryStone} from '../tsl/settlement-node.js';
import {gardenPaths,byGardenPath} from './garden-paths.js';
import {createSeededRng} from './bianliang-static-merge.js';

const slabs=[0x908777,0x8c8577,0x898375,0x787567,0x948979,0x9c907b,0x858477,0x84806f];

function stones(path,ground){
  const {points,order}=path;
  const color=new T.Color(),rng=createSeededRng(7367+order*773);
  const p=[],index=[],shades=[];
  const at=(a,b,t)=>a*(1-t)+b*t;
  // Joints follow the curve, including on the inside of tight bends.
  // Project the four corners of each stone separately onto the mesh.
  function block(a,b,x0,x1,t0,t1,top,tone,gap){
    color.setHex(tone);
    const start=p.length/3;
    const lit=.86+.273*rng();
    for(const side of [0,1]){
      const t=t0+gap+(t1-t0-2*gap)*side;
      for(const edge of [0,1]){
        const u=edge?x1-gap*.51:x0+gap*.51;
        const x=at(a.x+u*a.nx*a.w,b.x+u*b.nx*b.w,t);
        const z=at(a.z+u*a.nz*a.w,b.z+u*b.nz*b.w,t);
        const h=ground.meshGroundAt(x,z)+top;
        p.push(x,h,z,x,h-.144,z);
        for(const d of [lit,.443])shades.push(color.r*d,color.g*d,color.b*d);
      }
    }
    const face=(i,j,k,n)=>index.push(start+i,start+j,start+k,start+i,start+k,start+n);
    // A paving stone can cross an edge of the underlying terrain mesh.
    // Split caps on slopes, also sampling their edges to avoid exposing
    // grass between two corners. Flat plazas keep two triangles per slab.
    const o=start*3;
    const line=(u,v,k)=>at(at(p[o+k],p[o+6+k],u),at(p[o+12+k],p[o+18+k],u),v);
    const h=ground.meshGroundAt(line(.5,.5,0),line(.5,.5,2))+top;
    if(Math.abs(h-line(.5,.5,1))>.003||[7,13,19].some(i=>Math.abs(p[o+i]-p[o+1])>.034)){
      const n=4,first=p.length/3;
      for(let j=0;j<=n;j++)for(let i=0;i<=n;i++){
        const x=line(i/n,j/n,0),z=line(i/n,j/n,2);
        p.push(x,ground.meshGroundAt(x,z)+top,z);
        shades.push(color.r*lit,color.g*lit,color.b*lit);
        if(j&&i){
          const k=first+j*(n+1)+i;
          index.push(k-n-2,k-1,k,k-n-2,k,k-n-1);
        }
      }
      // Continue each of the four side faces down from its true edge,
      // otherwise a straight side can slice through a concave cap.
      const corners=[0,n*(n+1),n*(n+2),n,0];
      for(let side=0;side<4;side++){
        const a=corners[side],delta=(corners[side+1]-a)/n;
        for(let j=0;j<=n;j++){
          const k=(first+a+j*delta)*3;
          const b=p.length/3;
          p.push(p[k],p[k+1],p[k+2],p[k],p[k+1]-.144,p[k+2]);
          for(const d of [lit,.443])shades.push(color.r*d,color.g*d,color.b*d);
          if(j)index.push(b-2,b-1,b+1,b-2,b+1,b);
        }
      }
    }else{
      face(0,4,6,2);
      face(0,1,5,4);face(4,5,7,6);
      face(2,6,7,3);face(0,2,3,1);
    }
  }
  const top=.019+((order%5)-2)*.00094;
  for(let i=0;i<points.length-1;i++){
    const a=points[i],b=points[i+1];
    const x=(a.x+b.x)*.5,z=(a.z+b.z)*.5;
    // A circular planting exclusion extends beyond a square path end.
    // Keep the crossing stones underneath the first run at junctions.
    const crossing=byGardenPath(x,z,-.378,order);
    const level=crossing?.011+.00137*(order%3):top;
    const segs=i%2?[.399,.239,.362]:[.225,.255,.306,.214];
    const inner=.417;
    let l=-inner;
    for(const d of segs){
      const r=l+d*inner*2;
      block(a,b,l,r,0,1,level,slabs[Math.floor(slabs.length*rng())],.0062);
      l=r;
    }
    for(const side of [-1,1]){
      const f=side>0?inner:-.5;
      block(a,b,f,f+.083,0,1,crossing?level:top+.009,0x615e52,.0053);
    }
  }
  if(!p.length)return null;
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  g.setAttribute('color',new T.Float32BufferAttribute(shades,3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

export function gardenPaving(parent,ground,light){
  const material=dressQuarryStone(new SongStandardNodeMaterial({vertexColors:true,roughness:.869}));
  material.name='苑中石径';
  light?.light(material,{shade:.582,spill:.931});
  const group=new T.Group();
  group.name='garden-paving';
  for(const path of gardenPaths){
    const g=stones(path,ground);
    if(!g)continue;
    const m=new T.Mesh(g,material);
    m.name='garden-path-'+path.name;
    m.receiveShadow=true;
    group.add(m);
  }
  parent.add(group);
  return group;
}
