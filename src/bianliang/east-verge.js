import * as THREE from 'three/webgpu';
import { markTree } from './ward-garden.js';
import { buildVergePaths,innTracks } from './verge-earth.js';
import { vergeCrops } from './verge-crops.js';

// Leave the ends of the ridges clear so someone carrying a load can turn.
// Each rectangle is measured between an alley, a path and the inn forecourt.
export const vergePlots = [
  ['wheat',1673,1684,878,888],
  ['greens',1674,1685,896,908],
  ['rape',1674,1685,917,928],
  ['wheat',1674,1683,936,949],
  ['greens',1674,1684,958,964],
  ['rape',1674,1684,971.6,980.4],
  ['wheat',1674.4,1683.1,991.6,1004.5],
  ['greens',1631.4,1643.3,975.7,984.1],
  ['wheat',1633.7,1645,988.7,1001],
  ['rape',1611,1623,975,981.2],
  ['wheat',1675,1687,1122,1132.5],
  ['greens',1674,1686,1140,1151],
  ['wheat',1675,1683,1159,1170.9],
  ['rape',1674,1683,1179,1192],
  ['greens',1674,1682,1200,1212.6],
  ['wheat',1675,1682,1222,1233],
  ['wheat',1676,1681,1240,1251],
  ['greens',1636,1644.5,1121,1133],
  ['wheat',1617,1627.5,1121,1133],
  ['rape',1636,1645,1142,1150],
  ['wheat',1616,1625,1142,1152],
  ['wheat',1632,1644.5,1159,1173],
  ['greens',1616,1624.2,1161,1172],
  ['rape',1640.5,1646,1183,1199],
  ['wheat',1627,1642,1212,1233],
  ['rape',1607,1618,1214,1227],
  ['greens',1635,1647,1238,1252],
  ['wheat',1595,1606,1121,1133],
  ['wheat',1592,1607,1142,1153],
];

const vergeTrees = [
  // West of the north approach. The upper path is only three metres wide.
  ['willow',1644.6,1009.1,1.868],['broadleaf',1646.9,996.7,1.647],
  ['ginkgo',1648.1,978.4,1.821],['willow',1648.95,959.4,1.622],
  ['broadleaf',1645.32,944.4,1.237],['broadleaf',1649.021,923,1.619],
  ['ginkgo',1644.27,911.7,1.323],['broadleaf',1648.6,898.23,1.724],
  ['willow',1648.77,882.66,1.369],['apricot',1641.67,861.81,1.107],
  ['broadleaf',1649.17,852.47,1.69],['ginkgo',1633.94,850.67,1.45],
  ['ginkgo',1630.8,1001.76,1.324],['willow',1625.43,1003.51,1.637],
  ['apricot',1623.77,986.03,1.361],['broadleaf',1625.11,978.81,1.631],
  ['apricot',1634.28,986.16,1.013],['broadleaf',1606.66,976.76,1.625],
  // Field sides, tea house and ferry turn-offs.
  ['willow',1672.39,1002.89,2.137],['broadleaf',1677.32,989.47,1.338],
  ['broadleaf',1672.12,975.07,1.854],['ginkgo',1672.14,962.51,1.529],
  ['willow',1672.053,945.47,1.686],['apricot',1682.42,935.177,1.008],
  ['broadleaf',1672.38,922.48,1.796],['broadleaf',1677.61,910.52,1.47],
  ['ginkgo',1672.919,899.12,1.94],['willow',1676.88,874.61,1.703],
  ['broadleaf',1667.13,853.17,1.552],['broadleaf',1682.55,859.17,1.792],
  ['broadleaf',1688.79,899.43,1.29],['apricot',1689.27,908.81,1.267],
  ['willow',1689.94,977.6,1.44],['ginkgo',1688.95,998.83,1.363],
  ['apricot',1692.29,1013.577,1.14],['willow',1681.83,1016.62,1.78],
  // Woods on the south bank are less regular around the vegetable plots.
  ['broadleaf',1676.23,1113.42,1.764],['willow',1687.44,1110.99,1.88],
  ['ginkgo',1697.08,1118.33,1.46],['willow',1698.97,1129.23,1.764],
  ['broadleaf',1694.94,1151.26,1.812],['apricot',1689.23,1166,1.349],
  ['apricot',1688.46,1186.14,1.223],['broadleaf',1687.49,1210.25,1.34],
  ['willow',1672.33,1126.27,1.927],['ginkgo',1672.71,1149.16,1.687],
  ['broadleaf',1672.26,1164.43,1.443],['broadleaf',1671.87,1187.02,1.641],
  ['willow',1672.66,1201.95,1.82],['apricot',1669.44,1220.43,1.331],
  ['ginkgo',1671.63,1231.44,1.54],['broadleaf',1670.41,1247.93,1.52],
  ['broadleaf',1671,1260.37,1.73],['broadleaf',1665.72,1273.27,1.51],
  ['willow',1640.51,1111.73,2.02],['broadleaf',1622.77,1112.92,1.724],
  ['ginkgo',1647.52,1123.93,1.643],['willow',1648.86,1143.37,1.898],
  ['broadleaf',1647.96,1167.71,1.661],['broadleaf',1648.03,1182.77,1.42],
  ['ginkgo',1646.939,1200.83,1.637],['apricot',1654.08,1215.48,1.168],
  ['broadleaf',1653.83,1229.75,1.428],['broadleaf',1657.48,1249.49,1.763],
  ['willow',1653.52,1273.19,1.776],['apricot',1629.13,1123.05,1.331],
  ['broadleaf',1632.88,1149.53,1.784],['apricot',1631.92,1171.64,1.333],
  ['ginkgo',1620.31,1177.17,1.664],['willow',1608.32,1151.23,1.793],
  ['apricot',1609,1122.9,1.26],['broadleaf',1605.42,1164.65,1.62],
  ['broadleaf',1612.91,1187.57,1.728],['willow',1617.742,1202.39,1.629],
  ['apricot',1605.84,1219.73,1.276],['broadleaf',1626.87,1237.41,1.663],
  ['willow',1556.933,936.819,1.517],['apricot',1564.644,946.311,1.268],
  ['ginkgo',1570.804,954.873,1.804],['broadleaf',1580.04,939.495,1.72],
  ['broadleaf',1589.947,947.718,1.963],['apricot',1592.418,958.438,1.305],
  ['willow',1576.631,971.716,1.736],['broadleaf',1593.197,979.718,1.284],
  ['broadleaf',1731.752,1188.818,1.613],['apricot',1755.954,1190.13,1.235],
];

