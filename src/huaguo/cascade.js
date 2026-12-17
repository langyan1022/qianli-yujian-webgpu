import * as T from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  abs,attribute,clamp,float,fract,mix,positionLocal,
  sin,smoothstep,uniform,uv,vec2,vec3,
} from 'three/tsl';
import { createInstancedParticleSprite,tslNoise2,tslSoftParticleMask } from '../tsl/material-base.js';
import { SONG_MOUNTAIN_LIGHT_UNIFORMS as sky, SONG_TERRAIN_TIME_UNIFORM as clock } from '../tsl/terrain-foliage-node.js';
import { grid } from './terrain.js';
import { isle,curtainZ,noise,randomSource,TAU } from './survey.js';

const prow=uniform(new T.Vector3(4.5,14.14,35));
const open=uniform(0);
const {sin:S,cos:C}=Math;

function filaments(veil,distant){
  const group=new T.MeshBasicNodeMaterial({transparent:true,depthWrite:false,side:T.DoubleSide});
  group.name=veil?'huaguo-veil':'huaguo-rushing-water';
  group.forceSinglePass=true;
  const u=uv().x,fall=uv().y,q=attribute('thread','vec4');
  const t=clock.mul(q.z).mul(veil?.89:1);
  const drop=fall.mul(fall);
  // Time-of-flight coordinates carry each eddy down the whole drop. Larger
  // sheets flex in depth and split into thin, differently paced trailing ropes.
  const stream=fall.sub(t.mul(.247));
  const ridge=sin(q.x.add(stream.mul(18.81))).mul(.59)
    .add(sin(q.x.mul(.863).add(stream.mul(37.43))).mul(.24));
  const spread=tslNoise2(vec2(q.x.add(u.mul(2.37)),stream.mul(18.45))).sub(.5);
  const bend=drop.mul(veil?1.29:.743);
  const sway=ridge.add(spread.mul(1.12)).mul(bend);
  const depth=sin(q.x.mul(.773).add(stream.mul(14.725))).mul(bend).add(spread.mul(fall).mul(.644));
  const point=positionLocal;
  const centre=prow.x;
  const height=point.y;
  const d=point.x.add(sway).sub(centre);
  const arch=smoothstep(11.9,14.11,height).mul(smoothstep(16.48,19.98,height).oneMinus());
  const part=distant?float(0):open.mul(arch);
  // Deflect whole ropes rather than merely punching an alpha window. The
  // varying rim width prevents the parted edges looking like parallel walls.
  const side=smoothstep(-.44,.44,q.w.sub(centre)).mul(2).sub(1);
  const divert=part.mul(smoothstep(.047,3.367,abs(d)).oneMinus()).mul(side)
    .mul(ridge.mul(.338).add(2.011));
  group.positionNode=point.add(vec3(sway.add(divert),0,depth.add(abs(divert).mul(.194))));

  const b=q.x.add(u.mul(q.y));
  const sheet=tslNoise2(vec2(b.mul(1.283),stream.mul(11.362)));
  const braid=b.add(sheet.mul(.398)).add(sin(fall.mul(9.663).add(q.x)).mul(.186));
  const ropes=tslNoise2(vec2(braid.mul(6.18),stream.mul(49.22).add(sheet.mul(2.14))));
  const froth=tslNoise2(vec2(braid.mul(17.761).add(ropes.mul(.976)),stream.mul(176.33)));
  const beads=tslNoise2(vec2(b.mul(33.28),stream.mul(318.13).add(sheet.mul(1.655))));
  const tail=smoothstep(.52,1,fall);
  const foam=sheet.mul(.312).add(ropes.mul(.377)).add(froth.mul(.274)).add(beads.mul(.161));
  const ragged=sin(u.mul(Math.PI)).mul(1.42).add(sheet.sub(.53).mul(tail).mul(.496));
  const pale=smoothstep(.353,.829,foam.add(tail.mul(.062)));
  const light=mix(vec3(.827,.941,1.026),vec3(.067,.152,.216),sky.uNightFactor);
  const deep=mix(vec3(.059,.214,.267),vec3(.188,.345,.372),sheet);
  const colour=mix(deep,vec3(.938,.997,.979),pale);
  const breakUp=smoothstep(veil?.419:.279,veil?.784:.621,foam);
  const frosted=clamp(ragged,0,1).mul(breakUp).mul(veil?.542:.838);
  const shade=mix(.96,.618,smoothstep(4.26,12,abs(q.w.add(1.64))));
  group.colorNode=colour.mul(light).mul(shade).mul(froth.mul(.438).add(.844));
  const width=sheet.mul(.546).add(froth.mul(.251)).add(1.236);
  const passage=smoothstep(width.sub(.384),width.add(.251),abs(point.x.sub(prow.x)));
  group.opacityNode=frosted.mul(foam.mul(.475).add(.426)).mul(mix(1,passage,part));
  return group;
}

