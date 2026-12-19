import * as THREE from 'three/webgpu';
import {attribute} from 'three/tsl';
import {SongStandardNodeMaterial} from './tsl/material-base.js';
import {createGaze,createLashes} from './hero-gaze.js';

// Inner to outer canthus, in millimetres in the high-detail bind pose.
// The head is slightly turned even in the bind pose. Do not mirror its UVs.
const eyes=[
  {inner:-22.05,outer:-50.21,
    upper:[1597.19,1600.41,1602.87,1603.91,1604.25,1603.94,1603.12,1602.04,1600.89],
    lower:[1597.19,1596.48,1596.19,1596.01,1596.179,1596.68,1597.492,1598.87,1600.89]},
  {inner:7.163,outer:35.817,
    upper:[1597.69,1600.54,1602.94,1603.96,1604.21,1604.05,1603.35,1602.28,1601.04],
    lower:[1597.69,1596.74,1596.38,1596.265,1596.427,1596.798,1597.57,1599.23,1601.04]},
];
const {lerp,smoothstep}=THREE.MathUtils;
const {sin,PI}=Math;
const columns=40,rows=14,low=1591,sub=2,height=42;
const fitted=new WeakMap();

function spline(knots,u){
  const x=u*(knots.length-1),i=Math.floor(x),v=x-i;
  const a=knots[i],b=knots[i+1]??a;
  const tangentA=(b-(knots[i-1]??a))*.5;
  const tangentB=((knots[i+2]??b)-a)*.5;
  return a+v*(tangentA+v*(3*(b-a)-2*tangentA-tangentB+v*(2*(a-b)+tangentA+tangentB)));
}

// Rasterize just the orbital skin from the original triangles once. Every
// column stores depth and the face's own UVs at 0.5 mm intervals. The
// moving margins follow this curved surface even in a profile view.
function sampleOrbits(g){
  if(fitted.has(g))return fitted.get(g);
  const {position,uv}=g.attributes;
  const p=position.array,idx=g.index.array;
  const maps=eyes.map(()=>new Float32Array((columns+1)*height*3));
  const end=Math.min(g.drawRange.count,idx.length);
  for(let i=0;i<end;i+=3){
    const a=idx[i];
    if(p[3*a+1]<1.58||p[3*a+1]>1.621||p[3*a+2]<.109)continue;
    const b=idx[i+1],c=idx[i+2];
    const eye=Number(p[3*a]>0);
    const {inner,outer}=eyes[eye],s=columns/(outer-inner),out=maps[eye];
    const x=(p[3*a]*1000-inner)*s,y=(p[3*a+1]*1000-low)*sub;
    const bx=(p[3*b]-p[3*a])*1000*s,by=(p[3*b+1]-p[3*a+1])*1000*sub;
    const cx=(p[3*c]-p[3*a])*1000*s,cy=(p[3*c+1]-p[3*a+1])*1000*sub;
    const det=bx*cy-by*cx;
    if(Math.abs(det)<1e-8)continue;
    const lo=Math.max(0,Math.ceil(x+Math.min(0,bx,cx))),hi=Math.min(columns,x+Math.max(0,bx,cx));
    const y0=Math.max(0,Math.ceil(y+Math.min(0,by,cy))),y1=Math.min(height-1,y+Math.max(0,by,cy));
    for(let j=lo;j<=hi;j++)for(let k=y0;k<=y1;k++){
      const B=((j-x)*cy-(k-y)*cx)/det,C=(bx*(k-y)-by*(j-x))/det,A=1-B-C;
      if(A<-.000001||B<-.000001||C<-.000001)continue;
      const z=A*p[3*a+2]+B*p[3*b+2]+C*p[3*c+2];
      const base=(height*j+k)*3;
      if(z<=out[base])continue;
      out[base]=z;
      out[base+1]=A*uv.getX(a)+B*uv.getX(b)+C*uv.getX(c);
      out[base+2]=A*uv.getY(a)+B*uv.getY(b)+C*uv.getY(c);
    }
  }
  const strips=eyes.map(({inner,outer,upper,lower},index)=>{
    const table=maps[index];
    return Array.from({length:columns+1},(_,j)=>{
      const t=j/columns,x=lerp(inner,outer,t);
      const hi=spline(upper,t),lo=spline(lower,t);
      const width=Math.max(0,hi-lo);
      const shut=lo+width*(.12+.178*t-.10*Math.sin(PI*t));
      function read(y,ch){
        const a=Math.max(0,Math.min((y-low)*sub,height-1.001));
        const k=Math.floor(a),at=(height*j+k)*3+ch;
        return lerp(table[at],table[at+3],a-k);
      }
      return {x,t,hi,lo,shut,width,read};
    });
  });
  fitted.set(g,strips);
  return strips;
}

