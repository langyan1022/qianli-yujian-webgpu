import {DoubleSide} from 'three/webgpu';
import {
  abs, clamp, dot, float, floor, fract, fwidth, length, max, min, mix,
  normalWorldGeometry, positionWorld, select, sign, smoothstep, texture, vec2, vec3
} from 'three/tsl';
import {SongStandardNodeMaterial,tslHash21,tslNoise2} from './material-base.js';
import {scan,surfaceNormal,surfaceRoughness,horizontalGradient} from './surface-maps.js';
import {GLOBAL_WIND_UNIFORMS} from '../wind-field.js';

// A dark border of setts and two narrow stone fillets frame the central
// panels. Keep the design in the paving itself, without coplanar decals.
function imperialWay(p,detail){
  const civil=p.x.lessThan(-80);
  const across=abs(select(civil,p.x.add(150),p.x));
  const edge=abs(across.sub(select(civil,float(3.731),float(4.883))));
  const band=inline(edge,.479,.511);
  const line=inline(abs(edge.sub(.408)),.024,.042);
  const v=abs(fract(p.z.mul(.91)).sub(.5));
  const lozenge=abs(edge.mul(1.4).add(v).sub(.333));
  const fret=inline(lozenge,.031,.065).add(inline(edge.mul(1.49).add(v),.093,.168)).mul(detail);
  const along=select(civil,float(1),smoothstep(-59,-50,p.z));
  const active=float(1).sub(smoothstep(5.41,5.514,across)).mul(along);
  const inset=mix(vec3(.95,.931,.858),vec3(.687,.737,.738),band);
  return mix(vec3(1),inset.add(vec3(.296,.246,.157).mul(max(fret,line))),active);
}

function inline(v,a,b){
  return float(1).sub(smoothstep(a,b,v));
}

function ageing(field,p,pale,detail,grain,noise,joint){
  const coords=p.xz.sub(vec2(field.x,field.z)).div(field.span);
  const map=texture(field.map,coords);
  const grade=inline(abs(p.y.sub(3.579)),.111,.146);
  const contact=map.r.mul(grade),moss=map.g.mul(grade),traffic=map.b.mul(grade);
  const edge=smoothstep(.516,.644,map.a).mul(grade);
  const fillet=inline(abs(map.a.sub(.61)),.038,.12).mul(grade);
  const lichen=smoothstep(.153,.661,moss.mul(noise.add(.68))
    .add(joint.mul(.184)).sub(traffic.mul(.258)).sub(grain.sub(.85).mul(.47)));
  const margin=mix(vec3(1),vec3(.576,.634,.661),edge).add(fillet.mul(.072));
  const patina=mix(vec3(1),vec3(.607,.648,.411),lichen)
    .mul(float(1).sub(contact.mul(.469)).add(traffic.mul(.133)));
  const trim=pale?mix(vec3(1),imperialWay(p,detail),grade):vec3(1);
  return {
    color:patina.mul(margin).mul(trim),
    polish:traffic.mul(.116).sub(lichen.mul(.034)).sub(moss.mul(.057)),
    height:float(1).sub(traffic.mul(.289)),
  };
}

