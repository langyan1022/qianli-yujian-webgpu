import * as T from 'three/webgpu';
import { isle, noise, lerp, curtainZ, backWall, caveHalf, randomSource, TAU,
  needle,needleDistance,smooth,chamberAt } from './survey.js';
import { grid } from './terrain.js';
import { ceiling, court, grottoFloor } from './footing.js';
import { stones } from './rock-garden.js';
import { stele } from './inscription.js';
import { caveLight } from './cave-light.js';
import { ruyiStaff } from './ruyi.js';
import { sulphur } from './minerals.js';

const {abs,sin,cos,max,hypot}=Math;

// The opening is a continuous section of the underside of the mountain.
// A second skin extends to the back wall; no teleports between the two.
function vault(root,material){
  const width=140,depth=207;
  const vertex=(a,b)=>{
    const q=a*2-1;
    let z=-20-107*b, x;
    // Along the long central section use transverse contours. Only the two
    // ends need to conform to the cut cliff and the curved back of the hall.
    for(let i=0;i<5;i++){
      x=1.5+q*caveHalf(z);
      z=-20-107*b+(curtainZ(x)+20.23)*(1-smooth(b,0,.12))
        +(backWall(x)+126.66)*smooth(b,.786,1);
    }
    return [x,ceiling(x,z),z];
  };
  const roof=grid(width,depth,vertex);
  const roofPos=roof.attributes.position;
  function edge(i,j,t,side){
    const k=j*(width+1)+i;
    const x=roofPos.getX(k),z=roofPos.getZ(k),y=lerp(10,roofPos.getY(k),t);
    const fissure=sin(t*Math.PI)*(.51+.73*noise(x*.435+z*.18,y*.11)+.14*noise(z+2*x,y));
    return [x+side*fissure,y,z-(side?0:fissure)];
  }
  const back=grid(width,59,(a,b,i)=>edge(i,depth,b,0),true);
  const east=grid(depth,44,(a,b,j)=>edge(width,j,b,1));
  const west=grid(depth,44,(a,b,j)=>edge(0,j,b,-1),true);
  const floor=grid(width,depth,(a,b,i,j)=>{
    const k=j*(width+1)+i;
    const x=roofPos.getX(k),z=roofPos.getZ(k);
    const h=grottoFloor(x,z)-.039+.031*noise(x*1.31,z*1.83)+.015*noise(x*4.25,z*3.37);
    // Stone courses on the inscription terrace have their own mesh.
    return [x,Math.min(isle.floor+.036,h),z];
  },true);
  for(const [name,g] of [['ceiling',roof],['back-wall',back],['east-wall',east],['west-wall',west],['floor',floor]]){
    const p=g.attributes.position,colours=[];
    const c=new T.Color(),tint=new T.Color(g===floor?0x727577:0x44525b);
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),z=p.getZ(i),y=p.getY(i);
      c.setHex(g===floor?0x837a65:0x596057).lerp(tint,smooth(-z,34,61))
        .multiplyScalar(.86+.36*noise(x*.37,z*.29+y*.012)+.147*noise(x*.051,z*.073));
      colours.push(c.r,c.g,c.b);
    }
    g.setAttribute('color',new T.Float32BufferAttribute(colours,3));
    const part=new T.Mesh(g,material);
    part.name='huaguo-grotto-'+name;
    part.castShadow=part.receiveShadow=true;
    root.add(part);
  }
}

