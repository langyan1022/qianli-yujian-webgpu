import * as THREE from 'three/webgpu';
import {creel} from './fish-work.js';
import {pondFamily} from './pond-family.js';
import {mallards} from './pond-mallards.js';
import {pondMargins} from './pond-margin.js';
import {joinery,ink,cedar,oak,gum,METAL} from './landmark-joinery.js';
import {copies,nearbyCopies} from './river-craft.js';
import {fieldGeometry} from './field-surfaces.js';
import {pushAlignedOrObbCollider} from '../song-metrics.js';
import {SONG_MOUNTAIN_LIGHT_UNIFORMS} from '../tsl/terrain-foliage-node.js';
import {structureMaterial} from '../tsl/structure-node.js';

const {sin,cos,min,max,abs,hypot,atan2,PI,ceil}=Math;
const pole=new THREE.CylinderGeometry(.95,1,1,10);
const hoop=new THREE.TorusGeometry(1,.061,5,26);
const pine=0x956f48, tea=0x674525, flax=0xc29c66;
const sides=[-1,1];

function fishingStage(kind){
  const m=joinery(true);
  const hut=kind==='shelter',rack=kind==='rack';
  const half=hut?1.559:rack?1.174:.957;
  const end=hut?1.828:rack?1.536:1.194;
  const side=half-.137,bay=end-.179;
  const count=ceil(end*2/.218),pitch=end*2/count;
  const colours=[oak,0x866043,0x976b47,0x8a6548,pine];
  // A continuous top for foot planting. Gaps between boards remain visible.
  m.floor(0,0,0,2*half,2*end);
  m.box(ink,0,-.079,0,half*2-.124,.034,end*2-.03);
  for(let i=0;i<count;i++){
    const z=(i+.5)*pitch-end;
    m.box(colours[(i*3)%5],0,-.044,z,half*2+.027*sin(i*9.67),.088,pitch-.008);
    for(const s of sides)m.part(pole,0x352a23,s*(side-.254),.001,z,.015,.006,.015,0,0,0,METAL);
  }
  // The working step sits a hand's breadth below the deck, just above
  // the surface. Step into the pond in two equal drops of 16.4 cm.
  const reach=.559,width=min(1.78,2*half-.31);
  m.floor(0,-.164,end+reach*.5,width,reach+.012);
  for(let j=0;j<3;j++){
    const z=end+(j+.5)*reach/3;
    m.box(colours[j+1],0,-.203,z,width,.078,reach/3-.006);
    for(const s of sides)m.part(pole,0x392f22,s*width*.372,-.164,z,.013,.005,.013,0,0,0,METAL);
  }
  m.box(tea,0,-.127,end-.026,width,.125,.047);
  for(const s of sides){
    m.box(tea,s*width*.372,-.296,end+.153,.116,.121,.76);
    m.part(pole,gum,s*width*.372,-.604,end+.441,.063,.76,.063);
    m.box(tea,s*(side-.254),-.179,0,.143,.188,end*2+.033);
    m.box(gum,0,-.248,bay*s,half*2+.018,.146,.152);
    for(const f of sides){
      const x=s*side,z=f*bay;
      m.part(pole,tea,x,-.671,z,.097,1.4,.097);
      if(hut) {
        m.post(x,z,0,2.457,.093,tea);
        m.strut([x,1.94,z],[x-s*.534,2.393,z],.096,.083,cedar);
        m.strut([x,2.016,z],[x,2.335,z-f*.43],.09,.084,oak);
      }else{
        const height=rack&&s>0?1.68:.222;
        m.part(pole,oak,x,height*.5,z,.078,height,.078);
        m.solid(x,0,z,.162,height,.162,'stake');
        for(let j=0;j<4;j++)m.part(hoop,flax,x,height-.081-.014*j,z,.079,.079,.079,PI/2);
      }
    }
  }
  if(hut){
    // Open ends follow the dyke. A low shutter on the west side screens
    // the bench without closing off the view across the pond.
    for(const s of sides){
      m.box(gum,s*side,2.392,0,.126,.157,2*end+.23);
      m.box(tea,0,2.449,s*bay,2*half+.41,.135,.133);
      m.box(cedar,-side,.683+s*.559,0,.096,.078,2*bay);
    }
    for(let i=0;i<28;i++)
      m.box(i%3?pine:oak,-side,.683,(i-13.5)*(2*bay/29),.045,1.121,.078);
    m.solid(-side,.071,0,.122,1.217,bay*2,'screen');
    m.box(oak,-side+.28,.461,0,.437,.071,bay*1.69);
    for(const v of [-.73,0,.73])m.box(gum,-side+.28,.227,bay*v,.359,.443,.112);
    m.solid(-side+.28,0,0,.46,.505,bay*1.69,'bench');
    for(let i=-6;i<=6;i++){
      const z=i*.301;
      for(const s of sides)m.strut([0,3.309,z],[s*(half+.463),2.423,z],.087,.095,pine);
    }
    m.box(ink,0,3.294,0,.152,.196,end*2+.695);
    m.roof(0,2.515,0,2*end+.927,2*half+.974,.92,{straw:true,turn:PI/2});
  }
  if(rack){
    m.box(oak,side,1.547,0,.062,.079,2*end+.028);
    m.box(tea,side,.457,0,.042,.055,bay*2);
    // A slack, knotted seine drawn over the rail.
    const strands=26;
    const endKnot=(i,j)=>{
      const t=i/strands;
      const d=j/10;
      return [side-.029-.137*sin(d*PI)+.037*sin(t*16+d*2),
        1.536-d*(.842+.216*sin(t*PI))-.105*sin(t*PI), (t-.5)*2*(bay-.077)];
    };
    for(let j=0;j<10;j++)for(let i=0;i<strands;i++){
      const knot=endKnot(i,j);
      m.strut(knot,endKnot(i+1,j+1),.009,.009,flax);
      m.strut(endKnot(i,j+1),endKnot(i+1,j),.009,.009,tea);
    }
    m.solid(side-.087,.406,0,.233,1.19,2*bay,'net');
  }
  if(kind!=='bare'){
    const u=hut?side-.346:-side+.255,v=bay-.302;
    creel(m,u,v);
    m.solid(u,0,v,.418,.519,.418,'creel');
  }
  for(let i=0;i<4;i++){
    const r=.131+i*.029;
    m.part(hoop,flax,side-.291,.021,-bay+.212,r,r,.263,PI/2);
  }
  return {kind,half,end,reach,geom:m.finish(),blocks:m.site.blocks,floors:m.site.floors};
}

