// The play surface keeps just the map, the current travel command and
// pause. Reuse these actions from the folio, including the touch controls.
import {walkingVisits} from './world/walking-visits.js';
import {WEATHER_MODE_ORDER,WEATHER_PRESETS} from './weather-system.js';

import {map,walk,air,menu} from './play-glyphs.js';

export const playTools=`
  <nav class="top-controls" aria-label="游览菜单">
    <button class="map-toggle" data-action="map" aria-expanded="false" aria-keyshortcuts="Tab" title="开合舆图（Tab）">${map}<span>舆图</span></button>
    <button class="walk-mode-button" data-action="walkMode" aria-pressed="false" aria-keyshortcuts="F" title="漫步或御剑（F）">${walk}${air}<span>漫步</span></button>
    <button class="open-folio" data-action="pause" aria-haspopup="dialog" aria-controls="rest-folio" aria-keyshortcuts="Escape" title="暂停并打开菜单（Esc）">${menu}<span>菜单</span></button>
  </nav>
  <span class="fps-badge" hidden>0 FPS</span>`;

const routeTabs=[['visit','游历'],['quest','逐鹤'],['album','图册'],['settings','设置']];
function tab([id,label],i){
  return `<button id="bookmark-${id}" role="tab" type="button" data-leaf="${id}" aria-selected="${!i}" aria-controls="leaf-${id}" tabindex="${i?-1:0}">${label}</button>`;
}

export const folio=`
  <section class="menu-backdrop" role="dialog" aria-modal="true" aria-labelledby="rest-title" id="rest-folio">
    <div class="menu-card scroll-folio">
      <header class="folio-head">
        <h2 id="rest-title">歇剑</h2>
        <p class="pause-location">停在江上</p>
        <button class="menu-primary" data-action="resume">继续游览 <kbd>Esc</kbd></button>
      </header>
      <div class="bookmarks" role="tablist" aria-label="游览菜单">${routeTabs.map(tab).join('')}</div>
      <div class="folio-pages">
        <section id="leaf-visit" role="tabpanel" aria-labelledby="bookmark-visit">
          <div class="folio-spread">
            <div>
              <h3>落地漫步</h3>
              <div class="walk-stops">
                <button data-action="visitTea">竹村访茶</button>
                ${walkingVisits.map(({id,name})=>`<button data-visit="${id}">${name}</button>`).join('')}
              </div>
            </div>
            <div>
              <h3>出行</h3>
              <button class="menu-choice" data-action="companion" aria-pressed="false" aria-keyshortcuts="L" hidden><strong>邀安妙依同游</strong><kbd>L</kbd></button>
              <button class="menu-choice" data-action="eastSea">东海寻山 <small>花果山金阵</small></button>
              <button class="menu-choice halls-button" data-action="enterableHalls">走进殿宇 <kbd>I</kbd></button>
              <button class="menu-choice" data-action="walkMode">漫步或御剑 <kbd>F</kbd></button>
              <button class="menu-choice boat-mode-button" data-action="boatMode" aria-pressed="false"><strong>泛舟</strong><kbd>B</kbd></button>
              <button class="menu-choice" data-action="coachMode" aria-pressed="false" aria-keyshortcuts="K"><strong>驾车</strong><kbd>K</kbd></button>
              <button class="menu-choice" data-action="teleport">寻找传送阵 <kbd>G</kbd></button>
              <button class="menu-choice" data-action="home">回到江面</button>
            </div>
          </div>
          <p class="folio-note">走近乡人　<kbd>X</kbd> 搭话　<kbd>Y</kbd> 招手</p>
        </section>
        <section id="leaf-quest" role="tabpanel" aria-labelledby="bookmark-quest" hidden>
          <div class="folio-spread">
            <div>
              <h3>循鹤穿门</h3>
              <p class="folio-copy">跟随白鹤，依次穿过五座光门。越靠近门心，得分越高。连续穿门可积攒剑气。</p>
              <button class="menu-choice routes-button" data-action="routes" aria-haspopup="dialog">选择路线 <small>入门、贴水、云海</small></button>
              <button class="menu-choice" data-action="restart">重新逐鹤</button>
            </div>
            <div>
              <h3>自在御剑</h3>
              <p class="folio-copy">自由游览时收起光门，停下来看山，或沿江寻找下一处传送阵。</p>
              <button class="menu-choice free-toggle" data-action="freeFlight" aria-pressed="false">切换为自由游览</button>
              <button class="menu-choice" data-action="replay">重看开场</button>
            </div>
          </div>
          <div class="folio-journey">
            <p class="seek-progress" hidden>寻胜 <span class="seek-count">0</span> / <span class="seek-total">0</span></p>
            <p class="cultivation" hidden><span class="cultivation-realm">初入江山</span><span class="cultivation-xp"></span><i class="cultivation-bar"><b></b></i></p>
          </div>
        </section>
        <section id="leaf-album" role="tabpanel" aria-labelledby="bookmark-album" hidden>
          <div class="folio-image" aria-hidden="true"></div>
          <div class="folio-spread">
            <div>
              <button class="menu-choice photo-button" data-action="photo">取景拍照 <kbd>O</kbd></button>
              <button class="menu-choice" data-action="gallery">取景册</button>
            </div>
            <div>
              <button class="menu-choice codex-button" data-action="codex" aria-expanded="false">山水图鉴</button>
              <button class="menu-choice" data-action="viewPainting">赏原画</button>
            </div>
          </div>
          <p class="folio-note">王希孟《千里江山图》　图源 Wikimedia Commons　题字字体 马善政 · SIL OFL</p>
        </section>
        <section id="leaf-settings" role="tabpanel" aria-labelledby="bookmark-settings" hidden>
          <div class="folio-spread">
            <div>
              <h3>天时与视野</h3>
              <button class="menu-choice" data-action="almanac" aria-haspopup="dialog">画历 <span class="rest-date"></span><kbd>,</kbd></button>
              <button class="menu-choice daynight-button" data-action="dayNight">时辰 <span class="rest-time">辰巳晴翠</span><kbd>N</kbd></button>
              <label class="weather-setting weather-button">天象 <span class="rest-weather"></span>
                <select class="weather-select" aria-label="固定天象或自动流转">
                  <option value="auto">自动流转</option>
                  ${WEATHER_MODE_ORDER.map(id=>`<option value="${id}">${WEATHER_PRESETS[id].label.split(' · ')[0]}</option>`).join('')}
                </select>
                <kbd>T</kbd>
              </label>
              <button class="menu-choice camera-mode-button" data-action="cameraMode">视角 <span class="rest-camera">跟随</span><kbd>V</kbd></button>
              <label class="camera-setting">镜头距离<input class="camera-range" type="range" min="3" max="24" step="1" value="5"><span class="camera-range-value">5</span></label>
              <label class="camera-setting">画质<select class="quality-select"><option value="high">高</option><option value="native" disabled hidden>高 · 原生</option><option value="medium">中</option><option value="low">低</option></select></label>
              <label class="camera-setting">显示帧率与显卡<input class="fps-checkbox" type="checkbox"></label>
              <button class="menu-choice" data-action="fullscreen">全屏游览</button>
            </div>
            <div>
              <h3>操作与声音</h3>
              <button class="menu-choice sound-button" data-action="mute">声音 <span>开</span><kbd>M</kbd></button>
              <label class="camera-setting">飞行速度<input class="speed-range" type="range" min="0.7" max="1.4" step="0.05" value="1"><span class="speed-range-value">1.0</span></label>
              <label class="camera-setting">摇杆灵敏度<input class="stick-sens-range" type="range" min="0.4" max="1.6" step="0.05" value="1"><span class="stick-sens-value">1.00</span></label>
              <button class="menu-choice touch-button-ui" data-action="touch" aria-pressed="false">触屏操作 <span>关</span></button>
              <button class="menu-choice hint-toggle" data-action="hints" aria-pressed="false">常显按键提示 <span>关</span></button>
              <button class="menu-choice" data-action="help">操作帮助 <kbd>H</kbd></button>
            </div>
          </div>
          <p class="folio-note"><kbd>Tab</kbd> 舆图　<kbd>U</kbd> 隐藏或恢复界面</p>
        </section>
      </div>
    </div>
  </section>`;

