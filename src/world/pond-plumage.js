import * as THREE from 'three/webgpu';
const {PI,sin,cos,min,max,abs}=Math;

// Rings along +Z, in metres. Interpolate the curves of the breast, skull
// and tapered bill independently so a dabbling bird still has a throat.
export function loft(rows,around,paint,steps=3){
  const points=[],indices=[],rgb=[],uv=[];
  const last=rows.length-1,span=last*steps;
  for(let j=0;j<=span;j++){
    const k=min(last-1,Math.floor(j/steps)),f=j/steps-k;
    const sample=n=>{
      const a=rows[max(0,k-1)][n],b=rows[k][n],c=rows[k+1][n],d=rows[min(k+2,last)][n];
      return b+.5*f*((c-a)+f*(2*a-5*b+4*c-d+f*(3*(b-c)+d-a)));
    };
    const z=sample(0),mid=sample(1),w=max(.0003,sample(2)),h=max(.0003,sample(3));
    for(let i=0;i<around;i++){
      const a=PI*2*i/around,u=cos(a),v=sin(a);
      const x=w*u,y=mid+h*v;
      points.push(x,y,z);
      const tone=paint(v,x,y,z,i,j);
      rgb.push(tone.r,tone.g,tone.b);
      uv.push(i/around,j/span);
      if(!j)continue;
      const first=(j-1)*around,p=first+i,q=first+(i+1)%around;
      indices.push(p,q,p+around,q,q+around,p+around);
    }
  }
  const g=new THREE.BufferGeometry();
  g.setIndex(indices);
  g.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.computeVertexNormals();
  return g;
}

export function markings(place){
  function bulge(c,x,y,z,w,h,l,rx=0,ry=0,rz=0,n=12){
    const g=new THREE.SphereGeometry(1,n,8);
    place(g.scale(w,h,l),c,x,y,z,rx,ry,rz);
  }
  function trace(c,r,...points){
    const path=new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p)));
    place(new THREE.TubeGeometry(path,points.length*3,r,6),c,0,0,0);
  }
  return {bulge,trace};
}


// A tiled patch of staggered contour feathers, with shaft, vanes and
// a buff rim. Coordinates are assigned before a part is articulated.
let plumes;
export function featherMap(){
  if(plumes)return plumes;
  const N=384,rgba=new Uint8Array(N*N*4);
  for(let i=0;i<N*N;i++){
    const x=(i%N)/N*8,y=(i/N|0)/N*10;
    const rib=Math.floor(y);
    const u=x+.4*rib+.12*sin(y*PI*.8);
    const s=u-Math.floor(u),t=y-rib;
    const f=(s+.19-Math.sqrt(1-(t-.5)**2*3.45)+2)%1;
    const vein=sin((f+abs(t-.5)*1.42)*61.27);
    const thread=sin(i*1.76841+sin(i*8.416)*8.141);
    const wash=.67+.124*vein+.086*thread+.118*cos((t-.5)*9.67);
    const fade=f<.094?.393:f>.823?.985:wash;
    const ochre=1-.223*max(0,f-.48);
    rgba.set([min(255,fade*255),min(255,fade*248),min(255,fade*ochre*255),255],i*4);
  }
  plumes=new THREE.DataTexture(rgba,N,N);
  plumes.name='mallard-contour-feathers';
  plumes.wrapS=plumes.wrapT=THREE.RepeatWrapping;
  plumes.magFilter=THREE.LinearFilter;
  plumes.minFilter=THREE.LinearMipmapLinearFilter;
  plumes.generateMipmaps=true;
  plumes.anisotropy=4;
  plumes.needsUpdate=true;
  return plumes;
}

export function comb(g,density){
  const {uv,position:p}=g.attributes;
  for(let i=0;i<uv.count;i++){
    const x=abs(p.getX(i)),y=p.getY(i),z=p.getZ(i);
    uv.setXY(i,density*(z+.16*y-.24*x),density*(y-.5*x+.181*z)*1.184);
  }
}
