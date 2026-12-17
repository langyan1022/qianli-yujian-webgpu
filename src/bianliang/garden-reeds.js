import * as T from 'three/webgpu';
import {createCropWindTSLMaterial} from '../tsl/terrain-foliage-node.js';
import {createSeededRng} from './bianliang-static-merge.js';
import {shoreDistance} from './lake-shores.js';
import {onGardenDeck} from './garden-decks.js';
import {riverReach} from './harbor-plan.js';
import {lakeCrossings} from './lake-walks.js';

const {cos,sin,PI,abs,hypot,floor}=Math;

// Tufts have a buried root, arching blades and closed, tapering seed
// heads on their own stalks. A distant clump retains each plant's habit.
export function rushGeometry(seed,coarse=false){
  const rng=createSeededRng(seed);
  const p=[],colors=[],index=[],tint=new T.Color();
  function put(x,y,z,light){
    p.push(x,y,z);
    colors.push(tint.r*light,tint.g*light,tint.b*light);
  }
  function connect(i,n){
    for(let k=0;k<n;k++){
      const a=i+k,b=a-n-1;
      index.push(a,b,a+1,b,b+1,a+1);
    }
  }
  const blade=coarse?3:6,n=seed%2?23:29;
  const green=[0x819045,0x8a944f,0x445d2d,0x577736,0x75813b,0xa39659];
  for(let i=0;i<n;i++){
    const a=i*2.39996+rng()*.69,b=.039+rng()*.277;
    const bend=.087+rng()**1.4*.567,tall=(.892+rng()*.622)*(1.157-bend*.673);
    const curl=rng()*.856-.428,w=(.013+rng()*.021)*(coarse?1.52:1);
    tint.setHex(green[floor(rng()*green.length)]);
    if(coarse&&i%2===0)continue;
    for(let k=0;k<=blade;k++){
      const t=k/blade,width=w*(1-t**2.1)+.0007;
      const h=tall*t-bend*.482*t**3-.166;
      const dir=a+curl*t,r=b+bend*t**1.621;
      const x=cos(dir)*r,z=sin(dir)*r;
      const turn=a+t*.815+curl,dx=sin(turn)*width,dz=cos(turn)*width;
      const start=p.length/3;
      put(x-dx,h,z+dz,.389+t*.661);
      if(!coarse)put(x,h+.009*t,z,.462+t*.779);
      put(x+dx,h,z-dz,.335+t*.592);
      if(k)connect(start,coarse?1:2);
    }
  }
  if(seed%2)for(let i=0;i<4;i++){
    const a=2.41*i+rng(),h=1.126+rng()*.454,r=.19+rng()*.172;
    const rings=[[-.22,.012],[h-.031,.009],[h,.024],[h+.185,.021],[h+.21,.005],[h+.29,.002]];
    const n=coarse?3:6;
    for(const [k,[y,rad]] of rings.entries()){
      const start=p.length/3;
      tint.setHex(k<2?0x728049:k===5?0xb57c41:0x75472d);
      for(let j=0;j<=n;j++){
        const t=j*PI*2/n,d=r*(.403+.49*y);
        put(cos(a)*d+cos(t)*rad,y,sin(a)*d+sin(t)*rad,.695+.212*y);
      }
      if(k)connect(start,n);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

export function openBank(x,z,pad){
  if(onGardenDeck(x,z))return false;
  if(z< -405&&z> -460&&abs(x+214)<5.41+pad)return false;
  if(z< -410&&z> -712||x< -1517&&z>274&&z<717){
    if(hypot(x+165,z+468)<16.61+pad||hypot(x+230,z+650)<19.619+pad)return false;
    for(const b of lakeCrossings){
      const u=b.alongZ?x:z,v=b.alongZ?z:x;
      if(abs(u-b.axis)<b.halfWidth+pad&&v>b.start-pad&&v<b.end+pad)return false;
    }
  }
  if(z> -759&&z< -727)return false;
  if(z< -692&&z> -730&&(abs(x+230)<19+pad||abs(x-265)<19+pad))return false;
  if(x< -1550&&(abs(z-385)<16||abs(z-700)<8))return false;
  if(abs(x+1710)<44+pad&&z>232-pad&&z<286+pad)return false;
  return true;
}

// A nominal river width does not describe the waterline on sloping
// triangular terrain. Seek a shallow margin beyond the built banks.
export function naturalReedBeds(ground,rng,plant){
  for(let i=0;i<32;i++)for(const side of [-1,1]){
    const x=riverReach.u1+11+i*15.34+sin(i*4.88+side)*4.81;
    const centre=ground.bianRiverCenterZ(x);
    const radius=ground.bianRiverHalfWAt(x);
    const target=rng()*.235-.052;
    let wet=radius-12,dry=radius+13;
    for(let j=0;j<8;j++){
      const mid=(wet+dry)*.5;
      if(ground.meshGroundAt(x,centre+side*mid)<target)wet=mid;
      else dry=mid;
    }
    const z=centre+side*dry;
    if(abs(ground.meshGroundAt(x,z)-target)<.178)plant(x,z,1+.23*cos(i*.743+side));
  }
}

export function gardenReeds(group,ground,preview,perimeter,waders=[]){
  const rng=createSeededRng(772983),m=new T.Object3D();
  const buckets=[[],[]];
  const feeding=waders.map(({x,z,yaw})=>[x+.123*sin(yaw),z+.123*cos(yaw)]);
  const add=(x,z,s)=>{
    const y=ground.meshGroundAt(x,z);
    if(y<-.619||!openBank(x,z,.732))return;
    const w=s*(.764+.317*rng());
    m.scale.set(w,s*(.75+rng()*.56),w);
    m.position.set(x,y-.084,z);
    m.rotation.y=2*PI*rng();
    m.updateMatrix();
    // Consume the same samples even for culled stems. A bird settling in
    // one inlet must not reshuffle every reed bed across the capital.
    const bank=buckets[rng()<.316?1:0];
    if(x>riverReach.u0-3&&x<riverReach.u1+3&&
       abs(abs(z-ground.bianRiverCenterZ(x))-ground.bianRiverHalfWAt(x))<19.5)return;
    if(feeding.some(([u,v])=>(x-u)**2+(z-v)**2<(.54+w*.452)**2))return;
    bank.push(m.matrix.clone());
  };
  for(const {x,z,sc} of perimeter){
    if(preview&&buckets[0].length>235)break;
    for(let i=0;i<3;i++)add(x+(rng()-.5)*1.52,z+(rng()-.5)*1.52,sc*.731);
  }
  // Visit only the shoreline cells. The local slope follows the actual
  // triangular waterline (including coves and inlets), not an ellipse.
  if(!preview)for(const cell of ground.lakeGrid.patches.values()){
    const {x,z}=cell;
    if(abs(shoreDistance(x*10+5,z*10+5))>8.6)continue;
    for(let i=0;i<39;i++){
      const u=(x+rng())*10,v=(z+rng())*10;
      const d=shoreDistance(u,v);
      if(d<-.713||d>1.389)continue;
      const cover=.783*sin(u*.116+v*.231)+.427*sin(u*.313-v*.119)+.36*cos(u*.926+v*.394);
      if(cover<-.075||cover<rng()-.63)continue;
      const size=.527+.312*rng()+.34*cover;
      for(let k=0;k<3;k++){
        const px=u+rng()-.5,pz=v+rng()-.5;
        if(ground.meshGroundAt(px,pz)<1.463)add(px,pz,size);
      }
    }
  }
  const mat=createCropWindTSLMaterial(null,{ampX:.026,ampZ:.008,minY:.14,maxY:1.527,roughness:.823});
  for(const [i,list] of buckets.entries()){
    if(!list.length)continue;
    for(const near of preview?[false]:[false,true]){
      const o=new T.InstancedMesh(rushGeometry(118+i,!near),mat,list.length);
      o.name='bianliang-waterfront-'+(i?'cattails':'reeds')+(near?'-close':'');
      o.receiveShadow=true;
      o.userData.wardRange=[184,259];
      if(!preview){
        o.userData.wardLevel=near?'near':'far';
        o.userData.splitDistance=52;
      }
      list.forEach((item,j)=>o.setMatrixAt(j,item));
      group.add(o);
    }
  }
  return buckets[0].length+buckets[1].length;
}