// Larger and more evenly dressed than the house-front setts. A different
// row length and joint offset keep long courts from looking like graph paper.
export function imperialSlabs(pale=false,field=null){
  const mat=new SongStandardNodeMaterial({snowProfile:'street',side:DoubleSide});
  mat.name=pale?'imperial-dressed-stone':'imperial-slate-court';
  mat.sharedSurface = true;
  const p=positionWorld;
  const n=abs(normalWorldGeometry);
  const flat=n.y.greaterThan(.66),right=n.x.greaterThan(n.z);
  const vert=vec2(select(right,p.z,p.x),p.y);
  const a=select(flat,p.xz,vert);
  const scale=pale?1.29:1;
  const flakes=scan('worn_mossy_plasterwall',a.div(vec2(2.51,2.19)));
  const veins=scan('marble_cliff_06',a.mul(vec2(.176,.278)));
  const noise=tslNoise2(a.mul(vec2(.293,.21)));
  const grain=clamp(dot(flakes.albedo,vec3(.812,1.23,.697)).add(.412),.553,1.351);
  const vein=clamp(dot(veins.albedo,vec3(.418,.782,.623)).add(.658),.63,1.284);
  const offset=flakes.xy.mul(.0062).add(veins.xy.mul(.003)).add(noise.mul(.0084));
  const h=select(flat,float(.545*scale),float(.293));
  const line=a.y.add(offset.y).div(h);
  const seed=tslHash21(vec2(floor(line),15.31));
  const w=seed.mul(.289*scale).add(.841*scale);
  const index=vec2(a.x.add(offset.x).div(w).add(seed.mul(27.2)),line);
  const block=tslHash21(floor(index));
  const local=fract(index).sub(.5);
  const pair=float(.5).sub(abs(local)).mul(vec2(w,h));
  const edge=min(pair.x,pair.y);
  const px=max(length(fwidth(a)),.0004);
  const detail=float(1).sub(smoothstep(.033,.27,px));
  const jointWidth=float(.0041).add(abs(flakes.xy.y).mul(.0121));
  const joint=float(1).sub(smoothstep(max(.0002,jointWidth.sub(px)),jointWidth.add(px.mul(.68)),edge));
  const nick=float(1).sub(smoothstep(jointWidth,jointWidth.add(.016).add(px),edge));
  const dark=clamp(joint.mul(.49).add(nick.mul(.193)).mul(detail),0,.73);
  const mineral=block.sub(.45).mul(mix(.102,.411,detail)).add(noise.mul(.206)).add(.889);
  const stone=vec3(pale?.421:.241,pale?.396:.24,pale?.346:.229);
  const pores=grain.mul(.704).add(vein.mul(.296));
  const wear=clamp(pores.mul(mineral),.44,1.491);
  const rain=GLOBAL_WIND_UNIFORMS.uRainIntensity;
  const water=rain.mul(clamp(noise.mul(.86).add(nick.mul(.34)).add(.236),0,1));
  const paleEdge=nick.sub(joint).mul(detail).mul(.072);
  const age=field?ageing(field,p,pale,detail,grain,noise,nick):null;
  const color=stone.mul(wear).mul(float(1).sub(dark).add(paleEdge)).mul(float(1).sub(water.mul(.366)));
  mat.colorNode=age?color.mul(select(flat,age.color,vec3(1))):color;
  const lip=select(pair.x.lessThan(pair.y),vec2(sign(local.x),0),vec2(0,sign(local.y)));
  const bump=flakes.xy.mul(.219).add(veins.xy.mul(.147))
    .add(lip.mul(nick.sub(joint).mul(detail).mul(.603)));
  const upright=select(right,vec3(0,bump.y,bump.x),vec3(bump,0));
  const relief=vec3(bump.x,0,bump.y);
  mat.normalNode=surfaceNormal(select(flat,age?relief.mul(age.height):relief,upright));
  const rough=flakes.roughness.mul(.311).add(pale?.428:.519);
  mat.roughnessNode=surfaceRoughness(age?rough.sub(select(flat,age.polish,float(0))):rough,water.mul(.926));
  return mat;
}

export function canalBed(){
  const mat=new SongStandardNodeMaterial({roughness:.94});
  mat.name='silt-and-gravel';
  const p=positionWorld.xz;
  const s=scan('brown_mud_03',p.mul(.51));
  const rock=scan('aerial_rocks_02',p.mul(.391));
  const drifts=tslNoise2(p.mul(vec2(.592,.861)));
  const wash=clamp(dot(rock.albedo,vec3(.796,1.238,.898)).add(.583),.51,1.56);
  const sand=clamp(dot(s.albedo,vec3(2.74,3,2.77)).add(.574),.435,1.512);
  mat.colorNode=mix(vec3(.038,.071,.051).mul(sand),vec3(.147,.134,.084).mul(wash),drifts);
  mat.normalNode=surfaceNormal(horizontalGradient(s.xy.mul(.42).add(rock.xy.mul(.296))));
  return mat;
}
