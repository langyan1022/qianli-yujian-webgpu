import * as THREE from 'three/webgpu';
import {streetProfile,gridStrip} from './street-pieces.js';

export const TILE_PITCH=.218;
export const TILE_RUN=.231;

export function batch(reach=0){
  const pos=[],tex=[],idx=[],distant=[];
  let cursor=0,crestCount;
  function original(){
    while(cursor<idx.length)distant.push(idx[cursor++]);
  }
  function at(point,u,v){
    const i=pos.length/3;
    pos.push(...point);
    tex.push(u,v);
    return i;
  }
  function triangle(a,b,c,flip){
    if(flip)idx.push(a,c,b);
    else idx.push(a,b,c);
  }
  function strip(rows,columns,make,flip=false,step=1){
    const simplify=reach&&step>1;
    if(simplify)original();
    const start=pos.length/3;
    for(let i=0;i<=rows;i++)for(let j=0;j<=columns;j++){
      const point=make(i,j);
      at(point.slice(0,3),point[3]??j/columns,point[4]??i/rows);
      if(i===rows || j===columns)continue;
      const p=start+i*(columns+1)+j, q=p+columns+1;
      triangle(p,p+1,q,flip);
      triangle(q,p+1,q+1,flip);
    }
    if(simplify){
      gridStrip(distant,start,rows,columns,flip,step,1,true);
      cursor=idx.length;
    }
  }
  function endCrest(){
    // Everything after this mark is a separately closed sloping rib.
    // Preserve the ridge, its finials, and all tile-to-shell seams.
    if(!reach)return;
    original();
    crestCount=distant.length;
  }
  function finish(){
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
    g.setAttribute('uv',new THREE.Float32BufferAttribute(tex,2));
    g.setIndex(idx);
    if(cursor){
      original();
      streetProfile(g,reach,distant,crestCount);
    }
    g.computeVertexNormals();
    return g;
  }
  return {at,strip,triangle,finish,endCrest,count:()=>idx.length};
}

// Sweep the ridge along the tile joints, keeping both feet of the cap
// embedded in the adjacent courses.
export function rib(b,pts,r,h) {
  const [x0,,z0]=pts[0], [x1,,z1]=pts.at(-1);
  const len=Math.hypot(x1-x0,z1-z0);
  const nx=(z1-z0)/len,nz=(x0-x1)/len;
  const foot=-Math.max(.06,r*.96);
  const profile=[[-1,foot],[-.88,h*.75],[0,h],[.88,h*.75],[1,foot]];
  b.strip(pts.length-1,4,(i,j)=>{
    const [x,y,z]=pts[i], [a,dy]=profile[j];
    return [x+nx*r*a,y+dy,z+nz*r*a,j*.055,i*.27];
  },true,2);
  // The underside of a projecting verge is visible against the sky.
  b.strip(pts.length-1,1,(i,j)=>{
    const [x,y,z]=pts[i],a=2*j-1;
    return [x+nx*r*a,y+foot,z+nz*r*a,j*.22,i*.27];
  });
  for(const end of [0,pts.length-1]){
    const [x,y,z]=pts[end];
    const face=profile.map(([a,dy])=>b.at([x+nx*r*a,y+dy,z+nz*r*a],a*.05,dy));
    for(let j=1;j<face.length-1;j++)b.triangle(face[0],face[j],face[j+1],end>0);
  }
}

export function ridgeFinial(b,side,r,h,k) {
  // Curled tile end. The cross-section narrows into a backward sweep.
  const course=[
    [-.25,.016,.132,.17],[-.113,.131,.152,.196],[-.093,.284,.126,.157],
    [-.051,.437,.091,.099],[.031,.553,.058,.069],[.151,.652,.017,.025],
  ];
  const n=7;
  b.strip(course.length-1,n,(i,j)=>{
    const a=2*Math.PI*j/n;
    const [z,y,w,d]=course[i];
    return [k*w*Math.cos(a),h+k*y,side*(r+k*(z+d*Math.sin(a))),j/n*.35,i*.068];
  },side>0,2);
  const [z,y,w,d]=course.at(-1);
  const peak=b.at([0,h+k*(y+.027),side*(r+k*(z+.026))],.5,.5);
  for(let i=0;i<n;i++){
    const a=2*Math.PI*i/n,a1=2*Math.PI*(i+1)/n;
    const j=b.at([k*w*Math.cos(a),h+k*y,side*(r+k*(z+d*Math.sin(a)))],0,0);
    const l=b.at([k*w*Math.cos(a1),h+k*y,side*(r+k*(z+d*Math.sin(a1)))],1,0);
    b.triangle(peak,j,l,side>0);
  }
}