// Use normalized time of fall for the UV. Vertical displacement increases
// quadratically, so the moving streaks accelerate as they approach the pool.
export function cataract(root,veil,distant=false){
  const rand=randomSource(veil?761:44563),all=[];
  const count=distant?(veil?18:11):(veil?43:19);
  for(let j=0;j<count;j++){
    const mid=-11.04+(j+.5)*20.87/count+(rand()-.5)*.879;
    const gap=.677*Math.exp(-((mid-3.8)**2)*.193)+.542*Math.exp(-((mid+8.19)**2)*.429);
    const width=veil?.174+rand()**1.28*1.982:(1.107+rand()*2.017)*(1-gap*.484);
    const v=veil?9.953+rand()*5.56:8.211+rand()*2.56;
    const spread=veil?1.533:.377,offset=j*7.142;
    const speed=.824+rand()*.311;
    const values=[];
    const g=grid(distant?3:veil?6:13,distant?22:93,(u,t)=>{
      const drift=t*t;
      const a=mid+(u-.5)*width*(.848+t*.517);
      const x=a+S(t*4.381+offset)*t*1.091+drift*.954*noise(a,offset)+t*(a+1.31)*.118;
      const y=isle.lip+.364-(isle.lip-isle.pool+1.147)*drift;
      const z=curtainZ(a)-.673+t*v
        +S(t*13.14+offset)*t*spread*.417+noise(x*2.79,t*3.71+offset)*.482;
      values.push(offset,width,speed,mid);
      return [x,y,z];
    });
    g.setAttribute('thread',new T.Float32BufferAttribute(values,4));
    all.push(g);
  }
  const mesh=new T.Mesh(mergeGeometries(all),filaments(veil,distant));
  for(const g of all)g.dispose();
  mesh.renderOrder=veil?8:7;
  mesh.name=veil?'huaguo-silver-thread':'huaguo-long-falls';
  root.add(mesh);
}

// Individual drops detach along the sides and accelerate in front of the falls.
// Draw a single instanced layer independent of the large low-altitude spray.
function driftSpray(root){
  const rand=randomSource(417217),count=3430;
  const positions=new Float32Array(count*3),seeds=new Float32Array(count*4);
  for(let i=0;i<count;i++){
    const x=-11.36+rand()*21.59;
    positions.set([x,isle.lip+.17,curtainZ(x)-.281],i*3);
    seeds.set([rand(),rand(),rand(),rand()],i*4);
  }
  const {sprite}=createInstancedParticleSprite({
    count,positions,name:'huaguo-downpour',extraAttributes:{rain:{array:seeds,itemSize:4}},
    cacheKey:'huaguo-downpour',
    buildNodes({attrs}){
      const q=attrs.rain;
      const t=fract(q.x.add(clock.mul(q.z.mul(.047).add(.221))));
      const drop=t.mul(t),x=attrs.position.x;
      const spread=q.w.sub(.5).mul(4.221).add(sin(t.mul(8.86).add(x.mul(.731))).mul(.612));
      const tx=x.add(spread.mul(drop)).add(x.mul(.132).mul(t));
      const py=attrs.position.y.sub(drop.mul(isle.lip-isle.pool+.47));
      const tz=attrs.position.z.add(t.mul(q.y.mul(6.123).add(9.28)));
      const push=smoothstep(16.36,20,py).oneMinus().mul(open)
        .mul(smoothstep(.035,3.2,abs(tx.sub(prow.x))).oneMinus());
      const px=tx.add(smoothstep(-.233,.233,tx.sub(prow.x)).mul(2).sub(1).mul(push).mul(1.963));
      return {
        positionNode:vec3(px,py,tz),
        sizeNode:q.z.mul(.103).add(.031),
        scaleNode:vec2(.56,t.mul(2.808).add(.867)),
        colorNode:mix(vec3(1.146,1.256,1.248),vec3(.092,.186,.22),sky.uNightFactor),
        opacityNode:tslSoftParticleMask(1.474).mul(smoothstep(.176,.799,t)).mul(.767),
      };
    },
  });
  sprite.renderOrder=9;
  root.add(sprite);
  return sprite;
}