const sequence=[2.709,6.427,10.978,11.341,15.655,19.714,24.661];
export const cycle=27.105;
export function eyelidClosure(elapsed){
  const t=elapsed%cycle;
  for(const start of sequence){
    const age=t-start;
    if(age<0)break;
    if(age<.252)return smoothstep(age,0,.087)*(1-smoothstep(age,.121,.252));
  }
  return 0;
}

function lidGeometry(strips){
  const geom=new THREE.BufferGeometry();
  const count=(columns+1)*(rows+1)*4;
  const pos=new THREE.BufferAttribute(new Float32Array(count*3),3).setUsage(THREE.DynamicDrawUsage);
  const colors=new THREE.BufferAttribute(new Float32Array(count*3),3);
  const uv=new THREE.BufferAttribute(new Float32Array(count*2),2);
  const coverage=new THREE.BufferAttribute(new Float32Array(count),1);
  const offsets=[],triangles=[];
  let offset=0;
  for(const [index,strip] of strips.entries())for(const high of [true,false]){
    const front=(index===0)===high;
    for(let j=0;j<=columns;j++){
      const {t,x,hi,lo,width,shut,read}=strip[j];
      const corner=smoothstep(Math.min(t,1-t),0,.118);
      const start=high?hi+.22:lo-.11;
      const anchor=high?hi+5.199:lo-3.52;
      const edge=shut+(high?-.164:.164)*corner;
      const depth=.00034+.00017*corner;
      for(let i=0;i<=rows;i++,offset++){
        // Denser skin loops near the lid margin for a narrow lash line.
        const q=1-(1-i/rows)**1.58;
        const u=high?lerp(anchor,hi+2.671,q):lerp(anchor,lo-1.742,q);
        uv.setXY(offset,read(u,1),read(u,2));
        const band=smoothstep(t,.014,.498);
        const lash=high?smoothstep(q,.911-.092*band,.994-.056*band)*(.69+.294*band):smoothstep(q,.871,1);
        const crease=high?Math.exp(-(((q-.38-.03*t)*9)**2)):0;
        const shade=high?1.214-.24*crease-.19*q:1.015-.097*q;
        const dye=high?[.082,.042,.034]:[.594,.509,.403];
        colors.setXYZ(offset,lerp(shade,dye[0],lash),lerp(shade*.956,dye[1],lash),
          lerp(shade*.942,dye[2],lash));
        coverage.setX(offset,corner*smoothstep(q,.016,.314));
        offsets.push({x:x*.001,q,corner,read,high,depth,
          y:lerp(anchor,start,q),delta:(edge-start)*q,bulge:Math.min(width*.084,.673)*sin(q*PI)});
        if(j===columns||i===rows)continue;
        const a=offset,b=a+1,c=a+rows+1,d=c+1;
        if(front)triangles.push(a,c,b,b,c,d);
        else triangles.push(a,b,c,b,d,c);
      }
    }
  }
  geom.setIndex(triangles);
  geom.setAttribute('uv',uv);
  geom.setAttribute('color',colors);
  geom.setAttribute('lidCoverage',coverage);
  geom.setAttribute('position',pos);
  geom.boundingSphere=new THREE.Sphere(new THREE.Vector3(-.007,1.601,.14),.064);
  function shape(closed){
    for(let i=0;i<count;i++){
      const p=offsets[i],y=p.y+closed*p.delta;
      const rim=p.high?smoothstep(p.q,.81,.95)*.000357:0;
      // A small bow over the cornea, folding back at the brow and cheeks.
      const lift=p.depth+(rim+closed*p.bulge*.001)*p.corner;
      pos.setXYZ(i,p.x,y*.001,p.read(y,0)+lift);
    }
    pos.needsUpdate=true;
    geom.computeVertexNormals();
  }
  shape(0);
  return {geom,shape};
}

