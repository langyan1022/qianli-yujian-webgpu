import {moonOutline} from './ink-moon.js';
import {calendarDay, DAYS_PER_MONTH, DAYS_PER_YEAR, nextDate, SEASONS} from './world-calendar.js';
import {clockText, rateText} from './world-time.js';

const verses = [
  '隔岸桃花开，雨过听新泉。',
  '竹影移过窗，荷风吹满袖。',
  '芦白雁声远，桂花落一庭。',
  '风定松间雪，围炉待岁新。',
];

function monthRow(m) {
  const first = (m - 1) * DAYS_PER_MONTH + 1;
  let days = '';
  for (let i = first; i < first + DAYS_PER_MONTH; i++) {
    const c = calendarDay(i);
    if (c.termDay !== 1 && !c.festival) continue;
    const label = [c.termDay === 1 && c.term, c.festival].filter(Boolean).join(' · ');
    days += `<button type="button" data-date="${i}" aria-pressed="false" aria-label="${c.monthDay} ${label}">
      <span>${label}</span><small>${c.dayName}</small></button>`;
  }
  const name = calendarDay(first).monthName;
  return `<div class="alm-month"><button type="button" data-month="${m}" aria-label="展开${name}逐日历">${name}</button>${days}</div>`;
}

function moonIcon(date) {
  return `<svg viewBox="-10 -10 20 20" aria-hidden="true" width="16" height="16" fill="currentColor">
    <circle r="9" opacity=".16"/><path d="${moonOutline(date)}"/></svg>`;
}

function monthPage(m) {
  const first = (m - 1) * DAYS_PER_MONTH + 1;
  let days = '';
  for (let i = first; i < first + DAYS_PER_MONTH; i++) {
    const c = calendarDay(i);
    const event = c.festival || (c.termDay === 1 ? c.term : '');
    const name = [c.monthDay,event,c.moon].filter(Boolean).join('　');
    days += `<button type="button" data-date="${i}" aria-pressed="false" aria-label="${name}" title="${name}">
      <span>${c.dayName}</span><small>${event || moonIcon(c)}</small></button>`;
  }
  return `<div class="alm-month-head"><h3>${calendarDay(first).monthName}</h3>
    <button type="button" class="alm-back">返回节令</button></div><div class="alm-grid">${days}</div>`;
}

function page() {
  const panel = document.createElement('dialog');
  panel.id = 'scroll-almanac';
  panel.setAttribute('aria-labelledby', 'alm-heading');
  panel.innerHTML = `
    <div class="alm-leaf">
      <div class="alm-head">
        <div class="alm-seal" aria-hidden="true">画历</div>
        <div>
          <h2 id="alm-heading"></h2>
          <p class="alm-now"><span class="alm-today"></span> <span class="alm-hour"></span></p>
        </div>
        <button type="button" class="alm-close" aria-label="收起画历" autofocus>
          <svg viewBox="0 0 20 20" width="19" height="19" aria-hidden="true"><path d="M3 3L17 17 M3 17L17 3" stroke="currentColor" stroke-width="1.5"/></svg>
        </button>
      </div>
      <div class="alm-seasons" role="group" aria-label="查看四季">
        ${SEASONS.map((name,i)=>`<button type="button" data-season="${i}">${name}</button>`).join('')}
      </div>
      <div class="alm-months"></div>
      <div class="alm-turn">
        <div>
          <p class="alm-when" aria-live="polite"></p>
          <p class="alm-day"></p>
        </div>
        <button type="button" class="alm-go" disabled>等到这天</button>
      </div>
      <div class="alm-foot"><span>三十日一月，十二月一岁</span><span>四境同历，只向前流转</span></div>
    </div>`;
  document.body.appendChild(panel);
  return panel;
}

