import {fall,shed,leafColour,lotus} from './seasonal-foliage.js';
import * as THREE from 'three/webgpu';
import {
  Fn,
  float,
  vec2,
  vec3,
  vec4,
  uniform,
  attribute,
  uv,
  positionGeometry,
  positionLocal,
  positionWorld,
  texture,
  normalWorldGeometry,
  normalViewGeometry,
  positionViewDirection,
  cameraPosition,
  diffuseColor,
  sin,
  cos,
  atan,
  abs,
  exp,
  pow,
  min,
  max,
  floor,
  fract,
  clamp,
  mix,
  step,
  smoothstep,
  select,
  dot,
  length,
  normalize,
} from 'three/tsl';
import { GLOBAL_WIND_UNIFORMS } from '../wind-field.js';
import { rockReliefTexture } from '../world/rock-relief.js';
import { horizontalGradient, scan, surfaceNormal, surfaceRoughness } from './surface-maps.js';
import { SongStandardNodeMaterial, tslHash21, tslNoise2, tslEuclidMod } from './material-base.js';
import { reflectedSky, surfaceWake } from './field-reflection.js';
import {visibleShoot} from './canopy-sight.js';

// ============================================================================
// Three.js r188dev Native TSL Shaders:
// - Northern Song Mineral Mountains & Earth (青绿山水五层矿物设色 + 披麻/斧劈皴 + 山腰烟岚)
// - 3 Authentic Song Roads (flagstone / gravel / dirt)
// - Mirror Rice Paddies & Irrigation Canals
// - Global Wind Foliage, Painted Meadows, Waterfront Reeds/Lotus/Weeds, Boat Sails
// ============================================================================

export const SONG_MOUNTAIN_LIGHT_UNIFORMS = {
  uNightFactor: uniform(0.0),
  uMistColor: uniform(new THREE.Color(0.74, 0.72, 0.59)),
  uSunDir: uniform(new THREE.Vector3(-0.66, 0.62, 0.43).normalize()),
  uFogColor: uniform(new THREE.Color(0xdcd3b6)),
  uFogNear: uniform(420.0),
  uFogFar: uniform(3500.0),
};

export const SONG_TERRAIN_TIME_UNIFORM = uniform(0.0);

/**
 * Applies Northern Song mineral pigment & mountain mist shading via native TSL nodes.
 * Mutates a `SongStandardNodeMaterial` in-place, or upgrades a plain `MeshStandardMaterial`
 * into a `SongStandardNodeMaterial` and returns it.
 */
