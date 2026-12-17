import {joinery,signs,PI,red,gum,brass,ink,STONE,LIME,PAINT,PAVING,METAL} from '../world/landmark-joinery.js';
import {registerWalkablePlatform} from '../walkable-surfaces.js';
import {skyline} from './distance-detail.js';
import {galleryRoof} from './gallery-tops.js';

const cedar=0x6e3424,beam=0x254645,dusk=0x442922;
const {round,max}=Math;

// Use the existing street centre lines for the cross aisles. Subdivide
// only the lengths between openings, so a post never bisects a crossing.
function divide(length,lanes){
  const cuts=[-length*.5],clear=new Set();
  function fill(x){
    const start=cuts.at(-1);
    const n=max(1,round((x-start)/4.893));
    for(let i=1;i<=n;i++)cuts.push(start+(x-start)*i/n);
  }
  for(const lane of lanes.slice().sort((a,b)=>a-b)){
    const a=lane-3.41,b=lane+3.41;
    if(a-cuts.at(-1)>2.847)fill(a);
    clear.add(cuts.length-1);
    cuts.push(length*.5-b>2.847?b:length*.5);
  }
  if(cuts.at(-1)<length*.5-.01)fill(length*.5);
  return {cuts,clear};
}

function alcove(m,x,y,z,w,h,plaster,bench){
  const {box}=m;
  box(0x857965,x,y+.248,z,w,.534,.512,STONE);
  box(ink,x,y+.483,z,w,.129,.554);
  m.solid(x,y,z,w,h,.459,'screen');
  if(plaster)box(0xc5b596,x,y+(h+.532)*.5,z,w,h-.479,.274,LIME);
  else{
    box(cedar,x,y+.793,z,w,.591,.385,PAINT);
    box(dusk,x,y+1.076,z,w,.183,.522);
    m.screen(x,y+(h+1.147)*.5,z,w-.389,h-1.21,0x9c7c4f);
    for(const s of signs){
      box(gum,x+s*w*.209,y+(h+1.147)*.5,z,.103,h-1.098,.173);
      box(ink,x,y+h-.411,z+s*.07,w,.069,.102);
    }
  }
  if(!bench)return;
  box(gum,x,y+.521,z+.464,w-.362,.156,.591);
  box(cedar,x,y+.427,z+.641,w-.44,.074,.124,PAINT);
  for(const s of signs){
    box(dusk,x+s*w*.312,y+.268,z+.511,.153,.535,.389);
  }
  m.solid(x,y,z+.458,w-.364,.593,.582,'bench');
}

export function coveredWalk(kit,baseY,alongZ,at,lo,hi,{reverse=false,lanes=[],quiet=false,clear=false}={}){
  const length=hi-lo,mid=(lo+hi)*.5;
  const yaw=(alongZ?-PI/2:0)+(reverse?PI:0);
  const {cuts,clear:cross}=divide(length,lanes.map(lane=>(lane-mid)*(reverse?-1:1)));
  const x=alongZ?at:mid,z=alongZ?mid:at;
  const d=quiet?4.092:5.174,h=quiet?3.524:4.038;
  const top=.074,span=length*.5+2.1,e=h+1.357;
  const floorW=length+1.222,floorD=d+1.268;
  function build(m,detail){
    const {box}=m;
    box(0x807565,0,top-.168,0,floorW-.09,.209,floorD-.092,STONE);
    box(0x978b77,0,top-.061,0,floorW,.122,floorD,PAVING);
    box(dusk,0,h+.396,0,length+.938,.181,d+.691);
    m.solid(0,h+.238,0,length+.977,e-h+1.773,d+1.498,'roof');
    for(const f of signs){
      const y=f===1?0:PI,z=f*d*.5;
      m.frame(0,top,z,y);
      detail.face(0,top,z,y);
      box(cedar,0,h-.132,0,length+.798,.433,.39,PAINT);
      box(ink,0,h-.36,0,length+.832,.117,.475);
      box(beam,0,h+.425,0,length+.936,.697,.311,PAINT);
      box(beam,0,e-.672,.824,length+1.774,.172,.223,PAINT);
      box(gum,0,e-.493,1.264,length+2.181,.173,.256);
      box(0xae7846,0,e-.552,1.312,length+2.193,.042,.243,PAINT);
      for(let i=0;i<cuts.length;i++){
        const u=cuts[i]*f;
        m.post(u,0,0,h+.02,.204,red);
        detail.add('columnBase',u,0,0,.243);
        detail.add('corbel',u,h+.031,0,.652);
        if(f>0&&m.near){
          box(cedar,u,h-.12,-d*.5,.222,.286,d+.114);
          box(ink,u,h-.284,-d*.5,.246,.057,d+.149);
          for(const s of signs)m.strut([u,h-.968,-d*.5+s*(d*.5-.091)],
            [u,h-.131,-d*.5+s*(d*.5-1.054)],.122,.14,gum);
        }
        if(i===cuts.length-1)continue;
        const gap=cuts[i+1]-cuts[i],c=u+f*gap*.5;
        detail.add('beam',c,h-.127,.187,(gap-.351)/6,.638,.574);
        if(f<0&&!clear&&!cross.has(i)&&i%6!==2){
          m.reset();
          alcove(m,-c,top,-d*.5,gap,h-.357,i%4===0,m.near&&i%3!==0);
          m.frame(0,top,z,y);
        }
        if(m.near&&f>0&&(i%3===1||cross.has(i))){
          const r=quiet?.292:.343,a=h-.406-2.38*r;
          box(gum,c,h-.423,.336,.124,.135,1.175);
          box(brass,c,h-.478,.803,.147,.084,.137,METAL);
          detail.add('lantern',c,a,.803,r);
          m.site.lights.push([c,top+a,z+.803,r]);
        }
      }
    }
    m.reset();
    for(const s of signs){
      box(beam,0,h+.252,s*d*.19,length+.421,.158,.241,PAINT);
      box(0x72695d,0,top-.034,s*(floorD*.5-.138),length+1.243,.083,.237,STONE);
    }
    const crossings=galleryRoof(m,detail,e,length,d,quiet,cuts,cross);
    return {geometry:m.finish(),site:m.site,plan:{x,z,alongZ,lo,hi,d,lanes,crossings}};
  }
  const entry=kit.landmark(x,baseY,z,yaw,span,'palace-covered-walk',detail=>build(joinery(true),detail));
  skyline(entry.geometry,305,()=>build(joinery(false),{face(){},add(){}}).geometry);
  registerWalkablePlatform(entry,{width:floorW,depth:floorD,topY:top,baseY:-.288,exact:true});
  return entry;
}
