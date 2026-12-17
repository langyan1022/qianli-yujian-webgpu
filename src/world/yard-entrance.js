import * as THREE from 'three/webgpu';

// The two leaves share the exact post centres, including skewed openings.
// Positive rotation about Y opens local +X towards the courtyard (-Z).
export function hingeGate(gate, left, right, ground, style, seed) {
  const dx=right[0]-left[0],dz=right[1]-left[1];
  const yaw=Math.atan2(-dz,dx), span=Math.hypot(dx,dz);
  const solid=['white','mud','stone-rail'].includes(style);
  const h=solid ? (style==='white'?1.72:1.47) : 1.15;
  const width=span*.5-.025;
  gate.solid=solid;
  gate.leaves=[left,right].map(([x,z],index)=>{
    // Swing the tips back towards the fence. The path often turns directly
    // onto a staircase a metre to the side of the opening.
    const angle=yaw+Math.PI*.5+(index?-1:1)*(.79+.25*Math.sin(seed*184+index*17)**2);
    const endY=ground(x+width*Math.cos(angle),z-width*Math.sin(angle));
    const y=Math.max(ground(x,z),endY)-.01;
    return {x,y,z,angle,width,h};
  });
}

// An irregular tread has a buried underside, a chamfered lip and a worn top.
// Shape variants are shared by the whole scroll. Local hue and spacing vary.
export function layFlagstones(plot, ground, x0,z0,x1,z1, seed) {
  const distance=Math.hypot(x1-x0,z1-z0);
  const n=Math.max(2,Math.round(distance/.595));
  const path=[];
  const curvature=.21*Math.sin(seed*1412);
  for(let j=0;j<n;j++){
    const t=(j+.47)/n;
    const x=x0+(x1-x0)*t+Math.sin(Math.PI*t)*curvature;
    const z=z0+(z1-z0)*t;
    const a=Math.sin(42.92*seed+j*17.1);
    const b=Math.cos(31.27*seed+j*7.64);
    const variant=(j+Math.floor(Math.abs(seed*411)))%3;
    const yaw=Math.atan2(x1-x0+Math.PI*curvature*Math.cos(Math.PI*t),z1-z0)+a*.145;
    path.push({x,y:ground(x,z),z,yaw,width:.905+.105*b,depth:distance/n*(.82+.069*a),variant});
  }
  plot.paving=path;
}

function flagstone(part,variant) {
  const colors=[0x928d79,0x8a897b,0x847d69];
  const geo=part((box,place)=>{
    const shape=new THREE.Shape();
    const corners=[[-.46,-.39],[-.18,-.47],[.24,-.455],[.432,-.35],[.47,.087],
      [.407,.388],[.127,.438],[-.264,.407],[-.473,.28],[-.45,-.095]];
    corners.forEach(([x,y],i)=>{
      const k=variant*41+i*17;
      shape[i?'lineTo':'moveTo'](x+.042*Math.sin(k*5.231),y+.068*Math.cos(k*7.19));
    });
    shape.closePath();
    place(new THREE.ExtrudeGeometry(shape,{depth:.071,bevelSegments:1,
      bevelThickness:.015,bevelSize:.031}),colors[variant],0,-.054,0,-Math.PI/2);
  });
  const {position:p,color:c}=geo.attributes;
  for(let i=0;i<p.count;i++) {
    const x=p.getX(i),z=p.getZ(i),h=p.getY(i);
    const wear=Math.sin(27*x+variant)*Math.cos(19*z-variant);
    p.setY(i,h+.009*wear+.014*z+.011*x);
    const f=(h<0?.48:h<.024?.74:1)+.088*wear;
    c.setXYZ(i,c.getX(i)*f,c.getY(i)*f,c.getZ(i)*f);
  }
  geo.computeVertexNormals();
  return geo;
}

function leaf(part,solid) {
  return part((box,place)=>{
    const metal=0x493b2a, aged=0x6a4630;
    const palette=solid ? [0x88613f,0x745135,0x765035,0x946940] :
      [0xb39a62,0xb3a368,0x897a4d,0x928447];
    const n=solid?7:10;
    for(let i=0;i<n;i++) {
      const u=.105+(i+.5)*.895/n;
      const top=(solid?.94:.875)+Math.cos(i*8.37)*(solid?.006:.058);
      if (solid) box(.895/n-.007,top-.073,.048,palette[i%4],u,(top+.073)*.5,0);
      else place(new THREE.CylinderGeometry(.024,.029,top-.069,7),palette[i%4],u,(top+.069)*.5,0,0,0,.019*Math.cos(i*5.8));
    }
    if(!solid)for(let i=0;i<5;i++) {
      box(.89,.015,.014,0xab8455,.553,.345+i*.077,i%2?.028:-.028);
    }
    for(const y of [.239,.74]){
      box(.98,.068,.058,aged,.508,y,.046);
      box(.99,.057,.033,aged,.502,y,-.039);
      place(new THREE.TorusGeometry(.071,.013,5,13),metal,0,y,0,Math.PI/2);
      for (const z of [-.061,.084]){
        box(.202,.037,.012,metal,.103,y,z);
        for(const u of [.105,.182,.912])place(new THREE.CylinderGeometry(.013,.014,.019,7),0xb79655,u,y,z,Math.PI*.5);
      }
    }
    const angle=Math.atan2(.436,.786);
    box(.893,.044,.035,aged,.547,.49,.048,0,0,angle);
    if (solid) {
      box(.754,.041,.025,metal,.588,.597,.034);
      box(.082,.109,.021,metal,.879,.596,.054);
      place(new THREE.TorusGeometry(.049,.009,5,13),0xb28347,.879,.548,.079);
    } else {
      for(const x of [.156,.948])for(const y of [.24,.737]){
        for(let k=0;k<3;k++)place(new THREE.TorusGeometry(.036,.006,4,8),0x534029,x+(k-1)*.012,y,.046,0,Math.PI/2);
      }
    }
  });
}

export function createEntrances(part, recipes) {
  function batch(name,geometry){
    const record={name,geometry,matrices:[]};
    recipes.push(record);
    return record;
  }
  const planks=batch('gate-planks',leaf(part,true));
  const cane=batch('gate-wattle',leaf(part,false));
  const slabs=[0,1,2].map(i=>batch('flagstone-'+i,flagstone(part,i)));
  return (place,d)=>{
    if(d.paving) for(const p of d.paving)place(slabs[p.variant],p.x,p.y,p.z,p.yaw,p.width,1,p.depth);
    if(d.gate?.leaves) for(const leaf of d.gate.leaves){
      const {x,y,z,angle,width,h}=leaf;
      place(d.gate.solid?planks:cane,x,y,z,angle,width,h,1);
    }
  };
}
