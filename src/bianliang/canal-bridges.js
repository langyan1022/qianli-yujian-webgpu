import * as THREE from 'three/webgpu';
import {stoneDeck,canalArches} from './creek-crossings.js';
import {canalStone} from '../tsl/canal-stone.js';

const {abs,cos,sin,sqrt,PI}=Math;
export function stoneIntrados(p){
  // Circular segment. The spring line disappears into the submerged
  // springer blocks. The central opening remains well above high water.
  const crown=p.shore+p.rise-(p.royal?.694:.621);
  const rise=crown-(p.water-.184),opening=p.channel*.5-.167;
  const r=(opening*opening+rise*rise)/(2*rise);
  return {r,opening,crown,cy:crown-r,angle:Math.asin(opening/r)};
}

// All four faces of a stone are cut from the same longitudinal section.
// Narrow joints expose the darker bedding underneath rather than the sky.
function masonry(p){
  const coords=[],uv=[],colors=[],indices=[];
  const royal=p.royal,gain=royal?1.18:.92;
  function quad(a,b,c,d,tint,shade=1,seam=0){
    const n=coords.length/3;
    for(const v of [a,b,c,d]){
      coords.push(v[0],v[1],v[2]);
      const g=gain*tint*shade;
      colors.push(g*1.021,g,g*(royal?.975:.895));
      uv.push(seam,1);
    }
    indices.push(n,n+1,n+2,n,n+2,n+3);
  }
  function block(a,b,c,d,z0,z1,tint,exposed=true){
    const layer=z=>[a,b,c,d].map(([x,y])=>[x,y,z]);
    const [a0,b0,c0,d0]=layer(z0),[a1,b1,c1,d1]=layer(z1);
    quad(a0,d0,c0,b0,tint);
    quad(a1,b1,c1,d1,tint);
    quad(a0,b0,b1,a1,tint,.623,.728);
    quad(d0,d1,c1,c0,tint);
    if(exposed){
      quad(a0,a1,d1,d0,tint,.77,.46);
      quad(b0,c0,c1,b1,tint,.81,.46);
    }
  }
  function ribbon(x,u,y,v,z,w,h,tint,cap=true){
    block([x,y-h],[u,v-h],[u,v],[x,y],z-w/2,z+w/2,tint,cap);
  }
  function column(x,y,z,levels,n=8){
    const corner=([h,r],a)=>[x+r*cos(a),y+h,z+r*sin(a)];
    for(let i=0;i<n;i++){
      const a=i*2*PI/n,b=(i+1)*2*PI/n;
      for(let j=1;j<levels.length;j++){
        const bottom=levels[j-1],top=levels[j];
        quad(corner(bottom,a),corner(top,a),corner(top,b),corner(bottom,b),
          top[2]??1,(j%3===0?.951:1));
      }
    }
  }
  const g=new THREE.BufferGeometry();
  function finish(){
    g.setAttribute('position',new THREE.Float32BufferAttribute(coords,3));
    g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    g.setIndex(indices);
    g.computeVertexNormals();
    g.computeBoundingSphere();
    g.name=royal?'jinshui-carved-span':'canal-carved-span';
    return g;
  }
  return {block,ribbon,column,finish};
}

