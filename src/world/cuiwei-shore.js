import * as T from 'three/webgpu';
import {pushAlignedOrObbCollider} from '../song-metrics.js';
import {pavingSurface} from './paving-surface.js';
import {stonework,paintedStone,paintedWood,solid,copies} from './river-craft.js';
import {parapet,rails,cordage} from './canal-rail.js';
import {lake,lakeSurvey,shorePoint,islandEdge} from './cuiwei-plan.js';
import {steppingBridge} from './cuiwei-bridge.js';

const {abs,atan2,hypot,PI,max,ceil}=Math;
const paving=[0x89847b,0x928f82,0x8b897d,0x909080,0x827e76,0x908b83,0x838480];
const wall=[0x706e62,0x75736c,0x75736b,0x6e7066,0x777775,0x817f73];
const wash=[0x444f43,0x454738,0x4a4b43,0x474739,0x384238];
const top=(p,v)=>shorePoint(p,v);
const mid=(a,b,t)=>a.map((n,i)=>n+(b[i]-n)*t);

function shoreWall(a,b,relief,i){
  const rows=ceil((max(a.y,b.y)+.591)/.393);
  const nx=(a.nx+b.nx)/2,nz=(a.nz+b.nz)/2;
  const p=(u,d)=>mid(shorePoint(a,0,-d),shorePoint(b,0,-d),u);
  for(let j=0;j<=rows;j++){
    const d=j?.202+(j-1)*.393:0;
    const e=d+(j?.393:.202);
    const low=a.y-e;
    const palette=!j?paving:low<.478?wash:wall;
    const h=!j?.059:low<.1?.051:.026;
    // Break the bond every other course. Water staining stays at the
    // same river elevation even under the highest point of the path.
    const cut=j%2?.346+.217*(1+Math.sin(i*1.397))*.5:1;
    const keystone=(s,t,k)=>relief([p(s,d),p(t,d),p(t,e),p(s,e)],
      palette[(i*3+j*11+k)%palette.length],[-nx*h,0,-nz*h],.033);
    keystone(0,cut,0);
    if(cut!==1)keystone(cut,1,1);
  }
}

function pavingStone(relief,surface,points,color){
  surface.register(points);
  relief(points.map(([x,y,z])=>[x,y-.013,z]),color,[0,.013,0],.032);
}

function shoreRoad(rows,ground,surface,rail){
  return stonework((quad,relief)=>{
    for(let i=1;i<rows.length;i++){
      const a=rows[i-1],b=rows[i];
      shoreWall(a,b,relief,i);
      const joints=[0,.427,1.217,1.94,2.672,3.396,a.width];
      for(let j=1;j<joints.length;j++){
        const from=joints[j-1],to=joints[j];
        pavingStone(relief,surface,[top(a,from),top(a,to),top(b,to),top(b,from)],
          paving[(i*2+j*3)%paving.length]);
      }
      if(!b.gap)rail(top(a,.187),top(b,.187),i%2===0);
      // Taper the outermost strip down to the exposed terrain. Along
      // the east canal it meets the towpath, including both abutments.
      const edge=p=>{
        const q=top(p,p.width+.667);
        q[1]=Math.max(p.y-.157,ground(q[0],q[2])+.021);
        return q;
      };
      const r=edge(a),s=edge(b);
      const rim=[top(a,a.width),r,s,top(b,b.width)];
      quad(rim,0x736e62);
      surface.register(rim);
      const foot=q=>[q[0],Math.min(q[1]-.291,ground(q[0],q[2])-.118),q[2]];
      quad([r,foot(r),foot(s),s],0x686659);
    }
    for(const end of [rows[0],rows.at(-1)]){
      const a=top(end,0),b=top(end,end.width);
      const pt=(f,h)=>mid(a,b,f).map((n,i)=>i===1?n-h:n);
      for(let i=0;i<4;i++)for(let j=0;j<8;j++){
        const u=i/4,v=(i+1)/4,h=.388*j;
        relief([pt(u,h),pt(v,h),pt(v,h+.388),pt(u,h+.388)],wall[(i+j)%wall.length],
          [0,0,end===rows[0]?.029:-.029],.041);
      }
    }
  });
}

