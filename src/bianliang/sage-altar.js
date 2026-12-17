import {joinery,half,signs,STONE,PAVING} from '../world/landmark-joinery.js';
import {registerWalkablePlatform} from '../walkable-surfaces.js';
import {mountSongSculptedStatue} from '../song-statue-assets.js';
import {parapet,staircaseSet,supportSteps} from './stone-approach.js';
import {nameBoard} from './palace-timber.js';
import {palaceReliefs} from './palace-relief.js';

export const altar={id:'sage-altar',x:220,z:1262,viewing:3.05};
export const storeys=[
  {edge:36.265,foot:0,top:2,steps:12,run:4.341,front:17.623,side:8.182},
  {edge:30.361,foot:2,top:3.8,steps:11,run:4.093,front:14.863,side:7.184},
  {edge:24.427,foot:3.8,top:5.5,steps:11,run:3.983,front:12.476,side:6.476},
];
const ink=0x747063,rim=0xb2a894,light=0xcac1ac;

// The sculpture's integrated stone plinth measures 40.33 x 37.95 m.
// Narrow the volume in flight to follow the robe and cap above it.
// The indoor material includes occlusion from the burner. Wrap the two
// original plinths with freestanding courses of dressed stone outside.
function carvedPedestal(m){
  const plan={label:'至聖先師',red:0x623424,d:0};
  const {box}=m;
  const top=storeys.at(-1).top;
  const patina=0x53665b,basalt=0x54554b,ochre=0xaa8a52;
  for(const [w,d,y,h,tone] of [[41.084,38.732,0,5.41,rim],[36.438,34.44,5.41,5.137,light]]){
    m.frame(0,top+y,0);
    box(tone,0,h*.447,0,w,h*.894,d,STONE);
    for(const [level,rise,extra,c] of [
      [.049,.11,.604,basalt],[.127,.067,.446,ink],[.191,.069,.197,light],[.242,.034,.144,ochre],
      [.783,.031,.184,ink],[.839,.074,.411,rim],[.902,.063,.553,basalt],[.964,.072,.755,light],
    ])box(c,0,h*level,0,w+extra,h*rise,d+extra,STONE);
    for(let i=0;i<4;i++){
      m.frame(0,top+y,0,i*half);
      const z=(i%2?w:d)*.5;
      const len=(i%2?d:w)-.53;
      const n=y?11:9,unit=len/n;
      for(let k=0;k<n;k++){
        const x=(k+.5-n*.5)*unit;
        if(!y&&!i&&Math.abs(x)<unit*1.4)continue;
        box(ink,x,h*.51,z,unit-.139,h*.476,.187,STONE);
        box(y?rim:basalt,x,h*.512,z+.057,unit-.346,h*.429,.127,STONE);
        box(y?light:patina,x,h*.51,z+.116,unit-.598,h*.337,.072,STONE);
        box(y?ink:ochre,x,h*.51,z+.174,.936,.936,.164,STONE,0,0,.7854);
        box(y?rim:patina,x,h*.51,z+.231,.743,.743,.105,STONE,0,0,.7854);
        box(y?light:ochre,x,h*.51,z+.28,.353,.353,.084,STONE,0,0,.7854);
        for(const s of signs){
          box(ink,x+s*unit*.459,h*.513,z+.084,.057,h*.451,.155,STONE);
          if(y)continue;
          box(ochre,x+s*unit*.282,h*.51,z+.151,unit*.212,.094,.096,STONE);
        }
      }
    }
  }
  m.reset();
  for(const sign of signs){
    m.box(ink,sign*5.737,top+2.733,19.489,.924,2.726,.436,STONE);
    m.box(light,sign*5.731,top+2.733,19.693,.392,2.689,.162,STONE);
  }
  m.box(basalt,0,top+2.725,19.404,13.213,2.713,.276,STONE);
  nameBoard(m,plan,0,top+2.717,19.647,9.911,2.183);
  return plan;
}

function marble(m){
  m.reset();
  for(const [bottom,top,u,back,front] of [
    [0,5.42,20.911,-19.763,19.816],[5.42,10.55,18.593,-17.634,17.634],[10.55,15,16.18,-15.922,13.331],
    [15,30,13.22,-11.421,13.317],[30,35,12.572,-9.356,13.616],
    [35,65,16.87,-8.425,14.911],[65,80,16.94,-6.732,19.233],
    [80,85,12.531,-5.751,9.737],[85,99,5.65,-3.456,10.748],
  ])m.solid(0,5.478+bottom,(front+back)*.5,u*2,top-bottom+.085,front-back,'plaza-sculpture');
}

function course(m,detail,ctx,add,reliefs,tier){
  const {edge,foot,top,steps,run,front,side}=tier;
  const h=top-foot;
  const {box}=m;
  m.reset();
  for(const [b,t,offset,tone] of [
    [-.076,.146,.032,ink],[.146,.232,-.086,rim],[.232,.314,-.185,light],
    [.314,.701,-.296,ink],[.701,.79,-.153,rim],[.79,.871,-.071,ink],[.871,1,0,rim],
  ])box(tone,0,foot+h*(t+b)*.5,0,(edge+offset)*2,h*(t-b),(edge+offset)*2,t===1?PAVING:STONE);

  for(let i=0;i<4;i++){
    const yaw=i*half,w=i===0?front:side;
    const row=add(yaw,top,edge,h,steps,run,w);
    if(i===0){
      row.mid=1.849;
      reliefs.push({high:top,low:foot,top:edge,end:edge+run,side:1,mid:row.mid,pitch:Math.atan2(h,run)});
    }
    const z=edge-.332,clear=w*.5+.258;
    for(const f of signs){
      const a=f<0?-z+.107:clear,b=f<0?-clear:z-.107;
      parapet(m,detail,ctx,altar,yaw,z,top,a,b);
      m.frame(0,foot,0,yaw);
      const n=Math.max(1,Math.round((b-a)/2.647));
      const unit=(b-a)/n;
      for(let j=0;j<n;j++){
        const x=a+unit*(j+.5),v=edge-.234;
        box(rim,x,.502*h,v,unit-.073,h*.349,.178,STONE);
        box(0x8d8272,x,.502*h,v+.091,unit-.241,h*.229,.046,STONE);
        box(light,x,.512*h,v+.073,.276,.276,.148,STONE,0,0,.7854);
      }
    }
  }
}

export function sageAltar(ctx){
  const {x,z,viewing}=altar,reliefs=[];
  let stairs;
  const entry=ctx.palaces.landmark(x,viewing,z,0,49,'sage-altar',detail=>{
    const m=joinery(true);
    const flights=staircaseSet(m,detail,ctx,altar);
    stairs=flights.stairs;
    for(const level of storeys)course(m,detail,ctx,flights.add,reliefs,level);
    marble(m);
    const plan=carvedPedestal(m);
    return {geometry:m.finish(),site:m.site,plan:{...plan,stairs,storeys}};
  });
  for(const {edge,foot,top} of storeys)registerWalkablePlatform(entry,{
    width:2*edge,depth:2*edge,topY:top,baseY:foot,exact:true,
  });
  supportSteps(entry,stairs);
  palaceReliefs(ctx.settlementLight)(entry,reliefs);
  const upper=storeys.at(-1).top;
  mountSongSculptedStatue(entry,{key:'plaza-sage',pos:[0,upper-.016,0],targetHeight:99});
  ctx.groundChecks.push({name:'bianliang-confucius-plaza-99m',x,z,baseY:1.743});
  return viewing+upper;
}
