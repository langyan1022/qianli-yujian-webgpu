import * as THREE from 'three/webgpu';
import {clamp,positionWorld,vec2,vec3} from 'three/tsl';
import {horizontalGradient,scan,surfaceNormal} from '../tsl/surface-maps.js';

const {min,max,floor,abs,hypot}=Math;
const cell=4;
// Preserve the four-metre reservations used to separate farms. Within a
// cell, use a 4 × 4 bitmask to skip distant triangles in narrow irrigation
// channels. Pad for the barycentric tolerance used at the field edges.
function coverage(lo,hi,tile) {
  const pad=(hi-lo)*.00003+1e-6;
  const first=max(0,floor(lo-pad)-tile*cell);
  const last=min(3,floor(hi+pad)-tile*cell);
  return ((2<<last)-1) & (15<<first);
}
const key=(i,j)=>i*32768+j;

// The walking mesh is the visible mesh. Store references to the indexed
// buffers before static batching. Lookup skips all other plots, even in
// belts with several terraces at different elevations.
export function fieldSurfaces(){
  const bins=new Map(),sheets=[];
  const stats={patches:0,triangles:0,tiles:0};
  function add(geometry,water=false,depth=.073){
    const p=geometry.attributes.position.array,ids=geometry.index.array;
    const sheet=sheets.length;
    sheets.push({p,ids,water,depth:water?depth:0});
    stats.patches++;
    for(let k=0;k<ids.length;k+=3){
      const a=3*ids[k],b=3*ids[k+1],c=3*ids[k+2];
      const x0=p[a],z0=p[a+2],x1=p[b],z1=p[b+2],x2=p[c],z2=p[c+2];
      const left=min(x0,x1,x2),right=max(x0,x1,x2),near=min(z0,z1,z2),far=max(z0,z1,z2);
      const xMin=floor(left/cell),xMax=floor(right/cell);
      const zMin=floor(near/cell),zMax=floor(far/cell);
      for(let x=xMin;x<=xMax;x++)for(let z=zMin;z<=zMax;z++){
        const id=key(x,z);
        let list=bins.get(id);
        if(!list){list=[];bins.set(id,list);}
        const xs=coverage(left,right,x),zs=coverage(near,far,z);
        // Four identical horizontal rows, clipped by the occupied Z bits.
        const rows=(zs&1?0x000f:0)|(zs&2?0x00f0:0)|(zs&4?0x0f00:0)|(zs&8?0xf000:0);
        list.push(sheet,k,(xs*0x1111)&rows);
      }
      stats.triangles++;
    }
    stats.tiles=bins.size;
  }
  function sample(x,z,waterOnly=false,footing=false){
    const list=bins.get(key(floor(x/cell),floor(z/cell)));
    if(!list)return -Infinity;
    let y=-Infinity;
    const mask=1<<((floor(x)&3)+4*(floor(z)&3));
    for(let i=0;i<list.length;i+=3){
      if(!(list[i+2]&mask))continue;
      const sheet=sheets[list[i]];
      if(waterOnly&&!sheet.water)continue;
      const {p,ids}=sheet,k=list[i+1];
      const a=3*ids[k],b=3*ids[k+1],c=3*ids[k+2];
      const dx=x-p[a],dz=z-p[a+2];
      const bx=p[b]-p[a],bz=p[b+2]-p[a+2],cx=p[c]-p[a],cz=p[c+2]-p[a+2];
      const det=bx*cz-bz*cx;
      if(abs(det)<1e-9)continue;
      const u=(dx*cz-dz*cx)/det;
      if(u<-.00001||u>1.00001)continue;
      const v=(bx*dz-bz*dx)/det;
      if(v<-.00001||u+v>1.00001)continue;
      y=max(y,p[a+1]+(p[b+1]-p[a+1])*u+(p[c+1]-p[a+1])*v-(footing?sheet.depth:0));
    }
    return y;
  }
  // Keep adjacent village mosaics out of an earlier belt, without
  // treating a new belt's own water, walks and bridges as obstacles.
  function reserveExisting(){
    const limit=sheets.length;
    return (x,z,radius=0)=>{
      for(let i=floor((x-radius)/cell);i<=floor((x+radius)/cell);i++)
        for(let j=floor((z-radius)/cell);j<=floor((z+radius)/cell);j++)
          if(bins.get(key(i,j))?.[0]<limit)return true;
      return false;
    };
  }
  function flooded(x,z){
    const water=sample(x,z,true);
    return Number.isFinite(water)&&water>=sample(x,z)-.009;
  }
  // Water, soil, crossing and decking can overlap in a single cell. Take
  // the maximum after accounting for each sheet's own depth.
  const footing=(x,z)=>sample(x,z,false,true);
  return {add,sample,flooded,footing,reserveExisting,stats};
}

