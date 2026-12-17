import * as THREE from 'three/webgpu';
import { architecturalMesh } from './ward-mesh.js';

const {sin,cos,PI}=Math;
const pale=0xb3965f,green=0x84723f;
const bark=[0x8b6945,0xb3915b,0x806235,0x987747,0x886c3e,0x79643f,0x9b8451];
const bamboo=new THREE.CylinderGeometry(.76,1,1,6);
const notch=new THREE.CylinderGeometry(1,1,1,6,1,true);
const rope=new THREE.CylinderGeometry(1,1,1,8,1,true);

export const hurdles=[
  [0,-15.2,34,PI],[-8,15.2,18,0],
  [-17,0,30.4,-PI/2],[17,-3.837,22.726,PI/2],
];

// Alternate each split cane in front of and behind the uprights. The
// edge is slightly twisted along its length so sunlight picks out the weave.
function strip(width,n,row){
  const g=new THREE.BufferGeometry(),positions=[],uv=[],idx=[];
  for(let i=0;i<=n*3;i++){
    const t=i/3,u=row*31+t*.47,a=PI*(row+t);
    const y=.128+row*.128+.021*cos(u)+.016*sin(t*1.51);
    const z=.073*cos(a)+.012*sin(t*.229);
    const x=width*(t/n-.5),w=.042+.006*cos(t+row);
    for(const sign of [-1,1]){
      positions.push(x,y+sign*w,z+sign*.012*cos(u-t*2.15));
      uv.push(x,sign);
    }
    const j=i*2;
    if(i)idx.push(j-2,j,j-1,j-1,j,j+1);
  }
  g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export function farmHurdles(){
  const m=architecturalMesh();
  for(const [x,z,width,yaw] of hurdles){
    m.frame(x,0,z,yaw);
    const n=Math.round(width/.54);
    for(let i=0;i<=n;i++){
      const t=i/n,u=width*(t-.5),seed=i*79+width;
      const large=i%4===0||i===n;
      const h=1.249+.057*sin(seed*2.57)+.073*cos(seed)+(large?.184:0);
      const r=large?.066:.039;
      const lean=.02*sin(seed*3.52);
      m.part(bamboo,bark[i%7],u,h*.5-.012,0,r,h+.02,r,0,0,lean);
      m.part(notch,green,u-.506*lean,.508,0,r*.963,.027,r*.963);
      if(large){
        m.part(notch,pale,u-(h-.08)*lean,h-.08,0,r*.857,.027,r*.857);
        for(const a of [0,1])m.part(rope,0xbf995d,u-lean,1.101+a*.036,0,.092,.031,.096,.14,0,.147-a*.356);
        if(i>0){
          const dx=Math.min(4,i===n?(n-1)%4+1:i)*width/n;
          m.strut([u-dx,.841,-.088],[u,.857,-.088],.062,.068,0x675030);
        }
      }
    }
    for(let i=0;i<9;i++){
      const cane=strip(width,n,i);
      m.surface(cane,bark[(i+n)%7]);
      cane.dispose();
    }
  }
  return m.finish();
}
