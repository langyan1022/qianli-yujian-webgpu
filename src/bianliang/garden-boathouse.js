import * as T from 'three/webgpu';
import {joinery,signs,half,STONE,METAL,PAINT,gum,ink,red,brass} from '../world/landmark-joinery.js';
import {registerWalkablePlatform} from '../walkable-surfaces.js';
import {hippedRoof} from './palace-roofs.js';
import {dock,wharfPiers,berths} from './western-lakes.js';

const {PI}=Math;
const elm=0x674330,umber=0x493223,cedar=0x674028,celadon=0x365953;
const rope=0xb4935c,rust=0x482f22;
const boards=[0x795439,0x855e42,0x75513b,0x8e6b47,0x896344,0x765236,0x856249];
const peg=new T.CylinderGeometry(1,1,1,10);
const hitch=new T.TorusGeometry(1,.094,5,19);
const cask=new T.LatheGeometry([[0,0],[.86,0],[1,.42],[.98,.62],[.86,1],[0,1]]
  .map(([x,y])=>new T.Vector2(x,y)),12);

function bollard(m,x,z){
  const {part,box}=m;
  box(ink,x,.061,z,.418,.122,.349);
  part(peg,elm,x,.424,z,.121,.781,.121);
  part(peg,rust,x,.156,z,.136,.117,.136,0,0,0,METAL);
  part(peg,ink,x,.774,z,.148,.102,.148);
  for(let i=0;i<4;i++)part(hitch,rope,x,.483+i*.032,z,.138,.138,.153,half);
  m.solid(x,0,z,.412,.817,.336,'bollard');
}

function pier(m,pier,index){
  const {x,width}=pier,{box,part,strut}=m;
  const q=width*.5;
  box(umber,x,-.102,4,width,.202,32.014);
  for(let i=0;i<94;i++){
    const z=-12+(i+.5)*32/94;
    box(boards[(i*31+i*i+index*3)%7],x,-.053,z,width-.112,.106,32/94-.013);
  }
  for(const f of signs){
    const u=x+f*(q-.357);
    box(0x61422e,x+f*(q-.043),-.149,4,.105,.298,32);
    box(0x473226,u,-.343,4,.31,.41,32.08);
    for(let j=0;j<9;j++){
      const z=-11.74+j*3.917;
      part(peg,0x3b3125,u,-2.33,z,.224,4.006,.224);
      part(peg,0x333728,u,-2.928,z,.236,2.36,.236);
      part(peg,0x353429,u,-.721,z,.232,.138,.232,0,0,0,METAL);
      if(j<8)strut([u,-.545,z],[u,-2.677,z+3.917],.161,.179,elm);
      if(j===8||j===6||j===2){
        const dx=x+f*(q+.041);
        box(0x54402c,dx,-1.157,z,.214,2.683,.268);
        box(0x363527,dx,-2.294,z,.222,.443,.272);
        box(ink,dx,-.426,z,.234,.117,.315);
        for(let k=0;k<3;k++)part(hitch,rope,dx,-1.226-k*.051,z,.191,.211,.227,half);
      }
      if(f===1)box(umber,x,-.418,z,width+.041,.334,.411);
    }
    for(const z of [-10.7,16.924])bollard(m,x+f*(q-.322),z);
    const outside=(index===0&&f<0)||(index===5&&f>0);
    if(outside){
      m.frame(x+f*(q-.105),0,3,half*f);
      m.rail(0,0,0,29.833,gum,.951);
      for(let i=0;i<=9;i++)box(ink,(i-4.5)*3.303,.538,0,.154,1.093,.158);
      m.reset();
    }
  }
  // A timber rubbing strip bridges the ends of the piles.
  box(0x38281e,x,-.32,19.978,width+.114,.498,.162);
  strut([x-q+.34,-1.708,19.766],[x+q-.34,-.371,19.766],.171,.175,cedar);
  strut([x+q-.34,-1.708,19.596],[x-q+.34,-.371,19.596],.171,.175,cedar);
}

