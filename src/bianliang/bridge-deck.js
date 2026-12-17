import * as THREE from 'three/webgpu';
import { abs, clamp, dot, float, floor, fract, fwidth, max, mix, smoothstep, uv,
  vec2, vec3, vertexColor } from 'three/tsl';
import { GLOBAL_WIND_UNIFORMS } from '../wind-field.js';
import { SongStandardNodeMaterial,tslNoise2 } from '../tsl/material-base.js';
import { scan,surfaceNormal,surfaceRoughness } from '../tsl/surface-maps.js';
import { bridgeHeight, courses, DECK_CLEARANCE, AVENUE_Y, DITCH_RUN, DITCH_CROSSINGS,
  DITCH_PLATEAU, SIDE_STREET_Y, APRON_KNOTS, apronLevel } from './bridge-profile.js';

// Locally measured UVs make the courses cross the bow of the bridge.
// The fascia turns down over the rough foundation, without coplanar boxes.
export function deckSurface(spec){
  return ribbon(spec.width*.5+.217,courses(spec),(z,x)=>bridgeHeight(spec,z,x),spec.width>40);
}

// One continuous dressed carriageway. Crossings extend sideways over
// the gutters. End the centre strip at each river, where the vault starts.
export function avenueSurface(a,b,bridges){
  for(const {bx,bz,alongZ,span} of bridges){
    if(!alongZ||bx!==0)continue;
    if(Math.abs(bz-a)<span/2)a=bz+span/2;
    if(Math.abs(bz-b)<span/2)b=bz-span/2;
  }
  const levels=new Map([[a,AVENUE_Y],[b,AVENUE_Y]]);
  for(const [z,h] of DITCH_CROSSINGS){
    if(z<a||z>b)continue;
    levels.set(z-h-DITCH_RUN,AVENUE_Y);
    levels.set(z-h,DITCH_PLATEAU);
    levels.set(z+h,DITCH_PLATEAU);
    levels.set(z+h+DITCH_RUN,AVENUE_Y);
  }
  return ribbon(8.7,[...levels.keys()].sort((u,v)=>u-v),z=>levels.get(z),true);
}

export function ditchWings(cz,half){
  const heights=SIDE_STREET_Y-DITCH_PLATEAU;
  const side=[[8.7,0,.728],[9.894,0,.806],[10.814,0,.965],[13.85,0,.965],
    [15.45,heights,.844],[15.45,heights-.242,.612]];
  return [-1,1].map(sign=>{
    const wing=side.map(([x,y,c])=>[x*sign,y,c]);
    if(sign<0)wing.reverse();
    return ribbon(8.7,[cz-half,cz+half],()=>DITCH_PLATEAU,true,wing);
  });
}

export function timberApron(s,side){
  const half=s.span*.5;
  const stations=APRON_KNOTS.map(v=>side*(v+half)).sort((a,b)=>a-b);
  return ribbon(s.width*.5+1.721,stations,z=>apronLevel(Math.abs(z)-half),false);
}

// Close the ends beneath the adjacent paving. The height function is
// shared with the triangular floor sampler used by people and carts.
export function gatePaving(xs,stations,level){
  const half=xs.at(-1);
  const columns=xs.map(x=>[x,0,Math.min(.983,.742+.113*(half-Math.abs(x)))]);
  columns.unshift([-half,-.611,.51]);
  columns.push([half,-.611,.51]);
  const a=stations[0],b=stations.at(-1);
  return ribbon(half,[a-.005,...stations,b+.005],(z,x)=>
    z<a?level(a,x)-.622:z>b?level(b,x)-.622:level(z,x),true,columns);
}

