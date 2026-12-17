import * as T from 'three/webgpu';
import {PI,ink,brass,gum,jade,signs,STONE,PAINT,METAL,LIGHT} from '../world/landmark-joinery.js';

const {cos,sin}=Math;
const tube=new T.CylinderGeometry(1,1,1,8);
const hood=new T.CylinderGeometry(.483,1,1,8);
const blue=0x304d4b;
const ochre=0xe5a75f;

export function lantern(m,x,y,z,r){
  const section=(g,t,h,w,d,kind=METAL)=>m.part(g,t,x,y+r*h,z,r*w,r*d,r*w,0,0,0,kind);
  section(tube,ochre,0,.944,2.129,LIGHT);
  section(hood,blue,1.337,1.197,.392);
  section(tube,brass,1.568,.472,.131);
  section(tube,ink,2.043,.049,.867);
  section(tube,brass,-1.319,.431,.211);
  for(const s of signs){
    section(tube,ink,1.073*s,1.071,.186);
    section(tube,brass,.924*s,.99,.053);
  }
  if(!m.near)return;
  for(let i=0;i<8;i++){
    const a=i*PI/4,u=x+.938*r*cos(a),v=z+.938*r*sin(a);
    m.box(0x6f351d,u,y,v,.059*r,r*2.129,.059*r);
    if(i%2)continue;
    m.part(tube,brass,u,y-r*1.256,v,.061*r,.264*r,.061*r,0,0,0,METAL);
    m.part(hood,0x8c2014,u,y-r*1.829,v,.098*r,r,.098*r,0,0,0,PAINT);
  }
  for(let i=0;i<9;i++)section(tube,0xd08a40,(i-4)*.184,.957,.018,PAINT);
}

export function portalLight(m,half,depth,out,feet,drop){
  for(const s of signs){
    m.frame(0,-drop,s*depth*.5,s===1?0:PI);
    for(const k of signs){
      const u=k*(half+1.466);
      m.box(gum,u,7.994,-.263,.425,1.785,1.138);
      m.box(jade,u,8.516,.691,.35,.279,2.122,PAINT);
      m.box(ink,u,8.661,.691,.419,.086,2.234);
      m.box(brass,u,8.574,1.751,.416,.217,.159,METAL);
      m.strut([u,7.393,.11],[u,8.459,1.197],.177,.192,gum);
      lantern(m,u,7.302,1.41,.448);
    }
  }
  m.reset();
  for(const s of signs){
    const x=s*(half+1.8),z=out*(depth*.5+3.2);
    m.frame(0,feet[s],0);
    const step=(geo,c,y,w,h,f=STONE)=>m.part(geo,c,x,y,z,w,h,w,0,0,0,f);
    step(tube,0x655f54,.119,.547,.348);
    step(hood,0x928475,.394,.513,.26);
    step(tube,blue,.854,.254,.823,METAL);
    step(tube,brass,1.177,.311,.079,METAL);
    step(hood,0x6a6151,1.274,.422,.181);
    lantern(m,x,1.753,z,.312);
    step(hood,brass,2.374,.151,.353,METAL);
  }
  m.reset();
}
