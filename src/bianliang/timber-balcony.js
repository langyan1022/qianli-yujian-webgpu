import {signs,half,ink,gum,cedar,brass,METAL,PAINT} from '../world/landmark-joinery.js';

// The same tread, board surface and head clearance serve the three
// river houses and both wayside inns. Dimensions are in the house frame.
const board=[0x855639,0x815439,0x935936,0x965e42,0x89613b,0x875334,0x91523b];

export function boards(m,x,z,w,d,high){
  const {box}=m;
  box(gum,x,high-.252,z,w,.338,d);
  m.solid(x,high-.427,z,w,.427,d,'panlou-loft');
  if(m.near)m.site.blocks.at(-1).deck=true;
  else{
    box(board[1],x,high-.047,z,w,.094,d);
    return;
  }
  const n=Math.ceil(w/.367);
  for(let i=0;i<n;i++){
    const u=x+w*((i+.5)/n-.5);
    const panels=Math.ceil(d/5.39),span=d/panels;
    for(let k=0;k<panels;k++){
      const edge=j=>z-d*.5+span*j+(j&&j<panels?.797*Math.sin(2.22*i+j*1.527):0);
      const a=edge(k),b=edge(k+1);
      box(board[(i*5+k)%7],u,high-.047,(a+b)*.5,w/n-.0047,.094,b-a-.006);
    }
  }
}

export function sideBridge(m,s,site,g){
  const {high,upperX,landingX,landingZ,rail,flightX}=g;
  const mid=s*(landingX+upperX)*.5;
  boards(m,mid,0,landingX-upperX,landingZ*2,high);
  const {box,strut}=m;
  m.frame(0,0,0,s*half);
  const reach=g.yard,h=high-reach;
  m.rail(0,high,landingX-.091,landingZ*2,site.pillar,1.064);
  m.reset();
  // Side rail returns on the back. The front edge stops at the stair.
  const railFrom=(a,b,z)=>m.rail(s*(a+b)*.5,high,z,b-a,site.pillar,1.064);
  railFrom(upperX,landingX,-landingZ+.064);
  railFrom(upperX,flightX-rail,landingZ-.064);
  railFrom(flightX+rail,landingX,landingZ-.064);
  box(gum,s*(landingX-.27),high-.449,0,.258,.325,landingZ*2+.129);
  for(const f of signs){
    const z=f*(landingZ-.228),p=s*(landingX-.27);
    m.post(p,z,reach,h-.421,.204,site.pillar);
    box(ink,p,high+.467,z,.193,1.398,.191);
    box(brass,p,high+1.168,z,.219,.086,.212,METAL);
    box(site.red,mid,high-.494,z,landingX-upperX+.18,.295,.264,PAINT);
    strut([p,high-1.844,z],[p-s*1.387,high-.547,z],.198,.179,cedar);
    strut([p,high-1.419,z],[p,high-.561,z*.428],.165,.176,gum);
    box(ink,mid,high-.129,z+f*.171,landingX-upperX,.264,.116);
  }
}
