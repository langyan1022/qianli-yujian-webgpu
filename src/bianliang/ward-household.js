import * as THREE from 'three/webgpu';
import { cropRows } from '../world/garden-plants.js';
import { gardenMaterial } from '../world/garden-surface.js';
import { part } from '../world/painted-part.js';
import { stackedFirewood } from '../world/porch-props.js';
import { rickBatches } from '../world/rice-ricks.js';
import { weatheredJoinery } from '../tsl/settlement-node.js';
import { wellAtRest, teaStones, teaSetting, seats, bedFrame, dyeWorks } from './ward-craft.js';
import { hangingLine, dyedLinen } from './ward-cloth.js';
import { farmHurdles, hurdles } from './ward-hurdle.js';

const floor=.28;
export function householdPlan(key,plan){
  const props=[];
  function item(type,x,z,w,d,height,yaw=0){
    props.push({type,x,z,w,d,yaw});
    if(w)plan.push([x,z,w,d,height+floor,type,yaw]);
  }
  function table(x,z){
    item('table',x,z,1.384,1.384,.823);
    for(const [u,v] of seats)plan.push([x+u,z+v,.589,.589,.77,'seat']);
  }
  function well(x,z,angle=0){item('well',x,z,1.857,1.857,1.56,angle);}
  if(key==='commercial')table(-2.5,-2.5);
  if(key==='marketPlaza')for(const s of [-1,1])table(4.5*s,11.2);
  if(key==='courtyards')for(const x of [-9.4,9.4]){
    well(x-1.6,3.8,Math.PI/2);
    item('wash',x+1.8,-3.5,4.332,.153,2.421,.2);
    item('crops',x-1.8,-4.2,3.6,4.2,.632);
    table(x+1.6,5.2);
  }
  if(key==='artisan'){
    item('loom',0,0);
    for(const z of [-1.8,4])for(const x of [-8.5,0,8.5])plan.push([x,z,.357,.357,6.62,'post']);
    item('vats',11.5,9.6,5.4,3.2,1.462);
    item('straw',12,3.4,3,3,2.73);
    well(3.2,10.6,Math.PI);
  }
  if(key==='poorQuarter'){
    for(const [x,z,w,yaw] of hurdles)plan.push([x,z,w,.226,1.624,'hurdle',yaw]);
    item('fence',0,0);
    item('crops',2.4,.8,7.6,5.2,.642);
    item('straw',11.8,1.2,3.382,3.382,3.311);
    item('straw',14,-1.8,2.748,2.748,2.544);
    item('wash',-2.8,3.2,4.332,.153,2.421,-.35);
    well(-1.8,9.8,Math.PI);
    item('wood',3.5,10.6,3.2,1.8,1.176);
  }
  return props;
}

// Scale the number of furrows with the bed rather than stretching a
// cabbage to fit a garden. The front path stays open to the household.
function plant(place,recipes,x,z,w,d,seed){
  const cols=Math.round(w/1.91),rows=Math.floor((d-.23)/.694);
  const spacing=(d-.271)/rows;
  place(w>4?recipes.family:recipes.home,x,0,z);
  place(recipes.soil,x,.069,z,0,w-.171,.146,d-.171);
  for(let i=0;i<cols;i++)for(let j=0;j<rows;j++){
    const n=i*rows+j,k=n+seed;
    const u=x+w*((i+.5)/cols-.5),v=z+(j-(rows-1)*.5)*spacing;
    const yaw=Math.sin(k*2.61)*.045+(k%2?Math.PI:0);
    const sx=w/cols*.452,sy=1.074+Math.sin(k*1.359)*.158;
    const vine=j===0&&(i===0||cols===4&&i===1);
    place(!vine&&(k%5===0||k%5===2)?recipes.onions:recipes.cabbage,u,.149,v,yaw,sx,sy,spacing*1.447);
    if(vine)place(recipes.trellis,u,.149,v,yaw,sx,1,1);
  }
}

