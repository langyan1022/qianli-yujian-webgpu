import * as T from 'three/webgpu';
import {joinery,signs,half,STONE} from '../world/landmark-joinery.js';
import {courtPeonies} from './court-peony.js';
import {pavementTop} from './creek-crossings.js';
import {raisedPavement} from './outer-courts.js';
import {createSeededRng} from './bianliang-static-merge.js';

const types=4,soil=.372;
const {round,floor,cos,sin}=Math;
const cap=new T.CylinderGeometry(.103,.174,.109,8);
const rosette=new T.SphereGeometry(1,7,4);

function granite(m,w,d,rng){
  const {box,part}=m;
  m.solid(0,-.181,0,w,1.34,d,'peony');
  box(0x595140,0,.122,0,w-.046,.244,d-.046,STONE);
  box(0x4d3d2d,0,soil-.126,0,w-.581,.252,d-.581,10);
  const tones=[0x948774,0x908977,0x9a907c,0xa39882,0x928979];
  for(let side=0;side<4;side++){
    const length=(side%2?d:w)-.617;
    const count=round(length/1.211),step=length/count;
    const u=(side%2?w:d)*.5-.201;
    m.frame(0,0,0,half*side);
    box(0x686451,0,.214,u,length,.36,.316,STONE);
    box(0x86816f,0,.043,u,length,.066,.437,STONE);
    box(0xb4a58b,0,.093,u,length,.037,.416,STONE);
    for(let j=0;j<count;j++){
      const x=step*(j+.5-.5*count),tone=tones[floor(rng()*tones.length)];
      box(tone,x,.217,u+.014,step-.009,.205,.35,STONE);
      box(0x766d5c,x,.32,u+.009,step-.009,.04,.369,STONE);
      box(0xada18d,x,.363,u,step-.005,.099,.421,STONE);
      box(0x948a75,x,.421,u,step-.006,.028,.372,STONE);
      part(rosette,0x796f5f,x,.21,u+.188,.128,.073,.013,0,0,0,STONE);
      for(let k=0;k<6;k++){
        const a=k*Math.PI/3;
        part(rosette,0xb4a48a,x+.055*cos(a),.21+.036*sin(a),u+.196,
          .041,.021,.021,0,0,a,STONE);
      }
    }
  }
  m.reset();
  for(const i of signs)for(const j of signs){
    const x=i*(w*.5-.214),z=j*(d*.5-.214);
    box(0x998d76,x,.227,z,.462,.482,.462,STONE);
    box(0xb6aa8d,x,.459,z,.502,.074,.502,STONE);
    part(cap,0xa49881,x,.539,z,1,1,1,0,0,0,STONE);
  }
}

// Four living plant forms are shared by every border. Their stalks use
// identical seeds at both distances. Swapping geometry preserves transforms.
export function palaceFlowers(kit,ground){
  const donor=new T.Group();
  const bank=[false,true].map(coarse=>{
    const plant=courtPeonies(coarse);
    return Array.from({length:types},(_,i)=>plant(donor,0,0,0,5+i%3,717+19797*i));
  });
  return (x,z,y,w,d,seed)=>{
    if(ground.isWater(x,z,2.2))return;
    const base=y+Math.max(pavementTop(x,z),raisedPavement(x,z));
    const rng=createSeededRng(15127+1001*seed+x*1723-z*7351);
    return kit.landmark(x,base,z,0,7.507,'garden-peonies',()=>{
      const m=joinery(true);
      granite(m,w,d,rng);
      const poses=bank[0].map(()=>[]);
      const rows=round((d-1)/.957),cols=round((w-1)/1.125);
      for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
        const u=(w-1.367)*((i+.5+.202*(j%2?.91:-.91)+.282*(rng()-.5))/cols-.5);
        const v=(d-1.181)*((j+.5+.48*(rng()-.5))/rows-.5);
        const scale=.972+.374*rng()-.182*(u*u/(w*w)+v*v/(d*d));
        const pose=new T.Matrix4().makeRotationY(6.2831*rng());
        pose.scale(new T.Vector3(scale,scale*(.873+.175*rng()),scale));
        poses[floor(rng()*types)].push(pose.setPosition(u,soil-.014,v));
      }
      function bind(entry){
        const parts=poses.map((list,i)=>{
          const p=bank[1][i],mesh=new T.InstancedMesh(p.geometry,p.material,list.length);
          mesh.name='garden-blossoms';
          list.forEach((a,j)=>mesh.setMatrixAt(j,a));
          mesh.receiveShadow=true;
          mesh.visible=false;
          entry.add(mesh);
          return mesh;
        });
        let near=false;
        return viewer=>{
          const r2=(viewer.x-x)**2+(viewer.z-z)**2+((viewer.y??base)-base)**2;
          const next=r2<(near?37:32)**2;
          for(let i=0;i<types;i++){
            const mesh=parts[i];
            mesh.visible=r2<325**2;
            if(next!==near){
              mesh.geometry=bank[next?0:1][i].geometry;
              mesh.boundingSphere=null;
              mesh.castShadow=next;
            }
          }
          near=next;
        };
      }
      return {geometry:m.finish(),site:m.site,bind};
    });
  };
}
