import { isInsideUrbanCityZone } from './urban-zones.js';
import { createWorldCollisionGuard } from '../world-collision-guard.js';

// Flying rafters extend well past the wall. Reserve them in a separate
// plan so a walker can still pass below a roof without hitting its shadow.
const canopies=new WeakMap();
function eavesAt(groundAt){
  if(!canopies.has(groundAt))canopies.set(groundAt,createWorldCollisionGuard());
  return canopies.get(groundAt);
}
export function reserveEaves(groundAt,area) {
  eavesAt(groundAt).registerObstacle({...area,kind:'house'});
}
export function clipsEaves(groundAt,{x,z,width,depth,yaw}){
  return !!eavesAt(groundAt).obbOverlapsObstacle(x,z,width*.5,depth*.5,yaw,.087,'all');
}
export function compactEaves(x,z,yaw,size,thatch){
  return {x,z,width:(thatch?6.16:6.91)*size,depth:(thatch?5.24:6.01)*size,yaw};
}

// Three bays on a timber grid, measured in metres. Width, depth and eaves
// height are independent of the door leaf, column diameter and tread rise.
const plans = [
  [8.32, 5.94, 3.46, 1.04], [7.68, 5.52, 3.38, .99],
  [7.12, 5.12, 3.29, .92], [6.58, 4.82, 3.21, .88],
  [6.08, 4.54, 3.16, .79], [5.54, 4.14, 3.09, .73],
  [5.06, 3.91, 3.02, .64], [4.68, 3.65, 2.98, .55],
];

export function fitHomestead({ x, z, angle, size, variant, groundAt, foundationLimit, thatch, options }) {
  const c = Math.cos(angle), s = Math.sin(angle);
  const guard = groundAt.collisionGuard;
  const first = Math.max(0, Math.min(4, Math.floor((1.116 - size) * 7 + (thatch ? .87 : -.3))));
  for (let k = first; k < plans.length; k++) {
    const [width, depth, wall, porch] = plans[k];
    const halfW = width / 2 + .16, halfD = depth / 2 + .135;
    const front = depth / 2, half = width / 2;
    const veranda = Math.min(porch + (variant === 8 ? .28 : .0), 1.28);
    const cx = x + s * veranda * .5, cz = z + c * veranda * .5;
    const pad = halfD + veranda * .5;
    if (guard?.obbOverlapsRoad(cx, cz, halfW + .18, pad + .15, angle, .46)) continue;
    if (guard?.obbOverlapsObstacle(cx, cz, halfW + .5, pad + .33, angle, .32, 'all')) continue;
    if (groundAt.obbOverlapsPaddy?.(cx, cz, halfW, pad, angle, .89)) continue;
    // For a tiled roof include the ridge tips and the end of the bargeboard.
    const eaves={x:cx,z:cz,yaw:angle,width:width+(thatch?1.48:1.7),depth:depth+veranda+(thatch?1.60:1.512)};
    if (clipsEaves(groundAt,eaves)) continue;
    const local = (u,v) => [x + c*u + s*v, z - s*u + c*v];
    const footprint = [local(-halfW,-halfD), local(halfW,-halfD), local(halfW,halfD), local(-halfW,halfD)];
    const extra = thatch ? .095 : .132;
    // A terraced base picks up a little more relief across a wider span.
    const limit = Math.min(1.5, foundationLimit + (width - 4.55) * .086);
    let lo = Infinity, hi = -Infinity, valid = true;
    const steps = foundationLimit > .5 ? 6 : 4;
    for (let r = 0; r <= steps && valid; r++) {
      for (let j = 0; j <= steps; j++) {
        const [wx,wz] = local((2*j/steps-1)*halfW, (2*r/steps-1)*halfD);
        const h = groundAt(wx,wz);
        lo = Math.min(lo,h); hi = Math.max(hi,h);
        if (h < .54 || hi - lo + extra >= limit ||
            ((r === 0 || r === steps || j === 0 || j === steps) && groundAt.isNearWaterfall?.(wx,wz,9))) {
          valid = false;
          break;
        }
      }
    }
    if (!valid) continue;
    const approach = front + veranda;
    if (guard?.obbOverlapsObstacle(x+s*(approach+.63),z+c*(approach+.63),.86,.87,angle,.21,'all'))continue;
    const porchHeights = [-half,0,half].map(u => groundAt(...local(u,approach)));
    if (porchHeights.some(h => h < .58 || h > hi + extra || hi + extra - h > .78)) continue;
    const bay = Math.min(1.5, width * .178);
    const treadCount = Math.min(5, Math.max(1, Math.ceil((hi + extra + .195 - porchHeights[1]) / .177)));
    const doorHeight = variant === 3 || width >= 7.68 ? 2.39 : 2.31;
    const doorWidth = width < 5.6 ? 1.08 : thatch ? 1.21 : 1.38;
    return {
      footprint, eaves, foundationLimit: limit, foundationWidth: 2*halfW, foundationDepth: 2*halfD,
      bottom: Math.min(lo,...porchHeights) - .21, baseY: hi + extra,
      design: { width, depth, front, half, bay, veranda, approach, doorWidth, doorHeight,
        wallHeight: wall + (thatch ? 0 : .13), stories: variant === 3 ? 2 : 1,
        roofRise: Math.round((.16*depth + (thatch ? .93 : .79))*100)/100,
        groundAtStep: porchHeights[1], steps:treadCount, variant, thatch,
        yardSize: Math.max(.8, Math.min(1.11, options.courtyardScale ?? size + .13)) },
    };
  }
  return null;
}

