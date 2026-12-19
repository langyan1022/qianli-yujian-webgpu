import {lunarAngle} from './world-calendar.js';

// A projected sphere's terminator is half an ellipse. Use the same path
// for the almanac and brush paintings as seen in the sky at 21:00.
export function moonOutline(date) {
  const angle = lunarAngle(date,21);
  const half = Math.cos(angle);
  const side = angle < Math.PI ? 1 : 0;
  const end = half < 0 ? side : 1-side;
  const width = (9*Math.abs(half)).toFixed(2);
  return `M0 -9 A9 9 0 0 ${side} 0 9 A${width} 9 0 0 ${end} 0 -9Z`;
}
