import {MeshBasicNodeMaterial,DoubleSide} from 'three/webgpu';
import {Fn,uv,vec2,vec3,vec4,uniform,positionLocal,mix,sin,cos,smoothstep,abs,length,pow,clamp,
  attribute,fract,max} from 'three/tsl';
import {tslNoise2} from './material-base.js';

function transparent(rgba){
  const mat=new MeshBasicNodeMaterial({side:DoubleSide,fog:true,transparent:true,depthWrite:false});
  mat.forceSinglePass=true;
  mat.userData.noCastShadow=true;
  mat.colorNode=rgba.rgb;
  mat.opacityNode=rgba.a;
  return mat;
}

// U is flight time in seconds. A streak advances at the same rate as
// the springing water, accelerating in metres per second as it falls.
export function spillwayWater(){
  const clock=uniform(0),night=uniform(0),rain=uniform(0);
  const light=mix(vec3(.985,.977,.93),vec3(.195,.284,.336),night);
  const curtain=transparent(Fn(()=>{
    const t=uv().x,u=uv().y;
    const a=t.sub(clock);
    const x=u.mul(21).add(positionLocal.x.mul(2.3));
    const flow=tslNoise2(vec2(x,a.mul(4.21)));
    const fizz=tslNoise2(vec2(x.mul(2.59),a.mul(14.53)));
    const ridges=tslNoise2(vec2(x.mul(.53),a.mul(2.212)));
    const edge=smoothstep(.002,.097,flow.mul(.08).add(.94).sub(abs(u.sub(.5)).mul(2)));
    const foam=smoothstep(.076,.842,t).mul(flow.mul(.57).add(fizz.mul(.36)).add(ridges.mul(.4)));
    const core=smoothstep(.09,.684,flow.mul(.4).add(ridges.mul(.6)));
    const crest=pow(max(0,flow.mul(fizz)),2.9).mul(.664);
    const surface=mix(vec3(.093,.177,.164),vec3(.331,.493,.483),core);
    const air=clamp(foam.mul(.87).add(crest).add(rain.mul(.075)),0,1);
    const color=mix(surface,vec3(.886,.958,.922),air).mul(light);
    const alpha=clamp(core.mul(.45).add(.267).add(air.mul(.338)),0,.967).mul(edge);
    return vec4(color,alpha);
  })());
  const pool=transparent(Fn(()=>{
    const p=uv().sub(.5).mul(2),r=length(p);
    const t=clock.add(positionLocal.x.mul(.0572));
    const eddy=tslNoise2(p.mul(5.73).add(vec2(sin(t.mul(2)),cos(t.mul(1.61)))));
    const fleck=tslNoise2(p.mul(39.2).add(vec2(t.mul(3.47),t)));
    const phase=r.mul(26).sub(t.mul(6.9)).add(eddy.mul(2.56));
    const rim=pow(sin(phase).mul(.5).add(.5),4.5);
    const fizz=smoothstep(.189,.916,fleck.mul(.67).add(eddy.mul(.677)));
    const ring=rim.mul(.428).mul(fizz);
    const center=smoothstep(.07,.642,r).oneMinus().mul(fizz.mul(.707).add(.358));
    const fade=smoothstep(.474,1,r).oneMinus();
    const alpha=clamp(ring.add(center),0,.878).mul(fade);
    return vec4(mix(vec3(.49,.741,.732),vec3(.96,.98,.975),fizz).mul(light),alpha);
  })());
  const beads=transparent(vec4(light.mul(.962),.69));
  beads.positionNode=Fn(()=>{
    const seed=attribute('splash','vec4');
    const time=fract(seed.w.add(clock.div(seed.y))).mul(seed.y);
    const h=time.mul(seed.y.sub(time)).mul(4.905);
    return positionLocal.add(vec3(seed.x.mul(time),h,seed.z.mul(time)));
  })();
  return {curtain,pool,beads,update(t,nf,wet){
    clock.value=t;night.value=nf;rain.value=wet;
  }};
}
