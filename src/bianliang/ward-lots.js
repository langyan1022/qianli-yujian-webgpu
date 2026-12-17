// Keep a continuous passage even between quarter-turned plots. Recover
// the occupied area on the other axis before moving a fence or a house.
export const CELL_X=42,CELL_Z=38;
const MARGIN=1.04;
const W=19.1,D=17.1,U=CELL_X/2-MARGIN,V=CELL_Z/2-MARGIN;
const clamp=(n,b)=>Math.max(-b,Math.min(b,n));

export function surveyWard(gx,gz,x,z,yaw,scX,scZ){
  const base=Math.round(yaw/(Math.PI/2))*Math.PI/2;
  const turned=Math.abs(Math.sin(base))>.5;
  const w=turned?D:W,d=turned?W:D;
  const a=turned?scZ:scX,b=turned?scX:scZ;
  const delta=yaw-base;
  // Use an angle that fits the original area. For a skewed
  // plot, substituting v=area/u in w*u*cos+d*v*sin<=U gives a quadratic.
  const area=a*b;
  let offset=delta;
  for(;;){
    const c=Math.cos(offset),s=Math.abs(Math.sin(offset));
    const k=4*c*d*s*w*area;
    const umax=(U+Math.sqrt(Math.max(0,U*U-k)))/(2*c*w);
    const vmax=(V+Math.sqrt(Math.max(0,V*V-k)))/(2*c*d);
    const u=Math.min(umax,Math.max(a,area/vmax)),v=area/u;
    const hw=w*u*c+d*v*s,hd=w*u*s+d*v*c;
    if((hw<=U+1e-6&&hd<=V+1e-6&&v>=.937&&u>=.937&&v<=1.16&&u<=1.16)||offset===0){
      return {gx,gz,x:gx+clamp(x-gx,Math.max(0,U-hw)),z:gz+clamp(z-gz,Math.max(0,V-hd)),
        yaw:base+offset,scX:turned?v:u,scZ:turned?u:v,hw,hd};
    }
    offset=Math.abs(offset)>.012?offset*.5:0;
  }
}
const address=(x,z)=>Math.round((x+1820)/CELL_X)*256+Math.round(z/CELL_Z);

export function wardPosition(site,u,v){
  const a=site.scX*u,b=site.scZ*v;
  return {x:site.x+a*site.c+b*site.s,z:site.z-a*site.s+b*site.c};
}

// Fast path for rotated plots. Local house yaw is relative to the plot.
export function wardSolid(colliders,site,x,z,width,depth,height,tag,turn=0,bottom=-.41,eave=null){
  const p=wardPosition(site,x,z);
  const yaw=site.yaw+turn;
  const c=Math.cos(turn),s=Math.sin(turn);
  const hx=width*.5*Math.hypot(c*site.scX,s*site.scZ);
  const hz=depth*.5*Math.hypot(s*site.scX,c*site.scZ);
  const minY=site.y+bottom*site.sy,maxY=site.y+height*site.sy;
  const cos=Math.cos(yaw),sin=Math.sin(yaw);
  if(Math.min(Math.abs(cos),Math.abs(sin))<.00001){
    const w=Math.abs(cos)>.5?hx:hz,d=Math.abs(cos)>.5?hz:hx;
    colliders.push({type:'box',min:[p.x-w,minY,p.z-d],max:[p.x+w,maxY,p.z+d],tag});
  }else colliders.push({type:'obb',cx:p.x,cz:p.z,hx,hz,cos,sin,minY,maxY,tag});
  if(eave!=null)colliders.at(-1).eaveY=site.y+eave*site.sy;
}

export function wardLots(){
  const placed=[],cells=new Map();
  function add(lot,info){
    Object.assign(lot,info,{c:Math.cos(lot.yaw),s:Math.sin(lot.yaw),floor:info.y+.28*info.sy});
    cells.set(address(lot.gx,lot.gz),lot);
    placed.push(lot);
    return lot;
  }
  function at(x,z){
    const site=cells.get(address(x,z));
    if(!site)return;
    const dx=x-site.x,dz=z-site.z;
    if(Math.abs(dx*site.c-dz*site.s)<=W*site.scX&&Math.abs(dx*site.s+dz*site.c)<=D*site.scZ)return site;
  }
  function floorAt(x,z){
    const w=cells.get(address(x,z));
    if(!w)return;
    const dx=x-w.x,dz=z-w.z;
    const d=Math.max(Math.abs(dx*w.c-dz*w.s)/w.scX-W,Math.abs(dx*w.s+dz*w.c)/w.scZ-D);
    if(d<=0)return w.floor;
    if(d<=.28)return w.y+.14*w.sy;
  }
  // Use the final plot edges for fitting the infill, preserving both the
  // original parcel identifier and its position within the 22 m cell.
  function fitCorner(x,z,r){
    const cell=address(x,z);
    let px=x,pz=z;
    for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++){
      const w=cells.get(cell+dx*256+dz);
      if(!w)continue;
      const u=px-w.x,v=pz-w.z;
      const a=w.hw+r+.742-Math.abs(u),b=w.hd+r+.742-Math.abs(v);
      if(a>0&&b>0){
        if(a<b)px+=Math.sign(u)*a;
        else pz+=Math.sign(v)*b;
      }
    }
    return [x+clamp(px-x,1.824),z+clamp(pz-z,1.824)];
  }
  return {placed,add,at,floorAt,fitCorner};
}
