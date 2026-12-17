import * as T from 'three/webgpu';

// Two stitched strips share a draw. Their centrelines are integrated in
// world metres so a turn at the shoulder leaves the tail behind. Roots
// are sampled from the posed forearm, just under the gold cuff welt.
const n=18,cols=11,count=(n+1)*cols;
const V=()=>new T.Vector3();
const {sin,cos,max,min,ceil,sqrt}=Math;
const {clamp}=T.MathUtils;
const ivory=new T.Color(0xf3e6c7),edge=new T.Color(0xbd8c51);
const tint=[0xc76355,0x4b8978,0xd79f68,0x74619a];
const position=V(),offset=V(),tangent=V(),across=V(),normal=V(),root=V(),field=V();
const inverse=new T.Matrix4();

function strip(sign,length){
  const nodes=Array.from({length:n+1},()=>({p:V(),old:V(),v:V()}));
  return {sign,nodes,link:length/n,last:V(),pin:V(),axis:V(),width:V()};
}

export function waterSleeves(actor,index,indoors){
  const attr=new T.BufferAttribute(new Float32Array(2*count*3),3).setUsage(T.DynamicDrawUsage);
  const geo=new T.BufferGeometry(),tri=[],colors=[];
  const thread=new T.Color(tint[index]);
  const tone=new T.Color();
  for(let k=0;k<2;k++)for(let i=0;i<=n;i++)for(let j=0;j<cols;j++){
    const a=k*count+i*cols+j;
    if(i&&j)tri.push(a-cols-1,a-1,a,a-cols-1,a,a-cols);
    tone.copy(ivory).lerp(thread,.539*(1-i/n)**2+.29*(i/n)**8);
    if(i===1||i===n-1)tone.lerp(edge,.671);
    if(!j||j===cols-1)tone.lerp(thread,.318);
    tone.multiplyScalar(.913+.067*cos(j*2.267+.419*i));
    colors.push(tone.r,tone.g,tone.b);
  }
  geo.setAttribute('position',attr);
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.setIndex(tri);
  geo.computeVertexNormals();
  geo.attributes.normal.setUsage(T.DynamicDrawUsage);
  geo.boundingSphere=new T.Sphere(new T.Vector3(0,1.233,0),2.683);
  const mat=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.786});
  const mesh=new T.Mesh(geo,mat);
  mesh.name='silk-water-sleeves';
  mesh.receiveShadow=true;
  actor.add(mesh);
  const length=indoors?1.036:1.217;
  return {mesh,attr,cloth:[strip(1,length),strip(-1,length)],last:-Infinity};
}

function attach(c,arm){
  arm.wrist.getWorldPosition(c.pin);
  arm.elbow.getWorldPosition(field);
  c.axis.subVectors(c.pin,field).normalize();
  c.pin.addScaledVector(c.axis,-.032);
  c.width.set(c.sign,0,0).transformDirection(arm.wrist.matrixWorld);
}

// The spun skirt flares below the knee. Keep the ribbon on its exterior,
// with extra clearance at the hem for the width of the hemmed edge.
function clear(p,centre,edge=false){
  const y=p.y-centre.y;
  // Envelope of the embroidered pleats measured through both turns.
  // Project the folded edges too. Their distance from the centreline
  // can exceed 13 cm near the end of a sleeve.
  const knee=clamp((.851-y)*3.84,0,1),hem=clamp((.574-y)*2.28,0,1);
  const radius=.226+.184*knee+.042*hem-.035*clamp((y-1.277)*4,0,1)
    +(edge?0:.074+.012*knee);
  let dx=p.x-centre.x,dz=p.z-centre.z;
  const r2=dx*dx+dz*dz;
  if(r2<radius*radius){
    if(r2<1e-8){dx=0;dz=1;}
    const k=radius/sqrt(dx*dx+dz*dz);
    p.x=centre.x+dx*k;p.z=centre.z+dz*k;
  }
  p.y=max(centre.y+(edge?.023:.049),p.y);
}

