import * as THREE from 'three/webgpu';
import { attribute } from 'three/tsl';

const ANIMAL_CONTACT = {
  cat:[.48,.86], dog:[.79,1.48], fox:[.73,1.39], wolf:[.88,1.64],
  goat:[.76,1.42], chicken:[.45,.57], goose:[.57,.88], hare:[.44,.62],
  horse:[1.38,2.74], donkey:[1.2,2.23], buffalo:[1.77,2.95],
  deer:[.90,1.88], boar:[.99,1.74], pheasant:[.43,.67], monkey:[.72,.80],
};

// Contact shading stays available on low presets. One instanced plane batch,
// independent of the directional shadow pass and its cached update frequency.
export function featherTexture(walker=false) {
  const size=64, data=new Uint8Array(size*size*4);
  for(let j=0;j<size;j++) for(let i=0;i<size;i++) {
    const x=(i+.5)/32-1,z=(j+.5)/32-1;
    // Flatten the centre along the light ray so a long morning shadow
    // remains attached to the boots instead of reading as a separate dot.
    const r2=x*x+(walker?Math.max(0,Math.abs(z)-.39)/.61:z)**2;
    const a=Math.max(0,1-r2);
    const k=(j*size+i)*4;
    data[k]=data[k+1]=data[k+2]=255;
    data[k+3]=Math.round(255*a*a*(walker?.68:.46+.54*Math.exp(-r2*14)));
  }
  const t=new THREE.DataTexture(data,size,size);
  t.magFilter=THREE.LinearFilter;
  t.minFilter=THREE.LinearFilter;
  t.needsUpdate=true;
  return t;
}

// Reuse the last emitted positions when a crowd group ticks on alternate frames.
export function commitWalkerShadows(contacts, groups, hero) {
  contacts.setSun(hero?.lightDirection,hero?.sunlight);
  if (hero?.active) contacts.person(hero.x, hero.y, hero.z, 1.07);
  for (const group of groups) {
    const a = group.footprints;
    if (!a) continue;
    for (let i = 0; i < a.length; i += 4) {
      contacts.person(a[i], a[i+1], a[i+2], a[i+3]);
    }
  }
  contacts.commit();
}

