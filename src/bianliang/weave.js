import * as T from 'three/webgpu';
import {pose} from '../world/citizen-pose.js';
import {hold} from '../world/hand-prop.js';
import {bambooGrips} from './dip-silk.js';
import {warp,seatAdvance} from './loom-frame.js';

const {smoothstep,lerp}=T.MathUtils;
const {sin}=Math;
const grips=bambooGrips(true);

// A throw and a catch use the outside third of the shuttle. Hands
// stay out of the shed in transit and both move to the reed afterwards.
export function throwShuttle(p,t,machine){
  const q=machine.set(t),{f,side,x,beat}=q;
  p.footrests=q;
  const pull=smoothstep(f,.453,.576)-smoothstep(f,.869,.976);
  const lean=.329-.123*beat+.043*sin(f*Math.PI);
  pose(p,t,0,0,lean,.66*x,.411-.069*beat,.26,.369,1.041,.546);
  for(let i=0;i<2;i++){
    const s=i?-1:1;
    const {contact,turn}=grips[i];
    const push=s===side;
    const touch=push?1-smoothstep(f,.167,.251):smoothstep(f,.321,.407);
    const finger=s*lerp(.424,T.MathUtils.clamp(x*s+.027,.362,.475),touch);
    const u=lerp(finger,s*.396,pull);
    const h=lerp(lerp(.994,warp,touch),warp+.143,pull);
    const z=lerp(lerp(.493,.599,touch),q.reed,pull)-seatAdvance;
    hold(p,i,u,h,z,-s,0,0,null,-.764+pull*.48,-.449,contact);
    p.rig.arms[i].wrist.quaternion.multiply(turn);
  }
}
