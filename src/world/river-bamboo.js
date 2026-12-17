import * as THREE from 'three/webgpu';

// A unit culm is scaled to 4–8 m in the grove. Internodes shorten at
// both ends. Paired branchlets emerge from the ridges, not from mid-air.
export function riverBamboo(young=false) {
  const positions=[], colors=[], faces=[];
  const green = hex=>new THREE.Color(hex);
  const dark=green(0x446247), straw=green(0xb6b282), wood=green(0x71834f);
  const leaf=green(0x315937), light=green(0x96af62);
  function vertex(p,color,shade=1) {
    positions.push(p.x,p.y,p.z);
    colors.push(color.r*shade,color.g*shade,color.b*shade);
    return positions.length/3-1;
  }
  const node=(t)=>new THREE.Vector3(.075*t*t-.012*t,t,-.042*t*t*t);
  const radius=t=>(young ? .0124:.0094)*(1-.74*Math.max(0,t)**1.43);
  function ring(t,r,color,last) {
    const base=positions.length/3;
    for(let j=0;j<6;j++) {
      const a=j*Math.PI/3;
      const p=node(t);
      p.x+=r*Math.cos(a);p.z+=r*Math.sin(a);
      vertex(p,color,.92+.125*Math.sin(a+.8));
      if(last!==null) {
        const k=(j+1)%6;
        faces.push(last+j,base+j,last+k,base+j,base+k,last+k);
      }
    }
    return base;
  }
  let row=ring(-.016,radius(0),dark,null);
  for(const y of [.09,.196,.322,.45,.571,.681,.782,.87,.934,.982,1.014]) {
    const r=radius(y), col=dark.clone().lerp(wood,.4+.5*y);
    row=ring(y-.004,r,col,row);
    row=ring(y,1.19*r,straw,row);
    row=ring(y+.002,.98*r,dark,row);
  }

  const direction=a=>new THREE.Vector3(Math.cos(a),0,Math.sin(a));
  const nodes=young?[.322,.45,.571,.681,.782,.87,.934,.982]:[.45,.571,.681,.782,.87,.934,.982];
  for (let i=0;i<nodes.length;i++) {
    const t=nodes[i], origin=node(t);
    for(let j=0;j<2;j++) {
      const a=i*2.39996+j*2.66+.12*Math.sin(i*91);
      const d=direction(a), w=direction(a+Math.PI*.5);
      const reach=(.093+Math.sin(t*Math.PI)*.102)*(j ? .82 : 1);
      const rise=.044+.035*(t-.6);
      let x=vertex(origin.clone().addScaledVector(w,-.002),wood);
      let y=vertex(origin.clone().addScaledVector(w,.002),wood);
      for(let k=1;k<=4;k++) {
        const q=k*.25;
        const p=origin.clone().addScaledVector(d,reach*q);
        p.y+=q*(rise+.047*(1-q));
        const u=vertex(p.clone().addScaledVector(w,-.0013),wood);
        const v=vertex(p.clone().addScaledVector(w,.0013),wood);
        faces.push(x,y,u,y,v,u);x=u;y=v;
        if(k===1)continue;
        for(const side of [-1,1]) {
          const ang=a+side*(1.29-.24*k)+.16*Math.cos(i*21+k);
          const len=(.054+.014*Math.sin(i*3+k+side))*(young?1.17:1);
          const wid=.057*len;
          const along=direction(ang).multiplyScalar(len), across=direction(ang+Math.PI/2).multiplyScalar(wid);
          across.y=wid*.71*Math.sin(i+side*k);
          const spine=p.clone().addScaledVector(along,.42);
          const end=p.clone().add(along);
          spine.y+=.005+.004*Math.sin(k+side*i);
          end.y-=len*(.18+.42*Math.sin(i+k+side)**2);
          const color=leaf.clone().lerp(light,.12+.26*t+.16*Math.sin(i+k+side));
          const b=vertex(p,color,.63);
          vertex(spine.clone().sub(across),color,.93);
          spine.y+=.0024;vertex(spine,color,1.15);spine.y-=.0024;
          vertex(spine.add(across),color,1.06);
          vertex(end,color,1.26);
          faces.push(b,b+1,b+2,b,b+2,b+3,b+1,b+4,b+2,b+2,b+4,b+3);
        }
      }
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geo.setAttribute('uv',new THREE.BufferAttribute(new Float32Array(positions.length/3*2),2));
  geo.setIndex(faces);
  geo.computeVertexNormals();
  return geo;
}