export function applySongMountainTSL(material, { timeUniform = null, isEarth = false, wellSkirt = false, orchard = null } = {}) {
  const target = material?.isSongStandardNodeMaterial
    ? material
    : new SongStandardNodeMaterial({
        color: material?.color ? material.color.clone() : new THREE.Color(0xffffff),
        vertexColors: material?.vertexColors ?? true,
        roughness: material?.roughness ?? 0.92,
        metalness: material?.metalness ?? 0.02,
        flatShading: material?.flatShading ?? false,
        side: material?.side ?? THREE.FrontSide,
      });

  target.snowProfile = isEarth ? 'earth' : 'rock';
  const uSongTime = timeUniform?.isNode ? timeUniform : SONG_TERRAIN_TIME_UNIFORM;
  const uNightFactor = SONG_MOUNTAIN_LIGHT_UNIFORMS.uNightFactor;
  const uMistColor = SONG_MOUNTAIN_LIGHT_UNIFORMS.uMistColor;
  const uSunDir = SONG_MOUNTAIN_LIGHT_UNIFORMS.uSunDir;
  const uFogColor = SONG_MOUNTAIN_LIGHT_UNIFORMS.uFogColor;

  const relief = rockReliefTexture();
  // Reuse the rock texture's fourth channel. A bilinear fetch replaces four
  // sine hashes at each octave. The mip chain filters high frequencies in flight.
  const terrainNoise = p => {
    const f = fract(p);
    const weight = f.mul(f).mul(float(3).sub(f.mul(2)));
    return texture(relief, floor(p).add(weight).add(.5).div(relief.image.width)).a;
  };
  if (isEarth) {
    // A few metres per patch preserve individual straw and grit by the
    // traveller's feet. The mask is in world metres and crosses tile seams.
    const soilUV = vec2(positionWorld.x, positionWorld.z.negate());
    const grass = scan('grass_ground', soilUV.div(3.15));
    const gravel = scan('grass_path_3', soilUV.div(2.1));
    const grade = float(1).sub(normalWorldGeometry.y);
    const field = terrainNoise(soilUV.mul(.15)).mul(.57)
      .add(terrainNoise(soilUV.mul(.37).add(vec2(4, 8))).mul(.29))
      .add(terrainNoise(soilUV.mul(2.7)).mul(.14));
    const waterline = float(1).sub(smoothstep(.14, 1.12, positionWorld.y.add(field.mul(.42))));
    const natural = max(waterline, smoothstep(.49, .725, field.add(grade.mul(.48))
      .add(gravel.albedo.r.sub(.18).mul(.44))));
    // Match the unmodified earth shader exactly at the edge of the apron.
    const worn=wellSkirt?smoothstep(.16,.794,attribute('wear','float').add(field.sub(.5).mul(.45))):null;
    const soilMix=wellSkirt?max(natural,worn):natural;
    const groundXY = mix(grass.xy, gravel.xy, soilMix);
    target.normalNode = surfaceNormal(horizontalGradient(groundXY).mul(1.66));
    target.roughnessNode = surfaceRoughness(mix(grass.roughness, gravel.roughness, soilMix), waterline.mul(.68));
    target.postDiffuseColorNode = Fn(() => {
      const wp = positionWorld;
      const h = wp.y;
      const viewDist = length(cameraPosition.sub(wp));
      const macro = terrainNoise(wp.xz.mul(.021)).mul(.66)
        .add(terrainNoise(wp.xz.mul(.072)).mul(.34));
      const tuftCloud = field;
      const farSoftness = smoothstep(12, 74, viewDist);
      // Trampled foreground shows soil and individual grass. Bring the
      // malachite in gradually on high ground and distant wooded meadows.
      const grassLight = grass.albedo.g.mul(7.39).add(.096);
      const meadow = mix(vec3(.064,.091,.027), vec3(.194,.233,.081),
        smoothstep(.21,.78,macro.mul(.59).add(field.mul(.41))));
      const alpine = smoothstep(8.6,22,h).mul(.43).add(farSoftness.mul(.151));
      const grassPigment = mix(meadow,vec3(.052,.168,.092),alpine)
        .mul(grassLight).mul(.68).add(grass.albedo.mul(vec3(.891,1.031,.66))).toVar();

      // World flower sea washes synced with painted-meadows.js
      const speciesField = terrainNoise(wp.xz.mul(0.017).add(vec2(11.3, -7.1)));
      const patchDensity = terrainNoise(wp.xz.mul(0.031).add(vec2(-4.2, 15.8)));
      const seaA = float(1.0).sub(smoothstep(0.45, 1.08, length(wp.xz.sub(vec2(-112.0, 886.0)).div(vec2(158.0, 112.0)))));
      const seaB = float(1.0).sub(smoothstep(0.45, 1.08, length(wp.xz.sub(vec2(425.0, 945.0)).div(vec2(132.0, 96.0)))));
      const seaC = float(1.0).sub(smoothstep(0.45, 1.08, length(wp.xz.sub(vec2(2820.0, 945.0)).div(vec2(145.0, 102.0)))));
      const grandSeaMask = max(seaA, max(seaB, seaC));

      const softBloomCluster = terrainNoise(wp.xz.mul(0.11).add(vec2(-9.4, 6.2))).mul(0.62).add(tuftCloud.mul(0.38));
      const flowerPresence = max(smoothstep(0.44, 0.76, patchDensity), grandSeaMask.mul(0.95));
      const flowerSpeck = smoothstep(float(0.46).sub(grandSeaMask.mul(0.22)), float(0.80).sub(grandSeaMask.mul(0.14)), softBloomCluster)
        .mul(flowerPresence)
        .mul(smoothstep(0.82, 2.3, h))
        .mul(float(1.0).sub(smoothstep(0.28, 0.50, grade)));

      const gambogeDab = vec3(0.50, 0.37, 0.12);
      const clamWhiteDab = vec3(0.47, 0.45, 0.36);
      const indigoDab = vec3(0.14, 0.28, 0.35);
      const rougeDab = vec3(0.44, 0.19, 0.16);
      const flowerTint = select(
        speciesField.lessThan(0.30),
        gambogeDab,
        select(speciesField.lessThan(0.62), clamWhiteDab, select(speciesField.lessThan(0.86), indigoDab, rougeDab)),
      );
      const washStrength = mix(.018, .19, farSoftness).add(grandSeaMask.mul(.195).mul(farSoftness));
      const meadowTint = leafColour(grassPigment, .69);
      grassPigment.assign(mix(meadowTint, flowerTint, flowerSpeck.mul(washStrength).mul(shed.oneMinus())));
      const silt = gravel.albedo.mul(vec3(1.176,1.128,.984))
        .mul(mix(.58, 1.38, smoothstep(.12, 1.16, h)));
      const loam = mix(grassPigment, silt, soilMix)
        .mul(mix(.68, 1.18, smoothstep(.02, .93, field)));
      const haze = smoothstep(325, 1930, viewDist).mul(.41).mul(mix(1, .29, uNightFactor));
      const footpath=wellSkirt?mix(loam,gravel.albedo.mul(vec3(1.154,1.026,.839)),worn.mul(.72)):loam;
      return mix(footpath, mix(uMistColor, uFogColor, .52), haze);
    });
  } else {
    // Keep one continuous bedding coordinate across faces. The broad
    // mineral wash survives the mip transition to distant ridges.
    const wp = positionWorld;
    const n = normalWorldGeometry;
    const h = max(0, wp.y);
    const viewDist = length(cameraPosition.sub(wp));
    const terrainUV = wp.xz.add(h.mul(vec2(.39, -.18)));
    const basin = terrainNoise(terrainUV.mul(.0067));
    const spurs = terrainNoise(terrainUV.mul(.038));
    const grain = terrainNoise(terrainUV.mul(.186));
    const twist = spurs.sub(.5).mul(3.8).add(grain.sub(.5).mul(.55));
    const bedding = wp.y.add(wp.x.mul(.085)).sub(wp.z.mul(.14)).add(twist);
    const front = scan('marble_cliff_06', vec2(wp.x.add(twist), bedding).div(vec2(21, 36)));
    const side = scan('marble_cliff_06', vec2(wp.z.sub(twist), bedding).div(vec2(24, 33)));
    const escarpment = smoothstep(.28, .83, abs(n.x).div(max(.01, abs(n.x).add(abs(n.z)))));
    const ledge = scan('aerial_rocks_02', vec2(wp.x,wp.z.negate()).add(vec2(twist,basin.mul(5))).div(33));
    const rock = mix(front.albedo, side.albedo, escarpment);
    const slope = float(1).sub(n.y);
    const shelf = smoothstep(.16, .49, slope.add(spurs.sub(.5).mul(.37))
      .add(grain.sub(.5).mul(.12)).add(rock.g.sub(.17).mul(.21)));
    const coast = float(1).sub(smoothstep(.46, 3.25, wp.y.add(spurs.mul(1.5))));
    const cliff = shelf.mul(float(1).sub(coast));
    const reliefXY = mix(vec3(front.xy, 0), vec3(0, side.xy.y, side.xy.x), escarpment);
    const far = smoothstep(62, 560, viewDist);
    // On the orchard island small-scale grass and grit share the mountain
    // slope mask. There is no second surface or visible seam at a cliff foot.
    const turf = orchard ? scan('grass_ground', vec2(wp.x, wp.z.negate()).div(3.15)) : null;
    const path = orchard ? scan('grass_path_3', vec2(wp.x, wp.z.negate()).div(2.87)) : null;
    const cover = orchard ? texture(orchard.map, wp.xz.sub(orchard.origin).div(orchard.size)) : null;
    const meadow = orchard ? float(1).sub(smoothstep(.061, .312, slope.add(grain.sub(.5).mul(.11))))
      .mul(float(1).sub(coast)) : null;
    const tread = orchard ? smoothstep(.145, .733, cover.r.add(grain.sub(.5).mul(.33))
      .add(path.albedo.g.sub(turf.albedo.g).mul(1.14)).sub(.058)) : null;
    const ground = orchard ? mix(mix(ledge.xy, turf.xy, meadow), path.xy, tread) : ledge.xy;
    const roughness = orchard ? mix(mix(ledge.roughness, turf.roughness, meadow), path.roughness, tread) : ledge.roughness;
    const delta = mix(horizontalGradient(ground).mul(orchard ? 1.39 : .93), reliefXY.mul(1.07), cliff);
    target.normalNode = surfaceNormal(delta.mul(mix(1,.36,far)));
    target.roughnessNode = surfaceRoughness(mix(roughness,
      mix(front.roughness, side.roughness, escarpment), cliff), coast.mul(.41));

    target.postDiffuseColorNode = Fn(() => {
      const wash = basin.mul(.482).add(spurs.mul(.348)).add(grain.mul(.17));
      // A summit's local height sets the hue. Gentle slopes retain turf and
      // soil even if they belong to a short, blue-capped foothill.
      const pigment = attribute('color','vec3');
      const cap = smoothstep(.022,.201,pigment.b.sub(pigment.g.mul(.781))
        .add(spurs.sub(.5).mul(.096)));
      const shoulder = smoothstep(.094,.271,pigment.g.sub(pigment.r.mul(.48)));
      const exposed = smoothstep(8,54,h.add(basin.sub(.5).mul(21)).add(spurs.mul(7)));
      const shelfRock = mix(vec3(.214,.151,.092),vec3(.093,.227,.175),shoulder);
      const strata = mix(shelfRock,vec3(.037,.14,.268),cap.mul(.28).add(cap.mul(exposed).mul(.72)));
      const slate = mix(strata,pigment,exposed.mul(.318).add(.303));
      const quartz = smoothstep(.296,.657,rock.g.add(grain.mul(.223)).add(basin.mul(.108)));
      const stone = mix(slate,vec3(.327,.324,.266),quartz.mul(.396));
      const lightness = smoothstep(.018,.386,rock.g);
      const bedrock = stone.mul(mix(.633,1.486,lightness));
      const grass = mix(vec3(.023,.087,.05),vec3(.166,.289,.119),smoothstep(.162,.873,wash));
      const alpine = mix(grass,pigment,shoulder.mul(.206).add(cap.mul(.328)).mul(exposed));
      const moss = mix(alpine,vec3(.202,.172,.102),smoothstep(.068,.154,ledge.albedo.b).mul(.242));
      const gravel = mix(.711,1.311,smoothstep(.024,.218,ledge.albedo.g));
      const bank = mix(moss,vec3(.286,.195,.093),coast).mul(gravel);
      const rockCover = max(cliff,cap.mul(.61).mul(exposed));
      const floorColour = orchard ? mix(bank, turf.albedo.mul(vec3(.91, 1.07, .74))
        .add(mix(vec3(.111,.132,.055),vec3(.046,.134,.078),spurs)
          .mul(turf.albedo.g.mul(5.26).add(.106))), meadow) : bank;
      const face = mix(leafColour(floorColour, .68), bedrock, rockCover);
      const surface = orchard ? mix(face.mul(float(1).sub(cover.b.mul(.327))),
        path.albedo.mul(vec3(1.287, 1.154, .946)), tread) : face;
      const colour = surface.mul(wash.mul(.654).add(.671)).mul(attribute('ridgeLight','float'));
      const aerial = smoothstep(170,1240,viewDist).mul(exp(h.div(-57)).mul(.136).add(.049));
      return mix(colour,vec3(.241,.387,.4),aerial);
    });

    // Sunlit Jinbi gold ridge accent + drifting mountain waist cloud & water-edge morning mist!
    target.emissiveNode = Fn(() => {
      const nW = normalize(normalWorldGeometry);
      const wp = positionWorld;
      const viewDist = length(cameraPosition.sub(wp));
      const sunFace = max(dot(nW, normalize(uSunDir)), 0.0);
      const slope = float(1.0).sub(clamp(nW.y, 0.0, 1.0));
      const dayStrength = clamp(float(1.0).sub(uNightFactor), 0.0, 1.0);
      const goldMask = pow(sunFace, 2.4).mul(smoothstep(0.20, 0.48, slope)).mul(smoothstep(28.0, 130.0, wp.y)).mul(dayStrength);
      const goldGlow = vec3(.62, .44, .21).mul(goldMask).mul(.041);

      const drift = uSongTime.mul(0.012);
      const cloudWave = terrainNoise(wp.xz.mul(0.0022).add(vec2(drift, drift.mul(-0.4)))).mul(0.65)
        .add(terrainNoise(wp.xz.mul(0.0058).sub(vec2(drift.mul(0.7), 0.0))).mul(0.35));
      const waistCenter = float(48.0).add(cloudWave.mul(36.0));
      const waistArg = wp.y.sub(waistCenter).div(26.0);
      const waistBand = exp(waistArg.mul(waistArg).negate());
      const waterMist = exp(pow(max(0.0, wp.y.add(1.0)).div(15.0), 1.5).negate());
      const distMask = smoothstep(260.0, 1380.0, viewDist);
      // 远山三远层次烟岚：近山青翠明朗 -> 中山青灰烟腰 -> 远山柔和化入绢素远空
      const farDepthVeil = smoothstep(520.0, 2250.0, viewDist).mul(float(0.24).add(waterMist.mul(0.22)));
      const mistAmount = clamp(
        waistBand.mul(0.34).add(waterMist.mul(0.26)).mul(float(0.55).add(cloudWave.mul(0.75))).mul(distMask).add(farDepthVeil),
        0.0,
        0.52,
      ).mul(mix(1.0, 0.24, uNightFactor));
      const layeredMistTint = mix(uMistColor, uFogColor, smoothstep(817,2380,viewDist).mul(.727));
      const skyFill = vec3(.014,.027,.037).mul(dayStrength).mul(float(1).sub(sunFace))
        .mul(smoothstep(30,301,viewDist)).mul(.926);
      const fill = goldGlow.add(layeredMistTint.mul(mistAmount.mul(.633))).add(skyFill);
      return orchard ? fill.add(vec3(.173, .078, .024).mul(cover.g).mul(uNightFactor)
        .mul(turf.albedo.g.mul(2.85).add(.58))) : fill;
    })();
  }

  return target;
}

