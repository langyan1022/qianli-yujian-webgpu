import * as THREE from 'three/webgpu';
import {skiffSection} from '../boat.js';
import {carve} from './river-craft.js';
import {SongStandardNodeMaterial} from '../tsl/material-base.js';

// The curved ends, horseshoe roof, hat and mast still register at 50-80
// pixels of hull length. Rope coils and individual bamboo ties do not.
export function skiffSilhouette({cover,sail,action}){
  return carve(({panel,post,box,span,oval})=>{
    const pi=Math.PI;
    panel(18,8,(u,v)=>skiffSection(u,(v-.5)*pi),0x594127);
    panel(18,1,(u,v)=>{
      const [x,y,z]=skiffSection(u);
      return [(v?1:-1)*x,y,z];
    },0x8a6644);
    for(const side of [-1,1]){
      panel(15,1,(u,v)=>{
        const [x,y,z]=skiffSection(u,side*pi/2);
        return [x*(v?.941:1.03),y+v*.049,z];
      },0x634023);
    }
    if(cover){
      const roof=(u,v)=>[.58*Math.cos(pi*v),.19+.83*Math.sin(pi*v),-.52+2.74*u];
      panel(1,10,roof,0x80714d);
      for(let i=0;i<=4;i++){
        panel(1,8,(u,v)=>{
          const [x,y,z]=roof(i/4,v);
          return [x*1.017,y+.018,z+u*.06];
        },0x5e5131);
      }
    }
    if(sail){
      post(.057,4.61,0x735739,0,2.55,-1.35,6);
      box(2.538,.084,.081,0x7f5732,0,1.07,-1.35);
      panel(6,2,(u,v)=>[(u-.5)*2.3,1.17+3.1*v,-1.33+Math.sin(pi*u)*.27+.046*v],0xc8bb8d);
    }
    const row=action==='row',x=action==='idle'?.41:row?0:.24,z=row?1.45:-1.77;
    const short=row?.239:0;
    for(const s of [-1,1]){
      span([x+s*.092,.96-short,z],[x+s*.129,.169,z-.207*s],.087,.062,0x332a21,5);
    }
    post(.187,.673,0x5c5342,x,1.077-short,z,8,.222);
    oval(.139,.178,.148,0xaa7850,x,1.589-short,z-.038,0,6);
    post(.058,.193,0x897549,x,1.765-short,z-.038,10,.371);
    if(action==='pole')span([.485,-.276,-.273],[.51,1.998,-2.57],.032,.027,0x79532b,5);
    if(row)for(const s of [-1,1]){
      span([s*.085,1,z],[s*1.638,-.312,z+.736],.035,.057,0x6a4d31,5);
    }
  });
}

function visibleParent(boat,root){
  for(let p=boat.parent;p&&p!==root;p=p.parent)if(!p.visible)return false;
  return true;
}

export function distantFishingFleet(root,boats){
  const material=new SongStandardNodeMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.936});
  material.name='distant-river-timbers';
  const byKind=new Map();
  const entries=[];
  for(const boat of boats){
    const {skiffCover:cover,hasSail:sail,action}=boat.userData;
    if(cover===undefined||!boat.parent)continue;
    const key=action+'-'+(cover?'covered':'open')+(sail?'-sailing':'');
    if(!byKind.has(key))byKind.set(key,{action,cover,sail,key,count:0});
    const batch=byKind.get(key);
    const crew=boat.getObjectByName('boat-crew');
    const ripple=boat.getObjectByName('pole-surface-ripple');
    const parts=boat.children.filter(o=>o!==crew&&o!==ripple&&o.visible);
    entries.push({boat,parts,crew,ripple,batch,proxy:false});
    batch.count++;
  }
  const batches=Array.from(byKind.values());
  for(const item of batches){
    const mesh=item.mesh=new THREE.InstancedMesh(skiffSilhouette(item),material,item.count);
    mesh.count=0;
    mesh.visible=false;
    mesh.frustumCulled=false;
    mesh.name='river-traffic-'+item.key;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    root.add(mesh);
  }
  const transform=new THREE.Matrix4(),baseInv=new THREE.Matrix4(),at=new THREE.Vector3();
  function update(view){
    if(!view)return;
    baseInv.copy(root.matrixWorld).invert();
    for(const item of batches)item.mesh.count=0;
    for(const entry of entries){
      const {boat,crew,parts,ripple,batch}=entry;
      if(!boat.visible||!visibleParent(boat,root))continue;
      transform.compose(boat.position,boat.quaternion,boat.scale);
      if(boat.parent!==root)transform.premultiply(boat.parent.matrixWorld).premultiply(baseInv);
      at.setFromMatrixPosition(transform);
      const range=(batch.sail?82:52.5)*Math.max(.821,boat.scale.x);
      const threshold=range*(entry.proxy?.91:1.086);
      const useProxy=view.distanceToSquared(at)>threshold*threshold;
      if(entry.proxy!==useProxy){
        entry.proxy=useProxy;
        boat.userData.skipCrewAtDistance=useProxy;
        for(const p of parts)p.visible=!useProxy;
        if(crew)crew.visible=!useProxy;
      }
      if(useProxy){
        if(crew)crew.visible=false;
        if(ripple)ripple.visible=false;
        batch.mesh.setMatrixAt(batch.mesh.count++,transform);
      }
    }
    for(const {mesh} of batches){
      mesh.visible=mesh.count!==0;
      if(mesh.count)mesh.instanceMatrix.needsUpdate=true;
    }
  }
  return {update,batches,entries};
}
