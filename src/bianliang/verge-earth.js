import * as THREE from 'three/webgpu';
import { packedCourtyard } from '../tsl/settlement-node.js';

// Actual centre lines of the inn lanes, alleys and cart tracks that continue
// past the stone highway. Distances are metres in capital coordinates.
export const innTracks=[
  [1.72, [[1569.61,938.76],[1571.004,943.68],[1576.05,946.837],[1580.07,950.3],
    [1580.07,955.24],[1583.427,962.144],[1591.128,967.36],[1600,969.7]]],
  [1.317, [[1742.143,1191.06],[1740.37,1195.274],[1733.12,1196.331],[1724.316,1196.701],[1709,1196.8]]],
];
export const tracks = [
  [2.78, [[1659.4,881],[1660.3,867],[1658.4,854],[1650,842],[1636,835],[1624,831],[1607,822],[1587,822]]],
  [2.36, [[1661,1209],[1662,1228],[1666,1244],[1663,1262],[1652,1282],[1629,1293],[1613,1307]]],
  [1.22, [[1652,874],[1645,872],[1640,872]]],
  [1.36, [[1651,895],[1643,893],[1630,893],[1621,892.8]]],
  [1.03, [[1651,928],[1646,929],[1639,930],[1623,930.4]]],
  [1.11, [[1651,952],[1648,952],[1643,949.5]]],
  [1.46, [[1651,968],[1645,970],[1621,970],[1600,969.7]]],
  [1.02, [[1646.4,869],[1646.5,896],[1647.9,923],[1647.1,951],[1647.6,971]]],
  [1.93, [[1651,1004],[1645,1005],[1631,1008],[1616,1008.5],[1611,1007],[1611,1003]]],
  [1.08, [[1632,1008],[1630,998],[1628,984],[1628,970]]],
  [1.18, [[1660,861],[1674,866],[1682,873],[1690,875]]],
  [1.31, [[1669,890],[1675,892],[1684,892.6],[1709,892.75]]],
  [1.13, [[1669,914],[1681,912],[1695,911]]],
  [1.25, [[1669,933],[1676,932],[1692,931.3],[1707,931.4]]],
  [1.31, [[1669,953],[1677,954],[1687,952],[1690,951.7]]],
  [1.46, [[1669,966.8],[1679,968],[1691,968.4],[1710,968.6]]],
  [1.22, [[1669,986],[1675,984],[1680,987],[1692,987.8]]],
  [1.91, [[1669,1006],[1677,1009],[1687,1009],[1701,1008],[1717,1008.5]]],
  [.91, [[1686,876],[1687,893],[1689,917],[1686,953],[1687,980],[1687,1009]]],
  // South bank. Offset the forks to leave natural pockets for trees.
  [1.93, [[1669,1119],[1680,1118],[1691,1116.2],[1701,1113],[1712,1111],[1712,1115]]],
  [1.14, [[1669,1137],[1681,1136],[1691,1137],[1696,1140],[1714,1141]]],
  [1.43, [[1669,1154],[1683,1156],[1694,1157],[1711,1158]]],
  [1.28, [[1669,1176],[1681,1174],[1692,1175]]],
  [1.71, [[1669,1194],[1680,1196],[1693,1196],[1709,1196.8]]],
  [1.29, [[1662,1217],[1672,1216],[1685,1218],[1691,1217]]],
  [1.27, [[1665,1235],[1676,1237],[1691,1235],[1712,1235]]],
  [1.29, [[1664,1255],[1678,1254],[1689,1254]]],
  [1.05, [[1692,1117],[1691,1137],[1690,1149],[1687,1163],[1686,1182],[1687,1200],[1685,1226],[1684,1254]]],
  [1.48, [[1651,1118],[1640,1116],[1625,1118],[1614,1117],[1598,1116]]],
  [1.18, [[1651,1135],[1638,1137.8],[1623,1138],[1618,1136],[1605,1137]]],
  [1.53, [[1651,1154],[1640,1153],[1627,1156],[1615,1157],[1600,1157]]],
  [1.35, [[1651,1179],[1641,1177],[1631,1176],[1626,1176]]],
  [1.69, [[1651,1202],[1640,1205],[1624,1208],[1611,1203],[1607,1198],[1598,1197]]],
  [1.1, [[1612,1117],[1611,1130],[1613,1145],[1614,1159],[1610,1179],[1610,1199]]],
  [1.24, [[1631,1118],[1632,1137],[1628,1155],[1628,1176]]],
  [1.29, [[1623,1208],[1622,1226],[1627,1247],[1640,1266],[1652,1282]]],
  // Packed approaches to the new drinking houses and the two horse bays.
  [1.498, [[1611,1006.6],[1612,1003.3],[1612,1001.5]]],
  [1.064, [[1610.3,1005.15],[1606,1004.1],[1603.12,1001.31],[1602.27,998.5],[1597.51,997.21]]],
  [1.137, [[1595.1,995.2],[1597.21,996.68],[1599.16,995.4]]],
  [1.293, [[1621.05,1004.1],[1620.93,1008.6],[1623,1011]]],
  [1.294, [[1712,1112],[1712.2,1114.38],[1712.13,1115]]],
  [1.481, [[1710,1111.13],[1718.535,1110.18],[1725.903,1111.416],[1729.3,1115.33],[1727.06,1120.16]]],
  [1.06, [[1720.94,1119],[1725.9,1119.327],[1728.197,1121.194]]],
  [1.293, [[1721.12,1113.27],[1720.5,1110.36],[1717.86,1109.89]]],
  [1.218, [[1712,1129.17],[1712.873,1135.667],[1713.67,1141]]],
  ...innTracks,
];

