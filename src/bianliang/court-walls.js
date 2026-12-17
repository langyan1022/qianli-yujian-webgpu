import {joinery,PI,signs,ink,jade,gum,STONE,LIME,PAINT} from '../world/landmark-joinery.js';
import {skyline} from './distance-detail.js';
import {batch,rib,TILE_PITCH,TILE_RUN} from '../world/roof-carpentry.js';

const {abs,round,max,hypot}=Math;
const lead=0x324646,slate=0x414f52,soot=0x332722,plinth=0x746956,ochre=0x956e41;

function surface(m,b,tone,tiled=false,finish=0){
  const g=b.finish();
  m.surface(g,tone,tiled,1,finish);
  g.dispose();
}

// Straight run of hanging-gable roof. Both slopes share the same ridge;
// the cut end is closed along the curved verge down to the underside.
export function longRoof(m,detail,y,w,d,rise,wall=false){
  const e=w*.5,run=d*.5;
  const far=m.near===false;
  const rows=far?(wall?2:4):(wall?4:9),cols=far?(wall?2:8):(wall?4:12);
  const lip=wall?.119:.228,drop=wall?.088:.184;
  const tilt=wall?.054:.428;
  const at=(x,t)=>y+rise*(1-t)**1.473+tilt*abs(x/e)**7*(.23+t*.77);
  for(const f of signs){
    const turn=f===1?0:PI;
    m.frame(0,0,0,turn);
    const body=batch(),underside=batch(),face=batch(),cap=batch();
    function pt(i,j){
      const t=i/rows,x=(2*j/cols-1)*e,z=t*run;
      return [x,at(x,t),z];
    }
    body.strip(rows,cols,(i,j)=>{
      const [x,h,z]=pt(i,j);
      return [x,h,z,x/(48*TILE_PITCH),hypot(z,y+rise-h)/(16*TILE_RUN)];
    },true);
    underside.strip(rows,cols,(i,j)=>{
      const [x,h,z]=pt(i,j);
      return [x,h-drop,z];
    });
    face.strip(1,cols,(i,j)=>{
      const [x,h,z]=pt(rows,j);
      return [x,h-drop*1.39*i,z];
    },true);
    for(const s of signs){
      underside.strip(rows,1,(i,j)=>{
        const [x,h,z]=pt(i,s>0?cols:0);
        return [x,h-drop*j,z];
      },s>0);
      const edge=Array.from({length:rows+1},(_,i)=>pt(i,s>0?cols:0));
      rib(cap,edge,lip*.68,lip*.813);
      const gable=batch();
      gable.strip(rows,1,(i,j)=>{
        const [,h,z]=edge[i];
        return [(e-(wall?.284:.974))*s,j?y-drop*1.37:h-drop*.741,z];
      },s>0);
      surface(m,gable,wall?0xa59778:0xb9976c,false,LIME);
    }
    if(f===1){
      const top=Array.from({length:cols+1},(_,i)=>pt(0,i));
      rib(cap,top,lip,lip*1.455);
    }
    surface(m,body,wall?slate:lead,true);
    surface(m,face,wall?0x394540:jade,false,PAINT);
    surface(m,cap,wall?0x36423e:0x325950,false,PAINT);
    surface(m,underside,soot);
    if(!wall&&!far){
      detail.face(0,0,0,turn);
      const count=round(w/(1.28*TILE_PITCH));
      for(let i=0;i<count;i++){
        const x=w*((i+.5)/count-.5);
        detail.add('rafter',x,at(x,1),run,.996,.92,1.37);
      }
    }
  }
  m.reset();
}

// The limewash stops above a two-course stone base. Timber grillwork is
// genuinely pierced, with a continuous wood sill visible from both sides.
function bay(m,x,w,h,pale,grille){
  const {box}=m,tone=pale?0xc5b597:0x943f30;
  if(!grille){
    box(tone,x,(h+.489)*.5,0,w,h-.422,.646,LIME);
    return;
  }
  const span=Math.min(w-.81,3.179),thick=(w-span)*.5;
  const sill=h*.383,lintel=h*.772;
  box(tone,x,(sill+.463)*.5,0,w,sill-.452,.646,LIME);
  box(tone,x,(h+lintel)*.5,0,w,h-lintel+.016,.646,LIME);
  for(const f of signs){
    box(tone,x+f*(span+thick)*.5,(sill+lintel)*.5,0,thick,lintel-sill,.646,LIME);
    box(ink,x+f*span*.5,(sill+lintel)*.5,0,.111,lintel-sill,.662);
  }
  box(0x806a55,x,sill,0,span+.32,.154,.835,STONE);
  box(gum,x,lintel,0,span+.274,.168,.729);
  const count=(m.near?2:1)*round(span/.428);
  for(let j=1;j<count;j++)box(gum,x+(j/count-.5)*span,(sill+lintel)*.5,0,.071,lintel-sill,.092);
  for(const f of signs)box(gum,x,(sill+lintel)*.5+f*(lintel-sill)*.251,0,span,.062,.122);
}

export function courtWall(m,detail,w,pale=false,open=false){
  const {box}=m;
  const n=max(1,round(w/5.34)),gap=w/n,h=pale?2.887:3.314;
  box(0x615b50,0,.073,0,w,.382,.934,STONE);
  box(0x8c816e,0,.33,0,w,.254,.812,STONE);
  box(plinth,0,.473,0,w,.081,.88,STONE);
  box(soot,0,h,0,w,.144,.738);
  box(pale?plinth:gum,0,h+.121,0,w,.128,.907);
  box(ochre,0,h+.183,0,w,.05,.983);
  if(!m.near&&!open)bay(m,0,w,h,pale,false);
  else for(let j=0;j<n;j++){
    const x=gap*(j+.5)-w*.5;
    bay(m,x,gap,h,pale,open&&gap>3.711&&j%3!==0);
  }
  if(m.near)for(let i=0;i<=n;i++){
    const x=gap*i-w*.5;
    box(i%2?0x7c7162:plinth,x,.303,0,.756,.714,1.054,STONE);
    box(pale?0xb6a389:0x7f3629,x,(h+.615)*.5,0,.426,h-.618,.798,LIME);
    box(gum,x,h-.194,0,.576,.199,.834);
    box(soot,x,h-.083,0,.714,.101,.983);
  }
  longRoof(m,detail,h+.292,w+.664,1.684,.548,true);
  m.solid(0,-.138,0,w+.399,h+.668,.843,'enclosure');
  return {geometry:m.finish(),site:m.site};
}

// Intervals are in map coordinates, increasing eastward or southward.
// Dynamic openings are subtracted before meshing and registering solids.
export function wallLine(kit,baseY,alongZ,at,lo,hi,gaps=[],pale=false,open=false){
  function part(a,b){
    if(b-a<1)return;
    const x=alongZ?at:(a+b)*.5,z=alongZ?(a+b)*.5:at;
    const entry=kit.landmark(x,baseY,z,alongZ?-PI/2:0,(b-a)*.5+1,'palace-court-wall',
      detail=>courtWall(joinery(true),detail,b-a,pale,open));
    skyline(entry.geometry,334,()=>courtWall(joinery(false),null,b-a,pale,open).geometry);
  }
  let start=lo;
  for(const [mid,radius] of gaps.slice().sort((a,b)=>a[0]-b[0])){
    if(mid-radius>hi)break;
    part(start,mid-radius);
    start=max(start,mid+radius);
  }
  part(start,hi);
}
