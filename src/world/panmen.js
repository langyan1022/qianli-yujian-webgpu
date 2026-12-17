import * as THREE from 'three/webgpu';
import { copies, paintedStone, stonework } from './river-craft.js';

// One opening in the Jinxi wall, in metres. Local x runs along the wall.
// An odd number of radial joints puts an unbroken key at the crown.
const half=5.6, wing=3.8, depth=2.4, base=1.35, spring=2.36, crown=4.45;
const stones=31, step=Math.PI/stones, extent=half+wing;
const tones=[0x908c7e,0xa6a296,0x969584,0x84867c,0x989789,0xa5a094,0x8f8d80];
const sides=[-1,1];
const offset=i=>(i-stones*.5)*step;
function rise(t){
  return spring+(crown-spring)*Math.cos(t)/Math.cos(.5*step);
}

export function panmenVault(top){
  const faceDepth=y=>depth*(1-.12*(y-base)/(top-base));
  // The front, back and soffit share every point on the same ellipse.
  // Slope the exterior like the adjoining brick curtain. Keep the brick
  // courses level rather than stretching them at the arch shoulders.
  const wall=new THREE.Shape();
  wall.moveTo(-extent,top);
  wall.lineTo(-extent,base);
  wall.lineTo(-half,base);
  for(let i=0;i<=stones;i++){
    const t=offset(i);
    wall.lineTo(half*Math.sin(t),rise(t));
  }
  wall.lineTo(half,base);
  wall.lineTo(extent,base);
  wall.lineTo(extent,top);
  wall.closePath();
  const shell=new THREE.ExtrudeGeometry(wall,{depth:2*depth,bevelEnabled:false});
  shell.clearGroups();
  const {position:p,uv,normal}=shell.attributes;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i);
    const z=Math.sign(p.getZ(i)-depth)*faceDepth(y);
    p.setZ(i,z);
    const u=Math.abs(normal.getZ(i))>.9?x*Math.sign(z):z;
    uv.setXY(i,(extent+u)/1.92,(y-3.17)/1.92);
  }
  shell.computeVertexNormals();
  shell.name='panmen-brick-barrel';

  function course(i,d=0){
    const a=offset(i);
    return [(half+d)*Math.sin(a),rise(a)+d*Math.cos(a)];
  }
  const ring=stonework((quad,relief)=>{
    for(let i=0;i<stones;i++){
      const key=i===(stones-1)/2;
      const [x,y]=course(i),[u,v]=course(i+1);
      // Five bonded courses inside the barrel. Each block returns to
      // the reveal, with the central stone projecting on both faces.
      const at=(x,y,j)=>[x,y-.009,(j*.4-1)*(faceDepth(y)+.024)];
      for(let j=0;j<5;j++){
        const a=offset(i+.5);
        relief([at(x,y,j),at(u,v,j),at(u,v,j+1),at(x,y,j+1)],
          tones[(3*i+j)%7],[-.013*Math.sin(a),-.018*Math.cos(a),0],.026);
      }
      for(const sign of sides){
        const front=(x,y,h=.024)=>[x*sign,y,sign*(faceDepth(y)+h)];
        const [l,b]=course(i,.514),[r,t]=course(i+1,.514);
        const frontStone=[front(x,y),front(u,v),front(r,t),front(l,b)];
        relief(frontStone,key?0xc9b898:tones[(2*i+3)%7],[0,0,sign*(key?.21:.123)],.034);
        // The outer fillet is a continuous coping, bevel only its edge.
        const [a,c]=course(i,.63),[d,e]=course(i+1,.63);
        quad([front(l,b,.077),front(r,t,.077),front(d,e,.077),front(a,c,.077)],0x71746b);
        quad([front(a,c,.077),front(d,e,.077),front(...course(i+1,.658),-.005),
          front(...course(i,.658),-.005)],0x5c5e54);
        quad([front(u,v),front(x,y),front(x,y,-.033),front(u,v,-.033)],0x54564f);
        if(i!==0&&i!==stones-1)continue;
        const left=i===0?-half-.514:half, right=left+.514;
        for(let j=0;j<3;j++){
          const low=1.50+(spring-1.50)*j/3, high=1.50+(spring-1.50)*(j+1)/3;
          relief([front(left,low),front(right,low),front(right,high),front(left,high)],
            tones[j+3],[0,0,sign*(j===2?.156:.097)],.035);
        }
      }
    }
  },0x48493f);

  const rows=[];
  function place(group,colliders){
    const {x,z}=group.position, yaw=group.rotation.y;
    rows.push([x,0,z,yaw]);
    const c=Math.cos(yaw),s=Math.sin(yaw);
    // A ship or a flying player can pass below the crown. Cap the
    // shoulders too, using the same sample points as the stone lining.
    for(const dir of sides){
      let start=0;
      for(const i of [12,9,7,5,3,2,1,0]){
        const [u,y]=course(stones-i), mid=(u+start)*.5*dir;
        colliders.push({type:'obb',tag:'panmen-arch',cx:x+c*mid,cz:z-s*mid,
          // insideCollider uses strict inequalities. Slightly overlap
          // adjacent samples so a ray on the centre line still hits.
          cos:c,sin:s,hx:(u-start)*.5+.004,hz:faceDepth(y)+.14,minY:y-.027,maxY:crown+.018});
        start=u;
      }
    }
  }
  function finish(root){
    const m=copies(root,'panmen-cut-stone',ring,paintedStone(),rows);
    m.userData.streetDetail=true;
    return m;
  }
  return {half,wing,depth:depth*2,extent,crown,shell,place,finish};
}
