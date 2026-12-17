import { MathUtils } from 'three/webgpu';
import { DRUM } from './market-plan.js';

const {sin,cos,asin,PI}=Math;
const {smoothstep}=MathUtils;
const pattern=[
  [0,0,1],[1.5,1,.62],[3,0,.69],[4,1,.81],[4.5,0,.94],
  [8,1,.74],[9,0,.54],[10.5,1,.82],
  [16,0,1],[19,1,.58],[20.5,0,.6],[21,1,.65],[23,0,.91],
  [26,1,.56],[29,0,.62],[29.75,1,.68],[30.5,0,1],
];
export const BAR=32;
export const BATON=.354,HEAD=.027;
export const fold=x=>x-BAR*Math.floor(x/BAR);

export function showTime(t,id){
  return t/(.371+id%5*.011)+id*3.6;
}

// A sound is fired once on the frame that crosses the stroke. Never replay
// earlier notes when a distant stage is made visible or the clock jumps.
export function crossings(previous,now,notify){
  if(!(now>=previous)||now-previous>1.25)return;
  for(const [beat,hand,gain] of pattern){
    const elapsed=fold(now-beat);
    if(elapsed<now-previous)notify(hand,gain);
  }
}

export function drumStroke(phase,hand){
  let down=0,rebound=0,force=0;
  for(const [beat,h,weight] of pattern){
    if(h!==hand)continue;
    const d=fold(phase-beat+16)-16;
    if(d< -1.35||d>1.6)continue;
    const prep=smoothstep(d,-1.33,-.519)*(1-smoothstep(d,-.519,0));
    const release=smoothstep(d,0,.526)*(1-smoothstep(d,.526,1.52));
    down=Math.max(down,d<0?smoothstep(d,-.481,0):1-smoothstep(d,0,.421));
    rebound=Math.max(rebound,(prep+release*.64)*weight);
    force=Math.max(force,weight);
  }
  const side=hand?-1:1;
  const rise=(.257*rebound+.274+.054*sin(phase*PI*.25+hand))*(1-down);
  const base=1.052,theta=asin((DRUM.top+HEAD-base)/BATON)+rise*2.17;
  const yaw=-(.221+.088*cos(phase*PI/4))*side;
  return {
    hand,down,force,x:side*(.208+.031*rise),
    y:base+.374*rise,z:.256-.118*rise,
    dx:sin(yaw)*cos(theta),dy:sin(theta),dz:cos(yaw)*cos(theta),
  };
}

export function stepInStory({id},hour){
  return hour>7.42+(id%7)*.361&&hour<20.617+(id%4)*.562;
}

export const stories=[
  ['汴河夜渡',
    '三更的州桥，水上只剩一盏灯，那船家却备了两副碗筷。',
    '忽听桥洞里有个孩子喊爹。船家一探灯，满河的灯影都跟着回头。',
    '他伸手捞起一盏纸船，船底写着四个字，爹，回家吃饭。'],
  ['山中一局',
    '采药郎在松下看棋。黑子刚落，山下的麦子就黄了一茬。',
    '他把药篓往肩上一搭，说家里还煎着药呢，改日再来。',
    '白头的棋客笑了，赶忙把那一子拾回来。采药郎到家，炉火还旺。'],
  ['龙谷借雨',
    '汴河两岸久旱，卖伞的婆婆独自撑开一把伞，沿山路一直走到龙谷。',
    '谷底有条小金龙，正拿胡须钓鱼。婆婆说，借你半边伞，借我三天雨，如何？',
    '隔天汴河涨了三尺，伞铺门前却干干爽爽，檐下多了两枚金鳞。'],
];
