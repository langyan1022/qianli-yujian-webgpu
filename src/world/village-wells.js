import * as THREE from 'three/webgpu';
import {fieldGeometry} from './field-surfaces.js';
import {applySongMountainTSL} from '../tsl/terrain-foliage-node.js';
import {workingWells} from './working-wells.js';
import {carve,paintedStone,paintedWood,solid} from './river-craft.js';

const {cos,sin,PI,hypot,max,min}=Math;
const tau=2*PI;
const occupants=[
  ['song-laborer','挑水的阿顺','您站在这边就好，当心摇把。','早起先送两担去村头，等日头高了，我也好歇歇。'],
  ['song-peasant-woman','沈嫂','井边湿，我让孩子们都绕着走。','灶上正煮着粥，还欠这一瓢水。'],
  ['song-commoner','何大郎','桶才放下去，等我摇上来。','我娘说，今年井水比往年甜。'],
  ['song-woman-tan','三娘','借过一步，我得把这桶水送去。','夏天把瓜装进篮子，吊在井里最凉快。'],
];

// Build the curb from the same centre as the walking disc. Three courses
// of wedge stones, each with a worn bevel, laid over the rammed subgrade.
function paving(){
  const colors=[0x847965,0x766e5e,0x8d8271,0xa19981,0x706958,0x928879];
  return carve(({put})=>{
    for(const [k,[inner,outer,n]] of [[.88,1.242,12],[1.257,1.691,17],[1.708,2.167,21]].entries()){
      for(let i=0;i<n;i++){
        const irregular=.013*sin((i+1)*2.45);
        const lo=inner+.004*cos(i),hi=outer+(k===2?irregular:.004*sin(i));
        const v=-.006+.005*cos(i*2.8);
        const profile=[[lo,-.146],[lo,v-.016],[lo+.014,v],[hi-.021,v],
          [hi,v-.017],[hi,-.146],[lo,-.146]];
        const g=new THREE.LatheGeometry(profile.reverse().map(q=>new THREE.Vector2(...q)),5,(i+k*.42)*tau/n,tau/n-.008);
        put(g,colors[(i*7+k*3)%colors.length],0,0,0);
      }
    }
  });
}

// Keep the winding side dry and out of the road. The first family of
// candidates fits inside the common. A narrow site may need the next bend.
export function chooseWell(ground,cx,cz,id){
  const guard=ground.collisionGuard;
  let best=null,score=Infinity;
  for(const dz of [-3.58,3.58,-5.04,5.04])for(const dx of [-2.45,2.45,0,-4.5,4.5,-7.4,7.4,-10.1,10.1,-13.36,13.36]){
    const cost=.067*Math.abs(dx+2.45)+.063*Math.abs(dz+3.58);
    if(cost>=score)continue;
    const x=cx+dx,z=cz+dz;
    if(ground.isInPaddy?.(x,z,2.28)||guard?.pointInObstacle(x,z,2.22)||guard?.pointNearRoad(x,z,1.41))continue;
    let high=ground(x,z),low=high,clear=true;
    if(low<1)continue;
    for(let i=0;i<24;i++){
      const u=x+2.29*cos(tau*i/24),v=z+2.29*sin(tau*i/24);
      if(Number.isFinite(ground.fields?.sample(u,v))){clear=false;break;}
      const h=ground(u,v);
      high=max(high,h);low=min(low,h);
    }
    if(!clear||low<.93||high-low>.8)continue;
    const yaw=(dx>0?PI:0)+((id%3)-1)*.117;
    const value=cost+high-low;
    if(value<score){
      score=value;
      best={id,x,z,y:high+.111,yaw,c:cos(yaw),s:sin(yaw)};
    }
  }
  return best;
}

