// Fixed stone courts outside the imperial enclosure. Keep the visible
// flagstones and the support planes of the stairs on a single datum.
export const yanfuPaving={x:-10,z:-578,w:185,d:56,h:.16,rise:.12};
export const xiangguoPaving={x:265,z:305,w:144,d:124,h:2,rise:.4};
export const kaibaoPaving={x:620,z:-1040,w:106,d:114,h:.6,rise:.85};

export function paveCourt(addBox,parent,material,base,{x,z,w,d,h,rise}){
  addBox(parent,[w,h,d],[x,base+rise-h*.5,z],material,null,6);
}
export function raisedPavement(x,z){
  const s=z>0?xiangguoPaving:z<-800?kaibaoPaving:yanfuPaving;
  return Math.abs(x-s.x)<=s.w*.5&&Math.abs(z-s.z)<=s.d*.5?s.rise:0;
}
