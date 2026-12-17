import * as T from 'three/webgpu';

function inscription(word,base,edge,ink){
  if(typeof document==='undefined')return null;
  const sheet=document.createElement('canvas');
  sheet.width=256;
  sheet.height=512;
  const c=sheet.getContext('2d');
  c.fillStyle=base;
  c.fillRect(0,0,256,512);
  c.strokeStyle=edge;
  c.lineWidth=17;
  c.strokeRect(8,10,240,492);
  c.lineWidth=3;
  c.strokeRect(26,29,204,454);
  c.lineWidth=1.8;
  for(const y of [61,441]){
    c.beginPath();
    for(let i=0;i<197;i++){
      const theta=Math.PI*i/32;
      c.lineTo(30+i,y+7*Math.sin(2*theta)+5*Math.cos(theta));
    }
    c.stroke();
  }
  c.textAlign='center';
  c.textBaseline='middle';
  c.fillStyle=ink;
  c.font='bold 177px "Ma Shan Zheng","STKaiti","KaiTi","FangSong",serif';
  c.fillText(word,128,252,186);
  for(let i=0;i<512;i++){
    c.fillStyle=i%3?'rgba(64,37,16,.051)':'rgba(255,220,157,.137)';
    c.fillRect(0,i,256,1);
    if(i%2)c.fillRect(i>>1,0,1,512);
  }
  const t=new T.CanvasTexture(sheet);
  t.colorSpace=T.SRGBColorSpace;
  t.anisotropy=4;
  return t;
}

// Two faces share the same irregular hem, each inked from the reading
// side. Hinge at the top seam so the corners stay on the wooden arm.
function hangingCloth(){
  const xyz=[],uv=[],indices=[];
  const w=10,h=14;
  for(const side of [1,-1]){
    const offset=xyz.length/3;
    for(let j=0;j<=h;j++)for(let i=0;i<=w;i++){
      const a=i/w,b=j/h;
      const fold=Math.sin(11*a+3.6*b)+.641*Math.cos(17*a-4.871*b);
      xyz.push(a-.5,-b+.009*b*Math.sin(7*a)+.023*b*b*(a-.5),
        side*.0012+b*.039*fold+.067*b*b);
      uv.push(side>0?a:1-a,1-b);
      if(!i||!j)continue;
      const k=offset+(w+1)*j+i;
      if(side>0)indices.push(k-w-2,k-1,k,k,k-w-1,k-w-2);
      else indices.push(k-w-2,k,k-1,k,k-w-2,k-w-1);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setIndex(indices);
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

export function waymarks(root){
  const g=hangingCloth();
  const fabric=(...args)=>new T.MeshStandardMaterial({map:inscription(...args),roughness:.939});
  const ferry=fabric('津','#dfd5ad','#31574f','#1f3f3e');
  const relay=fabric('驛','#dfbf83','#803825','#47251b');
  const flags=[];
  function hang(x,y,z,yaw,phase,post=false){
    const mesh=new T.Mesh(g,post?relay:ferry);
    mesh.name=post?'courier-waymark':'ferry-waymark';
    mesh.scale.set(post?.951:.86,post?1.77:1.535,1);
    mesh.position.set(x,y,z);
    mesh.rotation.order='YXZ';
    mesh.rotation.y=yaw-Math.PI/2;
    mesh.receiveShadow=true;
    root.add(mesh);
    flags.push({mesh,phase});
  }
  function update(time,eye,wind){
    const speed=.047+Math.min(.21,wind*.496);
    for(const {mesh,phase} of flags){
      mesh.visible=!eye||(mesh.position.x-eye.x)**2+(mesh.position.z-eye.z)**2<299**2;
      if(mesh.visible)mesh.rotation.x=speed*(Math.sin(time*2.017+phase)*.716+.173*Math.cos(time*3.386+phase));
    }
  }
  return {hang,update,flags};
}
