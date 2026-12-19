import {SongLambertNodeMaterial} from '../tsl/material-base.js';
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
import { court,home } from './retreat-plan.js';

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
    m.box(tones[Math.floor(rnd()*6)],x,y-.071,z,w,.145,d,STONE,tilt,(rnd()-.5)*.017);
  };
  // Header stones wrap a pair of staggered flags. Each run ends on a
  // measured landing, so there are no clipped corners or doubled faces.
  const {junction:j,walk:span,lane}=court;
  function pave(x,z,length,width,across=false){
    const rows=Math.round(length/.523),pitch=length/rows,border=.115;
    const place=(along,side,l,w)=>{
      const u=x+(across?along:side),v=z+(across?side:along);
      tile(u,v,(across?l:w)-.019,(across?w:l)-.019);
    };
    for(let i=0;i<rows;i++){
      const a=pitch*(i+.5)-length/2;
      for(const s of [-1,1])place(a,s*(width-border)*.5,pitch,border);
      const inner=width-2*border;
      if(i%5===1)place(a,0,pitch,inner);
      else{
        const part=inner*(.5+(i%2?-.115:.115)+.09*(rnd()-.5));
        place(a,(part-inner)/2,pitch,part);
        place(a,part/2,pitch,inner-part);
      }
    }
  }
  const ends=court.westEast-court.galleryDepth/2-.398;
  const trunk=2.12, cross=lane-(trunk+span)/2;
  const middle=(x,z,w,d)=>{
    const side=Math.min(w,d);
    for(const s of [-1,1])for(const v of [-1,1])
      tile(x+s*w/4,z+v*d/4,w/2-.021,d/2-.023);
    if(!near)return;
    // Hexagonal bronze blossom set flush in the crossing.
    const pin=new T.CylinderGeometry(1,1,1,8);
    for(const [k,h,color] of [[.15,.019,0x565549],[.132,.023,0xb0965e],[.12,.027,0x5d6153]]){
      m.part(pin,color,x,home.y+h-.04,z,k*side,.08,k*side,0,.393,0,STONE);
    }
    for(let n=0;n<8;n++){
      const a=n*Math.PI/4;
      m.part(pin,0xc1a56d,x+.106*cos(a),home.y+.017,z-.106*sin(a),.064,.028,.03,0,a,0,STONE);
    }
    pin.dispose();
  };
  const north=j-span/2,south=j+span/2;
  pave(0,(north-11)/2,north+11,trunk);
  middle(0,j,trunk,span);
  pave(0,(south+1.095)/2,1.095-south,trunk);
  for(const s of [-1,1]){
    pave(s*(trunk+cross)/2,j,cross,span,true);
    middle(s*lane,j,span,span);
    pave(s*lane,(south+ends)/2,ends-south,span);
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
  for(const [x,z,k] of [[7.613,16.881,.72],[-8.03,16.393,.592],[6.46,-4.41,.626],[-6.86,-4.973,.473]]){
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
  for(const [x,z,s,c] of [[6.37,-3.916,1.256,0],[-17.953,11.271,.984,2],
    [17.836,10.572,1.152,1],[-10.269,-6.43,.937,0],[5.784,-10.43,1.26,1],[-15.84,-9.97,.948,0],
    [14.63,-7.422,1.16,0],[-5.07,19.32,1.182,2],[-12.181,18.87,1.157,1],[11.186,18.74,1.223,0]]){
    const y=ground(x,z);
    peach.push(new T.Matrix4().makeRotationY(6.28*rnd()).scale(new T.Vector3(s,s,s))
      .setPosition(x+home.x,y-.054,z+home.z));
    trunk(x,z,y,s*.292,s*2.3);palette.push(c);
  }
  const trees=plantBlossoms(root,'ancient',peach,palette,true);
  const stands=[[],[],[],[],[]];
  for(const [x,z,s,i] of [[-20.633,10.241,2.053,3],[2.46,20.18,1.703,1],[-8.867,19.221,1.667,1],
    [16.776,16.847,1.962,3],[20.094,4.461,1.778,1],[-18.788,5.128,1.942,3],[-18.468,1.81,1.786,1],
    [-18.562,-4.698,1.652,3],[12.783,-4.928,1.668,3],[7.287,19.041,1.21,1]]){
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
    if(h<.26||(abs(x)<1.67&&z<3.22)||abs(x)<16.432&&z>-6.97&&z<court.rear+.91)continue;
    const pos=[x+home.x,h-.035,z+home.z,6.287*rnd(),.58+rnd()*.762];
    if(i%3===0&&h>.438)shrubs.push(pos);else if(i%2===0)grass.push(pos);
  }
  for(const s of [-1,1])for(let j=0;j<13;j++){
    const x=s*(16.445+.73*rnd()),z=-1.194+j*.812;
    bamboo.push([home.x+x,ground(x,z)-.023,home.z+z,rnd()*6.283,.582+rnd()*.426]);
  }
  for(const [x,z] of [[-6.01,1.24],[6.01,1.24],[7.57,16.465],[-7.454,16.35],[-7.022,-4.7],[6.35,-4.31],[5.797,-5.58],[-17.45,11.493],[17.32,10.875]]){
    for(let j=0;j<5;j++){
      const u=x+.866*sin(j*2.4),v=z+.69*cos(j*2.4);
      if(Math.abs(u)<court.porchEdge+.496&&v>court.front-.294)continue;
      // Reserve the sill as well as the stem. A full-grown spray can
      // extend 80 cm behind the flower bed and through the porch boards.
      const size=.454+rnd()*.527;
      const scale=abs(u)<court.porchEdge&&v>0?Math.min(size,(court.front-v-.088)/.859):size;
      shrubs.push([home.x+u,ground(u,v),home.z+v,3*j,scale]);
    }
  }
  for(const [type,list] of [['shrub',shrubs],['bamboo',bamboo],['grass',grass]])
    copies(detail,'tinglan-'+type,riverbankPlants(type),leaf,list,type!=='grass');
  // Tufts follow the slope of the bank, leaving the whole flagstone course clear.
  const mat=new SongLambertNodeMaterial({snowProfile:'leaves',vertexColors:true,side:T.DoubleSide});
  mat.normalNode=mix(vec3(0,1,0),normalWorldGeometry,.384).normalize().transformNormalByViewMatrix(cameraViewMatrix);
  mat.emissiveNode=diffuseColor.rgb.mul(.078);
  const turf=new T.InstancedMesh(swardGeometry(),mat,550);
  turf.name='tinglan-sward';turf.receiveShadow=true;
  let n=0;
  for(let i=0;i<880&&n<550;i++){
    const x=rnd()*38-19,z=rnd()*29-13,h=ground(x,z);
    if(h<.441||abs(x)<1.977&&z<2||abs(x)<15.978&&abs(x)>8.32&&z>-.979&&z<court.rear+1.064||abs(x)<9.65&&z>1.364&&z<court.rear+1.07)continue;
    if(z>-5.2&&z<6.91&&abs(x)<8.942&&(abs(x)<5.47||z>court.junction-1.462))continue;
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
