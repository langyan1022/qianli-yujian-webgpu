// The south bank of the main shipping lane. Looking north from the porch
// frames the ferry and the blue-green peaks, clear of the two portal axes.
export const home = Object.freeze({ x:64, z:316, y:1.24, floor:1.57, wing:1.438, pier:1.13, name:'听澜草堂' });
// Include the shore path and the fishing pier in the car-free island.
export function onRetreatIsland(x,z){
  return (x-home.x)**2/36**2+(z-home.z)**2/31**2<1;
}
export const beds = [
  {x:-6.54,z:-1.16}, {x:-3.27,z:.19}, {x:3.27,z:.19}, {x:6.54,z:-1.16},
];

export function homeSpot(id,kind,x,y,z,extra={}) {
  return {id,kind,x:home.x+x,y,z:home.z+z,yaw:0, ...extra};
}

export const homeSeats = [
  homeSpot('window','tea',3.16,home.floor,3.87,{shelter:true}),
  homeSpot('strings','qin',-3.51,home.floor,3.87,{shelter:true}),
  homeSpot('supper','tea',10.366,home.wing,4.682,{shelter:true}),
  homeSpot('library','read',-10.916,home.wing,3.411,{shelter:true}),
  homeSpot('bask','rest',-3.64,home.y,-3.32,{height:.422}),
  homeSpot('pier','fish',-.351,home.pier,-24.86,{radius:2.26}),
  homeSpot('scroll','painting',0,home.floor,8.44,{radius:2}),
  ...beds.map(({x,z},i)=>homeSpot('flower-'+i,'garden',x,home.y,z,{bed:i,radius:1.78})),
];