// Select a bank that leaves enough room for the stage and an approach
// from dry ground. Local +Z looks at the middle of the pond.
function landing(ground,{x,z,water,seed,banks:[shore]}){
  let best=null;
  const n=shore.length;
  for(let k=0;k<n;k++){
    const start=(k+seed)%n;
    const [a,b]=shore[start];
    const reach=hypot(x-a,z-b);
    if(reach<.01)continue;
    const s=(x-a)/reach,c=(z-b)/reach;
    const left=shore[(start+n-1)%n],right=shore[(start+1)%n];
    const dx=right[0]-left[0],dz=right[1]-left[1];
    const slant=abs(dx*s+dz*c)/(hypot(dx,dz)||1);
    let grade=0;
    for(const u of [-.55,0,.55]){
      const px=a+u*c-3.115*s,pz=b-u*s-3.115*c;
      const height=max(ground(px,pz),ground.fields?.sample(px,pz)??-Infinity);
      grade=max(grade,abs(height-water-.137));
    }
    const penalty=slant*.61+grade*.56+max(5.86-reach,0)*.214+k*.0043;
    if(!best||best.penalty>penalty)best={a,b,s,c,reach,penalty};
  }
  return best;
}
function gangway(ground,group,soil,{x,y,z,c,s,kit}){
  // Grade a short, packed-earth approach over the steep outside bank.
  const xyz=[],rgb=[],idx=[];
  const length=2.632;
  const outer=(u,d)=>{
    const px=x+u*c-(kit.end+d)*s,pz=z-u*s-(kit.end+d)*c;
    return [px,max(ground(px,pz),ground.fields?.sample(px,pz)??-Infinity),pz];
  };
  const edges=[-1.32,-.732,0,.732,1.32];
  const fall=edges.map(u=>outer(u,length)[1]);
  for(let i=0;i<=8;i++){
    for(let j=0;j<edges.length;j++){
      const u=edges[j],t=i/8;
      const [a,h,b]=outer(u,t*length-.042*(1-t));
      const top=y-.012+t*(fall[j]-y)+.077*sin(t*PI);
      const blend=abs(u)>1?.98:0;
      const level=t===1?h-.036:(1-blend)*top+blend*(h-.119);
      const v=xyz.length/3;
      xyz.push(a,level,b);
      const shade=1-.141*abs(u)+.032*cos(j+i*7.46);
      rgb.push(.219*shade,.151*shade,.081*shade);
      if(i&&j)idx.push(v,v-5,v-1,v-1,v-5,v-6);
    }
  }
  const apron=new THREE.Mesh(fieldGeometry(ground,xyz,rgb,idx),soil);
  apron.receiveShadow=true;
  group.add(apron);
}
const kits=new Map();
let boards;
export function silkPonds(ground,colliders,group,soil){
  const sites=ground.mulberryPonds=[];
  const sets=new Map(),layers=[],update=[];
  function add(pond){
    const {a,b,s,c,reach}=landing(ground,pond);
    const kind=reach>5.14&&pond.seed%3===0?'shelter':reach>4.087&&pond.seed%2?'rack':'bare';
    if(!kits.has(kind))kits.set(kind,fishingStage(kind));
    const kit=kits.get(kind);
    const shift=kit.end-.911;
    const x=a+shift*s,z=b+shift*c,y=pond.water+.206;
    const yaw=atan2(s,c);
    const stage={x,y,z,c,s,kit,yaw};
    pond.stage=stage;
    pond.family=pondFamily(pond);
    pond.trees=[];
    sites.push(pond);
    if(!sets.has(kit))sets.set(kit,[]);
    sets.get(kit).push([x,y,z,yaw]);
    // The same oriented corners define the visible floor and its height
    // query. Never treat the pillar/rail/roof tops as a second floor.
    for(const p of kit.floors){
      const floor=[];
      for(const side of sides)for(const edge of sides){
        const u=p.x+side*p.w*.5,v=p.z+edge*p.d*.5;
        floor.push(x+u*c+v*s,y+p.y,z-u*s+v*c);
      }
      fieldGeometry(ground,floor,new Float32Array(12),[0,1,2,1,2,3]);
    }
    for(const p of kit.blocks){
      pushAlignedOrObbCollider(colliders,{ox:x,oz:z,baseY:y,yaw,
        lx:p.x,ly0:p.y,lz:p.z,w:p.w,h:p.h,d:p.d,tag:'fish-stage-'+p.tag});
    }
    gangway(ground,group,soil,stage);
  }
  function inGangway({stage:{x,z,c,s,kit}},px,pz){
    const dx=px-x,dz=pz-z;
    const u=dx*c-dz*s,v=dx*s+dz*c;
    return abs(u)<kit.half+(kit.kind==='shelter'?1.03:.523)&&v<kit.end+.52&&v>-kit.end-3.24;
  }
  // A dyke may share its uphill edge with the next parcel. Wait until all
  // landings and adjoining banks are in place before planting the trees.
  function plant(){
    const trees=[];
    for(const pond of sites){
      pond.trees=pond.trees.filter(tree=>{
        const {x,z}=tree,dx=x-pond.x,dz=z-pond.z;
        const len=hypot(dx,dz)||1;
        for(const step of [0,1.61,-1.61,2.48,-2.48]){
          const a=x-dz*step/len,b=z+dx*step/len;
          if(ground.fields?.flooded?.(a,b)||sites.some(site=>inGangway(site,a,b)))continue;
          if(trees.some(t=>(t.x-a)**2+(t.z-b)**2<1.596**2))continue;
          if(step&&(ground.collisionGuard?.pointInObstacle(a,b,1.22,'all')||
            ground.collisionGuard?.pointNearRoad(a,b,1.56)))continue;
          const y=ground(a,b);
          if(y<1||abs(y-tree.y)>.292)continue;
          tree.x=a;tree.z=b;
          tree.y=max(y,ground.fields?.sample(a,b)??-Infinity)-.012;
          trees.push(tree);
          return true;
        }
        return false;
      });
    }
    return trees;
  }
  function mount(parent){
    for(const [kit,placements] of sets){
      boards??=structureMaterial(SONG_MOUNTAIN_LIGHT_UNIFORMS.uNightFactor,true);
      const layer=copies(parent,'fish-stage-'+kit.kind,kit.geom,boards,placements,true);
      layer.userData.noConsolidate=true;
      layers.push(layer);
      update.push(nearbyCopies(layer,kit.kind==='shelter'?298:154));
    }
    const birds=mallards(parent,sites);
    const reeds=pondMargins(parent,sites,ground.fields);
    update.push(birds.step,reeds.step);
    layers.push(...birds.layers,...reeds.layers);
    return layers;
  }
  function step(viewer,dt,hero){for(const run of update)run(viewer,dt,hero);}
  return {sites,add,plant,mount,step};
}