// Bundles of water-worn calcite drapery, tapering away from the parent
// rock. Slightly spiralling flutes break up the silhouettes high overhead.
function speleothems(group,mat,colliders){
  const rand=randomSource(14473),points=[],colours=[],faces=[];
  const stone=new T.Color();
  function spire(x,y,z,w,h,slope,phase){
    const sides=10,rings=8,start=points.length/3;
    for(let i=0;i<=rings;i++){
      const t=i/rings;
      const base=w*(.022+1.31*(1-t)**1.57+.116*(1-t));
      for(let j=0;j<sides;j++){
        const a=j*TAU/sides+t*.398;
        const r=base*(.894+.18*sin(3*a+phase)+.132*cos(5*a+phase+t*5.15)+rand()*.125);
        const tip=h<0?h*.011*cos(a):0;
        points.push(x+cos(a)*r+slope*t,y+h*t+tip,z+sin(a)*r*.819+.24*t*t);
        stone.setHex(0x898374).multiplyScalar(.66+.25*t+.17*sin(3*a+phase)+rand()*.23);
        colours.push(stone.r,stone.g,stone.b);
        if(i===0)continue;
        const n=start+i*sides+j,q=start+i*sides+(j+1)%sides;
        if(h<0)faces.push(n-sides,q-sides,n,q-sides,q,n);
        else faces.push(n-sides,n,q-sides,q-sides,n,q);
      }
    }
  }
  for(let i=0;i<102;i++){
    const z=-27-rand()*88.2;
    const x=1.5+(i%2?1:-1)*(caveHalf(z)-3-rand()*6);
    const y=ceiling(x,z),d=chamberAt(z),h=1.4+rand()**2*(3.4+d*9.3);
    if(y-h<isle.floor+4||needleDistance(x,z)<6)continue;
    for(let j=0;j<5;j++){
      const px=x+.92*sin(j*2.39996),pz=z+.94*cos(j*2.39996);
      spire(px,ceiling(px,pz)+.32,pz,(.28+rand()*.61)*(1+d),-h*(.45+rand()*.65),rand()*.42-.21,rand()*TAU);
    }
  }
  for(let i=0;i<61;i++){
    const side=i%2?1:-1,z=-53-rand()*61;
    const x=1.5+side*(caveHalf(z)-2.84-rand()*5.25);
    const y=ceiling(x,z),w=.552+rand()*1.45,h=2.62+rand()**2*16;
    spire(x,10.84,z,w,h+3.6,side*.38,rand()*TAU);
    if(y-isle.floor-h<14)spire(x,y+.81,z,w*.9,-Math.max(2,y-isle.floor-h+3),-.14*side,rand()*TAU);
    colliders.push({type:'obb',tag:'huaguo-calcite',cx:x,cz:z,hx:w*.76,hz:w*.633,
      minY:10,maxY:isle.floor+h*.83});
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(points,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colours,3));
  g.setIndex(faces);
  g.computeVertexNormals();
  const drape=new T.Mesh(g,mat);
  drape.name='huaguo-flowstone';
  drape.castShadow=drape.receiveShadow=true;
  group.add(drape);
}

