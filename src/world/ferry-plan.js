import {quayPoint} from './fishing-plan.js';

// u is across the plankway, v points out towards the river. The berth at
// the end of a long slope sits slightly above the loaded skiff's gunwale.
export const pier={width:2.876,berth:.916,bow:1.184,apron:2.646,rise:.16,run:.352};

export function dockHeight(p,v){
  if(v<p.rear)return p.y-Math.min(p.steps,Math.ceil((p.rear-v)/pier.run))*pier.rise;
  if(v<=p.front)return p.y;
  if(v>=p.stop)return p.deck;
  return p.y+(p.deck-p.y)*(v-p.front)/(p.stop-p.front);
}

export function planLanding(x,z,tx,tz,ground,seed,covered=true){
  const d=Math.hypot(tx-x,tz-z),s=(tx-x)/d,c=(tz-z)/d;
  const p={x,z,s,c,d,yaw:Math.atan2(s,c),seed,deck:pier.berth,stop:d-pier.apron};
  const at=(u,v)=>ground(x+c*u+s*v,z-s*u+c*v);
  // Set the plinth above the uphill corner, not merely above the centre.
  // A few of the beaches are very oblique. Use a short open landing where
  // the hill would have to be cut away to fit a waiting hall.
  function foundation(hall){
    const rear=hall?-6.55:-2.117,front=hall?-2.181:.134;
    const width=hall?4.5:3.22;
    let top=1.046;
    for(let j=0;j<=5;j++)for(let k=-4;k<=4;k++)
      top=Math.max(top,at(k*width/8,rear+(front-rear)*j/5)+.071);
    const y=Math.ceil(top*20)/20;
    return {rear,front,width,y,covered:hall};
  }
  let pad=foundation(covered);
  if(covered&&(pad.y>3.346||pad.y-at(0,pad.rear)>.668))pad=foundation(false);
  Object.assign(p,pad);
  p.steps=0;
  while(p.steps<6&&dockHeight(p,p.rear-p.steps*pier.run)-at(0,p.rear-p.steps*pier.run)>.167)
    p.steps++;
  p.foot=p.rear-p.steps*pier.run;
  p.landAnchor=quayPoint(p,0,p.foot-.372);
  return p;
}

// Start a waterside gallery on a dry contour. The old pavilions put a
// roof on a floating slab and drew a ribbon all the way to the high bank.
export function surveyGallery(x,z,ux,uz,height,seed){
  let length=Math.hypot(ux-x,uz-z);
  const s=(ux-x)/length,c=(uz-z)/length;
  const g=(a,b)=>height(x+a*c+b*s,z-a*s+b*c);
  let edge=0;
  while(edge<length&&g(0,edge)>.816)edge+=.42;
  if(edge>=length||g(0,edge-1.3)<.714)return;
  length=Math.max(length,edge+12.6);
  const d=length-edge;
  if(d>38)return;
  const p=planLanding(x+edge*s,z+edge*c,x+length*s,z+length*c,height,seed,false);
  if(p.y>2.657||p.steps>3)return;
  for(const u of [-3.41,0,3.41])for(const a of [-3.224,0,3.224])
    if(g(u,length+a)>-.184)return;
  for(let v=1;v<d;v+=.863){
    if(Math.max(g(-1.43,edge+v),g(1.43,edge+v))>p.y-.071)return;
    if(height.nearFishingWharf?.(x+(edge+v)*s,z+(edge+v)*c,4.16))return;
  }
  const guard=height.collisionGuard;
  const end=quayPoint(p,0,d);
  if(guard?.segmentHitsObstacle(p.landAnchor.x,p.landAnchor.z,end.x,end.z,3.534,'all'))return;
  return Object.assign(p,{lookout:true,stop:d-3.031,deck:1.612,end});
}

export function reserveLanding(p,ground,piles){
  const ref={userData:{hasPhysicalWalls:true}};
  const bay=(a,b,width,kind)=>ground.collisionGuard?.registerObstacle({
    ...quayPoint(p,0,(a+b)/2),width,depth:b-a,yaw:p.yaw,kind,ref,
  });
  bay(p.rear,p.front,p.width,p.covered?'ferry-pavilion':'ferry-steps');
  bay(p.front,p.stop,pier.width,'ferry-pier');
  if(p.lookout)bay(p.stop,p.d+3.031,6.289,'water-pavilion');
  else bay(p.stop,p.d+pier.bow,3.834,'ferry-pier');
  for(let v=p.foot;v<.5;v+=2.129){
    const {x,z}=quayPoint(p,0,v),h=.72*p.width;
    ground.addPavedZone?.(x-h,x+h,z-h,z+h);
  }
  if(!piles)return;
  const run=p.stop-p.front,n=Math.ceil(run/2.668);
  for(const side of [-1,1]){
    const stake=(u,v)=>{
      const {x,z}=quayPoint(p,u*side,v);
      if(ground(x,z)<.035)piles.push([x,0,z,.116]);
    };
    for(let j=1;j<=n;j++)stake(pier.width/2-.123,p.front+run*j/n-(j===n?.119:0));
    stake(1.738,p.stop+.188);
    stake(1.738,p.d+.941);
  }
}
