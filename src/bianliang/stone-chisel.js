import * as T from 'three/webgpu';
import {STONE,METAL,PI} from '../world/landmark-joinery.js';

const {sin,cos,hypot,ceil,min,max}=Math;
const orb=new T.SphereGeometry(1,16,9),gem=new T.SphereGeometry(1,7,4);

// Low relief in the face plane of a gate pier. Each stroke has its own
// width profile, a rounded ridge and undercut edges. One unit in a
// drawing is one metre. The last coordinate runs out from the background.
export function carving(m,originX,originY,face,scale=1,mirror=1){
  function pebble(x,y,z,w,h=w,d=.06,colour=0xa59b7f,angle=0,finish=STONE){
    if(!m.near&&Math.max(w,h)<.065)return;
    m.part(m.near?orb:gem,colour,originX+mirror*scale*x,originY+scale*y,face+z*scale,
      w*scale,h*scale,d*scale,0,0,angle*mirror,finish);
  }
  function line(points,width,depth,colour=0x9f9681,height=.054,finish=STONE){
    if(!m.near&&(typeof width==='number'?width:width(.5))<.047)return;
    const trace=new T.CatmullRomCurve3(points.map(([x,y,d=0])=>new T.Vector3(x,y,d)));
    const n=m.near?max(points.length*2,ceil(trace.getLength()/.091)):max(3,ceil(trace.getLength()/.288));
    const pos=[],idx=[],bands=m.near?8:4;
    const path=trace.getPoints(n);
    for(let j=0;j<=n;j++){
      const p=path[j],a=path[max(0,j-1)],b=path[min(n,j+1)];
      const dx=b.x-a.x,dy=b.y-a.y,len=hypot(dx,dy)||1;
      const t=j/n;
      const radius=typeof width==='number'?width:width(t);
      const lift=height*min(1,radius/.035);
      for(let k=0;k<=bands;k++){
        const foot=k===0||k===bands;
        const ang=PI*((min(bands-1,max(1,k))-1)/(bands-2)-.5);
        const off=radius*sin(ang)*(foot?.871:1);
        pos.push(originX+mirror*scale*(p.x+dy*off/len),originY+scale*(p.y-dx*off/len),
          face+scale*(foot?-.009:depth+p.z+lift*cos(ang)));
        if(!j||!k)continue;
        const q=j*(bands+1)+k,r=q-bands-1;
        if(mirror>0)idx.push(r-1,r,q,q,q-1,r-1);
        else idx.push(r-1,q,r,q,r-1,q-1);
      }
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    g.setIndex(idx);
    g.computeVertexNormals();
    m.surface(g,colour,false,1,finish);
  }
  function tuft(points,w,z,c,h=.044){
    line(points,t=>.003+w*sin(PI*t)**.768,z,c,h);
  }
  function curl(x,y,r,z,flip=1,c=0xb2a685){
    const pts=[];
    for(let i=0;i<=19;i++){
      const t=i/19,a=(1.87-2.417*t)*PI,s=r*(1-.873*t);
      pts.push([x+flip*s*cos(a),y+s*sin(a)]);
    }
    line(pts,t=>.096*r*(1.301-.665*t),z,c,.038);
  }
  function cloud(x,y,r,flip=1){
    const pts=[[-1.216,-.435],[-.654,-.276],[-.475,.055],[-.211,.082],
      [.113,.482],[.496,.459],[.697,.223],[1.067,.18],[1.192,-.092],[.977,-.316],
      [.411,-.254],[.19,-.353],[-.373,-.44],[-.745,-.599]];
    const under=[[-1.437,-.795],[-.486,-.634],[.249,-.572],[.816,-.384],[1.327,-.426]];
    const map=([a,b])=>[x+a*r*flip,y+b*r];
    tuft(pts.map(map),r*.088,.014,0x978c72);
    tuft(under.map(map),r*.044,.011,0x93846c);
    curl(x+.27*r*flip,y+.077*r,r*.329,.034,flip);
  }
  function eye(x,y,z,r=.069){
    pebble(x,y,z,r*1.43,r,.042,0x464539);
    pebble(x+.017,y,z+.027,r*.691,r*.746,.041,0xc2a263,0,METAL);
    pebble(x+.027,y,z+.06,r*.277,r*.531,.018,0x312d23);
  }
  return {pebble,line,tuft,curl,cloud,eye,detail:m.near};
}
