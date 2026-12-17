import {signs,PI,red,gum,ink,brass,PAINT,METAL} from '../world/landmark-joinery.js';
import {hippedRoof} from './palace-roofs.js';
import {longRoof} from './court-walls.js';

const cedar=0x772f22,green=0x255248,blue=0x2a4946;

// Roof builders turn their own local frame for each slope. Translate
// both that frame and its instanced tile ends by the same distance.
function at(m,detail,centre){
  const frame=(x,y,z,yaw)=>m.frame(centre+x,y,z,yaw);
  const face=(x,y,z,yaw)=>detail.face(centre+x,y,z,yaw);
  const reset=()=>frame(0,0,0,0);
  reset();
  return [{...m,frame,reset},{...detail,face}];
}

function lookout(m,detail,centre,span,e,d,rise,quiet){
  const {box}=m;
  const top=e+rise+1.254,wall=e-.453,h=top-wall;
  const width=span+.42,depth=d+.448;
  m.reset();
  box(ink,centre,e-.097,0,width+.287,.247,depth+.49);
  box(0x46291e,centre,wall+h*.5,0,width-.129,h-.42,depth-.094);
  m.solid(centre,wall,0,width,h+2.513,depth,'roof');
  // A short clerestory with a sill, pierced paper lights and a second
  // bracket course. The four main jambs sit over existing aisle posts.
  for(let k=0;k<4;k++){
    const lateral=!!(k%2),angle=k*PI*.5;
    const w=lateral?depth:width,r=(lateral?width:depth)*.5;
    const x=centre+Math.sin(angle)*r,z=Math.cos(angle)*r;
    m.frame(x,wall,z,angle);
    detail.face(x,wall,z,angle);
    box(green,0,h-.961,0,w+.353,.364,.397,PAINT);
    box(cedar,0,h-.713,.116,w+.687,.177,.364,PAINT);
    box(blue,0,h-.618,.925,w+2.168,.153,.231,PAINT);
    box(gum,0,h-.457,1.377,w+2.654,.184,.243);
    box(0xc09a59,0,h-.54,1.433,w+2.662,.041,.167,PAINT);
    const bay=(w-.391)/3;
    for(let i=0;i<=3;i++){
      const u=(i-1.5)*bay;
      detail.add('corbel',u,h-1.026,.077,.503);
      if(lateral)continue;
      box(red,u,(h-1.136)*.5,.086,.217,h-1.072,.255,PAINT);
      if(i===3)continue;
      const mid=u+bay*.5;
      box(gum,mid,.723,.096,bay,.303,.292);
      box(cedar,mid,1.063,.069,bay,.58,.218,PAINT);
      box(brass,mid,1.259,.17,bay-.189,.053,.048,METAL);
      m.screen(mid,(h+.137)*.5,.029,bay-.212,h-2.527,quiet?0x866341:0x9c7548);
      detail.add('beam',mid,h-.97,.213,bay/6,.561,.396);
    }
    if(!lateral){
      for(const s of signs){
        const a=s*(w*.5-.41);
        m.strut([a,1.08,.101],[a-s*.832,.452,.572],.106,.143,green);
      }
    }
  }
  hippedRoof(...at(m,detail,centre),top,width+4.256,depth+4.132,
    quiet?2.631:3.193,quiet?0x35494b:0x354548,quiet?0x385959:0x29615a);
  m.reset();
}

export function galleryRoof(m,detail,e,length,d,quiet,cuts,cross){
  const rise=quiet?2.145:2.529;
  const end=length*.5+1.3395;
  let previous=-end;
  const crossings=[];
  function span(until){
    const w=until-previous;
    longRoof(...at(m,detail,previous+w*.5),e,w,d+3.202,rise);
    m.reset();
  }
  for(const i of [...cross].sort((a,b)=>a-b)){
    const a=cuts[i],b=cuts[i+1],mid=(a+b)*.5;
    // Keep the long, sweeping eaves on either side of a major crossing.
    // The narrow terminal openings retain the lower roof.
    if(length<54||a-previous<18.5||end-b<15.8||Math.abs(b-a-6.82)>.01)continue;
    span(a+.127);
    lookout(m,detail,mid,b-a,e,d,rise,quiet);
    crossings.push(mid);
    previous=b-.127;
  }
  span(end);
  return crossings;
}
