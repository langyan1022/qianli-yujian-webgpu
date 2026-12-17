// CSS viewport ≠ physical resolution on scaled Windows displays. Keep the
// existing per-realm caps in auto, with an explicit native option for high.
export function displayOptions(search) {
  const q=new URLSearchParams(search);
  return {native:q.get('resolution')==='native',msaa:q.get('aa')==='msaa'};
}

// URL overrides are for a single launch. A deliberate menu choice can
// keep native pixels across reloads without changing the default preset.
export function displayPreference(search,stored) {
  const q=new URLSearchParams(search),quality=q.get('quality'),resolution=q.get('resolution');
  const requested=['high','medium','low'].includes(quality)?quality:null;
  const native=resolution==='native'||(!resolution&&!requested&&stored==='native');
  const level=requested||(native||stored==='native'?'high':stored);
  return {level,native:native&&level==='high'};
}

// Moving a window, or restoring a realm on a different display, can
// change dppx with no resize or media-query event. Check the scalar in
// the existing render loop. Only read layout when the density changes.
export function watchScreen(resize,signal,host=window){
  let density=host.devicePixelRatio;
  function sync(){
    density=host.devicePixelRatio;
    resize();
  }
  host.addEventListener('resize',sync,{signal});
  return function checkDensity(){
    if(!signal?.aborted&&density!==host.devicePixelRatio)sync();
  };
}

// Set both logical size and scale together. A second ResizeObserver
// callback for the same canvas should not reallocate its attachments.
export function fitDisplay(renderer,width,height,limit,native,dpr=globalThis.devicePixelRatio||1){
  const ratio=renderRatio(dpr,limit,native);
  const el=renderer.domElement;
  if(renderer.getPixelRatio()===ratio && el.width===Math.floor(width*ratio) &&
      el.height===Math.floor(height*ratio))return false;
  renderer.setDrawingBufferSize(width,height,ratio);
  return true;
}

export function realmAddress(src,search,nativeOverride) {
  const options=displayOptions(search);
  const native=nativeOverride??options.native,msaa=options.msaa;
  const extra=[];
  if(native)extra.push('resolution=native');
  if(msaa)extra.push('aa=msaa');
  return extra.length ? src+(src.includes('?')?'&':'?')+extra.join('&') : src;
}

export function renderRatio(dpr,cap,native) {
  return native ? dpr : Math.min(dpr,cap);
}

// At four million pixels a pair of 4× HDR + depth multisample buffers
// costs another 183 MiB. Use a single linear HDR sample and detect edges
// in the existing final pass on high-density screens.
export function highDensityAA(width,height,ratio,msaa) {
  return !msaa && width*height*ratio*ratio>=4_000_000;
}
