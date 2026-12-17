import {courtPoolAt} from '../src/bianliang/court-pool-plan.js';
import {canalReaches} from '../src/bianliang/creek-crossings.js';
import {canals,channelOpenings,ditchOpenings} from '../src/bianliang/water-gardens.js';
import {openBank} from '../src/bianliang/garden-reeds.js';
import {boatsClear} from '../src/bianliang/water-habitat.js';

// Use the actual water body, not a character walking height. The latter
// includes bridges over rivers as well as the road below raised canals.
export function koiWater(ground,x,z,margin=0){
  const pool=courtPoolAt(x,z,-margin);
  if(pool)return pool;
  const open=(spans,t)=>spans.some(([a,b])=>t>=a+margin&&t<=b-margin);
  if(Math.abs(Math.abs(x)-11.2)+margin<2.22-.46/2&&open(ditchOpenings,z))return {bed:2.64,water:2.96};
  for(let i=0;i<canals.length;i++){
    const [axis,base,,,half,water]=canals[i];
    const across=axis==='z'?x:z,along=axis==='z'?z:x;
    if(Math.abs(across-base)+margin>=half||!open(channelOpenings[i],along))continue;
    const {baseY,isMarble}=canalReaches[i];
    return {bed:baseY+(isMarble?-.055:-.009)+.07,water};
  }
  const bed=ground.meshGroundAt(x,z);
  if(bed>=0||!openBank(x,z,margin))return null;
  return {bed,water:0};
}

// Sample both ends and the centre of the swimming silhouette. Test the
// whole shoal including instances not currently submitted by the camera.
export function inspectKoi(ground,school,box){
  const issues=[];
  let samples=0;
  for(const [index,fish] of school.entries()){
    const {cx,cz,rx,rz,y,water,scale}=fish;
    const n=Math.max(64,Math.ceil(2*Math.PI*Math.max(rx,rz)/.215));
    const low=y+(box.min.y-.014)*scale,high=y+(box.max.y+.014)*scale;
    let reported=false;
    for(let i=0;i<n;i++){
      const a=i*2*Math.PI/n,c=Math.cos(a),s=Math.sin(a);
      const x=cx+rx*c,z=cz+rz*s;
      const length=Math.hypot(rx*s,rz*c);
      const dx=-rx*s/length*Math.sign(fish.angSpeed),dz=rz*c/length*Math.sign(fish.angSpeed);
      for(const end of [box.min.z,0,box.max.z]){
        const fx=x+end*dx*scale,fz=z+end*dz*scale;
        const p=koiWater(ground,fx,fz,.138*scale);
        const issue=!p||Math.abs(p.water-water)>.003?'bank':
          low<p.bed?'bed':high>p.water?'above':p.water===0&&!boatsClear(fx,fz,.148*scale)?'boat':'';
        samples++;
        if(issue&&!reported){
          issues.push({index,issue,fx,fz,low,high,water,profile:p});
          reported=true;
        }
      }
    }
  }
  return {samples,routes:school.length,issues};
}
