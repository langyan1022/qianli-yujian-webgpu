import * as T from 'three/webgpu';
import {rampartView} from '../world/rampart-view.js';
import {streetActors} from './street-actors.js';
import {cityWalls} from './street-horizon.js';
import {cityFrustum,instanceCells} from './instance-cells.js';
import {distanceDetail} from './distance-detail.js';
import {panelShadow} from './procession-view.js';

// The eye and the four edges of a view determine whether the viewer
// can see out. Through halls have a second opening on the opposite side.
export function templeInteriors(palaces){
  const rooms=[];
  for(const {entry,plan:p} of [...palaces.landmarks,...(palaces.halls??[])]){
    if(!p.sanctum)continue;
    const u=p.w*.5-p.walk,v=p.d*.5-p.walk;
    const box=(x,y0,z0,y1,z1)=>new T.Box3(new T.Vector3(-x,y0,z0),
      new T.Vector3(x,y1,z1)).applyMatrix4(entry.matrix);
    const arch=s=>box(Math.max(p.opening*.591,p.w*.191),p.b-.27,s*v-.599,p.eaves+.15,s*v+.599);
    const extent=box(u-.637,p.b+.21,-v+.637,p.eaves-.845,v-.637);
    rooms.push({extent,front:arch(1),rear:p.through?arch(-1):null,entry,interior:p.room,
      normal:new T.Vector3(0,0,1).transformDirection(entry.matrix)});
  }
  const matrix=new T.Matrix4(),view=new T.Frustum();
  const direction=new T.Vector3();
  function visible(camera,opening,axis,sign){
    if(!view.intersectsBox(opening))return false;
    // The six-plane AABB test alone admits a door behind the eye when
    // opposite edges are close to the sides of a wide frustum.
    if(!camera.isPerspectiveCamera)return true;
    for(let i=0;i<4;i++){
      direction.set(i&1?1:-1,i&2?1:-1,.5).unproject(camera).sub(camera.position);
      if(sign*direction.dot(axis)>=0)return true;
    }
    return false;
  }
  return function inside(camera){
    for(const room of rooms){
      if(!room.extent.containsPoint(camera.position))continue;
      matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
      view.setFromProjectionMatrix(matrix,camera.coordinateSystem,camera.reversedDepth);
      if(visible(camera,room.front,room.normal,1)||room.rear&&visible(camera,room.rear,room.normal,-1))continue;
      return room;
    }
  };
}

const streetProps=/^(?:garden-bed-(?:flowers|peach|bamboo|rock)|washe-(?:tree-seat|tea-table)|panlou-tea|court-peony-patch|palace-tree-wells|palace-(?:green|rock|bamboo|grove)-border)(?:-|$)/;
const surfaceTrim=/^(?:garden-path-|hongqiao-cart-tracks)/;
const stairFlights=/^(?:estate-stairs|panlou-stairs)(?:-|$)/;

// The riverside shops and railings are instanced across both banks. A
// single lamp in view would otherwise submit the entire street. Keep the
// moving boats and their lamps out of these immutable spatial batches.
function waterfrontView(root,sun){
  const bridge=root.getObjectByName('zhouqiao-masonry-and-lights');
  const harbor=root.getObjectByName('zhouqiao-harbor');
  const batches=[];
  function collect(group){
    for(const m of group?.children??[]){
      if(!m.isInstancedMesh||m.count<2)continue;
      if(!/^(?:zhouqiao-|bian-lantern-|wharf-(?:pleated-awnings|stone-stairs|grain|silks|pallets-and-crocks)$)/.test(m.name))continue;
      // The first frame might show just one pier. Bound every row before
      // the first selection, so a turn can never cull the opposite bank.
      if(!m.boundingSphere)m.computeBoundingSphere();
      batches.push({m,group,rows:instanceCells(m,5,.25)});
    }
  }
  collect(bridge);
  collect(bridge?.getObjectByName('zhouqiao-stone-crossing'));
  for(const o of harbor?.children??[])if(o.name.startsWith('quay-'))collect(o);
  const all=()=>true;
  return view=>{
    const shadow=sun?.shadow;
    const redraw=!shadow||shadow.autoUpdate||shadow.needsUpdate;
    for(const {m,group,rows} of batches){
      if(!group.visible||!m.visible)continue;
      rows.select(redraw&&m.castShadow?all:view.visible);
    }
  };
}