export function wellApron(ground,{x,y,z}){
  const rings=[0,.985,1.68,2.173,2.48,2.91,3.5,4.24,4.81],steps=40;
  const p=[x,y,z],c=[1,1,1],wear=[1],idx=[];
  for(let j=1;j<rings.length;j++){
    for(let i=0;i<steps;i++){
      const a=tau*i/steps;
      const r=rings[j]*(1+Math.max(0,j-4)*.034*sin(5*a+z*.127));
      const u=x+r*cos(a),v=z+r*sin(a),h=ground(u,v);
      const w=THREE.MathUtils.smoothstep(r,2.14,4.697);
      const soil=THREE.MathUtils.lerp(y-.067,h+.065,w);
      const top=j<=3?y:max(h+.039,soil);
      const height=top-THREE.MathUtils.smoothstep(j,6,8)*.175;
      p.push(u,height,v);
      c.push(1,1,1);
      wear.push(1-THREE.MathUtils.smoothstep(r,2.061,3.72));
      const k=1+(j-1)*steps+i,next=1+(j-1)*steps+(i+1)%steps;
      if(j===1)idx.push(0,k,next);
      else idx.push(k-steps,k,next,next,next-steps,k-steps);
    }
  }
  // Keep the collision plane of the flagstones level and avoid a second
  // visible surface fighting the joints. Never lower the walking heights.
  const geo=fieldGeometry(ground,p,c,idx);
  const visible=geo.clone();
  for(let i=0;i<=3*steps;i++)visible.attributes.position.setY(i,y-(i<=steps?.059:.034));
  visible.setAttribute('wear',new THREE.Float32BufferAttribute(wear,1));
  visible.computeVertexNormals();
  return visible;
}

export function villageWells(ground,colliders,group){
  const sites=[];
  const apron=applySongMountainTSL(null,{isEarth:true,wellSkirt:true});
  apron.name='well-side-clay';
  apron.userData.noCastShadow=true;
  const stone=paintedStone(),timber=paintedWood(),flags=paving();
  function build(cx,cz,id){
    const site=chooseWell(ground,cx,cz,id);
    if(!site)return;
    sites.push(site);
    const {x,y,z,yaw}=site;
    solid(group,'well-yard',wellApron(ground,site),apron,false);
    const disc=solid(group,'well-apron',flags,stone,false);
    disc.position.set(x,y,z);
    disc.rotation.y=yaw;
    ground.addPavedZone?.(x-2.26,x+2.26,z-2.26,z+2.26);
    ground.collisionGuard?.registerObstacle({x,z,yaw,width:2.04,depth:2.04,kind:'well'});
    colliders.push({type:'box',min:[x-.85,y-.39,z-.85],max:[x+.85,y+1.58,z+.85]});
    return site;
  }
  function mount(parent,pack){
    const fixtures=new THREE.Group();
    fixtures.name='village-wells';
    parent.add(fixtures);
    const courts={sites,nearby(x,z,r,batch){
      for(const site of sites)if(hypot(x-site.x,z-site.z)<=r)batch.push(site);
    }};
    const life=workingWells({
      parent:fixtures,group:fixtures,courts,material:stone,timber,humanPack:pack,
      occupants,wellPosition:site=>site,name:'well-side',localShell:true,
      canHear:(site,x,z)=>(x-site.x)*site.c-(z-site.z)*site.s>=-.22,
    });
    // The component filters sites in world space and updates moving parts
    // every frame. Their matrices cannot also be compacted as fixed posts.
    fixtures.traverse(o=>{if(o.isInstancedMesh)o.userData.woodlandBatch=true;});
    function greet(player,wave=false,preview=false){
      if(preview)return life.nearby(player,wave)?true:null;
      let line;
      life.nearby(player,wave)?.respond(s=>{line=s;},wave);
      return line;
    }
    function collectActors(query){
      for(const {position:p} of life.actors)query.add(p.x,p.y,p.z,.32);
    }
    return {...life,fixtures,sites,greet,collectActors};
  }
  return {build,mount};
}
