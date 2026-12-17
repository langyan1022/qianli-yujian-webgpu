import {DoubleSide} from 'three/webgpu';
import {
  abs,clamp,dot,float,floor,fract,fwidth,length,max,min,mix,
  normalWorldGeometry,positionWorld,select,sign,smoothstep,vec2,vec3,
} from 'three/tsl';
import {SongStandardNodeMaterial,tslHash21,tslNoise2} from './material-base.js';
import {scan,surfaceNormal,surfaceRoughness} from './surface-maps.js';
import {GLOBAL_WIND_UNIFORMS} from '../wind-field.js';

// Project after city batching. Pier, arch shoulder, rampart and parapet
// share courses measured at the same elevation on both sides of a gate.
export function wallFacing(palace=false,dark=false,coping=null){
  const mat=new SongStandardNodeMaterial({snowProfile:'roof',side:DoubleSide});
  mat.name=(palace?'imperial-':'outer-')+(dark?'deep-':'')+'coursed-brick';
  const p=positionWorld;
  const n=abs(normalWorldGeometry);
  const side=n.x.greaterThan(n.z);
  const rise=p.y.sub(palace?3.4:2.6);
  const face=vec2(select(side,p.z,p.x),rise);
  const at=select(n.y.greaterThan(.69),p.xz,face);
  const grains=scan('marble_cliff_06',at.div(vec2(3.62,2.5)));
  const dust=scan('worn_mossy_plasterwall',at.div(vec2(6.21,4.61)));
  const tone=clamp(dot(dust.albedo,vec3(.418,.763,.454)).add(.538),.577,1.296);
  const freckles=clamp(dot(grains.albedo,vec3(.65,.91,.76)).add(.469),.566,1.287);
  const haze=tslNoise2(at.mul(vec2(.124,.187)));
  const streak=tslNoise2(at.mul(vec2(1.32,.158)).add(haze.mul(.28)));
  const tide=tslNoise2(p.xz.mul(.359)).mul(.932);
  const splash=float(1).sub(smoothstep(.183,2.81,rise.sub(tide)));
  const skid=clamp(streak.mul(.632).add(haze.mul(.294)).add(dust.xy.x.mul(.433)),0,1);
  const rain=GLOBAL_WIND_UNIFORMS.uRainIntensity;
  // Porous joints take water from the coping in narrow runs, with
  // salt paling the edges of the longer stains. A wing has a measured
  // outfall on each face, above these more diffuse streaks.
  const furrow=tslNoise2(at.mul(vec2(5.728,.513)).add(haze.mul(.536)));
  const run=streak.mul(.644).add(furrow.mul(.304)).add(dust.xy.y.mul(.331));
  const film=smoothstep(.557,.796,run).mul(mix(.117,.239,haze));
  let damp=clamp(splash.mul(.684).add(skid.mul(.297)).add(rain.mul(.771)),0,1);
  let stain=film;
  if(coping){
    const below=float(coping.y).sub(p.y);
    const u=select(side,p.z.sub(coping.z),abs(p.x).sub(coping.x));
    const axis=abs(u).sub(coping.offset);
    const jitter=haze.sub(.5).mul(.353).add(furrow.sub(.5).mul(.155));
    const slide=abs(axis.add(jitter).add(dust.xy.x.mul(.271)));
    const spread=clamp(below.mul(.092).add(.3),.3,1.234);
    const trace=float(1).sub(smoothstep(.016,spread,slide));
    const fades=float(1).sub(smoothstep(1.026,10.516,below.sub(run.mul(3.331))));
    const head=float(1).sub(smoothstep(.497,3.14,below));
    const leakage=trace.mul(fades).mul(furrow.mul(.456).add(.701));
    stain=clamp(stain.add(leakage.mul(.54)).add(head.mul(.273)),0,1);
    damp=clamp(damp.add(leakage.mul(.293)),0,1);
  }

  const toe=rise.lessThan(1.472);
  const span=select(toe,vec2(1.226,.491),vec2(.544,.184));
  const xy=at.add(dust.xy.mul(.008).add(grains.xy.mul(.0032))).div(span);
  const joint=vec2(xy.x.add(fract(floor(xy.y).mul(.5))),xy.y);
  const block=tslHash21(floor(joint));
  const local=fract(joint).sub(.5);
  const dist=float(.5).sub(abs(local)).mul(span);
  const edge=min(dist.x,dist.y);
  // Filter both the bed joint and header so they do not shimmer at distance.
  const footprint=max(length(fwidth(at)),.0005);
  const detail=float(1).sub(smoothstep(.033,.232,footprint));
  const width=select(toe,.015,.008);
  const cut=width.add(footprint.mul(.686));
  const line=float(1).sub(smoothstep(max(0,width.sub(footprint)),cut,edge)).mul(detail);
  const bevel=float(1).sub(smoothstep(cut,cut.add(.018),edge)).mul(detail);
  const wear=clamp(freckles.mul(.418).add(tone.mul(.363)).add(haze.mul(.351)),.486,1.304);
  const mineral=vec3(palace?.267:.202,palace?.225:.201,palace?.178:.191);
  const scatter=block.sub(.5).mul(mix(.105,.528,detail));
  const tint=vec3(scatter.mul(.202),scatter.mul(.168),scatter.mul(.156));
  const colour=select(toe,mineral.mul(vec3(.752,.744,.687)),mineral);
  const clay=colour.add(tint).mul(wear).mul(mix(.766,1.183,haze));
  const patina=mix(clay,clay.mul(vec3(.521,.597,.477)),splash.mul(skid));
  const weathered=mix(patina,patina.mul(vec3(.514,.604,.487)),stain);
  const salt=smoothstep(.56,.81,skid.mul(haze).add(splash.mul(furrow).mul(.297)));
  const bloom=weathered.add(vec3(.058,.049,.039).mul(salt).mul(float(1).sub(damp)));
  const dry=mix(bloom,vec3(.094,.091,.073),line.mul(.873));
  const base=dry.mul(float(1).sub(damp.mul(.424))).mul(dark?.691:1);
  mat.colorNode=base;
  const lip=select(dist.x.lessThan(dist.y),vec2(sign(local.x),0),vec2(0,sign(local.y)));
  const gradient=grains.xy.mul(.347).add(dust.xy.mul(.286))
    .add(lip.mul(bevel.sub(line).mul(.493)));
  const vertical=select(side,vec3(0,gradient.y,gradient.x),vec3(gradient,0));
  mat.normalNode=surfaceNormal(select(n.y.greaterThan(.69),vec3(gradient.x,0,gradient.y),vertical));
  mat.roughnessNode=surfaceRoughness(grains.roughness.mul(.357).add(.544),damp.mul(.658));
  return mat;
}
