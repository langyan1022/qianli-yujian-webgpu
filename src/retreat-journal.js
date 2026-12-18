// Only the most recent moment of each kind is kept. Reading a book doesn't
// award anything, advance a clock, or demand a trip to finish a collection.
const key='qianli-tinglan-journal-v1';
const notes={
  home:['归来','过花门，拂去衣上尘。','倚窗听水，忘了时辰。'],
  bamboo:['竹影','斜阳过竹篱。','半窗青影，摇了一下午。'],
  strings:['弦外','风从弦上过。','曲终还听见，渡口一声橹。'],
  supper:['家常','小灶煨着粥，竹箸两三双。','揭开锅盖，白雾里一院春。'],
  window:['闲茶','手里的茶凉了。','远山还在杯底。'],
  bask:['藤下','把躺椅挪到花荫里。','合眼是风，睁眼是云。'],
  night:['月下','看月亮缓缓绕过屋角。','夜里，连水声也近了。'],
  rain:['檐雨','雨点落上芭蕉。','一滴碰在盏沿，溅湿了袖口。'],
  snow:['初雪','檐上落了雪。','我坐了许久，看白了远山。'],
  garden:['花事','添一壶水，洗净几片新叶。','枝上花开，正好临窗。'],
  pier:['临流','竹竿垂在水面。','等鱼的时候，倒看饱了山。'],
  release:['放归','收了鱼线，轻轻松手。','一尾游鱼，带走半江倒影。'],
  scroll:['留景','把路上的风景挂进屋里。','日后掀帘，又是一程。'],
  company:['对饮','妙依捧杯，问这茶如何。','我说好。她笑说，还未喝呢。'],
  stand:['并肩','花影里，两个人的脚步。','走得慢些，路便长些。'],
  flight:['同御','一柄剑，两个人。','风吹起衣袖，云从脚下过。'],
  carriage:['车辙','车过长街。','我和妙依隔帘看人来人往。'],
  boat:['同舟','与妙依并坐船头。','一句话说完，青山已过肩。'],
  huaguo:['花果山','山上有瀑，林中有猿。','妙依说，衣上沾了水雾。'],
  bianliang:['汴梁','同游东京城。','过桥回首，楼台枕着一河水。'],
  crimsonLoong:['龙谷','与妙依御剑穿过山谷。','谷里红枫，远望如霞。'],
};
const light=['夜深','拂晓','清晨','日中','午后','薄暮','入夜','夜深'];
const valid=r=>r&&Object.hasOwn(notes,r.id)&&Number.isInteger(r.period)&&r.period>=-1&&r.period<8;

export function openJournal(storage){
  let pages=[];
  function reload(){
    try{
      const row=JSON.parse(storage?.getItem(key));
      if(Array.isArray(row))pages=row.filter(valid).slice(0,16);
    }catch{/* An unreadable record doesn't block the desk. */}
  }
  reload();
  function record(id,hour){
    if(!Object.hasOwn(notes,id))return;
    const period=Number.isFinite(hour)?Math.floor(((hour+24)%24)/3):-1;
    if(pages[0]?.id===id&&pages[0].period===period)return;
    pages=pages.filter(p=>p.id!==id);
    pages.unshift({id,period});
    if(pages.length>16)pages.length=16;
    try{storage?.setItem(key,JSON.stringify(pages));}catch{/* Keep this visit in memory. */}
  }
  function remember(spot,state){
    const {weather={},dayNight={}}=state;
    const hour=dayNight.hour;
    const id=spot.kind==='garden'?'garden':spot.id;
    record(id,hour);
    if(id==='bask'||id==='window'){
      if(weather.snow>.11)record('snow',hour);
      else if(weather.rain>.14)record('rain',hour);
      else if(hour>=18.8||hour<5)record('night',hour);
    }
  }
  function entries(){
    reload();
    const spreads=[...pages,{id:'home',period:-1},{id:'bamboo',period:-1}];
    return spreads.map(({id,period})=>{
      const [title,first,second]=notes[id];
      return {id,title,first,second,light:light[period]??'听澜'};
    });
  }
  return {record,remember,entries,reload};
}