export function stoneSpanGeometry(p){
  const {block,ribbon,column,finish}=masonry(p);
  const {r,opening,cy,angle}=stoneIntrados(p);
  const {half,halfWidth:w,royal,bays}=p;
  const segments=bays*4;
  const deck=x=>stoneDeck(p,x),at=i=>(2*i/segments-1)*half;
  const footing=p.footing??p.shore-.601;
  const ring=p.royal?.414:.356,outer=r+ring;
  const radial=(theta,radius)=>[radius*sin(theta),cy+radius*cos(theta)];
  const under=x=>cy+sqrt(Math.max(0,r*r-x*x));
  const thickness=x=>cy+sqrt(Math.max(0,outer*outer-x*x));
  const n=royal?23:29;
  const far=outer*sin(angle);
  // Keystone, radiating voussoirs and the underside of the barrel.
  for(let i=0;i<n;i++){
    const a=(i*2/n-1)*angle,b=((i+1)*2/n-1)*angle;
    const key=i===(n-1)/2;
    const offset=key?.061:0;
    const gap=.004/r;
    const band=key?1.28:1.038+.088*sin(i*428);
    const toe=r-offset;
    block(radial(a,r+.018),radial(b,r+.018),radial(b,outer+.035),radial(a,outer+.035),
      -w+.062,w-.062,.46,false);
    for(const s of [-1,1]){
      const line=s*(w-.124+offset*.5),size=.256+offset*.5;
      block(radial(a+gap,toe),radial(b-gap,toe),radial(b-gap,outer+offset),radial(a+gap,outer+offset),
        line-size,line+size,band);
    }
    const step=(2*w-.735)/(p.royal?6:4);
    for(let j=0;j<(p.royal?6:4);j++){
      const z=-w+.3675+j*step;
      block(radial(a+gap,r),radial(b-gap,r),radial(b-gap,r+.042),radial(a+gap,r+.042),
        z+.005,z+step-.005,.71+.071*sin(i+7*j),false);
    }
  }

  // Solid abutments run below both the paving and the river bed.
  // The deck has closed ends even where it descends below bank level.
  const body=x=>abs(x)<=opening?under(x)+.052:footing;
  const cuts=[0,opening,far,half,...Array.from({length:segments/2-1},(_,j)=>at(segments/2+1+j))].sort((a,b)=>a-b);
  for(const s of [-1,1]){
    for(let i=1;i<cuts.length;i++){
      const a=s===1?cuts[i-1]:-cuts[i],b=s===1?cuts[i]:-cuts[i-1];
      if(b-a<.0001)continue;
      const outerBank=abs((a+b)*.5)>opening;
      block([a,outerBank?footing:body(a)],[b,outerBank?footing:body(b)],
        [b,deck(b)-.079],[a,deck(a)-.079],-w+.117,w-.117,.59,outerBank);
    }
  }
  // The spandrel stones die into the arch ring. Each row has staggered
  // joints and a separate recessed bed, so light glances across the seams.
  for(const side of [-1,1]){
    const courses=p.footing==null?5:Math.ceil((p.shore+p.rise-.21)/.26);
    for(let j=0;j<courses;j++){
      const count=p.footing==null?28:Math.max(14,Math.round(2*half/1.17)),offset=j%2?.5:0;
      const z=side*(w-.099+.0021*j);
      for(let i=0;i<count+offset;i++){
        const u=half*(2*(i-offset)/count-1);
        const a=Math.max(-half,u+.008),b=Math.min(half,u+2*half/count-.008);
        const base=x=>abs(x)>far?footing:thickness(x)-.019;
        const hi=x=>deck(x)-.274-j*.26;
        const lo=x=>Math.min(hi(x)-.009,Math.max(hi(x)-.251,base(x)));
        if(hi(a)<base(a)&&hi(b)<base(b))continue;
        block([a,lo(a)],[b,lo(b)],[b,hi(b)],[a,hi(a)],z-.064,z+.064,.734+.11*cos(i*7-j*2));
      }
    }
  }
  // Two rows of projecting string course, a slate deck, and a continuous
  // coping course directly under the uprights.
  for(let i=0;i<segments;i++){
    const a=at(i),b=at(i+1),ya=deck(a),yb=deck(b);
    ribbon(a,b,ya-.138,yb-.138,0,2*w+.046,.133,.786,false);
    ribbon(a+.004,b-.004,ya-.147,yb-.147,0,2*w+.15,.055,.998);
    ribbon(a,b,ya,yb,0,2*w+.203,.147,1.148+.043*sin(3*i),i===0||i===segments-1);
    for(const s of [-1,1]){
      const z=s*(w-.118);
      ribbon(a,b,ya+.155,yb+.155,z,.326,.169,.826,false);
      ribbon(a,b,ya+.188,yb+.188,z,.344,.052,1.186,false);
    }
  }

  const finial=royal?[
    [1.029,.098],[1.068,.147,1.094],[1.103,.148],[1.117,.11,.84],
    [1.14,.098],[1.16,.115],[1.224,.139],[1.262,.116,1.184],[1.323,.057],[1.364,.002],
  ]:[[1.01,.091],[1.068,.124],[1.094,.124],[1.158,.006]];
  for(const s of [-1,1]){
    const z=s*(w-.117);
    for(let i=0;i<=bays;i++){
      const u=at(4*i),x=i===0?u+.068:i===bays?u-.068:u;
      const y=deck(x);
      const cap=(w,h,t,g)=>ribbon(x-w/2,x+w/2,y+h,y+h,z,w,t,g);
      cap(.337,.321,.17,.851);
      cap(.304,.368,.061,1.122);
      cap(.223,1.045,.685,.979);
      cap(.266,.986,.055,1.147);
      cap(.306,1.065,.071,1.107);
      column(x,y,z,finial,royal?10:7);
      if(i===bays)continue;
      const end=at(4*i+4),lo=x+.104,hi=end-.102-(i===bays-1?.068:0);
      const h=t=>deck(lo*(1-t)+hi*t);
      ribbon(lo,hi,h(0)+.879,h(1)+.879,z,.155,.123,1.117);
      ribbon(lo,hi,h(0)+.903,h(1)+.903,z,.118,.033,1.235);
      ribbon(lo,hi,h(0)+.316,h(1)+.316,z,.15,.081,.86);
      const pieces=royal?4:3;
      for(let j=0;j<pieces;j++){
        const l=j/pieces,r=(j+1)/pieces,m=(l+r)/2;
        const b=lo+(hi-lo)*m;
        const level=h(0)+(h(1)-h(0))*m;
        if(j){
          const k=lo+(hi-lo)*l;
          const base=h(0)+(h(1)-h(0))*l;
          ribbon(k-.038,k+.038,base+.776,base+.776,z,.082,.499,.997);
        }
        if(royal){
          // Pierced lozenge between two stone mullions.
          const left=b-(hi-lo)*.472/pieces,right=2*b-left;
          for(const d of [-1,1]){
            ribbon(left,b,level+.566,level+.566+d*.209,z,.075,.063,1.067);
            ribbon(b,right,level+.566+d*.209,level+.566,z,.075,.063,1.067);
          }
        }else{
          ribbon(b-.038,b+.038,level+.778,level+.778,z,.082,.494,.979);
        }
      }
    }
  }
  return finish();
}