function backWalk(m){
  const {box}=m;
  box(0x595041,0,-1.683,-17,80.61,3.086,10,STONE);
  box(ink,0,-.106,-17,80.62,.21,10);
  for(let i=0;i<30;i++)for(let j=0;j<12;j++){
    const x=(j-5.5)*80.62/12;
    box(boards[(i*3+j*4)%7],x,-.058,-22+(i+.5)/3,80.62/12-.012,.116,.32);
  }
  for(let i=-2;i<=2;i++){
    const x=i*dock.pitch;
    box(umber,x,-.239,-12,11.893,.45,.233);
    for(let j=0;j<7;j++){
      const u=x+(j-3)*1.796;
      box(0x493727,u,-1.516,-11.848,.256,2.864,.31);
      box(0x373829,u,-2.343,-11.838,.278,.459,.32);
    }
    box(gum,x,-.944,-11.665,11.888,.272,.257);
    box(0x514a31,x,-1.785,-11.665,11.888,.212,.244);
    m.rail(x,0,-12.162,11.924,elm,.96);
    for(let j=-2;j<=2;j++)box(ink,x+j*2.893,.521,-12.162,.161,1.042,.165);
  }
}

function tools(m,x,z,reverse){
  const {part,box}=m;
  m.frame(x,0,z,reverse?PI:0);
  // Oak staves and dark iron hoops, coiled hawser on one lid.
  for(let j=0;j<3;j++){
    const dx=(j-1)*.839,dy=.87+.083*j,r=.37;
    part(cask,j%2?elm:0x855937,dx,0,0,r,dy,r);
    for(const t of [.107,.269,.757,.904]){
      const radius=r*(t===.107||t===.904?.922:.984);
      part(peg,0x433b30,dx,dy*t,0,radius,.048,radius,0,0,0,METAL);
    }
    if(j===1)for(let i=0;i<5;i++)part(hitch,rope,dx,dy+.027+i*.047,0,.23,.25,.275,half);
  }
  m.solid(0,0,0,2.417,1.113,.775,'barrels');
  for(let j=0;j<4;j++){
    const dx=2.071+(j%3)*1.362,dz=.021*(j%2),y=j===3?.857:0;
    box(elm,dx,y+.419,dz,1.295,.833,.934);
    for(const f of signs){
      for(let i=0;i<4;i++){
        box(boards[(j+i)%7],dx,y+.105+i*.206,dz+f*.47,1.282,.198,.079);
      }
      box(gum,dx+f*.442,y+.43,dz,.093,.86,1.081);
      box(0x594332,dx+f*.442,y+.402,dz,.048,.091,1.086,METAL);
    }
  }
  m.solid(3.432,0,0,4.046,.904,1.112,'crates');
  m.solid(2.071,.851,0,1.295,.849,1.111,'crates');
  m.reset();
}

function storeFront(m,x){
  const {box}=m;
  // Three-bay shuttered store at the back of each slip. Six north-facing
  // passages behind the pile lines lead in directly from the embankment.
  const z=-14.537;
  m.solid(x,0,z,11.814,6.983,.374,'storefront');
  box(umber,x,3.284,z,11.825,6.568,.295);
  for(const f of signs){
    m.frame(x,0,z+f*.17,f>0?0:PI);
    for(let i=0;i<=4;i++){
      const u=(i-2)*2.952;
      box(elm,u,3.197,.041,.161,6.397,.184);
      if(i===4)continue;
      const mid=u+1.476;
      m.screen(mid,4.836,0,2.731,1.713,0xb7945d,.105);
      for(let j=0;j<7;j++)box(boards[(j+i*2)%7],u+.294+j*.395,1.924,.017,.389,3.751,.073);
      for(const a of [.231,1.832,3.579,5.782])box(gum,mid,a,.077,2.812,.186,.107);
      box(brass,u+2.416,1.832,.176,.105,.146,.072,METAL);
    }
    box(celadon,0,6.132,0,11.977,.467,.314,PAINT);
    m.reset();
  }
}

