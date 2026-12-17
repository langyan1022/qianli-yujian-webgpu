import {houses,hall} from './panlou-plan.js';
import {rowsOfStalls} from './street-stalls.js';

// Flower bowls, books, silk samples, provisions and tea below the
// jeweller. Leave both stair aprons and the centre aisle clear.
const tables=[
  [
    ['book','舊書小鋪','这是汴水边上几家铺子的图。你站的这地方，画家也来过。','上头缺了一角，我给你裁张熟纸补起来。'],
    ['flower','洛陽名花','水刚换过。挑朵半开的，簪上鬓，等过了桥就开足了。','要送人么？我拿湿绵裹住花脚，走上半日也不蔫。'],
    ['scent','合香鋪','这盒里收的都是落花。掀盖时轻些，香末细得很。','香饼搁到衣箱底下，到了秋天打开，还认得出春日的气味。'],
    ['steam','棗泥蒸餅','五更起来揉的面，头一笼先卖给了挑花担的。','枣核都剔了，给小孩子也吃得。'],
  ],[
    ['porcelain','青瓷花器','瓶口窄，插一枝就足了。花多了，得用那只大肚的。','试试放在窗下，你看釉里这一层青。'],
    ['silk','繡巾羅帕','楼上的簪花尖，收起来先用帕子包好。','这条绣的双燕，翅膀尖上还留了两针没收呢。'],
    ['fruit','新到林檎','船家天才亮就送来了，果子上还挂着叶。','捡几颗小的带去，路上解渴。'],
    ['tea','潘樓茶湯','眼下是花市，来得正好，坐下吃口茶再挑。','听楼上拨算盘，今儿收了好几匣珠子。'],
  ],
];

export function panlouMarket(){
  const p=houses.find(site=>site.id==='pan');
  const lanes=[[11.783,[7.557,13.102,18.736,24.251].map(v=>v+p.z)]];
  return rowsOfStalls(p,hall.base+hall.yard,lanes,tables,84800,'panlou');
}
