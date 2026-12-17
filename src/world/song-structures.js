import {joinery} from './landmark-joinery.js';
import {plaqueFrame} from './landmark-signs.js';
import {shopHouse,whiteCourt,gateCourt,innYard,farmstead} from './landmark-yards.js';
import {greatHall,pavilion,arcade,pagoda,stage,archway} from './landmark-halls.js';
import {bridge} from './landmark-bridges.js';

const builders=new Map([
  ['song-xieshan-hall',b=>greatHall(b,false)],
  ['song-waterside-pavilion',pavilion],
  ['song-corridor-hall',arcade],
  ['song-celadon-archway',archway],
  ['song-seven-tier-pagoda',pagoda],
  ['song-inn-stable-yard',innYard],
  ['song-covered-arch-bridge',b=>bridge(b,true)],
  ['song-opera-stage',stage],
  ['song-thatch-cottage-yard',b=>farmstead(b,true)],
  ['song-stone-arch-bridge',b=>bridge(b,false)],
  ['song-courtyard-gate-wall',gateCourt],
  ['song-double-eave-hall',b=>greatHall(b,true)],
  ['song-thatch-homestead',b=>farmstead(b,false)],
  ['song-whitewall-courtyard',whiteCourt],
  ['song-two-story-shop',shopHouse],
]);

// The same prototypes are instanced in the scroll and the capital. No
// per-house materials, textures or copies of the architectural geometry.
const plans=new Map();
export function structureGeometry(spec,near){
  const key=spec.id+(near?'-detail':'-distant');
  if(!plans.has(key)){
    const b=joinery(near);
    builders.get(spec.id)(b);
    plaqueFrame(b,spec.id);
    const geometry=b.finish();
    geometry.name=key;
    if(near)geometry.userData.site=b.site;
    plans.set(key,geometry);
  }
  return plans.get(key);
}
