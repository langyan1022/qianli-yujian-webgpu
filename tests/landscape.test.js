import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createWorld} from '../src/world.js';

const scene=new THREE.Scene();
const world=createWorld(scene,{textures:false});
const landscape=world.landscape;
scene.updateMatrixWorld(true);
const ray=new THREE.Raycaster();

function terrainHeight(x,z){
  const candidates=landscape.surfaces.filter(surface=>x>=surface.min[0]&&x<=surface.max[0]&&z>=surface.min[2]&&z<=surface.max[2]);
  ray.set(new THREE.Vector3(x,500,z),new THREE.Vector3(0,-1,0));
  const hits=ray.intersectObjects(candidates.map(surface=>surface.mesh),false);
  return hits.length?hits[0].point.y:-.32;
}

function topHeight(object,x,z){
  ray.set(new THREE.Vector3(x,500,z),new THREE.Vector3(0,-1,0));
  const hit=ray.intersectObject(object,true)[0];
  assert.ok(hit,'实际几何应覆盖检查位置');
  return hit.point.y;
}

test('翠微湖实体地形收在石岸内侧，桥外及湖心岛一周不露泥滩',()=>{
  const {bank}=world.countyTown.cuiwei.survey;
  const {groundAt}=landscape;
  for(const p of bank){
    for(const d of [.129,.44,.98,1.76]){
      const x=p.x-p.nx*d,z=p.z-p.nz*d;
      assert.ok(groundAt(x,z)<-.07,[x,z]);
    }
  }
  for(let i=0;i<256;i++){
    const t=i*Math.PI/128;
    const x=104.2+7.391*Math.cos(t),z=931+8.984*Math.sin(t);
    assert.ok(groundAt(x,z)<-.07,[x,z]);
  }
  assert.ok(world.countyTown.moat.verge.pockets>=12);
});

test('桥面通过两端引桥连续连接实际岸面和道路',()=>{
  const bridge=landscape.bridge;
  for(const entrance of bridge.entrances){
    const ground=terrainHeight(entrance[0],entrance[2]);
    assert.ok(ground>.5);
    assert.ok(Math.abs(entrance[1]-ground)<.08);
    assert.ok(Math.abs(topHeight(bridge.deck,entrance[0]+(entrance===bridge.entrances[0] ? .001 : -.001),entrance[2])-ground)<.09);
    const road=landscape.roads.find(item=>item.samples.some(p=>Math.hypot(p[0]-entrance[0],p[2]-entrance[2])<.01));
    assert.ok(road,'桥头应有连接岸边的道路');
    assert.ok(Math.abs(topHeight(road.mesh,entrance[0],entrance[2])-ground)<.06);
  }
  for(let i=1;i<bridge.samples.length;i++){
    const a=bridge.samples[i-1],b=bridge.samples[i];
    assert.ok(Math.abs(b[1]-a[1])/(b[0]-a[0])<.17);
    if(i%4===0)assert.ok(Math.abs(topHeight(bridge.deck,b[0],b[2])-b[1])<1e-4);
  }
});

test('桥墩位于真实水道内且中央桥洞可以通过剑客',()=>{
  const bridge=landscape.bridge;
  for(const foot of bridge.pierFeet){
    assert.ok(terrainHeight(foot[0],foot[2])<.05);
    assert.ok(Math.abs(foot[0]-bridge.center[0])>=8);
  }
  for(const x of [-314,-310,-306]){
    ray.set(new THREE.Vector3(x,.1,bridge.center[2]),new THREE.Vector3(0,1,0));
    const hit=ray.intersectObject(world.bridge,true)[0];
    assert.ok(hit);
    assert.ok(hit.point.y>5.6);
    assert.ok(Math.abs(hit.point.y-bridge.centerClearance)<.02);
  }
});

test('房屋四角位于干燥岸面且实际地基包住地面高度',()=>{
  for(const building of landscape.buildings){
    const bounds=new THREE.Box3().setFromObject(building.foundation);
    for(const [x,z] of building.footprint){
      const ground=terrainHeight(x,z);
      assert.ok(ground>.5);
      assert.ok(bounds.min.y<=ground+.001);
      assert.ok(bounds.max.y>=ground);
      assert.ok(bounds.max.y-ground<(building.maxFoundationRise??.5));
    }
    const center=building.foundation.position;
    assert.ok(Math.abs(topHeight(building.foundation,center.x,center.z)-building.baseY)<1e-4);
  }
});

