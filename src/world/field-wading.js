import {Vector3,Vector4} from 'three/webgpu';
import {Fn,diffuseColor,materialRoughness,mix,positionGeometry,sin,smoothstep,uniform} from 'three/tsl';

const {min,max,exp}=Math;

// Both skinned levels share a 1.78 m rest pose, left boot on +X.
// Keep each mark attached to the leather as the knee rises and turns.
export function wadingBoots(){
  const levels=new Vector4(0,0,0,0);
  const level=uniform(levels);
  const toe=new Vector3();
  function dress(material){
    const p=positionGeometry;
    const left=smoothstep(-.046,.046,p.x);
    const wet=mix(level.yw,level.xz,left);
    const edge=sin(p.x.mul(62).add(p.z.mul(19))).mul(.0048);
    const waterline=wet.x.sub(p.y).add(edge);
    const stain=smoothstep(-.045,.017,waterline).mul(wet.y);
    material.postDiffuseColorNode=Fn(()=>diffuseColor.rgb.mul(stain.mul(-.49).add(1)));
    material.roughnessNode=materialRoughness.mul(stain.mul(-.52).add(1)).max(.181);
  }
  function step(sol,fields,dt,active){
    if(!sol||dt<=0)return;
    const dry=exp(-dt*.127);
    for(const {bone,points} of sol){
      const side=bone.name==='LeftFoot'?0:1;
      let depth=0;
      if(active&&points?.length>=18){
        toe.copy(points[9]).lerp(points[17],.5).applyMatrix4(bone.matrixWorld);
        depth=fields.sample(toe.x,toe.z,true)-toe.y;
      }
      let height=levels.getComponent(side);
      let amount=levels.getComponent(side+2)*dry;
      if(depth>.002&&depth<.318){
        height=max(height,min(.275,depth+.032));
        amount=1;
      }
      if(amount<.009){amount=0;height=0;}
      levels.setComponent(side,height);
      levels.setComponent(side+2,amount);
    }
  }
  return {step,dress,levels};
}