export function createGroundShade(parent,capacity,name,options={}) {
  const Material=options.boots ? THREE.MeshBasicNodeMaterial : THREE.MeshBasicMaterial;
  const mat=new Material({
    map:featherTexture(options.walker),color:options.color??0x261c1b,transparent:true,
    depthWrite:false,opacity:options.opacity??.57,
    blending:options.light?THREE.AdditiveBlending:THREE.NormalBlending,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2,
  });
  const mesh=new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2),mat,capacity);
  mesh.name=name;
  mesh.frustumCulled=false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.count=0;
  mesh.visible=false;
  mesh.renderOrder=options.light?2:1;
  parent.add(mesh);
  let n=0;
  const matrix=new THREE.Matrix4();
  const toe=new THREE.Vector3(), heel=new THREE.Vector3();
  const fade=options.boots ? new THREE.InstancedBufferAttribute(new Float32Array(capacity).fill(1),1) : null;
  if(fade){
    mesh.geometry.setAttribute('footFade',fade.setUsage(THREE.DynamicDrawUsage));
    mat.opacityNode=attribute('footFade','float').mul(mat.opacity);
  }
  let previousFeet=0;
  let sx=0,sz=0,reach=0;
  return {
    mesh,
    setSun(sun, strength=1) {
      const horizontal=sun ? Math.hypot(sun.x,sun.z) : 0;
      reach=0;
      if(horizontal<.01 || sun.y<=0 || !(strength>0))return;
      sx=-sun.x/horizontal;
      sz=-sun.z/horizontal;
      reach=Math.min(2.42,1.58*horizontal/sun.y)*Math.min(1,strength);
    },
    // Use the support interval of each boot, after IK and the mantle's
    // breathing offset. A lifted foot loses contact without a hard pop.
    // Submit before the regular crowd, sharing its single instance batch.
    boots(soles,surface) {
      if(!fade || n!==0 || !surface)return;
      const contact=surface.sole??surface;
      for(const {bone,points} of soles??[]) {
        if(n>=capacity || points.length<18)break;
        bone.updateWorldMatrix(true,false);
        heel.copy(points[9]).applyMatrix4(bone.matrixWorld);
        toe.copy(points[17]).applyMatrix4(bone.matrixWorld);
        let a=contact(heel.x,heel.z,heel.y),b=contact(toe.x,toe.z,toe.y);
        if(!Number.isFinite(a+b)||Math.abs(a-b)>.27)continue;
        // Clip a shadow that would otherwise bridge two different treads.
        let clipped=false;
        if(Math.abs(a-b)>.035) {
          const mid=contact((heel.x+toe.x)*.5,(heel.z+toe.z)*.5,(heel.y+toe.y)*.5);
          if(Math.abs(mid-(a+b)*.5)>.013) {
            const low=a<b?heel:toe, high=a<b?toe:heel, top=Math.max(a,b);
            let lo=0,hi=1;
            for(let j=0;j<5;j++){
              const t=(lo+hi)*.5;
              const y=contact(low.x+(high.x-low.x)*t,low.z+(high.z-low.z)*t,high.y);
              if(y>top-.02)hi=t;
              else lo=t;
            }
            low.lerp(high,hi);
            a=b=top;
            clipped=true;
          }
        }
        const gap=Math.min(heel.y-a,toe.y-b);
        if(gap>.165 || gap<-.115)continue;
        const dx=toe.x-heel.x,dz=toe.z-heel.z;
        const len=Math.hypot(dx,dz);
        if(len<.015)continue;
        const w=.239/len, k=clipped ? 1 : 1+.152/len;
        matrix.set(
          dz*w,0,dx*k,(toe.x+heel.x)*.5,
          0,1,(b-a)*k,(a+b)*.5+.006,
          -dx*w,0,dz*k,(toe.z+heel.z)*.5,
          0,0,0,1
        );
        fade.setX(n,1.8*(1-THREE.MathUtils.smoothstep(gap,.004,.165)));
        mesh.setMatrixAt(n++,matrix);
      }
      if(previousFeet>n)fade.array.fill(1,n,previousFeet);
      previousFeet=n;
      fade.needsUpdate=true;
    },
    // A moving contact and a soft, elongated shadow share one instanced batch.
    // Sample the far end on hills. Never bridge a step, embankment or wall.
    person(x,y,z,scale=1,surface=null) {
      if(!(scale>0) || n>=capacity)return;
      this.add(x,y,z,.92*scale,.634*scale);
      const len=reach*scale;
      if(n>=capacity || !(len>.15))return;
      const dx=sx*len, dz=sz*len;
      const dy=surface?surface(x+dx,z+dz)-y:0;
      if(!Number.isFinite(dy)||Math.abs(dy)>.40*len+.06)return;
      const w=scale*.86;
      matrix.set(
        sz*w,0,dx*1.45,x+dx*.43,
        0,1,dy*1.45,y+.032+dy*.43,
        -sx*w,0,dz*1.45,z+dz*.43,
        0,0,0,1
      );
      mesh.setMatrixAt(n++,matrix);
    },
    animal(species,x,y,z,yaw,scale=1) {
      if(n>=capacity || !(scale>0))return;
      const size=ANIMAL_CONTACT[species];
      if(!size)return;
      const w=size[0]*scale,d=size[1]*scale;
      const c=Math.cos(yaw),s=Math.sin(yaw);
      matrix.set(
        c*w,0,s*d,x,
        0,1,0,y+.022,
        -s*w,0,c*d,z,
        0,0,0,1
      );
      mesh.setMatrixAt(n++,matrix);
    },
    add(x,y,z,w=1.2,d=.81) {
      if(n>=capacity)return;
      matrix.makeScale(w,1,d).setPosition(x,y+.012,z);
      mesh.setMatrixAt(n++,matrix);
    },
    commit() {
      mesh.visible=n>0;
      mesh.count=n;
      if(n){
        mesh.instanceMatrix.clearUpdateRanges();
        mesh.instanceMatrix.addUpdateRange(0, n*16);
        mesh.instanceMatrix.needsUpdate=true;
      }
      n=0;
    },
  };
}

// These extras are not in the village or capital pedestrian systems. The
// elevated decks of passing vessels, mounted riders and balconies do not
// belong on the terrain beneath them. Skip unless the feet meet a surface.
export function projectLocalContacts(shade,buckets,cx,cz,light) {
  const {surfaceYAt,direction,sunlight,walkingShadows} = light;
  shade.setSun(direction,sunlight);
  for (const {visibleRecs,occupied,inst} of buckets) {
    if (!inst.visible && !occupied.size) continue;
    for (const actor of visibleRecs) {
      const {wx:x,wy:y,wz:z,sc} = actor;
      const d2=(x-cx)**2+(z-cz)**2;
      if (!(d2<50*50) || !actor.registeredInBucket) continue;
      if (Math.abs(actor.contactX-x)+Math.abs(actor.contactZ-z)>.12 || actor.contactX==null) {
        actor.contactX=x;
        actor.contactZ=z;
        actor.contactY=surfaceYAt(x,z,y);
      }
      const floor=actor.contactY;
      if (!(Math.abs(floor-y)<.206)) continue;
      if(walkingShadows && d2<16*16 && occupied.has(actor)) shade.add(x,floor,z,.88*sc,.59*sc);
      else shade.person(x,floor,z,sc);
    }
  }
  shade.commit();
}