export function bindFolio(root,signal){
  const book=root.querySelector('#rest-folio');
  const tabs=[...book.querySelectorAll('[role=tab]')];
  function select(tab,focus){
    for(const other of tabs){
      const active=other===tab;
      other.setAttribute('aria-selected',String(active));
      other.tabIndex=active?0:-1;
      book.querySelector('#'+other.getAttribute('aria-controls')).hidden=!active;
    }
    book.querySelector('.folio-pages').scrollTop=0;
    if(focus)tab.focus({preventScroll:true});
  }
  for(const tab of tabs)tab.addEventListener('click',()=>select(tab,true),{signal});
  book.addEventListener('keydown',event=>{
    if(event.key==='Tab'){
      const items=[...book.querySelectorAll('button:not(:disabled),select,input')].filter(el=>
        !el.closest('[hidden]')&&el.tabIndex>=0&&el.getClientRects().length);
      const index=items.indexOf(document.activeElement);
      event.preventDefault();
      event.stopPropagation();
      items[(index+(event.shiftKey?-1:1)+items.length)%items.length]?.focus();
      return;
    }
    if(event.target.matches('button,input,select')&&
       ['Enter',' ','ArrowDown','ArrowUp','ArrowRight','ArrowLeft','Home','End'].includes(event.key)){
      event.stopPropagation();
    }
    const id=tabs.indexOf(event.target);
    if(id<0)return;
    const next={Home:0,End:tabs.length-1,ArrowRight:(id+1)%tabs.length,ArrowLeft:(id+tabs.length-1)%tabs.length}[event.key];
    if(next===undefined)return;
    event.preventDefault();
    select(tabs[next],true);
  },{signal});
  return {
    enter(){
      select(tabs[0],false);
      book.querySelector('.menu-primary').focus({preventScroll:true});
    },
    leave(){
      if(book.contains(document.activeElement))document.activeElement.blur();
    },
  };
}
