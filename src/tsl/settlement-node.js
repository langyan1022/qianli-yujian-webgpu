import {
  abs, cameraPosition, clamp, dot, float, mix, normalWorldGeometry, positionGeometry,
  diffuseColor, normalMap, positionWorld, select, smoothstep, uv, vec2, vec3, vertexColor,
  fract, fwidth, attribute,
} from 'three/tsl';
import { DoubleSide } from 'three/webgpu';
import { GLOBAL_WIND_UNIFORMS } from '../wind-field.js';
import { SongStandardNodeMaterial, tslNoise2 } from './material-base.js';
import { horizontalGradient, scan, surfaceNormal, surfaceRoughness } from './surface-maps.js';

export function firedTiles() {
  const mat=new SongStandardNodeMaterial({side:DoubleSide,vertexColors:true});
  mat.snowProfile = 'roof';
  mat.name='terracotta-and-lacquer';
  const oak=project('wood_planks_dirt',2.067,1.42,.35);
  const chalk=project('worn_mossy_plasterwall',1.18,1.57,.58);
  const clay=dot(chalk.albedo,vec3(1.19,1.29,1.13)).mul(.84).add(.267);
  const wood=dot(oak.albedo,vec3(1.76,2.65,1.72)).mul(.673).add(.377);
  const painted=smoothstep(.003,.032,vertexColor().r.sub(vertexColor().b));
  const grain=clamp(mix(clay,wood,painted),.56,1.42);
  // Negative U is reserved for the tubular covers. V measures courses
  // along the curved roof. Fade the lip as its projection becomes subpixel.
  const along=uv().y;
  const v=fract(along);
  const gate=select(uv().x.lessThan(-.93),1,0).mul(float(1).sub(smoothstep(.077,.431,fwidth(along))));
  const overlap=float(1).sub(smoothstep(.004,.112,v));
  const lip=smoothstep(.868,.997,v);
  const joint=lip.mul(.183).sub(overlap.mul(.626)).mul(gate);
  const age=tslNoise2(wp.xz.mul(1.061).add(wp.y.mul(.845)));
  const edge=mix(vec3(.849,.822,.815),vec3(1.156,1.134,1.084),age);
  const damp=rain.mul(mix(.973,.357,painted));
  mat.colorNode=wet(edge.mul(grain).mul(joint.add(1)),damp);
  const shape=normalMap(vec3(.5,lip.mul(.32).sub(overlap.mul(.366)).add(.5),1));
  const surface=mix(chalk.normal,oak.normal,painted);
  mat.normalNode=mix(surface,shape,gate.mul(.81)).normalize();
  mat.roughnessNode=surfaceRoughness(mix(chalk.roughness,oak.roughness,painted).sub(.048),damp);
  return mat;
}

const rain = GLOBAL_WIND_UNIFORMS.uRainIntensity;
const wp = positionWorld;
const top = vec2(wp.x, wp.z.negate());
const wet = (color, water) => color.mul(float(1).sub(water.mul(.46)));

