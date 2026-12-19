import {createAlmanac} from '../almanac.js';
import {companionActions} from '../companion-actions.js';
import { worldTime,clockLabel,rateText } from '../world-time.js';
import {realmCards,returnCard} from '../realm-links.js';
import {greetHero} from '../hero-gesture.js';
import {terraces} from './footing.js';

const node=id=>document.getElementById(id);
const embedded=window.parent!==window;
const post=(type,extra)=>window.parent.postMessage({type,...extra},location.origin);

export function islandInterface({rider,follow,hero,day,read,dispose,signal,audio}){
  const unlock=()=>audio.unlock();
  const keys=new Set(),canvas=node('island'),atlas=node('atlas'),hud=node('hud');
  const listen=node('listen'),toast=node('toast');
  const silent={silent:true,relocate:true};
  let drag,picker=false,portal=null,timer=0,hidden=false,touch=0;
  function on(target,name,handler,options={}){
    target.addEventListener(name,handler,{...options,signal});
  }
  function note(message,seconds=2.73){
    clearTimeout(timer);
    toast.textContent=message;
    toast.style.opacity='1';
    timer=setTimeout(()=>{toast.style.opacity='0';},seconds*1000);
  }
  signal.addEventListener('abort',()=>clearTimeout(timer),{once:true});
  function reset(){keys.clear();drag=null;}
  function resume(){
    picker=false;
    reset();
    if(atlas.open)atlas.close();
    canvas.focus({preventScroll:true});
  }
  function depart(id){
    resume();
    if(portal?.start(id)){
      rider.tour.setMode('flight',silent);
      hud.hidden=true;
    }
  }
  function complete(targetId){
    if(embedded)post('complete-realm-teleport',{targetId});
    else location.assign('./?arrival='+encodeURIComponent(targetId==='huaguo'?'ferry':targetId));
  }
  function chart(gates=false){
    reset();
    node('options').hidden=gates;
    node('tips').hidden=gates;
    node('place').textContent=gates?'跨界传送':'游山图';
    const visits=node('visits');
    visits.replaceChildren();
    const places=gates?Array.from(realmCards,([id,card])=>({id,name:(id==='huaguo'?returnCard:card).label})):terraces;
    for(const [j,{id,name}] of places.entries()){
      const button=document.createElement('button'),numeral=document.createElement('em');
      button.dataset.visit=id;
      numeral.textContent='壹贰叁肆伍陆柒'[j];
      button.append(numeral,name);
      button.onclick=()=>{
        if(gates)return depart(id);
        resume();
        if(!rider.visit(id))note('落脚处有山石，请向前稍移');
      };
      visits.appendChild(button);
    }
    if(!atlas.open)atlas.showModal();
  }
  function openPicker(){
    if(portal.active||picker)return;
    resume();
    picker=true;
    if(embedded)post('open-realm-teleport-picker',{realmId:'huaguo'});
    else chart(true);
  }
  const almanac=createAlmanac({
    timeline:worldTime(),trigger:node('time'),signal,
    allowed:()=>!portal?.active&&!picker&&!atlas.open&&!hud.hidden,
    onOpen:reset,
    onChange(stamp){
      day.syncTime(stamp);
      note(clockLabel(stamp)+' · '+(stamp.calendar.festival||stamp.calendar.term));
    },
  });
  function key(code,down=true,repeat=false,shift=false){
    if(!down){keys.delete(code);return;}
    if(portal?.active)return;
    if(code==='Escape'){
      if(repeat||picker&&embedded)return;
      if(atlas.open)resume();else chart();
      return;
    }
    if(picker||repeat)return;
    if(code==='KeyG'||code==='KeyJ')return openPicker();
    if(code==='KeyN'&&(shift||keys.has('ShiftLeft')||keys.has('ShiftRight'))){
      const state=day.cycleRate();
      note('四境时辰 · '+rateText(state.timeScale));
      return;
    }
    if(code==='KeyT'||code==='KeyN'){
      const state=day.cyclePhase();
      resume();note(state.label+' · '+state.shichen);
      return;
    }
    if(atlas.open)return;
    switch(code){
      case 'KeyF':rider.toggle();break;
      case 'KeyV':follow.change();break;
      case 'KeyZ':rider.companion.hug();break;
      case 'KeyL':rider.companion.toggle();break;
      case 'KeyY':if(!rider.companion.interact(true))greetHero(hero,note);break;
      case 'KeyM':note(audio.toggle()?'已静音':'山间声响已开启');break;
      case 'KeyH':hidden=!hidden;hud.hidden=hidden;break;
      case 'KeyX':{
        if(rider.companion.embracing){rider.companion.interact(false);break;}
        const text=read();
        if(text)note(text);
        break;
      }
      default:keys.add(code);
    }
  }
  function keyEvent(e){
    if(e.ctrlKey||e.altKey||e.metaKey)return;
    if(e.target instanceof HTMLButtonElement&&['Space','Enter'].includes(e.code))return;
    if(['Space','Escape','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault();
    if(e.type==='keydown'&&!e.repeat)unlock();
    key(e.code,e.type==='keydown',e.repeat,e.shiftKey);
  }
  on(window,'keydown',keyEvent);
  on(window,'keyup',keyEvent);
  on(window,'blur',reset);
  on(document,'visibilitychange',reset);
  on(window,'message',e=>{
    if(!embedded||e.source!==parent||e.origin!==location.origin)return;
    const d=e.data;
    switch(d?.type){
      case 'dispose-huaguo-realm':dispose({deferRenderer:true});break;
      case 'realm-key-event':
        if(!d.down||!almanac.key(d.code,d.repeat))key(d.code,!!d.down,d.repeat,d.shiftKey);
        break;
      case 'cancel-realm-teleport-picker':resume();break;
      case 'start-realm-teleport-ritual':depart(d.targetId);break;
    }
  });
  on(atlas,'cancel',e=>{e.preventDefault();resume();});
  on(atlas.querySelector('.close'),'click',resume);
  on(canvas,'contextmenu',e=>e.preventDefault());
  on(window,'pointerdown',unlock,{capture:true});
  on(canvas,'pointerdown',e=>{
    if(picker||atlas.open||portal.active||drag)return;
    canvas.setPointerCapture(e.pointerId);
    drag={id:e.pointerId,x:e.clientX,y:e.clientY};
  });
  on(canvas,'pointermove',e=>{
    if(e.pointerId!==drag?.id)return;
    const s=3.22/Math.max(570,Math.min(1060,innerHeight));
    rider.look((e.clientX-drag.x)*s,(drag.y-e.clientY)*s);
    drag.x=e.clientX;drag.y=e.clientY;
  });
  on(canvas,'lostpointercapture',()=>{drag=null;});
  on(canvas,'wheel',e=>{e.preventDefault();if(!picker&&!atlas.open)follow.zoom(e.deltaY);},{passive:false});
  for(const button of document.querySelectorAll('[data-key]')){
    on(button,'click',()=>{
      key(button.dataset.key);
      if(!picker&&!atlas.open)canvas.focus({preventScroll:true});
    });
  }
  for(const button of document.querySelectorAll('[data-hold]')){
    on(button,'pointerdown',e=>{
      e.preventDefault();button.setPointerCapture(e.pointerId);
      key(button.dataset.hold);
    });
    on(button,'lostpointercapture',()=>key(button.dataset.hold,false));
  }
  const updatePartnerActions=companionActions(hud,rider.companion,signal,key);
  function paint(dt,snap,action){
    if(hud.hidden)return;
    touch-=dt;
    if(touch>0)return;
    touch=.123;
    const {p,tour}=rider;
    const walk=tour.isWalking;
    node('location').textContent=rider.locationName();
    node('time').textContent=clockLabel(snap)+' · '+snap.shichen;
    node('status').textContent=(walk?tour.isWaterWalking?'踏水':'漫步':'御剑')+'　'+Math.round(p.position[1])+' 米';
    node('rise').textContent=walk?'跃':'升';
    node('sink').hidden=walk;
    if(node('toggle').dataset.walk!==String(walk)){
      node('toggle').dataset.walk=String(walk);
      node('toggle').innerHTML=(walk?'御剑':'落地')+' <kbd>F</kbd>';
      node('lift').innerHTML=walk?'轻跃 <kbd>空格</kbd>':'升降 <kbd>E Q</kbd>';
    }
    const pair=rider.companion.pose.affection;
    node('walk-help').hidden=!!pair;
    node('pair-help').hidden=!pair?.moving;
    node('rise').hidden=!!pair;
    if(pair)action=null;
    const pairedBar=updatePartnerActions(portal.active||atlas.open||picker,action);
    listen.hidden=!action||pairedBar;
    if(action&&listen.dataset.action!==action){
      listen.dataset.action=action;
      const k=document.createElement('kbd');k.textContent='X';
      listen.replaceChildren(action,' ',k);
    }
  }
  return {keys,note,paint,openPicker,complete,bind(gate){portal=gate;},get paused(){return picker||atlas.open||almanac.open;}};
}
