import * as T from 'three';
import {writeFile} from 'node:fs/promises';
export const pt=(x,y,z)=>new T.Vector3(x,y,z);
const {abs,sin,cos,min,max,PI}=Math;
const tau=2*PI;
const along=pt(0,1,0);

// Faces are unwrapped into four regions of one shared texture. Keep U within
// a single timber for long edges, run V along the grain. A separate strip
// across the second region is textured and shaded as metal.
const panels=[[.021,.018,.458,.462],[.521,.018,.458,.349],[.513,.401,.472,.088],
  [.013,.513,.474,.474],[.513,.513,.474,.474]];
const quarters=[.114,.257,.397,.536,.687,.824,.953];
export const wood=(c=0xb18155)=>[0,c],paint=c=>[1,c],metal=c=>[2,c],flax=c=>[3,c],damask=c=>[4,c];

export function joinery(){
  const P=[],N=[],UV=[],color=[],rotor=[],indices=[];
  let roll=0,seed=82419;
  const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  function add(geo,[id,tint],tx=0,ty=0,tz=0,rx=0,ry=0,rz=0){
    const {position:p,normal:n,uv}=geo.attributes;
    if(!n)geo.computeVertexNormals();
    geo.rotateX(rx).rotateY(ry).rotateZ(rz).translate(tx,ty,tz);
    const off=P.length/3,c=new T.Color(tint).multiplyScalar(.908+rnd()*.091);
    let [u,v,w,h]=panels[id];
    if(id===0||id===1){
      const centre=quarters[Math.floor(rnd()*quarters.length)];
      w=.038+rnd()*.007;
      u=(id+centre)*.5-w*.5;
      const cut=h*rnd()*.46;
      h-=cut;v+=cut*rnd();
    }
    for(let i=0;i<p.count;i++){
      P.push(p.getX(i),p.getY(i),p.getZ(i));
      const norm=geo.attributes.normal;
      N.push(norm.getX(i),norm.getY(i),norm.getZ(i));
      UV.push(u+w*uv.getX(i),v+h*uv.getY(i));
      const fade=.947+.053*norm.getY(i);
      color.push(c.r*fade,c.g*fade,c.b*fade);
      rotor.push(roll);
    }
    if(geo.index)for(const i of geo.index.array)indices.push(off+i);
    else for(let i=0;i<p.count;i++)indices.push(off+i);
  }

  function fabric(mat,fn,a=12,b=12,opposite=false) {
    const geo=new T.BufferGeometry(),positions=[],uv=[],ix=[];
    for(let j=0;j<=b;j++)for(let i=0;i<=a;i++){
      const u=i/a,v=j/b;
      const p=fn(u,v);
      positions.push(p.x,p.y,p.z);uv.push(u,v);
      if(i===a||j===b)continue;
      const k=j*(a+1)+i,r=k+a+1;
      if(opposite)ix.push(k,r,k+1,k+1,r,r+1);
      else ix.push(k,k+1,r,k+1,r+1,r);
    }
    geo.setIndex(ix);
    geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    add(geo,mat);
  }

  // Rectangular stock with a narrow planed arris on all four long edges.
  // A lug or a lattice bar can use plain stock without a chamfer.
  function beam(mat,p,q,w,d=w,edge=.005,pref=null,endScale=1){
    const axis=q.clone().sub(p).normalize();
    const x=(pref??(abs(axis.x)<.85?pt(1,0,0):along)).clone().projectOnPlane(axis).normalize();
    const y=axis.clone().cross(x).normalize();
    const a=w/2,b=d/2,k=min(edge,a*.48,b*.48);
    const section=k>0?[[a-k,-b],[a,-b+k],[a,b-k],[a-k,b],[-a+k,b],[-a,b-k],[-a,-b+k],[-a+k,-b]]:
      [[a,-b],[a,b],[-a,b],[-a,-b]];
    const geo=new T.BufferGeometry(),positions=[],uv=[],ix=[];
    const line=(i,t)=>{
      const [u,v]=section[i%section.length],s=t?endScale:1;
      const pos=(t?q:p).clone().addScaledVector(x,u*s).addScaledVector(y,v*s);
      positions.push(pos.x,pos.y,pos.z);
    };
    for(let i=0;i<section.length;i++) {
      const h=positions.length/3;
      line(i,0);line(i+1,0);line(i,1);line(i+1,1);
      uv.push(0,0,1,0,0,1,1,1);ix.push(h,h+1,h+2,h+1,h+3,h+2);
    }
    for(const t of [0,1]){
      const h=positions.length/3;
      for(let i=0;i<section.length;i++){
        line(i,t);const [u,v]=section[i];
        uv.push(.5+u/w,.5+v/d);
        if(i>=2)ix.push(h,h+(t?i-1:i),h+(t?i:i-1));
      }
    }
    geo.setIndex(ix);
    geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    add(geo,mat);
  }
  function bar(mat,w,h,d,x,y,z,e=.005){
    if(w>=d&&w>=h)beam(mat,pt(x-w/2,y,z),pt(x+w/2,y,z),h,d,e);
    else if(h>=d)beam(mat,pt(x,y-h/2,z),pt(x,y+h/2,z),w,d,e);
    else beam(mat,pt(x,y,z-d/2),pt(x,y,z+d/2),w,h,e);
  }
  function pipe(mat,arr,radius,n=20,sides=5,closed=false){
    const curve=new T.CatmullRomCurve3(arr,closed);
    add(new T.TubeGeometry(curve,n,radius,sides,closed),mat);
  }
  function knob(mat,x,y,z,a,b=a,c=a,segments=8) {
    add(new T.SphereGeometry(1,segments,6).scale(a,b,c),mat,x,y,z);
  }
  function lathe(mat,x,y,z,profile,side=0,n=32){
    const points=profile.map(([r,h])=>new T.Vector2(r,h));
    add(new T.LatheGeometry(points,n),mat,x,y,z,0,0,-side*PI*.5);
  }

  function wheel(s,x,y,z,r,rich){
    roll=1;
    const amber=rich?metal(0xd5a455):metal(0x98775a);
    const iron=metal(0x62594b),rim=rich?paint(0x84422b):wood(0xa56a3d);
    const tire=(rad,w,d,mat)=>lathe(mat,s*x,y,z,
      [[rad-d,-w],[rad-d,w],[rad-.004,w],[rad,w-.004],[rad,-w+.004],[rad-.004,-w],[rad-d,-w]].reverse(),s,48);
    tire(r-.012,.054,.078,rim);
    tire(r,.059,.016,iron);
    tire(r-.027,.057,.009,rich?amber:iron);
    const n=rich?20:16;
    for(let j=0;j<n;j++){
      const a=tau*j/n;
      const spoke=(u,b=0)=>pt(s*(x+b),y+cos(a)*u,z+sin(a)*u);
      beam(rim,spoke(.109,.021),spoke(r-.081),.052,.047,.005,null,.706);
      if(j%2===0) {
        beam(iron,spoke(r-.078),spoke(r-.016),.111,.012,0);
        knob(amber,...spoke(r-.049,.058).toArray(),.009,.011,.011,6);
      }
    }
    lathe(rim,s*x,y,z,[[.044,-.138],[.102,-.138],[.132,-.055],[.142,.06],
      [.118,.073],[.088,.155],[.061,.163],[.044,.163]],s,24);
    lathe(iron,s*x,y,z,[[.125,.03],[.148,.031],[.143,.065],[.12,.079],[.114,.079]],s,24);
    lathe(amber,s*x,y,z,[[.097,.116],[.106,.116],[.093,.157],[.084,.167],[.012,.168]],s,24);
    knob(iron,s*(x+.17),y,z,.031,.053,.053,10);
    roll=0;
  }

  return {P,N,UV,color,rotor,indices,add,bar,beam,pipe,knob,lathe,fabric,wheel,rnd};
}