function release(c,centre){
  const {nodes,last,pin,link}=c;
  offset.subVectors(pin,centre).setY(0).normalize();
  last.copy(pin);
  for(let i=0;i<=n;i++){
    const {p,v}=nodes[i];
    const f=i*link;
    p.copy(pin).addScaledVector(offset,.269*f);
    p.y-=f*.961;
    if(p.y<centre.y+.111)p.addScaledVector(offset,centre.y+.111-p.y);
    if(i)clear(p,centre);
    v.set(0,0,0);
  }
}

function step(c,centre,t,h,progress){
  const {nodes,link}=c;
  root.lerpVectors(c.last,c.pin,progress);
  const damping=Math.exp(-h*2.937);
  nodes[0].p.copy(root);
  for(let i=1;i<=n;i++){
    const {p,v,old}=nodes[i];
    old.copy(p);
    const phase=i*.337+t*3.17;
    v.multiplyScalar(damping);
    v.y-=8.16*h;
    v.x+=h*(.115*cos(phase)+.16*c.sign);
    v.z+=.131*h*sin(phase*.81);
    p.addScaledVector(v,h);
  }
  // A soft bend constraint resists creases immediately beyond the cuff.
  for(let it=0;it<6;it++){
    for(let i=1;i<=n;i++){
      const u=nodes[i-1].p,v=nodes[i].p;
      if(i<n&&it<3){
        tangent.lerpVectors(u,nodes[i+1].p,.5);
        v.lerp(tangent,i<5?.243:.116);
      }
      offset.subVectors(v,u);
      const len=offset.length();
      if(len>1e-7){
        const factor=(len-link)/len;
        if(i>1)u.addScaledVector(offset,factor*.414);
        v.addScaledVector(offset,-factor*(i>1?.586:1));
      }
      clear(v,centre);
    }
  }
  for(let i=1;i<=n;i++){
    const {p,v,old}=nodes[i];
    v.subVectors(p,old).multiplyScalar(1/h).clampLength(0,4.377);
  }
}

function dress(c,k,centre,attr,t){
  const {nodes,sign}=c;
  across.copy(c.width);
  for(let i=0;i<=n;i++){
    const p=nodes[i].p,u=i/n;
    tangent.subVectors(nodes[min(n,i+1)].p,nodes[max(0,i-1)].p).normalize();
    // Parallel transport the width direction. A camera-facing billboard
    // would lose the edge and flip when viewed from the upper galleries.
    across.addScaledVector(tangent,-across.dot(tangent));
    if(across.lengthSq()<1e-5){
      across.set(0,0,1);
      if(Math.abs(tangent.z)>.97)across.set(1,0,0);
      across.addScaledVector(tangent,-across.dot(tangent));
    }
    across.normalize();
    normal.crossVectors(across,tangent).normalize();
    const half=.056+.071*u**.41+.022*sin(2.69*u);
    for(let j=0;j<cols;j++){
      const x=j*2/(cols-1)-1;
      const phase=8.89*x+1.92*u+sign*.572*sin(4.166*u+2.818*t);
      const fold=(.008+.017*u)*cos(phase)+.036*x*x+.013*sin(phase*.612);
      position.copy(p).addScaledVector(across,half*x).addScaledVector(normal,fold);
      clear(position,centre,true);
      position.applyMatrix4(inverse);
      attr.setXYZ(k*count+i*cols+j,position.x,position.y,position.z);
    }
  }
}

export function drapeSleeves(p,t){
  const {actor,sleeves}=p;
  const {cloth,attr}=sleeves;
  const dt=t-sleeves.last,steps=clamp(ceil(dt*96),1,24);
  actor.updateWorldMatrix(true,false);
  inverse.copy(actor.matrixWorld).invert();
  actor.getWorldPosition(field);
  const centre=sleeves.centre??=V();
  centre.copy(field);
  for(const [k,c] of cloth.entries()){
    attach(c,p.rig.arms[k]);
    if(dt<0||dt>.24||c.last.distanceToSquared(c.pin)>1.345){
      release(c,centre);
      for(let j=0;j<4;j++)step(c,centre,t,1/96,1);
    }
    else if(dt>1e-6)for(let j=1;j<=steps;j++)step(c,centre,t-dt+j*dt/steps,dt/steps,j/steps);
    c.last.copy(c.pin);
    dress(c,k,centre,attr,t);
  }
  attr.needsUpdate=true;
  sleeves.mesh.geometry.computeVertexNormals();
  sleeves.last=t;
}