// Select the hall and yard together. Houses keep their connection to
// the lane, with additional positions for bends in the road or river.
const alternatives = [
  [0,0], [0,-2.38], [0,-4.35], [2.86,-2.18], [-2.86,-2.18],
  [3.65,.25], [-3.65,.25], [0,2.72], [-2.93,2.1], [2.93,2.1],
  [0,-6.46], [5.82,-4.11], [-5.82,-4.11], [0,5.72], [5.77,3.49], [-5.77,3.49],
  [0,0,2], [0,3.4,2], [0,6.8,2], [0,0,1], [0,0,-1], [3.8,0,-1], [-3.8,0,1],
  [0,8.25], [0,-8.25], [-8.25,.4], [8.25,.4], [-5.8,6.3,2], [5.8,6.3,2],
];
export function chooseHomestead(input, planCourt) {
  const {x,z,angle,groundAt,options,size,thatch,variant} = input;
  const c = Math.cos(angle), s = Math.sin(angle);
  let best, bestScore = -Infinity;
  const attempts = options.fixedSite ? 1 : alternatives.length;
  for (let k=0; k<attempts; k++) {
    const [u,v,turn=0] = alternatives[k];
    if (k>=10 && best?.survey) break;
    if (k>=6 && best && options.skipCourtyard) break;
    if (options.maxSideways && Math.abs(u) > options.maxSideways) continue;
    const px = x+c*u+s*v, pz = z-s*u+c*v;
    const facing = angle + turn * Math.PI*.5;
    if (isInsideUrbanCityZone(px,pz)) continue;
    const fit = fitHomestead({...input,x:px,z:pz,angle:facing});
    if (!fit) continue;
    const {design,baseY} = fit;
    const survey = options.skipCourtyard ? null : planCourt({
      x:px,z:pz,angle:facing,variant,isThatchHouse:thatch,baseY,groundAt,size:1,options:{...options,design},
    });
    const plot = survey?.chosenPoly;
    const space = plot ? plot.frontD - design.approach : 0;
    const score = Math.min(design.width,7.62)*1.24 - .38*Math.hypot(u,v) - Math.abs(turn)*.39
      + (plot ? 5.3 + Math.min(6.4,space)*.79 + .27*plot.halfW : 0);
    if (score > bestScore) {
      best = { ...fit, x:px, z:pz, angle:facing, survey };
      bestScore=score;
    }
    if ((options.skipCourtyard || space > 5.25) && design.width >= Math.min(6.55,size*7.52)) break;
  }
  return best;
}
