import {playhouses,rows} from './washe-plan.js';

// The stills are taken with the in-game camera. Fetch only the current
// view on opening the pause screen. There is no extra render pass.
export const districts=[
  ['坊巷',[
    ['well','银杏井巷','州桥北岸','沿树下的石板路进巷，白天可以找汲水人说话。'],
    ['courtyard','双院人家','天井与茶席','穿过木门，井边有茶席，后院种着时蔬。'],
    ['silk','城西染坊','晒布场','从两排晾架间穿过，去看染缸和新染的布。'],
    ['garden','南郊农舍','篱下菜园','顺着竹篱走，菜畦后面是柴垛和草屋。'],
    ['mooring','金水河埠','西城水巷','顺石阶下到水边，走过跳板登上乌篷船。'],
    ['water-street','水街廊桥','东城水巷','沿桥入街，入夜可在石栏旁看河灯从桥下漂过。'],
    ['commercial-street','州桥东市','茶铺与货摊','站在店家面前，按 X 搭话、Y 招手。'],
  ]],
  ['市井',[
    ['story','汴水清音','说书与鼓板','沿长凳中间走到台前。按 X 听书，按 Y 向说书人招手。'],
    ['quay','州桥水埠','渡口与商船','沿石阶走下水埠，过跳板找船家搭话。'],
    ['lanterns','汴河观灯','戌时放灯','入夜后到州桥畔，看河灯、天灯和焰火。'],
    ['market','十里御街','州桥夜市','沿御街低飞，入夜后看两岸灯火。'],
    ['fanlou','樊楼','东华门外','过彩楼欢门，寻樊楼五阁。'],
    ['washe','桑家瓦子','百戏台','沿看席中间的过道上前看抛丸，出门可去胡饼摊和书摊。'],
    ['royal-ditch','朱雀御沟','朱栏赏荷','沿朱栏北行看荷花。朱雀门正门夜间闭合，步行可走侧门。'],
    ['jiaofang','教坊司','霓裳露台','踏过莲池南桥上台看歌舞，北桥通往梨园正殿。'],
  ]],
  ['宫苑',[
    ['palace','宣德门','皇城正门','由御街向北，穿过门楼入宫。'],
    ['jinshui','金水御桥','宫前石拱','沿内金水河北行，过白石拱桥走到殿前。'],
    ['daqing','大庆殿','三层须弥座','从石阶拾级而上，近看殿前栏杆和斗拱。'],
    ['genyue','大内后苑','延福宫与艮岳','越过北墙和复道，俯看宫苑湖山。'],
    ['procession','御驾出巡','州桥观礼','随驾过州桥，近看幞头、朱袍和织锦华盖。移动或拖动可结束观礼。'],
    ['ironlake','开宝寺铁塔','五丈河畔','沿塔身御剑而上，俯看外城水道。'],
    ['open-halls','登堂入室','殿宇导览','选择樊楼、开封府或教坊司，从正门步入。','fanlou'],
  ]],
  ['城郭',[
    ['rainbow','大虹桥','东郊汴河','从桥头沿河飞，看漕船落桅过桥。'],
    ['bridge-fair','虹桥茶市','桥上茶摊','沿桥两侧逛摊，按 X 尝茶、Y 招手。入夜仍有茶点。'],
    ['green-ear','东郊麦田','虹桥北岸','沿田埂走到麦田边，白天按 X 问收成，按 Y 招手。'],
    ['jinming','金明池','西郊水殿','越过湖岸，循桥去看池中的殿宇。'],
    ['poor','蔡河人家','繁塔与茅舍','在东南外城寻繁塔，沿水路访村舍。'],
    ['nanxun','南薰门','外城瓮城','从护城河南岸北上，穿过外城正门。'],
    ['fourrivers','四河贯都','高空俯瞰','登高远望，在汴京城上方辨一辨四条河流。'],
    ['portal','乾坤金阵','宣德门上空','按 W 飞入传送阵，或按 G 选择其他世界。'],
  ]],
];

