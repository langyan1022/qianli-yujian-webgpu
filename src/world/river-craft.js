import * as THREE from 'three/webgpu';
import { part } from './painted-part.js';
import { SongStandardNodeMaterial } from '../tsl/material-base.js';
import { dressQuarryStone, weatheredJoinery } from '../tsl/settlement-node.js';

const up=new THREE.Vector3(0,1,0);
const frame=new THREE.Object3D();
export const halfTurn=Math.PI, rightAngle=Math.PI*.5;
export const granite=0x888378,grey=0x726f66,pale=0xc1bca8,warm=0x998b71,deep=0x4b4c49;
export const cedar=0x875139,bark=0x593626,dark=0x3e261e,cinnabar=0x954127,brass=0xc49247;

// Eight-sided cut corners and offset arrises keep single stones legible
// in grazing light, without tessellating the straight faces of the block.
export function hewn(w,h,d,chamfer=.054){
  const t=Math.min(w*.192,h*.23,d*.192,chamfer);
  const g=new THREE.BufferGeometry();
  const vertices=[],uv=[],indices=[];
  const rings=[[-h*.5,t],[-h*.5+t,0],[h*.5-t,0],[h*.5,t]];
  for(const [y,inset] of rings){
    const a=w*.5-inset,b=d*.5-inset;
    for(const [x,z] of [[-a+t,b],[a-t,b],[a,b-t],[a,-b+t],[a-t,-b],[-a+t,-b],[-a,-b+t],[-a,b-t]]){
      vertices.push(x,y,z);
      uv.push(x+z,y);
    }
  }
  for(let j=0;j<8;j++){
    for(let i=0;i<3;i++){
      const a=i*8+j,b=i*8+(j+1)%8;
      indices.push(a,b,a+8,b,b+8,a+8);
    }
    if(j>0&&j<7)indices.push(0,j+1,j,24,j+24,j+25);
  }
  g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

export function carve(draw) {
  return part((box,put)=>{
    function span(a,b,w,d,tint,sides=0){
      const p=new THREE.Vector3(...a),q=new THREE.Vector3(...b);
      const delta=q.clone().sub(p);
      const length=delta.length();
      const bar=sides?new THREE.CylinderGeometry(w,d,length,sides):new THREE.BoxGeometry(w,length+.006,d);
      bar.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up,delta.normalize()));
      put(bar,tint,...p.lerp(q,.5).toArray());
    }
    const block=(w,h,d,color,x,y,z,edge,...rotation)=>put(hewn(w,h,d,edge),color,x,y,z,...rotation);
    const post=(r,h,shade,x,y,z,n=10,foot=r)=>put(new THREE.CylinderGeometry(r,foot,h,n),shade,x,y,z);
    const turn=(profile,tint,x,y,z,n=12)=>put(new THREE.LatheGeometry(profile.map(a=>new THREE.Vector2(...a)),n),tint,x,y,z);
    const oval=(w,h,d,tint,x,y,z,a=0,n=10)=>{
      const g=new THREE.SphereGeometry(1,n,Math.max(5,n/2)).scale(w,h,d);
      put(g,tint,x,y,z,0,0,a);
    };
    const strand=(points,r,tint,sides=5,sections=points.length*2)=>{
      const curve=new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p)));
      put(new THREE.TubeGeometry(curve,sections,r,sides,false),tint,0,0,0);
    };
    const panel=(a,b,coord,tint,shade=null)=>{
      const geom=new THREE.PlaneGeometry(1,1,a,b);
      const {position}=geom.attributes;
      const colors=shade?new THREE.BufferAttribute(new Float32Array(position.count*3),3):null;
      const dye=new THREE.Color(tint);
      for(let v=0,i=0;v<=b;v++)for(let u=0;u<=a;u++,i++){
        position.setXYZ(i,...coord(u/a,v/b,u,v));
        if(colors){
          const tone=shade(u/a,v/b,u,v,dye.set(tint));
          colors.setXYZ(i,tone.r,tone.g,tone.b);
        }
      }
      if(colors)geom.setAttribute('color',colors);
      geom.computeVertexNormals();
      put(geom,tint,0,0,0);
    };
    draw({put,box,post,turn,span,block,oval,strand,panel});
  });
}

