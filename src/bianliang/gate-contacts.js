import {pushAlignedOrObbCollider} from '../song-metrics.js';

const {PI,cos,sin,abs,ceil,max,min,hypot}=Math;
const arc=1.48;

// A door is one rigid object. Its visible leaf and its oriented bounds
// follow the same hinge. The grid can reserve every cell in the arc once.
function swingBox(colliders,x,z,length,depth,bottom,top,tag){
  const reach=length+depth;
  const box={type:'obb',tag,cx:x,cz:z,hx:length*.5,hz:depth*.5,cos:1,sin:0,
    minY:bottom,maxY:top,min:[x,bottom,z],max:[x,top,z],
    sweep:[x-reach,z-reach,x+reach,z+reach]};
  colliders.push(box);
  return box;
}
function turnBox(box,x,z,angle){
  const c=cos(angle),s=sin(angle);
  box.cx=x;
  box.cz=z;
  box.cos=c;
  box.sin=s;
  const w=abs(c)*box.hx+abs(s)*box.hz,d=abs(c)*box.hz+abs(s)*box.hx;
  box.min[0]=x-w;box.min[2]=z-d;
  box.max[0]=x+w;box.max[2]=z+d;
}

function touches(x,z,y,height,radius,b){
  if(y+height<b.minY||y>b.maxY||x<b.min[0]-radius||x>b.max[0]+radius||
     z<b.min[2]-radius||z>b.max[2]+radius)return false;
  const u=x-b.cx,v=z-b.cz;
  return abs(u*b.cos-v*b.sin)<b.hx+radius&&abs(u*b.sin+v*b.cos)<b.hz+radius;
}

export function gateContacts(colliders,gx,gz,alongX){
  const yaw=alongX?0:PI/2;
  const worldX=(x,z)=>gx+(alongX?x:z);
  const worldZ=(x,z)=>gz+(alongX?z:-x);
  const moving=[];
  const staticBlocks=[];
  const leaves=[];
  function wall(x,z,w,d,minY,maxY,tag,rotation=0){
    const c=pushAlignedOrObbCollider(colliders,{ox:worldX(x,z),oz:worldZ(x,z),
      yaw:yaw+rotation,ly0:minY,w,d,h:maxY-minY,tag});
    staticBlocks.push(c);
    return c;
  }
  function pair(data){
    const {height,archTop,lintelY}=data;
    const {leftPivot:left,rightPivot:right,leafW}=data;
    const centre=(left.position.x+right.position.x)*.5;
    wall(centre,left.position.z,leafW*2+.36,.87,lintelY-.191,archTop+.016,'gate-transom');
    for(const dir of [1,-1]){
      const pivot=dir>0?left:right;
      const {x,y,z}=pivot.position;
      const px=worldX(x,z),pz=worldZ(x,z);
      const b=swingBox(colliders,px,pz,leafW,.571,y,y+height,'gate-leaf');
      moving.push(b);
      leaves.push({pivot,px,pz,dir,side:data.isSideBay,b});
    }
  }
  let shutter;
  function grille(width){
    shutter=swingBox(colliders,gx,gz,width,.32,0,5.56,'water-gate');
    const hx=alongX?width*.5:.16,hz=alongX?.16:width*.5;
    shutter.sweep=[gx-hx,gz-hz,gx+hx,gz+hz];
    turnBox(shutter,gx,gz,yaw);
    moving.push(shutter);
  }
  function raise(level){
    shutter.min[1]=shutter.minY=level;
    shutter.max[1]=shutter.maxY=level+5.56;
  }
  function blocked(x,z,y,radius){
    for(const b of moving)if(touches(x,z,y,1.86,radius,b))return true;
    return false;
  }

  // Check intermediate angles as well, including a time jump directly
  // from afternoon to night. A passer-by gets to finish crossing first.
  function wouldSweep(hero,sign,main,side,level){
    if(!hero||abs(hero.x-gx)>79||abs(hero.z-gz)>79)return false;
    if(shutter){
      if(level===shutter.minY)return false;
      const base=min(level,shutter.minY),top=max(level,shutter.minY)+5.56;
      const dx=hero.x-gx,dz=hero.z-gz;
      return hero.y+1.9>base&&hero.y<top&&abs(alongX?dx:dz)<shutter.hx+.5&&abs(alongX?dz:dx)<.74;
    }
    for(const {pivot,px,pz,dir,side:other,b} of leaves){
      if(hero.y+1.9<b.minY||hero.y>b.maxY)continue;
      const dx=hero.x-px,dz=hero.z-pz;
      if(hypot(dx,dz)>b.hx*2+.79)continue;
      const now=pivot.rotation.y;
      const turn=-dir*sign*(other?side:main)*arc-now;
      if(abs(turn)<1e-6)continue;
      const count=ceil(abs(turn)*b.hx*2/.16);
      for(let i=1;i<=count;i++){
        const a=yaw+now+turn*i/count,c=cos(a),s=sin(a);
        if(abs(dx*c-dz*s-dir*b.hx)<b.hx+.506&&abs(dx*s+dz*c)<b.hz+.506)return true;
      }
    }
    return false;
  }
  function swing(inward,main,side){
    for(const {pivot,px,pz,dir,side:other,b} of leaves){
      const angle=-dir*inward*(other?side:main)*arc;
      pivot.rotation.y=angle;
      const t=dir*b.hx;
      turnBox(b,px+t*cos(yaw+angle),pz-t*sin(yaw+angle),yaw+angle);
    }
  }
  return {wall,pair,grille,raise,swing,wouldSweep,blocked,moving,staticBlocks};
}