// Exposed lanes are gravel and worn stones, with their own physical scale.
// Preserve the vertex palette and slope classification of the outer fields.
export function createCityGroundMaterial(halfX, halfZ, sky = null) {
  const mat = new SongStandardNodeMaterial({ vertexColors: true });
  mat.snowProfile = 'street';
  mat.name = 'capital-lanes-and-fields';
  mat.sharedSurface = !sky || !!(sky.uFogColor?.groupNode?.shared && sky.uSkyHorizon?.groupNode?.shared);
  const brick = scan('cobblestone_floor_05', top.div(vec2(2.67, 2.24)));
  // A slight world-space warp preserves the actual size of stones and grass.
  // Independent scales and a rotated projection prevent a lattice on long shots.
  const ridge = tslNoise2(top.mul(.039));
  const dew = tslNoise2(top.mul(.014).add(41.45));
  const folds = vec2(tslNoise2(top.mul(.155)), tslNoise2(top.mul(.118).add(39)));
  const plain = top.add(folds.mul(1.84)).add(vec2(ridge, dew).mul(6.36));
  const grit = scan('grass_path_3', plain.div(2.67));
  const field = scan('grass_ground', vec2(plain.y.negate(), plain.x).div(4.357));
  // Project the two steep axes separately. A horizontal projection alone
  // stretches a single texel from the foot to the lip of a near-vertical cut.
  const wall = vec2(folds.x.mul(.596),ridge.mul(.57).add(folds.y.mul(.467)));
  const cap = scan('aerial_rocks_02', plain.div(3.52));
  const sx = scan('aerial_rocks_02', vec2(wp.z,wp.y).add(wall).div(vec2(4.92,3.561)));
  const sz = scan('aerial_rocks_02', vec2(wp.x,wp.y).add(wall).div(vec2(5.31,3.671)));
  const ax = abs(normalWorldGeometry);
  const sharp = float(1).sub(smoothstep(.614, .862, ax.y));
  const steep = float(1).sub(smoothstep(.28,.719,ax.y));
  const side = smoothstep(-.31,.31,ax.x.sub(ax.z));
  const wallGradient = mix(vec3(sz.xy,0),vec3(0,sx.xy.y,sx.xy.x),side);
  const rockColor = mix(cap.albedo,mix(sz.albedo,sx.albedo,side),steep);
  const rockRoughness = mix(cap.roughness,mix(sz.roughness,sx.roughness,side),steep);
  const edge = float(1).sub(smoothstep(.08, 1.47, wp.y));
  const bank=smoothstep(.08,.94,attribute('riparian','float').add(folds.x.sub(.5).mul(.236)));
  const within = float(1).sub(smoothstep(halfX - 9, halfX + 6, abs(wp.x)))
    .mul(float(1).sub(smoothstep(halfZ - 9, halfZ + 6, abs(wp.z))))
    .mul(smoothstep(1.5, 2.6, wp.y)).mul(float(1).sub(smoothstep(3.4, 5.5, wp.y)))
    .mul(float(1).sub(bank));
  const variation = tslNoise2(top.mul(.22)).mul(.59)
    .add(tslNoise2(top.mul(1.22)).mul(.25)).add(grit.albedo.r.mul(.85));
  const paved = within.mul(smoothstep(.22, .57, variation));
  const dye = mix(vec3(.98,.88,.72), vec3(.91,.99,1.16), paved);
  const soil = mix(grit.albedo, brick.albedo, paved).mul(dye)
    .mul(mix(.66, 1.34, smoothstep(.1, .86, variation)));
  // Silt stays on the flat ledges. Keep rock on the steepest cuts and
  // let the capillary fringe wander between clods above the waterline.
  const mudLine = wp.y.add(variation.sub(.5).mul(.319)).add(folds.y.sub(.5).mul(.321));
  const silt = bank.mul(float(1).sub(smoothstep(.221,1.157,mudLine))).mul(float(1).sub(steep));
  const slope = sharp.max(edge.mul(.73)).mul(float(1).sub(silt.mul(.927)));
  const coarse = smoothstep(.085, .933, mix(dew, ridge, .43).mul(.85).add(folds.x.mul(.15)));
  const grass = mix(.26, .89, smoothstep(.23, .71, mix(folds.y, ridge, .57)));
  const meadow = mix(grit.albedo, field.albedo.mul(vec3(1.15, 1.23, 1.54)), grass);
  const dry = mix(vec3(.92, 1.02, 1.10), vec3(1.16, .94, .77), coarse);
  const distance = cameraPosition.sub(wp).length();
  const aerial = smoothstep(25, 114, distance);
  const turf = mix(meadow, vec3(.158,.124,.068), aerial.mul(.79)).mul(dry)
    .mul(vertexColor().rgb.mul(4.14)).mul(mix(.81, 1.13, ridge));
  // Clay by the water, worn moss on the exposed rocks and a grassy
  // fringe at the top. Keep the distant fields' own vertex palette.
  const green=mix(vec3(.83,.77,.53),vec3(.36,.601,.239),smoothstep(.25,2.12,wp.y));
  const garden = mix(vec3(.847,.794,.546),vec3(.317,.537,.279),coarse);
  const verge = mix(meadow,vec3(.173,.167,.114),aerial.mul(.715)).mul(green)
    .mul(mix(.922,1.638,ridge)).mul(mix(vec3(1),garden.mul(1.778),smoothstep(1.82,3.1,wp.y).mul(.437)));
  const rockTone=mix(vec3(.71,.65,.58),vec3(.358,.43,.36),bank.mul(dew)).mul(mix(.83,1.176,coarse));
  const fines = dot(grit.albedo,vec3(.25,.62,.13)).mul(.817).add(.047);
  const clay = mix(vec3(.878,.653,.412), vec3(.572,.547,.338), smoothstep(.13,.81,folds.x));
  const land = mix(mix(turf,verge,bank),clay.mul(fines),silt);
  const base = mix(mix(land,rockColor.mul(rockTone), slope),soil,within);
  const film = mix(edge.mul(.695),float(1).sub(smoothstep(.025,.472,mudLine)).mul(.493),bank);
  const water = rain.mul(smoothstep(.15, .8, variation)).max(film);
  const tilted = vec2(field.xy.y, field.xy.x.negate());
  const cover = grass.mul(float(1).sub(silt));
  const rough = mix(mix(grit.roughness,field.roughness,cover),rockRoughness,slope);
  const stoneN = mix(horizontalGradient(cap.xy),wallGradient,steep);
  const lands = mix(horizontalGradient(mix(grit.xy,tilted,cover)),stoneN,slope);
  const grain = mix(lands.mul(mix(1.13,.34,aerial)),horizontalGradient(mix(grit.xy,brick.xy,paved)),within);
  // Use the sky and weather already driving the river below. Additional
  // aerial perspective belongs to the far slopes, never to nearby paving.
  const fringe=smoothstep(1776,2460,abs(wp.x).max(abs(wp.z)));
  const veil=fringe.mul(smoothstep(307,3260,distance).mul(.324)
    .add(smoothstep(2150,4780,distance).mul(.243)));
  const treeLine=smoothstep(8,134,wp.y).mul(aerial).mul(fringe);
  const upland=mix(base,base.mul(vec3(.713,.817,.986)),treeLine);
  mat.postDiffuseColorNode = () => wet(sky?upland.mul(float(1).sub(veil)):upland,water);
  if(sky)mat.emissiveNode=mix(sky.uFogColor,sky.uSkyHorizon,.235).mul(veil).mul(vec3(.815,.879,.964));
  mat.normalNode = surfaceNormal(grain.mul(1.15));
  mat.roughnessNode = surfaceRoughness(mix(rough,mix(grit.roughness,brick.roughness,paved),within).sub(.11),water);
  return mat;
}

