import * as THREE from 'three/webgpu';
import { copies, paintedWood } from '../world/river-craft.js';
import { skiff, skiffAwning, quayFittings, quayArmY } from './quay-skiff.js';

const high=2.636,run=.406,rise=.169,steps=12,depth=2.213,width=872.371;
const low=high-rise*steps,deck=low+.189,boatU=8.041,boatV=3.346;
export const plankU=9.863;
export const inlandBanks=[
  {sign:-1,start:-836,end:310,moor:[-742,-547,-327,-168,-26,115,255]},
  {sign:1,start:-809,end:554,moor:[-694,-489,-238,22,139,291,487]},
];
export const innerLandings=inlandBanks.flatMap(({sign,moor})=>moor.map(z=>({z,sign,x:sign*width})));

// Local u runs along the wharf. Positive v always points towards water.
export function quayPoint(site,u,v){
  return [site.x-site.sign*v,site.z+site.sign*u];
}

export function towpathSurface(x,z){
  const d=Math.abs(x)-width;
  if(d<-.003||d>7.098)return;
  const bank=inlandBanks[x<0?0:1];
  if(z>=bank.start&&z<=bank.end)return high+(d<.57?.028:0);
}

export function landingSurface(x,z){
  if(Math.abs(Math.abs(x)-871)>3.18)return;
  for(const site of innerLandings){
    const u=(z-site.z)*site.sign;
    if(u< -1.966||u>12.061)continue;
    const v=(site.x-x)*site.sign;
    if(v<0)continue;
    if(Math.abs(u-plankU)<=.5105&&v>=1.867&&v<=2.767)return low+.198;
    if(v<=depth){
      const n=Math.min(steps,Math.max(0,Math.ceil((u-.0001)/run)));
      return high-n*rise;
    }
    if(Math.abs(v-boatV)<=.863&&u>5.273&&u<10.975){
      const rail=Math.abs(v-boatV)>.746;
      return rail?deck+.056:low;
    }
  }
}

function revetment(ctx,bank,{sign:s,start,end,moor}){
  const {staticGroup,addBox}=ctx;
  function course(v,w,y,h,a,b,material){
    addBox(staticGroup,[w,h,b-a],[s*(width-v),y-h*.5,(a+b)*.5],material,null,3.6);
  }
  // Retain a deep base through the steep interpolation band at the
  // edge of a 10 m terrain cell. Cap the joint between the pavement and
  // the water separately so a player never steps straight into a gap.
  const n=Math.ceil((end-start)/32);
  for(let i=0;i<n;i++){
    const a=start+(end-start)*i/n, b=start+(end-start)*(i+1)/n;
    course(-1.349,2.601,high-.192,4.795,a,b,bank.masonry);
    course(-4.144,8.184,high-.043,.371,a,b,bank.path);
    course(-3.828,6.539,high,.161,a,b,bank.path);
    course(-.283,.573,high+.028,.326,a,b,bank.coping);
  }
  for(const z of moor){
    const section=(u,stop,y)=>{
      const a=z+s*u,b=z+s*stop;
      course(depth*.5,depth-.043,y-.155,Math.max(.508,y+1.493),Math.min(a,b),Math.max(a,b),bank.masonry);
      course(depth*.5,depth,y,.171,Math.min(a,b),Math.max(a,b),bank.coping);
    };
    section(-1.966,0,high);
    for(let i=1;i<steps;i++)section((i-1)*run,i*run,high-i*rise);
    section((steps-1)*run,12.061,low);
  }
}

function landingDetails(ctx){
  const {instancedGroup,settlementLight:light,colliders,staticGroup,
    addMountedLantern,nightLanternRed,nightLanternGold,addBox,km}=ctx;
  const wood=paintedWood(light),stages=[],boats=[],lights=[];
  for(const [i,site] of innerLandings.entries()){
    const {sign:s,x,z}=site;
    const yaw=-s*Math.PI/2;
    const [bx,bz]=quayPoint(site,boatU,boatV);
    stages.push([x,0,z,yaw]);
    boats.push([bx,deck,bz,yaw,1,[0xffede1,0xc3b09b,0xe5e2cf,0xf2d2a6][i%4]]);
    const [lx,lz]=quayPoint(site,-.132,.977);
    const topY=quayArmY-.023,height=.442,cordLen=.178;
    addMountedLantern(staticGroup,{x:lx,z:lz,topY,mat:i%3===0?nightLanternGold:nightLanternRed,
      radius:.241,height,cordLen});
    lights.push(new THREE.Vector3(lx,topY-cordLen-height/2,lz));
    const [gx,gz]=quayPoint(site,plankU,2.317);
    addBox(staticGroup,[.9,.087,1.021],[gx,low+.1545,gz],km.cedarWarm);
    for(const [u,v,length,d,y,top] of [[5.984,-.19,12.158,.192,low,3.71],[-.132,1.949,.379,.389,high,quayArmY+.266],
      [boatU-.421,boatV,2.732,1.512,.065,1.941],[4.789,1.978,.242,.247,.125,1.151],[11.472,1.978,.242,.247,.125,1.151]]){
      const [cx,cz]=quayPoint(site,u,v);
      colliders.push({type:'box',min:[cx-d/2,y,cz-length/2],max:[cx+d/2,top,cz+length/2],tag:'canal-wharf'});
    }
  }
  function add(name,geo,placements){
    const m=copies(instancedGroup,'canal-'+name,geo,wood,placements);
    m.userData.wardRange=[176,283];
    m.userData.detail=true;
    return m;
  }
  add('rail-and-hawser',quayFittings(),stages);
  const hull=add('tender',skiff(),boats);
  const canopy=add('rattan',skiffAwning(),boats);
  // One transform stream, so the awning and hull stay together even
  // during a rapid change of camera position or altitude.
  canopy.instanceMatrix=hull.instanceMatrix;
  canopy.instanceColor=hull.instanceColor;
  return lights;
}

export function buildInnerQuays(ctx,bank){
  for(const bankPlan of inlandBanks)revetment(ctx,bank,bankPlan);
  return ctx.previewMode?[]:landingDetails(ctx);
}