const X=1560,Z=814,W=384,H=1008,step=.5;
const clamp=THREE.MathUtils.clamp;
const smooth=THREE.MathUtils.smoothstep;

export function vergeTerrain(groundAt) {
  // Rasterize capsules into one continuous height field. Overlapping paths
  // share vertices at junctions. A curved footpath never z-fights another.
  const mask=new Float32Array(W*H).fill(-3);
  const rut=new Float32Array(W*H);
  function segment(x,z,u,v,r,wheels) {
    const dx=u-x,dz=v-z,len=dx*dx+dz*dz;
    const x0=Math.floor((Math.min(x,u)-X-r-2)/step),x1=Math.ceil((Math.max(x,u)-X+r+2)/step);
    const z0=Math.floor((Math.min(z,v)-Z-r-2)/step),z1=Math.ceil((Math.max(z,v)-Z+r+2)/step);
    for(let j=Math.max(z0,0);j<=Math.min(z1,H-1);j++){
      for(let i=Math.max(x0,0);i<=Math.min(x1,W-1);i++){
        const a=X+i*step-x,b=Z+j*step-z;
        const t=clamp((a*dx+b*dz)/len,0,1);
        const k=i+j*W,d=Math.sqrt((a-t*dx)**2+(b-t*dz)**2);
        mask[k]=Math.max(mask[k],r-d);
        if(wheels)rut[k]=Math.max(rut[k],1-smooth(Math.abs(d-.83),.03,.47));
      }
    }
  }
  for(const [r,p] of tracks){
    for(let i=1;i<p.length;i++)segment(...p[i-1],...p[i],r,r>=1.4);
  }
  for(const x of [1651,1669]){
    segment(x,881,x,1012,1.974,true);
    segment(x,1108,x,1209,1.942,true);
  }
  for(const z of [880,1210])segment(1651,z,1669,z,2.37,false);
  const height=new Float32Array(W*H);
  const ids=new Int32Array(W*H).fill(-1);
  const p=[],t=[],uv=[],indices=[];
  function point(k) {
    if(ids[k]>=0)return ids[k];
    const x=X+(k%W)*step,z=Z+Math.floor(k/W)*step;
    const y=groundAt.meshGroundAt(x,z);
    const wind=.17*Math.sin(x*2.31+z*.71)+.22*Math.sin(z*.6+x*1.102)+.09*Math.cos(z*2.34-x*2.87);
    // Meet the stone at the foot of the bridge, leaving its treads untouched.
    const off=Math.max(Math.abs(x-1660)-9,879.6-z,z-1210.4);
    const lip=(z<1060?2.334:2.3495)-.011;
    const feather=smooth(mask[k]+wind,-.41,.33);
    const ridges=(.037+.009*wind+.006*Math.sin(.47*z+.43*x)-.014*rut[k]);
    const road=THREE.MathUtils.lerp(lip,y+ridges,smooth(off,0,1.74));
    const level=THREE.MathUtils.lerp(y-.061,road,feather);
    const id=p.length/3;
    ids[k]=id;
    height[k]=level;
    const dust=.834 + .137*feather - .229*rut[k] + .066*wind;
    p.push(x,level,z);
    t.push(dust,dust,dust);
    uv.push(x*.683,z*.683);
    return id;
  }
  for(let j=0;j<H-1;j++)for(let i=0;i<W-1;i++){
    const k=i+j*W;
    if(Math.max(mask[k],mask[k+1],mask[k+W],mask[k+W+1])<-.78)continue;
    const x=X+i*step, z=Z+j*step;
    if(x>=1651&&x<1669&&z>=880&&z<1210)continue;
    const a=point(k),b=point(k+1),c=point(k+W),d=point(k+W+1);
    indices.push(a,c,b,d,b,c);
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setAttribute('color',new THREE.Float32BufferAttribute(t,3));
  g.setIndex(indices);
  g.computeVertexNormals();
  function within(x,z){
    return x>=X&&z>=Z&&x<X+(W-1)*step&&z<Z+(H-1)*step;
  }
  function at(x,z) {
    if(!within(x,z))return;
    const a=(x-X)/step,b=(z-Z)/step;
    const i=Math.floor(a),j=Math.floor(b),k=i+j*W;
    const u=a-i,v=b-j;
    const h=height[k],east=height[k+1],south=height[k+W],corner=height[k+W+1];
    if(!(h&&east&&south&&corner))return;
    // Same diagonal as the rendered triangles. Only exposed dirt can raise
    // the ground. The highway and the carried traffic own the centre strip.
    if(x>=1651&&x<=1669&&z>=879.6&&z<=1210.4)return;
    const y=u+v<=1 ? h+(east-h)*u+(south-h)*v : corner+(south-corner)*(1-u)+(east-corner)*(1-v);
    if(y>groundAt.meshGroundAt(x,z))return y+.015;
  }
  function clearance(x,z) {
    if(!within(x,z))return Infinity;
    const i=Math.round((x-X)/step),j=Math.round((z-Z)/step);
    return -mask[i+j*W];
  }
  return {at,clearance,geometry:g};
}

export function buildVergePaths({groundAt,root,settlementLight}) {
  const paths=vergeTerrain(groundAt);
  const mat=packedCourtyard();
  mat.vertexColors=true;
  settlementLight?.light(mat,{shade:.28,spill:.79});
  const mesh=new THREE.Mesh(paths.geometry,mat);
  mesh.name='hongqiao-cart-tracks';
  mesh.receiveShadow=true;
  root.add(mesh);
  return paths;
}

// Scatter the perimeter into the surrounding grass. Only the actual
// building is a rigid slab. On slopes each patch follows the visible land.
export function wornAprons(ctx,pads){
  if(!pads.length)return;
  const {groundAt,instancedGroup}=ctx;
  // Each worn patch belongs to one courtyard, including its feathered
  // rim. Keep its triangles together when the next ward leaves the view.
  const cells=new Map();
  const {sin,cos,pow,abs,ceil}=Math;
  const pitch=.516;
  for(const p of pads){
    const k=Math.floor(p.x/192)*4096+Math.floor(p.z/192);
    if(!cells.has(k))cells.set(k,{pos:[],index:[],colors:[]});
    const {pos,index,colors}=cells.get(k);
    const rx=p.w*.437,rz=p.d*.449;
    const nx=ceil((rx+1.922)/pitch),nz=ceil((rz+1.922)/pitch);
    const offset=pos.length/3,stride=nx*2+1;
    for(let j=-nz;j<=nz;j++)for(let i=-nx;i<=nx;i++){
      const u=i*pitch,v=j*pitch,x=p.x+u,z=p.z+v;
      const rim=pow(pow(abs(u/rx),3.677)+pow(abs(v/rz),3.677),1/3.677);
      const wear=.33*sin(x*1.742-z*.713)+.22*cos(x*1.073+z*.825)+.26*cos(z*2.19-x*3.179);
      const fall=(1-rim)*Math.min(rx,rz)+wear;
      const feather=smooth(fall,-.798,.822);
      const stain=.35*cos(.44*x+.825*z)+.67*sin(.713*x-.124*z);
      const dark=.782+.196*feather+.156*stain+.067*wear;
      const stone=groundAt.meshGroundAt(x,z);
      const level=THREE.MathUtils.lerp(-.064,.017+.003*wear+.002*stain,feather);
      pos.push(x,stone+level,z);
      colors.push(dark,dark*(1.012-.069*stain),dark*(.96-.054*stain));
      if(i===-nx||j===-nz||fall<-1.994||groundAt.isWater(x,z,.61))continue;
      const d=offset+(i+nx)+stride*(j+nz);
      index.push(d-stride-1,d-1,d-stride,d-stride,d-1,d);
    }
  }
  const material=packedCourtyard();
  material.vertexColors=true;
  ctx.settlementLight?.light(material,{shade:.298,spill:.928});
  for(const {pos,index,colors} of cells.values()){
    if(!index.length)continue;
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
    g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    g.setIndex(index);
    g.computeVertexNormals();
    g.computeBoundingBox();
    const mesh=new THREE.Mesh(g,material);
    mesh.receiveShadow=true;
    mesh.name='bianliang-sculpted-pads-earth';
    instancedGroup.add(mesh);
  }
}