// Do not change the simulation, camera, shadows or reflection layer masks.
// Only skip geometry in the primary draw list. Restore all masks before
// the next simulation tick, even after a failed post-processing pass.
export function cityView(world,sun){
  const {root,palaces}=world;
  const inside=templeInteriors(palaces);
  const suites=(palaces.halls??[]).filter(h=>h.inside).map(({entry,plan,inside})=>{
    const point=new T.Vector3(0,plan.b,0).applyMatrix4(entry.matrix);
    const back=new T.Vector3(0,0,1).transformDirection(entry.matrix);
    const members=[];
    inside.traverse(m=>{if(m.isMesh)members.push(m);});
    return {point,back,members,height:plan.wallH,depth:plan.d*.5-plan.walk};
  });
  const offset=new T.Vector3();
  const view=cityFrustum();
  const waterfront=waterfrontView(root,sun);
  const crowd=streetActors(root.getObjectByName('bianliang-living-crowd'),sun);
  const flags=root.getObjectByName('bianliang-wind-banners');
  const banners=flags&&instanceCells(flags,18,3.7);
  const bannerVisible=box=>view.visible(box,false);
  const skyline=cityWalls(world);
  const panel=panelShadow(world.imperialProcession);
  let exterior=false,portrait=false;
  const districtVisible=box=>view.visible(box,false)&&
    !(stats.blocks&&skyline.blocked(box)||exterior&&ramparts.blocked(box)||portrait&&panel.blocked(box));
  // The primary camera is sampled again on every render. Other users
  // of rampartView cache the result across longer camera movements.
  const ramparts=rampartView(world.wallSegRecords??[],1170,{piers:world.gatePiers,drift:.03});
  const staticGroup=root.getObjectByName('bianliang-static-landmarks-and-walls');
  const dynamic=root.getObjectByName('bianliang-dynamic-life');
  const fixed=[],fittings=[],furniture=[];
  // Group a suite once. Only the primary view is filtered. The objects
  // and their individual shadow and mirror masks stay in the scene.
  for(const entry of palaces.group.children){
    if(!/^(?:estate-(?:furniture|tea|silk-bench)|palace-room-|.*-interior$)/.test(entry.name))continue;
    const members=[];
    entry.traverse(m=>{if(m.isMesh)members.push(m);});
    const extent=new T.Box3().setFromObject(entry);
    if(!extent.isEmpty())furniture.push({extent,members});
  }
  const hidden=[],stats={room:'',hidden:0,blocks:0};
  const bounds=new T.Box3();
  function collect(group){
    group.traverse(m=>{
      if(!m.isMesh)return;
      if(m.isInstancedMesh){
        if(group===palaces.group||m.name.includes('lotus'))fittings.push(m);
        return;
      }
      if(!m.geometry.boundingBox)m.geometry.computeBoundingBox();
      const box=m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld);
      if(box.isEmpty())return;
      const range=streetProps.test(m.name)?385:stairFlights.test(m.name)?600:surfaceTrim.test(m.name)?488:
        m.name==='music-court-paving'?m.userData.wardRange?.[1]:0;
      fixed.push({m,box,range});
    });
  }
  root.updateMatrixWorld(true);
  collect(palaces.group);
  collect(staticGroup);
  for(const o of root.children){
    if(/^(capital-gatehouses|garden-paving|bianliang-terrain|bian-river-crossings|music-court-paving|hongqiao-cart-tracks)$/.test(o.name))collect(o);
    else if(o.isMesh&&!o.isInstancedMesh&&/^(palace-lake-|street-canal-|jinshui-canal-)/.test(o.name))collect(o);
  }
  const detail=distanceDetail(fixed,{pack:true,compact:true});
  const reflected=fixed.concat(detail.runs);
  world.riverMirror?.setBounds(reflected);
  world.canalMirror?.setBounds(reflected);
  // The upper level contains the street population, vegetation, canals
  // and terrain. Keep moving characters, the local shadow and light
  // systems and all meshes attached to the player in their own passes.
  function skip(o){
    if(!o.visible||!(o.layers.mask&1))return;
    o.layers.disable(0);
    hidden.push(o);
  }
  function restore(){
    crowd.restore();
    detail.restore();
    for(let i=0;i<hidden.length;i++)hidden[i].layers.enable(0);
    hidden.length=0;
  }
  function court(room){
    bounds.copy(room.extent).expandByScalar(28);
    for(const o of root.children){
      if(o===dynamic||o===palaces.group||o===staticGroup)continue;
      o.traverseVisible(m=>{
        if(m.isMesh&&!m.isSkinnedMesh)skip(m);
      });
    }
    for(const o of fittings){
      if(!o.userData.roomPiece&&!(room.interior&&o.name==='palace-lantern'))skip(o);
    }
    for(const {m,box} of fixed)if(m!==room.entry&&!bounds.intersectsBox(box))skip(m);
  }

  function prepare(camera){
    restore();
    view.update(camera);
    banners?.select(bannerVisible);
    waterfront(view);
    palaces.details?.update(camera.position,view);
    const room=inside(camera);
    stats.room=room?.entry.name??'';
    stats.blocks=stats.behindWalls=0;
    exterior=portrait=false;
    // These rooms have one south door, opaque paper windows and a full
    // ceiling. Never drop the furniture while looking through that door.
    for(const {point,back,members,height,depth} of suites){
      offset.subVectors(camera.position,point);
      const along=offset.dot(back);
      if(offset.y<-.3||along<-depth-.42||offset.y>height&&along<depth-.35){
        for(const mesh of members)skip(mesh);
      }
    }
    const scale=camera.isPerspectiveCamera?camera.projectionMatrix.elements[5]/1.664:Infinity;
    for(const {extent,members} of furniture){
      if(extent.distanceToPoint(camera.position)>Math.max(174,274*scale)){
        for(const m of members)skip(m);
      }
    }
    if(room)court(room);
    else {
      stats.blocks=skyline.update(camera.position);
      // The regular sphere test admits entire streets either side of a
      // narrow view. Keep the water image, near shadows and the skyline.
      const street=camera.position.y<32 && camera.isPerspectiveCamera;
      exterior=street&&ramparts.update(camera.position);
      portrait=panel?.update(camera);
      const focus=Math.max(1,scale);
      for(const {m,box,range} of fixed){
        if(!m.visible||!(m.layers.mask&1))continue;
        if(!view.visible(box)&&box.distanceToPoint(camera.position)>96 ||
          street&&range&&box.distanceToPoint(camera.position)>range*focus ||
          stats.blocks&&skyline.blocked(box)||
          portrait&&panel.blocked(box)&&box.distanceToPoint(camera.position)>306)skip(m);
        else if(exterior&&ramparts.blocked(box)&&box.distanceToPoint(camera.position)>306){
          // Keep the entire river capture and sun footprint. Test against
          // uninterrupted masonry only, never a gate, bridge or sluice.
          stats.behindWalls++;
          skip(m);
        }
      }
    }
    world.wardVisibility?.selectSkyline?.(districtVisible);
    stats.reduced=detail.apply(camera,skip);
    stats.culledInstances=crowd.select(view);
    stats.hidden=hidden.length;
  }
  function attach(scene,primary){
    if(palaces.details)palaces.details.viewDriven=true;
    const before=scene.onBeforeRender,after=scene.onAfterRender;
    scene.onBeforeRender=function(renderer,scene,camera,target){
      before.call(this,renderer,scene,camera,target);
      if(camera===primary)prepare(camera);
    };
    scene.onAfterRender=function(renderer,scene,camera,target){
      if(camera===primary)restore();
      after.call(this,renderer,scene,camera,target);
    };
  }
  // Precompile with the same meshes as the panorama. Leave the camera
  // masks alone here, so the compiler can still find off-axis materials.
  function warmup(camera){
    detail.apply(camera,()=>{},false);
  }
  // Called between frames after all hiddens have been restored. Use the
  // render selector for this neighbourhood, without frustum clipping.
  function surroundings(camera,collect){
    const scale=Math.max(1,camera.projectionMatrix.elements[5]/1.664);
    if(inside(camera))return;
    try {
      detail.apply(camera,skip);
      for(const {m,box,range} of reflected){
        if(!m.visible||!(m.layers.mask&1))continue;
        const d=box.distanceToPoint(camera.position);
        if(d>(range||1430)*scale||stats.blocks&&skyline.blocked(box))continue;
        collect(m,d);
      }
    } finally {
      restore();
    }
  }
  return {prepare,warmup,surroundings,restore,attach,stats,dispose:detail.dispose};
}
