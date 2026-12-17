import * as THREE from 'three/webgpu';
import {carve,dark,brass,cinnabar,cedar} from './river-craft.js';

export function cordage(){
  return carve(({block,post,turn,strand,box})=>{
    block(.516,.125,.51,0x453529,0,.061,0,.022);
    post(.116,2.97,cedar,0,1.537,0,10,.144);
    for(const h of [.16,.296,2.356,2.729,2.971])post(.147,.075,dark,0,h,0,10);
    turn([[.083,2.992],[.115,3.04],[.075,3.089],[0,3.147]],brass,0,0,0);
    box(.121,.121,1.022,cinnabar,0,2.809,.283);
    block(.144,.152,.169,brass,0,2.809,.795,.016);
    box(.081,.086,.672,dark,0,2.574,.31,-.694);
    for(let i=0;i<5;i++)post(.149,.033,0xb4976c,0,.37+i*.039,0,12);
    strand([[.124,.46,0],[.167,.397,.057],[.168,.148,.105],[.17,.021,.248]],.023,0x86735a);
  });
}

export function parapet(){
  return carve(({box,block,post,turn})=>{
    block(.271,.154,.267,0x706c62,0,.066,0,.018);
    block(.184,.641,.182,0x878378,0,.404,0,.012);
    block(.229,.068,.215,0x999281,0,.741,0,.012);
    post(.091,.067,0x777269,0,.804,0,8);
    turn([[.061,.831],[.092,.862],[.093,.913],[.077,.964],[.032,1.009],[0,1.047]],0xa39c88,0,0,0,10);
    for(const side of [-1,1])box(.104,.289,.023,0x737163,0,.454,side*.089);
  });
}

function fenceBar(){
  return carve(({box,block,post})=>{
    block(1,.119,.154,0x8e877b,0,.681,0,.017);
    box(1,.104,.116,0x7c776c,0,.121,0);
    for(const u of [-.28,0,.28]){
      post(.037,.457,0x888272,u,.395,0,8,.049);
      box(.117,.067,.122,0x969083,u,.568,0);
    }
  });
}

// Stretch each balustrade along its chord. A straight copy every metre
// would leave wedge-shaped holes in the corners of the canal.
export function rails(parent,stone,links,name='qingxi-quay-balustrade'){
  const mesh=new THREE.InstancedMesh(fenceBar(),stone,links.length);
  mesh.name=name;
  const basis=new THREE.Object3D();
  for(const [i,[a,b]] of links.entries()){
    const x=b[0]-a[0],z=b[2]-a[2],y=b[1]-a[1];
    basis.position.set((a[0]+b[0])*.5,(a[1]+b[1])*.5,(a[2]+b[2])*.5);
    basis.scale.x=Math.hypot(x,y,z);
    basis.rotation.set(0,-Math.atan2(z,x),Math.atan2(y,Math.hypot(x,z)),'YXZ');
    basis.updateMatrix();
    mesh.setMatrixAt(i,basis.matrix);
  }
  mesh.receiveShadow=true;
  parent.add(mesh);
  return mesh;
}
