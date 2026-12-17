import * as THREE from 'three/webgpu';
import { getCurvedXuanshanRoofGeometries } from '../song-architecture-kit.js';
import { buildSpaciousIrregularCourtyard, planCourtyard } from '../song-homestead.js';
import { chooseHomestead, reserveEaves } from './rural-plan.js';
import { registerHouseAccess } from './homestead-access.js';

// The structural frame is built in metres, without scaling the doors,
// steps, lamps or household utensils each time a plot changes size.
function buildHall(group, plan, mats, timber, wallMat, baseY, helpers) {
  const { mesh, box, beam, roof } = helpers;
  const { width:w, depth:d, half, front, wallHeight:h, doorHeight, doorWidth,
    bay, thatch, variant, veranda, approach, stories, roofRise, groundAtStep } = plan;
  const dark = mats.darkWood, slab = mats.stoneSlab ?? mats.rock;
  const sill = thatch ? (mats.wattleWall ?? mats.mudWall) : slab;
  const floor = .195, lintel = doorHeight + floor;
  const beamAt = h + .025;
  const top = stories > 1 ? h + 2.63 : h;
  const openings = [];
  // A masonry plinth under a timber threshold, with risers fitted to the
  // sampled forecourt. The central walkway is kept free of trellis posts.
  box(group,[w+.24,.22,d+veranda+.17],[0,.084,veranda*.5],sill);
  box(group,[w+.27,.088,d+veranda+.23],[0,.153,veranda*.5],thatch?timber:slab);
  const climb = Math.max(.12, baseY + floor - groundAtStep);
  const { steps } = plan;
  for (let i=1; i<steps; i++) {
    const dh = climb * (steps-i) / steps;
    // A dressed cap sits above this rough riser up to the surveyed level.
    box(group,[doorWidth+.689+i*.076,dh+.105,.327],[0,floor-climb+dh*.5-.0875,approach+.29*i-.025],slab);
  }
  box(group,[w,h-floor,d],[0,(h+floor)*.5,0],wallMat);
  box(group,[w+.039,.392,d+.042],[0,.398,0],sill);
  box(group,[w+.054,.086,d+.079],[0,.632,0],timber);
  box(group,[w+.096,.176,d+.098],[0,h-.108,0],dark);
  // A single room opening defines the centre bay. Peripheral windows have
  // wider paired leaves. Hardware and lattice stay one-to-one at every size.
  const paneX = (bay + half)*.5;
  const paneW = Math.min(1.52,(half-bay)*.745);
  function pane(x,y,z,face,pw,ph) {
    box(group,[pw,ph,.054],[x,y,z+face*.029],mats.window);
    openings.push({x,y,z:z+face*.056,face,w:pw,h:ph});
    box(group,[pw+.21,.084,.197],[x,y-ph*.5-.05,z+face*.081],timber);
    box(group,[pw+.236,.116,.181],[x,y+ph*.5+.046,z+face*.068],dark);
    for (const s of [-1,1]) {
      box(group,[.091,ph+.092,.124],[x+s*(pw*.5+.047),y,z+face*.059],timber);
    }
  }
  const mainY = 1.701;
  for (const s of [-1,1]) {
    pane(s*paneX,mainY,front,1,paneW,1.097);
    pane(s*paneX,mainY+.144,-front,-1,paneW*.79,.827);
    // Two edge posts and two central bay posts carry the front purlin.
    for (const u of [half-.137,bay]) {
      const x = s*u;
      box(group,[.294,.179,.294],[x,.276,approach-.085],slab);
      beam(group,[x,.345,approach-.085],[x,beamAt-.11,approach-.085],.112,timber,10);
      for (const z of [-front,front]) box(group,[.123,h-.25,.13],[x,(h+.18)/2,z],timber);
      box(group,[.172,.176,veranda+.46],[x,h-.185,front+veranda*.5-.008],timber);
      box(group,[.342,.166,.262],[x,h-.344,approach-.085],dark);
    }
    // The side walls face the side yards and cannot be blank at eye level.
    for (const z of [-front+.172,.095,front-.172]) {
      box(group,[.134,h-.201,.14],[s*half,(h+.19)*.5,z],timber);
    }
    for (const k of [-1,1]) {
      const x=s*(half+.04), z=k*d*.25, sw=Math.min(1.04,d*.212);
      box(group,[.075,.93,sw],[x,1.814,z],mats.window);
      box(group,[.18,.087,sw+.21],[x,1.307,z],timber);
      box(group,[.16,.107,sw+.215],[x,2.307,z],dark);
      box(group,[.097,.044,sw],[x+s*.057,1.817,z],timber);
      for (let j=-2;j<=2;j++) box(group,[.087,.93,.04],[x+s*.042,1.814,z+j*sw/5],timber);
    }
  }
  box(group,[doorWidth,doorHeight,.088],[0,floor+doorHeight/2,front+.03],dark);
  box(group,[doorWidth+.33,.142,.181],[0,lintel+.061,front+.077],timber);
  box(group,[doorWidth+.28,.093,.246],[0,floor+.04,front+.092],timber);
  // An inset transom immediately below the tie beam.
  const gap = h - lintel - .396;
  if (gap > .103) {
    box(group,[doorWidth+.14,gap,.058],[0,lintel+.15+gap*.5,front+.036],dark);
    for (let i=-3;i<=3;i++) box(group,[.034,gap,.056],[i*doorWidth/7,lintel+.15+gap*.5,front+.083],timber);
  }
  box(group,[w+.24,.221,.19],[0,h-.09,approach-.085],timber);
  box(group,[w+.44,.087,.255],[0,h+.039,approach-.085],dark);
  if (stories > 1) {
    box(group,[w+.19,.264,d+.65],[0,h+.058,0],dark);
    box(group,[w-.24,2.54,d-.26],[0,h+1.346,0],wallMat);
    for (const x of [-paneX,0,paneX]) pane(x,h+1.437,front-.13,1,paneW,.99);
    for (const x of [-half+.22,-bay,bay,half-.22]) {
      box(group,[.148,2.53,.17],[x,h+1.36,front-.13],timber);
    }
    box(group,[w+.23,.122,.86],[0,h+.151,front+.206],timber);
    box(group,[w,.095,.125],[0,h+1.053,front+.566],timber);
    for (let j=-8;j<=8;j++) box(group,[.055,.85,.071],[j*(w-.08)/16,h+.639,front+.566],timber);
  }
  const rw = w + (thatch ? 1.24 : .84), rd = d + veranda + (thatch ? 1.35 : 1.03);
  const rz = veranda * .5;
  if (thatch) {
    const surface = variant === 2 || variant === 7 ? mats.thatchDark : mats.thatch;
    const thatching=roof(group,rw,rd,roofRise,[0,top+.042,rz],mats,surface,wallMat);
    plan.thatchStyle=thatching?.userData?.thatchStyle;
  } else {
    // The kit's ridge runs along its Z axis. Turn the ridge parallel to
    // the facade instead of opening a gable onto the main courtyard.
    const {tileGeom,trimGeom,gableGeom} = getCurvedXuanshanRoofGeometries(rd,rw,roofRise,.739);
    const topMat=variant===9 ? mats.slate : mats.roof;
    for (const [g,surface] of [[tileGeom,topMat],[trimGeom,dark],[gableGeom,wallMat]]) {
      mesh(group,g,surface,[0,top+.07,rz]).rotation.y = Math.PI*.5;
    }
  }
  Object.assign(plan,{openings, top, rw, rd, rz});
}

