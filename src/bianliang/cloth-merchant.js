import * as T from 'three/webgpu';
import {pose} from '../world/citizen-pose.js';
import {hold} from '../world/hand-prop.js';
import {fabricUV} from './dye-pattern.js';

const {sin,cos,PI}=Math;
const {smoothstep}=T.MathUtils;
const pinch=[new T.Vector3(.019,.107,-.046),new T.Vector3(-.019,.107,-.046)];
const bolts=[
  '靛青地的团花，迎着光看，外头还有一圈小花。',
  '这匹是茜红。给小娘子裁件褙子，留一圈回纹做缘边，正好。',
  '这块鹅黄素净。细看才瞧得见菱格。',
  '这匹青碧，铺开了好看。你瞧这团花，可像池里的莲蓬？',
  '浅绯这匹，近看有花，远看又像素绢。',
  '瞧这紫棠色，边上有两道回纹。再描几笔金，便可做扇面。',
];
const rows=17,cols=24;

export function swatch(p,atlas,initial){
  const g=new T.BufferGeometry();
  const n=(cols+1)*(rows+1),indices=[];
  g.setAttribute('position',new T.BufferAttribute(new Float32Array(3*n),3).setUsage(T.DynamicDrawUsage));
  g.setAttribute('color',new T.BufferAttribute(new Float32Array(3*n).fill(1),3));
  const uv=new T.BufferAttribute(new Float32Array(2*n),2);
  g.setAttribute('uv',uv);
  g.boundingSphere=new T.Sphere(new T.Vector3(0,1.134,.481),.814);
  for(let j=0;j<rows;j++)for(let k=0;k<cols;k++){
    const i=j*(cols+1)+k;
    indices.push(i,i+cols+1,i+1,i+1,i+cols+1,i+cols+2);
  }
  g.setIndex(indices);
  const sample=new T.Mesh(g,atlas);
  sample.name='dyer-hand-sample';sample.receiveShadow=true;
  p.actor.add(sample);
  const state=p.selling={sample,show:-Infinity,dye:initial};
  function show(dye){
    state.dye=dye;
    const a=[];
    for(let j=0;j<=rows;j++)for(let k=0;k<=cols;k++)fabricUV(a,dye,k/cols,.419+.581*j/rows);
    uv.array.set(a);
    uv.needsUpdate=true;
  }
  show(initial);
  p.offer=clock=>{
    show((state.dye+1)%bolts.length);
    state.show=clock;
    return bolts[state.dye];
  };
}

// The two upper corners follow the pinches. As the merchant lowers the
// fabric, the surplus collects on top of the counter rather than passing
// through it. Raising it displays the entire band to a customer.
export function displaySilk(p,t){
  const {sample,show}=p.selling;
  const elapsed=t-show;
  const guest=elapsed>=0&&elapsed<5?smoothstep(elapsed,0,.611)-smoothstep(elapsed,3.19,4.31):0;
  const beat=t*1.362+p.i*3.124;
  const high=Math.max(guest,.473+.437*sin(beat));
  const spread=.173+.094*high;
  const lift=1.06+.398*high;
  const reach=.456+.036*cos(beat*.681);
  const tilt=.029*sin(beat*1.53),turn=.096*cos(beat);
  pose(p,t,0,0,.173-.128*high,turn,.352-.281*high,.4,spread,lift,reach);
  for(let k=0;k<2;k++){
    const s=k?-1:1;
    hold(p,k,s*spread,lift+s*tilt,reach,-s,0,0,null,-.29,-.799,pinch[k]);
  }
  const g=sample.geometry,pos=g.attributes.position;
  for(let j=0;j<=rows;j++){
    const r=j/rows;
    for(let k=0;k<=cols;k++){
      const x=k*2/cols-1,corner=1-x*x;
      const depth=.504*r;
      const fold=sin(x*9.18+beat*.34+r*1.87)*(.031-.013*high);
      const y=lift+x*tilt-corner*(.081-.049*high)-depth;
      const z=reach+fold*(corner+.258*r)+Math.max(.916-y,0)+r*.073;
      pos.setXYZ(j*(cols+1)+k,x*(spread+(.279-spread)*r),Math.max(.913+.007*sin(r*PI*2),y),z);
    }
  }
  pos.needsUpdate=true;
  g.computeVertexNormals();
}