test('码头由岸面伸入江水并在水侧停船',()=>{
  const dock=landscape.dock;
  assert.ok(terrainHeight(dock.entrance[0],dock.entrance[2])>.5);
  assert.ok(Math.abs(topHeight(dock.deck,dock.entrance[0],dock.entrance[2]+.001)-terrainHeight(dock.entrance[0],dock.entrance[2]))<.08);
  assert.ok(terrainHeight(dock.end[0],dock.end[2])<0);
  const boat=world.boats.find(item=>item.userData.speed===0);
  assert.ok(boat);
  assert.ok(terrainHeight(boat.position.x,boat.position.z)<0);
  assert.ok(Math.hypot(boat.position.x-dock.end[0],boat.position.z-dock.end[2])<7);
});

test('瀑布实际网格沿下降沟槽流到江面',()=>{
  const waterfall=landscape.waterfall;
  const positions=waterfall.mesh.geometry.attributes.position;
  assert.ok(positions.count>waterfall.centerline.length*3,'瀑布应使用带横向宽度的分层网格');
  assert.ok(waterfall.centerline[0][1]>30);
  let previous=Infinity;
  for(const [x,y,z] of waterfall.centerline){
    assert.ok(y<=previous+.0001,'瀑布中心线必须一路向下');
    assert.ok(y-terrainHeight(x,z)>.02,'瀑布应贴在沟槽上方');
    assert.ok(y-terrainHeight(x,z)<.45,'瀑布不能悬空');
    previous=y;
  }
  assert.ok(previous<.6,'瀑布末端应到达江面附近');
  let minY=Infinity,maxY=-Infinity;
  for(let index=0;index<positions.count;index++){minY=Math.min(minY,positions.getY(index));maxY=Math.max(maxY,positions.getY(index));}
  assert.ok(maxY>30&&minY<.6);
});

test('山脚岸坡连续进入深水，碰撞高度匹配实际三角形',()=>{
  let coastSamples=0;
  for(const surface of landscape.surfaces){
    const geometry=surface.mesh.geometry,positions=geometry.attributes.position,index=geometry.index,edges=new Map();
    for(let face=0;face<index.count;face+=3){
      const ids=[index.getX(face),index.getX(face+1),index.getX(face+2)],heights=ids.map(i=>positions.getY(i));
      const low=Math.min(...heights),high=Math.max(...heights);
      assert.ok(high-low>1e-5||high<=-1||high>=.04,'近水面不能有大面积水平山底');
      for(let side=0;side<3;side++){
        const a=ids[side],b=ids[(side+1)%3],key=a<b?`${a},${b}`:`${b},${a}`;
        edges.set(key,(edges.get(key)||0)+1);
      }
      if(low<.4&&high>-.5){
        const x=ids.reduce((sum,i)=>sum+positions.getX(i),0)/3,z=ids.reduce((sum,i)=>sum+positions.getZ(i),0)/3,height=heights.reduce((sum,value)=>sum+value,0)/3;
        assert.ok(Math.abs(surface.heightAt(x,z)-height)<.035,'岸坡碰撞必须匹配可见几何');coastSamples++;
      }
    }
    for(const [edge,count]of edges){
      if(count!==1)continue;
      const endpoints=edge.split(',').map(Number);
      assert.ok(endpoints.every(i=>positions.getY(i)<-14.1),'岸坡上方不能存在未连接的网格边缘');
    }
  }
  assert.ok(coastSamples>10000);
});

