// In the trestle's yawed frame +Z follows the trail. A level bounding box
// around the two ends is only a broad phase: it would fill the downhill end.
export const PLANK_TOP = .024;
export const PLANK_BOTTOM = -.205;

export function trestleSlab(a, b, halfWidth, length) {
  return {
    type: 'obb', isBridgeDeck: true, cx: (a.x+b.x)*.5, cz: (a.z+b.z)*.5,
    hx: halfWidth, hz: length*.5, cos: (b.z-a.z)/length, sin: (b.x-a.x)/length,
    minY: Math.min(a.y,b.y)+PLANK_BOTTOM, maxY: Math.max(a.y,b.y)+PLANK_TOP,
    deck: { top: (a.y+b.y)*.5+PLANK_TOP, grade: (b.y-a.y)/length, depth: PLANK_TOP-PLANK_BOTTOM },
  };
}

// Reuse the same sheared box test for the actual diagonal tie. A level
// box around both ends of a tall brace would wall off the entire bay.
export function trestleBrace(a, b, r) {
  const dx=b[0]-a[0], dz=b[2]-a[2], length=Math.hypot(dx,dz);
  const box = {
    type: 'obb', tag: 'trestle-frame', cx: (a[0]+b[0])*.5, cz: (a[2]+b[2])*.5,
    hx: r, hz: length*.5, sin: length ? dx/length : 0, cos: length ? dz/length : 1,
    minY: Math.min(a[1],b[1])-r, maxY: Math.max(a[1],b[1])+r,
  };
  if (length < r) {
    box.hz += r;
  } else {
    const grade=(b[1]-a[1])/length;
    const rise=r*Math.hypot(1,grade);
    box.deck={top:(a[1]+b[1])*.5+rise, grade, depth:2*rise};
  }
  return box;
}

export function deckTop(b, localZ) {
  return b.deck.top + b.deck.grade*Math.max(-b.hz,Math.min(b.hz,localZ));
}

// Lowest point above a disk, including the lower lip when straddling two spans.
export function deckSoffit(b, localZ, radius) {
  return deckTop(b,localZ-Math.sign(b.deck.grade)*radius)-b.deck.depth;
}

export function deckOverlap(b, localZ, y, radius) {
  return y+radius > deckSoffit(b,localZ,radius)
    && y-radius < deckTop(b,localZ+Math.sign(b.deck.grade)*radius);
}
