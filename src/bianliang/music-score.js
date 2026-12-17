import {chimeSize} from '../world/chime-stand.js';
import {beatSeconds} from './water-dance.js';

// 《隔水听春》, original 64-beat setting in D for the two courts.
// Pitch numbers count steps of D E F♯ A B. Each pair in the flute part
// gives an onset within the phrase and a step. A null pitch is a breath.
export const musicPeriod=64*beatSeconds;
const scale=[0,2,4,7,9];
export const semitones=n=>12*Math.floor(n/5)+scale[(n%5+5)%5];
const hz=n=>146.83238396*2**(semitones(n)/12);
const phrases=[
  [[0,null],[1,6],[1.5,7],[2,8],[3.5,9],[4,8],[5,7],[5.5,6],[6,5],[7.5,null]],
  [[0,3],[1,5],[1.5,6],[2,7],[3,8],[4,7],[4.5,6],[5,5],[6,6],[7,null]],
  [[0,7],[1,8],[2,10],[3.5,9],[4,8],[5,7],[6,6],[6.5,7],[7,8]],
  [[0,9],[1.5,8],[2,7],[2.5,6],[3,5],[4,6],[5,5],[7,null]],
  [[0,null],[.5,8],[1,9],[2,10],[3,11],[3.5,10],[4,9],[4.5,8],[5,7],[6,8],[7.5,null]],
  [[0,9],[.5,10],[1,9],[2,8],[3,7],[3.5,8],[4,6],[5,5],[5.5,6],[6,7],[7,null]],
  [[0,5],[1,6],[2,7],[2.5,8],[3,7],[4,6],[5.5,5],[6,4],[6.5,3],[7,null]],
  [[0,3],[.5,4],[1,5],[2,6],[3,7],[3.5,6],[4,5],[6.5,null]],
];
const grounds=[[0,3],[3,1],[2,3],[4,0],[3,4],[4,2],[0,3],[3,0]];
const score=Object.fromEntries(['flute','zheng','pipa','drum','bell','stone','bass','treble'].map(k=>[k,[]]));
function write(part,beat,step,level,extra){
  score[part].push({at:beat*beatSeconds,step,level,frequency:step===null?0:hz(step),...extra});
}
for(const [i,phrase] of phrases.entries()){
  const start=i*8;
  for(const [beat,step] of phrase)write('flute',start+beat,step,.672+.132*Math.cos(beat*1.56+i));
  const close=i===3||i===7;
  for(const half of [0,1]){
    const a=start+half*4,root=grounds[i][half];
    const settle=close&&half;
    write('bass',a,root,.72);
    write('treble',a+1,root+2,.72);
    write('zheng',a,root,.836);
    write('zheng',a+.5,root+2,.518);
    write('zheng',a+1,root+5,.654);
    if(!settle){
      write('zheng',a+2,root+3,.524);
      write('zheng',a+3.5,root+2,.431);
      write('bass',a+2.5,root+2,.492);
      write('treble',a+3,root+5,.56);
    }
    const reply=phrase.findLast(([beat,n])=>beat<=half*4+1.5&&n!==null);
    const lead=reply?.[1]??root+5;
    write('pipa',a+1.5,lead,.654);
    write('pipa',a+2,settle?5:lead-1,.542);
    if(!settle){
      if(i===2||i===4)write('pipa',a+2.5,lead,.57);
      write('pipa',a+3,root+5,.681);
    }
    if(!half||settle||i===4)write('bell',a,root,.751);
    if(!settle)write('stone',a+(i%2?2.5:2),root+5,.619);
    write('drum',a,0,half?.61:.826,{hand:1,frequency:98});
    if(!settle){
      write('drum',a+2,0,.476,{hand:0,frequency:126});
      if(i%2===0)write('drum',a+3.5,0,.389,{hand:0,frequency:126});
    }
  }
}

// Each chime has its own fixed pitch. A note and its mallet always use
// the same row, including the nearest stroke on the other side of a loop.
for(const [name,offset] of [['bell',0],['stone',5]]){
  for(const event of score[name]){
    const j=[0,2,3,4].indexOf(event.step-offset);
    const key=j<0?0:j;
    event.frequency=hz([0,2,3,4][key]+offset);
    event.note=chimeSize(name==='bell',key,true);
    event.hand=key>>1;
  }
}
for(const notes of Object.values(score)){
  for(const [i,n] of notes.entries())n.span=(notes[i+1]?.at??(musicPeriod+notes[0].at))-n.at;
}
export const parts=score;

export function phraseAt(notes,t,state,period=musicPeriod){
  const cycle=Math.floor(t/period),beat=t-cycle*period;
  let i=notes.findLastIndex(note=>note.at<=beat);
  const wrap=i<0;
  if(wrap)i=notes.length-1;
  const event=notes[i];
  state.event=event;
  state.next=notes[(i+1)%notes.length];
  state.elapsed=beat-event.at+(wrap?period:0);
  state.remain=event.span-state.elapsed;
  return state;
}

export function musicHits(notes,last,t,emit,period=musicPeriod){
  if(!(t>last)||t-last>.284)return;
  const base=Math.floor(t/period)*period;
  for(const note of notes){
    if(!note.frequency)continue;
    let when=base+note.at;
    if(when>t)when-=period;
    if(when>last)emit(note);
  }
}
