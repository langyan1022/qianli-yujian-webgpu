import * as THREE from 'three/webgpu';
import { getCurvedXieshanRoofGeometries } from './xieshan-roof.js';

// The main pass merges village geometry in cells hundreds of metres wide.
// Keep a separate, cheap silhouette for the much smaller sun frustum.
// Layer 29 is invisible to the player's camera, reflections and picking.
const CELL=56;
const key=(x,z)=>x*65536+z;

function gable(ridge=.46) {
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute([
    -.5,0,-.5, .5,0,-.5, .5,0,.5, -.5,0,.5,
    -ridge,1,0, ridge,1,0,
  ],3));
  g.setIndex([0,1,2,0,2,3,0,4,5,0,5,1,3,2,5,3,5,4,0,3,4,1,5,2]);
  g.computeVertexNormals();
  return g;
}

export function createVillageShadows(root, buildings, village, pavilions=[]) {
  const cells=new Map();
  const matrix=new THREE.Matrix4(), size=new THREE.Vector3();
  const add=(kind,m)=>{
    const k=key(Math.floor(m.elements[12]/CELL),Math.floor(m.elements[14]/CELL));
    if(!cells.has(k))cells.set(k,{walls:[],eaves:[],hip:[],branches:[],pavilion:[]});
    cells.get(k)[kind].push(m.clone());
  };
  function part(kind,x,y,z,w,h,d,yaw) {
    matrix.makeRotationY(yaw).scale(size.set(w,h,d)).setPosition(x,y,z);
    add(kind,matrix);
  }
  for(const {group,metrics,variant:v,stiltDesign:hut} of buildings) {
    if(!group || (!metrics?.wallHeight && !hut))continue;
    const {x,y,z}=group.position, s=group.scale.x, a=group.rotation.y;
    if(hut){
      const h=hut.wallHeight, cap=hut.gallery?.cap??hut.floor+h;
      const shift=-.315*s;
      part('walls',x+Math.sin(a)*shift,y+(hut.floor+h*.5)*s,z+Math.cos(a)*shift,4.01*s,h*s,2.76*s,a);
      part('walls',x+Math.sin(a)*.4*s,y+hut.floor*s-.08,z+Math.cos(a)*.4*s,5.04*s,.14*s,4.49*s,a);
      part('eaves',x,y+cap*s,z,5.17*s,1.21*s,(hut.gallery?4.18:5.08)*s,a);
      continue;
    }
    const d=metrics.design;
    if(d){
      part('walls',x,y+d.top*.5-.08,z,d.width-.18,d.top+.10,d.depth-.16,a);
      // Keep the silhouette just below the physical courses. A straight
      // gable above a hipped or curved roof shadows its own lower slope.
      const hip=d.thatch && d.thatchStyle!=='gable';
      const drop=d.thatch?.159:.136;
      const sinA=Math.sin(a),cosA=Math.cos(a);
      part(hip?'hip':'eaves',x+sinA*d.rz,y+d.top-drop,z+cosA*d.rz,
        d.rw,d.roofRise+(d.thatch?.091:-.095),d.rd,a);
      for(const s of [-1,1])for(const u of [d.half-.137,d.bay]){
        const v=d.approach-.085;
        part('walls',x+cosA*u*s+sinA*v,y+d.wallHeight*.5,z-sinA*u*s+cosA*v,.164,d.wallHeight-.38,.164,a);
      }
      part('walls',x+Math.sin(a)*d.approach,y+d.wallHeight-.085,z+Math.cos(a)*d.approach,d.width,.13,.32,a);
      continue;
    }
    const wallH=metrics.wallHeight, h=wallH+(v===3?2.08:0);
    const shift=v===5?-.52*s:0, cx=x+Math.cos(a)*shift, cz=z-Math.sin(a)*shift;
    const w=(v===5?3.04:v===4?3.31:v===7?3.72:3.94)*s;
    part('walls',cx,y+(h*.5-.05)*s,cz,w,(h+.05)*s,(v===8?1.7:2.96)*s,a);
    part('eaves',cx,y+(h+.085)*s,cz,(v===5?4.42:5.46)*s,1.19*s,4.56*s,a);
    if(v===3)part('walls',x,y+(wallH+.03)*s,z,5.02*s,.10*s,3.9*s,a);
  }
  for(const {x,y,z,s} of pavilions){
    // A transverse gable projects a floating triangle across the side plane.
    part('pavilion',x,y+4.63*s,z,s,s,s,0);
    part('walls',x,y+.48*s,z,9.34*s,.14*s,8.32*s,0);
    for(const side of [-1,1]){
      part('walls',x+side*3.48*s,y+.84*s,z,.526*s,.18*s,5.63*s,0);
      part('walls',x+side*3.71*s,y+1.57*s,z,.13*s,.133*s,6.2*s,0);
      for(const end of [-1,1])part('walls',x+side*3.7*s,y+2.63*s,z+end*3*s,.298*s,4.02*s,.298*s,0);
    }
  }
  for (const {x,y,z,scale:s,angle:a} of village.forest) {
    part('walls',x,y+.35*s,z,.036*s,.72*s,.038*s,a);
    part('branches',x,y+.74*s,z,.28*s,.19*s,.25*s,a);
  }
  for (const {x,y,z,scale:s,angle:a} of village.bamboo) {
    part('branches',x,y+.75*s,z,.128*s,.26*s,.1*s,a);
  }

  const material=new THREE.MeshBasicMaterial({shadowSide:THREE.DoubleSide});
  const batches=[];
  const shapes=[['eaves',gable()],['hip',gable(.153)],['walls',new THREE.BoxGeometry()],['branches',new THREE.IcosahedronGeometry(1,0)]];
  if(pavilions.length)shapes.push(['pavilion',getCurvedXieshanRoofGeometries(10.8,9.6,2.5).tileGeom]);
  for(const [kind,geo] of shapes) {
    const counts=Array.from(cells.values(),cell=>cell[kind].length).sort((a,b)=>b-a);
    const capacity=counts.slice(0,25).reduce((a,b)=>a+b,0);
    if(!capacity){geo.dispose();continue;}
    const mesh=new THREE.InstancedMesh(geo,material,capacity);
    mesh.name='homestead-shadow-'+kind;
    mesh.userData.shadowOnly=true;
    mesh.layers.set(29);
    mesh.castShadow=true;
    mesh.frustumCulled=false;
    mesh.matrixAutoUpdate=false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.count=0;
    mesh.visible=false;
    batches.push({kind,mesh});
    root.add(mesh);
  }

  let last;
  return {
    update(viewer) {
      if(!viewer)return;
      const x=Math.floor(viewer.x/CELL),z=Math.floor(viewer.z/CELL);
      const k=key(x,z);
      if(k===last)return;
      last=k;
      for(const {kind,mesh} of batches){
        let n=0;
        for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++){
          const block=cells.get(key(x+i,z+j));
          if(!block)continue;
          for(const m of block[kind])mesh.setMatrixAt(n++,m);
        }
        mesh.visible=n>0;
        mesh.count=n;
        if(n){
          mesh.instanceMatrix.clearUpdateRanges();
          mesh.instanceMatrix.addUpdateRange(0,16*n);
          mesh.instanceMatrix.needsUpdate=true;
        }
      }
    },
  };
}