// Assemble many different parcels into one spatial batch per type of
// object. The ward visibility pass can then cull each crop row, well or
// stack of firewood at its own position, independently of its parent.
export function furnishWards(group,protos,matrices,tiles,light,fodderRicks=[]){
  const recipes=[];
  function recipe(name,geometry,material=tiles,range=79){
    const r={name,geometry,material,range,matrices:[]};
    recipes.push(r);
    return r;
  }
  const veg=gardenMaterial(),fabric=dyedLinen(),wood=weatheredJoinery();
  const rows=cropRows(part),pile=stackedFirewood(part);
  const firewood=recipe('log-stack',pile.geometry,pile.material,48);
  const fence=recipe('bamboo',farmHurdles(),wood,102);
  const crops={
    cabbage:recipe('cabbage',rows.cabbage,veg,36),
    onions:recipe('onions',rows.onions,veg,36),
    trellis:recipe('climbing-beans',rows.trellis,veg,48),
    family:recipe('large-bed',bedFrame(7.6,5.2),wood),
    home:recipe('small-bed',bedFrame(3.6,4.2),wood),
    soil:recipe('loam',part((box,place)=>{
      const soil=new THREE.BoxGeometry(),uv=soil.attributes.uv;
      for(let i=0;i<uv.count;i++)uv.setXY(i,.509+.465*uv.getX(i),.021+.467*uv.getY(i));
      place(soil,0x6f513b,0,0,0);
    }),veg),
  };
  const well=recipe('draw-well',wellAtRest(),tiles,63);
  const table=recipe('tea-seat',teaStones(),tiles,64);
  const go=recipe('board',teaSetting(true),tiles,37),books=recipe('books',teaSetting(false),tiles,37);
  function line(shop,id){
    const g=hangingLine(shop,id),name=shop?'dye-rack':'laundry-'+id,range=shop?148:84;
    return [recipe(name,g.timber,wood,range),recipe(name+'-cloth',g.linen,fabric,range)];
  }
  const vat=recipe('dye-vats',dyeWorks(),wood);
  const silk=line(true,0),laundry=[line(false,0),line(false,1)];
  const ricks=[];
  const placeRick=rickBatches(part,ricks,light);
  ricks[0].range=112;
  ricks[1].range=39;
  ricks[1].material=wood;
  for(const batch of ricks)batch.matrices.push(...fodderRicks);
  recipes.push(...ricks);
  for(const m of [wood,fabric,pile.material,veg])light?.light(m,{shade:.17,spill:.98});
  const transform=new THREE.Object3D();
  for(const [i,proto] of protos.entries()){
    if(!proto.props.length)continue;
    for(const matrix of matrices[i]){
      function place(r,x,y,z,angle=0,sx=1,sy=1,sz=1){
        transform.position.set(x,y+floor,z);
        transform.scale.set(sx,sy,sz);
        transform.rotation.y=angle;
        transform.updateMatrix();
        r.matrices.push(new THREE.Matrix4().multiplyMatrices(matrix,transform.matrix));
      }
      const e=matrix.elements;
      const parcel=Math.abs(Math.floor(e[12]*73+e[14]*317));
      for(const {type,x,z,w,d,yaw} of proto.props){
        const seed=Math.abs(parcel+Math.round(x*17+z));
        switch(type){
          case 'table':
            place(table,x,0,z);
            place(seed%2?go:books,x,0,z,seed%4*Math.PI/2);
            break;
          case 'well':place(well,x,0,z,yaw);break;
          case 'fence':place(fence,0,0,0);break;
          case 'straw':{
            const size=w/2.79;
            placeRick(place,[x,0,z,seed%7,size,size,size]);
            break;
          }
          case 'wood':
            for(let j=-1;j<=1;j++)for(let k=0;k<3;k++){
              place(firewood,x+1.003*j,0,z+(k-1)*.573+.17,Math.sin(k+j)*.043,1,1.21+.18*Math.sin(j+k),1.247);
            }
            break;
          case 'crops':plant(place,crops,x,z,w,d,seed);break;
          case 'vats':place(vat,x,0,z);break;
          case 'loom':for(const r of silk)place(r,x,0,z);break;
          case 'wash':for(const r of laundry[seed%2])place(r,x,0,z,yaw);break;
        }
      }
    }
  }
  let count=0;
  for(const r of recipes){
    if(!r.matrices.length){r.geometry.dispose();continue;}
    const inst=new THREE.InstancedMesh(r.geometry,r.material,r.matrices.length);
    inst.name='bianliang-household-'+r.name;
    inst.receiveShadow=true;
    // Thin suspended fabric needs the folds and gaps between bolts.
    // Solid objects use the compact shadow outlines in building-shadows.
    inst.castShadow=r.material===fabric||r===fence||r===go||r===books;
    inst.userData.detail=true;
    inst.userData.wardRange=[r.range,r.range+14];
    for(let j=0;j<r.matrices.length;j++)inst.setMatrixAt(j,r.matrices[j]);
    inst.computeBoundingSphere();
    group.add(inst);
    count++;
  }
  return count;
}
