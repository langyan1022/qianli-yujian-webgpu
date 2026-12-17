import * as THREE from 'three/webgpu';
import { normalMap, vec2, vec3, uv } from 'three/tsl';
import { SongStandardNodeMaterial } from '../tsl/material-base.js';
import { scan } from '../tsl/surface-maps.js';
import { pushAlignedOrObbCollider } from '../song-metrics.js';

const {sin,cos,PI}=Math;
const tau=2*PI;
const rushes=[0xad873e,0xc8a866,0xb69254,0x997540,0x876134,0xb28c4b,0xbda16a];

// Successive courses are laid over the ends of the previous ring. A heavy
// rain cap carries water clear of the tied stems below it.
const sections=[
  [-.125,.819,.36],[.085,.91,.65],[.5,.963,.73],[.717,.937,.84],
  [.967,.885,.70],[1.04,.881,.46],[1.21,.936,.69],[1.384,.936,.47],
  [1.157,1.103,.56],[1.193,1.203,.79],[1.486,1.051,.92],[1.796,.842,.84],
  [1.72,.956,.74],[1.994,.704,.96],[2.263,.432,.88],[2.186,.567,.74],
  [2.494,.202,1],[2.546,.137,.84],[2.598,.093,.61],[2.676,.159,.87],[2.692,.041,.83],
];
function warp(a,t){
  return 1+.045*sin(3*a+t*.64)+.027*sin(7*a+t)+.017*cos(13*a-3.8*t);
}

function body() {
  const positions=[], tex=[], rgb=[], ix=[];
  const n=38;
  const c=new THREE.Color(0xcca25a);
  for(let j=0;j<sections.length;j++){
    const [y,r,light]=sections[j];
    for(let i=0;i<=n;i++){
      const t=i/n, a=t*tau;
      const height=y+.034*sin(a*4+y)+.016*sin(a*16+8*y);
      const d=r*warp(a,y);
      positions.push(d*sin(a),height,d*cos(a));
      const f=light*(.861+.1*cos(a*11)+.048*sin(15*a+.74*y));
      rgb.push(c.r*f,c.g*f,c.b*f);
      tex.push(4*t+sin(2*a)*.066,height*.873);
      if(j && i<n){
        const b=j*(n+1)+i,p=b-n-1;
        ix.push(p,p+1,b,b,p+1,b+1);
      }
    }
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(tex,2));
  g.setIndex(ix); g.computeVertexNormals();
  return g;
}

function strawSurface(){
  const straw=scan('thatch_roof_angled',uv());
  const mat=new SongStandardNodeMaterial({
    side:THREE.DoubleSide,roughness:.92,vertexColors:true,
  });
  mat.colorNode=straw.albedo.mul(10.75).add(.183);
  mat.normalNode=normalMap(vec3(straw.xy.mul(.5).add(.5),1),vec2(1.24));
  mat.name='rice-straw';
  return mat;
}

function stalks(){
  const pos=[],idx=[],rgb=[],uvs=[],c=new THREE.Color();
  let seed=1421;
  const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  function straw(a,y0,y1,r0,r1,w,sweep,tint){
    const p=pos.length/3;
    for(let j=0;j<=2;j++){
      const t=j*.5,y=THREE.MathUtils.lerp(y0,y1,t);
      const angle=a+sweep*t,dx=cos(angle),dz=-sin(angle);
      const d=THREE.MathUtils.lerp(r0,r1,t)*warp(angle,y)+.019*sin(PI*t);
      const x=d*sin(angle),z=d*cos(angle);
      const k=w*(1-.73*t*t);
      pos.push(x-k*dx,y,z-k*dz,x+k*dx,y-.003,z+k*dz);
      c.setHex(tint).multiplyScalar(.67+.23*t);
      rgb.push(c.r,c.g,c.b,c.r*.87,c.g*.87,c.b*.87);
      uvs.push(0,t,1,t);
      const i=p+2*j;
      if(j<2)idx.push(i,i+1,i+2,i+2,i+1,i+3);
    }
  }
  const courses=[
    [1.05,-.027,.87,.977,643],[1.47,1.12,1.014,1.24,518],
    [1.984,1.69,.682,1.009,387],[2.49,2.154,.181,.61,286],
  ];
  for(const [y0,y1,r0,r1,n] of courses){
    for(let j=0;j<n;j++){
      const a=tau*(j+rand()*.68)/n, flare=.018+.087*rand()**2;
      straw(a,y0+.042*rand(),y1+.051-.147*rand(),r0,r1+flare,.0022+rand()*.008,
        .063*(rand()-.5)+.032*sin(7*a),rushes[j%rushes.length]);
    }
  }
  // A skirt of fallen stems, rooted at the first course.
  for(let j=0;j<64;j++){
    const a=tau*j/64;
    straw(a,.105,.006,.834,1.13+.29*rand(),.007,.29*rand(),rushes[j%6]);
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));
  g.setIndex(idx);g.computeVertexNormals();
  return g;
}

