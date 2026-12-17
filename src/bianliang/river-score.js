import {semitones} from './music-score.js';
import {houses,hall,place} from './panlou-plan.js';

// 《汴水归舟》. Two groups of three beats, answered in the next bar.
// The dizi breathes between lines. The last string sound rings over
// the empty beats before the boat comes round again.
const unit=60/96;
export const riverPeriod=72*unit;
export const riverParts={flute:[],pipa:[],zheng:[]};
const melody=[
  [[0,null],[1,5],[2.5,7],[3,8],[4,7],[5,5]],
  [[0,6],[1,5],[2,3],[4,4],[5,null]],
  [[0,5],[1,7],[2,8],[3.5,9],[4,10],[5,9]],
  [[0,8],[2,7],[3,6],[4,5],[5,null]],
  [[0,null],[1.5,8],[2,9],[3,10],[4.5,9],[5,8]],
  [[0,7],[1,8],[2.5,7],[3,5],[5,null]],
  [[0,8],[1,7],[2,6],[3,7],[4,5],[5,3]],
  [[0,4],[2,3],[3,5],[4,null]],
  [[0,null],[1,5],[2.5,7],[3,8],[4,9],[5,10]],
  [[0,11],[1,10],[2,8],[3,7],[4.5,6],[5,null]],
  [[0,8],[1.5,7],[2,5],[3,4],[4,3]],
  [[0,5],[3.5,null]],
];
const roots=[0,1,3,0,4,2,0,1,3,4,3,0];
function note(part,at,step,level){
  const frequency=step==null?0:146.83238396*2**(semitones(step)/12);
  riverParts[part].push({at:at*unit,frequency,step,level});
}
for(const [i,bar] of melody.entries()){
  const start=i*6,root=roots[i];
  const reply=i%2?root+6:root+5;
  for(const [beat,step] of bar)note('flute',start+beat,step,.493+.058*Math.cos(i+beat*2));
  note('zheng',start,root,.629);
  note('zheng',start+.5,root+3,.386);
  note('zheng',start+1,root+5,.457);
  note('pipa',start+1.5,reply,.517);
  if(i===11)continue;
  if(i%2)note('pipa',start+2,reply-1,.358);
  note('zheng',start+3,root+2,.518);
  note('zheng',start+4,root+3,.366);
  note('pipa',start+4.5,reply-2,.483);
  note('pipa',start+5,reply-1,.366);
  if(i%3===1)note('pipa',start+5.5,reply,.318);
}
for(const notes of Object.values(riverParts)){
  for(const [i,n] of notes.entries())n.span=(notes[i+1]?.at??riverPeriod+notes[0].at)-n.at;
}

const room=houses.find(h=>h.id==='tune');
export const riverTrio=[
  ['zheng',-5.892,-2.638,.051,'woman',3],
  ['pipa',-3.966,-2.721,-.262,'woman-tan',2],
  ['flute',-7.623,-2.892,.453,'commoner',0],
].map(([kind,u,v,angle,role,color])=>({
  ...place(room,u,hall.axis+v),y:hall.base+hall.high,yaw:room.yaw+angle,
  kind,role,color,from:11.287,to:23.334,
}));
