import * as THREE from 'three/webgpu';
import {cameraViewMatrix,diffuseColor,normalWorldGeometry,mix,vec3} from 'three/tsl';
import {createPaintedMeadowTSLMaterial} from '../tsl/terrain-foliage-node.js';

// Grass in the gaps between the taller scans. A patch bends in the wind
// using its local height, while its roots sit on the sampled tangent plane.
export function swardGeometry(){
  const pos=[],uv=[],index=[],colour=[],normal=[];
  const {sin,cos,PI,sqrt}=Math;
  let seed=3915787;
  const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  const tips=[0x94a451,0xa89e58,0x739749,0x839858,0xaeb164,0x9aa35c,0x91a765].map(n=>new THREE.Color(n));
  function point(x,y,z,nx,nz,shade,tone,f,r){
    const len=1/Math.hypot(nx,.824,nz);
    pos.push(x,y,z);
    normal.push(nx*len,.824*len,nz*len);
    colour.push(shade*tone.r,shade*tone.g,shade*tone.b);
    uv.push(r,f);
  }
  function blade(x,z,a,len,lift,width,tone){
    const start=pos.length/3;
    const dx=cos(a),dz=sin(a);
    const f=.472+rand()*.181,twist=rand()*.78-.39;
    for(let i=0;i<3;i++){
      const v=i===0?0:i===1?f:1;
      const reach=v*v*len;
      const y=lift*v-len*.344*v**4-(i?.002:.047);
      const u=dx*reach+x,w=dz*reach+z,half=(i===0?.387:.29)*width;
      if(i<2)for(const sign of [-1,1]){
        const k=half*sign;
        point(u-k*sin(a+twist*v),y,w+k*cos(a+twist*v),dx*.57,dz*.57,i?.66:.182,tone,v,(sign+1)*.5);
      }
      else point(u,y,w,dx*.367,dz*.367,1,tone,1,.5);
    }
    index.push(start,start+1,start+2,start+2,start+1,start+3,start+2,start+3,start+4);
  }
  function wildLeaf(x,z,a,y,len,tone){
    const start=pos.length/3,s=sin(a),c=cos(a);
    const p=(u,v,h,k)=>point(x+(u*c-v*s)*len,y*h-.018,z+(u*s+v*c)*len,
      .3*c-v*s,.3*s+v*c,k,tone,u,v+.5);
    p(0,0,0,.214);p(.441,-.122,.912,.648);p(.49,.013,1,.851);p(.457,.138,.877,.718);
    p(.847,-.098,1.05,.789);p(.837,.094,1.126,.986);p(1,0,1.086,1.103);
    for(const k of [0,1,2,0,2,3,1,4,2,2,4,5,2,5,3,4,6,5])index.push(start+k);
  }
  for(let i=0;i<24;i++){
    const a=i*2.399963+.674*rand(),d=sqrt(rand())*(i<11?.582:1.044);
    const x=cos(a)*d,z=sin(a)*d;
    const h=(.102+.181*rand())*(1-.393*d),tone=tips[Math.floor(rand()*tips.length)];
    for(let j=0;j<6;j++){
      const yaw=2.39*j+a+rand()*.874,r=.118*rand();
      blade(x+cos(yaw)*r,z+sin(yaw)*r,yaw,h*(.217+rand()*.715),h*(1.17-.484*rand()),.013+.012*rand(),tone);
    }
    if(i%5===1)for(let j=0;j<5;j++){
      wildLeaf(x,z,a+j*1.214,.048+rand()*.09,.072+rand()*.141,tips[2]);
    }
  }
  const mesh=new THREE.BufferGeometry();
  mesh.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  mesh.setAttribute('normal',new THREE.Float32BufferAttribute(normal,3));
  mesh.setAttribute('color',new THREE.Float32BufferAttribute(colour,3));
  mesh.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  mesh.setIndex(index);
  return mesh;
}

export function swardLayer(root,capacity,wake){
  const mat=new THREE.MeshLambertNodeMaterial({vertexColors:true,side:THREE.DoubleSide});
  mat.name='sward';
  mat.positionNode=createPaintedMeadowTSLMaterial(wake).positionNode;
  mat.normalNode=mix(vec3(0,1,0),normalWorldGeometry,.43).normalize().transformNormalByViewMatrix(cameraViewMatrix);
  mat.emissiveNode=diffuseColor.rgb.mul(vec3(.056,.052,.034));
  const mesh=new THREE.InstancedMesh(swardGeometry(),mat,capacity);
  mesh.name='understory-sward';
  mesh.userData.woodlandBatch=true;
  mesh.receiveShadow=true;
  mesh.frustumCulled=mesh.visible=false;
  mesh.instanceMatrix.setUsage(THREE.StreamDrawUsage);
  mesh.setColorAt(0,new THREE.Color());
  mesh.instanceColor.setUsage(THREE.StreamDrawUsage);
  mesh.count=0;
  root.add(mesh);
  return mesh;
}

// Y depends on both local horizontal axes after rotation. Leaving the up
// column vertical keeps stalks upright, including on a sloping riverbank.
export function fitPatch(m,x,y,z,angle,width,height,gx,gz){
  const a=Math.cos(angle)*width,b=Math.sin(angle)*width;
  return m.set(
    a,0,b,x,
    a*gx-b*gz,height,b*gx+a*gz,y,
    -b,0,a,z,
    0,0,0,1);
}
