import * as THREE from 'three/webgpu';
import { uploadInstances } from '../instance-upload.js';
import {tillers,closeStalks} from './field-plants.js';
import {fieldMaterials} from '../tsl/tillers-node.js';

const {floor,sin,cos}=Math;
const span=16, STRIDE=10;
const tile=(i,j)=>32768*i+j;

function drawLayer(root,kind,counts,material,fine){
  const radius=fine?15:145;
  // No view can touch more tiles than its bounding square. Use the fullest
  // tiles to size the GPU buffer, not the total number across all provinces.
  const limit=(2*Math.ceil(radius/span)+1)**2;
  const cap=counts.slice(0,limit).reduce((a,b)=>a+b,0);
  const geo=fine?closeStalks(kind):tillers(kind);
  const mesh=new THREE.InstancedMesh(geo,material,cap);
  mesh.name='sown-'+kind+(fine?'-ears':'-leaves');
  mesh.userData.woodlandBatch=true;
  mesh.userData.reflectionDetail=true;
  mesh.receiveShadow=true;
  mesh.castShadow=fine;
  mesh.instanceMatrix.setUsage(THREE.StreamDrawUsage);
  mesh.setColorAt(0,new THREE.Color());
  mesh.instanceColor.setUsage(THREE.StreamDrawUsage);
  mesh.count=0;
  mesh.visible=false;
  root.add(mesh);
  // Instance matrices start as identity. Fill only the components which
  // change, accumulating root bounds in the same pass as the upload.
  const matrices=mesh.instanceMatrix.array, colours=mesh.instanceColor.array;
  if(!geo.boundingSphere)geo.computeBoundingSphere();
  mesh.boundingSphere=new THREE.Sphere();
  const extent=geo.boundingSphere.radius+geo.boundingSphere.center.length();
  let x0,y0,z0,x1,y1,z1,scale;
  function reset(){
    mesh.count=0;
    x0=y0=z0=Infinity;
    x1=y1=z1=-Infinity;
    scale=0;
  }
  function place(arr,i,f){
    const x=arr[i],y=arr[i+1],z=arr[i+2],a=arr[i+3],b=arr[i+4],h=arr[i+5];
    const k=fine?.493+.507*f:1;
    const m=mesh.count*16,c=mesh.count*3;
    matrices[m]=matrices[m+10]=a*k;
    matrices[m+2]=-b*k;
    matrices[m+5]=h*f;
    matrices[m+8]=b*k;
    matrices[m+12]=x;matrices[m+13]=y;matrices[m+14]=z;
    colours[c]=arr[i+6];colours[c+1]=arr[i+7];colours[c+2]=arr[i+8];
    mesh.count++;
    scale=Math.max(scale,h*h,(a*a+b*b));
    x0=Math.min(x0,x);y0=Math.min(y0,y);z0=Math.min(z0,z);
    x1=Math.max(x1,x);y1=Math.max(y1,y);z1=Math.max(z1,z);
  }
  function upload(){
    mesh.visible=mesh.count>0;
    if(!mesh.visible)return;
    uploadInstances(mesh);
    mesh.boundingSphere.center.set((x0+x1)*.5,(y0+y1)*.5,(z0+z1)*.5);
    mesh.boundingSphere.radius=.5*Math.hypot(x1-x0,y1-y0,z1-z0)+extent*Math.sqrt(scale)+.3;
  }
  return {mesh,place,upload,radius,reset};
}