function plunge(root,mist){
  const rand=randomSource(mist?24393:64918);
  const count=mist?227:2468,positions=new Float32Array(count*3),directions=new Float32Array(count*4);
  for(let i=0;i<count;i++){
    const x=-11.3+rand()*21.66;
    const a=rand()*TAU;
    const r=.106+rand()*(mist?1.919:1.66);
    positions.set([x,isle.pool+.143,curtainZ(x)+9.89+(rand()-.5)*3.616],i*3);
    directions.set([S(a)*r,C(a)*r,rand(),rand()],i*4);
  }
  const spray=createInstancedParticleSprite({
    count,positions,extraAttributes:{jet:{array:directions,itemSize:4}},cacheKey:mist?'hua-current-haze':'hua-splash',
    name:mist?'huaguo-spray-mist':'huaguo-spray-droplets',
    buildNodes({attrs}){
      const v=attrs.jet;
      const phase=fract(v.w.add(clock.mul(v.z.mul(mist?.121:.878).add(mist?.27:.947))));
      const spin=phase.mul(4).mul(float(1).sub(phase));
      const px=v.x.mul(phase).mul(mist?1.764:1.182),pz=v.y.mul(phase).add(phase.mul(mist?1.724:1.19));
      const py=mist?phase.mul(v.z.mul(4.38).add(1.791)):spin.mul(v.z.mul(3.01).add(.246));
      const pos=attrs.position.add(vec3(px,py,pz));
      const light=mix(vec3(.754,.902,.877),vec3(.063,.141,.192),sky.uNightFactor);
      const radius=mist?phase.mul(4.641).add(3.983):v.z.mul(.099).add(.024);
      const gap=smoothstep(.427,2.421,abs(pos.x.sub(prow.x)));
      return {
        positionNode:pos,sizeNode:radius,colorNode:light,
        opacityNode:tslSoftParticleMask(mist?2.895:.763).mul(spin)
          .mul(mist?.146:.791).mul(mix(1,gap,open)),
      };
    },
  });
  spray.sprite.renderOrder=mist?10:9;
  root.add(spray.sprite);
  return spray.sprite;
}

export function greatFalls(root){
  const water=new T.Group();
  water.name='huaguo-water-curtain';
  root.add(water);
  cataract(water,false);
  cataract(water,true);
  const droplets=plunge(water,false),fog=plunge(water,true),threads=driftSpray(water);
  function update(dt,player){
    const [x,y,z]=player.position;
    const d=Math.hypot(x-4.5,z+10.964);
    const amount=(1-T.MathUtils.smoothstep(d,4.18,8.26))*(1-T.MathUtils.smoothstep(y,16.896,19.628));
    open.value=T.MathUtils.damp(open.value,amount,5.44,dt);
    prow.value.set(x,y,z);
    droplets.visible=d<63.9&&y<50;
    fog.visible=d<197;
    threads.visible=d<113&&y<118;
    return amount;
  }
  return {water,update,opening:open};
}
