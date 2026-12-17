import {PI,METAL} from '../world/landmark-joinery.js';

const {sin,cos}=Math;
const gold=0xbdad85,pale=0xccbd9c,umber=0x82745e,cream=0xb5aa8e;

// The east panel is turned at the carving frame, so the beak looks in
// towards the main gate. Outer feathers are laid down before the coverts.
export function flyingPhoenix({line,tuft,pebble,cloud,eye}){
  cloud(4.207,-1.092,1.037);
  cloud(-.549,-1.89,.758,-1);
  cloud(-4.749,1.307,.664);
  cloud(-2.829,-.067,.671,-1);
  cloud(5.141,1.031,.44);
  function plume(path,wide,z,c,spot=false){
    tuft(path,wide,z,c,.105);
    line(path,t=>.017*sin(PI*t)+.003,z+.096,umber,.015);
    if(spot){
      const [x,y]=path.at(-2);
      pebble(x,y,z+.099,.192,.128,.044,umber,-.29);
      pebble(x,y,z+.122,.127,.082,.044,gold,-.29,METAL);
      pebble(x,y,z+.147,.061,.061,.043,0x544f3f);
    }
  }
  // Rear wing seen over the back of the neck.
  for(let j=0;j<8;j++){
    const t=j/7;
    plume([[.861,.073],[1.259,.526],[1.227-t*.51,1.226],
      [1.741-t*1.421,1.753],[2.116-t*2.464,2.415-.638*t]],.138,.012+j*.008,j%2?pale:cream);
  }
  for(let i=0;i<2;i++){
    const t=i*.159;
    line([[.576+t,-.405],[-.225+t,-.746-t],[-.166+t,-1.027-t],[-.931,-1.232-t]],.054,.107-t*.46,cream);
    for(let j=-1;j<=1;j++){
      tuft([[-.897,-1.233-t],[-1.116,-1.19+j*.104-t],[-1.312,-1.324+j*.156-t]],.041,.096,cream);
    }
  }
  // Long train and narrow trailing filaments, splayed above and below.
  for(let i=0;i<6;i++){
    const t=i/5;
    plume([[.427,-.196],[-.759,-.907+t*.377],[-1.962,-1.579+.705*t],
      [-3.145,-1.967+t*1.356],[-4.248-t*.269,-1.7+1.693*t],
      [-5.428+.226*t,-2.287+t*2.686]],.159+.032*t,.081+.097*t,i%2?pale:cream,i%2===0);
  }
  for(let i=0;i<3;i++){
    const t=i*.173;
    tuft([[.469,-.156],[-.713,.176+t],[-2.467,.729+t*1.047],
      [-3.745,.971+t],[-4.113,.517+t],[-4.859,.226+t]],.077,.119+t*.218,gold);
  }

  // Breast and recurved neck.
  const neck=[[-.226,-.347],[.579,-.152],[1.386,-.332],[2.216,-.493],
    [2.795,-.23],[2.975,.359],[2.894,.879],[3.381,1.208]];
  line(neck,t=>.112+.448*sin(PI*t)**1.21*(1.256-.834*t),.118,cream,.185);
  for(let i=0;i<6;i++){
    const t=i/5;
    tuft([[1.118,-.329],[1.672+t*.077,-.819+t*.322],[2.402,-.862+t*.146],
      [2.928-t*.064,-.417+t*.224],[3.192-t*.18,.191]],.045,.169+t*.084,i%2?pale:gold);
  }
  for(let j=0;j<4;j++)for(let i=0;i<4;i++){
    const a=.323+.286*i+j*.037,b=-.227+.113*j;
    tuft([[a,b+.198],[a-.147,b+.087],[a-.05,b-.101]],.043,.291,pale);
  }
  pebble(3.42,1.209,.213,.464,.292,.127,cream,.026);
  eye(3.594,1.241,.341,.075);
  tuft([[3.223,1.25],[3.409,1.413],[3.736,1.372],[3.883,1.234]],.05,.32,pale);
  line([[3.809,1.218],[4.131,1.145],[4.282,1.007],[4.236,.846]],t=>.118*(1.044-t),.229,gold,.082);
  tuft([[3.618,1.046],[3.859,.95],[4.168,.977]],.064,.216,pale);
  for(let i=0;i<5;i++){
    const t=i/4;
    tuft([[3.383,1.448],[3.119,1.622],[2.738,1.67+t*.17],
      [2.306+t*.415,1.935+t*.266],[1.936+t*.683,1.871+t*.557]],.069,.141+t*.117,pale);
    tuft([[3.374,1.043],[3.452+.154*t,.639],[3.303+.388*t,.303],
      [3.598+.57*t,-.132+.353*t]],.061,.128+.089*t,gold);
  }

  // Sweeping near wing, with a scalloped edge of overlapping coverts.
  for(let j=0;j<=10;j++){
    const t=j/10;
    plume([[1.289,-.24],[.801-t*.687,.599-t*.226],[-.557-t*.896,1.457-.671*t],
      [-1.263-1.448*t,1.892-.915*t],[-1.443-2.156*t,2.429-t*1.398+.096*sin(t*PI)]],
      .179,.146+.013*j,j%2?pale:cream);
  }
  for(let j=0;j<7;j++){
    const t=j/6;
    tuft([[1.509,-.227],[.968-.546*t,.631-.226*t],
      [.22-t*.644,1.081-.547*t],[-.227-t*1.136,1.614-1.131*t]],.161,.257+.009*j,j%2?gold:cream,.096);
  }
  line([[1.827,-.386],[1.478,.112],[1.061,.679],[.275,1.237],[-.965,1.815]],
    t=>.109*sin(PI*t)+.007,.335,pale,.046);
}