// The same joints continue across box/ribbon boundaries and large merged
// batches. Darker patches lie between traffic-polished stones after rain.
export function createCityFlagstoneMaterial() {
  const mat = new SongStandardNodeMaterial({ snowProfile:'street', metalness: 0 });
  mat.name = 'capital-worn-bluestone';
  mat.sharedSurface = true;
  const p = vec2(positionWorld.x, positionWorld.z.negate());
  const joint = scan('cobblestone_floor_03', p.div(vec2(5.2, 2.65)));
  const clay = tslNoise2(p.mul(vec2(.23, .36))).mul(.63)
    .add(tslNoise2(p.mul(.82)).mul(.37));
  const wear = smoothstep(.15, .88, clay);
  const pools = smoothstep(.24, .62, clay.add(joint.roughness.mul(.1)).sub(joint.albedo.g.mul(.52)));
  const water = GLOBAL_WIND_UNIFORMS.uRainIntensity.mul(pools.mul(.72).add(.28));
  const stone = joint.albedo.mul(mix(vec3(.83, .98, 1.08), vec3(1.46, 1.48, 1.37), wear));
  mat.colorNode = stone.mul(float(1).sub(water.mul(.47)));
  mat.roughnessNode = surfaceRoughness(joint.roughness.sub(wear.mul(.23)), water);
  mat.normalNode = surfaceNormal(horizontalGradient(joint.xy.mul(vec2(.62, .94)))
    .mul(float(1).sub(water.mul(.26))));
  return mat;
}

const SONG_ROAD_MAT_CACHE = new Map();
const WOODLAND_WIND_MAT_CACHE = new Map();
let SHARED_MIRROR_PADDY_MAT = null;
let SHARED_IRRIGATION_CANAL_MAT = null;

/**
 * Three Authentic Northern Song Road Materials (`flagstone`, `gravel`, `dirt`) in Native TSL
 */
