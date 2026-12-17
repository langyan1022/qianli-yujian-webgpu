import * as THREE from 'three/webgpu';
import { carve, dark, bark, brass, cinnabar } from '../world/river-craft.js';

const flax=0xd2b785,tan=0xad8349,silk=0xeed9b6;
const raw=[0x945933,0x7f492e,0x996745,0x78412a,0x795431];

export function packageBox(){
  return carve(({box,block,span,post})=>{
    block(.563,.316,.386,raw[2],0,0,0,.022);
    for(let j=0;j<5;j++){
      box(.113,.028,.403,raw[j],(j-2)*.116,.162,0);
      for(const s of [-1,1])box(.114,.313,.021,raw[j],(j-2)*.116,0,s*.191);
    }
    for(const s of [-1,1]){
      box(.034,.359,.433,dark,s*.199,0,0);
      for(const i of [-1,1])
        span([s*.199,.123*i,.205],[s*.199,.123*i,.229],.009,.014,brass,6);
      post(.026,.153,tan,s*.297,0,0,9);
    }
    box(.616,.347,.026,flax,0,0,-.011);
    box(.106,.184,.014,silk,.008,.026,.202);
    box(.078,.072,.011,cinnabar,.008,.047,.213);
    box(.049,.046,.012,tan,.01,.047,.221);
  });
}

export function freightStack(fabric){
  return carve(({block,post,span,strand,panel})=>{
    if(!fabric){
      // Bulging rice sacks with puckered shoulders, cinched necks and a
      // double seam. Each ring is scaled away from a regular solid of revolution.
      for(let i=0;i<7;i++){
        const x=(i%4-1.5)*.849+(i>3?.419:0);
        const z=i<4?-.114:.156;
        const y=i>3?.761:.127;
        const hScale=.92+.064*Math.sin(i*3.816);
        const skew=(i%2?-1:1)*(.057+.042*Math.sin(i));
        const profile=[[0,0],[.269,0],[.332,.042],[.364,.097],[.387,.183],[.38,.229],[.393,.297],
          [.391,.414],[.38,.51],[.39,.548],[.375,.584],[.366,.644],[.313,.723],[.219,.786],
          [.14,.807],[.072,.831],[.055,.862],[.06,.919],[.128,.963],[.081,.97],[.034,.925]];
        const coord=(a,[radius,b])=>{
          const fold=.043*Math.sin(5*a+b*2.28)+.029*Math.sin(7*a+i)+.016*Math.sin(31*b-3*a);
          const pleat=Math.max(0,b-.516)*(.414*Math.cos(13*a+b)+.268*Math.sin(8*a+i));
          const r=radius*(1+fold+pleat);
          const h=b*hScale+.019*b*Math.sin(4*a+b*6.44);
          return [x+Math.sin(a)*r+skew*b**3,y+h,z+Math.cos(a)*r*1.194];
        };
        const order=i%2?.111:-.051;
        const shade=(u,v,k,j,color)=>{
          const angle=2*Math.PI*u+order;
          const h=profile[j][1];
          const foot=THREE.MathUtils.smoothstep(h,.02,.421);
          const creases=Math.cos(13*angle-h);
          const hem=1-.317*Math.pow(Math.abs(Math.sin(angle)),13);
          const w=.88+.087*Math.cos(angle*3.46+h*15)+.122*creases+Math.cos(h*42+angle*4)*.073;
          const dust=(i<4?.776:.992)*hem*(.214+.861*foot)*w;
          if(j===5||j===12)color.lerp(new THREE.Color(i%3?0x624637:0x3c5352),.884);
          return color.multiplyScalar(dust);
        };
        panel(43,profile.length-1,(u,v,k,j)=>coord(-2*Math.PI*u,profile[j]),i%3===1?0xc69c62:flax,shade);
        for(const a of [-1.291,1.906]){
          const seam=profile.slice(1,16).map(p=>coord(a,p));
          strand(seam,.009,tan,4,18);
        }
        const sy=y+.864*hScale,sx=x+skew*.65;
        for(let j=0;j<3;j++)post(.081,.021,bark,sx,sy+j*.022,z,9);
        strand([[sx,sy,z],[x+.182,sy-.144,z+.137],[x+.173,sy-.201,z+.298]],.012,bark,5,8);
      }
    }else{
      for(let j=0;j<6;j++){
        const x=j%2?.84:-.84;
        const y=.376+Math.floor(j/2)*.486;
        block(1.592,.491,1.201,[0x7b4333,0xb5754f,0x3c5455,0xa98d6a,0x6b7474,0x9a5245][j],x,y,0,.154);
        for(const s of [-1,1]){
          block(.049,.519,1.207,flax,x+s*.539,y,0,.016);
          block(1.612,.519,.047,flax,x,y,s*.383,.013);
          span([x-.534,y+.27,s*.376],[x+.534,y+.27,-s*.376],.014,.014,tan,6);
        }
      }
    }
  });
}

export function stockYard(){
  return carve(({box,block,turn,post,strand})=>{
    for(const z of [-.722,.682])box(3.674,.077,.217,bark,0,.036,z);
    for(let i=0;i<9;i++)box(.391,.071,1.703,raw[i%5],(i-4)*.405,.096,0);
    for(const s of [-1,1]){
      const x=15.056+s*.546;
      box(.955,.138,1.389,bark,x,.069,.074);
      for(let j=0;j<2;j++){
        const z=.074+.748*(j-.5);
        turn([[0,.088],[.236,.09],[.341,.291],[.345,.495],[.284,.657],[.157,.732],[.164,.791],[.181,.813],[0,.815]],
          j?0x554136:0x6c412c,x,0,z,12);
        post(.206,.067,tan,x,.827,z,12,.21);
        for(let k=0;k<7;k++)post(.356,.034,flax,x,.276+k*.039,z,12);
        for(let k=0;k<9;k++){
          const a=k*2*Math.PI/9;
          strand([[.211,.109],[.362,.29],[.366,.532],[.19,.752]].map(([r,y])=>[x+r*Math.cos(a),y,z+r*Math.sin(a)]),.016,tan,5,6);
        }
      }
    }
    for(let j=0;j<4;j++){
      const u=3.752+.061*j;
      block(.837,.146,.564,j===3?0x516768:silk,u,1.136+.148*j,-.41,.058);
      for(const s of [-1,1])box(.024,.152,.572,tan,u+s*.257,1.136+.148*j,-.41);
    }
  });
}
