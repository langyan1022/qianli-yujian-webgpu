import * as T from 'three/webgpu';
import {joinery,PI,STONE,PAINT} from '../world/landmark-joinery.js';
import {markTree} from './ward-garden.js';
import {pavementTop} from './creek-crossings.js';

const {sin,cos,abs}=Math;
const pot=new T.LatheGeometry([[1.198,-.267],[1.182,.076],[1.06,.143],[1.118,.152],
 [1.118,.204],[.953,.221],[.951,.089]].map(([x,y])=>new T.Vector2(x,y)),12);
const humus=new T.CylinderGeometry(.98,.989,.193,12);
const spray=new T.SphereGeometry(1,5,3);
const lintel=new T.BoxGeometry(1,1,1);

function dress(m,lx,lz,r,index,gold){
  const a=.261799;
  const {part}=m;
  part(pot,0x897f6c,lx,0,lz,r,1,r,0,a,0,STONE);
  part(humus,0x534531,lx,.033,lz,r,1,r,0,a,0,10);
  // Worn coping stones, small clumps of woodland grass and fallen leaves.
  for(let j=0;j<12;j++){
    const t=j*PI/6;
    part(lintel,(j+index)%3?0xa39a85:0x958d7a,lx+cos(t)*.998*r,.214,lz+sin(t)*.998*r,
      r*.194,.071,r*.524,.014*sin(index+j),-t,0,STONE);
  }
  for(let j=0;j<9;j++){
    const t=j*2.39996+index*.17,x=lx+cos(t)*r*.672,z=lz+sin(t)*r*.672;
    for(let k=0;k<5;k++){
      const u=k*1.256637,h=.091+.066*cos(u+t);
      part(spray,k%2?0x5c612c:0x747b3d,x+.089*cos(u),.145+h*.496,z+.089*sin(u),
        .033,h+.022,.056,.561+h,PI/2-u,.144,PAINT);
    }
  }
  if(gold)for(let i=0;i<51;i++){
    const t=i*2.39996+index*.774,d=1.313*r+.548*(1.01+sin(17*t));
    part(spray,i%2?0xae8238:0xc9a853,lx+d*cos(t),.007,lz+d*sin(t),.067,.009,.037,.059,t,.068,PAINT);
  }
  m.solid(lx,0,lz,1.72*r,.271,1.72*r,'tree-well');
  m.solid(lx,.11,lz,.852*r,4.434,.852*r,'trunk');
}

export function courtyardTrees(palaces,parent,baseY,trees){
  const x0=trees[0][0],z0=trees[0][1];
  let radius=2;
  const m=joinery(true);
  for(const [i,[x,z,s,species='ginkgo']] of trees.entries()){
    const r=Math.min(1.64,Math.max(1.081,s*.725));
    markTree(parent,x,baseY+.046,z,s,false,species);
    radius=Math.max(radius,Math.hypot(x-x0,z-z0)+1.739);
    dress(m,x-x0,z-z0,r,i,species==='ginkgo');
  }
  palaces.landmark(x0,baseY,z0,0,radius,'palace-tree-wells',()=>({geometry:m.finish(),site:m.site}));
}

export function courtGroves(palaces,parent,base){
  // Keep the central audience area unobstructed. Trees follow the outer
  // edges of the ceremonial courts, then gather beside the private halls.
  const sites=[
    [[-47,19,1.527,'broadleaf'],[-48,46,1.957],[-44,94,1.64,'broadleaf'],[-86,98,2.11]],
    [[47,19,1.64,'broadleaf'],[48,46,1.877],[44,94,1.719,'broadleaf'],[86,98,1.93]],
    [[-122,31,1.814],[-176,33,1.76],[-185,58,1.496,'broadleaf'],[-116,58,1.411,'broadleaf']],
    [[-274,17,1.738],[-289,23,1.4,'peach'],[-243,20,1.616,'broadleaf'],[-248,96,1.77]],
    [[125,29,1.713,'broadleaf'],[172,23,1.783],[195,11,1.587,'peach'],[113.6,35,1.558,'peach']],
    [[-35,-62,2.149],[35,-62,2.027],[-73,-76,1.347,'peach'],[77,-76,1.614,'broadleaf']],
    [[-116,-62,1.557,'broadleaf'],[-182,-57,1.88],[-118,-101,1.389,'peach'],[-189,-101.94,1.511,'broadleaf']],
    [[-284,-123,1.917],[-252,-124,1.668,'broadleaf'],[-246,-204,1.646],[-288,-206,1.414,'peach']],
    [[-75,-139,1.897],[-65,-178,1.39,'broadleaf'],[-109,-185,1.687,'peach'],[-108,-132,1.556,'broadleaf']],
    [[-69,-256,1.989,'broadleaf'],[-47,-244,1.643,'peach'],[-42,-229,1.583],[-119,-213,1.572]],
    [[-279,-277,1.79],[-249,-281,1.599,'peach'],[-269,-359,1.974,'broadleaf']],
    [[-119,-273,1.474,'peach'],[-141,-278,1.409,'apricot'],[-185,-274,1.674,'broadleaf']],
    [[-38,-288,1.712,'broadleaf'],[-60,-296,1.563,'peach'],[-72,-319,1.764,'broadleaf'],[-72,-341,1.968]],
    [[73,-138,1.621,'broadleaf'],[107,-132,1.897],[65,-182,1.349,'apricot'],[110,-182,1.712]],
    [[119,-239,1.766],[109,-254,1.358,'peach'],[176,-274,1.822,'broadleaf'],[131,-272,1.587,'apricot']],
    [[61,-241,1.426,'apricot'],[69,-230,1.793,'broadleaf'],[49,-279,1.557,'peach'],[13,-279,1.685,'apricot']],
    [[-18,-344,1.788],[-8,-352,1.322,'peach'],[69,-344,1.493,'broadleaf'],[54,-334,1.295,'apricot']],
    [[132,-350,1.487,'peach'],[115,-340,1.577],[183,-339,1.776,'broadleaf'],[175,-369,1.454,'apricot']],
  ];
  for(const grove of sites){
    const [x,z]=grove[0];
    if(grove.some(([a,b])=>abs(pavementTop(a,b)-pavementTop(x,z))>.001)){
      for(const pt of grove) courtyardTrees(palaces,parent,base+pavementTop(pt[0],pt[1]),[pt]);
    }else courtyardTrees(palaces,parent,base+pavementTop(x,z),grove);
  }
}
