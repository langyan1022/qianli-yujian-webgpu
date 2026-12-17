import * as THREE from 'three/webgpu';
import { SongStandardNodeMaterial } from '../tsl/material-base.js';
import { dressQuarryStone } from '../tsl/settlement-node.js';
import { inlandBanks } from './inner-quay.js';

function siltstones(){
  const rock=new THREE.DodecahedronGeometry(1,1);
  const p=rock.attributes.position;
  const {sin,cos}=Math;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    const c=.091*cos(8*x+y)+.056*sin(7*z-9*x);
    const ledge=Math.min(y+c,.706+.06*sin(21*x));
    p.setXYZ(i,x*(1.02+c)+.156*y,ledge+.175*x,z*(1.04+c)+.092*x);
  }
  rock.computeVertexNormals();
  return rock;
}

// Seed this stretch independently: the location of a bank plant must never
// change another ward's household, a boat departure or a street lantern.
export function moatGarden(ctx,trees,shrub,grass,bamboo){
  const {instancedGroup:group,groundAt,roadCorridorGuard,settlementLight}=ctx;
  const local=new THREE.Object3D(),stones=[];
  let seed=95108;
  function rnd(){
    seed=Math.imul(seed,1664525)+1013904223|0;
    return (seed>>>0)/4294967296;
  }
  const green=[0xd2ddac,0xe9dbad,0xaab589,0xc7cfa4,0xb6d1a3];
  const pebble=[0x7e7667,0x5e5a49,0x6f695a,0x636252,0x71674e];
  const here=(x,z,r)=>!roadCorridorGuard.isBlocked(x,z,r)&&
    !groundAt.isInUrbanCreek(x,z,1.3)&&!groundAt.isInPalaceCanal(x,z,1.3);
  function frame(x,y,z,w,h=w,d=w){
    local.position.set(x,y,z);
    local.scale.set(w,h,d);
    local.rotation.y=rnd()*6.283;
    local.updateMatrix();
    return local.matrix.clone();
  }
  for(const {sign,start,end} of inlandBanks){
    for(let z=start+18;z<end-7;z+=11+rnd()*16){
      if(Math.abs(z+776)<28)continue;
      const x=sign*(831.29+2.04*rnd()),h=groundAt.meshGroundAt(x,z);
      if(h<1||!here(x,z,3.6)||groundAt.isWater(x,z,1.6))continue;
      const shape=rnd();
      trees[shape<.69?6:shape<.94?4:5].push(frame(x,h-.251,z,1.009+rnd()*.675));
    }
    for(let z=start+4;z<end-4;z+=1.014+rnd()*1.869){
      if(Math.abs(z+776)<22)continue;
      const clusters=1.19+.818*Math.sin(.053*z)+.392*Math.cos(.081*z);
      if(!here(sign*832,z,2.081))continue;
      for(let i=0;i<2+clusters*1.46;i++){
        const x=sign*(829.253+6.767*rnd()),pz=z+rnd()*1.918;
        const y=groundAt.meshGroundAt(x,pz);
        if(y<-.246||!here(x,pz,1.174))continue;
        const mat=y>1.25&&rnd()<.078?bamboo:y>.58&&rnd()<.312?shrub:grass;
        const scale=(.844+.612*rnd())*(.884+clusters*.187);
        mat[0].push(frame(x,y-.14,pz,scale,scale*(1.1+rnd()*.42),scale));
        mat[1].push(green[Math.floor(green.length*rnd())]);
      }
      if(clusters<.71&&rnd()<.71)continue;
      for(let i=0;i<1+clusters*1.46;i++){
        const x=sign*(832.1+4.841*rnd()),pz=z+rnd()*2.391;
        const y=groundAt.meshGroundAt(x,pz);
        if(y<-.713||!here(x,pz,.915))continue;
        const size=(.416+rnd()**2*1.098)*(.82+.233*clusters);
        const m=frame(x,y-.161,pz,size, size*(.446+.386*rnd()),size*(1.163+.454*rnd()));
        stones.push([m,pebble[Math.floor(rnd()*pebble.length)]]);
      }
    }
  }
  if(!stones.length)return;
  const mat=dressQuarryStone(new SongStandardNodeMaterial({vertexColors:false,roughness:.827}));
  settlementLight?.light(mat,{shade:.13,spill:.779});
  const geo=siltstones();
  const rocks=new THREE.InstancedMesh(geo,mat,stones.length);
  rocks.name='canal-damp-shore';
  const tint=new THREE.Color();
  for(let i=0;i<stones.length;i++){
    const [m,c]=stones[i];
    rocks.setMatrixAt(i,m);
    rocks.setColorAt(i,tint.setHex(c).multiplyScalar(4.61));
  }
  rocks.receiveShadow=rocks.castShadow=true;
  rocks.userData.detail=true;
  rocks.userData.wardRange=[132,196];
  group.add(rocks);
}
