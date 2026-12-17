import * as T from 'three/webgpu';
import {manuscripts,paperTop} from './manuscript.js';
import {joinery,signs,gum,CLOTH} from '../world/landmark-joinery.js';
import {shelf,desk,lamp,footed,tea} from './court-cabinetry.js';

const {sin,cos}=Math;
const pieces={
  shelf:m=>shelf(m,0,0,0,3.798,1),
  folios:m=>shelf(m,0,0,0,3.798,3),
  crockery:m=>shelf(m,0,0,0,3.798,2,true),
  writing:m=>desk(m,0,0,0,1),
  meal:m=>desk(m,0,0,0,2,'meal'),
  lamp:m=>lamp(m,0,0,0),
  tea:m=>{
    footed(m,0,0,0,1.817,.957,.61,true);
    tea(m,0,.617,0,3);
    for(const f of signs){
      footed(m,f*1.437,0,0,.856,.814,.336);
      m.box(0x416362,f*1.437,.371,0,.793,.104,.715,CLOTH);
      m.box(gum,f*1.82,.653,0,.087,.644,.861);
    }
  },
};

export function furnishingKit(light,extra={}){
  const decorate=manuscripts(light);
  const templates=new Map();
  // Preserve small turned parts at arm's length without storing another
  // copy of every bowl, book, brush and spindle for each room.
  return function inventory(m,variant){
    const papers=[];
    function manuscript(x,y,z,yaw=0){
      papers.push(new T.Matrix4().makeRotationY(yaw).setPosition(x,y,z));
    }
    const groups=new Map();
    function put(type,x,y,z,yaw=0){
      if(!templates.has(type)){
        const maker=joinery(true);
        (pieces[type]??extra[type])(maker);
        templates.set(type,{geometry:maker.finish(),site:maker.site});
      }
      if(type==='writing')manuscript(x,y+paperTop,z,yaw);
      const item=templates.get(type);
      const group=groups.get(type)??[];
      group.push(new T.Matrix4().makeRotationY(yaw).setPosition(x,y,z));
      groups.set(type,group);
      m.frame(x,y,z,yaw);
      for(const b of item.site.blocks)m.solid(b.x,b.y,b.z,b.w,b.h,b.d,b.tag);
      m.reset();
      for(const [a,t,b,r] of item.site.lights){
        m.site.lights.push([x+a*cos(yaw)+b*sin(yaw),y+t,z-a*sin(yaw)+b*cos(yaw),r]);
      }
    }
    function mount(entry,material){
      decorate(entry,papers,variant);
      for(const [name,list] of groups){
        const mesh=new T.InstancedMesh(templates.get(name).geometry,material,list.length);
        mesh.name='palace-furniture-'+name;
        mesh.userData.roomPiece=true;
        mesh.receiveShadow=true;
        for(const [i,pose] of list.entries())mesh.setMatrixAt(i,pose);
        mesh.computeBoundingSphere();
        entry.add(mesh);
      }
    }
    return {put,mount,manuscript};
  };
}
