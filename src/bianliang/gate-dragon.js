import * as T from 'three/webgpu';
import {PI,METAL} from '../world/landmark-joinery.js';

const {sin,cos}=Math;
const ash=0xa99f83,pale=0xc4b390,dusk=0x786e5b,tan=0x938568,light=0xb3a687;

// The west tablet faces the centre of the five openings. Draw the
// furthest legs behind the trunk and bring the two front paws forward.
export function cloudDragon({line,tuft,pebble,curl,eye,cloud,detail}){
  cloud(-4.485,1.085,.773,-1);
  cloud(-.051,1.529,1.069);
  cloud(3.834,-1.557,1.029,-1);
  cloud(-2.663,-1.461,.722);
  function leg(path,dx,z){
    const [x,y]=path.at(-1);
    line(path,t=>.154*(1-.467*t),z,light,.105);
    tuft(path.map(([u,v])=>[u+.035*dx,v-.044]),.036,z+.092,pale);
    pebble(x,y,z+.036,.169,.124,.121,ash);
    for(let j=-1;j<=1;j++){
      const u=x+(.366-.104*j*j)*dx,v=y+.197*j;
      line([[x,y],[u-.127*dx,v+.077],[u,v]],t=>.085-.037*t,z+.043,ash,.081);
      line([[u,v],[u+.131*dx,v-.08],[u+.171*dx,v-.213]],t=>.056*(1.017-t),z+.07,pale);
    }
    tuft([[x-.054*dx,y+.017],[x-.247*dx,y-.068],[x-.229*dx,y-.226]],.055,z+.072,pale);
  }
  leg([[-2.642,.648],[-2.91,.237],[-3.486,.71],[-4.138,.552],[-4.38,.227]],-1,.022);
  leg([[1.344,.387],[1.708,-.093],[2.317,-.041],[2.974,-.354],[3.571,-.253]],1,.03);

  const back=[[-5.081,-1.473],[-3.85,-.34],[-2.579,.941],[-1.601,.6],
    [-.884,-.925],[.094,-1.214],[1.266,.292],[1.739,1.062],[2.411,.82]];
  const spine=new T.CatmullRomCurve3(back.map(([x,y])=>new T.Vector3(x,y,0)));
  const radius=t=>.058+.283*sin(PI*t*.872)**.631+.073*t;
  function point(t,r){
    const p=spine.getPoint(t),v=spine.getTangent(t);
    return [p.x-v.y*r,p.y+v.x*r];
  }
  for(let j=1;j<34;j++){
    const t=j/35,w=radius(t);
    tuft([point(t+.014,w*.761),point(t-.002,w+.089),
      point(t-.019,w+.212),point(t-.023,w+.316)],.089,.016,ash);
  }
  line(back,radius,.048,0x978967,.208);
  // Seat the cut scales on the curved flank. A fixed engraving depth
  // disappears through the crown of the body and sticks out at its edges.
  if(detail)for(let row=-1;row<=1;row++){
    for(let j=0;j<35;j++){
      const t=.046+.0255*j+.0125*row*row;
      const arc=[[.005,-.278],[-.004,-.143],[-.007,0],[-.004,.143],[.005,.278]].map(([dt,q])=>{
        const f=q+row*.439;
        return [...point(t+dt,radius(t+dt)*f),.208*Math.sqrt(1-f*f)];
      });
      line(arc,.019,.035,0xbaa777,.034);
    }
  }
  for(const k of [-1,1]){
    line(Array.from({length:64},(_,i)=>{const t=i/63;return point(t,k*.756*radius(t));}),
      .033,.172,pale,.038);
  }
  leg([[-1.562,.511],[-2.151,.188],[-2.45,-.352],[-2.97,-.422],[-3.468,-.881]],-1,.215);
  leg([[1.386,.252],[1.914,-.245],[1.331,-.93],[1.707,-1.562],[2.181,-1.541]],1,.227);
  for(let i=0;i<5;i++){
    const t=i/4;
    tuft([[-4.164,-.491],[-4.551,-.717-t*.584],[-5.185,-.891-t*.642],
      [-5.583+.326*t,-.475-t*1.533]],.13-.036*t,.093+t*.051,light);
  }

  // Swept mane, branching antlers, brows, muzzle, jaw and whiskers.
  for(const j of [-1,1]){
    const x=2.645+.299*j,y=1.312+.091*j;
    line([[x,y-.39],[x-.214,y+.236],[x-.766,y+.568],[x-1.209,y+.604],[x-1.455,y+.865]],
      t=>.108*(1.064-t),.114+.053*j,pale,.076);
    tuft([[x-.549,y+.464],[x-.588,y+.729],[x-.848,y+.939]],.063,.17,light);
    tuft([[x-.905,y+.579],[x-1.157,y+.85],[x-1.512,y+.835]],.048,.15,light);
  }
  for(let i=0;i<=7;i++){
    const a=i*.153;
    tuft([[2.998,.771],[2.399,1.392-a*.846],[2.03,1.45-a*1.073],
      [1.648-.126*cos(9*a),1.466-a*1.407]],.116,.179+a*.096,i%2?ash:pale,.101);
  }
  pebble(2.871,.802,.247,.663,.496,.219,ash,.193);
  pebble(3.295,.647,.263,.679,.24,.155,tan,-.166);
  line([[2.85,.515],[3.273,.182],[3.81,.084],[4.017,.213]],t=>.132-.047*t,.309,ash,.097);
  line([[3.05,.643],[3.5,.617],[3.975,.523],[4.102,.659]],t=>.148-.031*t,.355,pale,.094);
  pebble(3.945,.681,.415,.126,.063,.056,dusk,.361);
  tuft([[3.647,.529],[3.69,.333],[3.616,.283]],.045,.37,pale);
  tuft([[3.149,.228],[3.366,.354],[3.884,.29]],.042,.325,pale);
  eye(3.084,.891,.459,.099);
  tuft([[2.43,1.14],[2.811,1.122],[3.114,1.095],[3.32,.876],[3.595,.881]],.082,.446,pale);
  curl(2.701,.682,.215,.461,-1);
  for(let i=0;i<3;i++){
    const t=i*.144;
    tuft([[3.191,.23],[3.036-t,.036],[2.981-t*1.51,-.329],[2.576-t,-.701+t]],.068,.286+t*.107,ash);
  }
  line([[3.735,.762],[3.952,1.072],[4.392,1.398],[4.466,1.885],[4.811,2.234]],
    t=>.044*(1.057-t),.395,light);
  line([[3.811,.498],[4.167,.066],[4.571,-.531],[5.176,-.772],[5.409,-.465]],
    t=>.036*(1.027-t),.368,pale);
  pebble(4.991,.667,.169,.293,.293,.18,0xc5a063,0,METAL);
  for(let i=0;i<7;i++){
    const a=i*PI*2/7;
    tuft([.336,.553,.822].map((r,j)=>[4.991+r*cos(a+.296*j),.667+r*sin(a+.296*j)]),.069,.058,pale);
  }
}
