// Legacy 38k fallback only. Its UV islands were simplified independently.
// Reconcile nearby boundary samples without touching the restored HD mesh.
const prepared = new WeakSet();
export function repairHeroHead(mesh) {
  const g = mesh?.geometry;
  if (mesh?.name !== 'Hero_LiXiaoyao' || !g?.index || g.attributes.position.count !== 41603 ||
      g.index.count !== 113997 || !mesh.skeleton || prepared.has(g)) return;
  const {position, normal, skinWeight, skinIndex} = g.attributes;
  const head = mesh.skeleton.bones.findIndex(b=>b.name==='Head');
  const neck = mesh.skeleton.bones.findIndex(b=>b.name==='Neck');
  if (!normal || !skinWeight || !skinIndex || head<0 || neck<0) return;
  prepared.add(g);
  const p=position.array, n=normal.array, tris=g.index.array, size=position.count;
  const island = Uint32Array.from({length:size}, (_,i)=>i);
  function root(i) {
    while (island[i]!==i) { island[i]=island[island[i]]; i=island[i]; }
    return i;
  }
  const boundaries=new Map();
  for (let f=0; f<tris.length; f+=3) {
    const a=tris[f], b=tris[f+1], c=tris[f+2];
    if (Math.max(p[a*3+1],p[b*3+1],p[c*3+1])<1.4) continue;
    island[root(a)]=island[root(b)]=root(c);
    for (let k=0;k<3;k++) {
      const i=tris[f+k], j=tris[f+(k+1)%3];
      const key=Math.min(i,j)*size+Math.max(i,j);
      if (!boundaries.delete(key)) boundaries.set(key,[i,j]);
    }
  }
  const border=new Set();
  for (const [a,b] of boundaries.values()) { border.add(a);border.add(b); }
  const near=new Map(), points=[];
  const bucket=(x,y,z)=>Math.floor(x*100)*1000000+Math.floor(y*100)*1000+Math.floor(z*100);
  const offsets=[];
  for(let a=-1;a<=1;a++) for(let b=-1;b<=1;b++) for(let c=-1;c<=1;c++) offsets.push(a*1000000+b*1000+c);
  for (let i=0;i<size;i++) {
    const y=p[i*3+1];
    if (y < 1.41) continue;
    let influence=0;
    for(let k=0;k<4;k++) {
      const bone=skinIndex.getComponent(i,k);
      if (bone===head || bone===neck) influence+=skinWeight.getComponent(i,k);
    }
    if (influence<.999) continue;
    const a=i*3, key=bucket(p[a],y,p[a+2]);
    if (!near.has(key)) near.set(key,[]);
    near.get(key).push(i);
    points.push(i);
  }

  // Match only between disconnected patches. The distance limit keeps separate
  // locks of hair, the lips, and both sides of the nose distinct.
  const group=new Map();
  function dist(a,b) {
    return (p[a]-p[b])**2+(p[a+1]-p[b+1])**2+(p[a+2]-p[b+2])**2;
  }
  const pairs=[];
  for(const i of points) {
    if(!border.has(i)) continue;
    const a=i*3, key=bucket(p[a],p[a+1],p[a+2]);
    const limit=(p[a+2]>.085 && Math.abs(p[a])<.065 && p[a+1]<1.67 ? .0038 : .0019)**2;
    for(const offset of offsets) {
      const list=near.get(key+offset);
      if (!list) continue;
      for(const j of list) {
        if(j<=i || !border.has(j) || root(i)===root(j)) continue;
        const d=dist(a,3*j);
        if(d<limit) pairs.push([i,j,d]);
      }
    }
  }
  pairs.sort((a,b)=>a[2]-b[2]);
  for (const [i,j] of pairs) {
    const left=group.get(i)??[i], right=group.get(j)??[j];
    if(left===right || left.some(a=>right.some(b=>root(a)===root(b) || dist(3*a,3*b)>.004**2))) continue;
    const both=left.concat(right);
    for(const k of both) group.set(k,both);
  }
  for (const members of new Set(group.values())) {
    for(let k=0;k<3;k++) {
      let s=0;
      for(const i of members) s+=p[i*3+k];
      for(const i of members) p[i*3+k]=s/members.length;
    }
  }

  // The original chin partly follows the neck. Transfer the jaw to the skull
  // while smoothly distributing rotation down the throat into the collar.
  const ns=n.slice();
  for (const i of points) {
    const a=i*3, x=p[a], y=p[a+1], z=p[a+2];
    const t=Math.max(0,Math.min(1,(y-1.432+Math.max(0,z-.06)*.49)/.093));
    const amount=t*t*(3-2*t);
    skinIndex.setXYZW(i,head,neck,0,0);
    skinWeight.setXYZW(i,amount,1-amount,0,0);
    const face= Math.abs(x)<.069 && z>.075 && y<1.674;
    if (!face && !group.has(i)) continue;
    const radius=face?.009:.002;
    const key=bucket(x,y,z);
    let dx=0,dy=0,dz=0;
    for (const offset of offsets) {
      const list=near.get(key+offset);
      if (!list) continue;
      for (const j of list) {
        const b=3*j, d=dist(a,b);
        if(d>=radius*radius) continue;
        const w=(1-d/(radius*radius))**2;
        dx+=w*ns[b]; dy+=w*ns[b+1]; dz+=w*ns[b+2];
      }
    }
    const len=Math.hypot(dx,dy,dz);
    if(len>1e-6) normal.setXYZ(i,dx/len,dy/len,dz/len);
  }
  position.needsUpdate=normal.needsUpdate=skinWeight.needsUpdate=skinIndex.needsUpdate=true;
}
