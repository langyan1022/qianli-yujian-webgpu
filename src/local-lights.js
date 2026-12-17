import * as THREE from 'three/webgpu';

// With forward rendering the shader sees every active light, even when its
// range ends kilometres from this pixel. Keep a stable set of light objects
// and copy only the closest static sources into them. Far lamps retain their
// emissive geometry and diffuse spill in the settlement atlas.
export function localLights(root,{keep=null,lamps=[],streetLights=[],capacity=4,openings=[]}={}) {
  const sources=[], slots=[];
  const point=new THREE.Vector3();
  root.traverseVisible(o=>{
    if (!o.isPointLight || o===keep || !(o.distance>0) || o.castShadow) return;
    o.getWorldPosition(point);
    sources.push({pos:point.clone(),color:o.color,range:o.distance,decay:o.decay,
      power:o.intensity,dusk:o.intensity<=2,score:0});
    o.visible=false;
  });
  const flame=new THREE.Color(0xffb760);
  for(const [x,y,z,s=1,amber] of streetLights) {
    const color=amber?flame:new THREE.Color(0xff873e);
    const pos=new THREE.Vector3(x,y-.19*s,z);
    sources.push({pos,color,range:8.93,decay:1.66,power:7.57*s,dusk:true,score:0});
  }
  for (const pos of lamps) {
    sources.push({pos,color:flame,range:5.8,decay:1.78,power:2.45,dusk:true,score:0});
  }
  // Sunlight reflected from pavement into shadowed arcades. Share the
  // lantern slots. When the sky dims these yield to the oil lamps.
  for(const {pos,color,range,power,decay} of openings){
    sources.push({pos,color,range,decay,power,daylight:true,score:0});
  }
  for(let i=0;i<Math.min(sources.length,capacity);i++){
    const light=new THREE.PointLight(0xffeacc,0,1);
    light.name='local-lantern-'+i;
    slots.push(light);
    root.add(light);
  }
  const nearby=[];
  const last=new THREE.Vector3(Infinity,Infinity,Infinity);
  let night=-1;
  function update(viewer,factor=0) {
    if(!viewer || !slots.length)return;
    const scale=THREE.MathUtils.smoothstep(factor,.035,.79);
    const endpoint=scale!==night&&(scale===0||scale===1);
    if(!endpoint && last.distanceToSquared(viewer)<.0784 && Math.abs(scale-night)<.012)return;
    last.copy(viewer);
    night=scale;
    nearby.length=0;
    for(const source of sources) {
      const d=source.pos.distanceToSquared(last);
      if (d>(source.range+24)**2 || (source.dusk && !scale) || (source.daylight && scale===1)) continue;
      const edge=1-THREE.MathUtils.smoothstep(Math.sqrt(d),source.range+7,source.range+24);
      source.gain=edge*(source.dusk?scale:source.daylight?1-scale:1);
      source.score=source.gain*Math.sqrt(source.power)/(6+d);
      nearby.push(source);
    }
    nearby.sort((a,b)=>b.score-a.score);
    for(let i=0;i<slots.length;i++) {
      const light=slots[i],source=nearby[i];
      if(!source){light.intensity=0;continue;}
      light.position.copy(source.pos);
      light.color.copy(source.color);
      light.intensity=source.gain*source.power;
      light.distance=source.range;
      light.decay=source.decay;
    }
  }
  return {slots,update,count:sources.length};
}
