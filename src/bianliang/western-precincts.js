import * as T from 'three/webgpu';
import {joinery,signs,half,STONE,PAVING,METAL,PAINT,LIME,CLOTH,red,gum,ink,brass} from '../world/landmark-joinery.js';
import {pushAlignedOrObbCollider} from '../song-metrics.js';
import {registerWalkablePlatform} from '../walkable-surfaces.js';
import {pavilionFrame} from './garden-frame.js';
import {stoneBench} from './garden-terraces.js';
import {weiqi} from './garden-pavilions.js';
import {goldIsland,jadeIsland} from './western-lakes.js';
import {raceCrossing} from './race-bridge.js';
import {boatHouse} from './garden-boathouse.js';
import {courtyardTrees} from './court-groves.js';

const {PI,cos,sin,tan,min,max,round,ceil}=Math;
const octagon=new T.CylinderGeometry(1,1,1,8,1,false,PI/8);
const granite=[0x827969,0x958777,0x978c77,0x857f72,0x857e6c,0x8e877a];
const pale=0xaea492,dark=0x605f53;
const pillar=new T.CylinderGeometry(.85,1,1,12);

function shoreWall(m,y,k,halfRun){
  const {box}=m;
  // Stretcher courses have open joints over a continuous dark bedding
  // layer. Project the foot at the waterline, with separately cut copings.
  const n=round(halfRun/.937);
  for(let i=0;i<10;i++){
    const offset=i%2*.5,top=-.438-.348*i;
    const lip=.119+i*.029;
    const face=halfRun+lip*tan(PI/8);
    for(let j=0;j<n+offset;j++){
      const a=face*(2*max(0,j-offset)/n-1),b=face*(2*min(n,j+1-offset)/n-1);
      const tone=top<.34-y?0x494f41:top<.783-y?0x666653:granite[(i*3+7*j+5*k)%6];
      box(tone,(a+b)*.5,top-.169,lip-.178,b-a-.021,.337,.356,STONE);
    }
  }
  box(0x635c4d,0,-.992,.185,2*halfRun+.158,.147,.208,STONE);
  box(0x575542,0,.076-y,.343,2*halfRun+.277,.207,.173,STONE);
  for(const s of signs){
    const u=halfRun*s*.716;
    box(0x81796a,u,-1.818,.32,1.283,2.923,.68,STONE);
    box(0xafa187,u,-.572,.425,1.525,.242,.712,STONE);
    box(0x524f41,u,.111-y,.476,1.455,.342,.548,STONE);
    box(dark,u,-.911,.721,.603,.211,.288,STONE);
  }
}
function stoneEdge(m,detail,a,b,posts=true){
  const {box}=m,n=ceil((b-a)/2.593),pitch=(b-a)/n;
  for(let i=0;i<=n;i++){
    const x=a+i*pitch;
    if(posts||i<n){
      box(0x979184,x,.083,0,.447,.166,.433,STONE);
      box(pale,x,.62,0,.247,1.103,.261,STONE);
      box(0x877e71,x,1.107,0,.325,.103,.322,STONE);
      detail.add('pierCap',x,1.157,0,.762);
    }
    if(i===n)break;
    const u=x+pitch*.5,len=pitch-.184;
    box(0x928977,u,.082,0,pitch,.166,.281,STONE);
    box(pale,u,.281,0,len,.142,.14,STONE);
    box(0x958d7e,u,.859,0,len,.144,.142,STONE);
    box(pale,u,.957,0,len,.102,.207,STONE);
    detail.add('fret',u,.573,0,(pitch-.241)/2.94,.977,.92);
  }
}
function base(kit,spec,colliders){
  const {x,z,y,r,gate}=spec;
  const width=2*r/cos(PI/8);
  const name=spec===goldIsland?'jinming-quay':'qionglin-quay';
  const group=kit.landmark(x,y,z,0,r+3,name,detail=>{
    const m=joinery(true);
    function course(inset,top,bottom,tone,finish=STONE){
      const radius=(r-inset)/cos(PI/8);
      m.part(octagon,tone,0,(top+bottom)*.5,0,radius,top-bottom,radius,0,0,0,finish);
    }
    course(.391,-.338,-y-3.71,0x5a574b);
    course(.166,-.249,-.486,0x8d8474);
    course(.079,-.191,-.302,dark);
    course(0,0,-.204,0x9e937c,PAVING);
    const offset=r-.362,run=offset*tan(PI/8);
    for(let k=0;k<8;k++){
      const a=PI*k/4,dx=offset*sin(a),dz=offset*cos(a);
      m.frame(dx,0,dz,a);
      detail.face(dx,0,dz,a);
      shoreWall(m,y,k,run);
      for(const [from,to] of k===2?[[-run,-gate+.073],[gate-.073,run]]:[[-run,run]]){
        stoneEdge(m,detail,from,to,to<0);
        pushAlignedOrObbCollider(colliders,{ox:x,oz:z,baseY:y,yaw:a,
          lx:(from+to)*.5,lz:offset,ly0:-.12,w:to-from+.175,d:.339,h:1.542,tag:'western-quay-rail'});
      }
      // Three alternating stone bands sit flush just inside the rail.
      for(const [i,tone] of [0x746b5e,0xb2a388,0x7b7265].entries()){
        const d=.576+.218*i;
        const reach=(offset-d-.117)*tan(PI/8);
        if(k===2){
          for(const f of signs)m.box(tone,f*(reach+gate)*.5,-.0171,-d,reach-gate,.049,.206,STONE);
        }else m.box(tone,0,-.0171,-d,2*reach,.049,.206,STONE);
      }
    }
    m.reset();
    const u=r-2.382;
    for(const f of signs)for(const s of signs)stoneBench(m,f*5.346,s*u,s>0?PI:0);
    return {geometry:m.finish(),site:m.site};
  });
  registerWalkablePlatform(group,{width,depth:width,topY:0,baseY:-y-3.71,sides:8,exact:true});
  return group;
}