// All vertices in these two sockets are fully weighted to Head. Binding a
// separate shell preserves every source index and the repaired jawline.
export function attachEyelids(skin,materials){
  const g=skin?.geometry;
  if(!g?.attributes.uv||!g.index||g.attributes.position.count!==292291)return null;
  const {bones,boneInverses}=skin.skeleton;
  const index=bones.findIndex(b=>b.name==='Head');
  if(index<0)return null;
  const strips=sampleOrbits(g);
  const {geom,shape}=lidGeometry(strips);
  const gaze=createGaze(strips,materials?.cornea);
  const source=Array.isArray(skin.material)?skin.material[0]:skin.material;
  const mat=materials?.lid(source.map)??new SongStandardNodeMaterial({
    map:source.map,roughness:.774,vertexColors:true,transparent:true,depthWrite:false,
    side:THREE.FrontSide,
  });
  mat.name='hero-lids';
  if(mat.isNodeMaterial)mat.opacityNode=attribute('lidCoverage','float');
  const lids=new THREE.Mesh(geom,mat);
  lids.name='hero-orbital-lids';
  lids.matrixAutoUpdate=false;
  lids.matrix.multiplyMatrices(boneInverses[index],skin.bindMatrix);
  lids.matrixWorldNeedsUpdate=true;
  lids.visible=false;
  lids.renderOrder=2;
  gaze.mesh.renderOrder=1;
  const lashes=createLashes(geom,columns,rows,materials?.lash);
  lashes.mesh.renderOrder=3;
  for(const piece of [gaze.mesh,lashes.mesh]){
    piece.matrixAutoUpdate=false;
    piece.matrix.copy(lids.matrix);
    piece.matrixWorldNeedsUpdate=true;
  }
  bones[index].add(gaze.mesh,lids,lashes.mesh);
  let clock=0,current=0,detailed=true;
  function setClosure(closure){
    const amount=THREE.MathUtils.clamp(closure,0,1);
    if(current===amount)return;
    current=amount;
    lids.visible=detailed&&amount>.005;
    shape(amount);
    lashes.shape(amount);
    gaze.closure.value=amount;
  }
  return {mesh:lids,setClosure,gaze,lashes,get closure(){return current;},
    setDetail(near){
      if(detailed===near)return;
      detailed=near;
      gaze.mesh.visible=lashes.mesh.visible=near;
      lids.visible=near&&current>.005;
    },
    update(dt,turn=0,rest=0){
      if(!(dt>0))return;
      clock=(clock+dt)%cycle;
      if(!detailed)return;
      setClosure(Math.max(rest,eyelidClosure(clock)));
      const glance=(start,end)=>smoothstep(clock,start,start+.096)*(1-smoothstep(clock,end,end+.087));
      const x=.89*glance(1.782,2.856)-.417*glance(4.686,5.318)-1.231*glance(6.54,8.807)
        +.734*glance(11.23,12.659)-.698*glance(14.534,15.716)+.985*glance(19.834,21.612);
      const y=-.613*glance(6.51,8.318)+.493*glance(12.782,13.927)-.528*glance(21.762,23.157);
      gaze.focus(x-1.62*turn,y-.13*Math.abs(turn));
    },
  };
}
