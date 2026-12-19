// A two-hour watch is shared across reloads and portals. Adjacent valleys and
// the capital have different rainfall, but agree on the large weather fronts.
export const weatherWatch = ({day,hour}) => (day - 1) * 12 + Math.floor(hour / 2);
const climate = {
  // cumulative percentages: snow, downpour, rain, low cloud, mist, wind, clear
  spring: [ 0,  3, 27, 38, 54, 56],
  summer: [ 0, 14, 35, 43, 48, 51],
  autumn: [ 0,  3, 14, 22, 33, 36],
  winter: [29, 29, 32, 48, 57, 59],
};

function draw(watch) {
  let x = Math.imul(watch ^ 0x75e47bdb, 0x45d9f3b);
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b);
  return (x ^ (x >>> 16)) >>> 0;
}

export function weatherAt(stamp, city = false) {
  const c = stamp.calendar;
  // Reserve a few recurring sights for walks on special days.
  if (c.festival === '元日' || (c.festival === '中秋' && stamp.hour >= 16)) return 'clear';
  if (c.termDay === 1 && stamp.hour >= 6 && stamp.hour < 16) {
    if (c.term === '大雪' || c.term === '小雪') return 'snow';
    if (c.term === '清明' || c.term === '雨水') return 'global-light';
    if (c.term === '白露' || c.term === '惊蛰') return 'mist';
    if (c.term === '春分' || c.term === '夏至' || c.term === '秋分' || c.term === '冬至') return 'clear';
  }
  const w = draw(weatherWatch(stamp));
  const roll = w % 100;
  const [snow,storm,rain,cloud,mist,wind] = climate[c.season];
  if (roll < snow) return 'snow';
  if (roll < rain) {
    const local = (w >>> 8) % 3 !== 0;
    if (city && local && (w & 1024)) return 'cloud';
    return (local && !city ? 'localized-' : 'global-') + (roll < storm ? 'heavy' : 'light');
  }
  if (roll < cloud) return 'cloud';
  if (roll < mist) return 'mist';
  return roll < wind ? 'windy' : 'clear';
}
