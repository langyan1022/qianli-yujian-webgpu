import * as T from 'three/webgpu';
import {abs,attribute,cameraPosition,positionWorld,clamp,float,length,mix,vec2,vec3,uv,smoothstep} from 'three/tsl';
import {tslNoise2} from '../tsl/material-base.js';
import {SONG_MOUNTAIN_LIGHT_UNIFORMS as light,SONG_TERRAIN_TIME_UNIFORM as clock} from '../tsl/terrain-foliage-node.js';

// Narrow moving eddies of fog. Independent crosswinds stop the entire
// belt from looking like one moving sheet. The bottom fades into the sea.
export function ridgeClouds(root,rows,opacity=.67){
  const material=new T.MeshBasicNodeMaterial({
    transparent:true,depthWrite:false,side:T.DoubleSide,fog:true,
  });
  const p=uv().sub(.5),a=attribute('vapour','vec3');
  const q=vec2(p.x.mul(6.22).add(a.x).sub(clock.mul(a.z)),p.y.mul(3.86).add(a.y));
  const n=tslNoise2(q).mul(.56).add(tslNoise2(q.mul(2.39).add(clock.mul(.022))).mul(.28))
    .add(tslNoise2(q.mul(6.72).sub(clock.mul(.017))).mul(.16));
  const taper=float(1).sub(smoothstep(.11,.5,abs(p.x)));
  const edge=abs(p.y.sub(n.sub(.44).mul(.24)));
  const mist=float(1).sub(smoothstep(.017,.493,edge.add(abs(p.x).mul(.143))));
  const shade=mix(vec3(.547,.694,.743),vec3(.984,.829,.629),clamp(p.y.add(.493),0,1));
  const night=light.uNightFactor;
  material.colorNode=mix(shade,vec3(.039,.074,.124),night).mul(n.mul(.418).add(.674));
  material.opacityNode=mist.mul(taper).mul(smoothstep(.186,.766,n)).mul(opacity);
  material.forceSinglePass=true;
  const g=new T.PlaneGeometry(1,1),vapour=[];
  const layer=new T.InstancedMesh(g,material,rows.length),o=new T.Object3D();
  layer.name='huaguo-drifting-mountain-mist';
  layer.renderOrder=5;
  rows.forEach(([x,y,z,w,h,yaw=0],i)=>{
    o.position.set(x,y,z);
    o.rotation.set(-.195*Math.sin(i*3.96),yaw,.039*Math.sin(i*4.69));
    o.scale.set(w,h,1);
    o.updateMatrix();
    layer.setMatrixAt(i,o.matrix);
    vapour.push(i*3.742,i*.937,.027+.012*Math.sin(i*2.517));
  });
  g.setAttribute('vapour',new T.InstancedBufferAttribute(new Float32Array(vapour),3));
  root.add(layer);
  return layer;
}

// Six nested wisps under the high ledges. Each level has a soft edge
// and dies away as the camera approaches the layer, even from below.
export function cloudSea(root){
  const mat=new T.MeshBasicNodeMaterial({transparent:true,depthWrite:false,side:T.DoubleSide});
  mat.forceSinglePass=true;
  const p=positionWorld;
  const q=p.xz.mul(.013).add(vec2(clock.mul(.0187),clock.mul(.0031)));
  const a=tslNoise2(q);
  const b=tslNoise2(q.mul(2.794).add(vec2(a,clock.mul(.0164))));
  const c=tslNoise2(q.mul(8.179).add(b.mul(1.197)));
  const col=tslNoise2(q.mul(18.162).add(clock.mul(.037)));
  const haze=a.mul(.58).add(b.mul(.243)).add(c.mul(.129)).add(col.mul(.048));
  const above=smoothstep(104,183,cameraPosition.y);
  const sun=smoothstep(0,.87,light.uSunDir.y);
  const cold=mix(vec3(.872,.67,.543),vec3(.846,.931,.978),sun);
  const base=mix(vec3(.396,.557,.629),cold,smoothstep(145,191,p.y));
  const d=length(p.sub(cameraPosition));
  const field=smoothstep(31,139,d).mul(float(1).sub(smoothstep(296,460,d)));
  const mass=smoothstep(.201,.64,haze.sub(abs(p.y.sub(163)).mul(.0071)));
  mat.opacityNode=above.mul(field).mul(mass).mul(.477).mul(smoothstep(.5,18,abs(p.y.sub(cameraPosition.y))));
  mat.colorNode=mix(base,vec3(.056,.105,.164),light.uNightFactor).mul(haze.mul(.414).add(.786));
  const g=new T.PlaneGeometry(1536,1536);
  const m=new T.InstancedMesh(g,mat,6);
  m.name='huaguo-sea-of-clouds';
  m.renderOrder=4;
  for(let j=0;j<m.count;j++){
    m.setMatrixAt(j,new T.Matrix4().makeRotationX(-Math.PI*.5).setPosition(0,143+j*8.9,0));
  }
  root.add(m);
  return m;
}

export const islandClouds=[
  [-89,177,-164,183,32,.83],[-122,165,-128,199,45,1.37],
  [65,165,-148,223,33,1.94],[-31,171,-202,302,56,.34],
  [-44,151,3,317,54,3.043],[84,138,-40,142,43,1.66],
  [-136,37,92,246,51,.285],[105,63,21,196,42,-.349],
  [-24,135,-37,266,53,.115],[-121,113,1,173,39,.56],
  [101,115,-68,199,40,-.285],[174,33,137,224,38,-.371],
  [9,6,201,221,19,.28],[-127,3,198,199,17,.132],
  [126,4,186,196,23,0],[-216,14,-94,295,51,1.29],
  [-53,104,-172,256,58,2.886],[-231,67,3,231,58,1.127],
  [184,78,-69,263,47,1.831],[123,39,-153,216,44,1.872],
];