const bowl=new T.LatheGeometry([[0,0],[.07,0],[.072,.027],[.123,.052],[.157,.101],
 [.162,.136],[.153,.136],[.142,.092],[.108,.057],[.065,.042],[0,.038]]
  .map(([x,y])=>new T.Vector2(x,y)),12);
const flask=new T.LatheGeometry([[.05,0],[.107,.04],[.128,.175],[.107,.232],[.048,.289],
 [.039,.353],[.065,.381],[.061,.405],[.046,.403],[.028,.358],[.023,.292]]
  .map(([x,y])=>new T.Vector2(x,y)),14);
const fruit=new T.SphereGeometry(1,8,5);

// A pair of set tables, with the centre of the approach kept open.
function banquet(kit,x,y,z,side){
  return kit.landmark(x,y,z,side>0?PI:0,5.1,'qionglin-banquet',detail=>{
    const m=joinery(true),{box,part}=m;
    for(const f of signs){
      for(const u of [-3.867,0,3.867]){
        m.post(u,f*1.924,0,3.276,.131,red);
        detail.add('columnBase',u,0,f*1.924,.147);
        m.bracket(u,3.127,f*1.924);
        box(0x435c51,u,3.209,0,.215,.243,4.745,PAINT);
      }
      box(gum,0,3.36,f*2.073,8.55,.282,.231);
      box(0x35534e,0,3.49,f*2.073,8.891,.105,.203,PAINT);
      for(const sign of signs){
        const u=sign*2.112;
        detail.add('lantern',u,2.619,f*2.071,.269,.315,.269);
        m.site.lights.push([u,2.619,f*2.071,.296]);
      }
    }
    box(ink,0,3.568,0,8.644,.149,4.478);
    m.roof(0,3.632,0,10.109,5.8,1.284,{tone:0x314740,trim:0x3b6654,edge:false});
    m.solid(0,3.116,0,8.433,1.811,4.304,'roof');
    box(gum,0,.798,0,6.437,.128,1.213);
    box(0x743329,0,.869,0,6.526,.046,1.308,PAINT);
    box(0xd3a466,0,.898,0,6.55,.014,.492,CLOTH);
    m.solid(0,0,0,6.426,.886,1.217,'feast');
    for(const f of signs)for(const s of signs)for(const u of [.246,2.979]){
      const a=s*u;
      box(gum,a,.416,.524*f,.123,.739,.123);
      box(ink,a,.082,.524*f,.171,.162,.163);
    }
    for(const f of signs){
      box(ink,0,.658,.539*f,6.384,.217,.071);
      box(brass,0,.702,.583*f,6.336,.015,.017,METAL);
    }
    for(let i=0;i<6;i++){
      const u=(i-2.5)*1.041;
      const jade=i%2?0xa9b6a1:0x88a99d;
      for(const f of signs){
        part(bowl,jade,u,.893,f*.415,.809,.771,.809,0,0,0,LIME);
        part(pillar,0x8d5b2c,u,.965,f*.415,.103,.006,.103);
        for(const s of signs)box(ink,u+.273+s*.016,.899,f*.434,.011,.012,.313,0,0,-.113*f);
      }
      part(flask,i%2?0x526a54:0xa0ad97,u-.293,.905,.038,1,1,1,0,0,0,LIME);
      part(bowl,0xcdbea4,u+.127,.905,-.009,1.218,.697,1.218,0,0,0,LIME);
      for(let j=0;j<5;j++){
        const t=j*2.49,q=j<4?.079:.039;
        part(fruit,(j+2*i)%3===0?0xb4592e:0xc1822c,u+.127+q*cos(t),j<4?1.011:1.096,q*sin(t),.053,.056,.053);
      }
    }
    return {geometry:m.finish(),site:m.site};
  });
}

