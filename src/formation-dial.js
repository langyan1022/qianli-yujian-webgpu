import * as THREE from 'three/webgpu';
import { featherTexture } from './ground-shade.js';
import { createTaijiBaguaPortalTSLMaterial } from './tsl/vfx-flight-aura-node.js';
import { paintDial } from './formation-art.js';

const TAU = 2 * Math.PI;

function dialMap() {
  const map=new THREE.CanvasTexture(paintDial());
  map.colorSpace=THREE.SRGBColorSpace;
  map.anisotropy=4;
  return map;
}

export function createFormationDial(head) {
  const geometry = new THREE.PlaneGeometry(23.2, 23.2);
  const map = typeof document === 'undefined' ? null : dialMap();
  // Mount the artwork on the wheel itself so it follows the wheel's tilt,
  // height and distance scaling without a second set of transforms.
  function mount(parent) {
    const face = new THREE.Mesh(geometry, createTaijiBaguaPortalTSLMaterial(map));
    face.name = 'jade-heaven-dial';
    face.renderOrder = 8;
    parent.add(face);
    // Let shader warmup find the shared motes before the first approach.
    if (!motes.parent) {
      face.add(motes);
      motes.visible = false;
    }
    return face;
  }
  const motes=new THREE.InstancedMesh(new THREE.OctahedronGeometry(.17),
    new THREE.MeshBasicMaterial({color:0xffdb7e,toneMapped:false,transparent:true,depthWrite:false}), 24);
  for (let i=0;i<24;i++){
    const a=i*TAU/24;
    const m=new THREE.Matrix4().makeRotationZ(a).scale(new THREE.Vector3(.7,i%3===0?2.5:1.3,.86));
    motes.setMatrixAt(i,m.setPosition(-10.2*Math.sin(a),10.2*Math.cos(a),.12));
  }
  motes.name='jade-dial-motes';
  motes.renderOrder=9;
  const pearl=new THREE.Group();
  pearl.name='loong-sun-pearl';
  if(head) head.add(pearl);
  const core = new THREE.Mesh(new THREE.SphereGeometry(.24,16,12),
    new THREE.MeshBasicMaterial({color:0xfff5bd,toneMapped:false}));
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    color:0xffad31,map:featherTexture(),depthWrite:false,toneMapped:false,blending:THREE.AdditiveBlending,
  }));
  halo.scale.setScalar(2.95); halo.renderOrder=15;
  pearl.add(core,halo);
  // Two fading curls of sparks orbit the pearl, with no opaque metal rim.
  const sparks=new THREE.InstancedMesh(new THREE.OctahedronGeometry(1),core.material,28);
  const transform=new THREE.Matrix4();
  for(let i=0;i<sparks.count;i++){
    const t=(i%14)/14, a=t*3.7+(i>=14?Math.PI:0), r=.29+.18*t;
    const size=.038*(1-.82*t);
    transform.makeScale(size,size,size).setPosition(Math.cos(a)*r,Math.sin(a)*r,.14*Math.sin(a*2));
    sparks.setMatrixAt(i,transform);
  }
  pearl.add(sparks);
  // A single set of lit details travels with the dragon.
  function focus(face, seconds, power) {
    motes.visible = !!face;
    if (!face) return;
    if (motes.parent !== face) face.add(motes);
    motes.material.opacity=face.material.opacity;
    motes.rotation.z=-seconds*.14;
    pearl.position.set(.19*Math.cos(seconds*2.4),-.24+.25*Math.sin(seconds*3.1),4.15);
    pearl.rotation.z=seconds*1.8;
    pearl.scale.setScalar(.86+.12*Math.sin(seconds*5.2)+.16*power);
  }
  return { mount, focus };
}