export function atCrop(x,z,border) {
  return vergePlots.some(([,u,v,a,b])=>x>u-border&&x<v+border&&z>a-border&&z<b+border);
}

export function buildEastVerge(ctx,lots,shrub,grass,bamboo) {
  const {groundAt,staticGroup,colliders}=ctx;
  const paths=buildVergePaths(ctx);
  const frame=new THREE.Object3D();
  const trees=[],stats={tufts:0,shrubs:0,bamboo:0};
  let state=8176932;
  const rnd=()=>{
    state=Math.imul(state,1664525)+1013904223|0;
    return (state>>>0)/4294967296;
  };
  const hues=[0xcece90,0xe0d6a1,0x9eaf84,0xc3cb9c,0xbac78e,0xd8daa1];
  function clump(x,z,tall=false,random=rnd(),size=1) {
    if(Math.abs(x-1660)<10&&z>879&&z<1211)return;
    if(paths.clearance(x,z)<(tall?.673:random<.69?-.124:.294))return;
    if(lots.at(x,z)||atCrop(x,z,.128))return;
    const y=groundAt.meshGroundAt(x,z);
    if(y<2.127)return;
    let kind='tufts',batch=grass;
    if(tall){kind='bamboo';batch=bamboo;}
    else if(random>.803){kind='shrubs';batch=shrub;}
    const scale=size*((tall?1.061:random>.803?.94:.838)+rnd()*(tall?.591:.683));
    frame.position.set(x,y-.073,z);
    frame.rotation.y=rnd()*Math.PI*2;
    frame.scale.set(scale*(1+rnd()*.41),scale*(.77+rnd()*.52),scale);
    frame.updateMatrix();
    batch[0].push(frame.matrix.clone());
    batch[1].push(hues[Math.floor(rnd()*hues.length)]);
    stats[kind]++;
  }
  for(const [kind,x,z,s] of vergeTrees){
    if(lots.at(x,z)||atCrop(x,z,.32)||paths.clearance(x,z)<.48)continue;
    const y=groundAt.meshGroundAt(x,z);
    if(y<2.124)continue;
    trees.push({kind,x,y,z,s});
    markTree(staticGroup,x,y-.132,z,s,false,kind);
    const r=s*(kind==='apricot'?.103:.158);
    colliders.push({type:'box',tag:'hongqiao-trunk',min:[x-r,y-.12,z-r],max:[x+r,y+2.6*s,z+r]});
    for(let i=0;i<17;i++) {
      const a=rnd()*Math.PI*2,d=(.32+rnd()**2*1.06)*s;
      clump(x+Math.cos(a)*d,z+Math.sin(a)*d);
    }
  }
  for(const [x,z] of [[1688,982],[1684,1014],[1697,1125],[1689,1143],[1626,988],[1606,973],[1614,1186],[1606,1127],[1632,1170]]){
    for(let i=0;i<9;i++)clump(x+(rnd()-.5)*3.12,z+(rnd()-.5)*6.4,true);
  }
  for(const side of [-1,1]){
    for(let z=878;z<1213;z+=.37+rnd()*.88){
      if(z>1012&&z<1109)continue;
      const n=2.17+1.1*Math.sin(z*.51)+1.12*Math.sin(z*.157);
      for(let i=0;i<n;i++)clump(1660+side*(10.164+rnd()*2.446),z+rnd()*.71,false,rnd()*.778);
    }
  }
  // Reduce the sharp outline of raised beds with tufts left by the sickle.
  for(const [,x0,x1,z0,z1] of vergePlots)for(const side of [-1,1]){
    const x=side<0?x0:x1,z=side<0?z0:z1;
    for(let i=0;i<12;i++){
      const r=side*(.213+rnd()*.591),scale=.375+.428*rnd();
      if(i%2)clump(x+r,z0+rnd()*(z1-z0),false,.536,scale);
      else clump(x0+rnd()*(x1-x0),z+r,false,.541,scale);
    }
  }
  innLanes(ctx,paths,clump,rnd);
  const crops=vergeCrops(ctx,vergePlots);
  stats.rows=crops.rows;
  stats.tillers=crops.counts;
  return {paths,trees,stats,crops,plots:vergePlots};
}

