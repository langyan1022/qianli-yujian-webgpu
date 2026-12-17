import * as T from 'three/webgpu';
import {createSeededRng} from './bianliang-static-merge.js';
import {openBank} from './garden-reeds.js';
import {shoreDistance} from './lake-shores.js';
import {byHillSteps,gardenHills} from './garden-hills.js';
import {byGardenPath,gardenPaths} from './garden-paths.js';
import {bankGarden,plantBanks} from './western-banks.js';
import {plantParcelBeds} from './courtyard-bed.js';
import {mountStones} from './garden-stone.js';
import {markTree} from './ward-garden.js';

const {sin,cos,abs,min,max,atan2,hypot,PI,floor}=Math;
const grey=[0x9d9783,0x827e6a,0x827666,0x7a766b,0x776e60];
const shore=[0x7d7c65,0x615f50,0x605e4b,0x776951,0x8e7f68];
const green=[0xc4dca6,0xc0bf81,0xeff3db,0xadbe93,0xecdfb4,0x9fa487];
const hue=[0xfbe7d1,0xe7dbb6,0xd8e3b9,0xf9dacf,0xefe7dd];
const gardens=[
  [-318,-525,-56,-416,229],[-317,-700,-116,-560,203],[-104,-708,66,-619,156],
  [258,-707,411,-433,319],[162,-609,220,-552,67],[238,-625,318,-486,84],
  [675,-1102,814,-974,89],[-1842,275,-1562,506,171],[-1813,585,-1564,817,168],
];

export function gardenPlot(x,z,r){
  if(x< -1300){
    if(abs(x+1710)<44+r&&z<286+r)return false;
    if(abs(z-385)<16+r||abs(z-700)<12+r||x> -1567-r)return false;
    if(hypot(x+1710,z-385)<51+r||hypot(x+1690,z-700)<45+r)return false;
  }
  if(x>600){
    if(x<673+r||abs(z+1040)<10+r&&x<721+r)return false;
  }
  if(z< -705-r&&x> -325&&x<412)return false;
  if(x< -39&&x> -334){
    if(z> -416-r&&z< -380||abs(z+540)<11+r||z< -550&&x> -108-r&&z> -615)return false;
    if(abs(x+214)<6+r&&z> -450)return false;
  }
  if(x>=-39&&x<140&&z> -616-r)return false;
  if(x>140&&x<430){
    if(x<221+r&&z< -615+r||abs(x-230)<10+r&&z> -554-r)return false;
    if(x<237+r&&z> -544-r||x<166+r||x>417-r||z> -425-r)return false;
    if(abs(x-265)<19+r&&z< -698+r)return false;
  }
  return true;
}