// Offset lines of a sinuous ditch can cross on a hairpin bend. Resolve
// winding per triangle so the lit face is always the one seen from above.
export function fieldGeometry(groundAt,positions,colors,indices,water=false,depth){
  const geo=new THREE.BufferGeometry();
  const xyz=new THREE.Float32BufferAttribute(positions,3),p=xyz.array;
  for(let i=0;i<indices.length;i+=3){
    const a=indices[i]*3,b=indices[i+1]*3,c=indices[i+2]*3;
    if((p[b]-p[a])*(p[c+2]-p[a+2])>(p[c]-p[a])*(p[b+2]-p[a+2])){
      const k=indices[i+1];
      indices[i+1]=indices[i+2];indices[i+2]=k;
    }
  }
  geo.setAttribute('position',xyz);
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  groundAt.fields?.add(geo,water,depth);
  return geo;
}

let loam;
export function cultivatedSoil(){
  if(loam)return loam;
  const m=new THREE.MeshStandardNodeMaterial({vertexColors:true,roughness:.84});
  const p=positionWorld;
  const dirt=scan('brown_mud_03',vec2(p.x,p.z).div(1.627));
  const bed=scan('grass_path_3',vec2(p.z.mul(.162).add(p.x.mul(.19)),p.z.mul(.19).sub(p.x.mul(.162))));
  const tint=dirt.albedo.mul(vec3(8.1,9.92,11.65)).add(bed.albedo.mul(vec3(1.72,2.05,2.72)));
  m.colorNode=clamp(tint.add(.109),.28,1.99);
  m.normalNode=surfaceNormal(horizontalGradient(dirt.xy.mul(.877).add(bed.xy.mul(.341))));
  m.roughnessNode=clamp(dirt.roughness.mul(.816).add(.164),.465,.978);
  m.name='river-loam';
  m.userData.noCastShadow=true;
  return loam=m;
}

export function earthenRidge(pts,width,height,groundAt,meadow=false){
  const p=[],c=[],idx=[];
  const tones=meadow?[0x585638,0x6f7940,0x7e7649,0x8a7b57]:[0x553f2c,0x6f573a,0x846a45,0x947951];
  const palette=tones.map(n=>new THREE.Color(n));
  const strips=[[-1,-.134,0],[-.706,.364,1],[-.373,.867,2],[0,1,3],[.382,.892,2],[.698,.411,1],[1,-.134,0]];
  for(let i=0;i<pts.length;i++){
    const [x,y,z]=pts[i],prev=pts[max(0,i-1)],next=pts[min(i+1,pts.length-1)];
    const dx=next[0]-prev[0],dz=next[2]-prev[2],len=hypot(dx,dz)||1;
    const dir=i===0?-1:i===pts.length-1?1:0;
    const r=width*.836*(.991+.081*Math.sin(x*2.84-z*1.024));
    const px=x+dx/len*.225*dir,pz=z+dz/len*.225*dir;
    const tip=height*(dir?.823:1),row=i*strips.length;
    const gl=groundAt(px+dz*r/len,pz-dx*r/len),gr=groundAt(px-dz*r/len,pz+dx*r/len);
    for(let j=0;j<strips.length;j++){
      const [s,f,t]=strips[j],tone=palette[t];
      const baseline=y-height;
      const py=baseline+((s<0?gl:gr)-baseline)*abs(s)+(f<0?f:tip*f);
      const light=.899+.144*Math.sin(.913*x-z*.528+f*.88)+.078*Math.cos(3.13*x+2.78*z);
      p.push(px-dz/len*s*r,py,pz+dx/len*s*r);
      c.push(tone.r*light,tone.g*light,tone.b*light);
      if(i&&j){
        const n=row+j,q=n-strips.length;
        idx.push(q-1,q,n-1,q,n,n-1);
      }
    }
  }
  return fieldGeometry(groundAt,p,c,idx);
}

