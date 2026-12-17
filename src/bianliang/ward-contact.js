import * as THREE from 'three/webgpu';

// Low-frequency contact stays under a mortar joint, a stool or a vat
// when the sun has set. Vertex alpha avoids a texture and a full-screen
// AO pass. Use the exact same transforms as the paving and floor plan.
export function contactMaterial(){
  const mat=new THREE.MeshBasicMaterial({
    vertexColors:true,transparent:true,depthWrite:false,side:THREE.FrontSide,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,
  });
  mat.name='ward-floor-contact';
  return mat;
}

export function wardContacts(plan){
  const pos=[],colors=[],idx=[];
  function mark(x,z,w,d,yaw,blur,alpha,round=false,y=.287){
    const c=Math.cos(yaw),s=Math.sin(yaw),n=round?20:12;
    function vertex(u,v,a){
      pos.push(x+u*c+v*s,y,z-u*s+v*c);
      colors.push(.014,.009,.006,a);
    }
    const start=pos.length/3;
    vertex(0,0,alpha);
    let band=0;
    for(const [f,gain] of [[-.24,1],[.15,.538],[.479,.168],[1,0]]){
      const offset=pos.length/3;
      const dx=Math.max(.014,w*.5+f*blur),dz=Math.max(.014,d*.5+f*blur);
      for(let i=0;i<n;i++){
        const a=i*Math.PI*2/n;
        let u=Math.sin(a),v=Math.cos(a);
        if(!round){
          const l=1/Math.max(Math.abs(u),Math.abs(v));
          u*=l;v*=l;
        }
        vertex(dx*u,dz*v,alpha*gain);
        const j=offset+i,k=offset+(i+1)%n;
        if(!band)idx.push(start,j,k);
        else idx.push(j-n,j,k,j-n,k,k-n);
      }
      band++;
    }
  }
  for(const [x,z,w,d,top,type,turn=0] of plan){
    if(type==='goods'||type==='box'){
      mark(x,z,w,d,turn,.086,.672,type==='goods',top+.003);
      continue;
    }
    if(type==='house')mark(x,z,w+.076,d+.076,turn,.817,.383);
    else if(type==='tree')mark(x,z,w,d,turn,.832,.442,true);
    else if(type==='well'||type==='seat'||type==='straw')mark(x,z,w*.934,d*.934,turn,.446,.592,true);
    else if(type==='table')mark(x,z,w*.747,d*.747,turn,.746,.62,true);
    else if(type==='wash'){
      for(const u of [-2.1,2.1])mark(x+u*Math.cos(turn),z-u*Math.sin(turn),.23,.23,turn,.314,.534,true);
    }else if(type==='post'||type==='hinge')mark(x,z,w,d,turn,.39,.475,true);
    else if(type==='wall')mark(x,z,w,d,turn,.56,.378);
    else mark(x,z,w,d,turn,.422,.462);
  }
  if(!idx.length)return null;
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,4));
  geo.setIndex(idx);
  geo.computeBoundingSphere();
  return geo;
}