function posts(m,detail){
  const {post,box,strut}=m;
  const h=6.917;
  for(let i=0;i<wharfPiers.length;i++){
    const {x}=wharfPiers[i];
    for(const f of signs){
      const u=x+f*1.394;
      for(const z of [-13.744,-4.581,4.581,13.744]){
        post(u,z,0,h,.249,red);
        detail.add('columnBase',u,0,z,.268);
        box(0x714627,u,h-.253,z,.659,.102,.639,PAINT);
        for(const t of signs){
          if(z*t<9)strut([u,h-1.648,z],[u,h-.093,z+t*1.664],.238,.259,elm);
        }
        // Between adjacent pile rows the long lintels are triangulated
        // into the shoulders of the columns, leaving a clear central bay.
        if(i||f>0){
          if(i!==5||f<0)strut([u,h-2.156,z],[u+f*2.53,h-.16,z],.203,.234,red,PAINT);
        }
        if(Math.abs(z)>13){
          detail.face(u,0,z,z<0?PI:0);
          detail.add('corbel',0,h,0,1.156);
        }else m.bracket(u,h,z);
      }
      box(umber,u,h+.089,0,.437,.36,30.275);
      box(celadon,u,h+.412,0,.472,.291,30.571,PAINT);
      box(cedar,u,h+.863,0,.537,.667,30.621);
    }
  }
  for(const z of [-13.744,-4.581,4.581,13.744]){
    box(red,0,h-.131,z,80.439,.477,.408,PAINT);
    box(ink,0,h-.416,z,80.496,.131,.459);
    box(0x385553,0,h+.742,z,80.387,1.157,.327,PAINT);
    for(let i=-2;i<=2;i++){
      const x=i*dock.pitch;
      box(0x975532,x,h+.041,z,12.494,.094,.44);
      strut([x-4.876,h-.307,z],[x+4.876,h-.307,z],.203,.392,gum);
      if(Math.abs(z)>13)for(const f of signs){
        const c=f*4.292;
        const w=z>0?1:-1;
        detail.face(x,0,z,w>0?0:PI);
        detail.add('corbel',c,h,0,.881);
        detail.add('beam',c,h-.127,.203,.663,.656,.671);
        box(umber,x+c,h-.419,z+w*.734,.181,.163,1.692);
        detail.add('lantern',c,h-1.648,1.424,.474);
        m.site.lights.push([x+c,h-1.648,z+w*1.424,.474]);
      }
    }
  }
  detail.face(0,0,0,0);
  // The two long sides are above the outermost walkways.
  for(const f of signs){
    const c=39.913*f;
    box(celadon,c,7.57,0,.286,1.155,27.625,PAINT);
    box(red,c,6.756,0,.417,.455,27.889,PAINT);
    m.frame(c,0,0,half*f);
    for(let j=0;j<3;j++){
      const mid=(j-1)*9.162;
      m.rail(mid,0,0,8.814,red,1.05);
      box(gum,mid,5.183,0,8.869,.152,.268);
      for(let k=0;k<6;k++)m.screen(mid+(k-2.5)*1.423,5.865,0,1.34,1.167,0xb99964);
    }
    m.reset();
  }
  for(let i=-18;i<=18;i++){
    box(ink,i*2.171,8.061,0,.201,.225,31.997);
    box(0x57351f,i*2.171,7.897,0,.114,.112,31.916);
  }
  box(0x65442d,0,8.199,0,81.769,.246,30.889);
  for(const f of signs){
    box(gum,0,7.961,f*15.631,82.482,.21,.223);
    box(celadon,0,8.099,f*15.631,82.649,.138,.254,PAINT);
  }
  hippedRoof(m,detail,8.314,86.12,34.571,6.674,0x3a4445,0x2d5348);
  m.solid(0,6.542,0,80.214,7.834,27.711,'roof');
}

function nameBoard(m){
  const {box}=m,y=6.263,z=15.171;
  box(ink,0,y,z,4.983,1.731,.227);
  for(const f of signs){
    const x=f*2.414;
    box(0x744430,0,y+f*.805,z,5.114,.133,.283);
    box(brass,0,y+f*.738,z+.152,4.813,.052,.061,METAL);
    box(cedar,x,y,z,.132,1.791,.28);
    box(ink,f*1.863,y+1.316,z-.052,.131,.955,.149);
    box(brass,x,y,z+.139,.072,1.68,.061,METAL);
  }
  return {label:'奧屋',board:{width:4.73,height:1.416,localY:y,localZ:z+.123}};
}

export function boatHouse(kit){
  const h=kit.landmark(dock.x,dock.y,dock.z,0,48,'jinming-boathouse',detail=>{
    const m=joinery(true);
    backWalk(m);
    wharfPiers.forEach((p,i)=>pier(m,p,i));
    for(let i=-2;i<=2;i++){
      const x=i*dock.pitch;
      storeFront(m,x);
      if(i!==0)tools(m,x+(i<0?-1.776:1.776),-15.393,i>0);
    }
    for(const {x,z,size,side} of berths){
      for(const a of [-2.931,3.49])bollard(m,x-dock.x+side*(1.23*size+.268),z-dock.z+a*size);
    }
    posts(m,detail);
    const plan=nameBoard(m);
    return {geometry:m.finish(),site:m.site,plan};
  });
  const platform=(x,z,width,depth)=>registerWalkablePlatform(h,{x,z,width,depth,baseY:-5.29,topY:0,exact:true});
  platform(0,-17,dock.edge*2,10);
  for(const p of wharfPiers)platform(p.x,4,p.width,32);
  return h;
}