test('水系与地貌严密自洽：所有舟楫竹筏浮标皆在真实水中，行旅皆在干岸，平阔烟波与千峰高峡疏密分明',()=>{
  const {groundAt}=landscape;
  for(const boat of world.boats){
    const g=groundAt(boat.position.x,boat.position.z);
    assert.ok(g<-.08,`船只必须在真实水中 (${boat.position.x.toFixed(1)}, ${boat.position.z.toFixed(1)} -> y=${g.toFixed(2)})`);
  }
  for(const shuttle of world.southShuttles){
    for(let step=0;step<=10;step++){
      const t=step/10;
      const sx=THREE.MathUtils.lerp(shuttle.from[0],shuttle.to[0],t);
      const sz=THREE.MathUtils.lerp(shuttle.from[1],shuttle.to[1],t);
      assert.ok(groundAt(sx,sz)<-.15,`南岸渡船航线必须全程位于水中 (${sx.toFixed(1)}, ${sz.toFixed(1)})`);
    }
  }
  for(const buoy of world.southBuoys){
    assert.ok(groundAt(buoy.mesh.position.x,buoy.mesh.position.z)<-.15,'航标浮灯必须位于水中');
  }
  for(const raft of world.riverRafts){
    assert.ok(groundAt(raft.group.position.x,raft.group.position.z)<-.15,'竹筏必须位于真实江水中');
  }
  for(const walker of world.riverWalkers){
    assert.ok(groundAt(walker.group.position.x,walker.group.position.z)>.5,'沿江行旅必须踩在干燥岸面上');
  }
  for(const walker of world.southWalkers){
    assert.ok(groundAt(walker.group.position.x,walker.group.position.z)>.5,'洲渚行人必须踩在干燥地面上');
  }
  // 平阔烟波段 (x=5900) 江心浩渺留白（连续 700m+ 纵深开阔江面）
  for(let z=-150;z<=600;z+=75){
    assert.ok(groundAt(5900,z)<-.15,`平阔烟波段 z=${z} 应为浩渺江面`);
  }
  // 千峰层叠段 (x=-2520) 南北群山夹江对峙
  let northPeak=-99,southPeak=-99;
  for(let z=-900;z<=-250;z+=40)northPeak=Math.max(northPeak,groundAt(-2520,z));
  for(let z=350;z<=950;z+=40)southPeak=Math.max(southPeak,groundAt(-2520,z));
  assert.ok(northPeak>120&&southPeak>80,`千峰层叠段应形成南北夹江高峡 (north=${northPeak.toFixed(0)}, south=${southPeak.toFixed(0)})`);
});

