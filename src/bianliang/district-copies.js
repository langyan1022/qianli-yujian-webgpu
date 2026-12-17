import { staticCopies } from '../world/static-copies.js';
import { artworkCopies } from './artwork-copies.js';
import { cityPanorama } from './city-panorama.js';

export function districtCopies(root,renderer,view){
  const copies=staticCopies(root,renderer);
  if(!copies)return ()=>{};
  const artwork=artworkCopies(root,renderer);
  const stage=cityPanorama(renderer,view,copies.keep);
  let previousX,previousZ;
  return camera=>{
    // Wait for street level before dropping the wide opening panorama.
    // Turning in place and walking between neighbouring stalls keep it.
    const {x,y,z}=camera.position;
    if(y>114)previousX=undefined;
    else{
      if(previousX===undefined || (x-previousX)**2+(z-previousZ)**2>320**2)copies.changeDistrict();
      previousX=x;
      previousZ=z;
    }
    artwork?.(camera);
    stage?.(camera);
    copies.trim(camera);
  };
}
