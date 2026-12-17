// Keep civic street rules, farm animals and residential plots on one map.
const URBAN_TOWN_HUBS = [
  [515, 1085, 44],
  [-4160, 980, 44],
  [3160, 1060, 44],
  [7180, 1060, 44],
  [1840, -1640, 44],
  [-3540, 1020, 40],
  [-6450, -1620, 40],
];
export function isInsideUrbanCityZone(wx,wz,groundCover=false) {
  // The larger exclusion is for animals and residences. The outer slopes
  // are still soil, screened separately for paving, terraces and crops.
  if (wx >= 36 && wx <= 320 && wz >= 760 && wz <= 1012) {
    return !groundCover || (wx>=50 && wx<=306 && wz>=778 && wz<=994);
  }
  // 锦溪江南州城（464m × 388m 州府城郭、北关山塘外港与南水关）
  if (wx >= 4096 && wx <= 4624 && wz >= 748 && wz <= 1236) return true;
  // 云朔军州城（含下港、中市、上城与望海孤峰）
  if (wx >= -2805 && wx <= -2415 && wz >= -1825 && wz <= -1410) return true;
  // 北境三座石铺市镇街坊核心
  if (wx >= -8675 && wx <= -8540 && wz >= -485 && wz <= -385) return true;
  if (wx >= -1180 && wx <= -1060 && wz >= -1680 && wz <= -1590) return true;
  if (wx >= 8055 && wx <= 8185 && wz >= -1635 && wz <= -1535) return true;
  // 五大官道市镇与繁华集镇核心石街区
  for (let i = 0; i < URBAN_TOWN_HUBS.length; i++) {
    const [hx, hz, hr] = URBAN_TOWN_HUBS[i];
    if ((wx - hx) * (wx - hx) + (wz - hz) * (wz - hz) <= hr * hr) return true;
  }
  return false;
}
