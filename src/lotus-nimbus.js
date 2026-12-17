import * as T from 'three/webgpu';

// Circular relief with chased lotus petals. Use the same normalized
// pattern on a screen and a masonry reredos, cast into their own batches.
function leaves(n,inner,outer,r,phase=0){
  const vertices=[],indices=[];
  for(let i=0;i<n;i++){
    const a=(i+phase)*2*Math.PI/n;
    const at=(u,t,z)=>{
      const theta=a+u*Math.PI/n;
      const d=r*(inner+t*(outer-inner));
      vertices.push(d*Math.cos(theta),d*Math.sin(theta),z*r);
    };
    const k=vertices.length/3;
    at(0,.392,.044);
    for(const side of [-1,1]){
      if(side<0)at(0,0,0);
      const steps=[[.66,.134],[.91,.361],[.79,.586],[.37,.836]];
      for(const [u,t] of side<0?steps:steps.reverse())at(side*u,t,0);
      if(side<0)at(0,1,.018);
    }
    for(let j=0;j<10;j++)indices.push(k,k+1+j,k+1+(j+1)%10);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(new Float32Array(vertices.length/3*2),2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

export function lotusNimbus(x,y,z,r,emit){
  const layer=(g,colour,t)=>emit(g,[x,y,z+r*t],colour);
  layer(new T.CircleGeometry(.888*r,64),0x704022,.014);
  layer(new T.CircleGeometry(.699*r,56),0x1d4844,.024);
  layer(new T.CircleGeometry(.528*r,48),0xa46126,.035);
  layer(leaves(32,.79,1,r),0xcca75c,.023);
  layer(leaves(24,.51,.817,r,.5),0x638073,.042);
  layer(leaves(24,.535,.741,r),0xc99a49,.056);
  for(const [q,w] of [[.874,.018],[.813,.012],[.519,.024],[.478,.012]]){
    layer(new T.TorusGeometry(q*r,w*r,5,56),0xe0b974,.042);
  }
}
