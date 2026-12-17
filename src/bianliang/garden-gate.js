import {joinery,half,STONE,PAVING,signs} from '../world/landmark-joinery.js';
import {registerWalkablePlatform, registerWalkableRamp} from '../walkable-surfaces.js';

const landing=3.536,halfWidth=7.585,apron=6;
const sides=[
  {z:-26,y:2.864}, // edge of the paved avenue
  {z:13,y:3.122},  // lower terrace of the garden
];

// Local +Z faces east. Build the grade and the collision surface from
// the same endpoints. The ground below the gate is nearly a metre lower.
export function yanghuaApproach(kit,x,z){
  const entry=kit.landmark(x,landing,z,half,26,'garden-gate',()=>{
    const m=joinery(true);
    m.box(0x958c78,0,-.608,0,2*halfWidth,1.216,apron*2,PAVING);
    for(const {z,y} of sides){
      const k=Math.sign(z),dz=z-k*apron,dy=y-landing;
      const angle=-Math.atan(dy/dz),length=Math.hypot(dz,dy),center=k*apron+dz*.5;
      const slope=(x,w,h,offset,color,finish)=>{
        const t=offset-h*.5;
        m.box(color,x,.5*dy+Math.cos(angle)*t,center+Math.sin(angle)*t,w,h,length,finish,angle);
      };
      slope(0,2*halfWidth,1.26,0,0x958e7c,PAVING);
      for(const sign of signs){
        const u=sign*(halfWidth-.233);
        slope(u,.466,.342,.118,0x776e61,STONE);
        slope(u,.457,.083,.159,0xb1a790,STONE);
        slope(u-sign*.308,.115,.036,.007,0x5c554c,STONE);
        // Side curbs keep the player from stepping through the retaining wall.
        m.solid(u,dy-.7,center,.421,1.219-dy,Math.abs(dz),'gate-curb');
        const n=Math.ceil(length/3);
        for(let i=0;i<=n;i++){
          const d=i/n,h=d*dy,w=k*apron+dz*d;
          m.box(0x9b907f,u,h+.231,w,.527,.641,.529,STONE);
          m.box(0xb1a796,u,h+.574,w,.579,.11,.588,STONE);
          m.box(0x71695d,u,h+.436,w,.56,.059,.557,STONE);
        }
      }
    }
    return {site:m.site,geometry:m.finish()};
  });
  registerWalkablePlatform(entry,{width:halfWidth*2,depth:apron*2,topY:0,exact:true,baseY:-1.216});
  for(const {z,y} of sides){
    const end=Math.sign(z)*apron,h=y-landing;
    registerWalkableRamp(entry,{zStart:z,zEnd:end,width:halfWidth*2,yStart:h,yEnd:0,stepPad:0,
      treadHeight(u,v){
        const t=(v-end)/(z-end);
        return Math.abs(u)<=halfWidth && t>=0 && t<=1?t*h:null;
      },
    });
  }
  return entry;
}
