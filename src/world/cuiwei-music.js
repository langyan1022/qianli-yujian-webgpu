import {scoreQin,qinBoard,strings} from './qin.js';
import {ink,brass,cedar,gum,CLOTH,METAL,PAINT,PI,half,signs} from './landmark-joinery.js';

// 《汀洲晚照》 — the lower strings answer the ascending five-note
// phrase. Long open notes leave time for the wing beats over the water.
export const lakeTune=scoreQin([
  [[1,4],[2,2],[3,3],[5,1],[4,3],[3,4,4],[1,5]],
  [[4,2],[6,2],[4,1,5],[3,2,4],[4,2],[2,1],[1,3],[0,6]],
  [[0,2],[1,1],[2,2],[0,2,3],[3,2],[5,1],[6,2],[5,3,4],[3,4,5]],
  [[4,3],[2,1],[1,4],[0,2],[3,2,4],[2,2],[1,6]],
  [[2,2],[3,1],[5,1],[6,3],[5,3,5],[4,1],[3,3],[1,4],[0,9]],
],.481,.377);

const seat=.368;
export const recital=[
  {key:'song-woman-tan',role:'qin',x:1.051,z:0,yaw:-half,h:.471,opens:8.17,closes:21.232},
  {key:'song-elder-woman',role:'rest',x:-1.159,z:-2.025,yaw:.394,h:seat,opens:9.43,closes:18.09},
  {key:'song-commoner',role:'rest',x:-.861,z:2.038,yaw:PI-.306,h:seat,opens:13.33,closes:21.276},
  {key:'song-woman',role:'read',water:true,x:2.312,z:.282,yaw:-1.152,h:seat,opens:6.32,closes:17.575},
  {key:'song-laborer',role:'rest',water:true,x:-2.045,z:-.163,yaw:.826,h:seat,opens:10.573,closes:19.807},
];

function legs(m,z,h,w,d,tag){
  m.solid(0,0,z,w,h,d,tag);
  m.box(ink,0,h-.036,z,w,.072,d);
  for(const s of signs){
    const x=s*(w/2-.064);
    m.box(gum,x,.137,z,.067,.064,d-.089);
    m.box(cedar,0,h-.115,z+s*(d/2-.061),w-.068,.091,.054);
    for(const v of signs){
      const side=z+v*(d/2-.064);
      m.box(gum,x,(h-.046)/2,side,.057,h-.047,.059);
      if(m.near)m.box(brass,x,.05,side,.064,.032,.067,METAL);
    }
  }
}

export function furnishLake(m,water){
  for(const j of recital){
    if(!!j.water!==water)continue;
    m.frame(j.x,0,j.z,j.yaw);
    const playing=j.role==='qin';
    legs(m,-.061,j.h-.043,.592,.481,'bench');
    m.box(playing?0x953d2b:0x49665d,0,j.h-.021,-.061,.556,.042,.466,CLOTH);
    if(playing){
      legs(m,strings.z,.754,1.592,.438,'table');
      m.box(0x61231a,0,.715,strings.z,1.591,.077,.443,PAINT);
      qinBoard(m,strings.z,strings.high);
    }
    m.reset();
  }
}