// All stalks in one sowing share the same root, colour, gust and growth.
// Fine ears/stems only come in at walking distance.
export function makePlanting(kind,groundAt){
  const cells=new Map();
  const greens=kind==='greens',wheat=kind==='wheat';
  let total=0;
  const noise=(x,z)=>{
    let k=Math.imul(floor(x*47),1597334677)^Math.imul(floor(z*49),3812015801);
    k=Math.imul(k^(k>>>16),0x7feb352d);
    return ((k^(k>>>13))>>>0)/4294967296;
  };
  function plant({x,y,z,scale,angle}){
    const k=tile(floor(x/span),floor(z/span));
    let group=cells.get(k);
    if(!group){group=[];cells.set(k,group);}
    const q=noise(x,z);
    const root=groundAt.fields?.sample(x,z);
    const base=Number.isFinite(root)?root:y;
    const dew=.84+.095*sin(.847*x+.561*z)+q*.135;
    const width=greens?1.064+.178*q:1.074+.27*q;
    const peak=scale*(greens?.655:wheat?.787:.934);
    const r=dew*(wheat?1.012:.891+.137*q);
    const g=dew*(wheat?.834+.11*q:1.078-.171*q);
    const b=dew*(wheat?.858:.858+.12*q);
    group.push(x,base-(greens?.043:.052),z,width*cos(angle),width*sin(angle),peak,r,g,b,q);
    total++;
  }
  function mount(root,{grain,fine}){
    if(!total)return;
    const counts=[];
    for(const [key,list] of cells){
      let lo=Infinity,hi=-Infinity;
      for(let k=1;k<list.length;k+=STRIDE){
        lo=Math.min(lo,list[k]);
        hi=Math.max(hi,list[k]+list[k+4]);
      }
      cells.set(key,{plants:new Float32Array(list),y:(lo+hi)*.5,
        radius:Math.hypot(span/Math.SQRT2,(hi-lo)*.5),draw:false});
      counts.push(list.length/STRIDE);
    }
    counts.sort((a,b)=>b-a);
    const close=drawLayer(root,kind,counts,fine,true);
    const cover=drawLayer(root,kind,counts,grain,false);
    const reach=Math.ceil(cover.radius/span);
    const last=new THREE.Vector3(Infinity,Infinity,Infinity);
    const fade=THREE.MathUtils.smoothstep;
    const nearby=[];
    let lastView;
    function update(eye,view){
      if(!eye)return;
      const moved=last.distanceToSquared(eye)>=1.69;
      if(!moved && view===lastView && !view?.changed)return;
      lastView=view;
      if(moved){
        last.copy(eye);
        nearby.length=0;
        const x=floor(eye.x/span),z=floor(eye.z/span);
        for(let j=z-reach;j<=z+reach;j++)for(let i=x-reach;i<=x+reach;i++){
          const entry=cells.get(tile(i,j));
          if(!entry)continue;
          entry.x=(i+.5)*span;
          entry.z=(j+.5)*span;
          nearby.push(entry);
        }
      }
      // The tall close stems cast shadows. Always keep that neighbourhood,
      // even behind the eye. Leaves are absent from the reflection pass.
      let changed=moved;
      for(const c of nearby){
        const visible=!view || (c.x-eye.x)**2+(c.z-eye.z)**2<(close.radius+c.radius+2)**2 ||
          view.sees(c.x,c.y,c.z,c.radius+4,0);
        if(visible!==c.draw){changed=true;c.draw=visible;}
      }
      if(!changed)return;
      close.reset();cover.reset();
      for(const c of nearby){
        if(!c.draw)continue;
        const v=c.plants;
        for(let k=0;k<v.length;k+=STRIDE){
          const d2=(eye.x-v[k])**2+(eye.y-v[k+1])**2+(eye.z-v[k+2])**2;
          if(d2>=cover.radius**2)continue;
          // Thin distant stands over a band instead of switching an entire
          // field at once. Stable per-root noise keeps the bands irregular.
          if(d2>43**2&&v[k+9]<.643*fade(d2,43**2,109**2))continue;
          cover.place(v,k,1-fade(d2,119**2,cover.radius**2));
          if(d2<close.radius**2)close.place(v,k,1-fade(d2,11**2,close.radius**2));
        }
      }
      close.upload();
      cover.upload();
    }
    return {update,meshes:[close.mesh,cover.mesh]};
  }
  return {plant,mount,get length(){return total;}};
}

export function plantCrops(root,plots){
  const mats=fieldMaterials();
  const groups=plots.map(p=>p.mount(root,mats)).filter(Boolean);
  return {
    meshes:groups.flatMap(g=>g.meshes),
    update(viewer,view){for(const g of groups)g.update(viewer,view);},
  };
}
