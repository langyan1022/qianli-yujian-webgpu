import * as T from 'three/webgpu';
import { beds,home } from './retreat-plan.js';

// No crop clock. A bed remembers its variety and whether it has opened.
// The player can replant at any time or let a passing shower do the work.
export const flowers = [
  {name:'芍药',base:0xb52f54,tip:0xffc7d3,n:9,r:4,w:.064,d:.109,h:.59},
  {name:'白菊',base:0xffd775,tip:0xfff8e4,n:16,r:2,w:.017,d:.087,h:.436},
  {name:'鸢尾',base:0x413696,tip:0xe4c2ff,n:3,r:2,w:.056,d:.126,h:.678},
  {name:'萱草',base:0xb54117,tip:0xffca4a,n:3,r:2,w:.036,d:.133,h:.576},
];
const key='qianli-tinglan-garden-v1';
export function gardenBook(storage,onError) {
  let saved;
  try{saved=JSON.parse(storage?.getItem(key));}catch{/* A corrupt bed cannot prevent entry. */}
  const rows=beds.map((_,i)=>{
    const q=saved?.[i];
    const valid=Number.isInteger(q?.type)&&q.type>=0&&q.type<flowers.length;
    return valid?{type:q.type,bloom:q.bloom===true}:{type:[2,0,1,3][i],bloom:true};
  });
  function save(){
    try{storage?.setItem(key,JSON.stringify(rows));}catch{onError?.();}
  }
  function plant(i){
    const row=rows[i];
    row.type=(row.type+1)%flowers.length;
    row.bloom=false;
    save();
  }
  function water(i){
    if(rows[i].bloom)return;
    rows[i].bloom=true;
    save();
  }
  function rain(){
    if(rows.every(q=>q.bloom))return;
    for(const r of rows)r.bloom=true;
    save();
  }
  return {rows,plant,water,rain};
}

const {sin,cos,PI}=Math;
const clamp=T.MathUtils.clamp;
function geometry() {
  const pos=[],colors=[],faces=[];
  function point(x,y,z,c,light=1){
    pos.push(x,y,z);
    colors.push(c.r*light,c.g*light,c.b*light);
  }
  function strip(n,m,emit){
    const offset=pos.length/3;
    for(let i=0;i<=n;i++)for(let j=0;j<=m;j++){
      emit(i/n,j/m);
      if(j&&i){
        const k=offset+i*(m+1)+j;
        faces.push(k-m-2,k-1,k,k-m-2,k,k-m-1);
      }
    }
  }
  function finish(){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    g.setIndex(faces);
    g.computeVertexNormals();
    g.computeBoundingSphere();
    return g;
  }
  return {point,strip,finish};
}

