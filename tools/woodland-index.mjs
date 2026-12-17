import { mkdir, writeFile } from 'node:fs/promises';

export const clamp=t=>Math.max(0,Math.min(t,1));
export function rnd(i,j,s=0){
  let k=Math.imul(i,73856093)^Math.imul(j,19349663)^Math.imul(s,83492791);
  k=Math.imul(k^k>>>16,0x7feb352d);
  k=Math.imul(k^k>>>15,0x846ca68b);
  return ((k^k>>>16)>>>0)/4294967296;
}
export function noise(x,z,s){
  const i=Math.floor(x),j=Math.floor(z),a=x-i,b=z-j;
  const u=a*a*(3-2*a),v=b*b*(3-2*b);
  return (rnd(i,j,s)*(1-u)+rnd(i+1,j,s)*u)*(1-v)+(rnd(i,j+1,s)*(1-u)+rnd(i+1,j+1,s)*u)*v;
}
export const cellKey=(x,z)=>x*65536+z;

export function woodlandPlanner(){
  const cells=new Map(),used=new Map();
  const counts=[0,0,0,0,0];
  function reserve(x,z){
    const k=cellKey(Math.floor(x/4),Math.floor(z/4));
    if(!used.has(k))used.set(k,[]);
    used.get(k).push(x,z);
  }
  function close(x,z,r){
    const k=cellKey(Math.floor(x/4),Math.floor(z/4));
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
      const list=used.get(k+cellKey(i,j));
      if(!list)continue;
      for(let n=0;n<list.length;n+=2)if((x-list[n])**2+(z-list[n+1])**2<r*r)return true;
    }
    return false;
  }
  function place(x,y,z,type,size,seed){
    const u=Math.floor(x/64),v=Math.floor(z/64);
    const k=cellKey(u,v);
    if(!cells.has(k))cells.set(k,{u,v,list:[]});
    const list=cells.get(k).list;
    list.push([Math.floor((x-u*64)*1024),Math.floor((z-v*64)*1024),Math.round(y*100),
      type,Math.min(255,Math.round(size*16)),Math.floor(256*seed),Math.floor(256*rnd(Math.round(37*x),Math.round(z*11),80))]);
    counts[type]++;
    reserve(x,z);
  }
  async function write(name,woodlandTotal){
    const total=counts.reduce((a,b)=>a+b,0);
    const result=Buffer.alloc(8+6*cells.size+10*total);
    let ptr=result.writeUInt32LE(0x31574c51);
    ptr=result.writeUInt32LE(cells.size,ptr);
    for(const {u,v,list} of [...cells.values()].sort((a,b)=>a.u-b.u||a.v-b.v)){
      ptr=result.writeInt16LE(u,ptr);
      ptr=result.writeInt16LE(v,ptr);
      ptr=result.writeUInt16LE(list.length,ptr);
      for(const a of list){
        for(let i=0;i<3;i++)ptr=result.writeUInt16LE(a[i],ptr);
        for(let i=3;i<7;i++)ptr=result.writeUInt8(a[i],ptr);
      }
    }
    if(total<10000||ptr!==result.length)throw Error('Invalid layout');
    const dir='public/assets/woodlands';
    await mkdir(dir,{recursive:true});
    await writeFile(dir+'/'+name,result);
    console.log({total,woodlandTotal,counts,cells:cells.size,bytes:ptr});
  }
  return {cells,counts,place,close,reserve,write};
}
