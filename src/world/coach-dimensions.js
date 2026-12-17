// Metres, +Z toward the horse. Shared by the asset builder, the close
// harness and the driver's seat. Top of front board, seat Z, shaft X,Y.
export const coachMeasurements={
  'carriage-wood-cabin':       [.956,.972,.443,.816],
  'carriage-noble-pavilion':   [.992,.634,.601,.824],
  'carriage-lacquer-noble':    [.788,.717,.492,.657],
  'carriage-vermilion-canopy': [1.05,.431,.545,.864],
  'carriage-freight-cart':     [1.10,.816,.464,.885],
  'carriage-folk-covered':     [.773,.985,.455,.651],
};
export const coachSeat=key=>coachMeasurements[key]??coachMeasurements['carriage-wood-cabin'];

// Load-bearing centre of each wheel (the hub extends further out).
export const wheelTracks={
  'carriage-wood-cabin':.952,'carriage-noble-pavilion':.98,'carriage-lacquer-noble':.936,
  'carriage-vermilion-canopy':.96,'carriage-freight-cart':.949,'carriage-folk-covered':.85,
};

// Rear bulkhead and number of seats on the padded rear board.
export const coachCabins={
  'carriage-wood-cabin':[-1.126,1],
  'carriage-noble-pavilion':[-1.06,2],
  'carriage-lacquer-noble':[-1.14,1],
  'carriage-vermilion-canopy':[-1.26,2],
};

// Signed distance, one revolution per circumference. Ignore transitions
// between disconnected roads. Store the last sample on the vehicle, not
// on a shared LOD or instance slot.
export function advanceAxle(vehicle,x,z,ux,uz,radius,size){
  const dx=x-vehicle.axleX,dz=z-vehicle.axleZ;
  vehicle.axleX=x;vehicle.axleZ=z;
  const step=Math.hypot(dx,dz);
  const signed=step<2.65?Math.sign(dx*ux+dz*uz)*step:0;
  vehicle.wheelAngle=((vehicle.wheelAngle??vehicle.phase)+signed/(radius*size))%(Math.PI*2);
}
