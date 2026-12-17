import * as THREE from 'three/webgpu';
import {paintedSigns} from './painted-plaque.js';

const boards={
  'song-xieshan-hall':[0,4.096,3.558,2.454,.579,'聽泉堂','澄懷堂','松風堂','懷遠堂','知止堂','望岳堂','臨川書院','弘文堂'],
  'song-double-eave-hall':[0,4.947,5.119,3.172,.821,'明德殿','承天殿','崇文殿','集賢殿','永寧殿'],
  'song-celadon-archway':[0,5.789,.207,3.072,.758,'通遠坊','承安坊','宜春坊','集慶坊','永和坊','清平坊'],
  'song-waterside-pavilion':[0,3.773,1.916,2.216,.542,'水雲亭','觀瀾亭','聽雨榭','漱玉亭','清風榭'],
  'song-corridor-hall':[0,3.049,2.386,2.292,.556,'棲雲廊','清暉館','集雅堂','聽竹軒'],
  'song-opera-stage':[0,4.574,3.109,2.91,.696,'梨園臺','慶豐臺','錦繡臺','鳴鳳臺'],
  'song-inn-stable-yard':[1.546,3.336,-.052,2.533,.628,'歸雁客棧','雲來客棧','長亭驛','迎客店','松月客舍','山居客棧'],
  'song-courtyard-gate-wall':[0,3.596,5.522,1.636,.402,'程宅','周府','趙宅','林府','李宅','顧宅','陳府','蘇宅','徐宅','王府'],
  'song-two-story-shop':[1.316,3.357,4.434,2.423,.559,'天香茶肆','陳記綢莊','和春堂','谷豐米行','吳家酒肆','雲水茶坊','萬卷書坊','范家紙鋪','沈記布行','同興行','瑞安茶肆','劉記香鋪','雲錦綢莊','雙井茶行','永泰油坊','廣濟藥鋪','安豐糧店','慶餘號'],
};

export function plaqueFrame(b,id){
  const row=boards[id];
  if(!row||id==='song-celadon-archway')return;
  const [x,y,z,w,h]=row;
  // A deep wooden back and inset rim give the lettering a readable edge
  // when seen obliquely from the street.
  b.box(0x49281b,x,y,z-.094,w+.098,h+.097,.172);
  if(!b.near)return;
  for(const s of [-1,1]){
    b.box(0x91572e,x,y+s*(h*.5+.031),z-.018,w+.157,.048,.069);
    b.box(0x62371e,x+s*w*.357,y+.034,z-.197,.11,h+.166,.218);
  }
}

export function landmarkBoards(placements){
  const result=[];
  const counts=new Map();
  for(const p of placements){
    const row=boards[p.id];
    if(!row||p.shopFront)continue;
    const [x,y,z,w,h,...names]=row;
    const index=counts.get(p.id)??0;
    counts.set(p.id,index+1);
    let label=p.label??names[index%names.length];
    const arch=p.id==='song-celadon-archway';
    if(arch){
      if(p.z===612)label='汴梁東市';
      else if(p.x>40&&p.x<320&&p.z>735&&p.z<1040)label='清溪勝境';
    }
    for(const side of arch?[-1,1]:[1]){
      const u=x*p.scaleX,v=z*side*p.scaleZ;
      const a=p.x+u*Math.cos(p.yaw)+v*Math.sin(p.yaw);
      const b=p.z-u*Math.sin(p.yaw)+v*Math.cos(p.yaw);
      result.push({x:a,y:p.y+y*p.scaleY,z:b,yaw:p.yaw+(side<0?Math.PI:0),
        w:w*p.scaleX,h:h*p.scaleY,label});
    }
  }
  return result;
}

export function mountLandmarkBoards(placements,root,light){
  const records=landmarkBoards(placements);
  const labels=[...new Set(records.map(r=>r.label))];
  const pack=paintedSigns(labels,records.map(r=>labels.indexOf(r.label)),1,1,light,'landmark');
  if(!pack)return;
  const sign=new THREE.InstancedMesh(pack.geometry,pack.material,records.length);
  const frame=new THREE.Object3D();
  sign.name=pack.name;
  sign.receiveShadow=true;
  for(const [i,r] of records.entries()){
    frame.position.set(r.x,r.y,r.z);
    frame.rotation.set(0,r.yaw,0);
    frame.scale.set(r.w,r.h,1);
    frame.updateMatrix();
    sign.setMatrixAt(i,frame.matrix);
  }
  root.add(sign);
}
