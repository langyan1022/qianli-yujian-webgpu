import * as THREE from 'three/webgpu';
import {carve,copies,bark,brass,cedar} from './river-craft.js';
import {shopPoint,counterY} from './shop-plan.js';

const rows=51,head=2.762,pitch=(head-counterY)/rows;
const {smoothstep}=THREE.MathUtils;

// Interior shutter comes down to the lacquer counter. Keep the front
// arcade, steps and both side passages open after the goods are put away.
export function rollScreens(shops,moving,sites,wood){
  const boxwork=carve(({block,span,box})=>{
    block(4.494,.207,.304,bark,0,2.812,-.092,.018);
    box(4.501,.021,.316,brass,0,2.742,-.092);
    span([-2.176,head,-.086],[2.176,head,-.086],.113,.113,cedar,16);
    for(const s of [-1,1]){
      block(.122,.284,.312,bark,s*2.209,2.818,-.082,.008);
      span([s*2.17,2.709,.062],[s*2.17,2.709,-.219],.042,.042,brass,12);
    }
  });
  copies(shops,'awning-roll-cases',boxwork,wood,sites.map(s=>shopPoint(s,0,0,0)),false);
  const slat=carve(({box,span})=>{
    box(4.248,pitch,.016,0xce9857,0,0,0);
    for(let i=-3;i<=3;i++){
      box(.017,pitch,.024,0x5f3723,i*.668,0,0);
    }
    span([-2.124,-pitch*.404,.006],[2.124,-pitch*.404,.006],.005,.005,0x936132,6);
  });
  const reeds=new THREE.InstancedMesh(slat,wood,rows*sites.length);
  reeds.name='market-bamboo-blinds';
  reeds.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  reeds.receiveShadow=true;
  reeds.frustumCulled=false;
  reeds.visible=false;
  moving.add(reeds);
  const m=new THREE.Object3D(),tint=new THREE.Color(),old=[];
  function update(hour){
    let changed=false;
    for(let i=0;i<sites.length;i++){
      const site=sites[i],{opened,closed}=site;
      const down=1-smoothstep(hour,opened,opened+.106)+smoothstep(hour,closed-.156,closed);
      changed||=old[i]!==down;
      site.drop=old[i]=down;
    }
    if(!changed)return;
    let count=0;
    for(const site of sites){
      const {scale,yaw,drop}=site;
      if(drop===0)continue;
      m.rotation.y=yaw;
      m.scale.setScalar(scale);
      for(let i=0;i<rows;i++){
        const dy=(rows*drop-i-.5)*pitch;
        if(dy<-.03)break;
        m.position.fromArray(shopPoint(site,0,head-dy,.028));
        m.updateMatrix();
        reeds.setMatrixAt(count,m.matrix);
        const bound=i===0||i===1||i===rows-2||i===rows-1;
        tint.set(bound?0x784130:0xffefce).multiplyScalar(.952+.064*Math.sin(i*7.913));
        reeds.setColorAt(count++,tint);
      }
    }
    reeds.count=count;
    reeds.visible=count>0;
    reeds.instanceMatrix.needsUpdate=true;
    if(reeds.instanceColor)reeds.instanceColor.needsUpdate=true;
  }
  return {update,reeds};
}
