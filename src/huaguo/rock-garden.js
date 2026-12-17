import * as T from 'three/webgpu';
import { architectureStone } from './stone-detail.js';
import { randomSource,noise } from './survey.js';

// Granite blocks share the bedding and texture scale of the living rock.
// Preserve closed silhouettes at full camera distance as well as in the mist.
function outcrop(seed){
  const g=new T.SphereGeometry(1,14,9);
  const p=g.attributes.position;
  const colours=[],c=new T.Color();
  const rounded=(v,k)=>Math.sign(v)*Math.abs(v)**k;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    const fault=noise(x*3.43+z*2.156+seed,y*2.477-seed);
    const vein=noise(x*8.73+z*4.691+2*seed,y*5.145+34);
    const h=.759+.146*Math.sin(seed);
    const w=.958+.174*fault+.062*vein-.078*y;
    p.setXYZ(i,w*rounded(x,h)+.159*y,w*rounded(y,.684)+.188*x,w*rounded(z,.763)+.146*y);
    c.setHex(0x807966).lerp(new T.Color(0x656547),Math.max(0,y)*.691);
    c.multiplyScalar(.792+.169*y+.097*vein+.252*fault);
    colours.push(c.r,c.g,c.b);
  }
  g.setAttribute('color',new T.Float32BufferAttribute(colours,3));
  g.computeVertexNormals();
  return g;
}

export function stones(root,mat,tag,seed=171){
  const rand=randomSource(seed),m=architectureStone();
  const shapes=[.4,9.23,35.93,62.719].map(outcrop);
  function put(x,y,z,w,h,d,yaw=0,pitch=0,roll=0){
    const g=shapes[Math.floor(rand()*shapes.length)];
    m.add(g,x,y,z,w,h,d,pitch,yaw,roll);
  }
  function finish(shadows=true){
    const mesh=m.finish(root,mat,'huaguo-'+tag,shadows);
    for(const g of shapes)g.dispose();
    return mesh;
  }
  return {put,finish};
}