export function createSongRoadTSLMaterial(kind = 'dirt') {
  if (SONG_ROAD_MAT_CACHE.has(kind)) return SONG_ROAD_MAT_CACHE.get(kind);
  const isFlagstone = kind === 'flagstone';
  const isGravel = kind === 'gravel';

  const mat = new SongStandardNodeMaterial({
    color: 0xffffff,
    roughness: isFlagstone ? 0.84 : 0.95,
    metalness: isFlagstone ? 0.03 : 0.0,
    side: THREE.DoubleSide,
    alphaTest: 0.45,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  mat.snowProfile = 'road';
  mat.userData.isSongRoad = true;
  mat.userData.roadKind = kind;
  mat.userData.noCastShadow = true;

  const grain = scan(isFlagstone?'cobblestone_floor_03':'grass_path_3',
    vec2(positionWorld.x,positionWorld.z.negate()).div(isFlagstone?3.4:isGravel?1.76:2.2));
  const rain=GLOBAL_WIND_UNIFORMS.uRainIntensity;
  mat.normalNode=surfaceNormal(horizontalGradient(grain.xy).mul(isFlagstone?.44:1.13));
  mat.roughnessNode=surfaceRoughness(grain.roughness.sub(.06),rain.mul(.87));

  const roadRgba = Fn(() => {
    const u = clamp(uv().x, 0.0, 1.0);
    const metersAlong = uv().y.mul(12.0);
    const edgeDist = min(u, float(1.0).sub(u));
    const wp = positionWorld.xz;
    const edgeWarp = tslNoise2(vec2(metersAlong.mul(0.85), u.mul(3.0)).add(wp.mul(0.35))).mul(0.65)
      .add(tslNoise2(wp.mul(1.35)).mul(0.35));

    if (isFlagstone) {
      const chipCut = float(0.018).add(edgeWarp.mul(0.028));
      const alpha = select(edgeDist.lessThan(chipCut), float(0.0), float(1.0));
      const isCurb = u.lessThan(0.105).or(u.greaterThan(0.895));
      const innerU = clamp(u.sub(0.105).div(0.79), 0.0, 0.999);
      const colIdx = select(isCurb, select(u.lessThan(0.5), float(-1.0), float(4.0)), floor(innerU.mul(4.0)));
      const colFrac = select(isCurb, select(u.lessThan(0.5), u.div(0.105), u.sub(0.895).div(0.105)), fract(innerU.mul(4.0)));

      const slabLen = select(isCurb, float(1.55), float(1.18));
      const rowShift = select(isCurb, float(0.35), tslEuclidMod(colIdx, float(2.0)).mul(0.52).add(tslHash21(vec2(colIdx, 7.0)).mul(0.18)));
      const alongCell = metersAlong.div(slabLen).add(rowShift);
      const rowIdx = floor(alongCell);
      const rowFrac = fract(alongCell);

      const slabSeed = tslHash21(vec2(colIdx.mul(13.0).add(3.0), rowIdx.mul(7.0).add(11.0)));
      const chisel = sin(metersAlong.mul(18.0).add(u.mul(24.0)).add(slabSeed.mul(6.28))).mul(0.5).add(0.5);
      const stoneCloud = tslNoise2(wp.mul(1.4).add(vec2(slabSeed.mul(5.0)))).mul(0.6).add(tslNoise2(wp.mul(4.8)).mul(0.4));

      const celadonLight = vec3(0.45, 0.48, 0.44);
      const celadonBase = vec3(0.35, 0.39, 0.37);
      const warmWeathered = vec3(0.41, 0.41, 0.36);
      const stoneCol = mix(celadonBase, celadonLight, slabSeed.mul(0.68).add(stoneCloud.mul(0.32))).toVar();
      stoneCol.assign(mix(stoneCol, warmWeathered, tslNoise2(wp.mul(0.28)).mul(0.42)));
      stoneCol.mulAssign(select(isCurb, float(0.92), float(1.0)));
      stoneCol.mulAssign(float(0.95).add(chisel.mul(0.08)));

      const cArg = u.sub(0.5).div(0.26);
      const centerPolish = exp(cArg.mul(cArg).negate());
      stoneCol.assign(mix(stoneCol, stoneCol.mul(vec3(1.07, 1.06, 1.03)), centerPolish.mul(0.45)));

      const seamU = min(colFrac, float(1.0).sub(colFrac));
      const seamV = min(rowFrac, float(1.0).sub(rowFrac));
      const jointBase = max(float(1.0).sub(smoothstep(0.018, 0.055, seamU)), float(1.0).sub(smoothstep(0.016, 0.048, seamV)));
      const curbJoint = float(1.0).sub(smoothstep(0.0, 0.022, abs(u.sub(0.105))))
        .add(float(1.0).sub(smoothstep(0.0, 0.022, abs(u.sub(0.895)))));
      const jointMask = clamp(jointBase.add(curbJoint), 0.0, 1.0);
      const mossAmt = float(1.0).sub(smoothstep(0.04, 0.26, edgeDist)).mul(0.72).add(tslNoise2(wp.mul(0.9)).mul(0.28));
      const mortarCol = mix(vec3(0.24, 0.25, 0.21), vec3(0.16, 0.24, 0.15), clamp(mossAmt, 0.0, 1.0));
      return vec4(mix(stoneCol, mortarCol, jointMask.mul(0.82)), alpha);
    }

    // Grit, paired wheel ruts and a broken grassy shoulder. Sample the
    // scan in metres so neighbouring road meshes meet without a UV jump.
    const dirtCut = edgeWarp.mul(.14).add(grain.albedo.r.mul(.105)).sub(.029);
    const alpha = smoothstep(dirtCut,dirtCut.add(.031),edgeDist);
    const wear = smoothstep(dirtCut,dirtCut.add(.14),edgeDist);
    const swerve=sin(metersAlong.mul(.66)).mul(.01).add(edgeWarp.sub(.5).mul(.04));
    const offset=abs(u.sub(.5).add(swerve)).sub(.203);
    const tracks=float(1).sub(smoothstep(.012,.069,abs(offset)));
    const pigment = isGravel ? vec3(1.25,1.53,2.11) : vec3(1.31,1.28,1.18);
    const tread=grain.albedo.mul(pigment).mul(mix(1,.67,tracks))
      .mul(mix(.67,1.31,tslNoise2(wp.mul(.46))));
    const verge = mix(vec3(.043,.081,.027),vec3(.176,.20,.06),edgeWarp);
    return vec4(mix(verge,tread,wear),alpha);
  })();

  const base = isFlagstone ? roadRgba.rgb.mul(grain.albedo.g.mul(2.24).add(.36)) : roadRgba.rgb;
  mat.colorNode = base.mul(float(1).sub(rain.mul(.41)));
  mat.opacityNode = roadRgba.a;
  SONG_ROAD_MAT_CACHE.set(kind, mat);
  return mat;
}

/**
 * Mirror Shallow Rice Paddy Material (TSL)
 */
export function createMirrorPaddyTSLMaterial(timeUniform = null, shoots = null) {
  const canCache = !timeUniform && !shoots;
  if (canCache && SHARED_MIRROR_PADDY_MAT) return SHARED_MIRROR_PADDY_MAT;
  const uTime = timeUniform?.isNode ? timeUniform : SONG_TERRAIN_TIME_UNIFORM;
  const mat = new SongStandardNodeMaterial({
    vertexColors: true, roughness: .226, metalness: 0, side: THREE.DoubleSide,
  });
  mat.name=shoots?'paddy-planted':'paddy-sky';
  mat.userData.noCastShadow=true;
  const wp=positionWorld.xz;
  const wind=GLOBAL_WIND_UNIFORMS.uWindStrength;
  const uneven=tslNoise2(wp.mul(.873)).mul(2.26);
  const breeze=sin(dot(wp,vec2(.513,.479)).sub(uTime.mul(1.91)).add(uneven));
  const glint=sin(dot(wp,vec2(12.71,-6.23)).sub(uTime.mul(2.932)).add(breeze).add(uneven));
  const cross=sin(dot(wp,vec2(6.27,17.22)).add(uTime.mul(2.7)).sub(sin(wp.y.mul(3.86))).sub(uneven));
  const gust=clamp(wind.mul(.019).add(.013),.013,.039);
  const contact=surfaceWake(uTime);
  const waves=vec2(glint.mul(.873).add(cross.mul(.356)),cross.mul(.547).sub(glint.mul(.339)))
    .mul(gust).mul(breeze.mul(.41).add(.733)).add(contact);
  mat.normalNode=surfaceNormal(horizontalGradient(waves));

  mat.postDiffuseColorNode=Fn(()=>{
    const eye=cameraPosition.sub(positionWorld);
    const stage=clamp(diffuseColor.r,0,1);
    const depth=clamp(diffuseColor.g,0,1);
    const tint=clamp(diffuseColor.b,0,1);
    const wet=smoothstep(.018,.611,depth);
    const cloud=tslNoise2(wp.mul(.087)).mul(.69).add(breeze.mul(.068));
    const dirt=scan('brown_mud_03',wp.div(1.87));
    const grain=clamp(dirt.albedo.mul(vec3(6.31,8.02,8.76)),.039,.498);
    const bottom=mix(grain.mul(vec3(.619,.65,.461)),vec3(.052,.063,.033),wet.mul(.739));
    const mud=bottom.mul(mix(.778,1.181,tint));
    const cosTheta=clamp(abs(normalize(eye).y).add(waves.x),0,1);
    // Shallow translucent silt gives some broad scattering even straight down.
    // At grazing angles the pale horizon takes over, disturbed by capillaries.
    const fresnel=pow(float(1).sub(cosTheta),4.8).mul(.978).add(.022);
    const facing=mix(.042,.297,depth).add(fresnel.mul(.843));
    const horizon=reflectedSky(eye,waves,fresnel,cloud);
    const foam=clamp(contact.y.mul(1.66).add(contact.x.mul(.83)),-.185,.225);
    const fill=mix(mud,horizon,clamp(facing,0,1)).add(foam.mul(vec3(.494,.627,.651)));
    const tintGreen=mix(vec3(.043,.089,.039),vec3(.111,.119,.029),smoothstep(.821,.981,stage));
    if(!shoots)return fill;
    // Intersect the reflected sightline with the foot, middle and crown
    // heights. A separate tap toward the key light darkens the alluvial bed.
    const loc=attribute('shoots','vec3');
    const ray=normalize(eye).xz.negate().div(max(cosTheta,.19));
    const sample=offset=>texture(shoots,loc.xy.add(offset.mul(loc.z))).r;
    const foot=sample(vec2(0));
    const stem=sample(ray.mul(.116).add(waves));
    const tip=sample(ray.mul(.321).add(waves.mul(2.51)));
    const sun=SONG_MOUNTAIN_LIGHT_UNIFORMS.uSunDir;
    const shade=sample(sun.xz.mul(.257).div(max(abs(sun.y),.37)));
    const amount=clamp(foot.mul(.734).add(shade.mul(.33)).add(stem.mul(.518)).add(tip.mul(.278)),0,.938);
    return mix(fill,tintGreen,amount).mul(float(1).sub(foot.mul(.54)));
  });
  if(canCache)SHARED_MIRROR_PADDY_MAT=mat;
  return mat;
}

/**
 * Flowing Irrigation Canal Material (TSL)
 */
export function createIrrigationCanalTSLMaterial(timeUniform = null) {
  if (!timeUniform && SHARED_IRRIGATION_CANAL_MAT) return SHARED_IRRIGATION_CANAL_MAT;
  const uTime = timeUniform?.isNode ? timeUniform : SONG_TERRAIN_TIME_UNIFORM;
  const mat = new SongStandardNodeMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: .236,
    metalness: 0,
    side: THREE.DoubleSide,
  });
  mat.name='paddy-current';
  mat.userData.noCastShadow = true;
  const wp=positionWorld.xz;
  const reach=attribute('color','vec3');
  const d=reach.r.mul(1024);
  const wet=reach.g;
  const current=d.mul(14.28).sub(uTime.mul(2.74));
  const eddy=sin(d.mul(3.4).add(reach.b.mul(10.8)).sub(uTime.mul(1.65)));
  const ripple=sin(current.add(eddy.mul(.89)).add(pow(abs(reach.b.sub(.5)),2).mul(12)));
  const swell=sin(dot(wp,vec2(5.11,7.75)).add(uTime.mul(1.27)));
  const runnel=sin(dot(wp,vec2(-9.62,17.64)).sub(uTime.mul(1.953)).add(swell));
  const waves=vec2(ripple.add(runnel.mul(.51)),swell.mul(.61).sub(ripple.mul(.714))).mul(.023);
  mat.normalNode=surfaceNormal(horizontalGradient(waves));
  mat.postDiffuseColorNode=Fn(()=>{
    const eye=normalize(cameraPosition.sub(positionWorld));
    const view=clamp(abs(eye.y).add(waves.y),0,1);
    const fresnel=pow(float(1).sub(view),4.68).mul(.969).add(.031);
    const silt=scan('brown_mud_03',wp.mul(.674).add(waves.mul(.516)));
    const sand=clamp(silt.albedo.mul(vec3(4.78,5.9,6.81)),.018,.253);
    const water=mix(vec3(.073,.078,.047),vec3(.047,.099,.082),wet);
    const bed=mix(sand,water,mix(.304,.778,wet));
    const sky=mix(vec3(.248,.356,.393),vec3(.586,.546,.454),fresnel.add(swell.mul(.096)));
    const dark=smoothstep(.151,.756,wet);
    const reflection=clamp(fresnel.mul(.89).add(.133).add(ripple.mul(.025)),0,.911);
    return mix(bed,sky,reflection.mul(mix(.28,1,dark))).mul(mix(.561,1,dark));
  });

  if (!timeUniform) SHARED_IRRIGATION_CANAL_MAT = mat;
  return mat;
}
// Note: In TSL `positionNode`, `positionLocal` is ALREADY post-instanced (in
// parent/world space for identity InstancedMeshes!), while `positionGeometry`
// is pre-instanced local height/offset! So world wind bends directly on
// `positionLocal` with zero matrix inversion needed!
// ============================================================================

