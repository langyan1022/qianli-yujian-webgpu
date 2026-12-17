import * as THREE from 'three/webgpu';
import {batch,TILE_PITCH,TILE_RUN} from './roof-carpentry.js';

const half=Math.PI/2;
const cedar=0x69412a,ink=0x382419;

export function coarse(plan) {
  const {profile:p,gable}=plan;
  const tile=batch(),wood=batch();
  for(const s of [-1,1]){
    if(gable){
      tile.strip(3,4,(i,j)=>p.tile(s*i/3,j*.5-1),s<0);
      wood.strip(1,6,(i,j)=>{
        const [x,y,z]=p.low(j/3-1,s);
        return [x,i?y+.039:-.047,z];
      },s<0);
    }else{
      const steps=[0,p.spring,.74,1];
      tile.strip(3,4,(i,j)=>{
        const t=steps[i],pt=p.sidePlane(s,t,j*.5-1);
        return [...pt,pt[2]/(48*TILE_PITCH),p.run(t)/(16*TILE_RUN)];
      },s<0);
      tile.strip(2,4,(i,j)=>{
        const pt=p.endPlane(s,i/2,j*.5-1);
        return [...pt,pt[0]/(48*TILE_PITCH),p.down(i/2)/(16*TILE_RUN)];
      },s>0);
      const left=p.sidePlane(-1,p.spring,s),right=p.sidePlane(1,p.spring,s);
      wood.triangle(wood.at(left,0,0),wood.at(right,1,0),wood.at(p.sidePlane(s,0,s),.5,1));
    }
  }
  return {tileGeom:tile.finish(),trimGeom:wood.finish()};
}

export function lip(w,d,overW,overD,detail) {
  const tiles=batch(),wood=batch();
  const rows=detail?3:1,cols=detail?8:2;
  const outerCorners=[];
  for(let k=0;k<4;k++){
    const side=k%2===0;
    const sign=k<2?1:-1;
    const length=side?w:d,depth=side?d:w;
    const overhang=side?overD:overW;
    function point(t,b){
      const x=b*(length/2-.049+((side?overW:overD)+.049)*t);
      const z=sign*(depth/2-.049+(overhang+.049)*t);
      const y=.383*(1-t)**1.42+.152*t*t*Math.abs(b)**3.6-.027;
      return side?[x,y,z]:[z,y,x];
    }
    const flip=side?sign<0:sign>0;
    tiles.strip(rows,cols,(i,j)=>{
      const t=i/rows,p=point(t,j*2/cols-1);
      return [...p,p[side?0:2]/(48*TILE_PITCH),t*overhang/(16*TILE_RUN)];
    },flip);
    wood.strip(1,cols,(i,j)=>{
      const p=point(1,j*2/cols-1);
      p[1]-=i*.113;
      return p;
    },flip);
    wood.strip(1,cols,(i,j)=>{
      const p=point(1-i,j*2/cols-1);
      p[1]-=.113;
      return p;
    },flip);
    if(detail)outerCorners.push({point,side,sign});
  }
  return {tileGeom:tiles.finish(),trimGeom:wood.finish(),outerCorners};
}

const disc=new THREE.CircleGeometry(.077,8);
const rosette=new THREE.CircleGeometry(.054,7);
const drip=new THREE.BufferGeometry();
drip.setAttribute('position',new THREE.Float32BufferAttribute([
  -.069,0,0,.069,0,0,.062,-.064,.011,0,-.128,.018,-.062,-.064,.011,
],3));
drip.setIndex([0,2,1,0,4,2,2,4,3]);
drip.computeVertexNormals();

export function finishEave(fitting,at,side,sign,low=false){
  const axis=side?0:2,yaw=side?(sign===1?0:Math.PI):sign*half;
  const edge=at(1,1)[axis];
  const halfCount=Math.floor((edge-.034)/TILE_PITCH),span=TILE_PITCH;
  for(let k=-halfCount;k<halfCount;k++){
    const x=(k+.5)*span;
    const b=x/edge;
    const p=at(1,b);
    const outer=side?2:0;
    const y=p[1];
    p[outer]+=sign*.036;
    const color=k%4===0?0x555e60:0x41494b;
    fitting.part(disc,color,...p,1,1,1,0,yaw);
    p[outer]+=sign*.004;
    fitting.part(rosette,0x30383a,...p,1,1,1,0,yaw);
    const mid=at(1,(x+span*.5)/edge);
    mid[outer]+=sign*.031;
    fitting.part(drip,0x4c5556,...mid,1,1,1,0,yaw);
    if(k%2===0) {
      const start=at(low?.13:.79,b);
      start[1]-=low?.145:.169;
      const rear=p.slice();
      rear[1]=y-(low?.152:.226);
      rear[outer]-=sign*.117;
      fitting.strut(start,rear,.097,.102,k%4?cedar:ink);
    }
  }
}

export function topEaves(mesh,{profile:p,gable}) {
  for(const s of [-1,1]){
    if(gable)finishEave(mesh,(t,b)=>p.at(s*t,b),false,s);
    else{
      finishEave(mesh,(t,b)=>p.sidePlane(s,t,b),false,s);
      finishEave(mesh,(t,b)=>p.endPlane(s,t,b),true,s);
    }
  }
}