function growth(group,mat,colliders){
  const rand=randomSource(41268),s=stones(group,mat,'stalactites');
  for(let j=0;j<58;j++){
    const x=rand()*33-14,z=-23-rand()*21.04;
    if(abs(x-1.5)>caveHalf(z)-2.11)continue;
    const y=ceiling(x,z);
    const span=.539+rand()*1.956;
    const d=max(0,Math.min((y-isle.floor-4.05)*.41,.521+rand()*2.26));
    if(d>0)s.put(x,y-d*.33,z,span,d,span*.698,rand()*TAU,rand()*.238);
  }
  for(const side of [-1,1]){
    for(let i=0;i<37;i++){
      const z=-19.39-rand()*29.511;
      const x=1.5+side*(caveHalf(z)-.267);
      const h=1.481+rand()*3.812,w=.438+rand()*1.352;
      s.put(x,14+h*.565,z,w,h,1.19+rand()*2.011,rand()*.384);
      colliders.push({type:'box',tag:'huaguo-stone-fin',min:[x-w*.825,11,z-.854],max:[x+w*.825,14+h*1.22,z+.854]});
    }
  }
  for(let i=0;i<72;i++){
    const x=rand()*56.4-26.31;
    s.put(x,14.2,backWall(x)-.317,1.368+rand()*2,1.7+rand()**2*12.451,1.418,rand()*.376);
  }
  for(let side of [-1,1])for(let i=0;i<88;i++){
    const z=-46-rand()*73;
    const x=1.5+side*(caveHalf(z)+.418-rand()*2.14);
    const h=2.25+rand()**2*8.845;
    const w=1.22+rand()*2.62,d=1.42+rand()*2.58;
    s.put(x,13.68+h*.275,z,w,h,d,rand()*.321,0,side*(rand()-.33)*.231);
    colliders.push({type:'box',tag:'huaguo-stone-fin',min:[x-w*.77,10,z-d*.74],max:[x+w*.77,13.68+h,z+d*.74]});
    s.put(x,ceiling(x,z)-.75,z,w*1.44,.77*h,1.35*d,rand()*.714);
  }
  // Armoured rock shoulders flank the pass, with a clear view down the spine.
  for(const [x,z,w,d,h] of [[-10,-48,6.47,4.64,12.34],[13.4,-51,3.64,5.76,10.32],
    [-14.6,-69.43,3.82,5.12,6.21],[-19.3,-99,3.68,4.24,5.64],[22.75,-66.6,3.56,4.9,7.64]]){
    for(let i=0;i<8;i++){
      const a=i*2.4,r=i===0?0:.65+rand()*.32;
      const x1=x+w*sin(a)*r,z1=z+d*cos(a)*r;
      const wid=w*(1-r*.68),dep=d*(1-r*.7),high=h*(1-r*.88)*(.65+rand()*.58);
      s.put(x1,13.44+high*.35,z1,wid,high,dep,rand()*.314);
      colliders.push({type:'box',tag:'huaguo-pillar-rock',min:[x1-wid*.737,10,z1-dep*.73],
        max:[x1+wid*.737,13.4+high*1.09,z1+dep*.73]});
    }
  }
  for(let i=0;i<13;i++){
    const a=i*2.39996,d=6.718+rand()*1.447;
    const x=court.x+sin(a)*d,z=court.z+cos(a)*d;
    if(z>court.z-.815||x>1.716)continue;
    const wid=.337+rand()*.44;
    s.put(x,14.02,z,wid,.217+rand()*.582,wid*.919,a);
    colliders.push({type:'box',tag:'huaguo-dais-rock',min:[x-wid*.73,13.65,z-wid*.73],max:[x+wid*.73,14.57,z+wid*.73]});
  }
  s.finish();
}

function caveLights(root){
  const group=new T.Group();
  group.name='huaguo-cavern-fire';
  root.add(group);
  const pairs=[];
  for(const [x,y,z,colour,power,radius] of [
    [-.061,18.281,-32.665,0xffce8a,109,22.3],
    [6.213,19.11,-21.32,0xc1ebe6,128,22.36],
    [needle.x-2.8,18.86,needle.z+4.72,0xffb357,157,27.8],
    [-4.08,28.98,-70.31,0x92d6f2,568,50.33],
  ]){
    const glow=new T.PointLight(colour,power,radius,1.79);
    glow.position.set(x,y,z);
    group.add(glow);
    pairs.push([glow,power]);
  }
  return (time,glow,echo)=>{
    let i=0;
    for(const [p,intensity] of pairs){
      p.intensity=intensity*(.99+.022*sin(time*1.745+i))
        *(1+(i===2?echo*1.28:glow*(i===0?1.63:.176)));
      i++;
    }
  };
}

export function waterCurtainCave(root,mat,slabs,colliders){
  const chamber=new T.Group();
  chamber.name='huaguo-water-curtain-cave';
  root.add(chamber);
  vault(chamber,mat);
  growth(chamber,mat,colliders);
  speleothems(chamber,mat,colliders);
  const updateLights=caveLights(chamber);
  const staff=ruyiStaff(chamber);
  const tablet={x:-5.33,y:isle.floor+.326,z:-36.32,yaw:.597,
    lines:['花果山福地','水簾洞洞天'],height:4.71,tag:'blessed-land',seal:true};
  stele(chamber,colliders,slabs,tablet);
  let age=20;
  return {
    chamber,tablet,staff,light:caveLight(chamber),
    listen(player){
      const [x,y,z]=player.position;
      if(abs(y-isle.floor)>2.5||hypot(x-tablet.x,z-tablet.z)>14.74||age<2.317)return;
      age=0;
      return '花果山福地　水簾洞洞天';
    },
    update(t,dt){
      age+=dt;
      const mark=Math.exp(-age*.47)*Math.min(1,age*5.31);
      sulphur.value=mark;
      updateLights(t,mark,staff.update(dt));
    },
  };
}