export function paintedStone(light){
  const mat=dressQuarryStone(new SongStandardNodeMaterial({side:THREE.DoubleSide,vertexColors:true}));
  mat.name='bian-carved-stone';
  light?.light(mat,{shade:.23,spill:1.87});
  return mat;
}

export function paintedWood(light){
  const mat=weatheredJoinery();
  mat.name='bian-waterside-joinery';
  light?.light(mat,{shade:.32,spill:1.59});
  return mat;
}

export function solid(root,name,geometry,material,cast=true){
  const m=new THREE.Mesh(geometry,material);
  m.castShadow=cast;
  m.receiveShadow=true;
  m.name=name;
  root.add(m);
  return m;
}

export function copies(root,name,geometry,material,placements,cast=true){
  const mesh=new THREE.InstancedMesh(geometry,material,placements.length);
  for(let i=0;i<placements.length;i++){
    const [x,y,z,yaw=0,s=1,tint,pitch=0,roll=0]=placements[i];
    frame.position.set(x,y,z);
    if(Array.isArray(s))frame.scale.fromArray(s);
    else frame.scale.setScalar(s);
    frame.rotation.set(pitch,yaw,roll,'YXZ');
    frame.updateMatrix();
    mesh.setMatrixAt(i,frame.matrix);
    if(tint!=null)mesh.setColorAt(i,new THREE.Color(tint));
  }
  mesh.name=name;
  mesh.castShadow=cast;
  mesh.receiveShadow=true;
  root.add(mesh);
  return mesh;
}

// Filter static, uncoloured instances in world coordinates. The source
// matrices and the initial bounding sphere stay intact across long jumps.
export function nearbyCopies(mesh, radius) {
  const attr=mesh.instanceMatrix, source=attr.array.slice(), total=mesh.count;
  const order=Uint32Array.from({length:total},(_,i)=>i);
  const limit=radius*radius;
  mesh.computeBoundingSphere();
  attr.setUsage(THREE.DynamicDrawUsage);
  return viewer=>{
    let n=0,first=total;
    for(let i=0;i<total;i++){
      const from=i*16;
      if(viewer){
        const dx=source[from+12]-viewer.x,dy=source[from+13]-viewer.y,dz=source[from+14]-viewer.z;
        if(dx*dx+dy*dy+dz*dz>limit)continue;
      }
      if(order[n]!==i){
        order[n]=i;
        first=Math.min(n,first);
        attr.array.set(source.subarray(from,from+16),n*16);
      }
      n++;
    }
    if(first<n)attr.needsUpdate=true;
    mesh.count=n;
    mesh.visible=n>0;
  };
}


// A cut face and its bevel share the same projected grain. Duplicate
// corner normals at the mortar so flat stone stays flat in low light.
export function stonework(draw,soot=0x514e46) {
  const p=[],c=[],idx=[];
  const mix=(a,b,t)=>a.map((n,i)=>n+(b[i]-n)*t);
  const color=new THREE.Color();
  function quad(corners,tint,value=1) {
    const n=p.length/3;
    color.set(tint).multiplyScalar(value);
    for(const xyz of corners){p.push(...xyz);c.push(color.r,color.g,color.b);}
    idx.push(n,n+1,n+2);
    if(corners.length===4)idx.push(n+2,n+3,n);
  }
  function relief(corners,tint,normal,bevel=.019){
    const centre=mix(mix(corners[0],corners[2],.5),mix(corners[1],corners[3],.5),.5);
    const shoulder=corners.map(a=>mix(a,centre,bevel));
    const crown=corners.map(a=>mix(a,centre,bevel*2.17).map((v,i)=>v+normal[i]));
    quad(corners,soot,.63);
    quad(crown,tint);
    for(let i=0;i<4;i++){
      const j=(i+1)%4;
      quad([shoulder[i],shoulder[j],crown[j],crown[i]],tint,i===2?1.12:.84);
    }
  }
  draw(quad,relief);
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(c,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(new Float32Array(p.length/3*2),2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
