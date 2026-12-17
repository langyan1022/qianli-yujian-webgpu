import { Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, TorusGeometry, SphereGeometry,
  Points, BufferGeometry, Float32BufferAttribute, PointsMaterial, AdditiveBlending } from 'three/webgpu';
import { rainbowSpan } from './rainbow-span.js';
import { summitCourt, offeringCourt, shrine, summit } from './mountain-court.js';
import { lakeBerth, mooredBarge } from './lake-berth.js';

function starGlobe(scene) {
  const globe=new Group();
  globe.name='star-court-armillary';
  globe.position.set(summit.x,summit.y+1.53,summit.z);
  const metal=new MeshStandardMaterial({color:0xb18548,metalness:.73,roughness:.414});
  const spot=new MeshBasicMaterial({color:0xffda85});
  const centre=new Mesh(new SphereGeometry(.142,24,14),spot);
  globe.add(centre);
  for(let i=0;i<4;i++){
    const ring=new Mesh(new TorusGeometry(.413+i*.064,.014+i*.002,7,64),metal);
    ring.rotation.set(i===3?Math.PI*.5:i*.284,i*.996,i*.12);
    globe.add(ring);
  }
  const p=[];
  for(let i=0;i<48;i++){
    const a=Math.PI*i/24;
    p.push(.606*Math.cos(a),0,.606*Math.sin(a));
  }
  const ticks=new BufferGeometry();
  ticks.setAttribute('position',new Float32BufferAttribute(p,3));
  globe.add(new Points(ticks,new PointsMaterial({size:.032,color:0xffc26c})));
  scene.add(globe);
  return t=>{globe.rotation.y=t*.132;centre.scale.setScalar(.973+.083*Math.sin(t*1.846));};
}

function ash(scene){
  const geo=new BufferGeometry();
  const count=196;
  const coords=new Float32Array(count*3);
  const attr=new Float32BufferAttribute(coords,3);
  geo.setAttribute('position',attr);
  const light=new MeshBasicMaterial({color:0xda6725});
  const embers=new Mesh(new SphereGeometry(1.19,32,12),light);
  embers.scale.y=.145;
  embers.position.set(shrine.x,shrine.y+2.335,shrine.z);
  scene.add(embers);
  const sparks=new Points(geo,new PointsMaterial({
    size:.048,color:0xffb05d,transparent:true,opacity:.911,depthWrite:false,blending:AdditiveBlending,
  }));
  sparks.name='bronze-censer-embers';
  sparks.position.copy(embers.position);
  sparks.frustumCulled=false;
  scene.add(sparks);
  return t=>{
    const heat=.646+.088*Math.sin(4.153*t)+.133*Math.sin(7.168*t);
    light.color.setRGB(1.44*heat,.236*heat,.041*heat);
    for(let i=0;i<count;i++){
      const life=(i*.618034+t*(.377+.198*Math.sin(i*21.791)))%1;
      const a=i*1.322+t*.661,r=(.406+.395*Math.sin(i*5.184))*(1-life*.61);
      attr.setXYZ(i,r*Math.sin(a)+life*.389,.041+life*(1.135+.889*Math.sin(i*3.117)),r*Math.cos(a));
    }
    attr.needsUpdate=true;
  };
}

export function buildValleyPlaces(k) {
  const saved={...k.S};
  try {
    rainbowSpan(k);
    summitCourt(k);
    offeringCourt(k);
    lakeBerth(k);
    const move=mooredBarge(k),stars=starGlobe(k.scene),fire=ash(k.scene);
    return time=>{move(time);stars(time);fire(time);};
  } finally {
    // The older frame kit is stateful. Cloth, pennants and lantern batches
    // which follow still start with the film's original local transform.
    Object.assign(k.S,saved);
  }
}
