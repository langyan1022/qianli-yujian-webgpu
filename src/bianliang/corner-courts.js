import { pushAlignedOrObbCollider } from '../song-metrics.js';

// The small houses keep their actual width, including on narrow bends
// where the gates and well cannot be centred on the 22 m infill grid.
export const COURT_STEP=22;
export const WELL={x:-4.8,z:4.8};
export const COURT_TREE={x:-6.8,z:1.24};
const HALF=9.1;
export const COURT_X=-1340,COURT_Z=-1460;
const col=x=>Math.round((x-COURT_X)/COURT_STEP);
const row=z=>Math.round((z-COURT_Z)/COURT_STEP);
const keyAt=(x,z)=>col(x)*256+row(z);

export function courtPoint(site,u,v){
  return {x:site.x+site.c*u+site.s*v,z:site.z-site.s*u+site.c*v};
}

// A street rebuild can displace an entire block. Use the nearest courtyard
// to the north-bank neighbourhood, then follow its own paving and rotation.
export function wellLaneVisit(sites){
  let site,nearest=Infinity;
  for(const p of sites){
    const d=(p.x+160)**2+(p.z-300)**2;
    if(d<nearest){nearest=d;site=p;}
  }
  if(!site)return null;
  return {...courtPoint(site,-8.87,2.63),yaw:Math.PI/2-site.yaw,site};
}

export function cornerCourts(houses,colliders){
  const sites=[],byCell=new Map(),centres=new Map();
  function put(map,k,site){
    const list=map.get(k);
    if(list)list.push(site);
    else map.set(k,[site]);
  }
  function add(x,baseY,z,yaw,sy,id){
    const y=baseY+.28*sy;
    const site={x,y,z,yaw,sy,id,c:Math.cos(yaw),s:Math.sin(yaw)};
    sites.push(site);
    put(centres,keyAt(x,z),site);
    const extent=HALF+.28;
    for(let a=col(x-extent);a<=col(x+extent);a++)for(let b=row(z-extent);b<=row(z+extent);b++){
      put(byCell,a*256+b,site);
    }
    function solid(lx,lz,w,d,h,tag){
      return pushAlignedOrObbCollider(colliders,{ox:x,oz:z,baseY,yaw,lx,lz,w,d,h:h+.46,ly0:-.46,tag});
    }
    for(const h of houses){
      const house=solid(h.x,h.z,h.w+.232,h.d+.232,(h.eave+h.rise*.7)*sy,'court-house');
      // The gable does not cover the entire width of the courtyard.
      if(house)house.eaveY=baseY+h.eave*sy;
      if(h.withAwning)for(const sign of [-1,1]){
        solid(h.x+sign*h.w*.4,h.z+h.d*.5+2.02,.14,.14,2.49*sy,'court-post');
      }
    }
    solid(WELL.x,WELL.z,1.84,1.84,y-baseY+1.44,'court-well');
    solid(COURT_TREE.x,COURT_TREE.z,.712,.712,4.02,'court-tree');
    return site;
  }
  function locate(x,z,r){
    const list=byCell.get(keyAt(x,z));
    if(list)for(const p of list)if(Math.abs(x-p.x)<=r&&Math.abs(z-p.z)<=r)return p;
  }
  function at(x,z){return locate(x,z,HALF);}
  function floorAt(x,z){
    const p=locate(x,z,HALF+.28);
    if(!p)return;
    const d=Math.max(Math.abs(x-p.x),Math.abs(z-p.z));
    return d<=HALF?p.y:p.y-.14*p.sy;
  }
  function nearby(x,z,radius,out){
    const ax=col(x),az=row(z);
    const steps=Math.ceil(radius/COURT_STEP);
    out.length=0;
    for(let a=ax-steps;a<=ax+steps;a++)for(let b=az-steps;b<=az+steps;b++){
      const list=centres.get(a*256+b);
      if(list)for(const site of list)if((site.x-x)**2+(site.z-z)**2<=radius*radius)out.push(site);
    }
  }
  return {sites,add,at,floorAt,nearby};
}
