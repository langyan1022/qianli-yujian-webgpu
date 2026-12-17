import * as T from 'three/webgpu';
import {lakeCrossings} from './lake-walks.js';
import {stoneDeck} from './creek-crossings.js';
import {stoneSpanGeometry} from './canal-bridges.js';
import {canalStone} from '../tsl/canal-stone.js';
import {registerWalkableRamp} from '../walkable-surfaces.js';
import {joinery,signs,half,STONE} from '../world/landmark-joinery.js';

const {min,max,abs}=Math;
const spur=new T.CylinderGeometry(1,1,1,8,1,false,Math.PI/8);
const lip=new T.CylinderGeometry(.58,1,1,8,1,false,Math.PI/8);

function cutwater(w,h){
  const m=joinery(true),{part,box}=m;
  for(const s of signs){
    const v=w-.073;
    for(let i=0;i<8;i++){
      const width=.826-i*.034;
      part(spur,i<3?0x625f4c:i%2?0x847f6e:0x94917f,s*v,-1.04+i*.314,0,1.62*width,.308,width,0,0,0,STONE);
    }
    part(spur,0x6a6959,s*v,1.32,0,1.098,.172,.723,0,0,0,STONE);
    part(lip,0xa8a28e,s*v,1.617,0,1.118,.428,.756,0,0,0,STONE);
    box(0x807865,s*(v+.132),2.033,0,.357,.714,.813,STONE);
    const top=h-.36;
    box(0x928b7b,s*(v+.254),top-.079,0,.673,.233,.819,STONE);
    box(0xb5af99,s*(v+.39),top,0,.574,.12,.953,STONE);
    m.solid(s*(v+.31),-.76,0,1.321,2.61,1.17,'cutwater');
  }
  return {geometry:m.finish(),site:m.site};
}

// The rail, the arch, the contact surface and both ends of each footing
// are expressed in the same local coordinates. Z increases along the walk.
export function lakeBridges(parent,colliders,kit,light){
  const stone=canalStone(true,0);
  light?.light(stone,{shade:.518,spill:1.14});
  const count=[];
  for(const run of lakeCrossings)for(const [j,s] of run.spans.entries()){
    const {x,z,half:h,halfWidth:w,alongZ}=s;
    const yaw=alongZ?0:half;
    const mesh=new T.Mesh(stoneSpanGeometry(s).rotateY(-half),stone);
    mesh.position.set(x,0,z);
    mesh.rotation.y=yaw;
    mesh.receiveShadow=true;
    mesh.name='palace-lake-bridge-'+s.name;
    parent.add(mesh);
    count.push(mesh);
    const deck=u=>stoneDeck(s,u);
    registerWalkableRamp(mesh,{
      width:w*2,zStart:-h,zEnd:h,yStart:deck(-h),yEnd:deck(h),stepPad:0,
      treadHeight:(a,b)=>abs(a)<=w+.102&&abs(b)<=h+.00001?deck(b):null,
    });
    for(let i=0;i<s.bays;i++){
      const a=(2*i/s.bays-1)*h,b=a+2*h/s.bays;
      const y0=min(deck(a),deck(b)),y1=max(deck(a),deck(b));
      const dx=alongZ?w-.04:h/s.bays,dz=alongZ?h/s.bays:w-.04;
      const cx=x+(alongZ?0:(a+b)*.5),cz=z+(alongZ?(a+b)*.5:0);
      colliders.push({type:'box',tag:'lake-deck',isBridgeDeck:true,
        min:[cx-dx,y0-.59,cz-dz],max:[cx+dx,y1+.034,cz+dz]});
      for(const side of signs){
        const off=side*(w-.117);
        const px=cx+(alongZ?off:0),pz=cz+(alongZ?0:off);
        const rx=alongZ?.168:dx,rz=alongZ?dz:.168;
        colliders.push({type:'box',tag:'lake-balustrade',
          min:[px-rx,y0-.165,pz-rz],max:[px+rx,y1+1.297,pz+rz]});
      }
    }
    if(j>0)kit.landmark(x-(alongZ?0:h),0,z-(alongZ?h:0),yaw,w+1.3,'lake-cutwater',()=>cutwater(w,deck(-h)));
  }
  kit.lakeBridges=count;
}
