import {MAP,SCENERY} from './config.js';

function buildCourse(world,entries){
  const groundAt=world.landscape.groundAt;
  return entries.map((entry,index)=>{
    const previous=index===0?MAP.start:entries[index-1].position;
    const dx=entry.position[0]-previous[0],dz=entry.position[2]-previous[2],length=Math.hypot(dx,dz);
    if(length<1)throw new RangeError(`Flight gate ${entry.id} requires a horizontal approach.`);
    if(entry.position[1]<groundAt(entry.position[0],entry.position[2])+2.7)throw new RangeError(`Flight gate ${entry.id} intersects the terrain.`);
    return {...entry,legDistance:Math.hypot(...entry.position.map((value,axis)=>value-previous[axis])),gate:{width:entry.radius,height:entry.radius,normal:[dx/length,0,dz/length]}};
  });
}

export function createFlightRoutes(world){
  const bridge=world.landscape.bridge,bridgeHeight=Math.min(2.6,bridge.centerClearance-3);
  const bridgeGate={id:'bridge',name:'掠水穿桥',tip:'按 Q 降到 2–3 米，穿过桥洞后的光门',position:[bridge.center[0],bridgeHeight,bridge.center[2]-10],radius:2,height:2,crossing:{x:bridge.center[0],z:bridge.center[2],halfWidth:10,ceiling:bridge.centerClearance-2.62}};
  const beginner=[
    {id:'departure',name:'随鹤出发',tip:'按住 W，穿过前方淡金色光门',position:[-250,34,140],radius:8,height:8},
    bridgeGate,
    {id:'peak',name:'直上青峰',tip:'空格升高，飞过青峰上方的光门',position:[SCENERY.mainPeak[0],172,SCENERY.mainPeak[2]],radius:8,height:8},
    {id:'islets',name:'掠过洲渚',tip:'俯冲接近洲渚，减速穿过光门',position:[SCENERY.islets[0],10,SCENERY.islets[1]],radius:8,height:8},
    {id:'shore',name:'晴沙收剑',tip:'沿江疾飞，穿过水岸前的最后一道光门',position:[535,15,145],radius:8,height:8},
  ];
  const waterside=[
    {id:'water-start',name:'江湾试锋',tip:'保持低空，瞄准光门中央补充剑气',position:[-250,18,130],radius:6,height:6},
    {...bridgeGate},
    {id:'bridge-exit',name:'出桥回风',tip:'穿桥后转向右前方，沿水道升至 10 米',position:[-215,10,-50],radius:6,height:6},
    {id:'river-bend',name:'侧身转湾',tip:'沿江右转，松开 Shift 调整穿门角度',position:[-80,8,45],radius:6,height:6},
    {id:'island-water',name:'一线横江',tip:'平稳贴水，穿门后继续向东',position:[100,9,20],radius:6,height:6},
    {id:'southern-channel',name:'折向晴波',tip:'向右前方转弯，留出足够剑气',position:[270,7,90],radius:5.5,height:5.5},
    {id:'eastern-channel',name:'回风掠影',tip:'向左前方收束转向，穿过江面光门',position:[420,10,20],radius:6,height:6},
    {id:'water-finish',name:'渔岸归帆',tip:'升高到屋檐之上，穿过最后一道光门',position:[570,16,165],radius:6,height:6},
  ];
  const cloudsea=[
    {id:'cloud-start',name:'江上起势',tip:'穿过江面高处光门，积蓄剑气向东',position:[120,70,120],radius:10,height:10},
    {id:'eastern-flight',name:'横江逐云',tip:'朝东岸疾飞，升高到 140 米',position:[650,140,100],radius:10,height:10},
    {id:'cloud-approach',name:'入云长风',tip:'沿山前开阔水域抬升，保持连续穿门',position:[1150,230,-100],radius:10,height:10},
    {id:'blue-ridge',name:'青岭凌空',tip:'越过山肩，升至 340 米穿门',position:[1450,340,-420],radius:10,height:10},
    {id:'high-current',name:'借风登天',tip:'精准穿门补气，继续攀升至 440 米',position:[1850,440,-510],radius:10,height:10},
    {id:'cloud-crown',name:'云海问剑',tip:'升至 550 米，从高峰云层间穿过',position:[2200,550,-620],radius:10,height:10},
    {id:'peak-turn',name:'回首千峰',tip:'沿东岭转向，准备向开阔江面俯冲',position:[2480,550,-540],radius:10,height:10},
    {id:'cloud-dive',name:'俯冲入江',tip:'沿江方向俯冲，接近光门时收住高度',position:[2550,140,80],radius:10,height:10},
    {id:'cloud-finish',name:'长风归岸',tip:'向右后方转向水面，以精准穿门结束航程',position:[2200,22,450],radius:8,height:8},
  ];
  return [
    {id:'beginner',name:'初入江山',description:'5 道光门 · 穿桥、越峰与俯冲，掌握御剑节奏',start:[...MAP.start],course:buildCourse(world,beginner),medalTimes:{gold:80,silver:115,bronze:160}},
    {id:'waterside',name:'江上回风',description:'8 道光门 · 贴水转弯与窄桥穿行，考验精准控制',start:[...MAP.start],course:buildCourse(world,waterside),medalTimes:{gold:80,silver:120,bronze:170}},
    {id:'cloudsea',name:'云海问剑',description:'9 道光门 · 飞向 550 米云海，越过东岭后俯冲归江',start:[...MAP.start],course:buildCourse(world,cloudsea),medalTimes:{gold:210,silver:300,bronze:420}},
  ];
}

export function createFlightCourse(world){return createFlightRoutes(world)[0].course;}

