import {DoubleSide} from 'three/webgpu';
import {carve,brass,bark,cedar,dark,solid,paintedWood} from './river-craft.js';
import {clothCanopy,awningRails} from './street-bays.js';
import {SongStandardNodeMaterial} from '../tsl/material-base.js';

// Standard-width four-leaf counter for the larger timber storefronts.
// Keep its front on the column line, clear of the stall pitches outside.
function table(){
  return carve(({block,box,post})=>{
    box(2.401,.69,.425,bark,0,.442,0);
    block(2.62,.078,.638,0x8c593b,0,.835,0,.013);
    box(2.539,.117,.479,0x432820,0,.098,0);
    for(let i=-2;i<=2;i++)box(.085,.739,.537,dark,i*.591,.449,0);
    for(const x of [-.887,-.297,.297,.887]){
      box(.481,.556,.064,cedar,x,.45,.221);
      box(.414,.448,.046,bark,x,.448,.252);
      box(.367,.406,.049,0x69402c,x,.448,.263);
      post(.039,.059,brass,x,.58,.302,6);
    }
    for(const s of [-1,1]){
      box(.078,1.533,.087,bark,1.169*s,1.531,-.209);
      box(.062,1.489,.064,cedar,.927*s,1.557,-.207);
    }
    for(let j=0;j<19;j++)box(.029,.24,.051,bark,(j-9)*.113,2.139,-.217);
    for(const y of [2,2.269])box(2.365,.047,.061,bark,0,y,-.216);
  });
}

function goods(index){
  return carve(({box,span,post,turn})=>{
    const y=.874;
    if(index===0){
      for(let i=-2;i<=2;i++){
        const x=i*.43,s=i%2?.827:1;
        const curve=[[0,0],[.124,0],[.153,.043],[.194,.251],[.174,.344],[.089,.42],[.094,.458],[0,.458]];
        turn(curve.map(([w,h])=>[w*s,h*s]),i%2?0x5b3123:0x382322,x,y,0,10);
        post(.114*s,.066*s,0xb23722,x,y+.459*s,0,9,.128*s);
        box(.114,.117,.035,0xbb4725,x,y+.227*s,.191*s,0,0,.784);
      }
    }else if(index===1){
      for(let i=-2;i<=2;i++){
        const x=.394*i;
        const green=i%2?0x6c9182:0xbbc5b1;
        turn([[0,0],[.117,0],[.142,.051],[.143,.242],[.093,.285],[0,.285]],green,x,y,0,10);
        post(.105,.036,0x987448,x,y+.289,0,10);
        post(.028,.026,brass,x,y+.324,0,8);
        box(.082,.12,.028,0xddc287,x,y+.134,.137);
      }
    }else if(index===2){
      const colours=[0x904333,0x41847a,0x45496f,0xc3843e,0xbfa178];
      for(let j=0;j<3;j++){
        const x=(j-1)*.671;
        for(let k=0;k<3+(j%2)*2;k++){
          span([x-.29,y+.051+k*.11,.096],[x+.29,y+.051+k*.11,.096],.056,.056,colours[(j*2+k)%5],8);
          box(.565,.101,.292,colours[(j*2+k)%5],x,y+.051+k*.11,-.054);
        }
      }
    }else{
      for(let i=-2;i<=2;i++){
        const x=.423*i;
        turn([[0,0],[.078,0],[.123,.027],[.177,.131],[.165,.145],[0,.134]],0x856143,x,y,0,9);
        post(.077,.088,[0xa33923,0xb48934,0x754f32,0x5f733f,0xb0652b][i+2],x,y+.174,0,9,.143);
      }
    }
  });
}

let stock;
function buildKit(){
  const jars=new SongStandardNodeMaterial({vertexColors:true,roughness:.445});
  jars.name='town-counter-goods';
  const canvas=[0x375256,0xac7035,0x775644,0xa64930].map(color=>
    new SongStandardNodeMaterial({vertexColors:true,color,roughness:.932,side:DoubleSide}));
  return {merchandise:[0,1,2,3].map(goods),table:table(),wood:paintedWood(),jars,shade:clothCanopy(),rail:awningRails(),canvas};
}

export function furnishStreetWindow(parent,width,depth,height,trade){
  const kit=stock??=buildKit();
  const hd=depth*.5;
  const f=solid(parent,'carved-sales-counter',kit.table,kit.wood);
  const g=solid(parent,'front-rack',kit.merchandise[trade],kit.jars,false);
  for(const m of [f,g]){
    m.position.set(-.206*width,0,hd-.131);
    m.scale.x=Math.min(1.333,.153*width);
  }
  const rail=solid(parent,'cantilevered-awnings',kit.rail,kit.wood,false);
  const shade=solid(parent,'festoon-canopy',kit.shade,kit.canvas[trade]);
  for(const m of [rail,shade]){
    m.position.set(0,height-3.219,hd-1.95);
    m.scale.x=(width-.084)/4.277;
  }
}
