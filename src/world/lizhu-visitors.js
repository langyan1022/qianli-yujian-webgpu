import { bankVisitors } from './cuiwei-company.js';
import { lizhu } from './lizhu-plan.js';

const guests=[
  {
    key:'song-woman',name:'抄书人',role:'read',color:1,
    x:-5.934,z:-1.548,yaw:.073,height:.462,opens:6.39,closes:17.58,
    lines:['走到对岸往右，有条石阶直通桥下。','桥下那截老剑条，我也听过它响。你下去静听一会儿。'],
  },
  {
    key:'song-elder-woman',name:'卖茶婆婆',role:'rest',color:4,
    x:3.207,z:1.559,yaw:Math.PI+.149,height:.462,opens:8.41,closes:16.57,
    lines:['你听，檐下的铃响了，山口起风啦。','小时候一到夏天，我们就在桥洞下捉鱼。'],
  },
  {
    key:'song-laborer',name:'掌灯人',role:'watch',color:3,
    x:8.785,z:-1.019,yaw:-1.129,opens:17.91,closes:22.215,
    lines:['水边的青苔滑。夜里下石阶，挨着栏杆走。','从桥上能望见东海。听船家说，海那头有座开满桃花的山。'],
  },
];

export function bridgeVisitors(parent,wood,pack){
  const jobs=guests.map((j,i)=>({...j,x:j.x+lizhu.x,y:lizhu.deck,z:j.z+lizhu.z,i,visits:0}));
  return bankVisitors(parent,wood,pack,jobs,'lizhu');
}
