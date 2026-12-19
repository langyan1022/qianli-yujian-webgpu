// The scroll has its own epoch. This is a regular game calendar, independent
// of the device's civil date, time zone, DST and historical intercalary months.
// Absolute days stay 1-based so old saves and daily routines need no migration.
export const DAYS_PER_MONTH = 30;
export const DAYS_PER_SEASON = 3 * DAYS_PER_MONTH;
export const DAYS_PER_YEAR = 4 * DAYS_PER_SEASON;
export const DAYS_PER_TERM = DAYS_PER_MONTH / 2;
export const TERMS = Object.freeze([
  '立春','雨水','惊蛰','春分','清明','谷雨',
  '立夏','小满','芒种','夏至','小暑','大暑',
  '立秋','处暑','白露','秋分','寒露','霜降',
  '立冬','小雪','大雪','冬至','小寒','大寒',
]);
export const SEASONS = Object.freeze(['春','夏','秋','冬']);
const keys = ['spring','summer','autumn','winter'];
const stems = '甲乙丙丁戊己庚辛壬癸';
const branches = '子丑寅卯辰巳午未申酉戌亥';
const months = ['正月','二月','三月','四月','五月','六月','七月','八月','九月','十月','冬月','腊月'];
const digits = '〇一二三四五六七八九十';
const festivals = new Map([
  [101,'元日'], [115,'上元'], [215,'花朝'], [303,'上巳'], [505,'端午'],
  [707,'七夕'], [715,'中元'], [815,'中秋'], [909,'重阳'], [1208,'腊八'], [1230,'除夕'],
]);

function yearText(year) {
  if (year === 1) return '元年';
  if (year <= 10) return digits[year] + '年';
  if (year < 100) return (year < 20 ? '' : digits[Math.floor(year / 10)]) + '十' +
    (year % 10 ? digits[year % 10] : '') + '年';
  return year + '年';
}

function dayText(day) {
  if (day <= 10) return '初' + digits[day];
  if (day === 20) return '二十';
  if (day === 30) return '三十';
  return (day < 20 ? '十' : '廿') + digits[day % 10];
}

// Align the nights of 初一 and 十五 with new and full moon at 21:00.
// The longer waning half closes the 30-day cycle continuously at midnight.
export function lunarAngle(date, hour) {
  let age = date.dayOfMonth - 1 + (hour - 21) / 24;
  if (age < 0) age += DAYS_PER_MONTH;
  return Math.PI * (age <= 14 ? age / 14 : 1 + (age - 14) / (DAYS_PER_MONTH - 14));
}

function moonName(day) {
  if (day === 1) return '朔月';
  if (day === 8) return '上弦';
  if (day === 15) return '满月';
  if (day === 23) return '下弦';
  return day < 8 ? '蛾眉月' : day < 15 ? '盈凸月' : day < 23 ? '亏凸月' : '残月';
}

// Independent weights rather than four switches. Bloom can overlap new
// leaves in late spring, and the lowlands start to turn ahead of the ridges.
function growth(d) {
  const ramp = (a,b) => {
    const k = Math.max(0,Math.min(1,(d-a)/(b-a)));
    return k*k*(3-2*k);
  };
  return Object.freeze({
    bloom: 1 - ramp(48,82) + ramp(347,360),
    green: ramp(50,106) - ramp(165,204),
    autumn: ramp(166,209) - ramp(244,286),
    winter: ramp(245,286) - ramp(331,359),
    lotus: ramp(53,101) - ramp(173,224),
  });
}

let last;
export function calendarDay(day) {
  if (!Number.isSafeInteger(day) || day < 1) throw new RangeError('画历从第一日开始');
  if (last?.day === day) return last;
  const year = Math.floor((day - 1) / DAYS_PER_YEAR) + 1;
  const index = (day - 1) % DAYS_PER_YEAR;
  const month = Math.floor(index / DAYS_PER_MONTH) + 1;
  const dayOfMonth = index % DAYS_PER_MONTH + 1;
  const seasonIndex = Math.floor(index / DAYS_PER_SEASON);
  const seasonName = SEASONS[seasonIndex];
  const termIndex = Math.floor(index / DAYS_PER_TERM);
  const yearName = yearText(year);
  const monthDay = months[month - 1] + dayText(dayOfMonth);
  const cycle = stems[(year - 1) % 10] + branches[(year - 1) % 12];
  const festival = festivals.get(month * 100 + dayOfMonth) ?? '';
  // The first day of each quarter is its 立节. Daylight peaks at 夏至,
  // crosses the neutral point at both equinoxes and is shortest at 冬至.
  const angle = (index - DAYS_PER_SEASON / 2) * 2 * Math.PI / DAYS_PER_YEAR;
  last = Object.freeze({
    day, year, yearName, cycle, month, monthName: months[month-1], dayOfMonth,
    dayName: dayText(dayOfMonth), moon: moonName(dayOfMonth), monthDay, dayOfYear: index + 1,
    season: keys[seasonIndex], seasonIndex, seasonName, stage: '孟仲季'[(month - 1) % 3] + seasonName,
    termIndex, term: TERMS[termIndex], termDay: index % DAYS_PER_TERM + 1, festival,
    dateLabel: yearName + seasonName + ' · ' + monthDay,
    daylight: Math.sin(angle), growth: growth(index),
  });
  return last;
}

// Map civil time to the lighting curves authored for the equinox. Noon and
// midnight stay fixed. NPC appointments always use the unwarped civil hour.
export function solarHour(hour, calendar) {
  return calendar ? hour + 1.22 * calendar.daylight * Math.sin(hour * Math.PI / 12) : hour;
}

// Resolve a selection when it is previewed, not on confirmation. If another
// tab overtakes this date we must not silently send the player a year ahead.
export function nextDate(day, month, dayOfMonth) {
  if (!Number.isInteger(month) || month < 1 || month > 12 ||
      !Number.isInteger(dayOfMonth) || dayOfMonth < 1 || dayOfMonth > DAYS_PER_MONTH) {
    throw new RangeError('画历每年十二月，每月三十日');
  }
  const target = day - calendarDay(day).dayOfYear + (month - 1) * DAYS_PER_MONTH + dayOfMonth;
  return target > day ? target : target + DAYS_PER_YEAR;
}