/** Riverbank atlas. Blueprints place the petiole 5% above each tile base. */
export function createBianliangFoliageTSLMaterial(map, alphaTest=.315, roughness=.86, swayFlex=1) {
  const mat = new SongStandardNodeMaterial({
    snowProfile:'riverbank',
    map, alphaTest, roughness, vertexColors:true, side:THREE.DoubleSide,
  });
  const culm = uv().x.lessThan(0);
  mat.maskNode=visibleShoot;
  if (map) mat.colorNode = select(culm, vec4(1), texture(map,uv()));
  mat.normalNode = normalViewGeometry;
  const fan = uv().x.greaterThanEqual(0).and(uv().y.lessThan(.5));
  const flowers = uv().y.greaterThan(.5).and(uv().x.greaterThan(.5)).and(uv().x.lessThan(.75));
  const thin = select(fan,shed.mul(uv().x.mul(.28).add(.837)),
    select(flowers,fall.add(shed).min(1),float(0)));
  mat.alphaTestNode = mix(float(alphaTest), float(.112),
    smoothstep(17,136,length(cameraPosition.sub(positionWorld)))).add(thin);
  mat.emissiveNode = diffuseColor.rgb.mul(vec3(.042,.043,.026));
  const { uWindDir, uWindTime, uWindStrength } = GLOBAL_WIND_UNIFORMS;
  mat.positionNode = Fn(() => {
    const tip = max(0,fract(uv().y.mul(2)).sub(.05));
    const willow = uv().x.lessThan(.5).and(uv().y.lessThan(.5));
    const strength = select(willow, float(.328), float(.073)).mul(swayFlex);
    const phase = dot(positionLocal.xz, uWindDir).mul(.446).add(positionGeometry.y.mul(.82));
    const gust = sin(phase.sub(uWindTime.mul(1.32))).mul(.61).add(.56);
    const flicker = sin(uWindTime.mul(3.51).add(phase.mul(2.17))).mul(.23);
    const bend = tip.mul(tip).mul(strength).mul(uWindStrength).mul(gust.add(flicker));
    return positionLocal.add(vec3(uWindDir.x.mul(bend), abs(bend).mul(-.12), uWindDir.y.mul(bend)));
  })();
  return mat;
}

/**
 * Bianliang Floating Lotus Pad / Blossom Bobbing Wind Material
 */
// Scale about each plant's own waterline before instancing. The ward
// renderer can still compact its near and far batches with the same IDs.
function padExtent(){
  return shed.oneMinus().mul(fall.mul(.28).oneMinus()).mul(lotus.mul(.29).add(.71));
}
export function createLotusBobTSLMaterial({color=0xffffff,roughness=.62,pad=false}={}){
  const mat=new SongStandardNodeMaterial({color,roughness,side:THREE.DoubleSide,vertexColors:true});
  mat.localPositionNode=()=>positionLocal.mul(pad?padExtent():lotus);
  if(pad)mat.postDiffuseColorNode=()=>leafColour(diffuseColor.rgb);
  const {uWindTime,uWindStrength,uWindDir}=GLOBAL_WIND_UNIFORMS;
  mat.positionNode=Fn(()=>{
    const p=positionLocal;
    const phase=p.x.mul(.56).add(p.z.mul(.72)).sub(uWindTime.mul(1.51));
    const wind=clamp(uWindStrength,0,1);
    const tip=clamp(positionGeometry.y.mul(1.95),0,1);
    const drift=cos(phase.mul(.74)).mul(.043).mul(wind).mul(tip);
    const lift=sin(phase).mul(wind.mul(.006).add(.003)).mul(
      smoothstep(-.041,.015,positionGeometry.y));
    return p.add(vec3(uWindDir.x.mul(drift),lift,uWindDir.y.mul(drift)));
  })();
  return mat;
}

/**
 * Shared Wind Sway Node for Main World Trees, Pine Crowns & Willows (`world.js`, `scroll-content.js`)
 */
export function makeWorldTreeWindPositionNode() {
  const uWindTime = GLOBAL_WIND_UNIFORMS.uWindTime;
  const uWindStrength = GLOBAL_WIND_UNIFORMS.uWindStrength;
  const uWindDir = GLOBAL_WIND_UNIFORMS.uWindDir;

  return Fn(() => {
    const wStr = clamp(uWindStrength, 0.08, 1.4);
    const wDir = normalize(uWindDir);
    const wp = positionLocal;
    const phase = dot(wp.xz, wDir).mul(0.055).add(wp.x.mul(0.025)).add(wp.z.mul(0.045));
    const gust = float(0.52).add(sin(uWindTime.mul(0.62).sub(phase.mul(0.35))).mul(0.48));
    const swayH = max(0.0, positionGeometry.y.add(1.0));
    const bend = float(0.04).add(wStr.mul(0.28)).mul(swayH).mul(gust);
    const flutter = sin(uWindTime.mul(1.75).add(phase)).mul(float(0.04).add(wStr.mul(0.14))).mul(swayH);
    const total = bend.add(flutter);
    return positionLocal.add(vec3(wDir.x.mul(total), abs(bend).mul(-0.14), wDir.y.mul(total)));
  })();
}

/**
 * Woodland Wind Foliage Material (`song-woodlands.js`)
 */
