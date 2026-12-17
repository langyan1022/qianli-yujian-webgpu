import * as T from 'three/webgpu';
import {joinery,oak,ink,brass,half,signs,cedar,gum,CLOTH,METAL} from '../world/landmark-joinery.js';
import {beam,breast,warp,top,pedalSpacing,harness} from './loom-frame.js';
import {looms} from './dye-plan.js';

const {smoothstep}=T.MathUtils;
const spindle=new T.CylinderGeometry(1,1,1,12);
const boat=new T.LatheGeometry([[.001,-.093],[.012,-.064],[.016,-.041],[.016,.043],
  [.012,.064],[.001,.093]].map(([r,x])=>new T.Vector2(r,x)),10);
const string=new T.CylinderGeometry(1,1,1,4);
const grain=new T.MeshStandardMaterial({vertexColors:true,roughness:.728});
const silk=new T.MeshStandardMaterial({roughness:.572});
const up=new T.Vector3(0,1,0),end=new T.Vector3(),start=new T.Vector3();
const part=new T.Object3D(),tone=new T.Color();
const pins=[0xe3c591,0xdccba5,0xa83f28,0xd5ad6c,0x536968];

// One shuttle pass per beat. Close the shed only when the shuttle is
// already in its box. The reed moves in front of the crossing threads.
export function loomCycle(t,out={}){
  const beat=t/1.926,step=Math.floor(beat),f=beat-step;
  const side=step%2?-1:1;
  const shuttle=side*.427*(1-2*smoothstep(f,.133,.447));
  const beatUp=smoothstep(f,.568,.736)-smoothstep(f,.754,.904);
  const shed=side*(1-2*smoothstep(f,.829,.994));
  out.f=f;out.side=side;out.x=shuttle;out.shed=shed;
  out.reed=.692-.216*beatUp;out.beat=beatUp;
  out.left=.087-.048*shed;out.right=.087+.048*shed;
  return out;
}

function threadBank(root){
  const ends=56;
  const threads=new T.InstancedMesh(string,silk,ends*2+10);
  threads.name='silk-warp-and-heddle-cords';
  threads.boundingSphere=new T.Sphere(new T.Vector3(0,1,1),1.6);
  threads.instanceMatrix.setUsage(T.DynamicDrawUsage);
  root.add(threads);
  let count=0,first=true;
  function line(x,y,z,u,v,w,r,col){
    start.set(x,y,z);end.set(u,v,w);
    part.position.lerpVectors(start,end,.5);
    end.sub(start);
    part.scale.set(r,end.length(),r);
    part.quaternion.setFromUnitVectors(up,end.normalize());
    part.updateMatrix();
    if(first)threads.setColorAt(count,tone.setHex(col));
    threads.setMatrixAt(count++,part.matrix);
  }
  return state=>{
    count=0;
    for(let j=0;j<ends;j++){
      const i=j%2,s=i?-1:1,x=(j/(ends-1)-.5)*.618;
      const y=warp+s*state.shed*.164;
      const col=pins[j<4||j>=ends-4?2+j%3:j%2];
      line(x,warp,breast,x,y,harness[i],.00436,col);
      line(x,y,harness[i],x,warp,beam,.00436,col);
    }
    for(let i=0;i<2;i++){
      const a=i?-1:1,y=warp+a*state.shed*.164;
      for(const s of signs){
        line(s*.388,y+.281,harness[i],s*.388,top,harness[i],.006,0xe0bf7e);
        line(s*.306,y-.27,harness[i],a*pedalSpacing,i?state.right:state.left,harness[i],.005,0x956b45);
        if(!i)line(s*.341,1.056,state.reed,s*.341,top-.05,.773,.009,0x714327);
      }
    }
    first=false;
    threads.instanceMatrix.needsUpdate=true;
  };
}

function shuttle(m){
  m.part(boat,0xae672d,0,0,0,1,1,1,0,0,half);
  m.part(spindle,0xedd19a,0,.011,0,.009,.086,.009,0,0,half,CLOTH);
  for(const s of signs)m.box(brass,.052*s,.011,0,.01,.013,.012,METAL);
}

function reed(m){
  for(const s of signs){
    m.box(oak,0,s*.168,0,.763,.046,.041);
    m.box(ink,s*.345,0,0,.037,.332,.041);
    m.part(spindle,0xc0914e,s*.365,.143,0,.014,.176,.014,0,0,half);
  }
  for(let j=-27;j<=27;j++)m.box(0xb89968,j*.01123,0,0,.003,.294,.003);
}

function heddle(m){
  for(const s of signs){
    m.box(cedar,0,s*.277,0,1.081,.037,.039);
    m.box(gum,s*.521,0,0,.028,.579,.042);
  }
  for(let j=-13;j<=13;j++)m.box(0xd7bc86,j*.02268,0,0,.0032,.537,.004,CLOTH);
}

function footboard(m){
  m.box(oak,0,-.023,.731,.238,.046,.969);
  m.box(gum,0,-.033,.467,.259,.029,.431);
  for(const s of signs){
    m.box(ink,s*.063,-.047,.667,.052,.042,.124);
    m.box(0x49332a,0,-.001,.454+.135*s,.226,.008,.024);
  }
}

export function handLoom(parent,i){
  const root=new T.Group(),{u,v}=looms[i];
  root.name='loom-working-parts';
  root.position.set(u,0,v);parent.add(root);
  function piece(name,build){
    const m=joinery(true);
    build(m);
    const mesh=new T.Mesh(m.finish(),grain);
    mesh.name=name;mesh.receiveShadow=true;
    root.add(mesh);
    return mesh;
  }
  const warpStrings=threadBank(root);
  const shafts=signs.map(()=>piece('heddle',heddle));
  const pedals=signs.map(()=>piece('loom-treadle',footboard));
  const batten=piece('suspended-reed',reed);
  const bobbin=piece('shuttle',shuttle);
  const state={};
  function set(t){
    loomCycle(t,state);
    bobbin.position.set(state.x,warp,.599);
    batten.position.set(0,warp,state.reed);
    for(let j=0;j<2;j++){
      shafts[j].position.set(0,warp+(j?-1:1)*state.shed*.164,harness[j]);
      pedals[j].position.set(j?-pedalSpacing:pedalSpacing,j?state.right:state.left,0);
    }
    warpStrings(state);
    return state;
  }
  set(0);
  return {root,set,state};
}
