import * as THREE from 'three/webgpu';

// Evenly spaced samples preserve pace through the turns in a farm lane.
// Tangents turn before the corner. There is no yaw wrap at ±π.
export function lanePath(points) {
  const curve=new THREE.CatmullRomCurve3(points.map(([x,z])=>new THREE.Vector3(x,0,z)));
  const length=curve.getLength(),n=Math.ceil(length/.25);
  const frames=curve.computeFrenetFrames(n,false);
  const marks=curve.getSpacedPoints(n);
  const samples=marks.map((v,i)=>({x:v.x,z:v.z,ux:frames.tangents[i].x,uz:frames.tangents[i].z}));
  return {...samples[0],samples,length};
}

export function sampleBend(path,along) {
  const {samples,length}=path;
  const k=THREE.MathUtils.clamp(along/length,0,1)*(samples.length-1);
  const a=samples[Math.floor(k)],b=samples[Math.ceil(k)],f=k-Math.floor(k);
  return {
    x:a.x+f*(b.x-a.x),z:a.z+f*(b.z-a.z),
    ux:a.ux+f*(b.ux-a.ux),uz:a.uz+f*(b.uz-a.uz),
  };
}

export function vergeLife() {
  const lanes=[];
  function send(kind,speed,pause,night,...points) {
    const path=lanePath(points),{x,z}=sampleBend(path,.5*path.length);
    const phase=((lanes.length+1)*.618034+.191)%1;
    lanes.push({x,z,plans:[{kind,path,speed,pause,night,phase}]});
  }
  function gather(kind,x,z,heading,seed) {
    const path={x,z,ux:Math.sin(heading),uz:Math.cos(heading),length:1};
    const field={seed,key:kind==='lady'?'song-peasant-woman':kind==='porter'?'song-laborer':'song-commoner'};
    field.grain=[51,67,96,114,126,129,142].includes(seed);
    lanes.push({x,z,plans:[{kind,path,field,speed:0,pause:0,phase:seed*.011,night:false}]});
  }
  // Inn threshold to cart road. The porter walks past the waiting family.
  send('porter',1.15,3.35,true,[1611.5,1007.47],[1615,1008.28],[1630.62,1007.74],[1645.55,1004.49],[1651.2,1003.75]);
  send('lady',.936,6.38,true,[1629.9,1005.56],[1629.74,996.13],[1628.03,983.5],[1628.33,971.31]);
  send('child',1.387,3.21,false,[1634.23,1008.02],[1640.52,1006.75],[1648.18,1005.37]);
  send('dog',1.32,4.52,true,[1618.33,1009.66],[1623.38,1009.17],[1628.14,1008.99]);
  send('chicken',.32,4.24,false,[1631.73,998.86],[1632.15,996.16],[1631.42,994.33]);
  send('chicken',.29,3.09,false,[1632.39,999.76],[1632.73,997.52]);
  send('townsfolk',1.09,5.26,false,[1623.623,970.17],[1637.64,970.11],[1646.77,969.65],[1651.43,968.34]);
  send('merchant',1.039,4.246,true,[1646.29,893.72],[1647.73,921.26],[1647.24,937.1],[1647.558,954.33]);
  send('child',1.312,3.29,false,[1649.624,927.6],[1645.61,928.88],[1640.73,929.96]);
  send('cat',.45,6.463,true,[1647.887,951.2],[1647.18,946.47],[1647.67,941.26]);
  send('scholar',.927,8.441,false,[1659.84,883.28],[1659.78,862.74],[1657.412,853.191],[1649.06,841.681]);
  send('porter',1.111,5.091,true,[1669.52,890.16],[1675.71,891.96],[1685.38,892.41],[1693.74,892.77]);
  send('child',1.278,3.43,false,[1687.256,897.46],[1687.436,908.75],[1687.821,920.05]);
  send('townsfolk',1.082,4.91,false,[1671.89,932.692],[1678.77,932.41],[1689.66,931.78],[1697.45,931.392]);
  send('chicken',.28,5.829,false,[1673.34,934.76],[1677.19,934.122]);
  send('cat',.712,7.943,true,[1687.343,946.68],[1686.86,952.99],[1687.131,961.45]);
  send('merchant',1.131,6.32,false,[1669.836,953.29],[1678.426,954.23],[1687.37,952.037]);
  send('lady',1.042,6.15,true,[1687.051,971.58],[1687.14,986.88],[1687.44,1001.538],[1687.43,1007.77]);
  send('dog',1.051,7.51,true,[1674.179,966.98],[1680.51,967.42],[1688.88,967.77]);
  send('hawker',1.141,8.91,false,[1670.683,985.86],[1674.554,984.326],[1680.43,987.11],[1686.418,987.561]);
  send('porter',1.09,5.381,true,[1670.81,1006.272],[1677.77,1008.78],[1689.338,1008.864],[1698.37,1008.231]);
  send('chicken',.437,4.53,false,[1676.48,1006.436],[1681.17,1006.579]);
  gather('lady',1638.529,984.52,3.243,47);
  gather('porter',1645.52,996.05,-1.656,51);
  gather('townsfolk',1680.41,895.54,.24,56);
  gather('lady',1683.47,944.347,-1.273,67);
  gather('porter',1676.08,957.652,-.224,71);
  gather('townsfolk',1674.01,997.63,1.651,96);
  // South bank. Leave the middle of the highway clear for horses and carts.
  send('lady',.948,8.16,true,[1670.67,1118.92],[1682.28,1117.74],[1691.1,1116.29],[1701.15,1113.1],[1708.21,1112.04]);
  send('child',1.428,4.211,false,[1682.79,1116.47],[1690.187,1114.98],[1698.46,1112.463]);
  send('porter',1.131,4.27,false,[1669.43,1137.21],[1680.92,1136.197],[1690.33,1137.236],[1696.6,1140.425]);
  send('dog',1.17,4.72,true,[1690.11,1134.11],[1691.16,1125.58],[1691.235,1118.71]);
  send('townsfolk',1.008,5.315,true,[1670.51,1154.38],[1684.42,1156.26],[1696.123,1157.09]);
  send('cat',.579,6.213,true,[1680.848,1153.45],[1686.338,1154.04],[1689.324,1151.316]);
  send('merchant',1.024,4.38,false,[1668.931,1176.6],[1681.77,1174.03],[1688.281,1174.861]);
  send('porter',1.124,6.417,true,[1670.1,1194.26],[1682.33,1196.14],[1698.58,1196.87]);
  send('chicken',.336,7.47,false,[1674.12,1197.42],[1678.91,1197.87]);
  send('townsfolk',1.067,6.21,false,[1662.126,1214.623],[1663.01,1230.96],[1665.771,1244.21],[1663.311,1261.46]);
  send('child',1.416,2.58,false,[1666.322,1235.213],[1676.33,1236.48],[1685.142,1235.225]);
  send('porter',1.123,4.91,true,[1650.814,1117.54],[1641.65,1116.21],[1624.036,1117.67],[1610.78,1116.995]);
  send('lady',.91,6.58,false,[1631.104,1119.551],[1631.835,1135.24],[1628.38,1153.841],[1628.141,1170.54]);
  send('chicken',.339,4.71,false,[1634.622,1123.11],[1634.218,1128.272]);
  send('chicken',.284,2.56,false,[1634.993,1129.67],[1634.469,1132.417]);
  send('cat',.667,4.86,true,[1614.226,1140.861],[1614.771,1146.53],[1614.193,1153.871]);
  send('townsfolk',.99,3.76,true,[1615.11,1156.679],[1627.28,1155.967],[1640.471,1153.03],[1651.19,1154.187]);
  send('merchant',1.006,6.42,false,[1650.71,1178.782],[1642.43,1177.326],[1631.54,1176.13]);
  send('dog',1.041,7.52,true,[1644.12,1203.01],[1636.32,1205.4],[1624.45,1207.783],[1614.91,1204.02]);
  send('child',1.386,5.48,false,[1623.853,1209.334],[1622.341,1226.97],[1625.477,1240.577]);
  gather('porter',1639.43,1120.56,.051,109);
  gather('lady',1627.86,1129.42,-1.53,114);
  gather('townsfolk',1644.932,1164.204,-1.694,126);
  gather('lady',1638.558,1211.419,.23,129);
  gather('lady',1681.133,1139.58,.078,134);
  gather('porter',1673.761,1146.248,1.381,137);
  gather('townsfolk',1678.29,1171.338,3.07,142);
  gather('lady',1679.41,1212.973,3.211,147);
  return lanes;
}