// Local-scale grit with much slower bands of trampled and rain-darkened soil.
// Re-project in world space after distant buildings are merged into a tile.
export function packedCourtyard() {
  const fine = scan('grass_path_3', top.div(2.6));
  const worn = scan('grass_path_3', vec2(top.y, top.x.negate()).div(4.65));
  const dry = tslNoise2(top.mul(.065)).mul(.65).add(tslNoise2(top.mul(.39)).mul(.35));
  const flow = smoothstep(.26, .71, tslNoise2(top.mul(.226)));
  const soil = mix(fine.albedo, worn.albedo, flow);
  const tone = dot(soil, vec3(.31,.58,.11));
  const grain = mix(soil, vec3(tone), .52);
  const mat = new SongStandardNodeMaterial();
  mat.snowProfile = 'street';
  const water = rain.mul(smoothstep(.06, .8, float(1).sub(dry)));
  const color = grain.mul(mix(vec3(.91,.79,.64),vec3(1.63,1.32,.98),dry));
  mat.name = 'trampled-clay';
  mat.colorNode = wet(color, water);
  const grad = mix(fine.xy, vec2(worn.xy.y.negate(),worn.xy.x), flow);
  mat.normalNode = surfaceNormal(horizontalGradient(grad).mul(.85));
  mat.roughnessNode = surfaceRoughness(mix(fine.roughness,worn.roughness,flow),water);
  return mat;
}

export function courtSlabs() {
  const cobbles = project('cobblestone_floor_03', 3.56, 2.2, .83);
  const tone = mix(vec3(.82, .8, .72), vec3(1.36, 1.32, 1.24), tslNoise2(top.mul(.29)));
  return finish('court-flagstones',cobbles,cobbles.albedo.mul(tone),.92);
}

