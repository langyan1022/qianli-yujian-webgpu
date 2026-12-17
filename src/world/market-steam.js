import * as THREE from 'three/webgpu';
import { featherTexture } from '../ground-shade.js';

// Shared by Qingxi and Bianliang. Importing the realm bundle from the
// scroll would also evaluate its entry-time dependencies.
export function marketSteam(root,name,capacity){
  const steam=new THREE.InstancedMesh(new THREE.PlaneGeometry(),new THREE.MeshBasicMaterial({
    map:featherTexture(),transparent:true,color:0xfffae4,depthWrite:false,
    opacity:.29,side:THREE.DoubleSide,forceSinglePass:true,
  }),capacity*10);
  steam.name=name;
  steam.frustumCulled=false;
  steam.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  steam.visible=false;
  root.add(steam);
  const puff=new THREE.Object3D();
  let n=0;
  function rise(camera,time,x,y,z,id,scale=1,pace=.53){
    if(n+10>capacity*10)return;
    puff.rotation.y=Math.atan2(camera.x-x,camera.z-z);
    for(let i=0;i<10;i++){
      const offset=id*7.1+i*2.2;
      const u=(time*pace+id*.27+i*.1)%1;
      const w=(.16+u*.58)*Math.sin(Math.PI*u)**.6*scale;
      puff.position.set(x+(Math.sin(time*1.9+offset)*u*.17+u*u*.21)*scale,
        y+u*1.19*scale,z+Math.sin(offset+time)*u*.14*scale);
      puff.scale.set(Math.max(.001,w),Math.max(.001,w*1.65),1);
      puff.updateMatrix();
      steam.setMatrixAt(n++,puff.matrix);
    }
  }
  function commit(){
    steam.visible=n>0;
    steam.count=n;
    if(n){
      steam.instanceMatrix.clearUpdateRanges();
      steam.instanceMatrix.addUpdateRange(0,n*16);
      steam.instanceMatrix.needsUpdate=true;
    }
    n=0;
  }
  return {rise,commit,steam};
}
