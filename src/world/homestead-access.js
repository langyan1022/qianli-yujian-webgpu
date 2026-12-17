import { pushAlignedOrObbCollider } from '../song-metrics.js';
import { reserveRick } from './rice-ricks.js';
import { registerWalkablePlatform, registerWalkableRamp } from '../walkable-surfaces.js';

// The navigation footprint reserves a whole plot for its residents. Physical
// walls, however, end on the hinge posts. Never fill the gap across the gate.
export function fenceSegments(colliders,outline,style,groundAt,scale=1) {
  const high=style==='white'?1.24:style==='stone' ? .84:1.05;
  const thick=style==='stone' ? .35:style==='mud' ? .29:style==='white' ? .2:.09;
  for(let i=1;i<outline.length;i++) {
    if(i===outline.length/2)continue;
    const [ax,az]=outline[i-1], [bx,bz]=outline[i];
    const dx=bx-ax,dz=bz-az,ox=(ax+bx)*.5,oz=(az+bz)*.5;
    const width=Math.hypot(dx,dz);
    if(width<.25*scale)continue;
    const mid=groundAt(ox,oz);
    const baseY=Math.min(groundAt(ax,az),groundAt(bx,bz),mid)-.18;
    pushAlignedOrObbCollider(colliders,{
      ox,oz,baseY,yaw:Math.atan2(-dz,dx),
      w:width+.052*scale,d:thick*scale,h:mid+high*scale-baseY,
      tag:'yard-fence',
    });
  }
}

export function registerGateLeaves(group,colliders,gate) {
  if (!gate?.leaves || !colliders) return;
  const yaw=group.rotation.y, c=Math.cos(yaw),s=Math.sin(yaw),scale=group.scale.x;
  for(const leaf of gate.leaves) {
    const w=leaf.width*scale, angle=yaw+leaf.angle;
    const pivotX=group.position.x+(c*leaf.x+s*leaf.z)*scale;
    const pivotZ=group.position.z+(c*leaf.z-s*leaf.x)*scale;
    pushAlignedOrObbCollider(colliders, {
      ox:pivotX+Math.cos(angle)*w*.5, oz:pivotZ-Math.sin(angle)*w*.5,
      baseY:group.position.y+leaf.y*scale, yaw:angle,
      w, h:leaf.h*scale, d:.129*scale, tag:'gate-leaf',
    });
  }
}

export function registerHouseAccess({group,colliders,design:p,baseY,bottom,top}) {
  const {x:ox,z:oz}=group.position,yaw=group.rotation.y;
  const common={ox,oz,yaw,baseY};
  registerGateLeaves(group,colliders,p.gate);
  reserveRick(group,colliders,p.rick);
  if(p.mill) {
    const {u,v,y}=p.mill;
    pushAlignedOrObbCollider(colliders,{...common,lx:u,lz:v,ly0:y-.14,w:.88,d:.87,h:1.07,tag:'yard-mill'});
  }
  if(p.wash) {
    const [u,y,v]=p.wash;
    pushAlignedOrObbCollider(colliders,{...common,lx:u,lz:v,ly0:y-.16,w:1.78,d:.15,h:2,tag:'yard-washing'});
  }
  if(p.jars) {
    const [u,y,v]=p.jars;
    pushAlignedOrObbCollider(colliders,{...common,lx:u,lz:v,ly0:y-.09,w:1.33,d:.46,h:.66,tag:'yard-pottery'});
  }
  pushAlignedOrObbCollider(colliders,{
    ...common,baseY:bottom,w:p.width+.14,d:p.depth+.15,h:top-bottom,tag:'house',
  });
  for(const side of [-1,1])for(const u of [p.half-.137,p.bay]) {
    pushAlignedOrObbCollider(colliders,{
      ...common,lx:u*side,lz:p.approach-.085,w:.21,d:.21,h:p.wallHeight,tag:'veranda-post',
    });
  }
  registerWalkablePlatform(group,{
    z:p.front+p.veranda*.5, width:p.width+.04, depth:Math.max(.1,p.veranda-.08),
    topY:.197, baseY:bottom-baseY,
  });
  // Match the centres of the actual treads. The player walks on a smooth
  // slope and the final landing meets the porch at the capstone's height.
  registerWalkableRamp(group,{
    width:p.doorWidth+.59,zStart:p.approach-.025,zEnd:p.approach+.29*p.steps-.025,
    yStart:.197,yEnd:p.groundAtStep-baseY,stepPad:0,
  });
}
