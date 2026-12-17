import * as T from 'three/webgpu';
import {centre,beat,radius,sampleCascade} from './ball-cascade.js';
import {hold} from '../world/hand-prop.js';
import {pose} from '../world/citizen-pose.js';
import {stageY,playerLine} from './washe-plan.js';

const {sin,cos,PI}=Math;
// Distance from wrist to the curled fingers on both glove meshes.
// Keep the sphere tangent to the thumb through the LOD change.
const grip=new T.Vector3(0,.085,-.057-radius);
const colors=[0xdc4021,0xe8a32e,0x28ab94,0x588bda,0xf6cfa4,0xb42452];

function rosette(){
  const g=new T.SphereGeometry(radius,32,24);
  const a=g.attributes.position,shade=[];
  for(let j=0;j<a.count;j++){
    const u=Math.atan2(a.getX(j),a.getZ(j)),v=a.getY(j)/radius;
    const cord=Math.abs(v-.174*sin(4*u))<.085;
    const c=cord||Math.abs(v)>.94?1.957:.766+.284*cos(u*4);
    shade.push(c*1.036,c,c*.896);
  }
  g.setAttribute('color',new T.Float32BufferAttribute(shade,3));
  return g;
}

export function passing(root,site){
  const mat=new T.MeshStandardMaterial({vertexColors:true,roughness:.502});
  const mesh=new T.InstancedMesh(rosette(),mat,6);
  mesh.name='washe-six-balls';
  mesh.position.set(site.x,stageY,site.z+playerLine);
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mesh.castShadow=mesh.receiveShadow=true;
  mesh.boundingSphere=new T.Sphere(new T.Vector3(0,1.624,.405),2.188);
  for(const [j,tone] of colors.entries())mesh.setColorAt(j,new T.Color(tone));
  root.add(mesh);
  const matrix=new T.Matrix4(),spin=new T.Euler();
  const points=n=>Array.from({length:n},()=>new T.Vector3());
  const balls=points(6),palms=points(4);
  const roles=centre.map((x,i)=>({x,z:playerLine,role:i?'ball-partner':'ball-player',
    yaw:0,clearance:[[0,.363,.523]]}));

  function update(t,actors,shade){
    sampleCascade(t,balls,palms);
    for(const [j,b] of balls.entries()){
      spin.set((j%2?-1:1)*t*7.19,j*.811+t*3.111,t*3.417+j);
      mesh.setMatrixAt(j,matrix.makeRotationFromEuler(spin).setPosition(b));
      const size=.186+.092*b.y;
      shade?.add(site.x+b.x,stageY,site.z+playerLine+b.z,size,size);
    }
    mesh.instanceMatrix.needsUpdate=true;
    for(const [k,p] of actors.entries()){
      const phase=PI*(t/beat-.322*k),face=k?-1:1;
      const pass=(1+cos(phase*.25-2.947))**4/16;
      pose(p,t,0,0,.034+.022*sin(phase),face*(.155+.263*pass+.138*cos(phase-.531)),
        -.299-.052*sin(phase*2+.27)+.147*pass,0);
      for(let j=0;j<2;j++){
        const target=palms[2*k+j];
        hold(p,j,target.x-centre[k],target.y,target.z,j?-1:1,0,0,null,.063,-.846,grip);
      }
    }
  }
  return {roles,update,balls,palms,grip};
}
