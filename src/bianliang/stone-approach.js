import * as T from 'three/webgpu';
import {STONE,signs} from '../world/landmark-joinery.js';
import {registerWalkableRamp} from '../walkable-surfaces.js';
import {pushAlignedOrObbCollider} from '../song-metrics.js';

// The front trim projects beyond the riser. A shoe on that narrow
// ledge still rests on the higher stone, even on a rotated flight.
const nose=.023;
export function stairAt(rows,d){
  const i=Math.max(0,Math.min(rows.n-1,Math.floor((d-nose)/rows.step)));
  const onTrim=d>(i+1)*rows.step;
  return rows.high-(i+1)*rows.drop/rows.n-(onTrim?.002:0);
}

const {sin,cos,ceil}=Math;
const curb=0x978d78,base=0x786e5f,trim=0xbbb099;
const colours=[0xa89e89,0xb0a490,0xaca28c,0xae9f87,0xaa9c88];

// All runs are defined in local metres from the centre of the precinct.
// Keep the inner and outer landings and tread contacts on the same datum.
function approach(m,detail,site,p,rows){
  const {yaw,high,drop,step,n,w,offset,start}=rows;
  const end=start+step*n;
  const ox=offset*cos(yaw),oz=-offset*sin(yaw);
  m.frame(ox,0,oz,yaw);
  detail.face(ox,0,oz,yaw);
  for(let j=0;j<n;j++){
    const y=stairAt(rows,(j+.5)*step);
    const height=drop-(high-y)+.327;
    const v=start+(j+.5)*step;
    m.box(colours[j%5],0,y-height*.5,v,w,height,step,STONE);
    m.box(0xbfb49e,0,y-.0425,v+step*.5,w+.018,.081,2*nose,STONE);
  }
  for(const side of signs){
    const x=side*(w*.5+.213);
    const depth=.471;
    const solid=(lz,ly0,h,d)=>pushAlignedOrObbCollider(site.colliders,{
      ox:p.x+ox,oz:p.z+oz,baseY:p.viewing,yaw,lx:x,ly0,lz,w:depth,h,d,tag:p.id+'-stringer',
    });
    const count=ceil(n/4);
    for(let k=0;k<count;k++){
      const v=start+(k+.5)*(end-start)/count;
      const h=drop*(1-(k+.5)/count)+.48;
      solid(v,high-drop-.187,h,(end-start)/count);
    }
    for(let j=0;j<n;j++){
      const v=start+(j+.5)*step;
      const h=drop*(1-j/n)+.374;
      m.box(base,x,high-drop-.278+h*.5,v,depth,h,step+.002,STONE);
    }
    const a=[x,high+.131,start],b=[x,high-drop+.131,end];
    const length=Math.hypot(end-start,drop);
    const pitch=Math.atan2(drop,end-start);
    m.box(curb,x,high-drop*.5+.092,(end+start)*.5,.468,.307,length,STONE,pitch);
    m.box(trim,x,high-drop*.5+.239,(end+start)*.5,.534,.123,length+.059,STONE,pitch);
    if(drop<1.11)continue;
    m.strut([x,a[1]+.74,a[2]],[x,b[1]+.74,b[2]],.176,.154,trim,STONE);
    for(let j=0;j<=count;j++){
      const v=start+j*(end-start)/count,y=high-drop*j/count;
      m.box(curb,x,y+.516,v,.276,1.144,.276,STONE);
      detail.add('pierCap',x,y+1.021,v,.791);
    }
  }
  rows.ox=ox;rows.oz=oz;
}

export function parapet(m,detail,ctx,p,angle,z,y,a,b){
  const run=b-a;
  if(run<.374)return;
  const n=ceil(run/3.491);
  const step=run/n;
  const mid=(a+b)*.5;
  pushAlignedOrObbCollider(ctx.colliders,{
    ox:p.x,oz:p.z,baseY:p.viewing,yaw:angle,lx:mid,lz:z,ly0:y,
    w:run+.224,h:1.122,d:.343,tag:p.id+'-rail',
  });
  m.frame(0,y,0,angle);detail.face(0,y,0,angle);
  m.box(base,mid,.101,z,run,.202,.403,STONE);
  m.box(curb,mid,.239,z,run,.116,.346,STONE);
  m.box(curb,mid,.842,z,run,.114,.217,STONE);
  m.box(trim,mid,.937,z,run,.12,.277,STONE);
  for(let j=0;j<=n;j++){
    const x=a+j*step;
    m.box(0xaaa08b,x,.552,z,.318,1.104,.318,STONE);
    m.box(0x8d816c,x,.317,z,.37,.077,.369,STONE);
    detail.add('pierCap',x,1.09,z,.919);
    if(j<n)detail.add('fret',x+step*.5,.55,z,(step-.261)/2.94,1.033,.914);
  }
}

export function staircaseSet(m,detail,ctx,p){
  const stairs=[];
  function add(yaw,high,start,drop,n,run,w,offset=0){
    const rows={yaw,high,start,drop,n,step:run/n,w,offset};
    approach(m,detail,ctx,p,rows);
    stairs.push(rows);
    return rows;
  }
  return {add,stairs};
}

export function supportSteps(entry,stairs){
  for(const row of stairs){
    const {yaw,w,n,step,high,drop,start,ox,oz}=row;
    const frame=new T.Group();
    frame.position.set(ox,0,oz);
    frame.rotation.y=yaw;
    entry.add(frame);
    const end=start+n*step;
    registerWalkableRamp(frame,{width:w,zStart:start,zEnd:end,yStart:high,yEnd:high-drop,stepPad:0,
      treadHeight(u,v){
        if(Math.abs(u)>w*.5||v<start-.0001||v>end+.0001)return null;
        if(row.mid&&Math.abs(u)<=row.mid)return high-drop*(v-start)/(n*step);
        return stairAt(row,v-start);
      }});
  }
}
