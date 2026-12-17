// The scroll is much longer east to west than north to south. During
// construction both the road and the list of buildings keep growing.
// Index their X extents, then use the original shape test on each candidate.
export function scrollBands() {
  const bins=new Map();
  const cell=x=>Math.floor(x/32);
  function add(item,left,right=left) {
    const start=cell(left),end=cell(right);
    if(!Number.isFinite(start)||!Number.isFinite(end))return;
    for(let i=start;i<=end;i++) {
      let list=bins.get(i);
      if(!list)bins.set(i,list=[]);
      list.push(item);
    }
  }
  function some(x,pad,hit) {
    const first=cell(x-pad),last=cell(x+pad);
    if(!Number.isFinite(first)||!Number.isFinite(last))return false;
    for(let i=first;i<=last;i++) {
      const list=bins.get(i);
      if(list&&list.some(hit))return true;
    }
    return false;
  }
  return {add,some};
}