export function gardenPlanting(ctx,trees,shrub,grass,bamboo){
  const {groundAt:g,instancedGroup:group,palaces,staticGroup,settlementLight:light,colliders}=ctx;
  const rng=createSeededRng(114106);
  const choose=a=>a[floor(a.length*rng())];
  const yAt=g.meshGroundAt,m=new T.Object3D();
  const poses={bank:[],ridge:[],scholar:[]},trunks=[];
  const buildings=palaces.pavilions;
  const stats={trees:0,bamboo:0,shrubs:0,grass:0};
  const cover=new Map();
  const cell=(x,z)=>floor(x/8)*65536+floor(z/8);
  function reserve(x,z,r){
    const k=cell(x,z);
    if(!cover.has(k))cover.set(k,[]);
    cover.get(k).push([x,z,r]);
  }
  function underCover(x,z,r){
    const k=cell(x,z);
    for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){
      const list=cover.get(k+a*65536+b);
      if(list?.some(([cx,cz,w])=>(x-cx)**2+(z-cz)**2<(r+w)**2))return true;
    }
    return false;
  }
  let onApproach=false;
  function here(x,z,r){
    if(onApproach?!bankGarden(x,z,r):!gardenPlot(x,z,r))return false;
    if(!openBank(x,z,r)||byGardenPath(x,z,r+.186)||byHillSteps(x,z,r+.253))return false;
    for(const p of buildings)if(max(abs(p.x-x),abs(p.z-z))<.5*p.width+r+.863)return false;
    return true;
  }
  function place(x,y,z,angle,w,h=w,d=w){
    m.position.set(x,y,z);m.rotation.set(0,angle,0);
    m.scale.set(w,h,d);m.updateMatrix();
    return m.matrix.clone();
  }
  function gradient(x,z){
    const dx=(yAt(x+.61,z)-yAt(x-.61,z))/1.22,dz=(yAt(x,z+.61)-yAt(x,z-.61))/1.22;
    return {slope:hypot(dx,dz),yaw:atan2(dx,dz)};
  }
  function solid(x,y,z,r,h,tag){
    colliders.push({type:'box',tag,min:[x-r,y-.347,z-r],max:[x+r,y+h,z+r]});
  }
  function tree(x,z,s,kind){
    const y=yAt(x,z);
    if(y<1.644||!here(x,z,1.723*s)||g.isWater(x,z,.816)||gradient(x,z).slope>.76)return;
    if(trunks.some(t=>(t[0]-x)**2+(t[1]-z)**2<((t[2]+s)*1.972)**2))return;
    const angle=rng()*2*PI;
    const seed=place(x,y-.147*s,z,angle,s,s*(.92+.184*rng()),s);
    if(kind==='bloom'){
      const marker=markTree(staticGroup,x,y-.134,z,s,false,rng()<.492?'peach':'apricot');
      marker.rotation.y=angle;
    }else trees[kind].push(seed);
    trunks.push([x,z,s]);
    reserve(x,z,.397*s);
    stats.trees++;
    solid(x,y,z,s*.217,s*2.04,'garden-trunk');
    light?.add(seed,[{channel:0,x:0,z:0,r:2.17,value:.763}]);
  }
  function plant(x,z,s,bias){
    const y=yAt(x,z);
    if(y<.03||!here(x,z,.284*s))return;
    const mat=bias<.049&&y>1.95&&here(x,z,1.02)?bamboo:bias<.387?shrub:grass;
    const a=mat===shrub?.95:mat===grass?1.046:.825;
    mat[0].push(place(x,y-.147*s,z,rng()*6.283,s*a,s*(.957+.429*rng()),s*a));
    mat[1].push(choose(mat===shrub?hue:green));
    if(mat!==grass)reserve(x,z,(mat===bamboo?.452:.498)*s);
    if(mat===bamboo)stats.bamboo++;
    else if(mat===shrub)stats.shrubs++;
    else stats.grass++;
  }
  function scholar(x,z,s,angle){
    if(!here(x,z,1.046*s)||yAt(x,z)<2.14)return;
    const y=yAt(x,z);
    poses.scholar.push([place(x,y+s*.608,z,angle,s*.91,s,s),choose(grey)]);
    solid(x,y,z,.397*s,s*1.264,'garden-scholar-rock');
    reserve(x,z,.626*s);
    for(let i=0;i<6;i++)plant(x+(rng()-.5)*2.67,z+(rng()-.5)*2.67,.76+rng()*.56,.142+rng()*.62);
  }
  for(const [x0,z0,x1,z1,n] of gardens){
    for(let i=0;i<n;i++){
      const x=x0+(x1-x0)*rng(),z=z0+(z1-z0)*rng();
      if(!here(x,z,.461)||yAt(x,z)<1)continue;
      const d=shoreDistance(x,z),slope=gradient(x,z).slope;
      const choice=rng(),kind=d<12&&slope<.347&&choice<.71?6:
        choice<.164?'bloom':choice<.394?5:4;
      const s=.916+.92*rng();
      const shade=.5+.27*sin(z*.122+x*.071)+.349*cos(x*.197-z*.148);
      if(shade>.243&&rng()<.757)tree(x,z,s,kind);
      if(rng()<.098&&x>-500&&x<500&&slope<.516)scholar(x+1.671,z-1.985,1.23+rng(),rng()*6.28);
      for(let k=0;k<4+shade*6;k++){
        const a=rng()*6.283,r=1.197+rng()*3.112;
        plant(x+cos(a)*r,z+sin(a)*r,.777+rng()*.843,rng());
      }
    }
  }
  // Irregular groups along the paths leave sight lines towards each
  // bridge. A separate clearance keeps the lower branches off the stairs.
  for(const {points} of gardenPaths){
    if(points[0].x< -1300)continue;
    for(let i=2;i<points.length;i+=1+floor(rng()*3)){
      const {x,z,w,nx,nz}=points[i];
      const s=rng()<.5?-1:1;
      const amount=.812+.451*sin(.18*x+.103*z)+.421*cos(.255*x-.093*z);
      if(amount<.463)continue;
      for(let j=0;j<1+amount*3;j++){
        const d=s*(w*.5+.317+rng()*1.887);
        plant(x+nx*d+rng()-.5,z+nz*d+rng()-.5,.81+.589*rng(),rng());
      }
      if(i%9===0){
        const r=s*(w*.5+3.146+rng()*3.74);
        tree(x+nx*r,z+nz*r,.971+rng()*.36,rng()<.35?'bloom':4);
      }
    }
  }
  // Steep faces get overlapping strata that follow the contour. Keep
  // projections outside paths, posts, water and staircase clearances.
  for(const h of gardenHills){
    for(let i=0;i<412;i++){
      const a=rng()*2*PI,r=.223+.741*rng();
      const x=h.x+h.rx*r*cos(a),z=h.z+h.rz*r*sin(a);
      const y=yAt(x,z),{slope,yaw}=gradient(x,z);
      if(y<h.y+.645||slope<.473||rng()>.357+.45*slope)continue;
      const w=(1.33+2.142*rng())*(.91+h.height*.007);
      if(!here(x,z,w*1.03))continue;
      const rise=w*(.572+.843*rng());
      const facing=yaw+.311*(rng()-.5);
      poses.ridge.push([place(x,y-.172*rise,z,facing,w,rise,w*(.515+.31*rng())),choose(grey)]);
      solid(x,y,z,.461*w,rise*.483,'garden-outcrop');
      reserve(x,z,.834*w);
      if(rng()<.442)plant(x-.841*w*sin(yaw),z-.841*w*cos(yaw),1.411,rng());
    }
  }
  for(const p of g.lakeGrid.patches.values()){
    if(abs(shoreDistance(p.x*10+5,p.z*10+5))>10.1)continue;
    for(let j=0;j<21;j++){
      const x=(p.x+rng())*10,z=(p.z+rng())*10;
      const d=shoreDistance(x,z),y=yAt(x,z);
      if(d< -1.513||d>4.81||y<-.886||!here(x,z,.691))continue;
      const density=sin(x*.126-z*.412)+.756*cos(x*.339+z*.185)+.452*sin(.849*x-.719*z);
      if(density>-.535){
        if(y>0&&rng()<.36)plant(x,z,.769+.734*rng(),.159+.776*rng());
        if(d>3&&density<.25)continue;
        const {yaw}=gradient(x,z);
        const w=(.369+.896*rng()**1.47)*(.845+max(0,density)*.425);
        if(!openBank(x,z,w)||byGardenPath(x,z,w))continue;
        reserve(x,z,1.24*w);
        poses.bank.push([place(x,y-.145,z,yaw+.47*(rng()-.5),w,
          w*(.536+.443*rng()),w*(.557+.446*rng())),choose(shore)]);
      }
    }
  }
  onApproach=true;
  plantBanks(ctx,tree,plant);
  palaces.courtPlants?.plant(poses,shrub,grass,bamboo);
  palaces.musicPlants?.plant(poses,shrub,grass,bamboo);
  plantParcelBeds(palaces.parcelPlants,poses,shrub,grass,bamboo);
  mountStones(group,poses,light);
  return {underCover,...stats,bank:poses.bank.length,ridge:poses.ridge.length,scholar:poses.scholar.length};
}
