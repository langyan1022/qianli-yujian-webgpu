import * as T from 'three/webgpu';
import { abs,attribute,cos,max,mix,positionLocal,sin,texture,uniform,uv,vec3 } from 'three/tsl';
import { grounds,imperialBrocade,silk } from './imperial-brocade.js';

export const gilt=0xffcf72,bronze=0xb87335,lacquer=0x831a15,red=0xb42418,teal=0x126765,cream=0xf9d490;
const tau=2*Math.PI;

// All trims and silk share a draw per bearer. Signed bend is zero at the
// mount, positive across a flag and negative down the drop of a tassel.
export function loom(){
  const clock=uniform(0),stride=uniform(1),atlas=imperialBrocade();
  const mat=new T.MeshStandardNodeMaterial({side:T.DoubleSide});
  mat.name='court-woven-silk-and-gilt';
  const p=positionLocal,a=attribute('brocade','vec3');
  const tail=max(0,a.x),drop=max(0,a.x.negate());
  const phase=clock.mul(2.47).add(a.y);
  const wave=sin(phase.sub(tail.mul(6.52)).add(p.y.mul(1.69))).mul(.132)
    .add(sin(phase.mul(1.67).sub(tail.mul(9.32))).mul(.054));
  const fall=phase.mul(.742).add(drop.mul(.895));
  const dx=wave.mul(tail).add(sin(fall).mul(drop).mul(.058));
  const dy=cos(phase.mul(.823).sub(tail.mul(5.46))).mul(tail).mul(.057);
  const dz=sin(fall.mul(1.369)).mul(.057).add(.087).mul(drop).negate()
    .add(wave.mul(abs(tail)).mul(.16));
  mat.positionNode=p.add(vec3(dx,dy,dz).mul(stride));
  const tint=attribute('color','vec3');
  const dye=atlas?texture(atlas,uv()).rgb:vec3(1);
  mat.colorNode=tint.mul(dye);
  mat.metalnessNode=mix(.036,.787,a.z);
  mat.roughnessNode=mix(.653,.291,a.z);
  return {
    piece:(parent,name,phase,cast=false)=>weave(parent,name,phase,cast,mat,atlas),
    advance(time,moving){clock.value=time;stride.value=moving?1:.718;},
  };
}

function weave(parent,name,phase,cast,material,atlas){
  const xyz=[],colours=[],coords=[],motion=[],triangles=[];
  const colour=new T.Color(),base=new T.Color();
  // Each sample supplies metres, tint, response to wind, and metal fraction.
  function sheet(cols,rows,tile,sample){
    const patch=Math.min(tile,silk.plain);
    const tileX=patch%4,tileY=Math.floor(patch/4);
    base.setHex(atlas?0xffffff:grounds[patch]);
    for(let j=0;j<=rows;j++){
      for(let i=0;i<=cols;i++){
        const u=i/cols,v=j/rows;
        const [x,y,z,c=0xffffff,bend=0,metal=0]=sample(u,v);
        const a=xyz.length/3;
        xyz.push(x,y,z);
        colour.setHex(c).multiply(base);
        colours.push(colour.r,colour.g,colour.b);
        let s=.013+u*.974,t=.013+v*.974;
        if(tile===silk.plain){
          s=.75;t=.75;
        }else if(tile===silk.weave){
          s=.023+.392*u;t=.023+.954*v;
        }else if(tile===silk.roundFan){
          s=(376+104*v*Math.cos(u*tau))/512;
          t=(128-104*v*Math.sin(u*tau))/512;
        }
        coords.push((tileX+s)*.25,1-(tileY+t)*.25);
        motion.push(bend,phase,metal);
        if(i<cols&&j<rows)triangles.push(a,a+1,a+cols+1,a+1,a+cols+2,a+cols+1);
      }
    }
  }

  // Circumferential rings follow the same axis even on bent handles.
  function rod(from,to,r,tint,r2=r,metal=.64,segments=8,bend=0,endBend=bend){
    const start=new T.Vector3(...from),d=new T.Vector3(...to).sub(start);
    const up=Math.abs(d.y)<d.length()*.91?new T.Vector3(0,1,0):new T.Vector3(1,0,0);
    const e=up.cross(d).normalize(),f=new T.Vector3().crossVectors(d,e).normalize();
    const q=new T.Vector3();
    sheet(segments,1,silk.plain,(u,t)=>{
      const w=r+(r2-r)*t;
      q.copy(start).addScaledVector(d,t).addScaledVector(e,w*Math.cos(tau*u)).addScaledVector(f,w*Math.sin(tau*u));
      return [q.x,q.y,q.z,tint,bend+(endBend-bend)*t,metal];
    });
  }

  function turned(x,y,z,profile,segments=10,metal=.84){
    sheet(segments,profile.length-1,silk.plain,(u,t)=>{
      const [h,r,c,bend]=profile[Math.round((profile.length-1)*t)];
      return [x+r*Math.sin(u*tau),y+h,z+r*Math.cos(u*tau),c,bend,metal];
    });
  }

  function tassel(x,y,z,h,colour=red,weight=1){
    const m=-h*weight;
    turned(x,y,z,[
      [0,.011,gilt,0],[-h*.244,.009,bronze,m*.09],[-h*.29,.039,cream,m*.141],
      [-h*.394,.043,gilt,m*.193],[-h*.44,.024,bronze,m*.24],
      [-h*.497,.054,colour,m*.263],[-h*.83,.046,colour,m*.71],[-h,.069,colour,m],[-h,.001,colour,m],
    ],7,.188);
    for(let i=0;i<3;i++){
      const a=i*tau/3;
      rod([x+.04*Math.sin(a),y-.52*h,z+.04*Math.cos(a)],
        [x+.077*Math.sin(a),y-h*(.953+.038*i),z+.077*Math.cos(a)],.009,i===1?gilt:colour,.006,.33,4,m*.301,m);
    }
  }

  function finish(){
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
    geo.setAttribute('color',new T.Float32BufferAttribute(colours,3));
    geo.setAttribute('uv',new T.Float32BufferAttribute(coords,2));
    geo.setAttribute('brocade',new T.Float32BufferAttribute(motion,3));
    geo.setIndex(triangles);
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    geo.boundingSphere.radius+=.346;
    const mesh=new T.Mesh(geo,material);
    mesh.name=name;
    mesh.receiveShadow=true;
    mesh.castShadow=cast;
    parent.add(mesh);
    return mesh;
  }
  return {sheet,rod,turned,tassel,finish};
}