function ribbon(half,stations,level,imperial,wing){
  const columns=wing??[
    [-half,-.532,.42],[-half,-.161,.634],[-half,0,.728],
    [1.194-half,0,.806],[2.114-half,0,.965],[half-2.114,0,.965],
    [half-1.194,0,.806],[half,0,.728],[half,-.161,.634],[half,-.532,.42],
  ];
  if(!wing&&half>20)columns.splice(5,0,[-13.85,0,.965],[-8.7,0,.965],[8.7,0,.965],[13.85,0,.965]);
  const pos=[],indices=[],tex=[],color=[];
  for(const z of stations){
    for(let j=0;j<columns.length;j++){
      const [x,h,shade]=columns[j];
      const deck=level(z,x)-DECK_CLEARANCE;
      const k=pos.length/3;
      pos.push(x,deck+h,z);
      tex.push(x+(wing?0:Math.sign(x)*h),z);
      color.push(shade,Math.abs(half-Math.abs(x)),imperial?1:0);
      if(j===0||k<columns.length)continue;
      const b=k-columns.length;
      indices.push(b-1,k-1,b,b,k-1,k);
    }
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(tex,2));
  g.setAttribute('color',new THREE.Float32BufferAttribute(color,3));
  g.setIndex(indices);
  g.computeVertexNormals();
  g.computeBoundingBox();g.computeBoundingSphere();
  return g;
}

function tread(coord,rate){
  const a=abs(fract(coord.mul(rate)).sub(.5));
  const aa=clamp(fwidth(coord).mul(rate),.004,.253);
  const separation=smoothstep(float(.466).sub(aa),float(.483).add(aa),a);
  return separation.mul(float(1).sub(smoothstep(.079,.26,aa)));
}

export function deckMaterial(timber,alongZ,field){
  const mat=new SongStandardNodeMaterial({roughness:.771,side:THREE.DoubleSide});
  mat.name=timber?'rainbow-cypress-deck':'river-bluestone-deck';
  mat.sharedSurface = true;
  const info=vertexColor(),p=uv(),u=p.x,v=p.y;
  const margin=info.g;
  const cross=timber?3.587:1.394;
  const joint=tread(v,cross);
  const seam=tread(u.add(fract(floor(v.mul(cross)).mul(.5)).mul(timber?4.1:1.38)),timber?.245:.722);
  const groove=max(seam.mul(.824),joint);
  const age=tslNoise2(p.mul(vec2(.527,.29)));
  const stain=tslNoise2(p.mul(vec2(4.21,2.041)));
  const worn=tslNoise2(floor(p.mul(vec2(timber?.24:.722,cross)))).mul(.238).add(.826);
  const wheel=abs(abs(u).sub(1.617));
  const drag=float(1).sub(smoothstep(.052,.194,wheel.add(stain.mul(.044))));
  const rain=GLOBAL_WIND_UNIFORMS.uRainIntensity;
  const wet=age.mul(.511).add(.421).add(drag.mul(.17)).mul(rain);
  const damp=float(1).sub(wet.mul(.436));
  const wear=mix(.91,1.14,age).mul(stain.mul(.114).add(.947)).mul(worn);
  const tiles=scan(timber?'wood_planks_dirt':'marble_cliff_06',
    p.div(timber?vec2(4.795,2.783):vec2(3.467,3.011)));
  const albedo=tiles.albedo;
  const tone=dot(albedo,vec3(.434,.481,.138));
  const wood=vec3(.214,.107,.047).mul(clamp(tone.mul(4.194).add(.47),.409,1.354));
  const pale=vec3(.31,.283,.217);
  const border=float(1).sub(smoothstep(.014,.047,abs(margin.sub(1.16))));
  const road=clamp(tone.mul(1.833).add(.603),.674,1.193);
  const stone=mix(vec3(.119,.149,.142),pale,age.mul(.416).add(border.mul(.457))).mul(road);
  const base=timber?wood:stone;
  const cuts=float(1).sub(groove.mul(.553)).sub(drag.mul(.161));
  // A narrow dressed strip runs alongside the imperial carriage way.
  const line=float(1).sub(smoothstep(.089,.125,abs(abs(u).sub(8.73)))).mul(info.b);
  mat.colorNode=mix(base,pale,line).mul(damp).mul(wear).mul(info.r).mul(cuts);
  const n=tiles.xy.mul(timber?.557:.283);
  const chisel=joint.mul(fract(v.mul(cross)).sub(.5)).mul(.397);
  const tangent=alongZ?vec3(n.x,0,n.y.add(chisel)):vec3(n.y.add(chisel),0,n.x.negate());
  mat.normalNode=surfaceNormal(tangent);
  mat.roughnessNode=surfaceRoughness(tiles.roughness.mul(.752).add(.156).sub(drag.mul(.12)),wet);
  field?.light(mat,{shade:.345,spill:1.441});
  return mat;
}
