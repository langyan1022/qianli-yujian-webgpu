import * as T from 'three/webgpu';
import {
  abs, attribute, cameraPosition, clamp, dot, float, length, max, min, mix,
  normalize, positionWorld, reflect, screenUV, sin, smoothstep, uniform, vec2, vec3,
} from 'three/tsl';
import { waterReflection } from '../tsl/water-node.js';
import { tslNoise2 } from '../tsl/material-base.js';
import { surfaceNormal,horizontalGradient } from '../tsl/surface-maps.js';
import { SONG_MOUNTAIN_LIGHT_UNIFORMS as lighting,SONG_TERRAIN_TIME_UNIFORM as clock } from '../tsl/terrain-foliage-node.js';
import { grid } from './terrain.js';
import { isle,riverX,riverWidth,riverY,curtainZ,poolMetric,headwater,smooth } from './survey.js';

const foot=uniform(new T.Vector3(0,-99,0));
const night=lighting.uNightFactor;

function lagoonMaterial(type){
  const sea=type==='sea',basin=type==='basin';
  const mat=new T.MeshStandardNodeMaterial({
    side:T.DoubleSide,transparent:true,depthWrite:true,roughness:.234,metalness:.071,
  });
  mat.name='huaguo-'+type+'-water';
  mat.forceSinglePass=true;
  const p=positionWorld.xz;
  const delta=cameraPosition.sub(positionWorld);
  const eye=normalize(delta),distance=length(delta);
  const attr=sea?vec3(14,0,0):attribute('shoal','vec3');
  const shallow=float(1).sub(smoothstep(.018,1.836,attr.x));
  const r=length(p.sub(foot.xz)),step=float(1).sub(smoothstep(.22,1.4,abs(positionWorld.y.sub(foot.y))));
  const rings=sin(r.mul(18.96).sub(clock.mul(5.83))).mul(step).mul(float(1).sub(smoothstep(.136,2.677,r)));
  const strength=sea?float(.617):basin?smoothstep(.23,.987,attr.y):smoothstep(.04,.481,attr.y);
  const wp=sea?p.mul(.362):p;
  const front=wp.sub(vec2(clock.mul(.186),clock.mul(sea?-.53:.234)));
  const w0=tslNoise2(front.mul(vec2(2.15,.82)));
  const w1=tslNoise2(wp.mul(vec2(4.316,2.363)).add(vec2(clock.mul(.371),clock.mul(-.429))));
  const w2=tslNoise2(wp.mul(vec2(14.51,6.17)).add(w0.mul(2.06))
    .sub(vec2(clock.mul(.27),clock.mul(1.344))));
  const ripple=sin(wp.x.mul(4.42).add(wp.y.mul(6.13)).sub(clock.mul(2.66)).add(w0.mul(4.091)));
  const slope=vec2(w1.sub(.5).mul(.167).add(w0.sub(.5).mul(.156)),
    w2.sub(.5).mul(.194).add(w1.sub(.5).mul(.145)).add(ripple.mul(.027)))
    .mul(strength.mul(.97).add(.594)).add(rings.mul(.034));
  const N=normalize(vec3(slope.x,1,slope.y));
  const R=reflect(eye.negate(),N);
  const sun=max(0,dot(R,normalize(lighting.uSunDir)));
  const sparkle=sun.pow(223).mul(1.511).add(sun.pow(39).mul(.205));
  const rim=float(1).sub(clamp(dot(N,eye),0,1)).pow(3);
  const sky=mix(vec3(.439,.578,.576),vec3(.107,.284,.396),smoothstep(.014,.79,R.y));
  const sunlight=mix(vec3(1.04,.996,.871),vec3(.053,.087,.141),night);
  const skyLight=sky.mul(sunlight);
  let reflection=skyLight;
  if(basin){
    const mirror=waterReflection(.46);
    const target=mirror.target;
    target.rotation.x=-Math.PI*.5;
    target.position.set(0,isle.pool,0);
    mat.userData.mirror=mirror;
    const shift=slope.mul(vec2(.116,.183)).mul(float(.82).sub(smoothstep(5,60,distance).mul(.485)));
    const uv=clamp(screenUV.flipX().add(shift),vec2(.002),vec2(.998));
    reflection=mirror.sample(uv).rgb;
  }
  const warm=vec3(.166,.28,.182).mul(w1.mul(.269).add(.835));
  const middle=sea?vec3(.018,.14,.178):vec3(.011,.149,.113);
  const clear=mix(middle,warm,shallow);
  const stream=w2.mul(.473).add(w0.mul(.324)).add(w1.mul(.284));
  const foam=clamp(strength.mul(smoothstep(.421,.782,stream)).mul(sea?.071:1)
    .add(smoothstep(.518,.734,stream).mul(float(1).sub(smoothstep(.016,.192,attr.x))).mul(.68))
    .add(max(0,rings).mul(.139)),0,1);
  const glass=mix(basin?.337:.172,.86,rim).mul(float(1).sub(foam.mul(.751)));
  mat.colorNode=mix(clear.mul(glass.mul(.639).oneMinus()),vec3(.513,.691,.675),foam);
  mat.emissiveNode=reflection.mul(glass).add(sunlight.mul(sparkle))
    .add(sunlight.mul(vec3(.099,.323,.275)).mul(foam).mul(.172));
  mat.normalNode=surfaceNormal(horizontalGradient(slope));
  mat.roughnessNode=mix(.213,.587,foam);
  // Feather into the actual sky colour beyond the outer reefs, also
  // from the mountaintop where the corners of a flat plane are visible.
  if(sea)mat.opacityNode=float(1).sub(smoothstep(352,926,length(cameraPosition.xz.sub(p))));
  else mat.opacityNode=min(1,float(1).sub(shallow.mul(.673)).add(foam.mul(.482)).add(rim.mul(.378)));
  return mat;
}

