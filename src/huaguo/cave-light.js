import * as T from 'three/webgpu';
import {
  abs,attribute,cameraPosition,cos,dot,float,fract,mix,normalWorldGeometry,normalize,
  positionWorld,sin,smoothstep,uniform,vec2,vec3,
} from 'three/tsl';
import { createInstancedParticleSprite,tslSoftParticleMask } from '../tsl/material-base.js';
import { SONG_TERRAIN_TIME_UNIFORM as clock } from '../tsl/terrain-foliage-node.js';
import { inCave,needle,randomSource,smooth,TAU } from './survey.js';
import { ceiling } from './footing.js';

// The fissure splits into broad and narrow openings. Keep the falling dust,
// cones and wet highlights in the same slanting column above the pool.
const rays=[
  [-8.4,-91,6.8,.168],[-9.3,-90.5,2.6,.146],[-6.7,-90.6,.71,.109],
  [-5.8,-91.8,.32,.112],[-3.9,-93,1.1,.097],[-2.2,-93.5,.22,.13],
  [3.1,-101,3.7,.079],[4.9,-101.7,.65,.108],
  [-19,-83,3.6,.082],[-20,-82.4,.53,.076],
];
const dx=.288,dz=.046;

export function poolSunlight(p,grain){
  const column=p.xz.sub(vec2(dx,dz).mul(float(84).sub(p.y)));
  const radial=column.sub(vec2(-8.4,-91));
  const d=dot(radial,radial);
  const scatter=smoothstep(0,98,d).oneMinus();
  // A broken, narrow seam in the roof, picked out in the calcite itself.
  const split=abs(radial.y.add(radial.x.mul(.433)).add(grain.sub(.5).mul(3.48))
    .add(sin(radial.x.mul(3.1)).mul(.147)));
  const cracks=smoothstep(72,81,p.y).mul(smoothstep(.072,.591,split).oneMinus())
    .mul(smoothstep(8,28,d).oneMinus());
  return scatter.mul(grain.mul(.067).add(.023)).add(cracks.mul(smoothstep(.178,.743,grain)).mul(3.174));
}

function shafts(group,power){
  const pos=[],normal=[],factors=[],index=[],n=36;
  for(const [x,z,r,glow] of rays){
    const start=pos.length/3;
    for(const y of [14,87]){
      const k=84-y;
      for(let i=0;i<n;i++){
        const a=TAU*i/n,u=Math.cos(a),v=Math.sin(a),w=r*(1+k*.009);
        pos.push(x+k*dx+w*u,y,z+k*dz+w*v); // y=84 is the skylight plane.
        normal.push(u,u*dx+v*dz+r*.009,v);
        factors.push(glow);
        if(y===14){
          const p=start+i,q=start+(i+1)%n;
          index.push(p,p+n,q,q,p+n,q+n);
        }
      }
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('normal',new T.Float32BufferAttribute(normal,3));
  geo.setAttribute('intensity',new T.Float32BufferAttribute(factors,1));
  geo.setIndex(index);
  const mat=new T.MeshBasicNodeMaterial({side:T.BackSide,transparent:true,fog:false,
    depthWrite:false,blending:T.AdditiveBlending});
  const view=normalize(positionWorld.sub(cameraPosition));
  const chord=abs(dot(normalize(normalWorldGeometry),view));
  const fade=smoothstep(14,37,positionWorld.y).mul(smoothstep(18,83,positionWorld.y).mul(.72).add(.28));
  mat.colorNode=vec3(.472,.819,1.21);
  // Extinguish the light smoothly where a cone meets the solid shaft.
  const away=positionWorld.xz.sub(vec2(needle.x,needle.z));
  const clearance=smoothstep(needle.r**2,(needle.r+3.24)**2,dot(away,away));
  mat.opacityNode=chord.pow(3.51).mul(clearance).mul(attribute('intensity','float')).mul(fade).mul(power);
  const shafts=new T.Mesh(geo,mat);
  shafts.name='huaguo-vault-skylight';
  group.add(shafts);
}

function dust(group,power){
  const count=466,positions=new Float32Array(count*3),seeds=new Float32Array(count*4);
  const rand=randomSource(16846);
  for(let i=0;i<count;i++){
    const [x,z,r]=rays[Math.floor(rand()**2*rays.length)];
    const a=TAU*rand(),w=r*Math.sqrt(rand())*1.497;
    positions.set([x+w*Math.cos(a),0,z+w*Math.sin(a)],i*3);
    seeds.set([rand(),rand(),rand(),rand()],i*4);
  }
  const {sprite}=createInstancedParticleSprite({
    count,positions,name:'huaguo-cavern-dust',cacheKey:'huaguo-cavern-dust',
    materialOptions:{blending:T.AdditiveBlending},
    extraAttributes:{speck:{array:seeds,itemSize:4}},
    buildNodes({attrs}){
      const q=attrs.speck,t=fract(q.x.sub(clock.mul(q.y.mul(.015).add(.006))));
      const a=q.w.mul(TAU).add(clock.mul(.632)),h=t.mul(64).add(15),k=float(84).sub(h);
      return {
        positionNode:attrs.position.add(vec3(k.mul(dx).add(cos(a).mul(.87)),h,k.mul(dz).add(sin(a)))),
        sizeNode:q.z.mul(.124).add(.039),
        colorNode:mix(vec3(.442,.814,1.31),vec3(1.376,1.281,.774),q.w),
        opacityNode:tslSoftParticleMask(1.786).mul(sin(t.mul(Math.PI))).mul(power)
          .mul(sin(a.mul(2.6)).mul(.32).add(.52)),
      };
    },
  });
  sprite.frustumCulled=false;
  group.add(sprite);
}

export function caveLight(chamber){
  const power=uniform(1),mist=new T.Color(0x355664),group=new T.Group();
  chamber.add(group);
  shafts(group,power);
  dust(group,power);
  return function light({x,y,z},fog,rig,night){
    const inside=inCave(x,z)&&y<ceiling(x,z)+.84;
    const depth=inside?smooth(-z,24,55):0;
    group.visible=depth>0;
    power.value=(1-.653*night)*depth;
    if(!depth)return;
    // The day cycle has supplied a fresh set of sky values for this frame.
    fog.color.lerp(mist,depth);
    fog.near=T.MathUtils.lerp(fog.near,13,depth);
    fog.far=T.MathUtils.lerp(fog.far,101,depth);
    rig.sun.intensity*=1-.752*depth;
    rig.hemisphere.intensity*=1-.23*depth;
  };
}
