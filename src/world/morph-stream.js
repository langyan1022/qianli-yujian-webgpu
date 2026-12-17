import {receivePose} from './morph-packet.js';

let worker,shutdown,next=0,disabled=false;
const pending=new Map();

function stop(){
  clearTimeout(shutdown);
  worker?.terminate();
  worker=null;
  for(const {resolve,timer} of pending.values()){
    clearTimeout(timer);
    resolve(null);
  }
  pending.clear();
}

function finish({data:{id,result}}){
  const task=pending.get(id);
  if(!task)return;
  pending.delete(id);
  clearTimeout(task.timer);
  try{
    task.resolve(result?receivePose(result):null);
  }catch{
    task.resolve(null);
  }
  if(!pending.size)shutdown=setTimeout(stop,5000);
}

// One worker per active world. A missing file, unsupported extension or
// unavailable worker falls back to the existing GLTF/Draco path. There is
// no worker dependency for the hero or for offline scene generation.
export function streamCrowdPose(cfg,animal=false){
  if(disabled || !cfg.lod1Url || cfg.rigOnly || typeof Worker==='undefined' ||
     typeof document==='undefined')return null;
  try{
    if(!worker){
      worker=new Worker(new URL('./morph-worker.js',import.meta.url),{type:'module',name:'crowd-poses'});
      worker.onmessage=finish;
      worker.onerror=worker.onmessageerror=event=>{
        event.preventDefault();
        disabled=true;
        stop();
      };
    }
    clearTimeout(shutdown);
    const id=++next,url=new URL(cfg.lod1Url,document.baseURI).href;
    let resolve;
    const response=new Promise(done=>{resolve=done;});
    pending.set(id,{resolve,timer:setTimeout(stop,20000)});
    worker.postMessage({id,url,cfg,animal});
    return response;
  }catch{
    stop();
    return null;
  }
}
