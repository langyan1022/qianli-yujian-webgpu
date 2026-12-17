// +v points toward the public road. -v faces the rear wall of the garden.
export const grounds=[
  {id:'yujin',label:'玉津園',room:'觀稼堂',x:240,z:1740,yaw:Math.PI,seed:31,
    wood:0x733b28,red:0x893827,trim:0x294f4b,wall:0xbfa780,roof:0x3f5250},
  {id:'yichun',label:'宜春苑',room:'養芳館',x:1690,z:360,yaw:0,seed:37,
    wood:0x783527,red:0x94342b,trim:0x3b5a50,wall:0xd0b88c,roof:0x485851},
  {id:'ruisheng',label:'瑞聖園',room:'嘉穀堂',x:1060,z:-1740,yaw:0,seed:43,
    wood:0x65402a,red:0x7e3925,trim:0x384f53,wall:0xc2ac86,roof:0x464849},
];
export const yard={y:2.2,halfW:33.63,halfD:25.89,gate:25.436,axis:-13.427,
  terrace:.391,landing:6.141,stair:.362,path:.066,side:23.825,wing:-12.545};
for(const p of grounds){
  p.c=Math.round(Math.cos(p.yaw));
  p.s=Math.round(Math.sin(p.yaw));
}
export function gardenPoint(p,u,v){
  return {x:p.x+p.c*u+p.s*v,z:p.z-p.s*u+p.c*v};
}
export function gardenLocal(p,x,z){
  return {u:(x-p.x)*p.c-(z-p.z)*p.s,v:(x-p.x)*p.s+(z-p.z)*p.c};
}
export function gardenAt(x,z){
  if(z>-1690&&z<1690&&(x<1635||x>1740))return;
  for(const p of grounds)if(Math.abs(x-p.x)<48&&Math.abs(z-p.z)<48)return p;
}

// Leave a continuous 4.8 m walk along the ceremonial axis. Secondary
// walks meet its edge rather than occupying the same horizontal plane.
const {axis,landing,wing,side}=yard;
function gardenWays(p){
  const front=p.id==='yichun'?42.095:p.id==='yujin'?47.449:40.089;
  const a=axis+landing,b=axis-landing;
  const walk=[
    [0,(a+front)/2,4.8,front-a],
    [0,b-.86375,2.995,1.7275],
    [0,-22.454,31.121,2.317],
  ];
  // Separate the forecourt flanks at the gate threshold.
  for(const s of [-1,1]){
    walk.push([s*4.79,yard.gate,4.78,5.52]);
    for(const v of [-4.4,12.8])walk.push([s*14.36,v,23.92,2.412]);
    walk.push([s*20.424,4.2,2.463,14.788],
      [s*14.453,-13.451,2.215,15.69],
      [s*side,wing+5.91,2.671,2.058]);
  }
  return walk;
}

// The three parterres occupy distinct areas of the same pair of courts.
// Each tuple is a centre, full size and species. Details use the same
// coordinates for planting, soil, walking, and the workers tending them.
function flowerBeds(p){
  const plots=[],water=p.id==='yujin',spring=p.id==='yichun';
  for(const s of [-1,1]){
    plots.push([s*28.91,-21.697,4.201,4.327,s>0?'bamboo':'ginkgo',.983],
      [s*18.644,-22.149,4.524,3.78,'bamboo',1],
      [s*28.4,17.73,5.305,6.982,water?'willow':s>0?'broadleaf':'peach',1.116],
      [s*10.034,31.378,5.642,4.346,spring?'peach':s>0?'ginkgo':'willow',1.056],
      [s*19.443,20.542,4.311,4.426,spring?'rock':s>0?'peach':'bamboo',.98]);
    if(water||spring)plots.push([s*10.941,18.456,6.46,4.34,'flowers',1]);
    if(water)plots.push([s*27.311,4.138,6.183,9.373,s>0?'rock':'bamboo',1.235]);
    if(spring){
      for(const u of [7.641,15.342])for(const v of [.431,8.13])
        plots.push([u*s,v,5.842,5.569,'flowers',1]);
      for(const v of [.443,8.116])plots.push([27.473*s,v,5.89,4.95,v>5?'peach':'flowers',1]);
    }
    if(!water&&!spring)plots.push([s*27.56,4.274,5.589,8.584,'broadleaf',.893]);
  }
  return plots;
}

function gardenFields(p){
  if(p.id==='yujin')return [[-17.86,31.31,7.137,6.42,'wheat'],[18.85,31.112,9.048,6.73,'rape']];
  if(p.id!=='ruisheng')return [];
  const field=[];
  for(const side of [-1,1])field.push(
    [11.182*side,.459,13.537,5.631,side>0?'wheat':'greens'],
    [11.182*side,7.943,13.537,5.559,side>0?'wheat':'rape'],
    [12.077*side,18.337,7.764,5.373,side>0?'greens':'wheat']);
  return field;
}

export function gardenLawn(p,x,z,r){
  const {u,v}=gardenLocal(p,x,z);
  if(Math.abs(v)>36||Math.abs(u)>40||Math.abs(v-yard.gate)<r+1.1||
    Math.abs(Math.abs(u)-yard.halfW)<r+1.1||v< -yard.halfD+1.08+r)return false;
  return !p.exclusions.some(([a,b,w,d])=>Math.abs(u-a)<w*.5+r&&Math.abs(v-b)<d*.5+r);
}

for(const p of grounds){
  p.walk=gardenWays(p);
  p.beds=flowerBeds(p);
  p.fields=gardenFields(p);
  p.exclusions=[...p.walk,...p.beds,...p.fields,[0,axis,23.237,12.63],[0,yard.gate,14,6.25]];
  for(const s of [-1,1]){
    p.exclusions.push([s*side,wing,11.848,11.392]);
    if(p.id==='yujin')p.exclusions.push([s*11.771,4.263,12.49,12.49]);
  }
}

const p=grounds[0],y=yard.y+.038;
export const yujinPools=[-1,1].map(side=>({
  ...gardenPoint(p,side*11.771,4.263),w:12.341,d:12.341,cut:1.126,
  circular:side>0,site:p.id,y,water:y+.455,bed:y+.053,lip:y+.659,
}));