// Offline vertex occlusion from a hemisphere of depth maps. This gives
// shadow to the joints, beneath the valance and between the wheel spokes.
// Keep it weak on rotating pieces so the shadow never sticks to a wheel.
function shade({P,N,color,indices,rotor}){
  const n=P.length/3,R=384,S=R/5;
  const depth=new Float32Array(R*R),u=new Float32Array(n),v=new Float32Array(n),
    h=new Float32Array(n),lit=new Float32Array(n),total=new Float32Array(n);
  const axis=pt(0,0,0),p=pt(0,0,0);
  for(let step=0;step<32;step++){
    const y=(step+.5)/26-.235,r=Math.sqrt(1-y*y);
    axis.set(r*cos(step*2.39996),y,r*sin(step*2.39996));
    const right=pt(0,0,0).crossVectors(axis,along).normalize();
    const vertical=pt(0,0,0).crossVectors(right,axis);
    depth.fill(-100);
    for(let i=0;i<n;i++){
      p.fromArray(P,i*3).sub(centre);
      u[i]=R*.5+S*p.dot(right);v[i]=R*.5+S*p.dot(vertical);h[i]=p.dot(axis);
    }
    for(let j=0;j<indices.length;j+=3){
      const a=indices[j],b=indices[j+1],c=indices[j+2];
      const bx=u[b]-u[a],by=v[b]-v[a],cx=u[c]-u[a],cy=v[c]-v[a];
      const det=bx*cy-by*cx;
      if(abs(det)<.01)continue;
      const x0=Math.ceil(min(u[a],u[b],u[c])),x1=Math.floor(max(u[a],u[b],u[c]));
      const y0=Math.ceil(min(v[a],v[b],v[c])),y1=Math.floor(max(v[a],v[b],v[c]));
      for(let t=y0;t<=y1;t++)for(let x=x0;x<=x1;x++){
        const dx=x-u[a],dy=t-v[a];
        const m=(dx*cy-dy*cx)/det,p=(dy*bx-dx*by)/det;
        if(m<0||p<0||m+p>1)continue;
        const z=h[a]+(h[b]-h[a])*m+(h[c]-h[a])*p;
        depth[t*R+x]=max(depth[t*R+x],z);
      }
    }
    for(let i=0;i<n;i++){
      const facing=p.fromArray(N,i*3).dot(axis);
      if(facing<.135)continue;
      const w=facing*(y+1.15);
      total[i]+=w;
      const a=Math.round(u[i]),b=Math.round(v[i]);
      const d=depth[b*R+a]-h[i];
      if(d<.012/facing)lit[i]+=w;
    }
  }
  for(let i=0;i<n;i++){
    const ao=total[i]?lit[i]/total[i]:.6;
    const light=rotor[i]?.73+.27*ao:.364+.636*ao;
    for(let j=0;j<3;j++)color[i*3+j]*=light;
  }
}
const centre=pt(0,1.38,.425);