export function ruralHouse({ parent, x, z, size, angle, variant, thatch, groundAt, foundationLimit,
  options, mats, colliders, helpers }) {
  const fit = chooseHomestead({ x,z,angle,size,variant,thatch,groundAt,foundationLimit,options }, planCourtyard);
  if (!fit) return null;
  x = fit.x;
  z = fit.z;
  angle = fit.angle;
  const { bottom, baseY, foundationWidth:w, foundationDepth:d, footprint, design } = fit;
  const timber = mats.timber ?? mats.wood;
  const mud = mats.mudWall ?? mats.sand;
  const wallMaterial = !thatch ? mats.wall : variant===6 ? timber :
    [2,8].includes(variant) ? (mats.wattleWall ?? mud) : mud;
  const c=Math.cos(angle),s=Math.sin(angle);
  // The eaves and floor run forward of the walls. Support the entire deck
  // while keeping the four surveyed wall corners fixed in world space.
  const center=design.veranda*.5;
  const foundation = helpers.box(parent,[w,baseY-bottom,d+design.veranda],
    [x+s*center,(baseY+bottom)*.5,z+c*center],mats.stoneSlab ?? mats.rock);
  foundation.rotation.y=angle;
  const group = new THREE.Group();
  group.position.set(x,baseY,z);
  group.rotation.y=angle;
  parent.add(group);
  buildHall(group,design,mats,timber,wallMaterial,baseY,helpers);
  const court = !fit.survey ? null : buildSpaciousIrregularCourtyard({
    group,x,z,size:1,angle,baseY,variant,isThatchHouse:thatch,mats,groundAt,helpers,survey:fit.survey,
    options:{...options,design},
  });
  const top = baseY + design.top + design.roofRise + .31;
  registerHouseAccess({group,colliders,design,baseY,bottom,top});
  group.userData.hasPhysicalWalls=true;
  const u=design.gate?.x??0, v=(design.gate?.z??design.approach)+.64;
  // Keep the landing free of later houses and trees. Paths can cross it.
  groundAt.collisionGuard?.registerObstacle({
    x:x+u*c+v*s,z:z-u*s+v*c,width:1.68,depth:1.78,yaw:angle,
    kind:'entry-path',blocksRoad:false,blocksWalker:false,
  });
  groundAt.collisionGuard?.registerObstacle({ x,z,width:w+.48,depth:d+.38,yaw:angle,kind:'house',ref:group });
  helpers.consolidate(group);
  reserveEaves(groundAt,fit.eaves);
  return { group,foundation,footprint,courtyardFootprint:court,courtyardStyle:group.userData.courtyardStyle ?? null,
    variant,isThatchHouse:thatch,wallMaterial,baseY,bottom,maxFoundationRise:fit.foundationLimit,
    metrics:{ category:'residential',wallHeight:design.wallHeight,doorHeight:design.doorHeight,
      width:design.width,depth:design.depth,doorWidth:design.doorWidth,scale:1,design } };
}
