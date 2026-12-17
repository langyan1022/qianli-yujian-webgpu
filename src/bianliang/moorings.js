import * as T from 'three/webgpu';
import {dock} from './western-lakes.js';
import {skiffSection} from '../boat.js';

const ropeMaterial=new T.MeshStandardMaterial({color:0x93704b,roughness:.88});
const holdfastMaterial=new T.MeshStandardMaterial({color:0x523529,roughness:.638,metalness:.161});
const peg=new T.CylinderGeometry(.043,.051,.161,9);
const cap=new T.CylinderGeometry(.064,.065,.035,10);
const hitch=new T.TorusGeometry(.063,.013,6,12).rotateX(Math.PI*.5);
const points=11;

function tether(group,start,end,s){
  const path=new T.LineCurve3(start,end);
  const geo=new T.TubeGeometry(path,points,.019/s,6,false);
  const p=geo.attributes.position;
  const original=p.array.slice();
  const tip=end.clone();
  const mesh=new T.Mesh(geo,ropeMaterial);
  mesh.name='boat-mooring';
  mesh.frustumCulled=false;
  mesh.receiveShadow=true;
  group.add(mesh);
  p.setUsage(T.DynamicDrawUsage);
  return inverse=>{
    // Keep the free bend below the straight chord. At the bollard
    // counter-transform both the bob and the heel of the boat.
    tip.copy(end).applyMatrix4(inverse).sub(end);
    for(let i=0,k=0;i<=points;i++){
      const t=i/points;
      const x=tip.x*t,y=tip.y*t-.36*t*(1-t)/s,z=tip.z*t;
      for(let j=0;j<7;j++,k+=3){
        p.array[k]=original[k]+x;
        p.array[k+1]=original[k+1]+y;
        p.array[k+2]=original[k+2]+z;
      }
    }
    p.needsUpdate=true;
  };
}

export function moor(group,side){
  const s=group.scale.x;
  const chains=[];
  for(const [z,q] of [[3.49,-3.361],[-2.931,2.817]]){
    const [x,y]=skiffSection((q+4.05)/7.3,-side*Math.PI*.5);
    const at=new T.Vector3(x,y+.081,q);
    const end=new T.Vector3(-side*(1.23+.268/s),(dock.y+.536-.162)/s,-z);
    for(const [g,h] of [[peg,0],[cap,.083],[hitch,0],[hitch,.024]]){
      const m=new T.Mesh(g,g===hitch?ropeMaterial:holdfastMaterial);
      m.position.copy(at);
      m.position.y+=h;
      group.add(m);
    }
    chains.push(tether(group,at,end,s));
  }
  const inverse=new T.Matrix4(),inverseTurn=new T.Matrix4();
  return ()=>{
    // Ships face south, sharing a fixed half turn about the vertical.
    inverse.makeTranslation(0,(.162-group.position.y)/s,0);
    inverse.premultiply(inverseTurn.makeRotationZ(-group.rotation.z));
    for(const update of chains)update(inverse);
  };
}
