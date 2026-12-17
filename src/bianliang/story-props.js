import * as THREE from 'three/webgpu';
import { architecturalMesh } from './ward-mesh.js';
import { BATON,HEAD } from './story-beat.js';

export function handProps(){
  const m=architecturalMesh(),f=architecturalMesh();
  const beam=new THREE.CylinderGeometry(1,1,1,10);
  m.part(beam,0x975028,0,0,(BATON-.106)*.5,.016,BATON+.106,.016,Math.PI/2);
  m.part(beam,0x491e16,0,0,-.023,.018,.173,.018,Math.PI/2);
  for(const z of [-.102,.064,.279])m.part(beam,0xd39f52,0,0,z,.019,.014,.019,Math.PI/2);
  m.part(new THREE.SphereGeometry(HEAD,10,8),0xd4a159,0,0,BATON);
  // The bamboo ribs and the two-colour binding follow the same folds.
  // The pivot at local zero is also the point solved in the palm.
  const pos=[],colors=[],index=[],tint=new THREE.Color();
  const stations=[.113,.161,.271,.292,.314,.32];
  for(let k=0;k<=24;k++){
    const a=(k-12)*.097;
    const rib=[Math.sin(a),k%2?.046:-.026,Math.cos(a)];
    if(!(k%2))f.strut([0,0,0],rib.map(v=>v*.309),.006,.006,0x825129);
    for(let row=0;row<stations.length;row++){
      const p=pos.length/3,r=stations[row];
      pos.push(r*rib[0],r*rib[1],r*rib[2]);
      const dye=row===0||row===4?0xb68644:row>3?0x4e3124:row===1?0x4e6d61:0xe8d0a0;
      tint.setHex(dye).multiplyScalar(k%2?1.137:.857);
      colors.push(tint.r,tint.g,tint.b);
      if(k&&row)index.push(p-7,p-6,p-1,p-1,p-6,p);
    }
  }
  f.part(beam,0x693e1e,0,0,.024,.016,.226,.014,Math.PI/2);
  f.part(beam,0xdba944,0,0,-.075,.02,.014,.02,Math.PI/2);
  const fan=f.finish();
  const start=fan.attributes.position.count;
  for(const [name,attr] of [['position',pos],['color',colors],['uv',Array(pos.length/3).fill([0,-1]).flat()]])
    fan.setAttribute(name,new THREE.Float32BufferAttribute([...fan.attributes[name].array,...attr],fan.attributes[name].itemSize));
  fan.setIndex([...fan.index.array,...index.map(i=>i+start)]);
  fan.deleteAttribute('normal');
  fan.computeVertexNormals();
  fan.computeBoundingBox();
  fan.computeBoundingSphere();
  const silk=architecturalMesh();
  silk.part(beam,0x977146,0,0,.018,.011,.257,.01,Math.PI/2);
  silk.part(new THREE.CylinderGeometry(.119,.119,.005,38),0xebd9ab,0,0,.227);
  silk.part(new THREE.TorusGeometry(.121,.005,5,38),0x88532e,0,0,.227,1,1,1,Math.PI/2);
  const petal=new THREE.SphereGeometry(1,9,5);
  for(const s of [-1,1]){
    silk.strut([0,s*.004,.124],[.052,s*.004,.262],.004,.003,0x366358);
    for(const a of [-1,1]){
      silk.part(petal,0x558573,.01+a*.018,s*.004,.19,.032,.001,.016,0,.43*a);
      silk.part(petal,0xb85046,.035+a*.015,s*.004,.253,.021,.001,.016,0,.86*a);
    }
    silk.part(petal,0xc67066,.036,s*.005,.247,.022,.002,.024);
  }
  return {baton:m.finish(),fan,silk:silk.finish()};
}