function binding(part) {
  return part((box,place)=>{
    place(stalks(),0xffffff,0,0,0);
    place(new THREE.CylinderGeometry(.044,.065,2.94,8),0x69422d,0,1.39,0);
    for(const [y,r,n] of [[.591,.974,58],[1.007,.916,58],[2.576,.138,15]]){
      for(let i=0;i<3;i++){
        const loop=[];
        for(let j=0;j<n;j++){
          const a=tau*j/n;
          const h=y+i*.023+.022*cos(a*2)+.01*sin(6*a+y);
          const d=r*warp(a,h)+.005*sin(5*a);
          loop.push(new THREE.Vector3(d*sin(a),h,d*cos(a)));
        }
        const g=new THREE.TubeGeometry(new THREE.CatmullRomCurve3(loop,true),n,.013,5,true);
        place(g,i%2?0x564025:0x997347,0,0,0);
      }
    }
  });
}

// Choose the side of the entrance away from both the beans and the tread.
export function storeRice(plot,outline,ground,seed){
  const gate=plot.gate;
  for(const scale of [.564,.49]){
    const r=1.27*scale;
    for(const u of [-gate.halfW*.71,-gate.halfW*.81,-gate.halfW*.54]){
      const v=Math.max(plot.approach+r+.19,gate.threshold+.21);
      if(plot.rows?.some(([x,,z,,k])=>Math.hypot(Math.max(0,Math.abs(x-u)-k),Math.max(0,Math.abs(z-v)-.30))<r))continue;
      if(Math.abs(u)<r+plot.doorWidth*.5+.4)continue;
      if(outline.some(([x,z],i)=>{
        const [x1,z1]=outline[(i+1)%outline.length];
        const dx=x1-x,dz=z1-z;
        const f=Math.max(0,Math.min(1,((u-x)*dx+(v-z)*dz)/(dx*dx+dz*dz||1)));
        return (u-x-dx*f)**2+(v-z-dz*f)**2<(r+.08)**2;
      }))continue;
      const y=ground(u,v);
      if([ground(u+r,v),ground(u-r,v),ground(u,v+r),ground(u,v-r)]
        .some(k=>Math.abs(k-y)>.086))continue;
      plot.rick=[u,y,v,tau*seed,scale,scale,scale];
      return;
    }
  }
}

export function reserveRick(group,colliders,rick){
  if(!rick || !colliders)return;
  const [lx,ly,lz,,s]=rick;
  pushAlignedOrObbCollider(colliders,{
    ox:group.position.x,oz:group.position.z,yaw:group.rotation.y,baseY:group.position.y,
    scale:group.scale.x,lx,lz,ly0:ly-.1*s,w:1.96*s,d:1.96*s,h:2.34*s,tag:'rice-rick',
  });
}

// Recheck fields after the neighbouring farm, irrigation and roads have
// all been built. A shifted house can have taken over a former drying spot.
export function fieldRicks(groundAt,colliders){
  const out=[],guard=groundAt.collisionGuard;
  for(const [cx,cz,s] of groundAt.harvestSites??[]){
    const r=1.29*s;
    for(let i=0;i<17;i++){
      const a=i*2.39996+cx+cz*3.3,d=i===0?0:1.66+Math.sqrt(i)*1.14;
      const x=cx+Math.cos(a)*d,z=cz+Math.sin(a)*d;
      const y=groundAt(x,z);
      if(y<.85 || guard?.pointNearRoad(x,z,r+.35) || guard?.pointInObstacle(x,z,r+.35,'all') ||
        groundAt.isInPaddy?.(x,z,r) || groundAt.isInPavedZone?.(x,z,r) ||
        groundAt.isNearWaterfall?.(x,z,r+1.2))continue;
      if([groundAt(x+r,z),groundAt(x-r,z),groundAt(x,z+r),groundAt(x,z-r)]
        .some(h=>Math.abs(h-y)>.11*s))continue;
      guard?.registerObstacle({x,z,width:2*r,depth:2*r,kind:'rick'});
      pushAlignedOrObbCollider(colliders,{ox:x,oz:z,baseY:y-.1*s,yaw:0,w:1.94*s,d:1.94*s,h:2.4*s,tag:'rice-rick'});
      out.push([x,y,z,a,s,s,s]);
      break;
    }
  }
  return out;
}

export function rickBatches(part,recipes,light){
  const material=strawSurface();
  light?.light(material,{shade:.17,spill:1.03});
  const core={name:'rick',material,matrices:[],geometry:body()};
  const detail={name:'rick-binding',matrices:[],geometry:binding(part)};
  recipes.push(core,detail);
  return (place,p)=>{
    if(!p)return;
    place(core,...p);place(detail,...p);
  };
}
