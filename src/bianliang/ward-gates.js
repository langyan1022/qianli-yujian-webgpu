import { batch } from '../world/roof-carpentry.js';

const edge=1.812,back=-.154,front=.862,thickness=.104;
const lift=x=>.136*(x/edge)**4;

// All the sloping bands, soffit and end boards follow the same lifted
// chine. The tile ends seat against the fascia and cover the board ends.
export function gateCanopy(rise){
  const roof=batch(),fascia=batch(),n=24;
  const pos=(j,t,h)=>{
    const x=(2*j/n-1)*edge;
    return [x,.264+rise*(1-t)+lift(x)+h,back+(front-back)*t];
  };
  roof.strip(1,n,(i,j)=>pos(j,i,0),true);
  fascia.strip(1,n,(i,j)=>pos(j,i,-thickness));
  for(const side of [0,1]){
    fascia.strip(1,n,(i,j)=>pos(j,side,(i-1)*thickness),!side);
    fascia.strip(1,1,(i,j)=>pos(n*side,j,(i-1)*thickness),Boolean(side));
  }
  // Close the spandrels above the brackets. Leave the last 20 cm of
  // overhang exposed, with the outer ends lapped under the soffit.
  function web(x,z,i){
    return [x,i?.177+rise*(front-z)/(front-back)+lift(x):.141,z];
  }
  for(const s of [-1,1]){
    fascia.strip(1,1,(i,j)=>web(1.51*s,.015+j*.632,i),s>0);
  }
  fascia.strip(1,16,(i,j)=>web(1.51*(j/8-1),.647,i));
  const rake=Math.atan2(rise,front-back);
  const tiles=[];
  for(let i=-10;i<=10;i++){
    const x=i*.172;
    const y=.264+lift(x)+.022;
    tiles.push({x,y:y+rise*.5,z:(front+back)*.5,angle:Math.PI*.5+rake,
      length:Math.hypot(front-back,rise)+.076,tipZ:front+.034,tipY:y-.026});
  }
  return {roof:roof.finish(),fascia:fascia.finish(),tiles};
}

// Continuous field of rounded cover tiles on the long boundary walls.
// The outer faces turn down at the lip instead of exposing the hollow.
export function wallCopings(width){
  const b=batch(),n=Math.ceil(width/.212);
  const points=[[-.104,0],[-.049,.024],[0,.053],[.049,.024],[.104,0]];
  const pos=(i,j,f)=>{
    const [x,h]=points[j];
    return [(i+.5)*width/n-width*.5+x*width/(.208*n),.096+h-.081*f,-.227+.535*f];
  };
  for(let i=0;i<n;i++){
    b.strip(1,4,(row,j)=>pos(i,j,row),true);
    b.strip(1,4,(row,j)=>{
      const p=pos(i,j,1);
      if(!row)p[1]=-.069;
      return p;
    });
  }
  return b.finish();
}
