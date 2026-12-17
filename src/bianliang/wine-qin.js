import * as T from 'three/webgpu';
import {musicHits,parts,phraseAt} from './music-score.js';
import {playStrings,pick,scoreQin} from '../world/qin.js';
import {lute,dining} from './wine-tables.js';

const {sin,cos,PI,min}=Math;
const {lerp}=T.MathUtils;
// 《雨過東樓》. The right hand plucks one of seven strings as the
// other hand shortens it. Each tuple is string number, beats and the
// denominator of the stopped length (0 is an open string).
const phrases=[
  [[0,3],[3,1],[5,2],[4,1],[3,3],[2,1],[1,2],[3,3,4],[4,4],[1,4]],
  [[2,1],[3,1],[4,2],[5,2],[6,1],[4,2,4],[5,2,5],[4,1],[3,4],[0,5]],
  [[1,2],[3,1,5],[5,2],[6,1],[5,1,4],[4,2],[3,2],[1,2,4],[3,2],[4,4]],
  [[5,2,5],[4,1],[3,1],[2,2],[3,1],[4,1],[3,3],[1,3],[0,8]],
];
export const {
  period:qinPeriod,count:qinNotes,sample:qinAt,perform:playQin,
}=scoreQin(phrases);

// The two rehearsal tables play complementary bass and upper parts.
// A stopped octave uses the same string as the open note five steps down.
export function accompany(p,t,part,hear){
  const s=p.note??={};
  const {event,next,elapsed,remain}=phraseAt(parts[part],t,s);
  const change=1-T.MathUtils.smoothstep(remain,0,.314);
  const zAt=n=>lute.z-dining.stageZ+(3-(n>6?n-5:n))*lute.step*.817;
  const pitch=event.step,to=next.step;
  const press=n=>n>6?.001:.031;
  const stop=n=>n>6?.007:.293;
  const stroke=sin(PI*min(1,elapsed/.266)),lift=sin(PI*change);
  s.string=pitch>6?pitch-5:pitch;
  s.rx=pick+.017*stroke;
  s.lx=lerp(stop(pitch),stop(to),change);
  s.rz=lerp(zAt(pitch),zAt(to),change)+.017*stroke;
  s.lz=lerp(zAt(pitch),zAt(to),change);
  s.ry=lute.high+.001+.036*stroke+.043*lift+.027*min(1,elapsed*3);
  s.ly=lute.high+lerp(press(pitch),press(to),change)+.054*lift;
  playStrings(p,t,s);
  if(hear)musicHits(parts[part],p.last,t,e=>{
    const h=p.actor.position,yaw=p.actor.rotation.y;
    const x=h.x+pick*cos(yaw)+zAt(e.step)*sin(yaw);
    const z=h.z-pick*sin(yaw)+zAt(e.step)*cos(yaw);
    hear(x,h.y+lute.high,z,part,e.frequency*(part==='bass'?.5:1),e.level,e.span);
  });
}
