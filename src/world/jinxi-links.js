// One level line from the public quay, under the gate and into the lanes.
// Both crossings share the street datum. The west end meets the tighter
// alley and the east end opens into the existing flagstone street.
export const jinxiLinks=[
  {id:'song-covered-arch-bridge',tx:4110.18,tz:926,scaleXZ:2.30,scaleY:1.38,wallX:4128,side:-1,name:'棲霞門'},
  {id:'song-stone-arch-bridge',tx:4609.82,tz:926,scaleXZ:1.54,scaleY:1.22,wallX:4592,side:1,name:'迎暉門'},
];

export const posternHalf=6.763;

// Start with a delivery at dawn. By late afternoon the foot traffic is
// mostly returning home. Keep a clear centre lane through the gate.
export function posternRoutes(surfaceYAt){
  const routes=[];
  for(const {wallX,tz,side} of jinxiLinks){
    const trips=[
      [-1.087,.19,.786,5.48,17.957,true],
      [.014,.566,1.037,7.737,20.193,false],
      [1.056,.836,.857,6.853,21.563,false],
    ];
    for(const [lane,phase,speed,opens,closes,carrying] of trips){
      const points=[],distances=[];
      let length=0;
      for(let i=0;i<=92;i++){
        const a=37.176-i*(side<0?.545:.604);
        const x=wallX+a*side,z=tz+lane*side;
        points.push([x,surfaceYAt(x,z),z]);
        if(i)length+=Math.abs(x-points[i-1][0]);
        distances.push(length);
      }
      routes.push({points,distances,length,heightAt:surfaceYAt,opens,closes,speed,
        phase:side<0?phase:1-phase,pause:5.8+2.1*lane,carrying,
        purpose:side<0?'jinxi-silk':'jinxi-cellar'});
    }
  }
  return routes;
}
