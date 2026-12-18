import {DoubleSide,FrontSide,MeshStandardNodeMaterial,RepeatWrapping} from 'three/webgpu';
import {attribute,mix,normalView,positionViewDirection,texture,vec3,uv,normalMap} from 'three/tsl';

// The wardrobe packs independent thread, branch and petal masks in RGB.
// A single opaque batch contains satin, gilt trim and pearls. Each panel
// retains its fitted UVs and its own thread strength, metal and roughness.
export function fittedSilk(mesh){
  if(mesh.name==='Eyes'&&mesh.material.map){
    const eyes=new MeshStandardNodeMaterial({map:mesh.material.map,roughness:.19});
    const sky=normalView.dot(vec3(-.253,.238,.938)).clamp().pow(357);
    const edge=normalView.dot(vec3(.273,-.158,.948)).clamp().pow(920);
    eyes.colorNode=texture(mesh.material.map,uv()).rgb.add(sky.mul(.816)).add(edge.mul(.38));
    mesh.material=eyes;
    return;
  }
  if(!mesh.geometry.getAttribute('_weave'))return;
  const source=mesh.material;
  const veil=mesh.name==='Gauze'||mesh.userData.veil;
  const shades=mesh.userData.silk??[[.479,.0685,.122],[1,.847,.799],[.503,.191,.0545]];
  const mat=new MeshStandardNodeMaterial({name:source.name,side:DoubleSide});
  const surface=attribute('_weave','vec4');
  const dye=attribute('color','vec3');
  const rim=normalView.dot(positionViewDirection).abs().oneMinus().clamp().pow(3.6);
  let tone=dye,metal=surface.y,matte=surface.z;
  if(source.aoMap&&source.normalMap){
    for(const map of [source.aoMap,source.normalMap]){
      map.wrapS=map.wrapT=RepeatWrapping;
      map.anisotropy=4;
      map.needsUpdate=true;
    }
    const motif=texture(source.aoMap,uv()).rgb.mul(surface.x).mul(vec3(1.13,1.21,1.14)).clamp();
    const wire=motif.r;
    const fabric=dye.add(dye.add(.063).mul(rim).mul(.085));
    const leaves=mix(fabric,vec3(...shades[0]),motif.g);
    const petals=mix(leaves,vec3(...shades[1]),motif.b);
    tone=mix(petals,vec3(...shades[2]),wire);
    matte=mix(matte,.266,wire);
    metal=metal.add(wire.mul(.59)).clamp();
    mat.normalNode=normalMap(texture(source.normalMap,uv()),surface.x.mul(.835));
    if(veil){
      mat.transparent=true;
      mat.depthWrite=false;
      mat.opacityNode=mix(surface.w.add(rim.mul(.15)),.91,motif.r.add(motif.g).add(motif.b).clamp());
      mat.emissiveNode=tone.mul(.028);
      mesh.renderOrder=3;
    }
  }
  mat.colorNode=tone;
  mat.roughnessNode=matte;
  mat.metalnessNode=metal;
  // Tiny wires still catch some skylight when the main light falls behind.
  if(!veil)mat.emissiveNode=tone.mul(metal).mul(.156);
  mat.shadowSide=FrontSide;
  mesh.material=mat;
}
