import * as THREE from 'three/webgpu';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {cityHull,createBoatMaterials} from '../boat.js';
import {createBoatSailTSLMaterial} from '../tsl/terrain-foliage-node.js';
import {mountCrew} from './river-crew.js';

function lampStand(){
  // Turned finials lock the paper shade to the bow spindle.
  const profile=[[0,.2],[.048,.2],[.048,.413],[.033,.477],[.032,.806],[.064,.816],
    [.071,.857],[.119,.873],[.119,.895],[.085,.901],[.072,.918],[.031,.925],
    [.031,1.118],[.086,1.125],[.119,1.153],[.122,1.181],[.085,1.194],[.061,1.203],
    [.037,1.264],[0,1.291]];
  const post=new THREE.LatheGeometry(profile.map(([x,y])=>new THREE.Vector2(x,y)),12);
  const ribs=[];
  for(let i=0;i<8;i++){
    const geo=new THREE.TorusGeometry(.164,.0065,4,8,1.87);
    geo.rotateZ(-.935);
    geo.rotateY(i*Math.PI*.25);
    ribs.push(geo.translate(0,1.023,0));
  }
  return mergeGeometries([post,...ribs]);
}

// Lash the spare mast above the port side of the cover. The boatman
// paces on the starboard side and must be clear even on his recovery.
export function stowMast(boat){
  const pieces=[],x=-.35,y=1.16;
  function carved(geo,c){
    const n=geo.attributes.position.count,col=new THREE.Color(c);
    const a=new THREE.BufferAttribute(new Float32Array(n*3),3);
    for(let i=0;i<n;i++)a.setXYZ(i,col.r,col.g,col.b);
    geo.setAttribute('color',a);
    pieces.push(geo);
  }
  carved(new THREE.CylinderGeometry(.058,.083,7.07,12)
    .rotateX(Math.PI/2).translate(x,y,-.315),0x6c4023);
  for(const z of [-2.37,2.489]){
    const r=.083-.025*(z+3.85)/7.07;
    for(const f of [-1,1]){
      carved(new THREE.BoxGeometry(.067,1.047,.096).translate(x+f*.094,.702,z),0x492c20);
      carved(new THREE.BoxGeometry(.186,.065,.108).translate(x,.226,z+f*.065),0x4a3024);
    }
    carved(new THREE.BoxGeometry(.327,.078,.14).translate(x,y-r-.039,z),0x7c542e);
    for(const d of [-.042,-.021,0,.021,.042]){
      carved(new THREE.TorusGeometry(.147,.011,5,15).scale(1,.79,1)
        .translate(x,y-.021,z+d),0xb49865);
    }
  }
  const frame=new THREE.Mesh(mergeGeometries(pieces),createBoatMaterials().wood);
  for(const geo of pieces)geo.dispose();
  frame.castShadow=frame.receiveShadow=true;
  frame.name='stowed-mast';
  boat.add(frame);
}

export function cityFleet(nightLanternGold){
  const boatMats = createBoatMaterials();
  const citySailMat = createBoatSailTSLMaterial(boatMats);
  const boatBambooPoleMat = new THREE.MeshStandardMaterial({ color: 0x9b8648, roughness: 0.82 });
  const boatOarWoodMat = new THREE.MeshStandardMaterial({ color: 0x6c4f30, roughness: 0.86 });
  const boatSharedGeos = {
    mast: new THREE.CylinderGeometry(0.055, 0.078, 4.9, 7),
    boom: new THREE.CylinderGeometry(0.036, 0.036, 2.75, 6),
    batten: new THREE.CylinderGeometry(0.020, 0.020, 2.42, 5),
    stay: new THREE.CylinderGeometry(0.014, 0.014, 3.8, 4),
    sailPlane: (() => {
      const sg = new THREE.PlaneGeometry(2.38, 3.25, 10, 12);
      const pos = sg.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), y = pos.getY(i);
        pos.setZ(i, Math.cos((x / 1.19) * Math.PI * 0.5) * 0.24 + (y + 1.62) * 0.012);
      }
      sg.computeVertexNormals();
      return sg;
    })(),
    stand:lampStand(),
    shade:new THREE.SphereGeometry(.158,16,11)
  };
  let sequence=0;
  return ({canopy=true,action='row',sail=false,dragon=false}={})=>{
    const moored=action==='moored';
    // The mast folds aft under bridges. Keep its path clear of the crew.
    if(sail)action='pole';
    const g=cityHull(boatMats,canopy,moored?'':action);
    g.name='bianliang-boat-'+action;
    g.rotation.order='YXZ';
    g.userData.hasSail=sail;
    if(!dragon){
      const lamp=new THREE.Mesh(boatSharedGeos.stand,boatOarWoodMat);
      lamp.position.z=-3.565;
      const shade=new THREE.Mesh(boatSharedGeos.shade,nightLanternGold);
      shade.position.set(0,1.023,-3.565);
      g.add(lamp,shade);
    }
    if(moored)return g;
    if (sail) {
      const sailRig = new THREE.Group();
      sailRig.name = 'boat-live-sail-rig';
      sailRig.position.set(0, 0.25, -1.25);
      const mast = new THREE.Mesh(boatSharedGeos.mast, boatOarWoodMat);
      mast.position.set(0, 2.45, 0);
      mast.castShadow = true;
      sailRig.add(mast);
      const stay = new THREE.Mesh(boatSharedGeos.stay, boatOarWoodMat);
      stay.position.set(0, 1.85, -1.25);
      stay.rotation.x = -0.58;
      sailRig.add(stay);

      const yardPivot = new THREE.Group();
      yardPivot.position.set(0, 2.65, 0.04);
      const sailMesh = new THREE.Mesh(boatSharedGeos.sailPlane, citySailMat);
      sailMesh.castShadow = true;
      yardPivot.add(sailMesh);
      for (const by of [-1.52, -0.76, 0.0, 0.76, 1.52]) {
        const bm = new THREE.Mesh(by === -1.52 ? boatSharedGeos.boom : boatSharedGeos.batten, boatBambooPoleMat);
        bm.rotation.z = Math.PI * 0.5;
        bm.position.set(0, by, 0.14);
        yardPivot.add(bm);
      }
      sailRig.add(yardPivot);
      sailRig.userData.yardPivot = yardPivot;
      g.userData.sailRig = sailRig;
      g.add(sailRig);
    }
    mountCrew(g,boatMats,action,(++sequence*.61803398875)%1);
    return g;
  };
}
