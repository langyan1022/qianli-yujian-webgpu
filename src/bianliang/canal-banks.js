import * as THREE from 'three/webgpu';
import {canalStone,wornRedWood} from '../tsl/canal-stone.js';

import {copingProfile,copingRandom} from '../world/coping-profile.js';
export {copingProfile};

export function carvedCanalBanks({staticGroup,parent,addBox}){
  const roll=copingRandom(72234);
  const stone=canalStone(),wood=wornRedWood();
  const core=new THREE.MeshStandardMaterial({color:0x747367,roughness:.94});
  const bronze=new THREE.MeshStandardMaterial({color:0x896742,roughness:.54,metalness:.57,vertexColors:true});
  const iron=new THREE.MeshStandardMaterial({color:0x352820,roughness:.68,metalness:.34,vertexColors:true});
  const batches=new Map();
  const stats={blocks:0,chipped:0,posts:0,metres:0};
  const pose=new THREE.Object3D();
  const shade=new THREE.Color();
  function place(key,x,y,z,w,h,d,yaw,gain,tint){
    pose.position.set(x,y,z);
    pose.rotation.set(0,yaw,0);
    pose.scale.set(w,h,d);
    pose.updateMatrix();
    if(!batches.has(key))batches.set(key,[]);
    shade.setRGB(gain*(1+tint),gain,gain*(1-tint));
    batches.get(key).push({matrix:pose.matrix.clone(),color:shade.clone()});
  }
  function course(x,z,alongZ,len,top,height,depth,nominal,tint,waterSide){
    const n=Math.max(1,Math.round(len/nominal));
    let pos=-len*.5;
    let remaining=len;
    for(let i=0;i<n;i++){
      const avg=remaining/(n-i);
      const span=i===n-1?remaining:avg*(.775+.45*roll());
      const size=Math.max(.044,span-(.006+.009*roll()));
      const offset=pos+span*.5;
      const jitter=(roll()-.5)*.007;
      const px=x+(alongZ?jitter:offset),pz=z+(alongZ?offset:jitter);
      const v=roll(),key=v<.41?0:v<.83?1:v<.94?2:3;
      const gain=(.761+roll()*.383)*(1+tint);
      // The +Z face is the side exposed to the water.
      const yaw=(alongZ?Math.PI/2:0)+(waterSide<0?Math.PI:0);
      place(key,px,top+(roll()-.5)*.009,pz,size,height,depth+jitter,yaw,gain,roll()*.137-.061);
      stats.blocks++;
      if(key>=2)stats.chipped++;
      remaining-=span;
      pos+=span;
    }
  }
  function edge(x,z,alongZ,len,bottom,top,width,capWidth=width,royal=false,waterSide=1){
    const depth=width-.073,h=top-bottom;
    const dim=alongZ?[depth,h-.023,len]:[len,h-.023,depth];
    const support=addBox(staticGroup,dim,[x,(bottom+top-.023)*.5,z],core);
    support.castShadow=false;
    const pale=royal?.133:0;
    const coping=Math.min(h*.362,capWidth>.66?.171:.129);
    const below=top-coping-.0065;
    const mid=Math.max(bottom+.104,below-.246);
    course(x,z,alongZ,len,top,coping,capWidth,1.328,pale,waterSide);
    if(mid-bottom>.082)course(x,z,alongZ,len,mid-.004,mid-bottom-.004,width-.026,1.196,pale-.25,waterSide);
    course(x,z,alongZ,len,below,below-mid,width-.015,.918,pale-.142,waterSide);
    stats.metres+=len;
  }
  function rail(x,a,b){
    const n=Math.max(1,Math.ceil((b-a)/2.87));
    const step=(b-a-.154)/n;
    for(let i=0;i<=n;i++){
      const z=a+.077+step*i,main=i%4===0||i===n;
      const top=main?3.764:3.666, w=main?.177:.12;
      const gain=.77+roll()*.27;
      place(-1,x,top,z,w,top-3.224,w,0,gain,0);
      place(-2,x,3.327,z,w+.042,.074,w+.042,0,gain,0);
      if(main){
        place(-3,x,top-.045,z,w+.018,.023,w+.018,0,gain,0);
        place(-2,x,top+.026,z,w+.037,.066,w+.037,0,gain,0);
        place(-3,x,top+.044,z,w-.02,.025,w-.02,0,gain,0);
      }
      if(i<n){
        place(-1,x,3.594,z+step*.5,step,.119,.126,Math.PI/2,gain,.038);
        place(-1,x,3.342,z+step*.5,step,.079,.104,Math.PI/2,gain,.013);
      }
      stats.posts++;
    }
  }
  function finish(){
    for(const [key,items] of batches){
      const mat=key>=0?stone:key===-1?wood:key===-2?iron:bronze;
      const mesh=new THREE.InstancedMesh(copingProfile(key),mat,items.length);
      mesh.name='imperial-canal-'+(key>=0?'ashlar-':'rail-')+Math.abs(key);
      mesh.receiveShadow=true;
      mesh.userData.wardRange=key>=0?[89,131]:[151,239];
      for(let i=0;i<items.length;i++){
        mesh.setMatrixAt(i,items[i].matrix);
        mesh.setColorAt(i,items[i].color);
      }
      parent.add(mesh);
    }
    batches.clear();
    return stats;
  }
  return {edge,rail,finish};
}
