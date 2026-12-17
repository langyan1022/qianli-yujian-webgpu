import {coarse,lip,finishEave,topEaves} from '../world/roof-parts.js';
import { getCurvedXieshanRoofGeometries, xieshanProfile } from '../world/xieshan-roof.js';
import { getCurvedXuanshanRoofGeometries, xuanshanProfile } from '../world/xuanshan-roof.js';
import { architecturalMesh } from './ward-mesh.js';

const half=Math.PI/2;
const clay=0x454e51;
const bearing=(d,axis)=>Math.abs(Math.cos(d.rotY-axis))*d.w+Math.abs(Math.sin(d.rotY-axis))*d.d;

// The two eaves on opposite sides of an alley share its available airspace.
// Test both local axes. A neighbour at a corner may constrain just one side.
export function wardRoofPlan(h,houses) {
  function projection(axis,span){
    let extension=h.thatch?.73:1.037;
    const s=Math.sin(axis),c=Math.cos(axis);
    for (const other of houses){
      if(h===other)continue;
      const x=other.x-h.x,z=other.z-h.z;
      const across=Math.abs(x*c-z*s)-(span+bearing(other,axis))*.5;
      const along=Math.abs(z*c+x*s)-(bearing(h,axis+half)+bearing(other,axis+half))*.5;
      if(across>0 && along<2.16 && across>=along-.0001)
        extension=Math.min(extension,(across-.186)*.5);
    }
    return Math.max(.238,extension);
  }
  const px=projection(h.rotY,h.w),pz=projection(h.rotY+half,h.d);
  const turn=h.w>=h.d;
  const long=turn?h.w:h.d,short=turn?h.d:h.w;
  const side=turn?pz:px,end=turn?px:pz;
  const rise=Math.min(h.rise,short*.489);
  const gable=h.gable||h.thatch;
  const args=gable?[short+side*2-.36,long+end*2-.68,rise,end+.026]
    :[short+side*2-.88,long+end*2-.96,rise];
  const profile=gable?xuanshanProfile(...args):xieshanProfile(...args);
  return {h,px,pz,rise,yaw:h.rotY+(turn?half:0),args,gable,profile};
}

export function wardRoofs(houses,near) {
  const body=architecturalMesh(),fittings=near?architecturalMesh():null;
  for (const h of houses) {
    const plan=wardRoofPlan(h,houses);
    const {gable,px,pz,args,yaw,profile}=plan;
    const tone=.92+.082*Math.sin(h.x*4.31+h.z*2.179);
    const tile=h.tileTint??0x51595b;
    if(!h.thatch){
      const shell=near?(gable?getCurvedXuanshanRoofGeometries(...args):getCurvedXieshanRoofGeometries(...args)):coarse(plan);
      body.frame(h.x,h.eave,h.z,yaw);
      body.surface(shell.tileGeom,tile,true,tone);
      body.surface(shell.trimGeom,0x393e3d);
      if(shell.gableGeom)body.surface(shell.gableGeom,0xb8a889);
      if(!near){
        const depth=gable?profile.half:profile.r;
        body.box(clay,0,plan.rise+.051,0,.19,.158,2*depth);
      }else{
        fittings.frame(h.x,h.eave,h.z,yaw);
        topEaves(fittings,plan);
      }
    }
    for(let floor=1;floor<h.stories;floor++){
      const shelf=3.478+(floor-1)*3.093;
      const canopy=lip(h.w,h.d,Math.min(px,.836),Math.min(pz,.836),near);
      body.frame(h.x,shelf,h.z,h.rotY);
      body.surface(canopy.tileGeom,tile,true,tone);
      body.surface(canopy.trimGeom,0x654433);
      if(near) {
        fittings.frame(h.x,shelf,h.z,h.rotY);
        for(const {point,side,sign} of canopy.outerCorners)finishEave(fittings,point,side,sign,true);
      }
    }
  }
  return {roof:body.finish(),eaves:fittings?.finish()};
}