// A low plot can share a bank with a higher terrace. The shoulder on
// each side gets its own run, proportional to the height to be retained.
// Round each free end down to soil so neighbours never expose a cut face.
export function riceRidge({pos,col,idx},pts,{
  hasNegPaddy,hasPosPaddy,negWaterY,posWaterY,crownBaseY,crownWidth,groundAt,seed,margin=Infinity,
}){
  if(pts.length<2)return;
  const loam=new THREE.Color(0x8f7b52),grass=new THREE.Color(0x627943);
  const bevel=new THREE.Color(0x646b37),silt=new THREE.Color(0x554635);
  const side=new THREE.Color(0x545f30),tone=new THREE.Color();
  const count=pts.length,first=pts[0],last=pts[count-1];
  const closed=hypot(first[0]-last[0],first[1]-last[1])<.001;
  const put=(x,y,z,c)=>{
    const n=pos.length/3;
    pos.push(x,y,z);col.push(c.r,c.g,c.b);
    return n;
  };
  function connect(a,b){
    idx.push(a[0],a[1],b[1]);
    if(a[0]!==b[0])idx.push(a[0],b[1],b[0]);
    for(let j=1;j<3;j++)idx.push(a[j],a[j+1],b[j],a[j+1],b[j],b[j+1]);
  }
  let prevNeg,prevPos;
  for(let i=0;i<count;i++){
    const [px,pz]=pts[i];
    const before=i?pts[i-1]:closed?pts[count-2]:first;
    const after=i<count-1?pts[i+1]:closed?pts[1]:last;
    const dx=after[0]-before[0],dz=after[1]-before[1],len=hypot(dx,dz)||1;
    const tx=dx/len,tz=dz/len;
    const flex=Math.sin(px*2.81+pz*.96+seed);
    const y=crownBaseY+.098+.011*flex,r=crownWidth*(1+.068*flex);
    const mix=.453+.369*Math.sin(px*.274-pz*.217+seed);
    const center=put(px,y,pz,tone.copy(loam).lerp(grass,mix));

    const radial=(nx,nz,water)=>{
      const wet=Number.isFinite(water);
      const low=wet?water:groundAt(px+nx,pz+nz);
      const diff=max(0,y-low);
      // On the dry face beside a ditch the second, lower shoulder is
      // supplied by the channel itself. End the terrace inside this lip.
      const mid=wet?r+.113+.889*diff:min(margin*.59,r+.352+.648*diff);
      // The neighbouring sheet ends at a corner. Let the submerged toe
      // run all the way down to the underlying soil even behind a high
      // terrace, where there is no other sheet to conceal the junction.
      let toe=wet?mid+.142+.469*diff:min(margin,mid+.527+.553*diff);
      let floor=groundAt(px+nx*toe,pz+nz*toe);
      if(wet&&toe-mid<(water-floor)*1.18){
        toe=mid+min(1.88,(water-floor)*1.18);
        floor=groundAt(px+nx*toe,pz+nz*toe);
      }
      const foot=min(wet?water-.09:y-.074,floor-.083);
      const h=wet?water+.017:y-.026-(y-.037-foot)*.455;
      return [
        center,
        put(px+nx*r,y-.021,pz+nz*r,tone.copy(loam).lerp(grass,mix*.86)),
        put(px+nx*mid,h,pz+nz*mid,wet?silt:bevel),
        put(px+nx*toe,foot,pz+nz*toe,wet?silt:side),
      ];
    };
    const neg=radial(tz,-tx,hasNegPaddy?negWaterY:null);
    const positive=radial(-tz,tx,hasPosPaddy?posWaterY:null);
    if(i){
      connect(prevNeg,neg);
      connect(prevPos,positive);
    }
    prevNeg=neg;prevPos=positive;
    if(!closed&&(i===0||i===count-1)){
      let row=neg;
      const sign=i===0?-1:1;
      for(let j=1;j<8;j++){
        const a=j*Math.PI/8,d=Math.cos(a),s=sign*Math.sin(a);
        const next=radial(tz*d+tx*s,-tx*d+tz*s,null);
        connect(row,next);
        row=next;
      }
      connect(row,positive);
    }
  }
}
