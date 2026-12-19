// The south bank of the main shipping lane. Looking north from the porch
// frames the ferry and the blue-green peaks, clear of the two portal axes.
export const home = Object.freeze({ x:64, z:316, y:1.24, floor:1.57, wing:1.438, pier:1.13, name:'听澜草堂' });
// Include the shore path and the fishing pier in the car-free island.
export function onRetreatIsland(x,z){
  return (x-home.x)**2/36**2+(z-home.z)**2/31**2<1;
}
// Local metres, measured from the centre of the court. Geometry, the
// navigation graph and the interaction points use the same thresholds.
const wallX=6.1025;
export const court=Object.freeze({
  junction:-1.48, lane:7.66, walk:1.58, front:1.822,
  hall:6.76, rear:14.87, wallX, partition:.27, bay:1.95, door:8.61,
  wingX:11.37, wingZ:4.29, dining:10.632, westEast:5.58, galleryDepth:2.04,
  wingFront:-4.641, wingBack:3.47, inner:2.212, outer:3.512, sideDoor:10.596,
  porchEdge:wallX+.4575, wingEdge:11.37-4.873/2,
});
export const bed=Object.freeze({
  x:-3.3, z:11.18, length:2.66, width:2.02, top:.64, pillow:-.823, side:-.39,
});
export const daybed=Object.freeze({
  x:-12.17,z:12.73,width:1.267,length:2.66,side:0,top:.64,pillow:-.823,
});
export const hallSeats=Object.freeze({x:4.978,first:10.493,second:12.676});
export const teaTable=Object.freeze({x:12.316,z:11.709,step:.746});
export const beds = [
  {x:-5.65,z:.19}, {x:-3.18,z:.19}, {x:3.18,z:.19}, {x:5.65,z:.19},
];

export function homeSpot(id,kind,x,y,z,extra={}) {
  return {id,kind,x:home.x+x,y,z:home.z+z,yaw:0, ...extra};
}

export const homeSeats = [
  homeSpot('window','tea',3.16,home.floor,3.87,{shelter:true}),
  homeSpot('strings','qin',-3.51,home.floor,3.87,{shelter:true}),
  homeSpot('supper','tea',court.dining,home.wing,4.682,{shelter:true}),
  homeSpot('library','read',-11.629,home.wing,2.934,{shelter:true}),
  homeSpot('reception','read',hallSeats.x,home.floor,hallSeats.first,
    {height:.451,radius:1.743,shelter:true,yaw:-Math.PI/2}),
  homeSpot('teahouse','tea',teaTable.x,home.wing,teaTable.z+teaTable.step,{shelter:true,radius:1.755}),
  homeSpot('daybed','sleep',daybed.x,home.wing,daybed.z,
    {radius:2.035,height:daybed.top,shelter:true,yaw:Math.PI/2,couch:daybed}),
  homeSpot('bask','rest',-3.64,home.y,-3.32,{height:.422}),
  homeSpot('pier','fish',-.351,home.pier,-24.86,{radius:2.26}),
  homeSpot('scroll','painting',court.bay,home.floor,court.rear-.97,{radius:2}),
  homeSpot('bed','sleep',bed.x,home.floor,bed.z+bed.side,{
    radius:2.24,height:bed.top,shelter:true,yaw:Math.PI/2,couch:bed,
  }),
  ...beds.map(({x,z},i)=>homeSpot('flower-'+i,'garden',x,home.y,z,{bed:i,radius:1.78})),
];
