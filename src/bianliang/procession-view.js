import {MathUtils, Plane, Vector3} from 'three/webgpu';

// Opt-in from the menu. Stay in the open aisle between the poles, then
// rise above the guards before joining the normal camera by the roadside.
// Distance along the route keeps the shot in phase on a slow frame.
export function processionView(party,camera){
  const litter=party?.group.getObjectByName('emperor-jade-palanquin');
  if(!litter||!party.state.active)return null;
  const {outingId,z}=party.state;
  const eye=camera.position.clone(),fov=camera.fov;
  const look=camera.getWorldDirection(new Vector3()).multiplyScalar(16).add(eye);
  const target=new Vector3();
  return ()=>{
    const state=party.state;
    const travel=state.z-z;
    if(state.outingId!==outingId||!state.active||state.dir!==1||travel<0||travel>=19)return false;
    const close=MathUtils.smootherstep(travel,0,9.8);
    const arc=MathUtils.smootherstep(travel,6.2,13.6);
    const widen=MathUtils.smootherstep(travel,12.3,16.3);
    const restore=MathUtils.smootherstep(travel,14.6,19);
    // fitBar updates this local matrix before the scene commits its
    // world matrices. Both the viewer and the portrait use that pose.
    camera.position.set(1.25-.68*close-.89*arc,3.04-.123*close,
      8.9-7.31*close+4.73*widen).applyMatrix4(litter.matrix);
    target.set(0,2.11+.61*close-.41*widen,-.295).applyMatrix4(litter.matrix);
    camera.up.set(0,1,0);
    camera.position.lerp(eye,restore);
    camera.position.y+=3.35*Math.sin(Math.PI*restore);
    camera.lookAt(target.lerp(look,restore));
    camera.fov=MathUtils.lerp(42-3*close+7*widen,fov,restore);
    return true;
  };
}

// During a portrait the solid lacquer panel hides much of the avenue.
// Each side is a plane through the eye and one inset edge of the panel.
// Drop only boxes entirely on the far side and inside all four edges.
export function panelShadow(party){
  const litter=party?.group.getObjectByName('emperor-jade-palanquin');
  const panel=litter?.userData.backPanel;
  if(!panel)return;
  const {width,height,y,z}=panel;
  const w=width/2-.04,h=height/2-.04;
  const corners=[new Vector3(),new Vector3(),new Vector3(),new Vector3()];
  const planes=Array.from({length:5},()=>new Plane());
  const middle=new Vector3(),support=new Vector3();
  function update(camera){
    if(!party.state.active||!party.group.visible||!litter.visible||!camera.isPerspectiveCamera)return false;
    const eye=camera.position,m=litter.matrixWorld;
    middle.set(0,y,z).applyMatrix4(m);
    if(eye.distanceToSquared(middle)>121)return false;
    corners[0].set(-w,y-h,z).applyMatrix4(m);
    corners[1].set(w,y-h,z).applyMatrix4(m);
    corners[2].set(w,y+h,z).applyMatrix4(m);
    corners[3].set(-w,y+h,z).applyMatrix4(m);
    const back=planes[4].setFromCoplanarPoints(corners[2],corners[1],corners[0]);
    if(back.distanceToPoint(eye)>-Math.max(.7,camera.near+.2))return false;
    for(let i=0;i<4;i++){
      const plane=planes[i].setFromCoplanarPoints(eye,corners[i],corners[(i+1)%4]);
      if(plane.distanceToPoint(middle)<0)plane.negate();
    }
    return true;
  }
  function blocked({min,max}){
    for(const plane of planes){
      const n=plane.normal;
      support.set(n.x>0?min.x:max.x,n.y>0?min.y:max.y,n.z>0?min.z:max.z);
      if(plane.distanceToPoint(support)<=.1)return false;
    }
    return true;
  }
  return {update,blocked};
}
