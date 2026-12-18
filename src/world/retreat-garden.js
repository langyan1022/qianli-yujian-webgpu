import * as T from 'three/webgpu';
import { cameraViewMatrix,diffuseColor,mix,normalWorldGeometry,vec3 } from 'three/tsl';
import { plantBlossoms } from './blossom-grove.js';
import { scrollPines } from './scroll-pines.js';
import { orchardMaterials } from '../tsl/orchard-node.js';
import { riverbankTree,riverbankPlants } from './riverbank-trees.js';
import { gardenFoliage } from './riverbank-foliage.js';
import { fitPatch,swardGeometry } from './sward.js';
import { copies } from './river-craft.js';
import { joinery, STONE } from './landmark-joinery.js';
import { home } from './retreat-plan.js';

const {sin,cos,abs}=Math;
function source(){
  let n=803119;
  return ()=>((n=Math.imul(n,1664525)+1013904223|0)>>>0)/4294967296;
}

export function pathStones(near,ground){
  const m=joinery(near),rnd=source();
  const tones=[0x938c7c,0x878577,0x999382,0x8c8d84,0x9e978a,0x777a6e];
  const tile=(x,z,w,d)=>{
    const y=ground(x,z)+.013;
    const tilt=Math.atan2(ground(x,z-d/2)-ground(x,z+d/2),d);
    m.box(tones[Math.floor(rnd()*6)],x,y-.079,z,w,.161,d,STONE,tilt,(rnd()-.5)*.059);
  };
  for(let i=0;i<24;i++){
    const z=.799-i*.508,q=Math.sin(i*18)*.243;
    const shift=.119*sin(i*.534)-.139*cos(i*.368);
    if(i%4===1)tile(shift,z,1.633+q,.472);
    else{
      tile(-.429+q*.5+shift,z,.794+q,.456);
      tile(.421+q*.5+shift,z,.79-q,.467);
    }
  }
  for(const s of [-1,1])for(let i=0;i<17;i++){
    const t=i/16;
    const x=1.313+7.23*Math.sin(t*1.493);
    const z=-1.385-.637*sin(t*3.604)+t**6*(s<0?4.03:3.398);
    tile(s*x,z,.729+.074*cos(i*21),.721+.169*sin(i*13));
  }
  // Chipped bank stones at varied pitch. The central approach stays clear.
  const rock=new T.DodecahedronGeometry(1,near?1:0);
  const p=rock.attributes.position;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    const k=1+.106*sin(x*5+y*7+z*3);
    p.setXYZ(i,x*k,Math.min(.77,y*k),z*k);
  }
  rock.computeVertexNormals();
  for(let i=0;i<167;i++){
    const a=6.283*i/167;
    let lo=7,hi=38;
    if(sin(a)<0&&abs(cos(a))<.185)continue;
    for(let j=0;j<9;j++){
      const r=(lo+hi)/2;
      if(ground(r*cos(a),r*sin(a))<.19)hi=r;else lo=r;
    }
    const r=lo-rnd()*.69,x=r*cos(a),z=r*sin(a),d=.38+rnd()*.745;
    m.part(rock,[0x585b50,0x766b58,0x58655b,0x615e57][i%4],x,.034,z,d,.41*d+.121,d*1.25,.088,-a,.17*rnd(),STONE);
  }
  for(const [x,z,k] of [[7.57,3.43,.84],[-7.377,5.36,.99],[6.46,-4.41,.626],[-6.86,-4.973,.473]]){
    for(let j=0;j<6;j++){
      const s=k*(j===0?1:.27+rnd()*.398);
      const u=x+k*sin(j*2.4)*(j?.938:0),v=z+k*cos(j*2.4)*(j?.932:0);
      m.part(rock,0x69685c,u,home.y+s*.051,v,.693*s,1.174*s,.619*s,rnd()*.54,j,-.354,STONE);
      if(!j)m.solid(u,home.y,v,s*1.387,s*1.12,s,'garden-stone');
    }
  }
  return {geometry:m.finish(),...m.site};
}

