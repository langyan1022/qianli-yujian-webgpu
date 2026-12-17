import * as T from 'three/webgpu';
import {manger} from '../world/manger.js';
import {joinery,signs,half,STONE,LIME,PAVING,METAL,STRAW,gum,ink,cedar,ash,brass} from '../world/landmark-joinery.js';
import {registerWalkablePlatform} from '../walkable-surfaces.js';
import {stablePlans,bayPitch,stallX,ricks} from './stable-plan.js';

const boss=new T.SphereGeometry(1,8,5);
const ring=new T.TorusGeometry(.084,.013,5,12);
const slab=0x82796a,door=0x543427;
const deck={width:20.84,depth:26.74,topY:0,baseY:-.882,exact:true};

function barn(m){
  const {box,strut}=m;
  const x=-5.512,rear=-8.474,front=-2.55;
  // Lower lime wall with open upper vents. Through each vent one can
  // see the back purlin, cross beams and the far side of the yard.
  box(0xc2ad8b,rear,1.252,0,.234,2.504,24.66,LIME);
  box(0x756e60,rear,.396,0,.369,.794,24.81,STONE);
  box(ash,rear,.807,0,.398,.074,24.852,STONE);
  box(gum,rear,2.5,0,.318,.12,24.754);
  m.solid(rear,-.18,0,.361,4.061,24.82);
  for(let i=-65;i<=65;i++)box(door,rear,3.068,.188*i,.073,1.088,.049);
  for(const s of signs){
    m.wall({x,y:0,z:s*12.339,turn:s===1?0:Math.PI,w:5.975,h:3.879,bays:2,
      beams:door,tone:0xbca988,windows:0x665544});
    m.solid(x,-.18,s*12.263,6.155,4.03,.342);
    box(door,x,3.434,s*12.147,6.164,.243,.257);
  }
  for(const u of [rear,front]){
    box(door,u,3.712,0,.26,.292,25.42);
    box(cedar,u,3.512,0,.222,.094,25.54);
  }
  for(let j=0;j<=5;j++){
    const v=(j-2.5)*bayPitch;
    m.post(front,v,0,3.595,.161,door);
    box(door,rear,1.882,v,.323,3.76,.216);
    box(gum,x,3.917,v,6.969,.211,.225);
    box(door,x,4.753,v,.151,1.643,.153);
    for(const s of signs){
      strut([x+s*2.912,3.978,v],[x,5.384,v],.144,.138,cedar);
      strut([front,2.786,v],[front,3.574,v+.926*s],.105,.097,gum);
    }
    if(j<5)manger(m,stallX+1.046,0,v+bayPitch*.5,1.813,half);
    if(j===0||j===5)continue;
    for(const u of [-4.947,-7.358])box(door,u,.765,v,.135,1.53,.135);
    for(const y of [.407,.761,1.222])box(y>1?cedar:gum,x,y,v,5.937,.128,.102);
    m.solid(x,0,v,5.878,1.298,.14,'stall');
  }
  for(const z of [-9.6,0,9.6]){
    box(gum,front+.344,3.701,z,.831,.129,.132);
    m.light(front+.64,3.173,z,.202);
  }
  m.roof(x,3.937,0,26.712,7.947,1.779,{turn:half,gable:true,tone:0x44494a});
}

function fence(m,x,z,length,n,turn=0){
  m.frame(x,0,z,turn);
  for(let i=0;i<=n;i++){
    const u=(i/n-.5)*length;
    m.box(door,u,.649,0,.177,1.298,.166);
    m.box(slab,u,.124,0,.279,.251,.256,STONE);
    m.box(ink,u,1.238,0,.194,.072,.18);
  }
  for(const y of [.467,.982])m.box(cedar,0,y,.107,length+.201,.141,.109);
  m.solid(0,0,0,length+.154,1.14,.293,'fence');
  m.reset();
}

