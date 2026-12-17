import {pushAlignedOrObbCollider} from '../song-metrics.js';

const {sin,cos,abs,PI}=Math;
export const floorX=3.456,floorZ=2.945,postX=3.164,postZ=2.695;
export const counterY=.955,sideAisle=1.726;
// Leave shoulder room to enter even when a passer-by nudges the player off centre.
export const entryPost=1.504,entryStep=entryPost-.029;

export function shopPoint(site,lx,ly,lz,turn=0,tint){
  const {x,y,z,yaw,scale}=site,c=cos(yaw)*scale,s=sin(yaw)*scale;
  return [x+lx*c+lz*s,y+ly*scale,z-lx*s+lz*c,yaw+turn,scale,tint];
}

export function shopPlan(cx,cz,groundAt){
  // All six have a front door facing the street. The secondary sign and
  // steps face the market square or the towpath rather than the next house.
  return [
    [cx-10.2,cz-10.97,PI/2,-1,.958,'陸家茶坊','tea',0x428578,'song-woman',0],
    [cx+10.2,cz-10.97,-PI/2,1,.958,'沈記香鋪','spice',0xb06a2b,'song-elder-matron',3],
    [cx-10.2,cz+10.97,PI/2,1,.958,'文林書肆','books',0x344d72,'song-commoner',2],
    [cx+10.2,cz+10.97,-PI/2,-1,.958,'瑞錦綢莊','silk',0xa5422a,'song-woman-tan',1],
    [122.8,cz+8.6,PI,-1,.917,'虹橋酒坊','wine',0xd89c47,'song-laborer',4],
    [153.32,cz+8.4,PI,1,.917,'青溪瓷行','china',0x35656c,'song-peasant-woman',0],
  ].map(([x,z,yaw,side,scale,sign,trade,dye,key,color],i)=>{
    const site={x,y:0,z,yaw,side,scale,sign,trade,dye,key,color,c:cos(yaw),s:sin(yaw)};
    let top=groundAt(x,z);
    for(const lx of [-floorX,floorX])for(const lz of [-floorZ,floorZ]){
      const [a,,b]=shopPoint(site,lx,0,lz);
      top=Math.max(top,groundAt(a,b));
    }
    site.y=top+.218;
    site.opened=5.63+(i%4)*.29;
    site.closed=trade==='wine'?23.3:20.087+(i%3)*.48;
    site.drop=0;
    return site;
  });
}

export function shopColliders(site,colliders){
  const {x:ox,z:oz,y:baseY,yaw,scale}=site;
  function stop(lx,lz,w,d,ly0,h,part){
    pushAlignedOrObbCollider(colliders,{ox,oz,baseY,yaw,scale,lx,lz,ly0,w,h,d,tag:'corner-'+part});
  }
  stop(0,-2.478,5.656,.656,-.17,3.16,'shelf');
  stop(0,-2.721,6.435,.177,-.17,3.16,'wall');
  for(const s of [-1,1]){
    stop(s*postX,-.913,.261,3.802,-.17,3.16,'wall');
    for(const x of [s*postX,s*entryPost])stop(x,postZ,.282,.282,-.17,3.16,'post');
  }
  stop(0,-.361,4.298,.816,-.12,counterY+.12,'counter');
  stop(0,0,6.981,5.981,2.851,3.212,'gallery');
  stop(0,0,7.684,6.745,6.041,1.923,'roof');
  stop(0,3.176,2.49,.241,2.342,.681,'sign');
  for(const s of [-1,1])stop(s*2.274,3.297,1.881,1.012,2.399,.624,'shade');
}

export function shopFloor(sites,px,pz){
  for(const {x,y,z,c,s,scale} of sites){
    const dx=px-x,dz=pz-z;
    if(abs(dx)>3.96||abs(dz)>3.96)continue;
    const a=abs(dx*c-dz*s)/scale,b=(dx*s+dz*c)/scale;
    if(a<=floorX&&abs(b)<=floorZ)return y;
    if((a<entryStep&&b>floorZ&&b<=floorZ+.34)||
       (a>floorX&&a<floorX+.34&&abs(b-sideAisle)<.853))return y-.157*scale;
  }
  return -Infinity;
}