test('所有房屋地基与不规则大院严格避开瀑布溪涧与水体，且清溪县城与五座乡镇全部就位',()=>{
  const {groundAt}=landscape;
  const cascadePolylines=[];
  world.root.traverse(obj=>{
    if(!obj.isMesh||!obj.geometry?.attributes?.position)return;
    const isWaterfall=obj===landscape.waterfall.mesh||obj.name?.includes('waterfall')||obj.name?.includes('cascade');
    if(!isWaterfall)return;
    const pos=obj.geometry.attributes.position;
    // createWaterfallCascade 每行包含 4 个横向顶点，取中心均点作为溪瀑中心线
    const pts=[];
    for(let i=0;i+3<pos.count;i+=4){
      const cx=(pos.getX(i)+pos.getX(i+1)+pos.getX(i+2)+pos.getX(i+3))/4;
      const cz=(pos.getZ(i)+pos.getZ(i+1)+pos.getZ(i+2)+pos.getZ(i+3))/4;
      pts.push([cx,cz]);
    }
    if(pts.length>=2)cascadePolylines.push({name:obj.name||'main-waterfall',pts});
  });
  assert.ok(cascadePolylines.length>=5,`应检测到全卷所有瀑布溪涧网格 (实际=${cascadePolylines.length})`);

  const distToPolyline=(px,pz,pts)=>{
    let bestSq=Infinity;
    for(let i=1;i<pts.length;i++){
      const [ax,az]=pts[i-1],[bx,bz]=pts[i];
      const vx=bx-ax,vz=bz-az;
      const lenSq=vx*vx+vz*vz||1e-6;
      const t=Math.max(0,Math.min(1,((px-ax)*vx+(pz-az)*vz)/lenSq));
      const dx=px-(ax+vx*t),dz=pz-(az+vz*t);
      const dSq=dx*dx+dz*dz;
      if(dSq<bestSq)bestSq=dSq;
    }
    return Math.sqrt(bestSq);
  };

  let courtyardCount=0;
  for(const building of landscape.buildings){
    const checkPoints=[...building.footprint];
    if(building.courtyardFootprint?.length){
      courtyardCount++;
      checkPoints.push(...building.courtyardFootprint);
    }
    for(const [px,pz] of checkPoints){
      const g=groundAt(px,pz);
      assert.ok(g>=.5,`房屋或院落严禁浸入水体 (${px.toFixed(1)}, ${pz.toFixed(1)} -> y=${g.toFixed(2)})`);
      for(const cascade of cascadePolylines){
        const d=distToPolyline(px,pz,cascade.pts);
        assert.ok(d>=6.5,`房屋或院落严禁侵占瀑布溪流 ${cascade.name} (${px.toFixed(1)}, ${pz.toFixed(1)} -> dist=${d.toFixed(2)}m)`);
      }
    }
  }
  assert.ok(courtyardCount>=120,`应生成大批宽敞不规则农家大院 (实际=${courtyardCount})`);

  // 验证清溪县城与五座北宋草市乡镇全部建成且四门畅通
  assert.ok(landscape.countyTown,'清溪县城必须就位');
  assert.ok(landscape.marketTowns,'五座北宋乡镇必须就位');
  assert.ok(landscape.scroll.placedSites.some(s=>s.kind==='town'),'图鉴必须收录县城');
  assert.equal(landscape.scroll.placedSites.filter(s=>s.kind==='township').length,5,'图鉴必须收录全部五座乡镇');

  // 四座城门门洞高度 y ∈ [ground+0.8, ground+3.5] 范围内无阻挡碰撞盒，确保御剑自由穿城！
  for(const [gx,gz] of [[178,804],[178,968],[76,886],[280,886]]){
    const g=groundAt(gx,gz);
    assert.ok(g>1.2,`城门地面必须干燥平整 (${gx},${gz})`);
    const passY=g+2.1;
    const blocked=world.colliders.some(c=>
      c.type==='box'&&
      gx>=c.min[0]&&gx<=c.max[0]&&
      passY>=c.min[1]&&passY<=c.max[1]&&
      gz>=c.min[2]&&gz<=c.max[2]
    );
    assert.ok(!blocked,`清溪县城城门门洞 (${gx}, ${passY.toFixed(2)}, ${gz}) 必须畅通可御剑穿行`);
  }

  // 验证扩建后的清溪大县城四面环城护城河与穿城清溪河真实成河、舟楫通航！
  for(const [wx,wz,label] of [
    [59,852,'西护城河'],
    [297,920,'东护城河'],
    [118,787,'北护城河'],
    [216,985,'南护城河'],
    [138,920,'穿城清溪河西南段'],
    [212,840,'穿城清溪河状元楼段'],
  ]){
    const wg=groundAt(wx,wz);
    assert.ok(wg<-.15,`${label} (${wx},${wz}) 必须为真实通航深水河道 (实际=${wg.toFixed(2)}m)`);
  }
  assert.ok(landscape.countyTown.bridgeSpans.length>=6,'清溪县城必须具备四门护城拱桥与城内虹桥、州桥等跨水桥梁');
  assert.ok(landscape.countyTown.canalShuttles.length>=2,'城内穿城清溪河必须有摇橹乌篷船穿桥航行');

  // 验证渔村、河边、湖边点缀搁浅残破旧渔船、竹架晾晒渔网、四角扳罾大网！
  assert.ok(landscape.fisherfolk,'渔乡生活百态系统必须就位');
  assert.ok(landscape.fisherfolk.stats.brokenBoats>=8,`河湖岸与渔村旁应点缀搁浅破旧渔船 (实际=${landscape.fisherfolk.stats.brokenBoats})`);
  assert.ok(landscape.fisherfolk.stats.dryingNets>=8,`渔岸旁应点缀竹竿晾晒渔网 (实际=${landscape.fisherfolk.stats.dryingNets})`);
  assert.ok(landscape.fisherfolk.stats.dipNets>=5,`水畔应点缀四角扳罾渔网架 (实际=${landscape.fisherfolk.stats.dipNets})`);

  // 验证全卷所有道路均为宋式青石板路/河卵碎石路/乡野夯土路（严禁现代柏油路），且道路与稻田上严禁长草！
  assert.ok(landscape.roads.length>20,'全卷道路网必须就位');
  for(const r of landscape.roads){
    assert.equal(r.mesh.material?.userData?.isSongRoad,true,'道路材质必须采用宋代青石板/碎石/夯土肌理而非柏油色');
  }
  // 将人物视角移至水田与县城青石御街正上方刷新动态草环，验证稻田与路面上 0 株杂草！
  assert.ok(groundAt.paddyPlots?.length>=8,'水田地块空间索引必须就位');
  const testPaddy=groundAt.paddyPlots[0];
  landscape.paintedMeadows.update(0.016,new THREE.Vector3(testPaddy.cx,3.2,testPaddy.cz));
  assert.equal(landscape.paintedMeadows.isClearForMeadow(testPaddy.cx,testPaddy.cz),false,'稻田内部必须严禁长草');
  assert.equal(landscape.paintedMeadows.isClearForMeadow(178,915),false,'县城青石御街路面上必须严禁长草');
  const mTmp=new THREE.Matrix4(),pTmp=new THREE.Vector3();
  for(const ring of landscape.paintedMeadows.dynamicRings){
    for(let i=0;i<ring.count;i++){
      ring.getMatrixAt(i,mTmp);
      pTmp.setFromMatrixPosition(mTmp);
      assert.equal(groundAt.isInPaddy(pTmp.x,pTmp.z,0.4),false,`动态近景/中景花草严禁长入稻田 (${pTmp.x.toFixed(1)},${pTmp.z.toFixed(1)})`);
    }
  }

  // 验证全域地形具备真实缓丘起伏（绝非死板平地）、县城临江小高地望江木塔、十里桃林竹海果林与壮观芳甸花海全部就位
  let minPlainLand=Infinity,maxPlainLand=-Infinity;
  for(let px=-700;px<=1200;px+=65){
    for(let pz=820;pz<=1520;pz+=65){
      const h=groundAt(px,pz);
      if(h>1.5){
        minPlainLand=Math.min(minPlainLand,h);
        maxPlainLand=Math.max(maxPlainLand,h);
      }
    }
  }
  assert.ok(maxPlainLand-minPlainLand>8.5,`原野地形必须呈现丰富缓丘起伏而非大片死板平地 (落差=${(maxPlainLand-minPlainLand).toFixed(2)}m)`);

  assert.ok(landscape.pagodas?.primary,'清溪县城附近临江小高地观景木塔必须就位');
  const qingxiPagoda=landscape.pagodas.primary;
  const countyGateH=groundAt(76,886);
  assert.ok(qingxiPagoda.baseY>11.5&&qingxiPagoda.baseY-countyGateH>7.5,`望江木塔必须矗立于高于县城地面的临江小高地上 (塔基=${qingxiPagoda.baseY.toFixed(2)}m, 西门=${countyGateH.toFixed(2)}m)`);
  assert.ok(landscape.scroll.placedSites.some(s=>s.kind==='pagoda'),'图鉴必须收录临江木塔');
  assert.ok(landscape.scroll.placedSites.some(s=>s.kind==='flowerSea'),'图鉴必须收录芳甸花海');

  assert.ok(landscape.woodlands,'森林、竹林、桃花林、果树林与灌木丛造景必须就位');
  assert.ok(landscape.woodlands.stats.forestTrees>250,'应包含成片混交森林乔木');
  assert.ok(landscape.woodlands.stats.bambooCulms>400,'应包含成片潇湘竹海');
  assert.ok(landscape.woodlands.stats.peachTrees>200,'应包含十里桃花林');
  assert.ok(landscape.woodlands.stats.orchardTrees>85,'应包含农家硕果园');
  assert.ok(landscape.woodlands.stats.shrubs>350,'应包含丰富山野与水岸灌木丛');

  assert.ok(landscape.paintedMeadows,'Painted Valley 手绘感草地与缤纷花草地必须就位');
  assert.ok(landscape.paintedMeadows.flowerSeas.length>=3,'应包含三大壮观千亩芳甸花海');
  assert.ok(landscape.paintedMeadows.stats.grassTufts>800,'应铺展充沛茵茵柔草丛');
  assert.ok(landscape.paintedMeadows.stats.flowerClusters>3500,'应铺展漫山遍野四色缤纷花海草甸');

  // 验证树林与修竹海中的北宋干栏高脚屋及不规则柴扉竹篱小院全部就位且远离水体瀑布
  assert.ok(landscape.woodlandStilts,'林间干栏高脚屋与篱笆小院系统必须就位');
  assert.ok(landscape.woodlandStilts.count>=16,`应建成成规模的林间高脚屋聚落 (实际=${landscape.woodlandStilts.count})`);
  assert.ok(landscape.scroll.placedSites.some(s=>s.kind==='stiltHome'),'图鉴必须收录林居（林间高脚屋）');
  for(const site of landscape.woodlandStilts.sites){
    assert.ok(site.stiltLift>=1.65,`高脚屋必须具备真实高架空干栏立柱层高 (实际=${site.stiltLift.toFixed(2)}m)`);
    assert.ok(['branch','bamboo','stone-rail'].includes(site.fenceStyle),`林间篱笆小院必须采用自然树枝/青竹/山石木栏而非白墙 (实际=${site.fenceStyle})`);
    assert.ok(site.building.courtyardFootprint?.length>=8,'林间篱笆小院必须呈有机不规则多边形围合');
  }
});