function watering(m){
  const {box}=m;
  const x=4.2;
  box(0x625c4f,x,.097,0,1.57,.197,6.21,STONE);
  box(0x373e34,x,.291,0,1.205,.253,5.948,STONE);
  for(const s of signs){
    for(let j=-2;j<=2;j++){
      box(j%2?0x766e59:0x686151,x+s*.613,.497,j*1.169,.174,.634,1.164,STONE);
      box(j%2?0x98917b:0x99947f,x+s*.612,.809,j*1.169,.221,.076,1.166,STONE);
    }
    box(slab,x,.488,s*2.997,1.413,.636,.16,STONE);
    box(ash,x,.816,s*2.996,1.46,.087,.169,STONE);
  }
  m.solid(x,0,0,1.476,.842,6.139,'trough');
  for(const s of signs){
    const z=s*5.735;
    for(const f of signs){
      box(door,3.735,.718,z+f*1.119,.168,1.437,.167);
      box(ash,3.735,.12,z+f*1.119,.252,.25,.256,STONE);
      m.part(ring,0x826440,3.829,1.309,z+f*1.119,1,1,1,0,half,0,METAL);
    }
    box(gum,3.64,.919,z,.125,.162,2.57);
    m.solid(3.686,0,z,.251,1.081,2.433,'hitching');
  }
}

function gate(m){
  const {box}=m;
  for(const s of signs){
    fence(m,6.084,s*12.709,7.232,3);
    m.post(s*2.245,12.703,0,3.162,.156,door);
    box(ink,s*2.245,3.092,12.703,.248,.142,1.346);
    box(gum,s*2.245,2.924,13.102,.093,.139,.793);
    m.light(s*2.245,2.457,13.408,.17);
    m.strut([s*2.245,2.408,12.703],[s*1.422,3.037,12.703],.116,.101,gum);
    for(const u of [-1,1])m.part(boss,brass,s*2.245,2.263,12.703+u*.149,.041,.044,.031,0,0,0,METAL);
  }
  box(gum,0,3.051,12.703,5.536,.243,.231);
  box(0x42241e,0,2.911,12.884,2.284,.717,.121);
  m.canopy(0,3.243,12.703,5.096,.948,.287,0x414845);
  return {width:2.245,height:.683,localY:2.911,localZ:12.953};
}

function build(plan){
  const m=joinery(true);
  const {box}=m;
  box(0x726e61,0,-.507,0,deck.width,.754,deck.depth,STONE);
  box(0x927758,0,-.086,0,deck.width-.56,.164,deck.depth-.628,LIME);
  box(slab,0,-.076,0,4.12,.152,deck.depth,PAVING);
  box(0x987345,-5.24,-.036,0,6.35,.079,24.24,STRAW);
  for(const s of signs){
    box(slab,s*10.255,-.078,0,.336,.156,26.735,STONE);
    box(0x665a4a,s*2.183,-.083,0,.244,.171,26.735,STONE);
    for(const end of signs)for(let i=0;i<9;i++){
      box(i%2?slab:ash,s*(2.505+i*.89),-.077,end*13.205,.885,.154,.329,STONE);
    }
  }
  barn(m);
  watering(m);
  fence(m,9.745,0,25.421,9,-half);
  const board=gate(m);
  for(const [x,z,k] of ricks)m.solid(x,0,z,1.966*k,2.49*k,1.966*k,'rick');
  return {geometry:m.finish(),site:m.site,plan:{label:plan.label,board}};
}

export function stableCourts(ctx,reserveBox){
  ctx.fodderRicks=[];
  for(const plan of stablePlans){
    const {id,x,z,yaw}=plan,width=yaw?28:22,depth=yaw?22:28;
    reserveBox(x,z,width*.5+3.5,depth*.5+3.5);
    const y=ctx.groundAt.meshGroundAt(x,z)+.118;
    const entry=ctx.palaces.landmark(x,y,z,yaw,18,'stable-court-'+id,()=>build(plan));
    registerWalkablePlatform(entry,deck);
    const surface=new T.Mesh(new T.PlaneGeometry(1.107,5.884),ctx.ditchWaterMat);
    surface.rotation.x=-half;
    surface.position.set(4.2,.704,0);
    surface.userData.noConsolidate=true;
    surface.name='stable-trough';
    entry.add(surface);
    for(const [u,v,k] of ricks){
      const mat=new T.Matrix4().makeRotationY(v+id);
      mat.scale(new T.Vector3(k,k,k)).setPosition(u,0,v).premultiply(entry.matrix);
      ctx.fodderRicks.push(mat);
    }
    ctx.buildings.push({x,z,width,depth,kind:'bianliang-city-stable-'+id});
  }
}