export function buildStoneCrossings(parent,colliders){
  const shapes=new Map(),stone=canalStone(true);
  for(const p of canalArches){
    const key=[p.channel,p.shore,p.halfWidth].join('/');
    if(!shapes.has(key))shapes.set(key,stoneSpanGeometry(p));
    const mesh=new THREE.Mesh(shapes.get(key),stone);
    mesh.position.set(p.x,0,p.z);
    if(!p.alongZ)mesh.rotation.y=Math.PI*.5;
    mesh.name=p.royal?'jinshui-stone-vault':'canal-stone-vault';
    mesh.castShadow=mesh.receiveShadow=true;
    parent.add(mesh);
    for(const side of [-1,1])for(let i=0;i<p.bays;i++){
      const a=p.half*(2*i/p.bays-1),b=a+2*p.half/p.bays;
      const s=(a+b)/2,t=side*(p.halfWidth-.117);
      const centreX=p.x+(p.alongZ?s:t),centreZ=p.z+(p.alongZ?t:-s);
      const dx=p.alongZ?(b-a)/2:.166,dz=p.alongZ?.166:(b-a)/2;
      const low=Math.min(stoneDeck(p,a),stoneDeck(p,b))-.171;
      const high=Math.max(stoneDeck(p,a),stoneDeck(p,b))+(p.royal?1.312:1.132);
      colliders.push({type:'box',tag:'canal-parapet',
        min:[centreX-dx,low,centreZ-dz],max:[centreX+dx,high,centreZ+dz]});
    }
  }
}
