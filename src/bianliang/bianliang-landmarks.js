import * as THREE from 'three/webgpu';
import { finishBuild } from '../world/build-sections.js';
import {courtyardTea} from './music-seats.js';
import {residences} from './estates.js';
import {dyeworks} from './dyeworks.js';
import {firePosts} from './fire-watch.js';
import {buildOuterGardens} from './outer-gardens.js';
import {buildWaysideInns} from './wayside-inn.js';
import {riverHouses} from './panlou.js';
import {playhouseCourts} from './washe-yard.js';
import {greenRooms} from './music-garden.js';
import {musicPaving} from './music-paving.js';
import {pondBand} from './music-plan.js';
import {outsideDance} from './silk-troupe.js';
import {encloseMusicCourt} from './music-gate.js';
import {songStage} from './song-stage.js';
import {musicGalleries} from './music-gallery.js';
import {liyuanHall} from './liyuan-hall.js';
import {pagodaCourts} from './pagoda-courts.js';
import {xiangguo} from './xiangguo.js';
import {fanlou} from './fanlou.js';
import {welcomeFrame} from './wine-welcome.js';
import {westernLakes} from './western-precincts.js';
import {stableCourts} from './stable-courts.js';
import {raceTerrace} from './race-terrace.js';
import {courtyardTrees} from './court-groves.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {brocades} from './music-brocade.js';
import {pushAlignedOrObbCollider} from '../song-metrics.js';
import {capitalPrefecture} from './prefecture.js';
import {
  getSongArchTextures,
  getSongArchKitMaterials,
  getCurvedXieshanRoofGeometries,
  addSongGuardianLionPair,
  addSongDrumStonePair,
  buildSongSteppedApproach,

  addCraggyCliffBoulders,
  resetStairAuditLog,
  registerWalkableRamp,
  registerWalkablePlatform,
  finalizeWalkableArchitectureSurfaces,
  sampleWalkableArchitectureY,
} from '../song-architecture-kit.js';
import {
  getSongCityWallMaterials,
  addBatteredBrickBlock,
  buildSongWallParapets,
  buildSongRampartTower,
} from '../song-city-wall-kit.js';
import {
} from '../song-city-landmarks.js';
import { createOctagonalCurvedRoofGeometry } from '../song-pagoda.js';

import { createBoatMaterials, createBoat } from '../boat.js';
import { createBoatSailTSLMaterial } from '../tsl/terrain-foliage-node.js';
import { createBianliangLivingCrowd } from '../bianliang-living-crowd.js';
import { createBianliangTrafficGraph } from '../bianliang-traffic-graph.js';
import { createRoadCorridorGuard } from '../road-corridor-guard.js';
import { createBianliangAtmosphereFX } from '../bianliang-atmosphere-fx.js';
import {
  BIANLIANG_SPEC,
  createBianliangGroundAt,
  createBianliangBridgeSpecs,
} from '../bianliang-terrain-water.js';
import {
  getRealisticSurfaceTextures,
  createRealisticSongWaterMaterial,
  createImperialLotusDrifts,
} from '../bianliang-realism-kit.js';
import { getGlobalWindState } from '../wind-field.js';
import {ceremonialSquare} from './ceremonial-square.js';
import {academyTemple} from './academy-temple.js';
import {
  createSeededRng,
  consolidateGroupByMaterial,
  bakePrototypeParts,
  createLightweightSongRoofGeo,
  createBianliangBuildPrimitives,
} from './bianliang-static-merge.js';

export function buildBianliangLandmarks(ctx) {
  return finishBuild(landmarkSteps(ctx));
}