// Water darkens the lower courses all day. Foot traffic wears the cap
// smooth, while the wider towpath collects grit in the low joints.
export function revetmentSurfaces() {
  const slope = project('japanese_stone_wall', 4.13, 2.647, .91);
  const flags = project('japanese_stone_wall', 3.564, 2.397, .63);
  const granite = project('cobblestone_floor_03', 5.311, 2.898, .85);
  const grit = scan('grass_path_3', top.div(2.986));
  const patch = tslNoise2(top.mul(.312)).mul(.658).add(tslNoise2(top.mul(1.24)).mul(.342));
  const tone = mix(vec3(.58,.66,.677), vec3(1.117,1.084,.929), patch);
  const strip = select(abs(normalWorldGeometry.x).greaterThan(.62), wp.z, wp.x);
  const tide = tslNoise2(vec2(strip.mul(2.788),wp.y.mul(1.21)));
  const veil = tslNoise2(vec2(strip.mul(.724),wp.y.mul(.263)));
  const wetLine = tide.mul(.124).add(veil.mul(.279)).add(.134);
  const splash = float(1).sub(smoothstep(wetLine,wetLine.add(.813),wp.y));
  const stain = mix(vec3(1),vec3(.436,.547,.344),splash.mul(.84).add(.06));
  const face = slope.albedo.mul(tone).mul(stain).mul(mix(.69,1.08,tide.mul(.42).add(veil.mul(.58))));
  const masonry = finish('bian-river-masonry',slope,face,.56);
  masonry.roughnessNode = surfaceRoughness(slope.roughness.sub(.116),rain.max(splash));
  const topStone = flags.albedo.mul(tone).mul(vec3(1.19,1.158,1.074)).mul(grit.albedo.g.mul(.846).add(.898));
  const coping = finish('bian-river-coping',flags,topStone,.88);
  const silt = smoothstep(.358,.819,patch.add(grit.albedo.g).sub(granite.albedo.g.mul(.885)));
  const base = mix(granite.albedo.mul(vec3(1.041,1.117,1.158)),grit.albedo,silt.mul(.48));
  const path = finish('bian-river-towpath',granite,base.mul(tone).mul(1.11),.85);
  return { masonry, coping, path };
}

// Projection keeps plaster, beams and base courses in metres even though
// the original ward prototypes contain boxes with normalised UVs.
function project(id, width, height, strength) {
  const n = abs(normalWorldGeometry);
  const alongZ = n.x.greaterThan(n.z);
  const isFloor = n.y.greaterThan(.69);
  const side = vec2(select(alongZ, wp.z, wp.x), wp.y);
  const uv = select(isFloor, top, side).div(vec2(width, height));
  const { albedo, xy, roughness } = scan(id, uv);
  const face = select(alongZ, vec3(0, xy.y, xy.x), vec3(xy, 0));
  return { albedo, roughness, normal: surfaceNormal(select(isFloor, horizontalGradient(xy), face).mul(strength)) };
}

// Window paper is recessed behind physical wooden stiles. Fade the fine
// lattice when projected bars approach a pixel, leaving the frame intact.
export function wardJoineryMaterial(night){
  const mat=new SongStandardNodeMaterial({side:DoubleSide,vertexColors:true});
  mat.sharedSurface=night?.groupNode?.shared===true;
  mat.snowProfile = 'roof';
  mat.name='ward-oiled-timber-and-paper';
  const oak=project('wood_planks_dirt',2.342,2.077,.443);
  const grain=clamp(dot(oak.albedo,vec3(1.29,1.83,1.51)).add(.512),.55,1.352);
  const t=uv(),u=t.x,v=t.y;
  const wood=tslNoise2(wp.xz.mul(1.74).add(wp.y.mul(.951))).mul(.23).add(.887);
  const panel=smoothstep(-.1,0,v);
  const edge=abs(v.sub(.5));
  const sheet=tslNoise2(wp.xz.mul(4.36).add(wp.y.mul(4.51))).mul(.19).add(.839);
  const lip=float(1).sub(smoothstep(.335,.502,edge).mul(.43));
  const one=float(1);
  const line=(p,thickness)=>{
    const r=abs(fract(p.add(.5)).sub(.5));
    const aa=clamp(fwidth(p).mul(.406),.006,.231);
    const coverage=one.sub(smoothstep(float(thickness).sub(aa),float(thickness).add(aa),r));
    return mix(coverage,thickness*2,smoothstep(.157,.63,fwidth(p)));
  };
  const staves=line(u,.072);
  const rails=line(v.mul(4),.044);
  const upper=smoothstep(.742,.756,v);
  const diamond=one.sub(line(u.mul(.5).add(v.mul(4)),.053))
    .mul(one.sub(line(u.mul(.5).sub(v.mul(4)),.053)));
  const opening=one.sub(staves).mul(one.sub(rails)).mul(mix(1,diamond,upper)).mul(panel);
  const water=rain.mul(.298);
  const lacquer=grain.mul(wood).mul(one.sub(water.mul(.43)));
  const paper=sheet.mul(lip);
  const bars=vec3(.059,.033,.016).mul(lacquer);
  mat.postDiffuseColorNode=()=>mix(diffuseColor.rgb.mul(lacquer),
    mix(bars,diffuseColor.rgb.mul(paper),opening),panel);
  const room=clamp(vertexColor().r.sub(.095).mul(1.475),.008,1);
  const tone=mix(vec3(.901,.329,.078),vec3(1,.584,.221),room);
  const emission=room.mul(paper).mul(opening).mul(1.238);
  mat.emissiveNode=tone.mul(emission).mul(night);
  mat.normalNode=mix(oak.normal,normalWorldGeometry,opening).normalize();
  mat.roughnessNode=surfaceRoughness(mix(oak.roughness.sub(.102),.87,opening),water);
  return mat;
}

