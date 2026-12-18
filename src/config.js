import {eastSea} from './realm-links.js';
import {home} from './world/retreat-plan.js';

export const MAP = { start: [-250, 28, 200] };

export const WORLD_BOUNDS = { min:[-9600,1.8,-2680], max:[11400,700,2240] };

export const FLIGHT = { minSpeed:0, cruiseSpeed:32, boostSpeed:96, overdriveSpeed:150, liftSpeed:20, turnRate:1.22 };

export const INTRO_TIMING = Object.freeze({
  unfoldStart:.3,unfoldEnd:2.6,fillStart:4.4,panStart:6,panEnd:16,
  titleStart:18,end:22,panRamp:.8,
});

export const SCENERY = {
  bridge:{x:-310,z:-35,width:90,height:8},
  village:[-365,-75],
  mainPeak:[-170,130,-240],
  islets:[90,-60],
  waterfall:[440,105,-200],
};

export const BAMBOO_VILLAGE=Object.freeze({
  id:'qingxi-west-bamboo-village',name:'清溪竹村',cx:-62,cz:922,
});

export const LANDMARKS = [
  {id:'retreat',name:home.name,description:'月门外一竿江水，廊下半盏新茶。',position:[home.x,home.y,home.z],radius:35},
  {id:'river',name:'江上',description:'远山与江面之间，自由御剑。',position:[-250,28,200],radius:110},
  {id:'bridge',name:'长桥春渡',description:'桥亭跨水，小舟往来。',position:[-310,26,-35],radius:80},
  {id:'peaks',name:'千峰青翠',description:'石青覆顶，层峦接天。',position:[-170,145,-240],radius:100},
  {id:'islets',name:'平洲远水',description:'越过洲渚，江面渐宽。',position:[90,18,-60],radius:100},
  {id:'falls',name:'飞泉入江',description:'溪流穿过山肩，汇入大江。',position:[440,78,-200],radius:100},
  {id:'countyTown',name:'清溪县城',tier:'city',description:'四面护城碧水环抱，清溪穿城过虹桥州桥，十字青石御街彩楼酒肆鳞次栉比。',position:[178,38,886],radius:210},
  {id:'pagoda',name:'望江木塔',description:'县城西畔临江翠微高地，八角五层六檐楼阁木塔凌云矗立，飞近可赏榫卯斗拱展构。',position:[-8,36,798],radius:115},
  {id:'flowerSea',name:'芳甸花海',description:'连绵缓丘漫山铺展四色春花草海，蜿蜒乡野小径穿花而过，近清远朦宛若画卷。',position:[-112,22,886],radius:140},
  {id:BAMBOO_VILLAGE.id,name:BAMBOO_VILLAGE.name,description:'西郊的茶户正忙着拣新芽。篱门开着，进去坐坐吧。',position:[BAMBOO_VILLAGE.cx,7,BAMBOO_VILLAGE.cz],radius:38},
  {id:'stiltHermitage',name:'竹林山居',description:'修竹与苍翠山林掩映之下，干栏高脚草堂凭栏架空，柴扉竹篱小院野趣盎然。',position:[18,22,868],radius:85},
  {id:'peachGrove',name:'春郊桃林',description:'芳草鲜美，落英缤纷，十里绯桃疏影横斜与缤纷花草地掩映缓丘。',position:[356,20,862],radius:115},
  {id:'marketTown',name:'柳溪草市',tier:'town',description:'南麓乡集古镇，镇口牌坊古槐掩映，廊棚墟市百货云集。',position:[515,24,1085],radius:125},
  {id:'bay',name:'晴沙渔岸',description:'沿着沙岸，看看远处的渔舟。',position:[560,16,180],radius:100},
  {id:'westIsles',name:'西浦连洲',description:'江流分合，水乡沿岸铺展。',position:[-1730,30,410],radius:360},
  {id:'cloudPeak',name:'云海叠嶂',description:'穿过云层，俯瞰连绵青峰。',position:[-2470,500,-690],radius:420},
  {id:'lakeBridge',name:'双洲石桥',description:'长桥连接两岸，水面倒映山色。',position:[1640,42,212],radius:280},
  {id:'mountainHamlet',name:'松溪山居',description:'依山而建的房舍，由石阶通往江岸。',position:[1115,55,-232],radius:105},
  {id:'eastHamlet',name:'云岭人家',description:'松林之间，小径连接村舍与渡口。',position:[2560,115,-415],radius:125},
  {id:'eastPeak',name:'东岭仙峰',description:'群峰在云雾之间展开。',position:[2400,550,-665],radius:450},
  {id:'farRiver',name:'万顷烟波',description:'沿开阔江面，远游画卷东南。',position:[2700,80,700],radius:420},
  {id:'zixiaAbbey',name:'太虚紫霞观',description:'深山云霞间玄门道院，八卦丹墀香烟袅袅，羽衣道人凭栏观云。',position:[-1490,74,-445],radius:120},
  {id:'yunmenStrait',name:'云门穿山峡',description:'劈山贯通南北水系的险峻水道，五桅货运宝船与重檐客运楼船扬帆穿峡往来。',position:[-3680,46,-420],radius:240},
  {id:'yunshuoCity',name:'云朔军州城',tier:'city',description:'北境三叠磐石高台边防军州雄城，背倚重峦东临飞瀑深涧，下设宝船海埠，上架飞云虹桥通望海孤峰。',position:[-2640,48,-1615],radius:260},
  {id:'jinxiWaterCity',name:'锦溪州城',tier:'city',description:'《平江图》规制江南望州大城（面积逾清溪县城五倍），五纵五横水巷穿十八道水陆城门，子城州衙与五十余座古桥下百舸争流。',position:[4360,42,1010],radius:320},
  {id:'lingyanTemple',name:'灵岩古刹',description:'深山古柏千年银杏掩映禅寺，七级舍利佛塔耸入烟岚，晨钟暮鼓梵音悠远。',position:[-222,92,-218],radius:130},
  {id:'qingchengAbbey',name:'青城玄真宫',description:'绝壑云松间重檐三清道宫，石阶百折通幽，羽客凭栏观瀑。',position:[-642,92,-322],radius:130},
  {id:'xisaiTown',name:'西塞船驿镇',tier:'town',description:'西塞通津海峡重镇，临水设官营造船船台与烽堠戍楼。',position:[-8610,26,-435],radius:150},
  {id:'diecuiTown',name:'叠翠梯田集',tier:'town',description:'山阴叠台古集，后山七叠月牙水镜梯田随等高线环抱山梁，东设飞泉双水车。',position:[-1120,32,-1635],radius:150},
  {id:'crimsonLoongValley',name:'翠嶂潜龙渊',tier:'wonder',description:'群峰环抱澄澈高山碧潭，潭上悬立流光太极秘境金阵，御剑入阵即破空进入独立《赤龙》洞天秘境。',position:[5376,48,-1555],radius:240},
  {id:'eastSea',name:'东海尽头',tier:'wonder',description:'海雾里，几缕白瀑挂在青峰下。桃花逐浪而来，循金阵可入花果山。',position:[eastSea.x,eastSea.altitude,eastSea.z],radius:254},
  {id:'peachBlossomIsland',name:'东海桃花岛',tier:'wonder',description:'自南岸桃花渡循白桃入阵，过月洞门便是清音竹庄。西边石坛可观剑，东上弹指峰可听箫。',position:[10420,42,192],radius:380},
  {id:'yanziwu',name:'燕子坞·参合庄',tier:'wonder',description:'姑苏五岛星罗万顷荷荡，中岛三进坐北朝南参合庄气象恢弘，南探双层听香水榭，西峙三层还施水阁，东筑琴韵小筑，南点曼陀茶花屿。',position:[3636,24,1085],radius:330},
  {id:'mistyAncientForest',name:'苍云迷踪密林',tier:'wonder',description:'百年板根古樟、苍松与万竿幽篁遮天蔽日，丁达尔晨曦穿透树冠洒入松风弈剑亭，梅花灵鹿漫步苔径。',position:[-620,26,1210],radius:180},
  {id:'qingxiCamp',name:'清溪演武大营',tier:'wonder',description:'城南郊外北宋禁厢驻防大营，尖桩排栅鹿角森严，点将崇台帅旗猎猎，步人甲长枪方阵、射圃与战马厩齐备。',position:[88,22,1108],radius:135},
  {id:'bailuAcademy',name:'白鹿松风书院',tier:'wonder',description:'背倚苍松南山、北揖万里大江的北宋四大书院规制讲学圣地，乌头牌坊后设半月泮池、瑞雪白鹿雕、明伦讲堂与十二青衫学子执简听讲。',position:[1320,18,952],radius:175},
  {id:'haimenLighthouse',name:'望海航标石塔',tier:'wonder',description:'东海岬角耸立泉州六胜塔规制五层八角仿木花岗岩航标灯塔，塔顶赤焰长明指引海丝宝船，崖下临水渔澳高挂六排透空菱纹大渔网，木栈渔埠直探沧海。',position:[7925,34,836],radius:180},
  {id:'haimenTown',name:'海门望潮镇',tier:'town',description:'东北海隅临海高崖古镇，崖端耸立重檐望潮海神阁，崖下青石渔埠双栈入海、渔舟唱晚。',position:[8120,36,-1585],radius:160},
];





