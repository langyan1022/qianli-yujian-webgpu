import {carve,solid,paintedWood,dark,bark} from './river-craft.js';
import {produce} from './handcart-art.js';

const {PI,sin,cos}=Math;
const timber=[0x865c3d,0x755439,0x76503a,0x83573b,0x775039,0x7b583e,0x71503b];
const hemp=0x9c7a4b,iron=0x473e37;

function chest({box,span},x,y,z,w,h,d){
  const cx=w/2,cz=d/2;
  box(w-.046,h-.024,d-.046,bark,x,y+h/2,z);
  for(let k=0;k<5;k++){
    const tint=timber[k];
    box(w/5-.005,.03,d-.027,tint,x+(k-2)*w/5,y+h-.015,z);
    for(const s of [-1,1]){
      box(.027,h/5-.006,d-.041,tint,x+s*(cx-.013),y+(k+.5)*h/5,z);
      box(w,h/5-.006,.027,tint,x,y+(k+.5)*h/5,z+s*(cz-.013));
    }
  }
  for(const s of [-1,1]){
    const a=x+s*(cx-.117);
    box(.041,.018,d+.026,iron,a,y+h+.003,z);
    for(const t of [-1,1]){
      box(.04,h,.023,iron,a,y+h*.5,z+t*cz);
      box(.027,h,.048,dark,x+s*cx,y+h*.5,z+t*(cz-.041));
      box(.034,.049,d-.044,dark,x+s*cx,y+h*.5+t*(h*.5-.047),z);
    }
    span([x+s*(cx+.01),y+.068,z-cz+.056],[x+s*(cx+.01),y+h-.068,z+cz-.056],.049,.034,bark);
  }
}

function riceBales({turn,span},x,z){
  const straw=[0xb58d59,0xb08653,0xb78f62,0xbb935e];
  for(let row=0;row<2;row++)for(let i=0;i<4-row;i++){
    const u=x+.016*sin(i*1.56+row);
    const v=z+(i-(3-row)*.5)*.48;
    const y=row*.509;
    turn([[0,0],[.178,0],[.219,.077],[.236,.271],[.201,.431],[.112,.504],[.047,.515],[.082,.578],[.007,.561]],straw[(i+row)%4],u,y,v,11);
    turn([[.078,.487],[.073,.512],[.062,.535]],0x705232,u,y,v,11);
    for(let j=0;j<6;j++){
      const a=PI*j/3;
      span([u+.093*sin(a),y+.482,v+.093*cos(a)],[u+.066*sin(a),y+.568,v+.066*cos(a)],.008,.009,hemp,4);
    }
  }
}

function derrick(kit,blocker){
  const {span,post,box,block}=kit;
  const x=-1.473,z=2.853;
  // The gin pole, cross braces and suspended load stay outside the towpath.
  for(const side of [-1,1]){
    const px=x+side*.302;
    block(.216,.092,.928,dark,px,.046,z,.012);
    span([px,.075,z],[x+side*.044,4.217,z-.336],.077,.105,bark,9);
    span([px,.049,z+1.49],[px-side*.126,2.264,z-.162],.057,.085,timber[1],8);
    span([px,.468,z-.03],[px,.571,z+1.129],.044,.055,bark,7);
    span([px,.65,z-.055],[x,3.579,.339],.054,.072,bark,8);
    span([x,4.112,z-.332],[x,3.565,.17+side*.05],.017,.017,hemp,6);
  }
  span([x,3.516,-.096],[x,3.462,z+.55],.068,.096,timber[1],9);
  for(const zz of [.231,z-.29]){
    span([x-.16,3.406,zz],[x+.16,3.406,zz],.105,.105,dark,12);
    span([x-.08,3.411,zz],[x+.08,3.411,zz],.129,.129,hemp,14);
    post(.019,zz===.231?1.289:2.18,hemp,x,zz===.231?2.81:2.33,zz);
  }
  span([x-.474,1.239,z-.268],[x+.474,1.239,z-.268],.082,.082,iron,12);
  span([x-.23,1.239,z-.268],[x+.23,1.239,z-.268],.156,.156,hemp,14);
  chest(kit,x,1.042,.218,.612,.552,.524);
  for(const a of [-1,1])for(const b of [-1,1]){
    span([x,2.208,.218],[x+a*.305,1.619,.218+b*.158],.014,.014,hemp,6);
    box(.026,.596,.029,hemp,x+a*.313,1.329,.218+b*.158);
  }
  blocker(x,.218,.66,2.12,.593,'load',1.02);
  blocker(x,z+.514,.801,4.205,2.105,'hoist');
}