// One quiet entry through the existing clock. Only "等到这天" writes the
// timeline. Browsing another season, closing the page or cancelling do not.
export function createAlmanac({timeline, trigger, allowed, onOpen, onChange, signal}) {
  let dialog, stamp, target, season, tick;
  const find = sel => dialog.querySelector(sel);
  function header({calendar:c, hour, timeScale}) {
    find('#alm-heading').textContent = c.yearName + ' · ' + c.cycle + '　' + c.stage;
    find('.alm-today').textContent = [c.monthDay,c.term,c.festival,c.moon].filter(Boolean).join('　');
    find('.alm-hour').textContent = clockText(hour) + '　' + rateText(timeScale);
  }
  function view(i, month = 0, stale = false) {
    season = i;
    dialog.dataset.season = i;
    for (const tab of dialog.querySelectorAll('[data-season]')) {
      tab.setAttribute('aria-pressed', String(+tab.dataset.season === season));
    }
    find('.alm-months').innerHTML = month ? monthPage(month) : [1,2,3].map(m => monthRow(i * 3 + m)).join('');
    const today = find(`[data-date="${stamp.calendar.dayOfYear}"]`);
    if (today) today.setAttribute('aria-current','date');
    target = null;
    find('.alm-when').textContent = stale ? '日期已经改变，请重新择日' : verses[i];
    find('.alm-day').textContent = month ? '选一日，看看还需等多久' : '点月份可查看每日月相';
    find('.alm-go').disabled = true;
  }
  function select(button) {
    const selected = calendarDay(+button.dataset.date);
    target = nextDate(stamp.day, selected.month, selected.dayOfMonth);
    const date = calendarDay(target);
    const days = target - stamp.day;
    for (const item of dialog.querySelectorAll('[data-date]')) {
      item.setAttribute('aria-pressed', String(item === button));
    }
    const event = date.festival || (date.termDay === 1 ? date.term : '');
    find('.alm-when').textContent = [date.dateLabel,event,date.moon].filter(Boolean).join('　');
    find('.alm-day').textContent = (days === DAYS_PER_YEAR ? '一年后' : days + ' 日后') + '，保留当前时刻';
    find('.alm-go').disabled = false;
  }
  function refresh() {
    const next = timeline.sample();
    const stale = next.day !== stamp.day;
    if (stale || clockText(stamp.hour) !== clockText(next.hour) || stamp.timeScale !== next.timeScale) header(next);
    stamp = next;
    if (stale) view(season, 0, true);
  }
  function handle(e) {
    const button = e.target.closest('button');
    if (!button) return;
    if (button.matches('.alm-close')) dialog.close();
    else if (button.matches('[data-season]')) view(+button.dataset.season);
    else if (button.matches('[data-month]')) {
      view(season,+button.dataset.month);
      find('.alm-back').focus();
    } else if (button.matches('.alm-back')) {
      view(season);
      find('.alm-seasons [aria-pressed=true]').focus();
    } else if (button.matches('[data-date]')) select(button);
    else if (button.matches('.alm-go') && target) {
      const next = timeline.advanceToDay(target, stamp.day);
      if (!next) { refresh(); return; }
      dialog.close();
      onChange(next);
    }
  }
  function show() {
    if (dialog?.open || !allowed()) return false;
    if (!dialog) {
      dialog = page();
      dialog.addEventListener('click',handle);
      dialog.addEventListener('close',()=>{ if (!dialog.open) clearInterval(tick); });
      dialog.addEventListener('pointerdown',e=>{
        const box = dialog.getBoundingClientRect();
        if (e.target === dialog && (e.clientX < box.left || e.clientX > box.right ||
            e.clientY < box.top || e.clientY > box.bottom)) dialog.close();
        e.stopPropagation();
      });
    }
    // The dialog restores focus on close. Return Space to the game after
    // a clock click, while keeping the pause menu's own focus restoration.
    if (document.activeElement === trigger) trigger.blur();
    onOpen();
    stamp = timeline.sample();
    header(stamp);
    view(stamp.calendar.seasonIndex);
    dialog.showModal();
    clearInterval(tick);
    tick = setInterval(refresh, 500);
    return true;
  }
  function key(code,repeat) {
    if (dialog?.open) {
      if (!repeat && (code === 'Escape' || code === 'Comma')) dialog.close();
      return true;
    }
    return code === 'Comma' && !repeat && show();
  }
  function keyboard(e) {
    if (!dialog?.open && (e.altKey || e.ctrlKey || e.metaKey || e.target?.matches?.('input,select,textarea'))) return;
    if (e.type === 'keyup') {
      if (dialog?.open || e.code === 'Comma') e.stopImmediatePropagation();
      return;
    }
    const activating = e.target === trigger && (e.code === 'Enter' || e.code === 'Space');
    if (activating ? show() : key(e.code,e.repeat)) {
      e.stopImmediatePropagation();
      if (activating || e.code === 'Escape' || e.code === 'Comma') e.preventDefault();
    }
  }
  function setEnabled(enabled) {
    if (trigger.hasAttribute('data-almanac') === enabled) return;
    if (!enabled) {
      if (dialog?.open) dialog.close();
      for (const name of ['data-almanac','title','role','aria-haspopup','aria-keyshortcuts','tabindex']) {
        trigger.removeAttribute(name);
      }
      return;
    }
    trigger.title = '打开画历，查看四季节令（逗号键）';
    trigger.dataset.almanac = '';
    trigger.setAttribute('role','button');
    trigger.setAttribute('aria-haspopup','dialog');
    trigger.setAttribute('aria-keyshortcuts',',');
    trigger.tabIndex = 0;
  }
  setEnabled(true);
  trigger.addEventListener('click', show, {signal});
  for (const name of ['keydown','keyup']) window.addEventListener(name, keyboard, {capture:true,signal});
  signal.addEventListener('abort',()=>{
    clearInterval(tick);
    dialog?.remove();
  },{once:true});
  return {show, key, setEnabled, get open(){return !!dialog?.open;}};
}
