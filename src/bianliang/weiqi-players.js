import * as T from 'three/webgpu';
import {pose,dressForDistance} from '../world/citizen-pose.js';
import {hold} from '../world/hand-prop.js';
import {indoorActor} from './indoor-cast.js';
import {goTable as g,stoneTones,variation,studyAt} from './weiqi-study.js';

const {PI,sin,cos}=Math;
const seats={
  聽竹:['copyist','reader',7.42,18.52,0],
  照水:['reader','registrar',10.15,20.73,31.29],
  候漏:['registrar','copyist',6.72,16.11,82.512],
  望春:['copyist','registrar',12.49,20.47,59.91],
};
const stone=new T.SphereGeometry(1,12,7);
const matrix=new T.Matrix4();
const points=variation.map(([a,b])=>new T.Matrix4().makeScale(.012,.007,.012)
  .setPosition(g.file*a,g.stoneY,g.rank*b));

// Measured in wrist space on the three tailored hands. The back of the
// hand faces up, with the curled fingertip touching the piece from above.
const right=new T.Vector3(-.03165,.11623,-.07102);
const left=new T.Vector3(.03165,.11623,-.07102);
function studyPose(p,k,move,t){
  const own=k===move.index%2;
  const f=k?-1:1,a=own?move.reach:0;
  const glance=.059*sin(t*.667+p.i);
  const watch=own?a:.614*move.focus;
  const look=glance+watch*move.x*f*.711;
  const nod=.273+.054*sin(t*1.47+p.i)+watch*.087;
  const lean=.217+.021*sin(t*1.727+p.i)+a*(.242+move.z*f*.294);
  pose(p,t,0,0,lean,look,nod,0);
  hold(p,0,.217,g.top+.001,.365,-1,0,0,null,-.49,-.654,left);
  const x=-.222+a*(f*move.x+.222);
  const y=g.top+.001+a*(move.y+.006-g.top)+(own?move.lift:0);
  const z=.365+a*(g.hip+f*move.z-.365);
  hold(p,1,x,y,z,1,0,0,null,-.788,-.402+.548*a,right);
}

function setStones(mesh,move){
  const n=move.index;
  for(let i=0;i<n;i++)mesh.setMatrixAt(i,points[i]);
  if(move.visible){
    matrix.makeScale(.012,.007,.012).setPosition(move.x,move.y,move.z);
    mesh.setMatrixAt(n,matrix);
  }
  mesh.count=n+Number(move.visible);
  if(mesh.count)mesh.instanceMatrix.needsUpdate=true;
}

export function weiqiPlayers(root,pavilions,greeting){
  let sound;
  const boards=[];
  const material=new T.MeshStandardMaterial({roughness:.438});
  for(const {x,y,z,label,at,yaw=0,schedule=seats[label]} of pavilions??[]){
    if(!schedule||!Number.isFinite(at))continue;
    const u=at*cos(yaw),v=at*sin(yaw);
    boards.push({x:x+u-v,y,z:z-u-v,angle:g.yaw+yaw,label,schedule,move:{},players:[],last:-Infinity,live:false});
  }
  function prepare(b,index,pack){
    const pair=b.schedule;
    for(let k=0;k<2;k++){
      const entry=pack['song-'+pair[k]];
      if(!entry?.sourceScene||!entry.walkClip||!entry.idleClip)return false;
    }
    for(let k=0;k<2;k++){
      const role=pair[k],side=k?1:-1;
      const p=b.players[k]??=indoorActor(index*2+k,role,pack['song-'+role],root,
        {name:'pavilion-go-player',height:g.height});
      if(!p)return false;
      p.actor.visible=false;
      greeting.introduce(p,'weiqi',b.label,b);
      p.actor.position.set(b.x+sin(b.angle)*side*g.hip,b.y,b.z+cos(b.angle)*side*g.hip);
      p.actor.rotation.y=b.angle+k*PI;
    }
    const mesh=b.stones=new T.InstancedMesh(stone,material,variation.length);
    mesh.name='pavilion-go-stones';
    mesh.rotation.y=b.angle;
    mesh.position.set(b.x,b.y,b.z);
    mesh.updateMatrix();
    mesh.matrixAutoUpdate=false;
    mesh.receiveShadow=true;
    mesh.boundingSphere=new T.Sphere(new T.Vector3(0,.923,0),.561);
    for(let i=0;i<variation.length;i++)mesh.setColorAt(i,new T.Color(stoneTones[i%2]));
    root.add(mesh);
    return true;
  }
  function update(t,hour,cam,pack,actors,shade){
    for(let j=0;j<boards.length;j++){
      const b=boards[j],{x,y,z,players}=b;
      const [,,start,end,offset]=b.schedule;
      const d2=(x-cam.x)**2+(z-cam.z)**2+((cam.y??7)-y)**2;
      if(d2>51**2||(!(hour>=start&&hour<end)&&!(b.live&&d2<26**2))){
        if(b.stones)b.stones.visible=false;
        for(const p of players)if(p)p.actor.visible=false;
        b.live=false;
        continue;
      }
      if(!b.stones&&!prepare(b,j,pack))continue;
      const refresh=!b.live||d2<23**2||t<b.last||t>b.last+.086;
      const previous=b.live&&t>b.last&&t-b.last<.429&&b.move.landed===false?b.move.index:-1;
      b.live=true;
      b.stones.visible=d2<23**2;
      if(refresh){
        const m=studyAt(t+offset,b.move);
        if(sound&&previous===m.index&&m.landed&&d2<18**2){
          sound(x+cos(b.angle)*m.x+sin(b.angle)*m.z,y+m.y,z+cos(b.angle)*m.z-sin(b.angle)*m.x,m.reverse,m.index);
        }
        if(b.stones.visible)setStones(b.stones,b.move);
        b.last=t;
      }
      for(let k=0;k<2;k++){
        const p=players[k],a=p.actor;
        a.visible=true;
        actors.push(a);
        p.skin.castShadow=d2<23**2;
        dressForDistance(p,d2);
        if(refresh)studyPose(p,k,b.move,t);
        shade?.person(a.position.x,y,a.position.z,.956);
      }
    }
  }
  function clear(){
    for(const b of boards)if(b.live){
      b.live=false;
      if(b.stones)b.stones.visible=false;
      for(const p of b.players)if(p)p.actor.visible=false;
    }
  }
  return {boards,update,clear,setSound:fn=>{sound=fn;}};
}