export async function saveCoach(mesh,id,destination) {
  shade(mesh);
  const attrs={},accessors=[],bufferViews=[],buffers=[];
  let offset=0;
  function attribute(name,type,size,array,componentType,normalized=false){
    const a={bufferView:bufferViews.length,componentType,count:array.length/size,type};
    if(normalized)a.normalized=true;
    if(name==='POSITION'){
      a.min=[Infinity,Infinity,Infinity];a.max=[-Infinity,-Infinity,-Infinity];
      for(let i=0;i<array.length;i++){
        a.min[i%3]=min(a.min[i%3],array[i]);a.max[i%3]=max(a.max[i%3],array[i]);
      }
    }
    if(array.some(v=>!Number.isFinite(v)))throw Error(id+' invalid '+name);
    if(name)attrs[name]=accessors.length;
    bufferViews.push({buffer:0,byteOffset:offset,byteLength:array.byteLength,target:name?34962:34963});
    buffers.push(Buffer.from(array.buffer));
    const pad=(4-array.byteLength%4)%4;
    if(pad)buffers.push(Buffer.alloc(pad));
    offset+=array.byteLength+pad;
    accessors.push(a);
    return accessors.length-1;
  }
  const {P,N,UV,color,rotor,indices}=mesh;
  attribute('POSITION','VEC3',3,Float32Array.from(P),5126);
  attribute('NORMAL','VEC3',3,Float32Array.from(N),5126);
  attribute('TEXCOORD_0','VEC2',2,Float32Array.from(UV),5126);
  attribute('COLOR_0','VEC3',3,Float32Array.from(color),5126);
  attribute('_WHEEL','SCALAR',1,Float32Array.from(rotor),5126);
  const i=attribute(null,'SCALAR',1,Uint32Array.from(indices),5125);
  const g={
    asset:{version:'2.0',generator:'千里江山 · 车作'},scene:0,scenes:[{nodes:[0]}],
    nodes:[{mesh:0,name:id}],meshes:[{name:id,primitives:[{attributes:attrs,indices:i,material:0}]}],
    extensionsUsed:['EXT_texture_webp'],extensionsRequired:['EXT_texture_webp'],
    images:['grain','normal','arm'].map(tag=>({uri:'coach-'+tag+'.webp'})),
    textures:[0,1,2].map(source=>({extensions:{EXT_texture_webp:{source}}})),
    materials:[{name:'worn-joinery',doubleSided:true,extras:{coachWheelMask:true},
      normalTexture:{index:1,scale:.74},
      pbrMetallicRoughness:{baseColorTexture:{index:0},metallicRoughnessTexture:{index:2}},
    }],
    accessors,bufferViews,buffers:[{byteLength:offset}],
  };
  const json=Buffer.from(JSON.stringify(g)),n=(json.length+3)&~3;
  const bytes=28+n+offset,header=Buffer.alloc(20+n,32),bin=Buffer.alloc(8);
  header.write('glTF');header.writeUInt32LE(2,4);header.writeUInt32LE(bytes,8);
  header.writeUInt32LE(n,12);header.write('JSON',16);json.copy(header,20);
  bin.writeUInt32LE(offset);bin.write('BIN',4);
  await writeFile(destination,Buffer.concat([header,bin,...buffers]));
  return {tris:indices.length/3,sizeKB:Math.round(bytes/102.4)/10};
}
