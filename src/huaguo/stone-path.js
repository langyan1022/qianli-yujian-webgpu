import * as T from 'three/webgpu';
import { architecturalMesh } from '../world/architectural-mesh.js';
import { hewn } from '../world/river-craft.js';
import { isle,approachY,randomSource,lerp } from './survey.js';
import { crossing,court } from './footing.js';

const palette=[0x807763,0x878170,0x807a6c,0x8d8a72,0x797369,0x878479,0x777564,0x8c826e];
const toe=[0x50594b,0x5d5d4f,0x4b5a4b,0x535447,0x6b6652];
const signs=[-1,1];
const support=hewn(1,1,1,.064);
const cube=hewn(1,1,1,.096);

function blocks(m,group){
  const geom=m.finish();
  const obj=new T.Mesh(geom,group.material);
  obj.name='huaguo-'+group.name;
  obj.castShadow=obj.receiveShadow=true;
  group.root.add(obj);
  return obj;
}

function mountainStair(path,root,material){
  const {joints}=path;
  const chips=hewn(1,1,1,.045),flat=chips.attributes.position.array.slice();
  const rand=randomSource(6687);
  for(let section=0;section<joints.length-1;section+=168){
    const m=architecturalMesh();
    for(let i=section;i<Math.min(joints.length-1,section+168);i++){
      const a=joints[i],b=joints[i+1];
      const pt=chips.attributes.position;
      const edge=(j,k,sign)=>j[k]+sign*j['n'+k]*j.h*(.971+rand()*.029);
      const lx=edge(a,'x',-1),lz=edge(a,'z',-1),rx=edge(a,'x',1),rz=edge(a,'z',1);
      const end=(j,k,d)=>j[k]+d*j['n'+k]*j.h;
      for(let k=0;k<pt.count;k++){
        const u=.5-flat[k*3],v=flat[k*3+2]+.5;
        const x=lerp(lerp(lx,rx,u),lerp(end(b,'x',-1),end(b,'x',1),u),v);
        const z=lerp(lerp(lz,rz,u),lerp(end(b,'z',-1),end(b,'z',1),u),v);
        pt.setXYZ(k,x,a.y+(flat[3*k+1]-.5)*.646,z);
      }
      chips.computeVertexNormals();
      m.part(chips,palette[Math.floor(rand()*8)]);
      if(i%14===0||i%14===7){
        const s=i%14?-1:1;
        const x=a.x+a.nx*s*(a.h-.051),z=a.z+a.nz*s*(a.h-.051);
        m.part(support,toe[i%5],x,a.y-.062,z,.221,.692,.284,0,Math.atan2(a.nx,a.nz));
        if(i%42===0)m.part(cube,palette[i%8],x,a.y+.291,z,.297,.102,.326);
      }
    }
    blocks(m,{root,material,name:'heaven-stair-'+section});
  }
  chips.dispose();
}

// This causeway is older than the timber bridge in the scroll. Each
// cross-course leans with the arch, so the stones meet through the mist.
function causeway(m,colliders){
  const {x,half,start,end}=crossing;
  const d=(end-start)/58;
  const rand=randomSource(49108);
  const column=new T.CylinderGeometry(.116,.142,.453,8);
  const cap=new T.SphereGeometry(1,9,7);
  function row(z,j){
    const y=approachY(z);
    const pitch=Math.atan2(approachY(z-d*.5)-approachY(z+d*.5),d);
    const cut=(rand()-.5)*1.388;
    for(const s of signs){
      const w=half-cut*s;
      m.part(support,palette[Math.floor(rand()*8)],x+cut+s*w*.5,y-.105,z,w-.012,.212,d-.009,pitch);
    }
    m.box(toe[j%toe.length],x,y-.456,z,4.217,.593,d+.026,pitch);
    for(const s of signs){
      const a=x+s*(half-.097);
      m.part(support,palette[(j*7+5)%8],a,y-.088,z,.341,.382,d-.004,pitch);
      m.part(cube,toe[j%5],a,y-.451,z,.256,.379,d-.013,pitch);
      if(j%6!==0||z< -17||z>15)continue;
      m.part(cube,palette[j%8],a,y+.146,z,.433,.263,.453);
      m.part(column,0x807564,a,y+.466,z);
      m.part(support,palette[(j+1)%8],a,y+.679,z,.351,.134,.356);
      m.part(cap,0x87826b,a,y+.849,z,.116,.151,.116);
      m.part(cap,0x585c4e,a,y+.731,z,.164,.073,.164);
    }
  }
  for(let i=0;i<58;i++)row(start+(i+.5)*d,i);
  for(const s of signs){
    for(let k=0;k<6;k++){
      const z=-14+k*5.11;
      colliders.push({type:'box',tag:'jade-causeway-parapet',
        min:[x+s*2.058-.16,approachY(z)-.338,z-2.5],
        max:[x+s*2.058+.16,approachY(z)+.851,z+2.5]});
    }
    for(let j=12;j<48;j+=6){
      const z=start+(j+.5)*d;
      m.strut([x+s*2.075,approachY(z)+.614,z],[x+s*2.075,approachY(z+6*d)+.614,z+6*d],.109,.104,0x776f5b);
    }
  }
  for(let j=0;j<=6;j++){
    const z=-15.25+j*5.108,h=approachY(z);
    const n=Math.ceil((h-8.03)/.384);
    for(let k=0;k<n;k++){
      const y=h-.77-(k+.5)*.384;
      const w=4.19+(k>4?.148:0);
      for(const s of signs)m.part(support,toe[(k+j+(s+1))%5],x+w*.25*s,y,z,w*.497,.375,1.149+(k%3)*.034);
    }
    for(const s of signs)for(let k=0;k<3;k++)
      m.part(support,palette[(j+k*2)%8],x,h-.806-k*.262,z+s*(.864-k*.282),4.406,.26,.814);
  }
  column.dispose();cap.dispose();
}

function terrace(m){
  // Two overlapping courses form a low round dais, with a worn joint
  // pattern radiating outwards from its centre.
  const form=new T.CylinderGeometry(1,1,1,72);
  for(let j=0;j<2;j++){
    const w=court.r-j*.532;
    m.part(form,0x70695d,court.x,isle.floor+.081+j*.163,court.z,w,.166,w);
  }
  const rand=randomSource(111);
  for(let i=0;i<42;i++){
    const a=i*Math.PI/21;
    m.part(support,palette[Math.floor(rand()*8)],court.x+Math.sin(a)*5.65,isle.floor+.115,court.z+Math.cos(a)*5.65,
      .828,.102,.522,0,a);
  }
  form.dispose();
}

export function buildStoneTrail(root,path,mat,colliders){
  mountainStair(path,root,mat);
  const m=architecturalMesh(),rand=randomSource(13579);
  causeway(m,colliders);
  terrace(m);
  function paving(x,z,w,d,angle=0){
    m.part(support,palette[Math.floor(rand()*8)],x,isle.floor-.169,z,w,.335,d,0,angle);
  }
  const count=42;
  for(let i=0;i<count;i++){
    const d=(48.728-crossing.end)/count,z=crossing.end+(i+.5)*d;
    const cut=(rand()-.5)*.915;
    for(const s of signs){
      const w=1.796-cut*s;
      paving(4.5+cut+s*w*.5,z,w-.012,d-.008);
    }
  }
  for(let i=0;i<22;i++){
    const x=6.292+(i+.5)*.742;
    for(const s of signs)paving(x,31+.746*s,.729,1.478);
  }
  return blocks(m,{root,material:mat,name:'cloud-causeway'});
}
