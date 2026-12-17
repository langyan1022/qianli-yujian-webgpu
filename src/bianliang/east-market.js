import * as THREE from 'three/webgpu';
import { createEastMarketLife } from './east-market-life.js';
import { createMarketCamera } from './east-market-camera.js';
import { createMarketFronts } from './east-market-fronts.js';
import { EAST_MARKET_STALLS, nearbyStall } from './east-market-layout.js';
import { createGroundShade } from '../ground-shade.js';
import { marketSteam } from '../world/market-steam.js';

export function createEastMarket(parent, groundY, buildings = []) {
  const root = new THREE.Group();
  root.name = 'zhouqiao-east-market';
  parent.add(root);
  const updateFronts = createMarketFronts(root, buildings, groundY);
  let sound = null;
  const life = createEastMarketLife({
    parent: root, stalls: EAST_MARKET_STALLS, groundY,
    onTrade: stall => sound?.(stall),
  });
  const resolveCamera = createMarketCamera(groundY, buildings, life.blindDrop);
  // Two people, four posts, the counter, the canopy and the stock per stall.
  const shade = createGroundShade(root, 12 * EAST_MARKET_STALLS.length + 72, 'east-market-shade');
  const pools = createGroundShade(root, 14, 'east-market-lamp-spill', {light:true,color:0xff9742});
  const steam=marketSteam(root,'east-market-steam',8);
  const feet = new THREE.Vector3();

  function update(dt,time,hour,camera,hero,night) {
    life.update(dt,time,hour,camera,hero);
    root.visible = !!camera && Math.abs(camera.z-612)<126 && camera.x>-45 && camera.x<545 && camera.y<100;
    if (!root.visible) return;
    updateFronts(camera, shade);
    for (const actor of life.actors) {
      actor.getWorldPosition(feet);
      shade.add(feet.x, feet.y, feet.z);
    }
    for (const s of EAST_MARKET_STALLS) {
      const {x,z,side,index,kind} = s;
      if ((camera.x-x)**2+(camera.z-z)**2 > 94**2) continue;
      const open = life.isOpen(index,hour);
      shade.add(x,groundY,z,6.7,4.4);
      for (const sign of [-1,1]) {
        shade.add(x+sign*1.12,groundY,z-side*.32,2.66,1.72);
        for (const v of [-.94,.94]) shade.add(x+1.86*sign,groundY,z+v,.86,.76);
      }
      shade.add(x,groundY,z-side*.32,3.12,1.64);
      shade.add(x-side*(index%3===1?-1.302:1.307),groundY,z+side*.432,1.69,1.39);
      if (!open) continue;
      if (night>.01) pools.add(x,groundY,z-side*1.75,7.2,6.6);
      if (kind!=='tea' && kind!=='food') continue;
      const ox=x+side*.92, oz=z-side*.30;
      steam.rise(camera,time,ox,groundY+1.22,oz,index,1,kind==='food'?.53:.69);
    }
    shade.commit();
    pools.mesh.material.opacity=night*.55;
    pools.commit();
    steam.commit();
  }
  return {
    root, update, stats:life.stats, actors:life.actors,
    setSound(fn){sound=fn;},
    greet:life.greet,
    resolveCamera,
    answerWave(player, camera, say) {
      return root.visible && life.answerWave(player, camera, say, resolveCamera.clearSight);
    },
    nearby(position){
      const stall=nearbyStall(position,groundY);
      return stall && life.isOpen(stall.index) ? stall : null;
    },
  };
}
