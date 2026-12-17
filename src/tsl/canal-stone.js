import { DoubleSide } from 'three/webgpu';
import { abs, clamp, dot, float, max, min, mix, normalWorldGeometry, positionGeometry, positionWorld, select,
  smoothstep, uv, vec2, vec3 } from 'three/tsl';
import { SongStandardNodeMaterial, tslNoise2 } from './material-base.js';
import { scan, surfaceNormal, surfaceRoughness } from './surface-maps.js';
import { GLOBAL_WIND_UNIFORMS } from '../wind-field.js';

function projection(){
  const p=positionWorld,n=abs(normalWorldGeometry);
  const up=n.y.greaterThan(.64),right=n.x.greaterThan(n.z);
  const front=vec2(select(right,p.z,p.x),p.y);
  const coord=select(up,p.xz,front);
  const bump=xy=>surfaceNormal(select(up,vec3(xy.x,0,xy.y),
    select(right,vec3(0,xy.y,xy.x),vec3(xy,0))));
  return {p,coord,bump};
}

// Physical courses and worn arrises supply the silhouette. Stone, streaks
// and the high-water mark continue across individual joints in world space.
export function canalStone(bridge=false,waterY){
  const mat=new SongStandardNodeMaterial({snowProfile:'roof',side:DoubleSide,vertexColors:true});
  mat.name=bridge?'vaulted-limestone-bridge':'canal-weathered-limestone';
  const {p,coord:a,bump}=projection();
  const skin=scan('worn_mossy_plasterwall',a.div(vec2(1.6,1.25)));
  const strata=scan('aerial_rocks_02',a.mul(vec2(.27,.4)));
  const grain=clamp(dot(skin.albedo,vec3(1.05,1.59,.87)).add(.31),.44,1.61);
  const dust=clamp(dot(strata.albedo,vec3(1.26,2.23,1.31)).add(.49),.536,1.53);
  const lichen=tslNoise2(a.mul(1.13).add(strata.xy.mul(.114)));
  const cracks=tslNoise2(a.mul(vec2(11.72,9.18)).add(skin.xy.mul(.273)));
  const capillary=tslNoise2(a.mul(vec2(4.15,.691)));
  const salt=grain.sub(.977).mul(.067).add(strata.xy.x.mul(.122));
  const runoff=capillary.sub(.51).mul(.122).add(cracks.mul(.044)).add(salt);
  // The Jinshui aqueduct is elevated above the two drains of the avenue.
  const royal=p.x.lessThan(194).and(p.x.greaterThan(-224)).and(p.z.lessThan(119));
  const pond=p.z.lessThan(11).and(abs(p.x.sub(335)).lessThan(16));
  const drain=p.z.greaterThan(149).and(abs(p.x).lessThan(16));
  const level=waterY==null?select(royal,3.68,select(drain.or(pond),2.96,2.94)):float(waterY);
  const rise=p.y.sub(level);
  const waterSide=bridge?float(1):smoothstep(-.453,.411,positionGeometry.z);
  const onWater=float(1).sub(smoothstep(.008,.158,rise.sub(runoff)));
  const roadDust=float(1).sub(smoothstep(-.189,.092,rise.sub(runoff)));
  const splash=mix(roadDust.mul(.421),onWater,waterSide);
  const seam=uv().x;
  const shelter=clamp(splash.add(seam.mul(.239)),0,1);
  const moisture=max(GLOBAL_WIND_UNIFORMS.uRainIntensity.mul(.92),shelter);
  const patch=lichen.mul(.55).add(cracks.mul(.26)).add(capillary.mul(.221))
    .add(salt).add(seam.mul(.105));
  const scale=mix(grain,dust,.36).mul(mix(.84,1.071,lichen));
  const stone=vec3(.268,.273,.248).mul(scale);
  const film=smoothstep(.472,.716,patch).mul(shelter).mul(mix(.43,1,waterSide));
  const moss=mix(vec3(.035,.061,.026),vec3(.127,.139,.051),clamp(dust.sub(.25),0,1));
  const algae=mix(stone,moss,film.mul(.94));
  const edge=float(1).sub(smoothstep(.005,.034,abs(rise.sub(.056).sub(runoff.mul(.31)))));
  const tidemark=mix(algae,vec3(.156,.158,.106),edge.mul(.317).mul(waterSide));
  const wet=mix(vec3(1),vec3(.312,.402,.371),moisture);
  mat.colorNode=tidemark.mul(wet);
  const surface=skin.xy.mul(.6).add(strata.xy.mul(.323));
  mat.normalNode=bump(surface.mul(float(.87).add(film.mul(.438))));
  mat.roughnessNode=surfaceRoughness(skin.roughness.mul(.59).add(.356),moisture.mul(.81));
  return mat;
}

// A muted cinnabar handrail with rubbed edges and oil-darkened heartwood.
export function wornRedWood(){
  const mat=new SongStandardNodeMaterial({snowProfile:'roof',vertexColors:true,side:DoubleSide});
  mat.name='canal-worn-cinnabar';
  const {coord,bump}=projection();
  const wood=scan('wood_planks_dirt',vec2(coord.y.mul(.481),coord.x.mul(.23)));
  const dye=clamp(dot(wood.albedo,vec3(.873,1.66,1.038)).add(.489),.438,1.402);
  const woodTone=wood.albedo.mul(vec3(.76,.525,.391));
  const red=vec3(.276,.044,.019).mul(dye);
  const speck=tslNoise2(coord.mul(vec2(2.41,8.34))).add(wood.xy.x.mul(.64));
  const wear=smoothstep(.61,.868,speck.add(uv().x.mul(.24)));
  const rain=GLOBAL_WIND_UNIFORMS.uRainIntensity;
  mat.colorNode=mix(red,woodTone,wear.mul(.714)).mul(float(1).sub(rain.mul(.286)));
  mat.normalNode=bump(wood.xy.mul(.379));
  mat.roughnessNode=surfaceRoughness(min(.818,wood.roughness.mul(.63).add(.23)),rain.mul(.655));
  return mat;
}