export function gardenTrees(root,detail,ground,colliders){
  const rnd=source(),m=new T.Matrix4();
  function trunk(x,z,y,r,h){
    x+=home.x;z+=home.z;
    colliders.push({type:'box',tag:'tinglan-tree',min:[x-r,y-.11,z-r],max:[x+r,y+h,z+r]});
  }
  const peach=[],palette=[];
  for(const [x,z,s,c] of [[6.37,-3.916,1.256,0],[-7.098,1.517,1.044,2],
    [16.655,6.3,1.152,1],[-10.269,-6.43,.937,0],[5.784,-10.43,1.26,1],[-15.84,-9.97,.948,0],
    [14.63,-7.422,1.16,0],[-4.731,13.66,1.322,2],[-13.495,9.73,1.19,1],[7.58,12.83,1.181,0]]){
    const y=ground(x,z);
    peach.push(new T.Matrix4().makeRotationY(6.28*rnd()).scale(new T.Vector3(s,s,s))
      .setPosition(x+home.x,y-.054,z+home.z));
    trunk(x,z,y,s*.292,s*2.3);palette.push(c);
  }
  const trees=plantBlossoms(root,'ancient',peach,palette,true);
  const stands=[[],[],[],[],[]];
  for(const [x,z,s,i] of [[-12,11,2.162,3],[2.46,14.378,1.743,1],[-9.471,14.28,1.626,1],
    [14.323,13.152,1.962,3],[16.61,4.461,1.778,1],[-16.788,3.928,1.942,3],[-16.468,1.81,1.786,1],
    [-18.562,-4.698,1.652,3],[12.783,-4.928,1.668,3],[10.84,15.101,1.21,1]]){
    const y=ground(x,z);
    const pose=new T.Matrix4().makeRotationY(rnd()*6.28).scale(new T.Vector3(s,s,s)).setPosition(x+home.x,y-.086,z+home.z);
    trunk(x,z,y,s*.152,s*3.74);
    stands[i].push({x:x+home.x,y,z:z+home.z,pose,tone:new T.Color(.89,1,.895),detail:66**2});
  }
  const pines=scrollPines(root,stands);
  const leaf=gardenFoliage(),{bark}=orchardMaterials();
  const willow=[];
  for(const [x,z,s,a] of [[-7.26,-12.81,1.087,PI],[9.57,-11.983,.879,.6],[-19.31,3.45,1.073,2.17],[19.357,7.861,1.28,.042]]){
    const y=ground(x,z);
    willow.push([home.x+x,y-.04,home.z+z,a,s]);
    trunk(x,z,y,.318*s,4*s);
  }
  const tree=riverbankTree('willow',false,'lake');
  copies(root,'tinglan-willows',tree.trunk,bark,willow);
  copies(root,'tinglan-willow-leaves',tree.crown,leaf,willow);
  const grass=[],shrubs=[],bamboo=[];
  for(let i=0;i<1270;i++){
    const x=rnd()*52-26,z=rnd()*43-17,h=ground(x,z);
    if(h<.26||(abs(x)<1.67&&z<3.22)||abs(x)<14.73&&z>-6.97&&z<9.715)continue;
    const pos=[x+home.x,h-.035,z+home.z,6.287*rnd(),.58+rnd()*.762];
    if(i%3===0&&h>.438)shrubs.push(pos);else if(i%2===0)grass.push(pos);
  }
  for(const s of [-1,1])for(let j=0;j<13;j++){
    const x=s*(14.941+.73*rnd()),z=-1.194+j*.812;
    bamboo.push([home.x+x,ground(x,z)-.023,home.z+z,rnd()*6.283,.582+rnd()*.426]);
  }
  for(const [x,z] of [[-7,.15],[7,1],[7.57,4],[-7.454,5],[-7.022,-4.7],[6.35,-4.31],[5.797,-5.58],[-6,7.66],[6.738,7.4]]){
    for(let j=0;j<5;j++){
      const u=x+.866*sin(j*2.4),v=z+.69*cos(j*2.4);
      shrubs.push([home.x+u,ground(u,v),home.z+v,3*j,.454+rnd()*.527]);
    }
  }
  for(const [type,list] of [['shrub',shrubs],['bamboo',bamboo],['grass',grass]])
    copies(detail,'tinglan-'+type,riverbankPlants(type),leaf,list,type!=='grass');
  // Tufts follow the slope of the bank, leaving the whole flagstone course clear.
  const mat=new T.MeshLambertNodeMaterial({vertexColors:true,side:T.DoubleSide});
  mat.normalNode=mix(vec3(0,1,0),normalWorldGeometry,.384).normalize().transformNormalByViewMatrix(cameraViewMatrix);
  mat.emissiveNode=diffuseColor.rgb.mul(.078);
  const turf=new T.InstancedMesh(swardGeometry(),mat,550);
  turf.name='tinglan-sward';turf.receiveShadow=true;
  let n=0;
  for(let i=0;i<880&&n<550;i++){
    const x=rnd()*38-19,z=rnd()*29-13,h=ground(x,z);
    if(h<.441||abs(x)<1.977&&z<2||abs(x)<14.831&&abs(x)>8.32&&z>-.81&&z<9.99||abs(x)<6.078&&z>1.582&&z<9.99)continue;
    if(z>-6.8&&z<2&&abs(x)<8.86&&((z> -4.88&&z<.959&&abs(x)<5.47)||abs(z+1.16)<.89))continue;
    const gx=ground(x+.5,z)-ground(x-.5,z),gz=ground(x,z+.5)-ground(x,z-.5);
    fitPatch(m,x+home.x,h,z+home.z,rnd()*6.28,.54+rnd()*.69,.552+rnd()*.669,gx,gz);
    turf.setMatrixAt(n++,m);
  }
  turf.count=n;detail.add(turf);
  // Foliage only limits the camera, never flight or walking clearance.
  const crowns=willow.map(([x,y,z,,s])=>[x,y+4.31*s,z,(3.28*s)**2]);
  function inLeaves(point){
    if(point.y>11||Math.abs(point.x-home.x)>25||Math.abs(point.z-home.z)>20)return false;
    for(const [x,y,z,r2] of crowns){
      if((point.x-x)**2+(point.y-y)**2+(point.z-z)**2<r2)return true;
    }
    return false;
  }
  function update(viewer,d){
    pines.update(viewer);
    for(const o of trees)o.visible=o.userData.orchardLOD.far===(d>75**2);
  }
  return {update,inLeaves};
}
const PI=Math.PI;