export function buildFerryJetty({parent,pierX,end,bank,y,side,colliders,lights,ground,piles}){
  const len=bank-end;
  const blocker=(x,z,w,h,d,kind,low=-.014)=>colliders.push({
    type:'box',tag:'jetty-'+kind,
    min:[pierX+x-w/2,y+low,end+z-d/2],max:[pierX+x+w/2,y+h,end+z+d/2],
  });
  colliders.push({type:'box',isBridgeDeck:true,tag:'ferry-jetty',
    min:[pierX-2.1,y-.287,end],max:[pierX+2.1,y,bank]});

  const geo=carve(kit=>{
    const {post,block,box,span,strand}=kit;
    const n=Math.round(len/.245);
    let last=.006;
    for(let i=1;i<=n;i++){
      const next=i===n?len-.006:i*len/n+.019*sin(i*8.154+side);
      const z=(next+last)/2,tint=timber[(i*31+Math.floor(i/7))%timber.length];
      block(4.2+.032*sin(i*3.742),.114,next-last-.009,tint,.017*sin(i*2.258),-.058,z,.007);
      if(i%2){
        for(const s of [-1,1])post(.014,.006,iron,s*1.72,.0008,z,6);
      }
      last=next;
    }
    for(const sx of [-1.74,-.46,.46,1.74])box(.203,.246,len-.03,dark,sx,-.238,len/2);
    for(let i=0;i<=6;i++){
      const z=1.2+i*4.09;
      const inWater=ground(pierX,z+end)<.08;
      box(3.913,.224,.247,bark,0,-.468,z);
      for(const s of [-1,1]){
        const x=s*1.88,h=i===0?.81:.58+.043*sin(i*2.354+s);
        const wet=-y+.19;
        post(.129,h-wet,timber[(i+2+s)%timber.length],x,(wet+h)*.5,z,10,.152);
        post(.158,1.293,0x423c29,x,wet-.634,z,9,.178);
        post(.14,.06,bark,x,h-.031,z);
        post(.133,.052,iron,x,h-.116,z);
        blocker(x,z,.281,h,.281,'post');
        if(inWater){
          piles.push([x+pierX,0,z+end,.162]);
          span([x,-y+.104,z+s*.093],[-x,-.538,z+s*.093],.061,.061,dark,6);
        }
        if(i===0||i===5){
          const turns=[];
          for(let j=0;j<=56;j++){
            const a=j*PI/6;
            turns.push([x+.139*sin(a),h-.184-j*.00287,z+.139*cos(a)]);
          }
          strand(turns,.017,hemp,5,64);
        }
        if(i>0&&i<6){
          const a=z-.112,b=z-3.991;
          strand([[x,.396,a],[x,.224,z-2],[x,.374,b]],.027,hemp,6,9);
        }
      }
    }
    // Rope handrail ends before the shore and at the two boarding openings.
    for(const s of [-1,1])blocker(s*1.88,11.425,.077,.395,20.434,'line');
    const cargo=side*1.532;
    chest(kit,cargo,0,len-5.589,.745,.639,.828);
    chest(kit,cargo,.653,len-5.59,.603,.582,.775);
    blocker(cargo,len-5.589,.794,1.254,.852,'freight');
    riceBales(kit,-cargo,len-3.148);
    blocker(-cargo,len-3.148,.496,1.083,1.905,'rice');
    for(let k=0;k<4;k++){
      const z=9.799+.413*k;
      produce(kit,-cargo,z,k%2===0,0);
    }
    blocker(-cargo,10.419,.372,.342,1.629,'basket');
    if(side===-1)derrick(kit,blocker);
    const lx=-side*1.813,lz=1.911;
    post(.063,2.486,bark,lx,1.241,lz,9,.078);
    box(.712,.067,.092,dark,lx-.209*side,2.391,lz);
    span([lx,1.923,lz],[lx-side*.354,2.397,lz],.052,.061,bark);
    blocker(lx,lz,.152,2.487,.152,'lamp');
    lights.push([pierX+lx-side*.477,y+2.048,end+lz,.541,side===1]);
  });
  const deck=solid(parent,'qingxi-jetty',geo,paintedWood());
  deck.position.set(pierX,y,end);
  blocker(-1.427,5.175,.48,.391,1.215,'fish-trap');
  blocker(1.44,7.285,.46,.361,1.277,'reed');
}
