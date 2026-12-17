// Main-scroll coordinates in metres. The long view lies beyond the
// navigable boundary, while the entire approach stays inside the map.
export const eastSea=Object.freeze({x:11060,z:-160,altitude:42,approach:146,summit:11986});

const crossing={id:'eastSea',name:'东海尽头',description:'海上浮山，金阵通往花果山。',position:[eastSea.x,eastSea.altitude,eastSea.z]};
export function eastSeaLocation([x,y,z]){
  if(x<eastSea.x-760||Math.abs(z-eastSea.z)>585)return null;
  return {...crossing,distance:Math.hypot(x-eastSea.x,y-eastSea.altitude,z-eastSea.z)};
}

export const realmCards=new Map([
  ['bianliang',{landscape:'capital',label:'东京汴梁',verb:'入京',hint:'州桥东市 · 汴河观灯'}],
  ['crimsonLoong',{landscape:'loong',label:'丹枫赤龙谷',verb:'入谷',hint:'赤白双龙 · 云瀑枫林'}],
  ['huaguo',{landscape:'huaguo',label:'花果山',verb:'入山',hint:'桃林猿声 · 水帘洞天'}],
]);

export const returnCard={landscape:'scroll',label:'千里江山',verb:'返卷',hint:'返回出发处'};
