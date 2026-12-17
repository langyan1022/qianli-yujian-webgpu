// A location change can expose a large number of new buffers and shaders.
// Let the old frame stay on screen until the first one at the destination
// has actually made it through the GPU queue.
export function createVisitTransition({paint,prepare,compile,draw,ready,pause,resident=()=>true,waitForScene}) {
  const warm = new Set();
  let busy=false, pauseRequested=false;
  function open(title) {
    const el=document.createElement('dialog');
    el.className='visit-arrival';
    el.setAttribute('aria-label','前往'+title);
    el.addEventListener('cancel',e=>{e.preventDefault();pauseRequested=true;});
    const name=document.createElement('div');
    name.textContent=title;
    const hint=document.createElement('small');
    hint.textContent='正在铺开沿途景色';
    el.append(name,hint);
    document.body.appendChild(el);
    el.showModal();
    return {el,hint};
  }
  async function visit(id,name,move,notify) {
    if(busy)return;
    move();
    if(warm.has(id)&&resident(id)){
      notify();
      return;
    }
    busy=true;
    let view;
    try {
      view=open(name);
      const {hint}=view;
      await paint();
      prepare();
      let last=-1;
      await compile(({loaded,total})=>{
        const n=Math.floor(loaded/total*32);
        if(!(total>0)||n<=last)return;
        hint.textContent='准备近景　'+loaded+' / '+total;
        last=n;
      });
      const pending=waitForScene?.(id);
      if(pending){
        hint.textContent=pending.label;
        await pending.ready;
      }
      hint.textContent='正在绘制眼前景色';
      await paint();
      draw();
      await ready();
      warm.add(id);
    } finally {
      view?.el.close();
      view?.el.remove();
      busy=false;
      if(pauseRequested){
        pauseRequested=false;
        pause();
      }
    }
    notify();
  }
  return {visit,invalidate(){warm.clear();},requestPause(){pauseRequested=true;},get busy(){return busy;}};
}