// Sparse outcrops of gravel with short, trampled grass in the gaps.
function innLanes(ctx,paths,clump,rnd){
  const {groundAt,instancedGroup}=ctx;
  const stone=new THREE.DodecahedronGeometry(1,0),frame=new THREE.Object3D();
  const material=new THREE.MeshStandardMaterial({roughness:.857});
  const shades=[0x635743,0x786a57,0x5c5043,0x8a806a,0x887562];
  for(const [r,route] of innTracks){
    const gravel=[];
    for(let j=1;j<route.length;j++){
      const [ax,az]=route[j-1],[bx,bz]=route[j];
      const len=Math.hypot(bx-ax,bz-az),dx=(bx-ax)/len,dz=(bz-az)/len;
      for(const side of [-1,1])for(let t=0;t<len;t+=.153+rnd()*.177){
        const reach=r+.16+Math.sin(t*.49+j*2)*.227;
        const x=ax+t*dx+side*dz*reach,z=az+t*dz-side*dx*reach;
        if(z<940||Math.abs(z-952)<1.556&&Math.abs(x-1580)<7.33)continue;
        if(rnd()<.53)clump(x,z,false,.442,.487+rnd()*.373);
        if(rnd()<.14)clump(x+side*dz*1.133,z-side*dx*1.133,false,rnd(),.528+rnd()*.426);
        if(rnd()>.357)continue;
        const d=rnd()*1.243;
        for(let k=0;k<3+7*rnd();k++){
          const a=x+(rnd()-.5)*1.397-d*side*dz,b=z+(rnd()-.5)*1.397+d*side*dx;
          const h=(paths.at(a,b)??0)-.015;
          const y=Math.max(groundAt.meshGroundAt(a,b),h);
          if(y<2.124)continue;
          const s=.016+.065*rnd()**2;
          frame.position.set(a,y-.108*s,b);
          frame.rotation.set(.398*(rnd()-.5),rnd()*6.28,.331*(rnd()-.5));
          frame.scale.set(s*(1+.513*rnd()),s*.428,s*.766);
          frame.updateMatrix();
          gravel.push([frame.matrix.clone(),shades[Math.floor(rnd()*shades.length)]]);
        }
      }
    }
    const mesh=new THREE.InstancedMesh(stone,material,gravel.length);
    mesh.name='inn-lane-gravel';
    const color=new THREE.Color();
    for(const [i,[m,c]] of gravel.entries()){
      mesh.setMatrixAt(i,m);
      mesh.setColorAt(i,color.setHex(c));
    }
    mesh.receiveShadow=true;
    mesh.computeBoundingSphere();
    instancedGroup.add(mesh);
  }
}