function finish(name, data, color, exposed = .48) {
  const mat = new SongStandardNodeMaterial();
  mat.snowProfile = 'street';
  mat.name = name;
  mat.sharedSurface = true;
  const water = rain.mul(exposed);
  mat.colorNode = wet(color, water);
  mat.normalNode = data.normal;
  mat.roughnessNode = surfaceRoughness(data.roughness, water);
  return mat;
}

// A split piece of stone has no miniature mortar courses. Preserve the
// sculpted colour of each block and project the same grain on its riser.
export function dressQuarryStone(mat) {
  mat.snowProfile = 'street';
  mat.sharedSurface = true;
  const rock=project('marble_cliff_06',1.51,1.19,.57);
  const dust=project('grass_path_3',.861,.862,.27);
  const vein=dot(rock.albedo,vec3(.77,.97,.69));
  const fleck=dot(dust.albedo,vec3(.81,1.18,.76));
  const patina=tslNoise2(wp.xz.mul(.76).add(wp.y.mul(.81)));
  const mineral=clamp(vein.mul(.63).add(fleck.mul(.77)).add(.36),.51,1.37);
  mat.map=mat.bumpMap=null;
  mat.colorNode=mineral.mul(mix(vec3(.83,.94,1.02),vec3(1.016,1.015,.98),patina));
  if(!mat.vertexColors)mat.colorNode=mat.colorNode.mul(vec3(.221,.218,.178));
  const damp=rain.mul(.57).mul(smoothstep(.03,.67,patina));
  mat.colorNode=wet(mat.colorNode,damp);
  mat.roughnessNode=surfaceRoughness(rock.roughness.add(.071),damp);
  mat.normalNode=mix(rock.normal,dust.normal,.31).normalize();
  return mat;
}

