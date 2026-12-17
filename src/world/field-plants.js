import * as THREE from 'three/webgpu';

// Eight Blender cutouts share the same proportion and lighting. Bend each
// stem in depth, and stagger the plants to avoid looking down a flat plane.
export function tillers(kind) {
  const greens=kind==='greens',wheat=kind==='wheat';
  const p=[],uv=[],rgb=[],ix=[];
  for(let j=0;j<3;j++){
    const tile=wheat?(j===1?1:0):greens?3:2;
    const col=tile*.25,row=(j%2)*.5;
    const k=p.length/3;
    const a=j*1.0472+.22;
    const dx=Math.cos(a),dz=Math.sin(a);
    const w=greens?.676:wheat?.967:1.027;
    const raise=j===1?.973:j===2?.916:1.04;
    for(const t of [0,.45,1]){
      const v=t*raise;
      const h=(greens?.795:1)*v;
      const bend=(t*t-.38*t)*.121*(j===1?-1:1);
      const c=.53+t*.62;
      for(const side of [-1,1]){
        const x=side*w*(.349+.157*t);
        p.push(dx*x-dz*bend,h,dz*x+dx*bend);
        rgb.push(c,c*.98,c*.975);
        uv.push(col+(side<0?.002:.248), row+.022+.474*t);
      }
    }
    for(const i of [k,k+2])ix.push(i,i+1,i+2,i+2,i+1,i+3);
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geo.setIndex(ix);
  geo.computeVertexNormals();
  return geo;
}

export function closeStalks(kind) {
  const p=[],rgb=[],ix=[],color=new THREE.Color();
  function vertex(x,y,z,tint,strength=1) {
    color.setHex(tint).multiplyScalar(strength);
    p.push(x,y,z);
    rgb.push(color.r,color.g,color.b);
  }
  function leaf(x,y,z,heading,width,height,spread,drop,c){
    const k=p.length/3,dx=Math.cos(heading),dz=Math.sin(heading);
    for(const t of [0,.49,1]){
      const radius=spread*t;
      const w=width*(t===.49?1:.118);
      for(const side of [-1,1]){
        vertex(x+dx*radius+dz*side*w,y+height*t-drop*t*t,
          z+dz*radius-dx*side*w,c,.67+t*.58);
      }
    }
    for(const i of [k,k+2])ix.push(i,i+1,i+2,i+2,i+1,i+3);
  }
  function stalk(x,z,heading,h,canola){
    const dx=Math.cos(heading),dz=Math.sin(heading);
    const lean=.088,top=.76*h;
    const k=p.length/3;
    for(const t of [0,1]){
      for(let i=0;i<3;i++){
        const a=i*Math.PI*2/3;
        vertex(x+dx*t*lean+Math.cos(a)*.0063,top*t,z+dz*t*lean+Math.sin(a)*.0063,
          canola?0x759233:0xb29d4f,.61+t*.53);
      }
    }
    for(let i=0;i<3;i++){
      const a=k+i,b=k+(i+1)%3;
      ix.push(a,a+3,b,b,a+3,b+3);
    }
    for(const t of [.33,.55,.76]){
      leaf(x+dx*t*lean,t*top,z+dz*t*lean,heading+22*t,canola?.042:.014,.21,.154,.174,
        canola?0x749133:0xb3ac63);
    }
    x+=dx*lean;z+=dz*lean;
    if(canola){
      for(let j=0;j<9;j++){
        const a=j*2.4,r=.016+.064*(j/8),b=p.length/3;
        const u=x+r*Math.cos(a),v=z+r*Math.sin(a),y=top-.51*r;
        vertex(x,top-.051,z,0x779333);
        vertex(u-.018,y,v-.012,0xe6a823);
        vertex(u+.013,y-.002,v-.022,0xffdd38);
        vertex(u+.024,y+.01,v+.006,0xffdb4c);
        vertex(u-.014,y+.002,v+.019,0xffe267);
        ix.push(b,b+1,b+2,b+1,b+4,b+2,b+2,b+4,b+3);
      }
    }else{
      const b=p.length/3;
      for(const t of [0,.23,.68,1]){
        const w=t===0||t===1?.006:.0177;
        for(let i=0;i<4;i++){
          const a=heading+i*Math.PI*.5;
          vertex(x+dx*t*.037+w*Math.cos(a),top+.152*t,z+dz*t*.037+w*Math.sin(a),
            t<.5?0xc69c49:0xe3c876,1+(i%2)*.17);
        }
      }
      for(let r=0;r<3;r++)for(let j=0;j<4;j++){
        const a=b+4*r+j,c=b+4*r+(j+1)%4;
        ix.push(a,a+4,c,c,a+4,c+4);
      }
      for(let j=0;j<4;j++){
        const i=p.length/3;
        vertex(x+dx*.062+.021*Math.cos(2*j),top+.211,z+dz*.063+.024*Math.sin(2*j),0xf4d77c);
        ix.push(b+8+j,b+12+j,i);
      }
    }
  }
  if(kind==='greens'){
    for(let i=0;i<13;i++){
      const r=i/13;
      leaf(0,.045,0,i*2.4,.061+.026*r,.34,.126+r*.21,.06+r*.28,i%2?0x6e9e56:0x84a345);
    }
  }else for(let j=0;j<3;j++){
    const a=j*2.399;
    stalk(Math.cos(a)*.127,Math.sin(a)*.127,a,.933+.155*Math.sin(a+.821),kind==='rape');
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
  geo.setIndex(ix);
  geo.computeVertexNormals();
  return geo;
}
