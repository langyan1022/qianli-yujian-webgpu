import {beat} from './ball-cascade.js';
import {fablePeriod} from './shadow-figures.js';
import {stringPeriod} from './washe-strings.js';
import {stageY,playerLine} from './washe-plan.js';

// A clapper behind the wing, two different footfalls and the valve
// snapping shut have fixed positions in their respective phrases.
const scores={
  shadow:{length:fablePeriod,events:[
    [1.084,-2.896,'clapper',617,.38],[1.37,-2.896,'clapper',827,.26],
    [5.981,-2.896,'drum',105,.19],[6.253,-2.896,'drum',105,.21],
    [7.374,.561,'clapper',462,.92],[10.674,.561,'clapper',701,.43],
    [11.33,-2.896,'drum',119,.22],[12.211,-2.896,'drum',91,.18],
  ]},
  strings:{length:stringPeriod,events:[
    [1.859,-2.61,'clapper',692,.46],[2.283,-2.61,'clapper',841,.39],
    [4.685,-2.61,'drum',125,.21],[5.703,-2.61,'drum',135,.23],
    ...Array.from({length:5},(_,i)=>[(7.375+i)*stringPeriod/16,i%2?.94:-.94,'clapper',i%2?441:393,.35]),
    [11.393,-2.61,'clapper',615,.47],[11.711,-2.61,'clapper',761,.41],
  ]},
  cascade:{length:beat*16,events:[
    [beat*3,-2.87,'clapper',741,.473],[beat*3.322,-2.87,'clapper',628,.312],
    [beat*6-.199,1.244,'drum',134,.23],[beat*11,-2.87,'clapper',763,.48],
    [beat*14-.199,-1.244,'drum',96,.307],
  ]},
};

export function stageCues(site,previous,t,emit){
  if(!emit||t<=previous||t-previous>.155)return;
  const {length,events}=scores[site.kind];
  for(const [at,x,kind,hz,force] of events){
    if(Math.floor((t-at)/length)===Math.floor((previous-at)/length))continue;
    emit(site.x+x,stageY+(kind==='clapper'?1.162:.53),site.z+playerLine,kind,hz,force,.117);
  }
}

// Use the same phase for the wrists and the onset. The seated actors
// have individual tempos. Do not replay a missed clap after a seek.
export function clapPhase(p,t,cheer,emit){
  const rate=15.527+2.373*Math.sin(p.i*4.841);
  const phase=t*rate+p.i*2.542;
  const peak=Math.floor(phase/(Math.PI*2));
  if(emit&&cheer>.79&&p.actor.visible&&p.i%2&&t>p.last&&t-p.last<.136&&peak===p.peak+1){
    const {x,y,z}=p.actor.position;
    emit(x,y+1.158,z-.413,'clap',.854+.181*Math.cos(peak+p.i*2),.439+.166*Math.sin(p.i),.138);
  }
  p.peak=peak;
  return Math.cos(phase);
}