export const streetVisits=[
  ['courtyard',-286.355,677.579,Math.PI/2,-.053],
  ['silk',-360.436,683.684,1.529,-.051],
  ['garden',104.551,803.144,1.562,-.146],
  ['mooring',-871.428,116.126,0,-.223],
  ['water-street',516.928,222.04,Math.PI/2,.025],
  ['jinshui',48.024,126.372,0,-.011],
  ['royal-ditch',7.009,813.08,.148,-.119],
  ['jiaofang',335,13.517,0,-.057],
  ['story',-56.426,375.614,Math.PI,-.049],
  ['washe',playhouses[0].x,playhouses[0].z+rows.at(-1)+1.65,0,.042],
  ['bridge-fair',1653.291,1055.411,-1.558,-.073],
  ['green-ear',1672.927,995.379,2.694,-.133],
];

const stroke=(path)=>`<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${path}"/></svg>`;
const moon=stroke('M19 16A8.9 8.9 0 0 1 8 5a8.6 8.6 0 1 0 11 11ZM16 4v5m-2.5-2.5h5M20 9v2m-1-1h2');
const replay=stroke('M4 9a8.3 8.3 0 1 1-.2 5M4 4v5h5M10 8.8l5 3.2-5 3.2z');
const back=stroke('M20 19v-3a6 6 0 0 0-6-6H3m6-6-6 6 6 6');
const select=stroke('M2 12h5L12 7l5 5-5 5-5-5m5 0h10');
const jumpId=key=>key==='open-halls'?'bl-open-halls':'bl-jump-'+key;

function commands(weather){
  const transport=`
    <button id="bl-carriage-btn"><strong>乘车</strong><kbd>C</kbd></button>
    <button id="bl-boat-btn"><strong>泛舟</strong><kbd>B</kbd></button>
    <button id="bl-halls-btn">登堂入室 <kbd>I</kbd></button>
    <button id="bl-photo-btn">取景拍照 <kbd>O</kbd></button>
    <button id="bl-teleport-btn">传送阵 <kbd>G</kbd></button>`;
  const options=`
    <button id="bl-time-btn">时辰 <span></span><kbd>N</kbd></button>
    <button id="bl-clock-btn">时间流速 <span>流转</span><kbd>K</kbd></button>
    <label>天象 <select id="bl-weather-btn" aria-label="选择汴梁天象">
      <option value="auto">随四时流转</option>
      ${weather.map(p=>`<option value="${p.id}">${p.name} · ${p.windTag}</option>`).join('')}
    </select><kbd>T</kbd></label>
    <button id="bl-cam-btn">视角 <span>跟随</span><kbd>V</kbd></button>
    <button id="bl-speed-btn">御剑速度 <span>1.0×</span></button>
    <button id="bl-quality-btn">画质 <span>高</span></button>
    <button id="bl-audio-btn">声音 <span>开</span><kbd>M</kbd></button>
    <button id="bl-performance-btn" aria-pressed="false">显示帧率与显卡 <span>关</span></button>`;
  return [
    {title:'出行',photo:'water-street',text:'沿汴水泛舟，乘彩棚马车游街。按空格可自动行舟、巡城。',rows:5,content:transport},
    {title:'设置',photo:'lanterns',text:'按 N 切换时辰，按 K 让时间流转或停驻。按 U 隐藏或恢复界面。',rows:8,content:options},
  ];
}

