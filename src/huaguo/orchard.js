import {petalDensity} from '../tsl/seasonal-foliage.js';
import * as T from 'three/webgpu';
import {attribute, positionLocal, vec3, fract, sin, cos} from 'three/tsl';
import {orchardTree} from '../world/orchard-tree.js';
import {orchardMaterials} from '../tsl/orchard-node.js';
import {plantBlossoms,petalDrifts} from '../world/blossom-grove.js';
import {riverbankPlants,riverbankTree} from '../world/riverbank-trees.js';
import {gardenFoliage} from '../world/riverbank-foliage.js';
import {copies} from '../world/river-craft.js';
import {islandView} from './island-view.js';
import {SONG_TERRAIN_TIME_UNIFORM as clock} from '../tsl/terrain-foliage-node.js';
import {isle,curtainZ,headwater,waterLevel,noise,randomSource,TAU,riverWidth,riverX,riverY} from './survey.js';
import {stones} from './rock-garden.js';
import {distantGroves,seaStacks} from './sea-stacks.js';

const {abs,hypot,cos:C,sin:S}=Math;

export function peachGeometry(){
  const g=new T.SphereGeometry(1,14,10);
  const p=g.attributes.position,colors=[],c=new T.Color();
  const gold=new T.Color(0xffcd83),flush=new T.Color(0xe03a41);
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    const crease=Math.exp(-x*x*37)*Math.max(0,z),w=1+y*.146-.104*crease;
    const tip=Math.max(0,-y)**6,stem=Math.max(0,y)**5;
    p.setXYZ(i,x*w+.086*tip,y*.976-.17*tip-.235*stem-.048*crease,z*w*.984);
    c.copy(gold).lerp(flush,T.MathUtils.clamp(.5-.488*y+.23*z+.13*x,0,1));
    c.multiplyScalar(1.054-.23*crease-stem*.339+.049*S(i*12.731));
    colors.push(c.r,c.g,c.b);
  }
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.computeVertexNormals();
  return g;
}

export const peachSkin=()=>new T.MeshStandardMaterial({vertexColors:true,roughness:.772});