// Wall pigments, split beams and tied reeds retain the original palette.
// Boards and chalk follow world metres after batching. The thatcher's UVs
// instead follow every sloping course, including hip and shed ends.
export function ageVillageSurfaces(mats) {
  for (const key of ['roof','slate','thatch','thatchDark']) {
    if (mats[key]) mats[key].snowProfile='roof';
  }
  const chalk=project('worn_mossy_plasterwall',2.72,2.49,.68);
  const timber=project('wood_planks_dirt',1.66,2.42,.49);
  const roof=scan('thatch_roof_angled',uv().mul(vec2(.972,.86)));
  const grain=dot(timber.albedo,vec3(2.54,2.96,1.79));
  const patches=tslNoise2(wp.xz.mul(.43).add(wp.y.mul(.57)));
  const split=clamp(grain.mul(.87).add(.23),.41,1.65);
  const stains=clamp(dot(chalk.albedo,vec3(1.17,1.72,.92)),.24,1.34);
  function stain(mat,pattern,bump,r,exposure) {
    if(!mat?.isSongStandardNodeMaterial)return;
    mat.map=mat.bumpMap=null;
    mat.sharedSurface=true;
    const damp=rain.mul(exposure);
    mat.postDiffuseColorNode=()=>wet(diffuseColor.rgb.mul(pattern),damp);
    mat.normalNode=bump;
    mat.roughnessNode=surfaceRoughness(r,damp);
  }
  for(const key of ['wall','mudWall','wattleWall']){
    const plaster=key==='wall';
    const foot=float(1).sub(smoothstep(.027,patches.mul(.18).add(.176),uv().y));
    const drip=smoothstep(.82,.995,uv().y).mul(.38);
    const age=clamp(foot.add(drip),0,1);
    const flake=mix(plaster?.846:.76,stains,age.mul(.49).add(plaster?.13:.228));
    const pigment=flake.mul(mix(.92,1.057,patches)).mul(float(1).sub(foot.mul(.26)));
    stain(mats[key],pigment,chalk.normal,chalk.roughness,.28);
  }
  for(const key of ['wood','woodLight','timber','darkWood']){
    const faded=mix(vec3(.91,.84,.82),vec3(1.146,1.19,1.18),patches);
    const tone=key==='darkWood'?split.mul(.76):split;
    stain(mats[key],faded.mul(tone),timber.normal,timber.roughness,.31);
  }
  for(const key of ['roof','slate']){
    const mat=mats[key];
    if(!mat?.isSongStandardNodeMaterial)continue;
    const ash=mix(vec3(.839,.865,.916),vec3(1.13,1.12,1.054),patches);
    mat.sharedSurface=true;
    const pool=rain.mul(.96);
    mat.postDiffuseColorNode=()=>wet(diffuseColor.rgb.mul(ash),pool);
    mat.roughnessNode=surfaceRoughness(patches.mul(.224).add(.593),pool);
  }
  const stalks=clamp(dot(roof.albedo,vec3(5.23,4.18,2.14)).add(.12),.19,1.39);
  const reeds=stalks.mul(mix(vec3(.78,.839,.795),vec3(1.159,1.127,1.04),patches));
  const comb=normalMap(vec3(roof.xy.mul(.5).add(.5),1),vec2(.89));
  for(const key of ['thatch','thatchDark'])stain(mats[key],reeds,comb,roof.roughness,.87);
}

// The weave stays attached to the moving awning, including on the rolling
// barges. Mipped fibre normals soften at a distance instead of shimmering.
export function wovenHemp() {
  const mat=new SongStandardNodeMaterial({roughness:.89,side:DoubleSide,vertexColors:true});
  mat.name='bian-woven-hemp';
  const n=abs(normalWorldGeometry),p=positionGeometry;
  const side=n.x.greaterThan(n.z),flat=n.y.greaterThan(.643);
  const vertical=vec2(select(side,p.z,p.x),p.y);
  const coord=select(flat,vec2(p.x,p.z.negate()),vertical);
  const data=scan('hessian_380',coord.div(.638));
  const yarn=dot(data.albedo,vec3(.824,1.471,1.753));
  const streaks=tslNoise2(coord.mul(vec2(5.643,1.28)));
  const wash=tslNoise2(coord.mul(2.473)).mul(.198).add(streaks.mul(.248)).add(.749);
  mat.colorNode=wet(vec3(clamp(yarn,.449,1.448).mul(wash)),rain.mul(.779));
  const f=select(side,vec3(0,data.xy.y,data.xy.x),vec3(data.xy,0));
  mat.normalNode=surfaceNormal(select(flat,horizontalGradient(data.xy),f).mul(.832));
  mat.roughnessNode=surfaceRoughness(data.roughness.add(.156),rain.mul(.317));
  return mat;
}

