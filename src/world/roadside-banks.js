import {pavingSurface} from './paving-surface.js';
import {solid,paintedStone,stonework} from './river-craft.js';

const courses=[0x868371,0x8a867a,0x797567,0x79786c,0x797469];
const wet=[0x444e44,0x465142,0x474b41,0x545546,0x3e443b];

function face(a,b,relief,i){
  const maximum=Math.max(a.top-a.side,b.top-b.side);
  const count=Math.ceil((maximum+.312)/.381);
  const run=Math.max(1,Math.ceil(Math.hypot(b.u-a.u,b.v-a.v)/1.781));
  const point=(t,d,offset=0)=>{
    const value=k=>a[k]+(b[k]-a[k])*t;
    return [value('u')+value('nx')*offset,value('top')-d,value('v')+value('nz')*offset];
  };
  // Step back by a few centimetres between the coping and the wall.
  // The return at each end is buried in the bank or the next slab.
  const nx=(a.nx+b.nx)/2,nz=(a.nz+b.nz)/2;
  for(let j=0;j<=count;j++){
    const top=j?.169+(j-1)*.381:0;
    const base=top+(j?.381:.169);
    const k=j%2?.5:0;
    for(let a=-k;a<run;a++){
      const t0=Math.max(0,a/run),t1=Math.min(1,(a+1)/run);
      const palette=point(t0,base)[1]<.632?wet:courses;
      const color=palette[(i+Math.round(a+k)+3*j)%palette.length];
      const push=j?.025:.065;
      relief([point(t0,top),point(t0,base),point(t1,base),point(t1,top)],color,[nx*push,0,nz*push],.035);
    }
  }
  return count;
}

// Neighbouring panels share the exact sample object. Return the masonry into
// the earth at exposed ends only. Where the depths change, close just the
// unmatched courses instead of superposing two full-height panels.
function returns(quad,joints){
  for(const [p,[first,last]] of joints) {
    const outer=h=>[p.u,h,p.v];
    const inner=h=>[p.u-p.nx*.35,h,p.v-p.nz*.35];
    for(let i=first;i<=last;i++){
      const top=p.top-(i?.169+(i-1)*.381:0),bottom=top-(i?.381:.169);
      const tint=bottom<.632?wet:courses;
      quad([outer(top),outer(bottom),inner(bottom),inner(top)],tint[i%tint.length],.75);
    }
  }
}

export function roadsideBanks(){
  const {sample,register}=pavingSurface(8192);
  const spans=[];
  function wall(a,b){spans.push({a,b});}
  function build(root){
    if(!spans.length)return;
    const geometry=stonework((quad,relief)=>{
      const joints=new Map();
      for(const [i,{a,b}] of spans.entries()) {
        const count=face(a,b,relief,i);
        for(const p of [a,b]){
          const other=joints.get(p);
          if(!other)joints.set(p,[0,count]);
          else if(other[1]===count)joints.delete(p);
          else joints.set(p,[Math.min(other[1],count)+1,Math.max(other[1],count)]);
        }
      }
      returns(quad,joints);
    });
    spans.length=0;
    return solid(root,'roadside-masonry',geometry,paintedStone(),false);
  }
  return {sample,build,stone:{register,wall,stone:true},earth:{register,wall,stone:false}};
}
