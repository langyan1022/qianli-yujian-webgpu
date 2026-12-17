import {byGardenPath} from './garden-paths.js';
import {shoreDistance} from './lake-shores.js';
import {createSeededRng} from './bianliang-static-merge.js';

const {abs,cos,sin,PI}=Math;
const reservations=[
  [-1536,432,11.424,11.029],[-1562,472,14.762,11.826],[-1522,492,11.496,14.246],
  [-1548,278,11.396,11.748],[-1548,582,11.397,11.83],[-1528,359.5,1.63,18.85],
  [-1543,468.54,4.33,7.201],[-1538,385,11,4.647],[-1537,700,11.6,3.547],
  [-1660,242,10.7,3.421],
];
// On both approaches the last lamp is set back from the coping, on
// dry ground. The projecting crosspiece points towards the traveller.
const left=0,right=PI;
const lamps=[
  [-1651,242.918,PI/2],[-1622,241.173,-PI/2],[-1591,254.636,PI/2],
  [-1562,250.308,-PI/2],[-1535.723,262.631,PI/3],
  [-1527.684,290.24,left],[-1520.348,290.24,right],
  [-1527.672,340.163,left],[-1520.352,340.163,right],
  [-1519.34,364.835,right],[-1528.582,389.003,left],[-1519.334,407.225,right],
  [-1518.882,435.162,right],[-1540.083,446.232,left],[-1527.212,461.783,left],
  [-1533.945,467.937,right],[-1534.094,495.647,right],[-1548.06,493.919,PI/2],
  [-1565.34,487.57,left],[-1558.574,487.57,right],[-1539.664,534.251,left],
  [-1530.756,555.383,right],[-1533.444,572.019,left],[-1522.717,593.656,right],
  [-1529.473,611.061,left],[-1522.532,611.061,right],
  [-1529.453,661.093,left],[-1522.521,661.093,right],
  [-1522.616,679.252,right],[-1529.261,696.436,left],[-1529.261,703.582,left],
];

export function bankGarden(x,z,r){
  if(x<=-1671||x>=-1516-r||z<233||z>728||abs(z-520)<12+r)return false;
  if(z>286&&x< -1573||z<271&&x<-1659||z>605&&z<669&&x< -1546)return false;
  if(z>293-r&&z<339+r&&abs(x+1524)<4.356+r)return false;
  if(z>613-r&&z<659+r&&abs(x+1526)<4.312+r)return false;
  if(shoreDistance(x,z)<1.165+.255*r)return false;
  for(const [a,b,w,d] of reservations)if(abs(a-x)<w+r&&abs(b-z)<d+r)return false;
  for(const [a,b] of lamps)if((x-a)**2+(z-b)**2<(r+.472)**2)return false;
  return true;
}

export function plantBanks(ctx,tree,plant){
  const rng=createSeededRng(58836);
  for(const [i,[x,z,yaw]] of lamps.entries()){
    if(!byGardenPath(x,z,.303)&&ctx.groundAt.meshGroundAt(x,z)>2.077){
      ctx.addGardenLanternPost(x,z,i%3!==1,yaw);
    }
  }
  // Leave long gaps for a view across the lake. Trees are grouped on
  // only one side of a bend, or out on the grassy points by the inlets.
  const copses=[
    [-1649,248.5],[-1634,236.6],[-1621,259.177],[-1608,268.351],
    [-1593,242.606],[-1572,262.102],[-1554,247.377],[-1530.771,247.229],
    [-1519.86,266.574],[-1535.651,284.336],[-1518.781,349.76],
    [-1536.648,354.612],[-1532.823,370.84],[-1517.983,396.994],
    [-1532.855,410.582],[-1518.12,418.072],[-1554.017,446.489],
    [-1530.798,444.571],[-1518.011,458.738],[-1535.442,476.748],
    [-1544.536,483.672],[-1553.808,501.054],[-1545.448,504.69],
    [-1560.883,538.47],[-1530.136,547.971],[-1517.476,559.264],
    [-1555.211,562.555],[-1568.665,579.751],[-1518.044,577.37],
    [-1538.846,601.693],[-1558.121,603.856],[-1518.349,605.785],
    [-1533.863,672.193],[-1518.423,686.664],[-1519.584,707.58],
    [-1530.607,716.529],
  ];
  for(const [j,[cx,cz]] of copses.entries()){
    for(let k=0;k<3;k++){
      const a=rng()*2*PI,d=k===0?0:4.667+rng()*3.73;
      const x=cx+d*cos(a),z=cz+d*sin(a);
      const scale=k===0?1.617+rng()*.573:1.041+rng()*.386;
      const kind=shoreDistance(x,z)<12?6:(j+k)%6===1?'bloom':j%4===1?5:4;
      tree(x,z,scale,kind);
    }
    for(let k=0;k<26;k++){
      const a=rng()*2*PI,d=.744+6.89*Math.sqrt(rng());
      plant(cx+d*cos(a),cz+d*sin(a),.656+.681*rng(),rng());
    }
  }
}
