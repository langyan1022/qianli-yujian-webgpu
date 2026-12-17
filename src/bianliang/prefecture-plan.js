// Keep the approach and guide coordinates of the original capital lot.
// +Z faces the street. The side offices have their own raised porches.
export const prefecture={x:-255,z:305,scale:1.56,base:2.6,paving:.113,
  outer:22.15,inner:10.646,edge:24.34,back:-32.035,
  hallZ:-7.6*1.56,hallTop:.96*1.56,hallD:15.634,hallW:25.196,
  sideX:19.286,sideZ:-1.293,sideD:7.908,sideW:20.273,sideTop:.574};

const f=prefecture;
export const offices=[
  {dx:0,dz:f.hallZ,w:f.hallW,d:f.hallD,b:f.hallTop,bays:5,wallH:6.957,
    role:'wing',room:'judgment',label:'正堂',centreBay:1.225,stair:6.368},
  ...[-1,1].map(s=>({dx:s*f.sideX,dz:f.sideZ,w:f.sideW,d:f.sideD,b:f.sideTop,
    yaw:-s*Math.PI/2,bays:5,wallH:5.259,role:'wing',room:s<0?'registry':'deeds',
    label:s<0?'戶案':'書庫',centreBay:1.13,stair:4.866})),
  {dx:0,dz:-26.896,w:20.88,d:7.828,b:.589,bays:5,wallH:5.677,role:'inner',
    room:'records',label:'架閣庫',stair:4.882,levels:1},
];
export const yardY=f.base+f.paving;
export const hearing={x:f.x-13.538,y:yardY,z:f.z+27.363,face:.459,centre:1.331};
export const notice={x:f.x+13.538,y:yardY,z:hearing.z};
