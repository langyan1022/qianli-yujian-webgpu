import {calendarDay, DAYS_PER_YEAR} from './world-calendar.js';

// One clock for the scroll and its three destinations. Time is measured in
// game hours since the start of day one. Only explicit edits write storage:
// a sleeping tab, a preview iframe or a slow render cannot move the sun back.
export const CLOCK_KEY = 'qianli-world-time-v1';
export const SECONDS_PER_HOUR = 60;
const rates = [1, 4, 0];
const wrap = h => ((h % 24) + 24) % 24;
const unit = 1000 * SECONDS_PER_HOUR;

export function clockText(hour) {
  const minutes = Math.floor(hour * 60 + 1e-8) % 1440;
  return String(Math.floor(minutes / 60)).padStart(2, '0') + ':' + String(minutes % 60).padStart(2, '0');
}
export function rateText(speed) {
  return speed === 0 ? '定格' : speed === 4 ? '疾流 4×' : '流转';
}
export function clockLabel({day, hour, timeScale, calendar = calendarDay(day)}) {
  return calendar.dateLabel + ' ' + clockText(hour) + (timeScale === 0 ? ' · 定格' : timeScale === 4 ? ' · 4×' : '');
}

export function createWorldTime({storage, events, now = Date.now, startHour = 9.5} = {}) {
  let anchor, current;
  function read() {
    try {
      const data = JSON.parse(storage?.getItem(CLOCK_KEY));
      if (Number.isFinite(data?.at) && data.at >= 0 && Number.isFinite(data.hours) &&
          data.hours >= 0 && data.hours < 1e10 && rates.includes(data.speed)) return data;
    } catch { /* Missing storage or invalid saves are local to this browser. */ }
  }
  function save(at, hours, speed) {
    current = hours;
    anchor = {at, hours, speed};
    try { storage?.setItem(CLOCK_KEY, JSON.stringify(anchor)); } catch { /* In-memory clock. */ }
    return snapshot();
  }
  function sync() {
    const data = read();
    if (!data) return;
    anchor = data;
    current = data.hours;
  }
  function snapshot() {
    const day = Math.floor(current / 24) + 1;
    return {day, calendar: calendarDay(day), hour: current % 24, timeScale: anchor.speed};
  }
  function sample(at = now()) {
    current = Math.max(current, anchor.hours + (at - anchor.at) * anchor.speed / unit);
    return snapshot();
  }
  function advance(hours) {
    const t = now();
    sample(t);
    if (!Number.isFinite(hours) || hours <= 0) return snapshot();
    return save(t, current + hours, anchor.speed);
  }
  function advanceToDay(day, fromDay) {
    const t = now();
    // The other realms can advance time while the calendar is open. Refuse
    // stale selections rather than wrapping the intended date to next year.
    const cur = sample(t);
    if (fromDay !== cur.day || !Number.isSafeInteger(day) ||
        day <= cur.day || day > cur.day + DAYS_PER_YEAR) return null;
    return save(t, (day - 1) * 24 + cur.hour, anchor.speed);
  }
  function setHour(hour, {next = false} = {}) {
    const t = now();
    const cur = sample(t);
    if (!Number.isFinite(hour)) return cur;
    const h = wrap(hour);
    // A delayed second click on the displayed minute should not cost a day.
    if (!next && h <= cur.hour && cur.hour - h < 1 / 60) return cur;
    const tomorrow = h < cur.hour - 1e-8 || (next && h <= cur.hour + 1e-8);
    return save(t, (cur.day - 1 + Number(tomorrow)) * 24 + h, anchor.speed);
  }
  function setRate(speed) {
    const t = now();
    const cur = sample(t);
    if (!rates.includes(speed) || anchor.speed === speed) return cur;
    return save(t, current, speed);
  }
  function cycleRate() {
    return setRate(rates[(rates.indexOf(anchor.speed) + 1) % rates.length]);
  }
  function changed(event) {
    if (event.key === CLOCK_KEY || event.key === null) sync();
  }
  sync();
  if (!anchor) save(now(), wrap(startHour), 1);
  events?.addEventListener('storage', changed);
  events?.addEventListener('pageshow', sync);
  function dispose() {
    events?.removeEventListener('storage', changed);
    events?.removeEventListener('pageshow', sync);
  }
  return {sample, advance, advanceToDay, setHour, setRate, cycleRate, dispose};
}

let shared;
const session = Symbol.for('qianli.world.clock');
export function worldTime() {
  // A linked realm can share the scroll's live clock even if storage is
  // unavailable. Standalone tabs exchange the saved anchor via storage.
  if (!shared && typeof window !== 'undefined' && window.parent !== window) {
    try { shared = window.parent[session]; } catch { /* Different origins. */ }
  }
  if (!shared) {
    let storage;
    try { storage = window.localStorage; } catch { /* Private browsing. */ }
    shared = createWorldTime({storage, events: globalThis.window});
    if (typeof window !== 'undefined') window[session] = shared;
  }
  return shared;
}
