import {Box3,Frustum,Matrix4,Quaternion,Vector3} from 'three/webgpu';
import {instanceCells} from '../bianliang/instance-cells.js';
import {districtCells,drawDistrict} from '../world/district-view.js';
import {isle} from './survey.js';

// Use the union of the player's view and the view from below the pool.
// Nearby blossoms and trunks still belong to their own shadow pass.
export function islandView(root,ranges,horizon){
  const plants=[],crags=[];
  const stats={source:0,triangles:0,instances:0,plants:0};
  function grove(mesh,width,margin,reach=Infinity){
    mesh.computeBoundingSphere();
    plants.push({mesh,reach,cells:instanceCells(mesh,width,margin)});
    stats.instances+=mesh.count;
  }
  for(const mesh of horizon.children)grove(mesh,19,3.2);
  for(const {mesh,range} of ranges)grove(mesh,3.5,1.2,range);
  const names=['foothills','ridge','cliff','sea-stacks','island-stones'];
  for(const name of names){
    const m=root.getObjectByName('huaguo-'+name);
    if(!m?.geometry?.index)continue;
    m.updateWorldMatrix(true,false);
    const batch=districtCells(m,16);
    if(!batch)continue;
    stats.source+=batch.count/3;
    crags.push({m,batch});
  }
  const vp=new Matrix4(),view=new Frustum(),mirror=new Box3(),light=new Vector3();
  const eye=new Vector3(Infinity,0,0),heading=new Quaternion(),sunDir=new Vector3();
  let reach,focal,aspect,span;
  function visible(box){
    if(box.distanceToPoint(eye)>reach)return false;
    if(view.intersectsBox(box))return true;
    if(box.max.y<isle.pool-2)return false;
    mirror.copy(box);
    mirror.min.y=2*isle.pool-box.max.y;
    mirror.max.y=2*isle.pool-box.min.y;
    return view.intersectsBox(mirror);
  }
  function update(camera,sun){
    const direction=sun?light.subVectors(sun.position,sun.target.position).normalize():light;
    const width=sun?.shadow?.camera.right;
    const lens=camera.projectionMatrix.elements[5];
    if(eye.distanceToSquared(camera.position)<.26**2&&Math.abs(heading.dot(camera.quaternion))>.999999&&
      focal===lens&&aspect===camera.aspect&&span===width&&sunDir.distanceToSquared(direction)<1e-6)return;
    eye.copy(camera.position);
    heading.copy(camera.quaternion);
    sunDir.copy(direction);
    focal=lens;
    aspect=camera.aspect;
    span=width;
    camera.updateMatrixWorld();
    vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    view.setFromProjectionMatrix(vp,camera.coordinateSystem,camera.reversedDepth);
    stats.plants=stats.triangles=0;
    for(const item of plants){
      reach=item.reach;
      item.cells.select(visible);
      item.mesh.visible=item.mesh.count>0;
      stats.plants+=item.mesh.count;
    }
    // An upright cylinder around the sun direction contains all corners
    // of its shadow square, even when the follow camera trails the rider.
    const radius=sun?Math.SQRT2*span+eye.distanceTo(sun.target.position):0;
    for(const {m,batch} of crags){
      drawDistrict(batch,view.planes,eye,m.castShadow&&sun?sunDir:null,radius);
      // These terrain meshes are leaves. Even when hidden they stay in
      // crags, so a turn restores them without submitting drawIndexed(0).
      m.visible=batch.count>0;
      stats.triangles+=batch.count/3;
    }
  }
  return {update,stats};
}