export function cityGuide(host,signal,weather=[]){
  host.className='bl-pause-overlay';
  host.setAttribute('role','dialog');
  host.setAttribute('aria-modal','true');
  host.setAttribute('aria-labelledby','bl-guide-title');
  const features=commands(weather);
  const tags=[...districts.map(([name])=>name),...features.map(f=>f.title)];
  const tabs=tags.map((name,i)=>`<button id="bl-folio-${i}" role="tab" aria-controls="bl-places-${i}">${name}</button>`).join('');
  const lists=districts.map(([,sites],i)=>`
    <div id="bl-places-${i}" role="tabpanel" style="--places:${sites.length}" aria-labelledby="bl-folio-${i}" hidden>
      ${sites.map(([key,name,sub],j)=>`
        <button id="${jumpId(key)}" class="bl-place" data-at="${j}">
          <span>${name}</span><small>${sub}</small>${select}
        </button>`).join('')}
    </div>`).join('');
  const controls=features.map((item,index)=>{
    const i=districts.length+index;
    return `<div class="bl-command-list" id="bl-places-${i}" role="tabpanel"
      style="--places:${item.rows}" aria-labelledby="bl-folio-${i}" hidden>${item.content}</div>`;
  }).join('');
  host.innerHTML=`<div class="bl-guide">
    <div class="bl-guide-view">
      <img alt="" class="bl-guide-image">
      <div class="bl-place-caption" aria-live="polite" aria-atomic="true">
        <div><span class="bl-guide-seal" aria-hidden="true">汴京</span><strong></strong></div>
        <p></p>
      </div>
    </div>
    <div class="bl-guide-index">
      <header><h2 id="bl-guide-title">东京游录</h2>
        <button id="bl-resume-btn"><kbd>Esc</kbd>继续游览</button>
      </header>
      <div class="bl-guide-tabs" role="tablist" aria-label="游览分区">${tabs}</div>
      <div class="bl-guide-lists">${lists}${controls}</div>
      <footer>
        <button id="bl-jump-night">${moon}入夜</button>
        <button id="bl-replay-intro">${replay}重看开场</button>
        <button id="bl-pause-return">${back}返回千里江山</button>
      </footer>
    </div>
  </div>`;
  const get=q=>host.querySelector(q);
  const tabList=[...host.querySelectorAll('[role="tab"]')];
  const pages=[...host.querySelectorAll('[role="tabpanel"]')];
  const image=get('.bl-guide-image'),view=get('.bl-guide-view');
  const name=get('.bl-place-caption strong'),line=get('.bl-place-caption p');
  const current=tags.map(()=>0);
  let page=0,last,prior;
  function preview(button){
    if(!button||last===button||!host.classList.contains('open')||button.parentNode!==pages[page])return;
    const i=Number(button.dataset.at);
    current[page]=i;
    const [id,title,,desc,photo=id]=districts[page][1][i];
    last?.removeAttribute('data-active');
    button.dataset.active='';
    last=button;
    name.textContent=title;
    line.textContent=desc;
    image.src='/assets/bianliang-views/'+photo+'.jpg';
    view.classList.remove('missing-view');
  }
  image.addEventListener('error',()=>view.classList.add('missing-view'),{signal});
  function turn(i,focus=false){
    page=(i+pages.length)%pages.length;
    pages.forEach((p,j)=>{
      p.hidden=page!==j;
      tabList[j].setAttribute('aria-selected',String(page===j));
      tabList[j].tabIndex=page===j?0:-1;
    });
    const item=features[page-districts.length];
    if(item){
      last?.removeAttribute('data-active');
      last=null;
      name.textContent=item.title;
      line.textContent=item.text;
      image.src='/assets/bianliang-views/'+item.photo+'.jpg';
      view.classList.remove('missing-view');
    }else preview(pages[page].children[current[page]]);
    if(focus)tabList[page].focus();
    pages[page].children[current[page]].scrollIntoView({block:'nearest'});
  }
  for(const [i,t] of tabList.entries())t.addEventListener('click',()=>turn(i),{signal});
  for(const event of ['pointerover','focusin','click']){
    host.addEventListener(event,e=>preview(e.target.closest('.bl-place')),{signal});
  }
  host.addEventListener('keydown',e=>{
    if(e.altKey||e.metaKey||e.ctrlKey)return;
    if(e.target.tagName==='SELECT'&&e.code!=='Tab'&&e.code!=='Escape'){
      e.stopPropagation();
      return;
    }
    if(e.code==='Space'){
      e.stopPropagation();
      return;
    }
    if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Tab','Home','End'].includes(e.code))return;
    e.stopPropagation();
    e.preventDefault();
    const rows=[...pages[page].querySelectorAll('button,select')];
    if(e.code==='Tab'){
      const buttons=[...host.querySelectorAll('button,select')].filter(b=>b.tabIndex>=0&&!b.closest('[hidden]'));
      buttons[(buttons.indexOf(e.target)+(e.shiftKey?-1:1)+buttons.length)%buttons.length].focus();
    }else if(e.code==='ArrowLeft'||e.code==='ArrowRight'){
      turn(page+(e.code==='ArrowRight'?1:-1),true);
    }else{
      const row=rows.indexOf(e.target);
      const next=e.code==='Home'?0:e.code==='End'?rows.length-1:
        row<0?current[page]:row+(e.code==='ArrowDown'?1:-1);
      rows[(next+rows.length)%rows.length].focus();
    }
  },{signal});
  return {
    sync(open){
      if(open){
        if(!host.contains(document.activeElement))prior=document.activeElement;
        turn(page);
        get('#bl-resume-btn').focus({preventScroll:true});
      }else if(host.contains(document.activeElement)){
        document.activeElement.blur();
        prior?.focus({preventScroll:true});
      }
    },
  };
}