// The old rectangular hit region reached outside the oval, creating
// invisible corners over the water. Tile and sample the very same fan.
function fangzhou(y,surface,rail){
  const {rx,rz,bridge:z,island:x}=lake;
  const gap=Math.asin(lake.walk/rz),start=PI+gap,end=3*PI-gap;
  const points=Array.from({length:41},(_,i)=>islandEdge(start+(end-start)*i/40,y));
  points.push(islandEdge(start,y));
  return stonework((quad,relief)=>{
    for(let i=1;i<points.length;i++){
      const a=points[i-1],b=points[i];
      shoreWall(a,b,relief,i+45);
      const p=(v,f)=>[v.x+v.nx*rx*f,y,v.z+v.nz*rz*f];
      const fractions=[0,.067,.153,.248,.348,.441,.537,.628,.72,.85];
      for(let j=1;j<fractions.length;j++){
        const u=fractions[j-1],v=fractions[j];
        pavingStone(relief,surface,[p(a,u),p(a,v),p(b,v),p(b,u)],paving[(i+j*2)%paving.length]);
      }
      const core=[p(a,.85),[x,y,z],p(b,.85)];
      quad(core,paving[i%paving.length]);
      surface.register([...core,core[2]]);
      if(i<points.length-1)rail(top(a,.151),top(b,.151),i%2===0);
    }
  });
}

const key=(x,z)=>x.toFixed(3)+'/'+z.toFixed(3);

function lakeLights(root,posts,{turns,bank},lights,colliders){
  const poles=[];
  function lamp([x,y,z],yaw,k){
    posts.delete(key(x,z));
    poles.push([x,y,z,yaw,k]);
    const size=.789*k;
    lights.push([x+Math.sin(yaw)*.795*k,y+2.793*k-.671*size,z+Math.cos(yaw)*.795*k,size,poles.length%3!==1]);
    pushAlignedOrObbCollider(colliders,{ox:x,oz:z,baseY:y,w:.224*k,d:.224*k,h:3.14*k,tag:'cuiwei-lamp'});
  }
  let prior=-7;
  for(let i=1;i<bank.length-2;i+=2){
    const p=bank[i];
    if(p.distance-prior<14.518||p.gap)continue;
    if(p.x<85&&abs(p.z-lake.bridge)<3.55)continue;
    if(p.z<904&&abs(p.x-lake.house)<5.859)continue;
    lamp(top(p,.187),atan2(-p.nx,-p.nz),.863);
    prior=p.distance;
  }
  for(const [i,yaw] of [[2,-3*PI/4],[4,-PI/4],[6,-PI/4],[8,-3*PI/4]]){
    const {x,z}=turns[i];
    const p=[...posts.values()].find(([a,,b])=>abs(a-x-1.023*Math.sign(Math.sin(yaw)))<.024&&
      abs(b-z-1.023*Math.sign(Math.cos(yaw)))<.024);
    if(p)lamp(p,yaw,.778);
  }
  copies(root,'cuiwei-bank-light-posts',cordage(),paintedWood(),poles,false);
}

export function lakeStones(parent,ground,quays,colliders,lights=[]){
  const root=new T.Group();
  root.name='qingxi-cuiwei-inner-lake';
  parent.add(root);
  const survey=lakeSurvey(ground,quays?.sample);
  const surface=pavingSurface(),mat=paintedStone();
  const links=[],posts=new Map();
  const post=(p,yaw)=>posts.set(key(p[0],p[2]),[...p,yaw]);
  function rail(a,b,carved=true,bridge=false){
    const dx=b[0]-a[0],dz=b[2]-a[2];
    const yaw=-atan2(dz,dx);
    const top=max(a[1],b[1]);
    const low=Math.min(a[1],b[1])-.04;
    const n=ceil(hypot(dx,dz)/1.47);
    if(carved)post(a,yaw);
    for(let j=0;j<n;j++){
      const l=mid(a,b,j/n),r=mid(a,b,(j+1)/n);
      links.push([l,r]);
      if(bridge&&j%2===1)post(l,yaw);
    }
    if(bridge)post(b,yaw);
    pushAlignedOrObbCollider(colliders,{
      ox:(a[0]+b[0])*.5,oz:(a[2]+b[2])*.5,yaw,baseY:low,
      w:hypot(dx,dz)+.031,d:.194,h:top-low+.864,tag:'cuiwei-rail',
    });
  }
  const flagstone=paintedStone();
  flagstone.userData.isSongRoad=true;
  const path=solid(root,'cuiwei-shore',shoreRoad(survey.bank,ground,surface,rail),flagstone,false);
  solid(root,'fangzhou-terrace',fangzhou(survey.level,surface,rail),mat,false);
  steppingBridge(root,survey.turns,surface,rail,colliders,mat);
  lakeLights(root,posts,survey,lights,colliders);
  rails(root,mat,links,'cuiwei-stone-rail');
  copies(root,'cuiwei-lotus-post',parapet(),mat,[...posts.values()],false);
  return {root,path,survey,sample:surface.sample};
}
