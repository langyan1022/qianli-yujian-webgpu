import { CatmullRomCurve3, Vector3 } from 'three/webgpu';
import { isle, smooth, lerp } from './survey.js';

// A serpentine stone stair skirts the eastern ridge and doubles back on
// the high saddle. Every joint belongs to both neighbouring treads.
const spine=[
  [22.5,31],[43,26],[66,16],[81,-7],[90,-38],[111,-54],
  [118,-92],[101,-119],[78,-153],[62,-171],[26,-182],[3,-169],
  [21,-151],[32,-133],[19,-119],[21,-96],[3,-81],[-23,-91],[-30.34,-105.91],
];

const cell=12;
const key=(i,j)=>i*2048+j;

export function mountainPath(){
  const curve=new CatmullRomCurve3(spine.map(([x,z])=>new Vector3(x,0,z)));
  curve.arcLengthDivisions=2056;
  const length=curve.getLength();
  const steps=1288;
  const rank=14,run=steps/rank;
  // A wider landing every fourteen steps keeps the pace distinct.
  const height=(isle.summitY-isle.floor)/(steps-run);
  const thickness=length/(steps+1.16*run);
  const joints=[],coarse=[],lookup=new Map();
  let d=0,y=isle.floor;
  for(let i=0;i<=steps;i++){
    const t=Math.min(1,d/length),p=curve.getPointAt(t),tangent=curve.getTangentAt(t);
    const {x,z}=p;
    const nx=-tangent.z,nz=tangent.x;
    const h=1.348+.103*Math.sin(t*46)+.09*Math.sin(t*20);
    joints.push({x,y,z,nx,nz,h,d});
    if(i%4===0||i===steps)coarse.push({x,y,z,d,i});
    if(i%rank)y+=height;
    d+=thickness*(i%rank?1:2.16);
  }
  for(let j=1;j<coarse.length;j++){
    const a=coarse[j-1],b=coarse[j];
    const dx=b.x-a.x,dz=b.z-a.z;
    const piece={a,b,dx,dz,inv:1/(dx*dx+dz*dz)};
    for(let u=Math.floor((a.x-16)/cell);u<=Math.floor((a.x+16)/cell);u++){
      for(let v=Math.floor((a.z-16)/cell);v<=Math.floor((a.z+16)/cell);v++){
        const id=key(u,v);
        if(!lookup.has(id))lookup.set(id,[]);
        lookup.get(id).push(piece);
      }
    }
  }
  function projection(x,z,reach=13){
    const entries=lookup.get(key(Math.floor(x/cell),Math.floor(z/cell)));
    if(!entries)return;
    let best=reach*reach,segment,t;
    for(const r of entries){
      const u=x-r.a.x,v=z-r.a.z;
      const k=Math.max(0,Math.min(1,(u*r.dx+v*r.dz)*r.inv));
      const distance=(u-r.dx*k)**2+(v-r.dz*k)**2;
      if(distance<best){segment=r;t=k;best=distance;}
    }
    if(!segment)return;
    const {a,b}=segment,station=lerp(a.d,b.d,t);
    let index=a.i;
    while(index<b.i && station>=joints[index+1].d)index++;
    const j=joints[index];
    return {y:j.y,distance:Math.sqrt(best),edge:j.h,index,level:lerp(a.y,b.y,t),station};
  }
  function bed(x,z,ground){
    const r=projection(x,z);
    if(!r)return ground;
    const finish=smooth(r.station,length-7,length-2);
    const blend=1-smooth(r.distance,2.32,6.01+Math.min(6.82,Math.abs(r.level-ground)*.26));
    return lerp(ground,r.level-.347+.154*finish,blend);
  }
  return {length,joints,projection,bed,height,steps};
}