export function createWoodlandWindTSLMaterial({ evergreen = false, swayAmp = 0.085, roughness = 0.92, side = THREE.DoubleSide } = {}) {
  const key = `${evergreen}|${swayAmp.toFixed(3)}|${roughness.toFixed(2)}|${side}`;
  if (WOODLAND_WIND_MAT_CACHE.has(key)) return WOODLAND_WIND_MAT_CACHE.get(key);
  const mat = new SongStandardNodeMaterial({
    snowProfile:evergreen?'needles':'leaves',
    color: 0xffffff,
    vertexColors: true,
    roughness,
    side,
  });
  mat.maskNode=visibleShoot;
  // 山林林冠日光次表面透叶微光
  mat.emissiveNode = Fn(() => {
    const NdotV = clamp(dot(normalViewGeometry, positionViewDirection), 0.0, 1.0);
    const rim = pow(float(1.0).sub(NdotV), 2.2);
    return diffuseColor.rgb.mul(vec3(0.28, 0.27, 0.14)).mul(float(0.09).add(rim.mul(0.28)));
  })();
  const uWindTime = GLOBAL_WIND_UNIFORMS.uWindTime;
  const uWindStrength = GLOBAL_WIND_UNIFORMS.uWindStrength;
  const uWindDir = GLOBAL_WIND_UNIFORMS.uWindDir;
  const amp = float(swayAmp);

  mat.positionNode = Fn(() => {
    const wStr = clamp(uWindStrength, 0.08, 1.4);
    const wDir = normalize(uWindDir);
    const wp = positionLocal;
    const wPhase = dot(wp.xz, wDir).mul(0.055).add(wp.x.mul(0.025)).add(wp.z.mul(0.032));
    const wGust = float(0.55).add(sin(uWindTime.mul(0.78).sub(wPhase.mul(0.45))).mul(0.45));
    const wHeight = max(0.0, positionGeometry.y);
    const wFlex = wHeight.mul(float(0.45).add(wHeight.mul(0.55)));
    const steadyLean = float(0.35).add(wStr.mul(1.95)).mul(wGust);
    const flutter = sin(uWindTime.mul(1.95).add(wPhase).add(positionGeometry.y.mul(1.4))).mul(float(0.35).add(wStr.mul(0.95)));
    const disp = wFlex.mul(amp).mul(steadyLean.add(flutter.mul(0.65)));
    return positionLocal.add(vec3(wDir.x.mul(disp), abs(disp).mul(-0.16), wDir.y.mul(disp)));
  })();

  WOODLAND_WIND_MAT_CACHE.set(key, mat);
  return mat;
}

/**
 * Interactive Painted Meadow Material (`painted-meadows.js`):
 * Wind grass wave + player sword-wake parting + Song silk soft-focus distance melt!
 */
export function createPaintedMeadowTSLMaterial(playerWakeUniform, { softFocus = false } = {}) {
  const mat = new SongStandardNodeMaterial({
    snowProfile:'leaves',
    color: 0xffffff,
    vertexColors: true,
    roughness: softFocus ? 0.95 : 0.88,
    metalness: 0.01,
    side: THREE.DoubleSide,
  });
  mat.userData.noCastShadow = true;

  const uWindTime = GLOBAL_WIND_UNIFORMS.uWindTime;
  const uWindStrength = GLOBAL_WIND_UNIFORMS.uWindStrength;
  const uWindDir = GLOBAL_WIND_UNIFORMS.uWindDir;
  const uWake = playerWakeUniform?.isNode ? playerWakeUniform : uniform(playerWakeUniform?.value ?? new THREE.Vector4(0, -100, 0, 5));

  mat.positionNode = Fn(() => {
    const wp = positionLocal;
    const stemBase = clamp(positionGeometry.y.div(0.68), 0.0, 1.35);
    const stemFlex = stemBase.mul(stemBase);

    const wStr = clamp(uWindStrength, 0.08, 1.4);
    const wDir = normalize(uWindDir);
    const waveCoord = dot(wp.xz, wDir).mul(0.068).sub(uWindTime.mul(1.95));
    const gustWave = sin(waveCoord).mul(0.5).add(0.5);
    const fineFlutter = sin(wp.x.mul(0.34).sub(wp.z.mul(0.27)).add(uWindTime.mul(3.4)));
    const bendAmt = float(0.04).add(wStr.mul(0.34)).mul(float(0.42).add(gustWave.mul(0.58)))
      .add(fineFlutter.mul(float(0.015).add(wStr.mul(0.055))));

    const dx = wDir.x.mul(bendAmt).mul(stemFlex).toVar();
    const dz = wDir.y.mul(bendAmt).mul(stemFlex).toVar();
    const dy = abs(bendAmt).mul(-0.26).mul(stemFlex).toVar();

    // Sword low-flight grass parting wake
    const toGrass = wp.xz.sub(uWake.xz);
    const dHoriz = length(toGrass);
    const dVert = abs(wp.y.sub(uWake.y));
    const wakeRadius = max(2.5, uWake.w);
    const push = float(1.0).sub(smoothstep(0.35, wakeRadius, dHoriz))
      .mul(float(1.0).sub(smoothstep(1.5, 6.5, dVert)));
    const pushDir = select(dHoriz.greaterThan(0.05), toGrass.div(max(dHoriz, 0.05)), vec2(1.0, 0.0));
    dx.addAssign(pushDir.x.mul(push).mul(0.48).mul(stemFlex));
    dz.addAssign(pushDir.y.mul(push).mul(0.48).mul(stemFlex));
    dy.subAssign(push.mul(0.18).mul(stemFlex));

    return positionLocal.add(vec3(dx, dy, dz));
  })();

  mat.postDiffuseColorNode = Fn(() => {
    const camDist = length(cameraPosition.sub(positionWorld));
    if (softFocus) {
      const haze = smoothstep(42.0, 168.0, camDist);
      return mix(diffuseColor.rgb, vec3(0.165, 0.285, 0.185), float(0.26).add(haze.mul(0.40)));
    }
    const silkMelt = smoothstep(48.0, 185.0, camDist);
    return mix(diffuseColor.rgb, vec3(0.118, 0.258, 0.152), silkMelt.mul(0.36));
  });

  return mat;
}

/**
 * Farmland Crops / Rice Seedlings / Bamboo / Village Grass Wind Materials
 */
const CROP_WIND_MAT_CACHE = new Map();
let SIMPLE_BAMBOO_WIND_MAT = null;
let VILLAGE_PLANT_WIND_MAT = null;
let WATERFRONT_FLORA_MAT = null;

export function createCropWindTSLMaterial(timeUniform = null, { ampX = 0.075, ampZ = 0.048, minY = 0.10, maxY = 0.78, roughness = 0.84 } = {}) {
  const canCache = !timeUniform;
  const key = canCache ? `${ampX.toFixed(3)}|${ampZ.toFixed(3)}|${minY.toFixed(2)}|${maxY.toFixed(2)}|${roughness.toFixed(2)}` : '';
  if (canCache && CROP_WIND_MAT_CACHE.has(key)) return CROP_WIND_MAT_CACHE.get(key);
  const mat = new SongStandardNodeMaterial({
    snowProfile:'leaves',
    color: 0xffffff,
    vertexColors: true,
    roughness,
    side: THREE.DoubleSide,
  });
  mat.userData.noCastShadow = true;
  const uTime = timeUniform?.isNode ? timeUniform : GLOBAL_WIND_UNIFORMS.uWindTime;
  const uWindStr = GLOBAL_WIND_UNIFORMS.uWindStrength;

  mat.positionNode = Fn(() => {
    const wp = positionLocal;
    const flex = smoothstep(minY, maxY, positionGeometry.y);
    const gust = sin(uTime.mul(2.15).add(wp.x.mul(0.14)).add(wp.z.mul(0.09)))
      .add(sin(uTime.mul(3.60).sub(wp.x.mul(0.27)).add(wp.z.mul(0.22))).mul(0.45));
    const scale = float(0.85).add(uWindStr.mul(0.95));
    return positionLocal.add(vec3(gust.mul(ampX).mul(flex).mul(scale), 0.0, gust.mul(ampZ).mul(flex).mul(scale)));
  })();

  if (canCache) CROP_WIND_MAT_CACHE.set(key, mat);
  return mat;
}

export function createSimpleBambooWindTSLMaterial() {
  if (SIMPLE_BAMBOO_WIND_MAT) return SIMPLE_BAMBOO_WIND_MAT;
  const mat = new SongStandardNodeMaterial({
    snowProfile:'needles',
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.82,
    side: THREE.DoubleSide,
  });
  mat.maskNode=visibleShoot;
  const uTime = GLOBAL_WIND_UNIFORMS.uWindTime;
  const uWindStr = GLOBAL_WIND_UNIFORMS.uWindStrength;

  mat.positionNode = Fn(() => {
    const bamFlex = smoothstep(0.35, 1.0, positionGeometry.y);
    const bamWave = sin(uTime.mul(1.85).add(positionLocal.x.mul(0.31)).add(positionLocal.z.mul(0.27)))
      .mul(float(0.022).add(uWindStr.mul(0.045))).mul(bamFlex);
    return positionLocal.add(vec3(bamWave, 0.0, bamWave.mul(0.65)));
  })();

  SIMPLE_BAMBOO_WIND_MAT = mat;
  return mat;
}

