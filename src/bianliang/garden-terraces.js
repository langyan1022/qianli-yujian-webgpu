import * as T from 'three/webgpu';
import {joinery,half,signs,STONE,PAVING} from '../world/landmark-joinery.js';
import {pushAlignedOrObbCollider} from '../song-metrics.js';
import {registerWalkablePlatform} from '../walkable-surfaces.js';
import {pavilionFrame} from './garden-frame.js';
import {taiqing,yanchun} from './lake-walks.js';

const {PI,cos,sin,tan,min,max}=Math;
const pale=0xaea899,grey=0x837e72,warm=0xbbb49e;
export function stoneBench(m,x,z,turn){
  m.frame(x,0,z,turn);
  m.box(grey,0,.419,0,2.813,.18,.511,STONE);
  m.box(pale,0,.509,0,2.888,.063,.582,STONE);
  m.solid(0,-.096,0,2.836,.644,.566,'stone-seat');
  for(const f of signs){
    m.box(grey,f*.926,.174,0,.31,.361,.41,STONE);
    m.box(pale,f*.926,.075,0,.417,.17,.47,STONE);
  }
  m.reset();
}

function walkAroundIsland(m,detail,spec,colliders){
  const {x,z,y,r}=spec;
  const sides=spec.green?20:16,cosine=cos(PI/sides);
  const wall=new T.CylinderGeometry(1,1,1,sides,1,false,PI/sides);
  const {part,box}=m;
  function course(radius,top,base,colour,finish=STONE){
    const w=radius/cosine;
    part(wall,colour,0,(top+base)*.5,0,w,top-base,w,0,0,0,finish);
  }
  course(r-.32,-.393,-y-2.916,0x67675b);
  course(r-.129,-.218,-.513,grey);
  course(r-.064,-.178,-.298,0x645e54);
  course(r,0,-.179,pale,PAVING);
  // Stagger the facing stones. Two stepped bands carry the posts, and
  // the submerged section widens at the waterline.
  const apothem=r-.342,span=2*tan(PI/sides)*apothem;
  for(let k=0;k<sides;k++){
    const a=k*PI*2/sides,s=sin(a),c=cos(a);
    const access=spec.green?k===sides/4:k===0||k===sides/2;
    m.frame(s*apothem,0,c*apothem,a);
    detail.face(s*apothem,0,c*apothem,a);
    for(let j=0;j<11;j++){
      const offset=j%2?.5:0,courseTop=-.443-j*.364;
      const front=.091+.015*j;
      for(let i=0;i<4+offset;i++){
        const from=span*((max(0,i-offset))/4-.5),to=span*(min(4,i+1-offset)/4-.5);
        const col=[0x999483,0x908779,0x827f72,0x989285][(3*j+7*i+k)%4];
        box(courseTop<.45-y?0x525344:col,(from+to)*.5,courseTop-.174,front-.161,
          to-from-.019,.351,.319,STONE);
      }
    }
    box(grey,0,-1.174,.101,span+.058,.158,.174,STONE);
    box(0x53574b,0,.052-y,.124,span+.09,.313,.33,STONE);
    if(access)continue;
    const w=span+.012;
    box(grey,0,.106,0,w,.211,.281,STONE);
    box(warm,0,.291,0,w,.154,.168,STONE);
    box(0xa9a18e,0,.893,0,w,.166,.195,STONE);
    box(pale,0,1.009,0,w,.108,.224,STONE);
    for(const f of signs){
      const u=f*span*.25;
      detail.add('fret',u,.599,0,(span*.5-.27)/2.94,1,1);
    }
    for(const u of [-span*.5,0]){
      box(pale,u,.605,0,.297,1.211,.312,STONE);
      detail.add('pierCap',u,1.18,0,.73);
    }
    pushAlignedOrObbCollider(colliders,
      {ox:x,oz:z,baseY:y,yaw:a,lz:apothem,ly0:-.186,w:w+.073,d:.316,h:1.464,tag:'lake-rail'});
  }
  m.reset();
  for(const f of signs)for(const t of signs){
    const tangent=spec.green?half:0;
    stoneBench(m,f*(spec.green?4.142:r-2.409),t*(spec.green?r-2.409:4.142),tangent);
  }
  return r/cosine;
}

export function islandPavilions(kit,colliders,checks){
  for(const spec of [taiqing,yanchun]){
    const {x,z,y,r,green}=spec;
    let width;
    const tower=kit.landmark(x,y,z,0,r+1.7,'garden-'+(green?'yanchun':'taiqing'),detail=>{
      const m=joinery(true);
      width=2*walkAroundIsland(m,detail,spec,colliders);
      const plan=pavilionFrame(m,detail,{...spec,size:green?13.38:12.12});
      return {geometry:m.finish(),site:m.site,plan};
    });
    registerWalkablePlatform(tower,{width,depth:width,topY:0,baseY:-y-2.9,sides:green?20:16,exact:true});
    checks.push({name:green?'yanfu-yanchun-pavilion':'houyuan-taiqing-tower',x,z,baseY:-2.916});
  }
}
