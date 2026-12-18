import * as THREE from 'three/webgpu';
import { uploadInstances } from '../instance-upload.js';
import {orchardMaterials} from '../tsl/orchard-node.js';
import {riverbankTree,riverbankPlants,mulberryTree} from './riverbank-trees.js';
import {gardenFoliage} from './riverbank-foliage.js';
const {floor}=Math;

export function mulberryTransform(matrix,{x,y,z,scale,angle}){
  const sy=scale*(.953+.077*Math.sin(x+z));
  matrix.makeRotationY(angle).scale({x:scale,y:sy,z:scale}).setPosition(x,y,z);
  return matrix;
}

export function plantMulberries(parent,positions){
  if(!positions.length)return [];
  const meshes=[],tree=new THREE.Matrix4(),tint=new THREE.Color();
  const leaves=gardenFoliage(),{bark}=orchardMaterials();
  for(const far of [false,true]){
    const {trunk,crown}=mulberryTree(far);
    for(const geo of [trunk,crown]){
      const wood=geo===trunk;
      const mesh=new THREE.InstancedMesh(geo,wood?bark:leaves,positions.length);
      mesh.name='mulberry-dyke-'+(wood?'trunk':'crown')+(far?'-far':'-near');
      mesh.userData.orchardLOD={far,distance:61};
      if(wood&&!far)mesh.userData.trunkProfile={radius:.224,height:1.741};
      mesh.receiveShadow=true;
      positions.forEach((t,i)=>{
        const {x,z}=t;
        mesh.setMatrixAt(i,mulberryTransform(tree,t));
        if(!wood){
          const light=Math.sin(x*1.712+z*.322);
          mesh.setColorAt(i,tint.setRGB(.89+.174*light,1.069+.13*light,.804-.061*light));
        }
      });
      parent.add(mesh);
      meshes.push(mesh);
    }
  }
  return meshes;
}

// Each botanical layer has a single pool for the whole moat. Do not merge
// willow crowns into stonework, or their translucent tips and wind are lost.
export function riverbankPool(parent,prefix,site='street'){
  const leaves=gardenFoliage(),{bark}=orchardMaterials();
  const willow=[],shrubs=[],grass=[],details=[],update=[];
  let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
  const cell=24,bins=new Map(),key=(i,j)=>i*1024+j;
  const item=new THREE.Object3D();
  function place(list,x,y,z,yaw,w,h,color,kind){
    item.position.set(x,y,z);
    item.rotation.set(0,yaw,0);
    item.scale.set(w,h,w);
    item.updateMatrix();
    const p={x,y,z,transform:item.matrix.clone(),tone:new THREE.Color(color),kind};
    list.push(p);
    if(list===details){
      left=Math.min(left,x-38);
      right=Math.max(right,x+38);
      top=Math.min(top,z-38);
      bottom=Math.max(bottom,z+38);
      const id=key(floor(x/cell),floor(z/cell));
      if(!bins.has(id))bins.set(id,[]);
      bins.get(id).push(p);
    }
  }
  function batch(name,list,geo,mat,near,far,cast,padding){
    if(list.length===0)return;
    const mesh=new THREE.InstancedMesh(geo,mat,list.length);
    mesh.userData.noConsolidate=true;
    // Empty willow rows have no bounds at the ferry. Stage a sample for
    // both the HDR view and the river mirror before the first fast pass.
    if(list===willow){
      mesh.userData.woodlandBatch=true;
      mesh.matrixAutoUpdate=false;
    }
    mesh.name=prefix+'-'+name;
    mesh.castShadow=cast;
    mesh.receiveShadow=true;
    mesh.userData.reflectionDetail=!cast&&near===0;
    mesh.instanceMatrix.setUsage(THREE.StreamDrawUsage);
    mesh.setColorAt(0,list[0].tone);
    mesh.instanceColor.setUsage(THREE.StreamDrawUsage);
    const order=new Int32Array(list.length).fill(-1);
    mesh.count=0;
    mesh.visible=false;
    update.push(({x,y,z})=>{
      let n=0,dirty=false;
      for(let i=0;i<list.length;i++){
        const p=list[i],d=(x-p.x)**2+(z-p.z)**2+(y-p.y)**2;
        if(d<near*near||d>=far*far)continue;
        if(order[n]!==i){
          mesh.setMatrixAt(n,p.transform);
          mesh.setColorAt(n,p.tone);
          order[n]=i;
          dirty=true;
        }
        n++;
      }
      if(!dirty&&mesh.count===n)return;
      mesh.visible=!!n;
      mesh.count=n;
      if(n){
        if(dirty)uploadInstances(mesh);
        mesh.computeBoundingSphere();
        mesh.boundingSphere.radius+=padding;
      }
    });
    parent.add(mesh);
  }
  function install(){
    for(const close of [true,false]){
      const {trunk,crown}=riverbankTree('willow',!close,site);
      const suffix=close?'close':'distant',r=close?0:49,d=close?49:416;
      batch('willow-branches-'+suffix,willow,trunk,bark,r,d,close,.311);
      batch('willow-sprays-'+suffix,willow,crown,leaves,r,d,close,1.315);
    }
    batch('bank-flowers',shrubs,riverbankPlants('shrub'),leaves,0,99,false,.632);
    batch('bank-grass',grass,riverbankPlants('grass'),leaves,0,62,false,.53);
    const last=new THREE.Vector3(Infinity,Infinity,Infinity);
    return viewer=>{
      if(!viewer||last.distanceToSquared(viewer)<.81)return;
      last.copy(viewer);
      for(const fn of update)fn(viewer);
    };
  }
  // Submit nearby sedges, ferns and mossy rocks using the same scanned
  // meshes as the forest floor. The masks here include no dry path.
  function submit(eye,planes,visible,emit){
    const {x,y,z}=eye;
    if(x<left||x>right||z<top||z>bottom)return;
    for(let i=floor((x-38)/cell);i<=floor((x+38)/cell);i++){
      for(let j=floor((z-38)/cell);j<=floor((z+38)/cell);j++){
        const patches=bins.get(key(i,j));
        if(!patches)continue;
        for(const p of patches){
          const dist=(p.x-x)**2+(p.z-z)**2+(p.y-y)**2;
          if(dist>38**2||!visible(planes,p.x,p.y,p.z,2.6))continue;
          const {r,g,b}=p.tone;
          emit(p.kind,p.transform,r,g,b);
        }
      }
    }
  }
  return {willow,shrubs,grass,details,place,install,submit};
}