function fallingPetals(root,rnd){
  const p=[],indices=[],col=[],offset=[];
  const count=376;
  for(let i=0;i<count;i++){
    const x=4.5+(rnd()+rnd()-1)*22.87,z=18.2+rnd()*38.8;
    const t=rnd(),w=.012+rnd()*.022;
    for(const [u,v,k] of [[-.9,0,0],[.36,-.59,.155],[1,-.24,.197],[.85,.4,.234],[.21,.65,.098]]){
      p.push(u*w,v*w,k*w);
      col.push(.979,.357+.493*t,.517+.426*t);
      offset.push(x,z,t,i*5.79);
    }
    const a=i*5;
    indices.push(a,a+1,a+2,a,a+2,a+3,a,a+3,a+4);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  g.setAttribute('color',new T.Float32BufferAttribute(col,3));
  g.setAttribute('origin',new T.Float32BufferAttribute(offset,4));
  g.setIndex(indices);
  const seed=attribute('origin','vec4');
  const age=fract(seed.z.add(clock.mul(.091)));
  const swing=seed.w.add(clock.mul(2.221));
  const roll=seed.w.sub(clock.mul(3.62));
  const dim=sin(age.mul(Math.PI)).mul(1.42).min(1);
  const v=positionLocal.mul(dim);
  const turn=vec3(v.x,v.y.mul(cos(roll)).sub(v.z.mul(sin(roll))),v.y.mul(sin(roll)).add(v.z.mul(cos(roll))));
  const tilt=vec3(turn.x.mul(cos(swing)).add(turn.z.mul(sin(swing))),turn.y,turn.z.mul(cos(swing)).sub(turn.x.mul(sin(swing))));
  const m=new T.MeshBasicNodeMaterial({side:T.DoubleSide,vertexColors:true});
  m.positionNode=vec3(seed.x.add(sin(swing).mul(.223)).add(age.mul(4.91)),
    age.mul(-5.789).add(19.861).add(cos(swing).mul(.127)),seed.y.add(cos(swing).mul(.324))).add(tilt);
  const o=new T.Mesh(g,m);
  o.name='huaguo-windborne-petals';
  g.boundingSphere=new T.Sphere(new T.Vector3(5,17,37),39);
  root.add(o);
  return o;
}

// Keep real trunks over the trail and use silhouettes only on distant
// cliffs. Bank stones, ground cover and canopies all use the same relief.
export function peachGroves(root,land,trail,rock,colliders){
  const rnd=randomSource(73524),{ground}=land;
  const groves=new T.Group();
  groves.name='huaguo-peach-woods';
  root.add(groves);
  const banks=stones(groves,rock,'island-stones',6318);
  const ranges=[],frame=new T.Object3D(),vec=new T.Vector3();
  const {bark,crown}=orchardMaterials();
  const foliage=gardenFoliage();
  const sils=seaStacks(root,false,rock);
  const trunks={type:'trunkGrid',tag:'huaguo-wood',cell:12,cells:new Map()};
  const occupied=[];
  function trunk(x,y,z,r,h){
    const key=Math.floor(x/12)+','+Math.floor(z/12);
    if(!trunks.cells.has(key))trunks.cells.set(key,[]);
    trunks.cells.get(key).push(x,z,y-.28,y+h,r);
    occupied.push([x,z,r]);
  }
  function pose(x,y,z,yaw,size){
    frame.position.set(x,y,z);
    frame.rotation.set(0,yaw,0);
    frame.scale.setScalar(size);
    frame.updateMatrix();
    return frame.matrix.clone();
  }
  function reserved(x,z,pad){
    return (z>=-19-pad&&z<49+pad&&abs(x-4.5)<2.15+pad)
      ||(x>6-pad&&x<22.54&&abs(z-31)<1.52+pad)
      ||!!trail.projection(x,z,1.51+pad)
      ||hypot(x-isle.summitX,z-isle.summitZ)<6.18+pad;
  }
  for(let i=0;i<13100;i++){
    const x=rnd()*394-197,z=rnd()*394-211,y=ground(x,z);
    if(y<waterLevel(x,z)+.27||abs(x)<19&&z> -68&&z<19||reserved(x,z,5.4))continue;
    if(abs(x-3)<35&&z> -7&&z<64||abs(y-ground(x+2,z))>4.64||abs(y-ground(x,z+1.9))>3.61)continue;
    if(noise(.073*x,.079*z)<-.479)continue;
    const bl=(x-31)**2+(z-37)**2<1712||(x+38)**2+(z-11)**2<1168;
    const tint=bl&&rnd()>.21?(i%3?0xfc9288:0xffd7c1):null;
    sils.push([x,y-.27,z,1.127+rnd()*3.185,tint]);
  }
  for(let i=0;i<810;i++){
    const x=rnd()*119-61;
    if(abs(x)<15.3)continue;
    const z=curtainZ(x);
    const foot=ground(x,z+.76),brow=ground(x,z-.97);
    if(brow>foot+4.2)sils.push([x,foot+rnd()*(brow-foot),z-.443+abs(x)*.013,1.012+rnd()*2.639]);
  }
  const horizon=distantGroves(root,sils);

  const ripe=[],blossom=[[],[],[],[]],sugars=[],willows=[],pollen=[];
  const habits=['ancient','prime','sapling','twin'],height=[3.66,3.86,3.61,3.84];
  const fruitTree=orchardTree('fruit','ancient');
  function peach(x,z,h,kind,yaw){
    const y=ground(x,z)-.091;
    if(y<waterLevel(x,z)+.264||reserved(x,z,.648))return;
    if(occupied.some(([a,b])=>(x-a)**2+(z-b)**2<9.34))return;
    trunk(x,y,z,h*(kind===0?.069:.051),h*.571);
    if(kind<4){
      blossom[kind].push(pose(x,y,z,yaw,h/height[kind]));
      if(z>15&&z<58&&abs(x-4.5)<19){
        for(let j=0;j<4;j++){
          const u=x+(rnd()-.5)*4.7,v=z+(rnd()-.5)*3.7;
          if(!reserved(u,v,.56)&&abs(ground(u+.5,v)-ground(u-.5,v))<.19)
            pollen.push(pose(u,0,v,rnd()*TAU,.628+rnd()*.613));
        }
      }
    }else{
      ripe.push([x,y,z,yaw,h]);
      const tree=pose(x,y,z,yaw,h);
      for(const a of fruitTree.fruitSites){
        if(rnd()<.281)continue;
        vec.fromArray(a).applyMatrix4(tree);
        const r=.087+rnd()*.067;
        sugars.push([vec.x,vec.y-r*.716,vec.z,rnd()*TAU,r,undefined,rnd()*.564-.282,rnd()*.446-.223]);
      }
    }
  }
  for(const [x,z,h,t] of [[.672,39.26,7.94,0],[8.44,38.23,6.44,4],[.78,34.42,5.86,4],
    [8.1,33.96,7.81,3],[.66,30.36,6.43,1],[8.74,26.36,6.26,1],[.39,23.3,7.689,0],
    [10.04,20.61,6.92,4],[8.81,45.147,7.929,3],[.4,44.93,6.211,3],
    [14.3,27.72,7.14,4],[17.12,34.68,6.9,0]])peach(x,z,h,t,rnd()*TAU);
  for(let i=0;i<996;i++){
    const x=rnd()*62-29,z=rnd()*67-4;
    if(abs(ground(x+.8,z)-ground(x-.8,z))>.816||noise(x*.21,z*.188)<-.269)continue;
    peach(x,z,4.174+rnd()*3.791,Math.floor(rnd()*4.67),rnd()*TAU);
  }
  for(const [i,mats] of blossom.entries()){
    for(const mesh of plantBlossoms(groves,habits[i],mats,mats.map(()=>Math.floor(rnd()*4))))
      mesh.castShadow=mesh.name.endsWith('-trunks');
  }
  copies(groves,'huaguo-peach-bark',fruitTree.trunk,bark,ripe,true);
  copies(groves,'huaguo-peach-leaves',fruitTree.crown,crown,ripe,false);
  ranges.push({mesh:copies(groves,'huaguo-ripe-peaches',peachGeometry(),peachSkin(),sugars,false),range:59});
  for(let i=0;i<28;i++){
    const a=rnd()*1.48;
    pollen.push(pose(4.5+(i%2?1:-1)*(1.47-rnd()*.716),0,20+rnd()*27,rnd()*TAU,.32+a*.247));
  }
  const litter=petalDrifts(pollen,(x,z)=>land.surface(x,z,isle.floor));
  groves.add(litter);
  const petals=fallingPetals(groves,rnd);

  const grass=[],low=[],bamboo=[];
  const tuft=(x,z,s)=>{
    const y=ground(x,z);
    if(reserved(x,z,-.057)||y<waterLevel(x,z)-.067||abs(y-ground(x+.25,z))>.348)return;
    const shrub=rnd()<.099;
    (shrub?low:grass).push([x,y-.04,z,rnd()*TAU,(shrub?.976:.572)*s*(.465+rnd()*.717)]);
  };
  for(let i=0;i<3266;i++){
    const x=rnd()*61-26,z=rnd()*58+2;
    if(noise(x*.356,z*.426)<-.09)continue;
    for(let j=0;j<4;j++)tuft(x+rnd()*.582,z+rnd()*.744,1.326);
  }
  for(let i=0;i<934;i++){
    const q=trail.joints[Math.floor(rnd()*trail.steps)];
    const s=(rnd()<.5?-1:1)*(q.h+.231+rnd()*1.79);
    const x=q.x+q.nx*s,z=q.z+q.nz*s;
    tuft(x,z,1.381);
    tuft(x+.149,z+.324,1.133);
    if(i%6===1&&abs(s)>2&&!reserved(x,z,.522))banks.put(x,ground(x,z)-.09,z,.426,.347+rnd()*.332,.427,rnd()*TAU);
    if(i%9===3&&abs(s)>2.32&&!reserved(x,z,1.01)&&q.y<185){
      const h=4.2+rnd()*3.15;
      const y=ground(x,z);
      willows.push([x,y-.187,z,rnd()*TAU,h/4.48]);
      trunk(x,y,z,.218,h*.55);
    }
  }
  for(let i=0;i<652;i++){
    const b=i<308,t=rnd()*TAU;
    const z=b?S(t)*20.46-1.1:17+rnd()*128;
    const x=b?C(t)*20.83-2.41:riverX(z)+(i%2?1:-1)*riverWidth(z);
    const a=x+(rnd()-.42)*4.45;
    const y=ground(a,z);
    if(reserved(a,z,1.117)||z<curtainZ(a)+.5)continue;
    const w=.195+rnd()**2*.93;
    if(y>(b?isle.pool:riverY(z))+.763&&w>.54)continue;
    banks.put(a,y-.092,z,w,w*.749,w*1.13,t,.527*rnd(),-.35*rnd());
    if(w>.606)trunk(a,y,z,w*.819,w*.59);
    for(let j=0;j<3;j++)tuft(a+rnd(),z+rnd(),1.382);
    if(i%7===1&&y>waterLevel(a,z)&&!reserved(a,z,3.1)&&abs(a)>14.6){
      const h=6.57+rnd()*4.47;
      willows.push([a,y-.09,z,rnd()*TAU,h/4.48]);
      trunk(a,y,z,h*.041,h*.513);
    }
  }
  for(let i=0;i<196;i++){
    const z=-21.61-rnd()*34.23,q=headwater(z);
    const k=rnd(),s=i%2?1:-1;
    const x=q.x+s*(q.half+(k-.436)*7.22);
    const y=ground(x,z);
    if(z<curtainZ(x)-.62){
      const h=.315+rnd()**2*1.583;
      banks.put(x,y,z,h*.917,h*1.26,h*1.316,rnd()*TAU,rnd()*.418);
      if(h>.493)trunk(x,y,z,h*.776,h*1.222);
    }
  }
  for(let i=0;i<72;i++){
    const x=26.64+5.53*S(i*.06)+rnd()*5.53,z=16+2.63*S(i*.141)+rnd()*4.87;
    if(!reserved(x,z,2.4))bamboo.push([x,ground(x,z)-.081,z,rnd()*TAU,.821+rnd()*.586]);
  }
  const willow=riverbankTree('willow',true,'stream');
  copies(groves,'huaguo-willow-trunks',willow.trunk,bark,willows,true);
  copies(groves,'huaguo-willow-leaves',willow.crown,foliage,willows,false);
  for(const [kind,sites,r] of [['grass',grass,35],['shrub',low,47],['bamboo',bamboo,61]]){
    if(sites.length)ranges.push({mesh:copies(groves,'huaguo-'+kind,riverbankPlants(kind),foliage,sites,false),range:r});
  }
  banks.finish();
  colliders.push(trunks);
  const {update:select,stats}=islandView(root,ranges,horizon);
  function update(camera,sun){
    select(camera,sun);
    const flowers=petalDensity();
    litter.visible=petals.visible=flowers>.04;
    petals.geometry.setDrawRange(0,Math.floor(petals.geometry.index.count/9*flowers)*9);
    litter.count=Math.round(litter.instanceMatrix.count*flowers);
  }
  return {groves,update,stats,fruits:sugars.length,blossomCount:blossom.flat().length};
}