export function createVillagePlantWindTSLMaterial() {
  if (VILLAGE_PLANT_WIND_MAT) return VILLAGE_PLANT_WIND_MAT;
  const mat = new SongStandardNodeMaterial({
    snowProfile:'leaves',
    vertexColors: true,
    roughness: 1.0,
    side: THREE.DoubleSide,
  });
  mat.maskNode=visibleShoot;
  const uTime = GLOBAL_WIND_UNIFORMS.uWindTime;
  const uWindStr = GLOBAL_WIND_UNIFORMS.uWindStrength;

  mat.positionNode = Fn(() => {
    const wp = positionLocal;
    const phase = wp.x.mul(0.071).add(wp.z.mul(0.053));
    const gust = float(0.65).add(sin(uTime.mul(0.41).add(phase.mul(0.23))).mul(0.35)).mul(float(0.85).add(uWindStr.mul(1.1)));
    const flex = positionGeometry.y.mul(positionGeometry.y);
    const dx = sin(uTime.mul(1.8).add(phase).add(positionGeometry.y.mul(0.7))).mul(flex).mul(0.12).mul(gust);
    const dz = cos(uTime.mul(1.35).add(phase)).mul(flex).mul(0.075).mul(gust);
    return positionLocal.add(vec3(dx, 0.0, dz));
  })();

  VILLAGE_PLANT_WIND_MAT = mat;
  return mat;
}

// ============================================================================
// Waterfront Kit Botanical Materials (`waterfront-kit.js`)
// ============================================================================

export function createWaterfrontFloraTSLMaterial() {
  if (WATERFRONT_FLORA_MAT) return WATERFRONT_FLORA_MAT;
  const mat = new SongStandardNodeMaterial({
    snowProfile:'leaves',
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.82,
    metalness: 0.01,
    side: THREE.DoubleSide,
  });
  mat.userData.noCastShadow = true;

  const aSoft = attribute('aSoft', 'float');
  const uWindTime = GLOBAL_WIND_UNIFORMS.uWindTime;
  const uWindStrength = GLOBAL_WIND_UNIFORMS.uWindStrength;
  const uWindDir = GLOBAL_WIND_UNIFORMS.uWindDir;

  mat.positionNode = Fn(() => {
    const wp = positionLocal;
    const wStr = clamp(uWindStrength, 0.08, 1.4);
    const wDir = normalize(uWindDir);
    const wProj = dot(wp.xz, wDir);
    const windWave = sin(wProj.mul(0.055).sub(uWindTime.mul(1.75)))
      .add(sin(wp.x.mul(0.11).sub(wp.z.mul(0.085)).sub(uWindTime.mul(2.65))).mul(0.45));
    const gust = float(0.52).add(sin(wProj.mul(0.018).sub(uWindTime.mul(0.65))).mul(0.48));
    const hBase = clamp(positionGeometry.y.div(2.25), 0.0, 1.35);
    const h2 = hBase.mul(hBase);
    const sway = h2.mul(float(0.08).add(wStr.mul(0.48))).mul(gust);
    const steadyBend = h2.mul(wStr).mul(0.42);
    const flutter = aSoft.mul(sin(uWindTime.mul(4.4).add(wp.x.mul(0.7)).add(positionGeometry.y.mul(3.1)))).mul(float(0.016).add(wStr.mul(0.045)));
    const totalBend = steadyBend.add(windWave.mul(sway)).add(flutter);
    return positionLocal.add(vec3(wDir.x.mul(totalBend), abs(totalBend).mul(-0.24), wDir.y.mul(totalBend)));
  })();

  // Warm backlit feathery reed plume translucency
  mat.emissiveNode = vec3(0.085, 0.072, 0.042).mul(aSoft).mul(step(0.15, aSoft));
  WATERFRONT_FLORA_MAT = mat;
  return mat;
}

export function createForkedVeinLotusPadTSLMaterial(timeUniform = null, isCupped = false) {
  const mat = new SongStandardNodeMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.62,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  mat.userData.noCastShadow = true;
  mat.localPositionNode = () => positionLocal.mul(padExtent());

  const uTime = timeUniform?.isNode ? timeUniform : GLOBAL_WIND_UNIFORMS.uWindTime;
  const aPadMeta = attribute('aPadMeta', 'vec3');
  const cupped = float(isCupped ? 1.0 : 0.0);

  mat.positionNode = Fn(() => {
    const wp = positionLocal;
    const lPhase = wp.x.mul(0.24).add(wp.z.mul(0.21)).add(aPadMeta.x.mul(6.283));
    const bob = sin(uTime.mul(1.45).add(lPhase)).mul(0.014);
    const rockX = cos(uTime.mul(1.2).add(lPhase)).mul(mix(0.016, 0.032, cupped));
    const rockZ = sin(uTime.mul(1.05).add(lPhase.mul(1.3))).mul(mix(0.014, 0.028, cupped));
    const dy = bob.add(positionGeometry.x.mul(rockX)).add(positionGeometry.z.mul(rockZ));
    const dx = rockX.mul(mix(0.12, 0.45, cupped));
    return positionLocal.add(vec3(dx, dy, 0.0));
  })();

  mat.postDiffuseColorNode = Fn(() => {
    const leafUv = uv();
    const lp = leafUv.sub(vec2(-0.06, 0.0));
    const r = clamp(length(lp), 0.0, 1.08);
    const ang = atan(lp.y, lp.x);
    const seed = aPadMeta.x;
    const age = max(aPadMeta.y,fall);
    const wetness = aPadMeta.z;

    const lushJade = vec3(0.18, 0.39, 0.21);
    const deepOlive = vec3(0.13, 0.31, 0.17);
    const youngBronze = vec3(0.35, 0.25, 0.16);
    const agedGold = vec3(0.48, 0.42, 0.18);

    const sectorTone = sin(ang.mul(7.0).add(seed.mul(12.0))).mul(0.5).add(0.5);
    const leafCol = mix(deepOlive, lushJade, clamp(float(0.35).add(sectorTone.mul(0.55)).sub(r.mul(0.22)), 0.0, 1.0)).toVar();

    const youngMask = float(1.0).sub(smoothstep(0.08, 0.32, age));
    leafCol.assign(mix(leafCol, youngBronze, youngMask.mul(smoothstep(0.32, 0.96, r)).mul(0.72)));

    const oldMask = smoothstep(0.68, 0.95, age);
    const spotNoise = tslHash21(floor(lp.mul(18.0).add(vec2(seed.mul(30.0)))));
    leafCol.assign(mix(leafCol, agedGold, oldMask.mul(smoothstep(0.55, 1.02, r)).mul(0.68)));
    const spotMask = step(0.2, oldMask).mul(step(0.91, spotNoise)).mul(step(0.35, r));
    leafCol.assign(mix(leafCol, vec3(0.26, 0.16, 0.09), spotMask.mul(0.55).mul(oldMask)));

    // 15 twice-forking radial veins
    const nV = float(15.0);
    const tau = float(6.2831853);
    const rSafe = max(r, 0.05);
    const v1 = abs(fract(ang.mul(nV).div(tau).add(0.5)).sub(0.5)).mul(tau.div(nV)).mul(rSafe);
    const v2 = abs(fract(ang.mul(nV.mul(2.0)).div(tau).add(0.25)).sub(0.5)).mul(tau.div(nV.mul(2.0))).mul(rSafe);
    const v3 = abs(fract(ang.mul(nV.mul(4.0)).div(tau).add(0.125)).sub(0.5)).mul(tau.div(nV.mul(4.0))).mul(rSafe);

    const m1 = float(1.0).sub(smoothstep(0.005, 0.022, v1)).mul(float(1.0).sub(smoothstep(0.42, 0.62, r)));
    const m2 = float(1.0).sub(smoothstep(0.004, 0.017, v2)).mul(smoothstep(0.36, 0.50, r)).mul(float(1.0).sub(smoothstep(0.70, 0.86, r)));
    const m3 = float(1.0).sub(smoothstep(0.003, 0.013, v3)).mul(smoothstep(0.64, 0.78, r));
    const veinMask = clamp(max(m1, max(m2.mul(0.85), m3.mul(0.68))), 0.0, 1.0);

    const hubSpot = float(1.0).sub(smoothstep(0.03, 0.095, r));
    leafCol.assign(mix(leafCol, vec3(0.54, 0.66, 0.42), veinMask.mul(0.65)));
    leafCol.assign(mix(leafCol, vec3(0.62, 0.70, 0.45), hubSpot.mul(0.82)));

    const quilt = sin(ang.mul(nV)).mul(0.045).mul(smoothstep(0.15, 0.75, r));
    leafCol.addAssign(vec3(quilt.mul(0.5), quilt.mul(0.7), quilt.mul(0.3)));
    leafCol.mulAssign(float(1.0).sub(smoothstep(0.88, 1.02, r).mul(0.18)));

    const poolRadius = float(0.16).add(wetness.mul(0.24));
    const waterPool = float(1.0).sub(smoothstep(poolRadius.mul(0.55), poolRadius, r.add(sin(ang.mul(5.0).add(seed.mul(9.0))).mul(0.04))))
      .mul(step(0.35, wetness));
    leafCol.assign(mix(leafCol, vec3(0.56, 0.70, 0.68), waterPool.mul(0.48)));

    const isPad = step(leafUv.x, 1.6);
    return select(isPad.greaterThan(0.5), diffuseColor.rgb.mul(leafCol), diffuseColor.rgb);
  });

  return mat;
}