export function* landmarkSteps(ctx) {
  const {
    previewMode, rng, root, staticGroup, instancedGroup, dynamicGroup, groundAt, roadCorridorGuard, colliders, buildings, groundChecks, gateControllers, archTex, km, wallKitMats, songPalaceWallBrick, songPalaceWallBrickDark, songPalaceTimber, songStonePave, songRoadFlagstone, songYuDaoStone, songRainbowTimber, songStrawAwning, songBannerCyan, songBannerRed, songBannerOchre, gateDoorCrimsonMat, gateIronStrapMat, gateBronzeStudMat, peonyCrimsonMat, peonyPinkMat, peonyGoldMat, gardenLoamMat, gardenShrubMat, nightLanternRed, nightLanternGold, mats, addBox, addCyl, addBeam, addMountedLantern, addOrganicSongTree, pineBuilder, majorAvenuesX, majorAvenuesZ, ditchWaterMat, ditchBedMat,
    buildCityGate,
    palaces, buildSongImperialHall, addFloweringBlossomTree, addGardenLanternPost,
  } = ctx;
  // =========================================================================
  // 7. 东京开封府真实考古坐标十二大传世地标 + 《清明上河图》竹木「彩楼欢门」+ 四园苑！
  // =========================================================================
  const reservedLandmarks = [];
  const reserveBox = (x, z, hw, hd) => reservedLandmarks.push({ x0: x - hw, x1: x + hw, z0: z - hd, z1: z + hd });

  const buildSongCaiLouHuanMen=(hx,hz,options)=>
    welcomeFrame(palaces,hx,BIANLIANG_SPEC.cityGroundY+(options.apron??0),hz,options);

  // 《东京梦华录》卷二所记五楼、飞桥和酒楼门首。
  reserveBox(335,-165,64,58);
  const fanlouPlinthH=fanlou(ctx);
  buildSongCaiLouHuanMen(335,-117,{label:'白礬樓',apron:.119,scale:1.35});

  // ★ (1b) 大宋教坊司（宣徽院教坊司 · 梨园乐舞大院）— 历史真址紧邻宫城东华门外、樊楼之南、潘楼之北 at (+335, -10)！
  //        含三间歇山彩门牌楼「大宋教坊司」+ 中庭莲池水榭八角重檐「霓裳露臺」歌舞大戏台（实时旋舞水袖舞姬 + 琵琶/古筝/羯鼓四部乐工）
  //        + 北侧重檐「梨園正殿」+ 东西「四部习乐回廊（大曲部/法曲部/龜茲部/鼓笛部）」+ 宣徽铜鼎檀香炉 + 绯桃杏花宫灯雅院！

  const jiaofangDancers = outsideDance;
  const jiaofangMusicians = pondBand;
  {
    const jx = 335, jz = -10, jy = BIANLIANG_SPEC.cityGroundY;
    reserveBox(jx, jz, 58, 50);
    groundChecks.push({ name: 'song-jiaofangsi-court', x: jx, z: jz, baseY: jy - 0.5 });

    const jfStatic = new THREE.Group();
    jfStatic.name = 'song-jiaofangsi-compound';
    jfStatic.position.set(jx, jy, jz);
    const {peonies}=palaces;
    const fixture=(x,z,y,w,h,d,tag)=>pushAlignedOrObbCollider(colliders,{
      ox:jx+x,oz:jz+z,ly0:jy+y,w,h,d,tag,
    });
    staticGroup.add(jfStatic);

    // 1) 青石汉白玉大院台基与中轴玉道 (106m × 90m)
    addBox(jfStatic, [106,.541,90], [0,-.1495,0], songStonePave, null, 6);
    musicPaving(root,ctx.settlementLight);
    registerWalkablePlatform(jfStatic,{width:105.76,depth:89.68,topY:.14,baseY:-.2});
    for(const [zA,zB] of [[-42,-7],[19,42]]){
      const z=(zA+zB)*.5;
      addBox(jfStatic,[12,.141,zB-zA],[0,.1705,z],songYuDaoStone,null,4);
      registerWalkablePlatform(jfStatic,{z,width:11.76,depth:zB-zA-.32,topY:.26,baseY:0});
    }

    encloseMusicCourt(ctx,jx,jy,jz);
    const rug=brocades(ctx.settlementLight);

    // 4) 中庭「霓裳露臺 · 莲池水榭八角重檐歌舞大戏台」(local z = +6, world z = -4)
    const stZ = 6.0;
    const poolW = 30.0, poolD = 26.0;
    // 汉白玉雕栏莲池池底与实时 WebGPU 菲涅尔水镜（高程 y = 2.96，严守全城地形单一连通水系测试！）
    addBox(jfStatic, [poolW, 0.14, poolD], [0, 0.14, stZ], ditchBedMat);
    const jfPoolGeo = new THREE.PlaneGeometry(poolW - 0.6, poolD - 0.6, 2, 2);
    jfPoolGeo.rotateX(-Math.PI / 2);
    const jfPoolWater = new THREE.Mesh(jfPoolGeo, ditchWaterMat);
    jfPoolWater.position.set(jx, jy + 0.36, jz + stZ);
    jfPoolWater.userData.noConsolidate = true;
    jfPoolWater.name = 'jiaofangsi-lotus-pool-water';
    root.add(jfPoolWater);
    // Keep the broad pale coping around the music court, with an opening
    // at each landing. The plants use the same water level as the stage.
    for(const side of [-1,1]){
      const x=jx+side*poolW*.5;
      ctx.stoneBanks.edge(x,jz+stZ,true,poolD+.8,jy+.07,jy+.69,.75,.78,true,-side);
      colliders.push({type:'box',tag:'court-bank',min:[x-.383,jy,jz+stZ-13.4],max:[x+.383,jy+.69,jz+stZ+13.4]});
      for(const dir of [-1,1]){
        const cx=jx+side*9.15,cz=jz+stZ+dir*poolD*.5;
        ctx.stoneBanks.edge(cx,cz,false,10.94,jy+.07,jy+.69,.75,.78,true,-dir);
        colliders.push({type:'box',tag:'court-bank',min:[cx-5.47,jy,cz-.383],max:[cx+5.47,jy+.69,cz+.383]});
      }
    }
    // Pitch is measured between the top surfaces. The underside extends
    // under the deck, so the approach lands flush on both the slab and lip.
    const stageTopY=1.34;
    const inside=8.153,outside=14.12,run=outside-inside,drop=stageTopY-.26;
    const length=Math.hypot(run,drop);
    const angle=Math.atan2(drop,run);
    for(const dir of [-1,1]){
      const slope=dir*angle;
      const mid=stZ+dir*(inside+outside)*.5,level=(stageTopY+.26)*.5;
      const slab=(x,width,height,offset,mat)=>{
        const dy=offset-height*.5;
        return addBox(jfStatic,[width,height,length],[x,level+dy*Math.cos(slope),mid+dy*Math.sin(slope)],
          mat,[slope,0,0],2.5);
      };
      slab(0,5.4,.474,0,songYuDaoStone);
      addBox(jfStatic,[5.4,.146,.428],[0,stageTopY-.073,stZ+dir*(inside-.214)],km.cedarWarm);
      registerWalkablePlatform(jfStatic,{x:0,z:stZ+dir*(inside-.214),width:5.16,depth:.108,topY:stageTopY,baseY:0});
      registerWalkableRamp(jfStatic,{width:5.12,zStart:stZ+dir*inside,zEnd:stZ+dir*outside,
        yStart:stageTopY,yEnd:.26,stepPad:0});
      for(const s of [-1,1]){
        const px=s*2.54;
        slab(px,.292,.212,.122,songStonePave);
        slab(px,.157,.13,.899,songYuDaoStone);
        slab(px,.107,.093,.381,songYuDaoStone);
        for(let j=0;j<=8;j++){
          const t=.03+j*.1175,w=j%2===0?.226:.117;
          const z=stZ+dir*(inside+run*t),y=stageTopY-t*drop;
          addBox(jfStatic,[w,.891,w],[px,y+.473,z],songYuDaoStone);
          if(j%2)continue;
          addBox(jfStatic,[.278,.095,.278],[px,y+.92,z],songStonePave);
          addCyl(jfStatic,.128,.091,.10,[px,y+1.01,z],songYuDaoStone,10);
          addCyl(jfStatic,.042,.13,.119,[px,y+1.118,z],songYuDaoStone,10);
          if(j===8){
            addCyl(jfStatic,.187,.14,.131,[px,y+1.218,z],km.cypressDark,8);
            addCyl(jfStatic,.151,.151,.328,[px,y+1.432,z],nightLanternGold,10);
            addCyl(jfStatic,.063,.219,.164,[px,y+1.68,z],km.cypressDark,8);
          }
        }
        // Short colliders follow the handrail rather than a tall box
        // hanging over the water at the lower landing.
        for(let j=0;j<5;j++){
          const t=(j+.5)/5,z=jz+stZ+dir*(inside+run*t);
          const by=jy+stageTopY-t*drop;
          colliders.push({type:'box',tag:'stage-handrail',
            min:[jx+px-.152,by-.63,z-run/10],max:[jx+px+.152,by+(j===4?1.64:1.21),z+run/10]});
        }
      }
    }
    // A flat face of the octagon meets each approach. Silk and border
    // are thin, separate surfaces above the timber dance floor.
    function dais(r,rb,h,y,mat,n,walkable=true){
      const m=addCyl(jfStatic,r,rb,h,[0,y,stZ],mat,n);
      m.rotation.y=Math.PI/n;
      if(walkable)registerWalkablePlatform(jfStatic,{z:stZ,width:r*2,depth:r*2,
        topY:y+h*.5,baseY:0,sides:n});
    }
    dais(9.2,9.6,.72,.48,km.ashlarDark,8);
    dais(8.8,9,.58,1.02,songStonePave,8);
    dais(8.4,8.4,.08,1.3,km.cedarWarm,8);
    dais(5.25,5.25,.014,1.347,km.goldTrim,24);
    dais(4.88,4.88,.012,1.359,songBannerRed,24);
    rug(jfStatic,0,1.368,stZ,4.88,false,24);
    songStage(ctx,jx,jy+stageTopY,jz+stZ);

    // 水袖和乐器与殿内乐工共用演出时钟，见 palace-service。

    // 5) 北轴两层重檐可步入主殿「梨園正殿 · 宣徽演乐堂」(world z = -38.5, local z = -28.5)
    //    彻底升级为真实敞开三间朱漆雕花大门 + 汉白玉无障碍中轴丹陛踏道 + 宋制编钟编磬宣徽乐堂室内 + 阶前东西双尊三足青铜宝鼎！
    {
      const hallLocalZ = -28.5;
      const hx = jx, hz = jz + hallLocalZ;
      const hallBaseY = jy + 0.20;
      const width = 48.0, depth = 19.0, terraceH = 2.2;
      const platW = width + 6.0, platD = depth + 5.4;
      const hg = new THREE.Group();
      hg.name = 'jiaofangsi-liyuan-main-hall';
      hg.position.set(hx, hallBaseY, hz);
      staticGroup.add(hg);

      palaces.liyuan=liyuanHall(palaces,hx,hallBaseY,hz,terraceH,rug);
      registerWalkablePlatform(hg, { x: 0, z: 0, width: platW+.16, depth: platD+.08, topY: terraceH, baseY: 0 });

      // 丹陛上端接台顶石的外缘，下端接院里的中轴石道。
      const stairRun = 5.4;
      buildSongSteppedApproach(hg, {
        x: 0,
        zStart: platD * 0.5 + 0.2,
        yStart: terraceH,
        zEnd: platD * 0.5 + stairRun,
        yEnd: 0.06,
        width: 9.4,
        withSpiritWay: true,
        followTreads:true,
        stepMat: songYuDaoStone,
        railMat: km.marbleLight,
      });

      buildings.push({ x: hx, z: hz, width, depth, kind: 'jiaofangsi-main-hall' });

      // A shallow trough sits between the columns on each side of the
      // terrace. Local dimensions here belong to the hall, not the court.
      for (const sSide of [-1, 1]) {
        const x=sSide*7.797,z=10.969,w=3.61,d=.874;
        for(const dx of [-1.355,1.355]){
          addBox(hg,[.391,.156,.772],[x+dx,terraceH+.078,z],km.ashlarDark);
        }
        addBox(hg,[w,.117,d],[x,terraceH+.198,z],km.marbleLight);
        addBox(hg,[w-.182,.29,d-.184],[x,terraceH+.389,z],songStonePave);
        addBox(hg,[w-.224,.061,d-.172],[x,terraceH+.561,z],gardenLoamMat);
        for(const side of [-1,1]){
          addBox(hg,[w,.094,.091],[x,terraceH+.545,z+side*(d-.091)/2],km.marbleWarm);
          addBox(hg,[.101,.094,d-.182],[x+side*(w-.101)/2,terraceH+.545,z],km.marbleWarm);
        }
        for(let i=-2;i<=2;i++){
          peonies(hg,x+.626*i,terraceH+.591,z+.041*Math.sin(i*1.8),6,226+37*i+sSide,.943);
        }
        fixture(x,z+hallLocalZ,.20+terraceH,w,1.214,d,'flower-box');
      }
    }

    // 东西两翼和池畔茶席。客人按开演时段入席，演员散场后留出通道。
    musicGalleries(ctx);
    greenRooms(ctx,jfStatic,peonies);
    courtyardTea(palaces,ctx.settlementLight);
    courtyardTrees(palaces,staticGroup,jy+.14,[[jx-31,jz-22,1.95],[jx+31,jz-22,1.9]]);
    for (const [tx, tz, sc, pink] of [
      [jx - 26, jz + 28, 1.24, true], [jx + 26, jz + 28, 1.22, false],
      [jx - 24, jz + 50, 1.22, true], [jx + 24, jz + 50, 1.18, true],
      [jx - 38, jz + 49, 1.16, false], [jx + 38, jz + 49, 1.16, false],
    ]) {
      addFloweringBlossomTree(tx, tz, sc, pink);
    }
    for (const [lx, lz] of [
      [jx - 18, jz + 32], [jx + 18, jz + 32],
      [jx - 20, jz + 6], [jx + 20, jz + 6],
      [jx - 18, jz - 14], [jx + 18, jz - 14],
    ]) {
      addGardenLanternPost(lx,lz,lz!==jz+6,lx<jx?0:Math.PI);
    }
  }

  yield [0.13, '正在营建大相国寺与开封府'];
  // 大相国寺三进殿、东西配殿与万姓交易的场地。
  reserveBox(265,305,76,66);
  const daXiangguoRef=xiangguo(ctx,BIANLIANG_SPEC.cityGroundY);

  // 州桥西的府署沿用原来的门向与到达点，正堂、东西两案和后库均可进入。
  reserveBox(-255,305,50,52);
  const kaifengYamenRef=capitalPrefecture(ctx);

  // ★ (4) 左祖右社与准 T 字广场官署：景灵东宫/太庙 (+118, +295) & 景灵西宫/尚书省 (-118, +295)！
  {
    reserveBox(118, 295, 44, 48);
    buildSongImperialHall({ label:'太廟', role:'civil', x: 118, z: 295, width: 48, depth: 24, terraceH: 2.8, tiers: 2, wallH: 6.6, doubleEave: true, baseY: BIANLIANG_SPEC.cityGroundY });
    reserveBox(-118, 295, 44, 48);
    buildSongImperialHall({ label:'尚書省', role:'civil', x: -118, z: 295, width: 48, depth: 24, terraceH: 2.8, tiers: 2, wallH: 6.6, doubleEave: true, baseY: BIANLIANG_SPEC.cityGroundY });
  }

  yield [0.26, '正在布置戏台和沿河商铺'];
  // ★ (5) 潘楼、三大瓦肆勾栏（桑家瓦子/中瓦子/南城瓦肆）、青楼歌馆水巷、染坊大院与《清明上河图》商市！
  {
    riverHouses(ctx,reserveBox,buildSongCaiLouHuanMen);
    playhouseCourts(ctx,reserveBox,buildSongCaiLouHuanMen);

    // ★ 青楼水巷 (x=530) 与桑家瓦子街区细部肌理：沿岸雕石灯柱、矮白墙青瓦花栏与盛开桃李，彻底消除素灰地面条带！
    // Leave the approaches clear of the covered bridge at 62 and
    // the smaller arches at 110, 295 and 472. Face each lamp inwards.
    for(const [i,cz] of [-30,14,53,101,146,234,276,318,362,448].entries()){
      for(const side of [-1,1]){
        addGardenLanternPost(530+side*7.2,cz,i%3===1,side<0?0:Math.PI);
      }
    }
    for (const [bx, bz] of [[562, 232], [634, 248], [634, 344], [556, 355], [562, 54], [614, 154]]) {
      addFloweringBlossomTree(bx, bz, 1.15, (bx + bz) % 2 === 0);
    }
    // ⑤ 孙羊正店 (+135,+392)、任店 (-140,+210)、赵太丞家香药铺 (+420,+295) 与东郊虹桥「十千脚店」(+1615,+998) 彩楼欢门！
    buildSongCaiLouHuanMen(133.613, 400.36, {label:'孫羊正店', yaw: 0, scale: 1.02 });
    buildSongCaiLouHuanMen(-140, 246.114, {label:'任店', yaw: 0, scale: 1.02 });
    buildSongCaiLouHuanMen(430, 307.66, {label:'趙太丞家', scale: 0.96 });
    yield [0.4, '正在安排街巷客舍与染坊'];
    buildWaysideInns(ctx,reserveBox,buildSongCaiLouHuanMen);

    dyeworks(ctx,reserveBox);

    // The six riverfront sites use the same surveyed bank, walking
    // surface and boat motion as the original Zhouqiao quays (harbor.js).
    yield [0.5, '正在修建望火楼'];
    firePosts(ctx,reserveBox);
  }

  yield [0.59, '正在营建太学与礼乐广场'];
  // 太学文庙与礼乐广场分居街道两侧，中轴串起大成殿、泮池和圣像。
  let taixueWenmiaoRef = null;
  let confuciusPlazaRef = null;
  {
    reserveBox(220, 1055, 48, 52);
    taixueWenmiaoRef=academyTemple(ctx);

    reserveBox(220,1300,92,126);
    confuciusPlazaRef=ceremonialSquare(ctx);
  }

  yield [0.69, '正在营建开宝寺与天清寺双塔'];
  // 开宝寺八角琉璃塔与天清寺六角砖塔
  pagodaCourts(ctx,reserveBox,BIANLIANG_SPEC.cityGroundY);

  yield [0.77, '正在布置金明池与琼林苑'];
  // 金明池与琼林苑两座水心岛，通往宝津楼和闻喜宴。
  {
    westernLakes(ctx);

    raceTerrace(ctx);

    yield [0.85, '正在铺设城外园圃与马场'];
    buildOuterGardens(ctx,reserveBox);
    stableCourts(ctx,reserveBox);
  }

  yield [0.93, '正在布置城中府邸'];
  // ★ (10) 十二座王公官宦甲第（吴越王钱俶宅 / 尚书府第 / 枢密使府 / 翰林学士府）+ 州桥/大虹桥/马行街彩棚食肆长街！
  {
    residences(ctx,reserveBox);

    // The riverside trade rows are aligned after the streets and houses
    // have been placed. Shopkeepers and customers share their coordinates.
  }
  return {
    reservedLandmarks,
    reserveBox,
    buildSongCaiLouHuanMen,
    fanlouPlinthH,
    jiaofangDancers,
    jiaofangMusicians,

    kaifengYamenRef,
    daXiangguoRef,
    taixueWenmiaoRef,
    confuciusPlazaRef,
  };
}
