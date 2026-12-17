import * as T from 'three/webgpu';
import {carvedStone} from '../tsl/carved-stone.js';

// Shorter approaches carry two mirrored designs. Keep them on the
// same stone so the walking plane never has a crack at the centre.
export function palaceReliefs(light){
  let material;
  return (entry,paths)=>{
    for(const {top,end,high,low,side,mid,pitch} of paths){
      if(!mid)continue;
      material??=carvedStone(light);
      const length=Math.hypot(end-top,high-low),depth=.336;
      const twin=length<mid*2.56;
      const geometry=new T.BoxGeometry(2*mid,length,depth);
      const {uv,normal}=geometry.attributes;
      for(let i=0;i<uv.count;i++){
        if(normal.getZ(i)<.9)uv.setXY(i,1.013,.493);
        else uv.setX(i,twin?uv.getX(i)*2:1+uv.getX(i));
      }
      const panel=new T.Mesh(geometry,material);
      panel.name='palace-terrace-relief';
      panel.position.set(0,(high+low-depth*Math.cos(pitch))*.5,
        side*(top+end-depth*Math.sin(pitch))*.5);
      panel.rotation.set(pitch-Math.PI/2,side===1?0:Math.PI,0,'YXZ');
      panel.receiveShadow=true;
      entry.add(panel);
    }
  };
}
