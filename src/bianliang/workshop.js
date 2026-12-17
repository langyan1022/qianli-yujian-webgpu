import {joinery} from '../world/landmark-joinery.js';

// Multiple addresses share one pair of meshes per architectural form.
// The joins, posts, openings, collision and lamps come from the full
// version. Ornament instances are placed in each house's own frame.
export function buildingSeries(kit){
  const templates=new Map();
  function parts(key,create){
    if(!templates.has(key)){
      const fittings=[];
      const record={
        face:(...a)=>fittings.push(['face',a]),
        add:(...a)=>fittings.push(['add',a]),
      };
      const full=create(true,record);
      const simple=create(false,{face(){},add(){}}).geometry;
      full.geometry.boundingBox.union(simple.boundingBox);
      templates.set(key,{full,simple,fittings});
    }
    return templates.get(key);
  }
  return function build({x,y,z},yaw,name,key,create,label,range=127){
    const {full,simple,fittings}=parts(name+'-'+key,create);
    const radius=full.geometry.boundingSphere.radius+.351;
    return kit.landmark(x,y,z,yaw,radius,name,detail=>{
      for(const [kind,args] of fittings)detail[kind](...args);
      function bind(root,material){
        const animate=full.bind?.(root,material);
        let close=true;
        return (eye,night,hour)=>{
          const d=(eye.x-x)**2+(eye.z-z)**2+((eye.y??4)-y)**2;
          close=d<(range+radius+(close?11:0))**2;
          root.geometry=close?full.geometry:simple;
          animate?.(eye,night,hour);
        };
      }
      return {geometry:full.geometry,site:full.site,plan:{...full.plan,label:label??full.plan?.label},bind};
    });
  };
}

// Bake ornaments and colliders once. The simplified shell has the same
// footprint as the detailed frame, so a change in distance cannot move
// any support, contact surface, door or lamp.
export function workshop(kit,name,{x,y,z},yaw,create,range=98){
  const far=joinery(false);
  create(far,{add(){},face(){}});
  const shell=far.finish();
  return kit.landmark(x,y,z,yaw,shell.boundingSphere.radius+.889,name,detail=>{
    const m=joinery(true),plan=create(m,detail),geometry=m.finish();
    geometry.boundingBox.union(shell.boundingBox);
    return {geometry,site:m.site,plan,bind(entry){
      const reach=range+geometry.boundingSphere.radius;
      let near=true;
      return cam=>{
        near=(cam.x-x)**2+(cam.z-z)**2+((cam.y??4)-y)**2<(reach+(near?9:0))**2;
        entry.geometry=near?geometry:shell;
        for(const child of entry.children)if(child.userData.roomPiece)child.visible=near;
      };
    }};
  });
}