function shallows(root,terrain,type){
  const basin=type==='basin',upper=type==='upper',flow=[];
  const g=grid(basin?148:37,basin?141:292,(u,v)=>{
    let x,y,z,force;
    if(basin){
      x=-27.8+u*50.24;
      z=-22.31+v*44.13;
      y=isle.pool;
      const hit=Math.hypot((z+11.9)*.44,Math.max(0,Math.abs(x+1.388)-6.8)*.383);
      force=1-smooth(hit,.14,1.764);
      if(z<curtainZ(x))y-=6.5*smooth(curtainZ(x)-z,0,1.35);
      if(v>.917&&Math.abs(x-riverX(z))<riverWidth(z)+1.8)y-=.315*smooth(v,.917,1);
    }else if(upper){
      z=-61.669+v*41.966;
      for(let k=0;k<3;k++){
        const q=headwater(z);
        x=q.x+(u*2-1)*(q.half+.748);
        z=-61.669+(61.669+curtainZ(x)+.075)*v;
      }
      const channel=headwater(z);
      force=.209+Math.min(.791,Math.abs(headwater(z-.561).h-headwater(z+.561).h))+.372*smooth(v,.879,1);
      y=channel.h-.046+force*.093+Math.sin(x*3.337+z*.923)*.066;
    }else{
      z=10.3+136.66*v;
      x=riverX(z)+(u*2-1)*(riverWidth(z)+1.826);
      const root=poolMetric(x,z);
      y=riverY(z)-.083*(1-smooth(root,.943,1.042));
      force=Math.min(1,Math.abs(riverY(z+.45)-riverY(z-.45)));
      if(z>136)y-=.147*smooth(z,136,146.96);
    }
    const depth=y-terrain.ground(x,z);
    flow.push(Math.max(0,depth),force,0);
    return [x,y,z];
  });
  g.setAttribute('shoal',new T.Float32BufferAttribute(flow,3));
  const mat=lagoonMaterial(type);
  const mesh=new T.Mesh(g,mat);
  if(basin)root.add(mat.userData.mirror.target);
  mesh.name='huaguo-'+type;
  mesh.renderOrder=basin?2:1;
  mesh.receiveShadow=true;
  root.add(mesh);
  return mesh;
}

// When a far camera rests above the orchard, let the ripples keep
// moving on the last image. Moving, changing the lens or returning to
// the water's edge always gets a fresh reflection on that same frame.
export function watchBasin(basin,reflector){
  const eye=new T.Vector3(Infinity,0,0),heading=new T.Quaternion();
  const stats={captures:0,hidden:0,skipped:0,reused:0};
  if(!basin.geometry.boundingBox)basin.geometry.computeBoundingBox();
  const shore=basin.geometry.boundingBox;
  const render=reflector.updateBefore;
  let missed=0,focal,aspect,last=-Infinity;
  basin.occlusionTest=true;
  reflector.updateBefore=function(frame){
    const {camera,renderer}=frame;
    if(camera?.isPerspectiveCamera&&renderer?.backend?.isWebGPUBackend){
      const lens=camera.projectionMatrix.elements[5];
      const still=eye.distanceToSquared(camera.position)<.000625&&
        Math.abs(heading.dot(camera.quaternion))>.99999994&&focal===lens&&aspect===camera.aspect;
      const covered=renderer.isOccluded?.(basin);
      if(covered)stats.hidden++;
      missed=still&&covered?missed+1:0;
      if(missed>2){
        stats.skipped++;
        last=-Infinity;
        return;
      }
      const now=frame.time??performance.now()*.001;
      if(still&&!covered&&shore.distanceToPoint(camera.position)>18&&now>=last&&now-last<.066){
        stats.reused++;
        return;
      }
      last=now;
      eye.copy(camera.position);
      heading.copy(camera.quaternion);
      focal=lens;
      aspect=camera.aspect;
    }else missed=0;
    stats.captures++;
    return render.call(this,frame);
  };
  return stats;
}

export function islandWaters(root,terrain){
  const sea=new T.Mesh(new T.PlaneGeometry(5232,5232),lagoonMaterial('sea'));
  sea.name='huaguo-eastern-ocean';
  sea.rotation.x=-Math.PI/2;
  sea.position.y=-.047;
  sea.renderOrder=-20;
  root.add(sea);
  const basin=shallows(root,terrain,'basin'),stream=shallows(root,terrain,'stream');
  const upper=shallows(root,terrain,'upper');
  const mirror=basin.material.userData.mirror;
  const stats=watchBasin(basin,mirror.reflector);
  return {sea,stream,basin,upper,mirror,stats,update(p){foot.value.fromArray(p.position);}};
}