// Local market geometry tags joinery, unglazed wares and glazed porcelain
// with a constant U per part. This keeps a shared draw without imprinting
// large stone or timber cracks across a small cup, fruit or dumpling.
export function marketFinishes(){
  const mat=new SongStandardNodeMaterial({side:DoubleSide,vertexColors:true});
  mat.name='market-oiled-wood-and-glaze';
  const oak=project('wood_planks_dirt',1.311,1.427,.291);
  const tag=uv().x,plain=smoothstep(.25,.75,tag),glaze=smoothstep(1.25,1.75,tag);
  const smooth=tslNoise2(wp.xz.mul(79.715).add(wp.y.mul(63.71))).mul(.121).add(.944);
  const dye=clamp(dot(oak.albedo,vec3(1.724,2.168,1.472)).add(.427),.62,1.319);
  mat.colorNode=vec3(mix(dye,smooth,plain));
  mat.normalNode=mix(oak.normal,normalWorldGeometry,plain).normalize();
  const rough=mix(oak.roughness.mul(.68).add(.114),mix(.663,.216,glaze),plain);
  mat.roughnessNode=surfaceRoughness(rough,rain.mul(.165));
  return mat;
}
// UVs run with the grain of each plank, in its own frame. Axle tracks
// are worn smooth by passing narrow wheels and turn darker in the rain.
export function oakBridgeDeck() {
  const mat=new SongStandardNodeMaterial({roughness:.82,vertexColors:true});
  mat.snowProfile = 'street';
  mat.name='weathered-cross-planks';
  mat.userData.isSongRoad=true;
  const boards=scan('wood_planks_dirt',uv());
  const across=positionGeometry.z;
  const meander=tslNoise2(vec2(positionGeometry.x.mul(.49),across.mul(.34))).sub(.5).mul(.19);
  const wheel=abs(abs(abs(across.add(meander)).sub(1.48)).sub(.96));
  const tracks=float(1).sub(smoothstep(.034,.297,wheel));
  const dust=tslNoise2(wp.xz.mul(.8));
  const water=rain.mul(.42).mul(tracks.add(.95));
  const grain=clamp(dot(boards.albedo,vec3(2.48,2.99,1.88)),.32,1.61);
  const tint=mix(vec3(1.17,1.032,.89),vec3(.87,.966,1.036),dust);
  mat.colorNode=wet(tint.mul(grain.mul(.73).add(.28)).mul(float(1).sub(tracks.mul(.21))),water);
  mat.normalNode=surfaceNormal(horizontalGradient(boards.xy).mul(.78));
  mat.roughnessNode=surfaceRoughness(boards.roughness.sub(tracks.mul(.183)),water);
  return mat;
}


export function weatheredJoinery() {
  const mat=new SongStandardNodeMaterial({roughness:.82,side:DoubleSide,vertexColors:true});
  mat.name='carved-door-timber';
  mat.sharedSurface=true;
  const oak=project('wood_planks_dirt',1.511,2.261,.49);
  const grain=dot(oak.albedo,vec3(2.68,2.49,2.13));
  mat.colorNode=vec3(clamp(grain.mul(.78).add(.346),.53,1.37));
  mat.normalNode=oak.normal;
  mat.roughnessNode=surfaceRoughness(oak.roughness,rain.mul(.28));
  return mat;
}

export function createWardFinishes() {
  const stone = project('japanese_stone_wall', 3.15, 2.55, .76);
  const paving = project('cobblestone_floor_03', 3.85, 2.2, .82);
  const lime = project('worn_mossy_plasterwall', 3.85, 3.2, .47);
  const timber = project('wood_planks_dirt', 1.95, 2.6, .63);
  const straw = project('thatch_roof_angled', 2.2, 2.35, .94);
  const packed = project('grass_path_3', 2.1, 2.38, .8);
  const age = tslNoise2(wp.xz.mul(.48));
  const rise = positionGeometry.y;
  const dry = smoothstep(.19, age.mul(.75).add(.9), rise);
  const foot = mix(.52, 1, smoothstep(.16, .86, rise));
  const plaster = mix(lime.albedo.mul(vec3(1.45,1.39,1.2)), vec3(.59,.54,.417), dry.mul(.71))
    .mul(mix(.76, 1.03, age)).mul(foot);
  // Suppress coarse, extremely dark seams on faces at normal play distance.
  const grain = clamp(dot(timber.albedo, vec3(3.4, 2.8, 1.8)), .38, 1.48);
  const board = timber.albedo.mul(vec3(.37,.35,.24)).add(vec3(.034,.011,.006).mul(grain));
  const weather = mix(vec3(.75,.79,.78), vec3(1.14,1.08,.92), age);
  const slab = finish('ward-paving', paving, paving.albedo.mul(weather).mul(1.23), .85);
  const thatch = finish('reed-thatch', straw, straw.albedo.mul(vec3(3.26,2.18,1.06)), .84);
  thatch.side = DoubleSide;
  return {
    slab, thatch,
    alleyStone: finish('ward-grey-bricks', stone, stone.albedo.mul(weather).mul(foot)),
    mortar: finish('ward-limewash', lime, plaster),
    earth: finish('ward-earth', packed, packed.albedo.mul(vec3(1.22,1.08,.84)), .73),
    oak: finish('ward-aged-boards', timber, board.mul(foot), .24),
    yellowMud: finish('ward-ochre', lime, plaster.mul(vec3(.61,.5,.38))),
  };
}