function companions(kit){
  const {x,y,z}=goldIsland;
  // Four independent eave lines leave a clear gap around the main hall.
  // The east and west pavilions open on the bridge axis.
  for(let k=0;k<4;k++){
    const a=k*half,dx=sin(a)*24.864,dz=cos(a)*24.864;
    const size=k%2?10.503:9.547;
    kit.landmark(x+dx,y,z+dz,a,8.68,'jinming-side-hall',detail=>{
      const m=joinery(true);
      if(k===3||k===0)weiqi(m,size*.274);
      const plan=pavilionFrame(m,detail,{size,stories:k%2?1:2,green:k%2===0});
      return {geometry:m.finish(),site:m.site,plan};
    });
  }
}

function viewingGallery(kit){
  const h=kit.landmark(-1536,2.319,432,-half,18,'jinming-baojin',detail=>{
    const m=joinery(true);
    m.box(0x645f51,0,-.674,0,20.119,.991,20.119,STONE);
    m.box(0x958d76,0,-.179,0,20.733,.207,20.733,STONE);
    m.box(0xac9c82,0,-.067,0,20.52,.134,20.52,PAVING);
    const plan=pavilionFrame(m,detail,{size:16.493,stories:3,green:true,label:'寶津樓'});
    return {geometry:m.finish(),site:m.site,plan};
  });
  registerWalkablePlatform(h,{width:20.52,depth:20.52,topY:0,baseY:-1.17,exact:true});
  return h;
}

export function westernLakes(ctx){
  const {palaces:kit,colliders,groundChecks,staticGroup}=ctx;
  const gold=base(kit,goldIsland,colliders),jade=base(kit,jadeIsland,colliders);
  const {x,y,z}=goldIsland;
  const j=kit.add({x,z,baseY:y,forecourt:y,width:22.982,depth:13.117,terraceH:1.813,
    tiers:2,bays:5,wallH:8.417,yaw:half,role:'gate',label:'水心殿',doubleEave:true});
  companions(kit);
  raceCrossing(kit);
  const q=jadeIsland;
  const h=kit.add({x:q.x-5.571,z:q.z,baseY:q.y,forecourt:q.y,width:22.816,depth:12.753,
    terraceH:1.675,tiers:2,bays:5,wallH:7.551,yaw:half,role:'inner',label:'聞喜殿',
    doubleEave:true,verdant:true});
  const trees=[],blossom=[];
  for(const a of signs)for(const b of signs){
    trees.push([x+a*18.731,z+b*18.885,1.74,a*b>0?'peach':'broadleaf']);
    trees.push([x+a*24.313,z+b*13.891,1.517,a*b<0?'peach':'apricot']);
    blossom.push([q.x+(a<0?-15.631:13.42),q.z+b*20.413,1.641,a<0?'broadleaf':'peach']);
    blossom.push([q.x+(a<0?-21.918:23.415),q.z+b*11.167,1.356,a*b<0?'apricot':'ginkgo']);
  }
  courtyardTrees(kit,staticGroup,y,trees);
  courtyardTrees(kit,staticGroup,q.y,blossom);
  for(const side of signs)banquet(kit,q.x+16.381,q.y,q.z+side*8.814,side);
  groundChecks.push({name:'jinming-island-five-halls',x,z,baseY:-3.71},
    {name:'qionglin-island-hall',x:q.x,z:q.z,baseY:-3.71});
  kit.west={gold,jade,state:j,feast:h,boathouse:boatHouse(kit),gallery:viewingGallery(kit)};
}
