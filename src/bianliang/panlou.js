import {joinery,signs,STONE,PAVING} from '../world/landmark-joinery.js';
import {registerWalkablePlatform} from '../walkable-surfaces.js';
import {houses,place,hall,apron} from './panlou-plan.js';
import {furnishedRooms} from './panlou-rooms.js';
import {riverCourt} from './panlou-yard.js';
import {riverHall} from './panlou-hall.js';

const {back,front,half}=apron,depth=front-back,mid=(front+back)/2;

function paving(site){
  const m=joinery(true),{box}=m;
  const hue=site.id==='peach'?0x827b6c:site.id==='tune'?0x7d786f:0x8b806c;
  box(0x655f54,0,-.401,mid,half*2-.161,.623,depth-.144,STONE);
  box(hue,0,-.073,mid,half*2,.146,depth,PAVING);
  for(const s of signs){
    for(const x of [2.713,14.756,hall.flightX-1.919,half-.313]){
      const long=x>16;
      const a=long?back+.271:4.863;
      box(0x625948,s*x,-.032,(front+a)/2,.194,.084,front-a-.037,STONE);
      box(0xaa9979,s*(x+.126),-.043,(front+a)/2,.067,.109,front-a-.037,STONE);
    }
    for(const z of [13.846,23.895]){
      box(0x665f51,s*8.728,-.031,z,11.823,.086,.143,STONE);
      box(0xa29272,s*8.728,-.023,z+.137,11.823,.067,.066,STONE);
    }
    for(let i=0;i<32;i++){
      const z=back+depth*(i+.5)/32;
      box(i%3?0x908371:0x827663,s*(half-.086),-.122,z,.184,.268,depth/32-.016,STONE);
    }
  }
  return {geometry:m.finish(),site:m.site};
}

export function riverHouses(ctx,reserve,welcome){
  const kit=ctx.palaces;
  kit.riverHouses=houses;
  const rooms=furnishedRooms(ctx.settlementLight);
  for(const site of houses){
    const {x,z,yaw,label,size}=site;
    reserve(x,z,site.id==='pan'?38:36,site.id==='pan'?38:36);
    const door=place(site,0,site.gate);
    welcome(door.x,door.z,{label,yaw,scale:size});
    const entry=kit.landmark(x,hall.base+hall.yard,z,yaw,39,'river-house-apron',()=>paving(site));
    registerWalkablePlatform(entry,{width:half*2,z:mid,depth,topY:0,baseY:-.479,exact:true});
    riverHall(kit,site);
    rooms(kit,site);
    riverCourt(ctx,site);
  }
}
