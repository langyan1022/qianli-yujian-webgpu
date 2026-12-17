import * as T from 'three/webgpu';
import {joinery,signs} from '../world/landmark-joinery.js';
import {stoneBorder,humus,mound} from './court-borders.js';
import {createSeededRng} from './bianliang-static-merge.js';
import {markTree} from './ward-garden.js';
import {musicCourt as site} from './music-plan.js';

const {cos,sin,PI}=Math,base=site.y+site.ground;
const grey=[0x706d5f,0x736e5c,0x807868,0x827f72,0x75756b];
const green=[0xc8d09e,0xcad5ba,0xabb592,0xb1bd87,0xacc089];

// These sit on the same ground and share the same plant and stone
// batches as the royal gardens. Keep the walks to the six stairs clear.
export function greenRooms({palaces,staticGroup},yard,peonies){
  const shelves=[],tufts=[],canes=[],bushes=[];
  const rng=createSeededRng(592741);
  const pick=tones=>tones[Math.floor(rng()*tones.length)];
  function bed(x,z,w,d,cut,kind,index){
    const seed=2401+49*index;
    const m=joinery(true),h=mound(w,d,cut,seed);
    const mx=x+site.x,mz=z+site.z;
    const pose=(u,v,lift,yaw,a,b,c)=>new T.Matrix4().makeRotationY(yaw)
      .scale(new T.Vector3(a,b,c)).setPosition(mx+u,base+h(u,v)+lift,mz+v);
    const plant=(u,v,n,i,s)=>peonies(yard,x+u,site.ground+h(u,v)-.052,z+v,n,seed+13*i,s);
    stoneBorder(m,w,d,cut,rng);
    humus(m,w,d,cut,h,0x5e5236);
    if(kind==='stone'){
      const [scale,yaw,aspect]=[[1.947,-.39,.761],[1.675,-.711,1.08],
        [2.246,.326,.677],[1.997,.811,.983]][index];
      const top=scale*1.32+.058;
      const mass=pose(0,0,scale*.486,yaw,aspect*scale,scale,.871*scale);
      const tilt=new T.Matrix4().makeShear(0,0,index%2?.167:-.127,.036,0,0);
      shelves.push(['scholar',mass.multiply(tilt),pick(grey)]);
      m.solid(0,.237,0,1.468,top+.085,1.257,'rock');
      for(let i=0;i<10;i++){
        const a=i*PI*.2+.217,v=sin(a),u=cos(a);
        const r=.85+.34*rng(),s=.26+.345*rng();
        shelves.push(['ridge',pose(u*r,v*r,-.085,a,s,s*(.62+.59*rng()),s*.745),pick(grey)]);
      }
      for(let i=0;i<13;i++){
        const a=i*2*PI/13+.171,r=1.628+rng()*.339;
        plant(cos(a)*r,sin(a)*r,5+Math.floor(3*rng()),i,.888+rng()*.473);
      }
    }else if(kind==='peony'){
      for(let i=0;i<6;i++){
        const a=i*PI/3+.13;
        plant(.687*cos(a),.687*sin(a),6,i,1.187);
      }
      plant(0,0,7,7,1.503);
    }else{
      // Apricot shade, bamboo and low hummocks behind the seats.
      const species=index%2?'apricot':'broadleaf';
      const u=.14*Math.sign(x),v=index%2?.773:-.584;
      markTree(staticGroup,mx+u,base+h(u,v)-.127,mz+v,1.413+.214*rng(),false,species);
      m.solid(u,.167,v,.641,5.287,.641,'trunk');
      for(let i=0;i<4;i++){
        const x=.423*(rng()-.5),z=-1.813+1.208*i;
        if(Math.abs(z-v)<.783)continue;
        const s=.816+.431*rng();
        canes.push([pose(x,z,-.097,rng()*PI,.754*s,1.105*s,.812*s),pick(green)]);
        bushes.push([pose(x*.92,z+.117,-.092,rng()*PI,.77,.87,.81),0xcac7a3]);
      }
    }
    const n=Math.floor(w*d*1.89);
    for(let i=0;i<n;i++){
      const u=(rng()-.5)*(w-1.451),v=(rng()-.5)*(d-1.451);
      if(kind==='stone'&&u*u+v*v<1.736)continue;
      const s=.71+.571*rng();
      tufts.push([pose(u,v,-.047*s,rng()*PI,s,s*.858,s),pick(green)]);
    }
    palaces.landmark(mx,base,mz,0,Math.hypot(w,d)*.5+.472,'music-'+kind+'-bed',
      ()=>({geometry:m.finish(),site:m.site,plan:{w,d,cut}}));
  }
  for(const [i,s] of signs.entries()){
    bed(s*23.5,25,5.811,5.816,1.256,'stone',i);
    bed(s*23.5,-13.328,5.683,5.426,1.169,'stone',i+2);
    bed(s*11.2,-12.6,3,3,.683,'peony',i+4);
    bed(s*30.611,-3.528,3.233,5.566,.604,'shade',i+6);
    bed(s*30.611,11.484,3.233,5.566,.604,'shade',i+9);
    palaces.censer(site.x+s*10.312,base+.012,site.z+26.632,.754);
  }
  palaces.musicPlants={plant(stones,shrub,grass,bamboo){
    for(const [name,pose,color] of shelves)stones[name].push([pose,color]);
    for(const [list,batch] of [[bushes,shrub],[tufts,grass],[canes,bamboo]]){
      for(const [pose,color] of list){batch[0].push(pose);batch[1].push(color);}
    }
  }};
}
