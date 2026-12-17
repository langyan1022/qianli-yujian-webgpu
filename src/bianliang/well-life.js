import { WELL, courtPoint } from './corner-courts.js';
import { workingWells } from '../world/working-wells.js';

export { STAND, drawWater } from '../world/working-wells.js';

const OCCUPANTS=[
  ['song-laborer','水夫','巷里挑水的多，劳烦给留条道。','趁日头还没正，得给茶坊送两担水去。'],
  ['song-peasant-woman','柳嫂','井台边有水，当心脚下打滑。','孩子们都爱来这井边，拿桶照自己的影儿。'],
  ['song-commoner','周二郎','我把井绳收一收，小心绊着。','别瞧这院子小，三户人家共吃一口井哩。'],
  ['song-woman-tan','阿芹','这桶是给邻家送的，您稍等片刻。','井水凉，拿来冰一盏浆水，正好。'],
];

export function wellLife(parent,group,courts,material,humanPack){
  return workingWells({
    parent,group,courts,material,humanPack,occupants:OCCUPANTS,name:'capital-common-wells',
    wellPosition:site=>courtPoint(site,WELL.x,WELL.z),
    // Keep the conversation on this side of the row of houses.
    canHear:(site,x,z)=>(x-site.x)*site.c-(z-site.z)*site.s<=-.612,
  });
}
