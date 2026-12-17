import * as THREE from 'three/webgpu';
import { createVillagePlantWindTSLMaterial } from '../tsl/terrain-foliage-node.js';

// Small bunches grow around a shared crown. Mix upright new shoots with
// arching older leaves and a few sprays of seed on fine stems.
export function weedGeometry() {
  const pos=[], rgb=[], idx=[];
  const {sin,cos}=Math;
  const shade=new THREE.Color(),edge=shade.clone(),tip=shade.clone();
  const tone=[0x627538,0x61844d,0x738146,0x506a34,0x777c45,0x949151,0x879a55];
  let state=1701;
  const random=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296);
  function point(x,y,z,c) {
    pos.push(x,y,z);
    rgb.push(c.r,c.g,c.b);
  }
  function blade(x,z,a,h,w,l,bow,ear) {
    const dx=cos(a),dz=sin(a),twist=(random()-.5)*1.9;
    const base=pos.length/3;
    shade.setHex(tone[Math.floor(random()*tone.length)]);
    tip.setHex(ear ? 0xd0b470 : random()>.7?0xbaba60:0x99ac5b);
    const n=ear?5:4;
    const root=-.052;
    for(let j=0;j<=n;j++){
      const t=j/n,f=(.078*t+.922*t*t);
      const px=x+dx*l*f,pz=z+dz*l*f,py=root+t*(h-root)+sin(Math.PI*t)*bow;
      const k=a+twist*t;
      const q=w*(ear?.86:1.06-Math.pow(t,2.17));
      edge.copy(shade).lerp(tip,t*t*.77).multiplyScalar(.34+.69*t);
      point(px+q*sin(k),py+q*.23,pz-q*cos(k),edge);
      point(px-q*sin(k),py-q*.21,pz+q*cos(k),edge.multiplyScalar(.83));
      if(j<n){
        const i=base+2*j;
        idx.push(i,i+1,i+2,i+2,i+1,i+3);
      }
    }
    if(!ear)return;
    // Alternating spikelets meet the final segment of the stalk.
    for(let j=0;j<12;j++){
      const q=pos.length/3, d=.15*(1-j/12);
      const r=.007+.011*random(),k=j*2.4+a;
      const px=x+dx*l*(1-1.738*d),py=h-(h-root)*d+sin(.2*Math.PI)*bow*d*5,pz=z+dz*l*(1-1.738*d);
      const ux=cos(k)*r,uz=sin(k)*r;
      edge.setHex(j%3?0xb9a363:0xd3bc85);
      point(px,py,pz,edge);
      point(px+.72*ux-.28*uz,py+.015,pz+.72*uz+.28*ux,edge);
      point(px+.72*ux+.28*uz,py+.015,pz+.72*uz-.28*ux,edge);
      point(px+ux,py+.032+.009*random(),pz+uz,tip);
      idx.push(q,q+1,q+2,q+2,q+1,q+3);
    }
  }
  for(let i=0;i<12;i++){
    const a=2.39996*i, r=.34*Math.sqrt(i/12);
    const x=cos(a)*r,z=sin(a)*r*.74;
    const tall=(1.04-.95*r)*(.83+.41*random());
    for(let j=0;j<11;j++){
      const k=a+2.39*j+.3*random(), f=j/11;
      blade(x+cos(k)*.035*f,z+sin(k)*.035*f,k,
        tall*(.186+.096*random()-.112*f),.0037+.0057*random(),.041+f*(.126+.093*random()),tall*f*.114,false);
    }
    if(i%3===0)blade(x,z,a,tall*(.364+.113*random()),.0025,.082+.16*random(),.041,true);
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// One soft, weathered stamp shared by the foot of the walls and the dry earth
// out front. It is tilted to the measured ground slope, never an elevated step.
function contactMaterial() {
  const data=new Uint8Array(96*96*4);
  for(let j=0;j<96;j++)for(let i=0;i<96;i++){
    const x=(i+.5)/48-1, z=(j+.5)/48-1;
    const grain=Math.sin(i*1.7+j*1.03)*Math.cos(i*.39-j*.9);
    const r=Math.max(Math.abs(x),Math.abs(z))+.04*Math.sin(11*x+7*z)+.027*grain;
    const alpha=1-THREE.MathUtils.smoothstep(r,.45,1);
    const k=(j*96+i)*4;
    data[k]=data[k+1]=data[k+2]=220+grain*29;
    data[k+3]=alpha*126;
  }
  const map=new THREE.DataTexture(data,96,96);
  map.minFilter=THREE.LinearMipmapLinearFilter;
  map.magFilter=THREE.LinearFilter;
  map.generateMipmaps=true;
  map.needsUpdate=true;
  return new THREE.MeshBasicMaterial({map,transparent:true,depthWrite:false,polygonOffset:true,
    polygonOffsetFactor:-1,polygonOffsetUnits:-1});
}

export function addVillageYards(root,buildings,groundAt) {
  const blades=[],marks=[],colors=[];
  const frame=new THREE.Matrix4(), point=new THREE.Vector3();
  const v=new THREE.Vector3(), xAxis=v.clone(), zAxis=v.clone(), up=new THREE.Vector3(0,1,0);
  const guard=groundAt.collisionGuard;
  root.updateWorldMatrix(true,false);
  const inverse=root.matrixWorld.clone().invert();
  for(const {group,metrics,baseY,courtyardFootprint} of buildings) {
    if(!group?.parent||metrics?.category!=='residential'||!Number.isFinite(baseY))continue;
    group.updateWorldMatrix(true,false);
    frame.multiplyMatrices(inverse,group.matrixWorld);
    const seed=Math.abs(frame.elements[12]*.011+frame.elements[14]*.98);
    let state=Math.floor(seed*71911);
    const random=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296);
    function flat(x,z) { return point.set(x,0,z).applyMatrix4(frame); }
    function height(x,z) {
      flat(x,z);
      return groundAt(point.x,point.z);
    }
    const y=height(0,0), slopeX=(height(2,0)-height(-2,0))/4, slopeZ=(height(0,1.6)-height(0,-1.6))/3.2;
    if(Math.abs(y-baseY)>.5||Math.abs(slopeX)+Math.abs(slopeZ)>.105)continue;
    function stain(x,z,width,depth,color,offset){
      const ground=height(x,z);
      if(ground<.5||Math.abs(ground-y)>.33)return;
      xAxis.setFromMatrixColumn(frame,0); xAxis.y=slopeX;
      zAxis.setFromMatrixColumn(frame,2); zAxis.y=slopeZ;
      point.y=ground+offset;
      marks.push(new THREE.Matrix4().makeBasis(xAxis.multiplyScalar(width),up,zAxis.multiplyScalar(depth)).setPosition(point));
      colors.push(color);
    }
    const d=metrics.design;
    const door=d?.approach??1.62, step=d?.gate?.threshold??door+.4;
    const depth=(d?.gate?.z??step+3.2)-step;
    stain(0,d?.rz??0,d?d.width+3.14:7.49,d?d.depth+d.veranda+2.84:6.42,0x30261c,.018);
    flat(0,step+depth*.34);
    if(!guard?.pointNearRoad(point.x,point.z,.96))stain(0,step+depth*.34,2.68,depth+1.27,0xad905e,.012);
    function clump(scale) {
      if(guard?.pointNearRoad(point.x,point.z,.34)||groundAt.isInPavedZone?.(point.x,point.z,.15))return;
      const gy=groundAt(point.x,point.z);
      if(gy<.55||Math.abs(gy-y)>.44)return;
      point.y=gy;
      blades.push(new THREE.Matrix4().makeRotationY(random()*6.28)
        .scale(v.set(scale,scale*(.65+random()*.61),scale)).setPosition(point));
    }
    // Small plants collect below the rails where feet do not wear them away.
    // The two middle points are the open wicket. Leave its approach bare.
    const court=courtyardFootprint;
    if(d?.gate && court?.length===10)for(let j=0;j<9;j++){
      if(j===4)continue;
      const [x,z]=court[j],dx=court[j+1][0]-x,dz=court[j+1][1]-z;
      const n=Math.ceil(Math.hypot(dx,dz)*1.38);
      for(let k=0;k<n;k++){
        if(random()<.31) continue;
        const t=(k+.14+.71*random())/n;
        const t2=(random()-.33)*.46/Math.max(.2,Math.hypot(dx,dz));
        point.set(x+dx*t-dz*t2,0,z+dz*t+dx*t2);
        clump(.45+.62*random());
      }
    }
    for(let i=0;i<12;i++){
      const sign=i%2?-1:1;
      const x=sign*(i<6 ? (d?.half??2.1)+.32+random()*.84 : 1.14+random()*(d?d.half-1:1.25));
      const z=i<6 ? (random()-.5)*(d?.depth??3.9) : (i<10?door:-(d?.front??1.62))+(i<10?1:-1)*(.4+random()*1.53);
      flat(x,z);
      clump(.76+.64*random());
    }
  }
  function batch(name,geo,material,matrices,tints){
    const im=new THREE.InstancedMesh(geo,material,matrices.length);
    im.name='village-craft-'+name;
    im.userData.villageCraft=true;
    im.receiveShadow=name==='grass';
    const color=new THREE.Color();
    matrices.forEach((m,i)=>{
      im.setMatrixAt(i,m);
      if(tints) im.setColorAt(i,color.setHex(tints[i]));
    });
    root.add(im);
  }
  if(marks.length)batch('worn-earth',new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2),contactMaterial(),marks,colors);
  if(blades.length)batch('grass',weedGeometry(),createVillagePlantWindTSLMaterial(),blades);
}
