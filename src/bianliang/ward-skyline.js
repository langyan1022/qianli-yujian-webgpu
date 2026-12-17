import * as T from 'three/webgpu';
import {cameraPosition,positionWorld,uniform,uv,vec3} from 'three/tsl';
import {canopyHaze} from './capital-forest.js';
import {canopyGeometry,canopyMaterial} from '../world/woodland-belt.js';
import {plantAtlas} from '../tsl/outdoor-blocks.js';
import {wardRoofPlan} from './ward-roofs.js';
import {STAGE_ROOF} from './market-plan.js';

// Each building uses the same local origin, ridge axis and eave projection
// as its walkable version. Bake only the eight ward types, never the city.
export function skylineGeometry(proto){
  const positions=[],colors=[],indices=[],light=[];
  const color=new T.Color();
  const {key}=proto;
  const houses=key==='marketPlaza'?[...proto.houses,STAGE_ROOF]:proto.houses;
  const earth=key==='artisan'||key==='poorQuarter';
  let ox=0,oz=0,c=1,s=0;
  function frame(x,z,yaw=0){
    ox=x;oz=z;c=Math.cos(yaw);s=Math.sin(yaw);
  }
  function face(points,tint,brightness=1,glow=0){
    const i=positions.length/3;
    color.setHex(tint).multiplyScalar(brightness);
    for(const [x,y,z] of points){
      positions.push(ox+c*x+s*z,y,oz-s*x+c*z);
      colors.push(color.r,color.g,color.b);
      light.push(glow,0);
    }
    indices.push(i,i+1,i+2);
    if(points.length===4)indices.push(i,i+2,i+3);
  }
  const pad=(w,d,y,tint)=>face([[-w,y,-d],[-w,y,d],[w,y,d],[w,y,-d]],tint);
  const pocket=key==='pocket';
  pad(pocket?9.1:19.1,pocket?9.1:17.1,.28,earth?0x948060:0x918979);
  for(const h of houses){
    const {profile,gable,yaw,rise,px,pz}=wardRoofPlan(h,houses);
    const wide=h.w>=h.d;
    const w=(wide?h.d:h.w)*.5,d=(wide?h.w:h.d)*.5;
    const wall=h.thatch?0x80634a:0xa1988a;
    const roof=h.thatch?0x7e6749:h.tileTint;
    const top=h.eave+.215;
    const tone=.87+.113*Math.cos(h.x*1.996+h.z*.846);
    frame(h.x,h.z,yaw);
    // Courtyard contact shade. Stop at the fly rafters on narrow alleys.
    pad(w+(wide?pz:px),d+(wide?px:pz),.298,earth?0x6b573e:0x635c50);
    for(const k of [-1,1]){
      const a=w*k,b=d*k;
      face([[a,0,b],[a,0,-b],[a,top,-b],[a,top,b]],wall,tone);
      face([[-a,0,b],[a,0,b],[a,top,b],[-a,top,b]],wall,tone*.86);
      // Only the inset windows glow at night. Leave roof tiles, plaster,
      // streets and courtyards in the ambient light.
      const x=a+.04*k;
      const lintel=h.eave-.63;
      const span=.684*b;
      face([[x,lintel-1.22,span],[x,lintel-1.22,-span],[x,lintel,-span],[x,lintel,span]],
        0x593e29,1,h.thatch?.27:tone);
    }
    const W=gable?profile.run:profile.w,D=gable?profile.half:profile.d;
    const r=gable?D:profile.r,crest=h.eave+rise,lip=h.eave+.157;
    for(const k of [-1,1]){
      const a=W*k,b=D*k;
      face([[a,lip,-b],[0,crest,-r*k],[0,crest,r*k],[a,lip,b]],roof,tone);
      if(gable)face([[-w*k,lip,d*k],[w*k,lip,d*k],[0,crest,d*k]],wall,tone*.72);
      else face([[-a,lip,b],[a,lip,b],[0,crest,r*k]],roof,tone*.88);
    }
  }
  const mesh=new T.BufferGeometry();
  mesh.setIndex(indices);
  mesh.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  mesh.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  mesh.setAttribute('uv',new T.Float32BufferAttribute(light,2));
  mesh.computeVertexNormals();
  mesh.computeBoundingBox();
  return mesh;
}

// Plant using the garden's final transforms, after water and path checks.
// The crown follows the tree radius independently of the housing lots.
function crownGeometry(species){
  const [atlas,width,height,r,g,b]=({
    willow:[3,7.42,8.45,1.17,1.34,.85],ginkgo:[0,6.79,8.18,2.36,1.5,.49],
    peach:[0,6.96,5.79,2.02,1.16,1.61],broadleaf:[0,8.18,8.6,1.21,1.22,1.02],
  })[species];
  const geo=canopyGeometry(atlas);
  geo.scale(width,height,width);
  geo.translate(0,-height*.036,0);
  const {color}=geo.attributes;
  for(let j=0;j<color.count;j++)color.setXYZ(j,color.getX(j)*r,color.getY(j)*g,color.getZ(j)*b);
  return geo;
}

export function wardSkyline(root,prototypes,placements,sky){
  const group=new T.Group();
  group.name='bianliang-ward-skyline';
  const glow=uniform(0);
  const material=new T.MeshStandardNodeMaterial({vertexColors:true,roughness:.94});
  material.name='distant-ward-eaves';
  material.emissiveNode=vec3(1,.425,.097).mul(glow).mul(uv().x);
  for(const [i,proto] of prototypes.entries()){
    if(!proto.houses.length||!placements[i].length)continue;
    const mesh=new T.InstancedMesh(skylineGeometry(proto),material,placements[i].length);
    mesh.name='distant-'+proto.key;
    for(const [j,m] of placements[i].entries())mesh.setMatrixAt(j,m);
    mesh.frustumCulled=false;
    group.add(mesh);
  }
  group.visible=false;
  root.add(group);
  const map=plantAtlas('canopies')??(typeof Image==='undefined'
    ?new T.DataTexture(new Uint8Array([83,114,52,255]),1,1)
    :new T.TextureLoader().load('./assets/woodlands/canopies.webp'));
  const foliage=canopyMaterial(map);
  if(sky)foliage.emissiveNode=canopyHaze(sky,positionWorld.sub(cameraPosition).length());
  function plant(species,transforms){
    const tree=new T.InstancedMesh(crownGeometry(species),foliage,transforms.count);
    tree.name='distant-canopy-'+species;
    tree.userData.distantTree=true;
    tree.frustumCulled=false;
    tree.instanceMatrix.array.set(transforms.array);
    group.add(tree);
  }
  return {group,glow,plant};
}
