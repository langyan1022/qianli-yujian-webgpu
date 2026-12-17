// A drift is timed in metres, independent of the number of rendered frames.
// Neighbours share the local current and keep their spacing through a bend.
const tau=2*Math.PI;
function noise(s){
  const n=Math.sin(s*97.582+1.29)*28554.315;
  return n-Math.floor(n);
}

export function lightDrift(id,length,point,{
  interval=16,speed=.39,height=0,spread=.74,closed=false,
  scale=1,seed=1,wet=null,spacing=1.28,minimum=1,
}={}){
  const lamps=[],patches=Math.max(1,Math.floor(length/interval));
  const step=length/patches;
  let loX=Infinity,loZ=Infinity,hiX=-Infinity,hiZ=-Infinity;
  const p={};
  for(let i=0;i<=48;i++){
    point(i/48,0,p);
    loX=Math.min(loX,p.x);loZ=Math.min(loZ,p.z);
    hiX=Math.max(hiX,p.x);hiZ=Math.max(hiZ,p.z);
  }
  for(let i=0;i<patches;i++){
    const k=seed+i*89;
    const count=Math.min(Math.floor(step/(spacing*1.825)),minimum+Math.floor((5.63-minimum)*noise(k+12)));
    const centre=(i+.24+.52*noise(k))*step;
    const drift=(noise(k+2)-.5)*spread;
    for(let j=0;j<count;j++){
      const s=k+j*73;
      lamps.push({
        start:centre+(j-(count-1)*.5)*spacing+noise(s+15)*.18,
        slip:drift+(noise(s+22)-.5)*spread,
        phase:noise(s+7)*tau,
        size:(.792+.364*noise(s+5))*scale,
        dye:noise(s+11),
      });
    }
  }
  function project(lamp,time,out){
    const d=(lamp.start+length+speed*time)%length;
    const side=lamp.slip+.113*spread*Math.sin(.387*time+lamp.phase);
    point(d/length,side,out);
    if(wet&&!wet(out.x,out.z))return false;
    out.y=height;
    out.fade=closed?1:Math.min(1,d/2.62,(length-d)/2.62);
    return true;
  }
  const visible=(x,z,r)=>x>loX-r-19&&x<hiX+r+19&&z>loZ-r-19&&z<hiZ+r+19;
  return {id,lamps,project,visible};
}

export function poolDrift(name,x,z,a,b,options){
  return lightDrift(name,Math.PI*(a+b),(u,v,p)=>{
    p.x=x+(a+v)*Math.cos(u*tau);
    p.z=z+(b+v)*Math.sin(u*tau);
  },{closed:true,speed:.207,...options});
}
