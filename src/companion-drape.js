import {BufferAttribute,MathUtils} from 'three/webgpu';

const {sin,cos,tanh}=Math;
const {smoothstep}=MathUtils;

// These panels are bound to the pelvis, so the standing and seated
// morphs alone would send the train through the bed mid-turn. Decompose
// the bend into two rotations about the hip and knee. A final shape lets
// the free fabric fall either side of the arm when carried. All six are
// evaluated on the GPU without rewriting vertices every frame.
export function fitRecliningHem(mesh){
  const {geometry:g,skeleton}=mesh;
  const positions=g.morphAttributes.position;
  if(!positions||!g.morphTargetsRelative||mesh.morphTargetDictionary?.seated===undefined)return;
  const {position:p,skinIndex,skinWeight}=g.attributes;
  const hip=skeleton.bones.findIndex(b=>b.name==='pelvis');
  if(hip<0)return;
  const centre=skeleton.bones[hip].position.y;
  const length=.474;
  const deltas=Array.from({length:6},()=>new Float32Array(p.count*3));
  const [press,thigh,curl,shin,bend,hang]=deltas;
  let count=0;
  for(let i=0;i<p.count;i++){
    const y=p.getY(i)-centre,z=p.getZ(i);
    if(y>.044||skinIndex.getX(i)!==hip)continue;
    const weight=smoothstep(skinWeight.getX(i),.34,.928)*(1-smoothstep(y,-.062,.044));
    if(!weight)continue;
    const fold=smoothstep(-y,length-.102,length+.102);
    // Round the back of the train against the mattress, keeping the
    // layers in their original order and a little fullness over the knees.
    const width=z>.061?.061+.043*tanh((z-.061)/.054):z;
    const a=Math.max(-length,y),b=y-a;
    const u=width*(1-fold),v=width*fold;
    const j=3*i+1;
    press[j+1]=(width-z)*weight;
    thigh[j]=a*weight;thigh[j+1]=u*weight;
    curl[j]=-u*weight;curl[j+1]=a*weight;
    shin[j]=b*weight;shin[j+1]=v*weight;
    bend[j]=-v*weight;bend[j+1]=b*weight;
    const x=p.getX(i);
    const side=smoothstep(Math.abs(x),.109,.218);
    const free=smoothstep(-y,0,.189)*(1-smoothstep(-y,.403,.75));
    const edge=smoothstep(-y,.067,.291)*(1-smoothstep(-y,.598,.826));
    const knee=smoothstep(-y,.238,.414)*(1-smoothstep(-y,.51,.699));
    const round=1-smoothstep(z,-.103,.003);
    // Extra cloth over the kneecaps; the outer seam hangs below
    // the forearm while the lining nearest the legs stays supported.
    hang[j-1]=Math.sign(x)*(.036*side+.017*knee*round)*edge*weight;
    hang[j]=(.041*knee*round-free*(.089*side+.045*smoothstep(z,.082,.202)))*weight;
    hang[j+1]=-.037*knee*round*weight;
    count++;
  }
  if(!count)return;
  const start=positions.length;
  for(const array of deltas){
    const key='bedFold'+positions.length;
    const attr=new BufferAttribute(array,3);
    attr.name=key;
    mesh.morphTargetDictionary[key]=positions.length;
    mesh.morphTargetInfluences.push(0);
    positions.push(attr);
  }
  return (weight,a,b,carry=0)=>{
    const values=mesh.morphTargetInfluences;
    values[start]=weight;
    values[start+1]=cos(a)-1;
    values[start+2]=sin(a);
    values[start+3]=cos(b)-1;
    values[start+4]=sin(b);
    values[start+5]=carry;
  };
}