export function createNoddingBlossomTSLMaterial(timeUniform = null) {
  const mat = new SongStandardNodeMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.58,
    metalness: 0.01,
    side: THREE.DoubleSide,
  });
  mat.userData.noCastShadow = true;
  mat.localPositionNode = () => positionLocal.mul(lotus);
  const uTime = timeUniform?.isNode ? timeUniform : GLOBAL_WIND_UNIFORMS.uWindTime;

  mat.positionNode = Fn(() => {
    const wp = positionLocal;
    const bPhase = wp.x.mul(0.29).add(wp.z.mul(0.23));
    const nod = sin(uTime.mul(1.55).add(bPhase)).mul(0.032);
    const lift = positionGeometry.y.add(0.35);
    const dx = nod.mul(lift);
    const dz = cos(uTime.mul(1.25).add(bPhase)).mul(0.024).mul(lift);
    const dy = sin(uTime.mul(1.4).add(bPhase)).mul(0.012);
    return positionLocal.add(vec3(dx, dy, dz));
  })();

  mat.emissiveNode = vec3(0.045, 0.022, 0.028).mul(smoothstep(0.45, 0.9, diffuseColor.r));
  return mat;
}

export function createPileWeedTSLMaterial(timeUniform = null) {
  const mat = new THREE.MeshStandardNodeMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.55,
    side: THREE.DoubleSide,
  });
  mat.userData.noCastShadow = true;
  const uTime = timeUniform?.isNode ? timeUniform : GLOBAL_WIND_UNIFORMS.uWindTime;
  const aSoft = attribute('aSoft', 'float');

  mat.positionNode = Fn(() => {
    const p = positionLocal;
    const depthFrac = clamp(float(0.06).sub(p.y).div(0.26), 0.0, 1.0);
    const wave = sin(uTime.mul(2.1).add(p.x.mul(1.4)).add(p.z.mul(1.1)).add(aSoft.mul(6.28)));
    const dx = wave.mul(0.055).mul(depthFrac);
    const dz = cos(uTime.mul(1.7).add(p.x.mul(1.1)).add(aSoft.mul(6.28))).mul(0.045).mul(depthFrac);
    return p.add(vec3(dx, 0.0, dz));
  })();

  return mat;
}

// ============================================================================
// Wind-Billowed Boat & Treasure-Ship Sails (`boat.js`, `song-treasure-ships.js`)
// ============================================================================

export function createBoatSailTSLMaterial(materials) {
  const mat = new SongStandardNodeMaterial({
    color: 0xe6dac0,
    map: materials?.cloth?.map ?? null,
    bumpMap: materials?.cloth?.bumpMap ?? null,
    bumpScale: 0.018,
    roughness: 0.88,
    side: THREE.DoubleSide,
  });
  const uWindTime = GLOBAL_WIND_UNIFORMS.uWindTime;
  const uWindStrength = GLOBAL_WIND_UNIFORMS.uWindStrength;
  const uWindGust = GLOBAL_WIND_UNIFORMS.uWindGust;

  mat.localPositionNode = Fn(() => {
    const p = positionLocal;
    const wStr = clamp(uWindStrength, 0.14, 1.4);
    // 宋代帆布局部坐标 x∈[-1.15..1.15], y∈[-1.55..1.55]：即使二级微风亦自然迎风鼓腹、竹骨间帆面波浪翻涌！
    const midX = cos(clamp(p.x.div(1.18), -1.0, 1.0).mul(1.5707));
    const midY = cos(clamp(p.y.div(1.60), -1.0, 1.0).mul(1.5707));
    const bellyMask = max(0.0, midX.mul(float(0.38).add(midY.mul(0.62))));
    const edgeMask = smoothstep(0.28, 1.0, abs(p.x).div(1.15)).mul(float(0.45).add(midY.mul(0.55)));
    const breathe = sin(uWindTime.mul(1.85)).mul(0.18).add(0.86);
    const puff = float(0.18).add(wStr.mul(0.58)).mul(breathe).mul(float(0.82).add(uWindGust.mul(0.32)));
    const wave1 = sin(uWindTime.mul(float(3.6).add(wStr.mul(3.8))).sub(p.y.mul(3.8)).add(p.x.mul(2.1)));
    const wave2 = cos(uWindTime.mul(float(5.2).add(wStr.mul(4.2))).add(p.y.mul(6.4)).sub(p.x.mul(3.2))).mul(0.45);
    const flutter = wave1.add(wave2).mul(float(0.085).add(wStr.mul(0.16))).mul(bellyMask.mul(0.55).add(edgeMask.mul(0.95)));
    const dz = bellyMask.mul(puff).add(flutter);
    const dx = sin(uWindTime.mul(2.4).add(p.y.mul(2.2))).mul(float(0.045).add(wStr.mul(0.09))).mul(midY.mul(0.5).add(0.5));
    const dy = float(1.0).sub(smoothstep(0.12, 0.72, wStr)).mul(-0.05).mul(bellyMask);
    return vec3(p.x.add(dx), p.y.add(dy), p.z.add(dz));
  });

  return mat;
}

export function createTreasureShipSailTSLMaterial(baseClothMat) {
  const mat = new SongStandardNodeMaterial({
    color: baseClothMat?.color ? baseClothMat.color.clone() : new THREE.Color(0xe6dcc0),
    map: baseClothMat?.map ?? null,
    bumpMap: baseClothMat?.bumpMap ?? null,
    bumpScale: baseClothMat?.bumpScale ?? 0.015,
    vertexColors: baseClothMat?.vertexColors ?? true,
    roughness: baseClothMat?.roughness ?? 0.88,
    side: THREE.DoubleSide,
  });
  const uWindTime = GLOBAL_WIND_UNIFORMS.uWindTime;
  const uWindStrength = GLOBAL_WIND_UNIFORMS.uWindStrength;
  const uWindGust = GLOBAL_WIND_UNIFORMS.uWindGust;

  mat.localPositionNode = Fn(() => {
    const p = positionLocal;
    const active = step(2.8, p.y);
    const wStr = clamp(uWindStrength, 0.05, 1.4);
    const sailH = clamp(p.y.sub(2.8).div(11.0), 0.0, 1.0);
    const belly = sin(sailH.mul(3.14159265)).mul(float(0.35).add(clamp(abs(p.x).div(3.0), 0.0, 1.0).mul(0.65)));
    const puff = wStr.sub(0.28).mul(0.62).mul(float(0.78).add(uWindGust.mul(0.35)));
    const flutter = sin(uWindTime.mul(float(3.8).add(wStr.mul(4.2))).add(p.y.mul(1.9)).add(p.z.mul(0.7)))
      .mul(float(0.04).add(wStr.mul(0.14)));
    const dz = belly.mul(puff).add(flutter.mul(float(0.35).add(sailH.mul(0.65)))).mul(active);
    const dx = cos(uWindTime.mul(float(3.1).add(wStr.mul(3.6))).add(p.y.mul(2.2)))
      .mul(float(0.03).add(wStr.mul(0.09))).mul(sailH).mul(active);
    return vec3(p.x.add(dx), p.y, p.z.add(dz));
  });

  return mat;
}
