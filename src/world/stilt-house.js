import { pushAlignedOrObbCollider } from '../song-metrics.js';
import { registerWalkablePlatform, registerWalkableRamp } from '../walkable-surfaces.js';
import { registerGateLeaves } from './homestead-access.js';

export const STAIR_WIDTH = 1.3;
export const STAIR_RUN = 2.82;

// The upper floor is a tea gallery. A back wall and half screens hold up
// the roof, with an open bay over the veranda for views of the river.
export function viewingGallery(group, { box, beam }, mats, floor, center, height) {
  const wood = mats.timber ?? mats.wood;
  const trim = mats.darkWood, light = mats.woodLight ?? wood;
  const screen = mats.wattleWall ?? mats.mudWall;
  const edge = 1.82, front = center + 1.38, back = center - 1.38;
  const y = floor + .085;
  const cap = floor + height;
  box(group, [4.08,.165,3.14], [0, floor, center], wood);
  box(group, [3.67, height-.09,.08], [0, y+(height-.09)*.5, back], screen);
  for (const sign of [-1, 1]) {
    const x = sign*edge;
    box(group, [.085, height-.12,1.25], [x, y+(height-.12)*.5, back+.613], screen);
    box(group, [.102,.59,1.57], [x, y+.29, front-.79], wood);
    box(group, [.085,.17,3.15], [x, cap-.039, center], trim);
    for (const z of [back, back+1.21, front]) {
      box(group, [.128,height,.124], [x, floor+.5*height, z], trim);
      box(group, [.228,.198,.213], [x, cap-.178, z], wood);
      box(group, [.206,.18,.206], [x, y+.075, z], trim);
    }
    for (const v of [.61, .87]) box(group, [.107,.07,1.58], [x,y+v,front-.79], trim);
    beam(group, [x, cap-.62, front], [x, cap-.08, front-.62], .045, wood, 7);
    beam(group, [x, cap-.62, front], [x-sign*.54, cap-.08, front], .049, wood, 7);
    for (let k=1;k<7;k++) box(group, [.053,.28,.045], [x,y+.74,front-k*.219], wood);
    // Side bamboo blinds are tied at different heights.
    const drop = sign === 1 ? .61 : .94;
    const bx = x+sign*.09;
    for (let j=0; j<13; j++) {
      const vy = cap-.15-(j+.5)*drop/13;
      box(group, [.026,drop*.073,1.36], [bx,vy,front-.76], j%3===0?wood:light);
    }
    for (const v of [.27,1.25]) box(group, [.045,drop+.11,.036], [bx,cap-.096-drop*.5,front-v],trim);
    beam(group, [bx,cap-drop-.17,front-.02], [bx,cap-drop-.17,front-1.52], .051,light,9);
  }
  for (const z of [front,back]) box(group, [4.18,.175,.148], [0,cap-.027,z], trim);
  for (const h of [.13,.64,.91]) box(group,[3.7,.073,.107],[0,y+h,front],trim);
  for(let j=-8; j<=8; j++){
    const x = .207*j, main = j%4===0;
    box(group,main?[.089,.955,.09]:[.041,.55,.052],[x,y+(main?.472:.38),front],main?trim:wood);
    if(main)box(group,[.11,.056,.119],[x,y+.979,front],light);
  }
  for (const x of [-1.2,0,1.2]) {
    box(group,[.12,height,.12],[x,floor+height*.5,back],wood);
    box(group,[1.08,.82,.084],[x,cap-.898,back+.04],mats.window);
    for (let j=-4;j<=4;j++)box(group,[.03,.82,.037],[x+.117*j,cap-.9,back+.10],trim);
  }
  // The eaves meet a supporting rail on both long sides.
  for (let i=-4; i<=4; i++) box(group,[.08,.106,3.88],[i*.491,cap+.026,center],wood);
  return { width: 4.08, depth: 3.14, front, cap, y };
}

export function stiltAccess(group, colliders, design) {
  registerGateLeaves(group,colliders,design.garden.gate);
  const { stairX, foot, footY, floor, front, top, deck, teaX } = design;
  const { x: ox, y: baseY, z: oz } = group.position;
  const common = { ox, oz, baseY, yaw: group.rotation.y, scale: group.scale.x };
  const wall = (tag,lx,ly0,lz,w,h,d) => pushAlignedOrObbCollider(colliders,{
    ...common, tag, lx,ly0,lz,w,h,d,
  });
  group.userData.hasPhysicalWalls = true;
  // The high veranda is a walkable surface. The room behind it stays closed.
  const rear = -1.8;
  const upper=design.gallery;
  wall('stilt-room',0,-.47,(front+rear)*.5,4.32,(upper?.y??top)+.47,front-rear);
  if (upper) {
    const center=upper.front-1.38;
    const height=upper.cap-upper.y;
    registerWalkablePlatform(group,{
      width:3.52,depth:2.66,z:center,topY:upper.y,baseY:upper.y-.165,
    });
    wall('loft-rail',0,upper.y,upper.front,3.7,.99,.116);
    wall('loft-back',0,upper.y,center-1.38,3.7,height,.11);
    for(const s of [-1,1]) {
      wall('loft-side',1.82*s,upper.y,center,.111,height,2.83);
    }
    wall('loft-roof',0,upper.cap-.075,center,4.44,top-upper.cap+.075,3.37);
    wall('loft-tea-table',-.27,upper.y,center,.76,.68,.49);
  }
  registerWalkablePlatform(group,{
    width:4.93, depth:deck-front-.20, z:(deck+front)*.5, topY:floor, baseY:floor-.21,
  });
  registerWalkableRamp(group,{
    x:stairX, width:STAIR_WIDTH-.26, zStart:deck-.035, zEnd:foot-.03,
    yStart:floor,yEnd:footY+.12,stepPad:0,
  });
  registerWalkablePlatform(group,{
    x:stairX,z:foot+.24,width:STAIR_WIDTH,depth:.53,topY:footY+.12,baseY:footY-.08,
  });
  const half = STAIR_WIDTH/2;
  for (const s of [-1,1]) {
    const inner = stairX+s*half, outer = 2.46*s;
    wall('gallery-rail',outer,floor-.1,1.75,.09,.96,1.89);
    wall('gallery-rail',(inner+outer)*.5,floor-.1,deck-.06,Math.abs(outer-inner),.96,.086);
    wall('gallery-post',2.02*s,floor,deck-.16,.14,2.45,.14);
    // Subdivide the sloping rail so it does not block a walker beside its foot.
    for(let k=0;k<5;k++){
      const t=(k+.5)/5, h=floor*(1-t)+footY*t;
      wall('stair-rail',inner,h-.36,deck+(foot-deck)*t,.069,1.26,(foot-deck)/5+.022);
    }
  }
  wall('tea-table',teaX,floor,1.85,.76,.68,.49);
}
