import { streetIndex } from './town-footways.js';
import { sampleAnimalPath } from './home-animals.js';

// Keep doorstep animals on the same block. Test the complete orbit,
// not just its centre. At the end of a street the traces describe a
// much wider arc than the wheels.
export function clearPetRoutes(avenues,buckets,ground) {
  const roadAt=streetIndex(avenues);
  function onRoute(x,z,r) {
    return roadAt(x,z).some(p=>(x-p.x)**2+(z-p.z)**2<((p.end?5.48:3.17)+r)**2);
  }
  const all=[...(buckets.dog??[]),...(buckets.cat??[])];
  const stats={moved:0,resting:0,unplaced:0};
  for(const kind of ['dog','cat']) {
    for(const a of buckets[kind]??[]) {
      if(a.isWilderness)continue;
      const x0=a.cx??a.x, z0=a.cz??a.z;
      const room=(kind==='dog'?.56:.384)*(a.scale??1);
      if(!onRoute(x0,z0,room+(a.rx??0)))continue;
      let run=null, rest=null;
      for(let k=0;k<240 && !run;k++){
        const d=.48+.77*Math.sqrt(k);
        const theta=k*2.399963+ a.phase;
        const x=x0+Math.sin(theta)*d, z=z0+Math.cos(theta)*d;
        if(onRoute(x,z,room)) continue;
        if(all.some(b=>a!==b && (x-(b.cx??b.x))**2+(z-(b.cz??b.z))**2 < (1.27+(b.rx??0))**2))continue;
        const y=ground(x,z,room);
        if(!Number.isFinite(y))continue;
        rest??={x,y,z};
        if(a.mode==='static')break;
        const rx=Math.min(a.rx,k<44?1.86:k<95?1.23:.75);
        const rz=rx*.72;
        if(onRoute(x,z,room+rx))continue;
        let open=true;
        for(let s=0;s<20;s++){
          const angle=s*Math.PI*.1;
          const py=ground(x+rx*Math.cos(angle),z+rz*Math.sin(angle),room);
          if(!Number.isFinite(py)||Math.abs(y-py)>.31*rx+.035){open=false;break;}
        }
        if(open)run={cx:x,cz:z,rx,rz};
      }
      if(!run && !rest){stats.unplaced++;continue;}
      if(run)Object.assign(a,run);
      else {
        if(a.mode!=='static')stats.resting++;
        delete a.cx;delete a.cz;delete a.rx;delete a.rz;
        Object.assign(a,rest,{mode:'static',yaw:a.yaw??a.phase});
      }
      stats.moved++;
    }
  }
  return stats;
}

const bodies={
  cat:[.213,.355], dog:[.327,.676], chicken:[.17,.331], goose:[.225,.584],
  goat:[.329,.805], horse:[.476,1.68,.643], donkey:[.4,1.31,.519], buffalo:[.584,1.49,.676],
  deer:[.294,1.465,.374], pheasant:[.143,.373,.102],
};

// A spatial query for the visitor's immediate surroundings. Reuse the
// render path so the skeletal animal and its contact do not drift apart.
export function createAnimalEncounters(buckets,ground) {
  const grid=new Map(), cell=(x,z)=>Math.floor(x/14)*65536+Math.floor(z/14);
  const sample={};
  for(const [kind,[radius,height,length]] of Object.entries(bodies)){
    for(const a of buckets[kind]??[]) {
      if(a.isWilderness&&kind!=='deer'&&kind!=='pheasant')continue;
      const x=a.cx??a.x,z=a.cz??a.z;
      const k=cell(x,z), scale=a.scale??1;
      if(!grid.has(k))grid.set(k,[]);
      grid.get(k).push({a,x,z,kind,r:radius*scale,h:height*scale,extent:(length??0)*scale});
    }
  }
  function each(x,z,fn){
    const k=cell(x,z);
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
      const list=grid.get(k+i+j*65536);
      if(!list)continue;
      for(const item of list) {
        if((item.x-x)**2+(item.z-z)**2 < ((item.a.rx??0)+3.6)**2)fn(item);
      }
    }
  }
  function update(time,dt,p) {
    if(!p || dt<=0)return;
    each(p.x,p.z,({a,r,extent})=>{
      if(a.mode!=='orbit')return;
      const pos=sampleAnimalPath(a,time,sample);
      const dx=p.x-pos.x,dz=p.z-pos.z;
      const dist=Math.hypot(dx,dz);
      const approaching=dx*Math.sin(pos.yaw)+dz*Math.cos(pos.yaw)>.02;
      const room=dist-r-extent;
      const wait=room<1.25 && approaching && Math.abs(p.y-(a.bed??ground(pos.x,pos.z)))<1.23;
      if(wait) {
        const pause=Math.min(1,(1.25-room)*2.11);
        a.delay=(a.delay??0)+dt*pause;
        a.yield=pause;
        a.yieldUntil=time+dt+.1;
      } else if(a.yield)a.yield=0;
    });
  }
  function collect({x,z,add},time) {
    each(x,z,({a,r,h,extent,kind})=>{
      const p=a.mode==='orbit'?sampleAnimalPath(a,time,sample):a;
      if((x-p.x)**2+(z-p.z)**2>3.5**2)return;
      const y=a.bed??(p===a?a.y:undefined)??ground(p.x,p.z);
      add(p.x,y,p.z,r,h);
      if(extent>0) {
        const dx=extent*Math.sin(p.yaw),dz=extent*Math.cos(p.yaw);
        add(p.x+dx,y,p.z+dz,r*.83,h);
        add(p.x-dx,y,p.z-dz,r*.83,h);
        if(kind==='deer'){
          const d=.731*a.scale;
          add(p.x+Math.sin(p.yaw)*d,y,p.z+Math.cos(p.yaw)*d,.286*a.scale,h);
        }else if(a.browse){
          const s=a.scale;
          // Protect the muzzle and the two shoulder-high horn arcs.
          const fx=Math.sin(p.yaw)*s,fz=Math.cos(p.yaw)*s;
          add(p.x+fx*1.127,y,p.z+fz*1.127,.327*s,h);
          for(const sign of [-1,1])add(p.x+fx*.736+fz*.384*sign,y,p.z+fz*.736-fx*.384*sign,.211*s,h);
        }
      }
    });
  }
  return {update,collect};
}