// One flowering stem. Petals curl at the margins while the midrib drops;
// the inner whorls of a peony cup upwards, iris falls bend out and down.
export function flowerStem(type){
  const f=flowers[type],stem=geometry(),bud=geometry();
  const green=new T.Color(0x3b6837),sage=new T.Color(0x97ac51),c=new T.Color();
  const base=new T.Color(f.base),tip=new T.Color(f.tip),gold=new T.Color(0xf1b134);
  const arch=.073;
  stem.strip(8,6,(u,v)=>{
    const r=.0063-.003*u;
    stem.point(arch*u*u+r*sin(2*PI*v),u*f.h-.004,r*cos(2*PI*v),green,.53+u*.87);
  });
  for(let i=0;i<11;i++){
    const angle=2.4*i,at=type>=2?.008*i:.057*i;
    const length=type>=2?.321+.181*sin(1.37*i):.232-.008*i;
    const reach=length*(type>=2?.38:.81);
    stem.strip(6,2,(u,v)=>{
      const k=v*2-1;
      const width=(type>=2?.023:.046)*(.056+sin(PI*u)**.774)*(1-.3*at);
      const r=reach*(u*.77+.23*u*u);
      const y=u*length*(type>=2?1.26:.796)-length*.425*u*u*u;
      c.copy(green).lerp(sage,.057+u*.366);
      stem.point(at*at*arch+cos(angle)*r-sin(angle)*width*k,at*f.h+y+.006*(1-k*k),
        sin(angle)*r+cos(angle)*width*k,c,.55+.33*u+.21*(1-k*k)+.14*sin(i*5.6));
    });
  }
  for(let j=0;j<f.r;j++)for(let i=0;i<f.n;i++){
    const a=2*PI*(i+.48*j)/f.n+.031*sin(i*3+j);
    const d=f.d*(1-j*(type===0?.138:.17))*(.949+.073*sin(5*i+3*j));
    const fall=type===2&&!j;
    bud.strip(5,4,(u,v)=>{
      const k=2*v-1,arch=sin(u*PI);
      const w=f.w*(.065+sin(PI*u**1.32)**.56)*k;
      const r=d*(u*(1-j*(type===2?.526:.136))+.08*arch);
      const curl=.035*sin(5*i+j)+j*(type===0?.235:.427);
      const y=d*(u*(.2+curl)+(fall?.26:.114)*arch-(fall?.671:.038)*u*u*u)
        +f.w*(k*k*.261*arch+.041*sin(9*k+i)*u);
      c.copy(base).lerp(tip,clamp(.12+u*.814+k*k*.133-.081*j,0,1));
      if(fall&&u<.69&&Math.abs(k)<.35)c.lerp(gold,.923);
      bud.point(r*cos(a)-w*sin(a),y,r*sin(a)+w*cos(a),c,.725+u*.45);
    });
  }
  bud.strip(6,10,(u,v)=>{
    const r=.024*sin(PI*u);
    bud.point(r*cos(PI*2*v),.016-.021*cos(PI*u),r*sin(PI*2*v),gold,.78+.41*u);
  });
  return {leaves:stem.finish(),head:bud.finish(),arch,height:f.h-.004};
}

export function flowerBeds(root,book){
  const mat=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.799});
  const shapes=new Map(),frame=new T.Object3D();
  const patches=beds.map(({x,z},i)=>{
    const n=14;
    const cluster=()=>{const o=new T.InstancedMesh(new T.BufferGeometry(),mat,n);
      o.name='tinglan-flowers-'+i;
      o.position.set(home.x+x,home.y+.131,home.z+z);
      o.castShadow=o.receiveShadow=true;
      o.boundingSphere=new T.Sphere(new T.Vector3(0,.4,0),1.47);
      root.add(o);
      return o;
    };
    return {stems:cluster(),petals:cluster(),n,type:-1,open:book.rows[i].bloom?1:0};
  });
  function update(dt,t){
    for(const [i,q] of patches.entries()){
      const row=book.rows[i];
      if(!shapes.has(row.type))shapes.set(row.type,flowerStem(row.type));
      const g=shapes.get(row.type);
      if(q.type!==row.type){
        q.stems.geometry=g.leaves;q.petals.geometry=g.head;
        if(q.type!==-1)q.open=0;
        q.type=row.type;
      }
      q.open=T.MathUtils.damp(q.open,row.bloom?1:0,1.43,dt);
      for(let j=0;j<q.n;j++){
        const k=i*3.77+j*4.72,angle=j*2.4+i;
        const x=(j%7-3)*.283+.039*sin(3*k),z=(j<7?-.2:.2)+.064*cos(5*k);
        const size=(.92+.126*sin(k*.953)+.076*cos(3*k))*(.72+.28*q.open);
        const a=.114*sin(1.71*k)+.029*cos(t*1.73+2.5*i+.67*j);
        frame.rotation.set(.081*cos(k),angle,a,'YXZ');
        frame.scale.setScalar(size);
        frame.position.set(x,0,z);
        frame.updateMatrix();
        q.stems.setMatrixAt(j,frame.matrix);
        frame.position.set(g.arch,g.height,0).applyMatrix4(frame.matrix);
        frame.scale.multiplyScalar(.175+.825*T.MathUtils.smoothstep(q.open,0,.82+.176*sin(k)));
        frame.updateMatrix();
        q.petals.setMatrixAt(j,frame.matrix);
      }
      q.stems.instanceMatrix.needsUpdate=q.petals.instanceMatrix.needsUpdate=true;
    }
  }
  update(0,0);
  return {update,patches};
}
