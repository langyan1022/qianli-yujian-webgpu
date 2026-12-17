import { Vector3 } from 'three/webgpu';
import { frame } from './joinery.js';

const hemp=[.331,.236,.139];
const pitch=[.111,.064,.039];

export const pierHeight=1.143;
export const berthLines=[
  {pin:[1.168,1.035,-5.164], bollard:[20.345,1.55,67.499], sag:.278},
  {pin:[1.126,1.094,5.364], bollard:[20.345,1.565,76.156], sag:.455},
];
export const plankLanding={ x:18.762, end:20.607, z:68.814, h:1.015, w:1.047 };

export function deckPins(f) {
  for(const {pin:[x,h,z]} of berthLines){
    f.cylinder(pitch,x,h-.143,z,.099,.658);
    f.cylinder(f.BRZ,x,h+.407,z,.114,.079,f.K.BRZ);
    for(let i=0;i<4;i++)f.cylinder(hemp,x,h+.184+.05*i,z,.112,.046);
    f.post(x,z,h-.116,h+.469,.116);
  }
}

export function pierLinePoints(pose,{pin:[x,h,z],bollard,sag}) {
  const c=Math.cos(pose.yaw),s=Math.sin(pose.yaw);
  const a=new Vector3(pose.x+c*x+s*z,pose.y+h+.286,pose.z+c*z-s*x);
  const b=new Vector3(...bollard);
  return Array.from({length:15},(_,i)=>{
    const t=i/14;
    const p=a.clone().lerp(b,t);
    p.y-=4*t*(1-t)*sag;
    return p;
  });
}

// Only the last few hundred timber vertices flex. The anchor at the head of
// each line moves with the hull. The far end stays tied to the static wharf.
export function rigBarge(kit,pose) {
  const f=frame(kit,'berthLines',0,0,0);
  const {tb,plank,tie,paint,sweep,ngon}=f;
  const start=tb.n,weights=[];
  function section(x0,x1,draw) {
    const first=tb.n;
    draw();
    for(let i=first;i<tb.n;i++)
      weights.push(Math.max(0,Math.min(1,(tb.P[3*i]-x0)/(x1-x0))));
  }
  for(const line of berthLines) {
    const points=pierLinePoints(pose,line);
    section(points[0].x+.09,line.bollard[0]-.147,()=>{
      paint(hemp,f.K.BARE);
      sweep(tb,points,ngon(.038,8),{round:1});
    });
  }
  const {x,end,z,h,w}=plankLanding;
  const y=a=>h+(pierHeight-h)*(a-x)/(end-x);
  section(x+.159,end-.251,()=>{
    for(let i=-2;i<=2;i++){
      const u=z+i*w/5;
      tie(i%2?f.BARE:[.292,.169,.081],[x,h+.069,u],[end,pierHeight+.069,u],.118,w/5-.008);
    }
    for(let i=1;i<=6;i++){
      const a=x+(end-x)*i/7;
      plank(pitch,a,y(a)+.15,z,.059,.042,w-.067);
      for(const s of [-1,1])f.cylinder(f.BRZ,a,y(a)+.165,z+s*.428,.014,.017,f.K.BRZ,7);
    }
  });
  const rampColliders=[];
  for(let i=0;i<3;i++){
    const a=x+(end-x)*(i+.5)/3;
    f.solid(a,y(a)+.051,z,(end-x)/3,.218,w);
    const c=f.colliders.at(-1);
    rampColliders.push({c,y:c.ly,x:a,weight:(i+.5)/3});
  }
  return (attribute,index)=>bindLines(attribute,start-index,pose,weights,rampColliders);
}

export function bindLines(attribute,first,pose,weights,rampColliders) {
  const from=first*3,count=weights.length*3;
  const rest=attribute.array.slice(from,from+count);
  return (heave,roll)=>{
    const sin=Math.sin(roll),cos=Math.cos(roll);
    for(let i=0,j=0;i<weights.length;i++,j+=3){
      // Express the fixed end in the rolling hull's local coordinates.
      const dx=rest[j]-pose.x,dy=rest[j+1]-pose.y-heave,w=weights[i];
      attribute.array[from+j]=rest[j]+w*((cos-1)*dx+sin*dy);
      attribute.array[from+j+1]=rest[j+1]+w*((cos-1)*dy-sin*dx-heave);
    }
    attribute.clearUpdateRanges();
    attribute.addUpdateRange(from,count);
    attribute.needsUpdate=true;
    for(const {c,y,x,weight} of rampColliders)
      c.ly=y+(1-weight)*(heave+(x-pose.x)*sin);
  };
}
