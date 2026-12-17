import * as T from 'three/webgpu';
import {half,signs,ink,gum,cedar,brass,oak,STONE,CLOTH,METAL} from '../world/landmark-joinery.js';
import {pigments} from './dye-pattern.js';
import {looms} from './dye-plan.js';

const {PI}=Math;
const wheel=new T.CylinderGeometry(1,1,1,20);
const ring=new T.TorusGeometry(1,.138,6,24).rotateY(half);
export const loomSeat=.507,seatAdvance=.054,warp=.882;
export const harness=[.946,1.159],pedalSpacing=.138;
export const breast=.48,beam=1.844,top=1.876;

function stool(m){
  const {box}=m;
  box(0x764124,0,loomSeat-.041,-.047,1.414,.082,.459);
  for(const s of signs){
    for(const j of signs)box(cedar,s*.544,.222,-.047+.153*j,.091,.444,.097);
    box(gum,0,.36,-.047+.127*s,1.221,.088,.057);
  }
  m.solid(0,0,-.047,1.386,loomSeat,.461,'loom-bench');
}

function frame(m,dye){
  const {part,box,strut}=m;
  stool(m);
  m.solid(0,0,1.148,1.264,1.889,1.716,'hand-loom');
  for(const s of signs){
    const x=s*.599;
    box(cedar,x,.728,1.126,.105,.13,1.977);
    box(gum,x,.181,1.111,.107,.124,1.944);
    box(cedar,x,top-.039,1.111,.077,.111,1.044);
    for(const z of [.279,1.923]){
      box(0x807767,x,.053,z,.188,.104,.189,STONE);
      box(oak,x,.501,z,.103,.842,.111);
    }
    for(const z of [.773,1.406]){
      box(0x80431f,x,.974,z,.091,1.927,.094);
      if(!m.near)continue;
      box(ink,x,.749,z,.119,.151,.147);
      part(wheel,brass,x+s*.062,.75,z,.026,.026,.026,0,0,half,METAL);
    }
    strut([x,.202,1.821],[x,.643,1.417],.079,.071,oak);
    if(!m.near)continue;
    for(const z of [.348,beam]){
      box(gum,x,.824,z,.126,.107,.181);
      part(wheel,ink,x,.824,z,.049,.336,.049,0,0,half);
    }
    const x0=s*.749,y=.824,z=beam;
    part(ring,0xa77034,x0,y,z,.186,.186,.186);
    for(let i=0;i<4;i++)box(cedar,x0,y,z,.026,.371,.028,0,PI*i/4);
    part(wheel,brass,x0+s*.077,y+.173,z,.017,.19,.017,0,0,half,METAL);
    part(wheel,oak,s*.388,top,1.053,.112,.072,.112,0,0,half);
    part(ring,0xb58d46,s*.388,top,1.053,.113,.113,.113,0,0,0,METAL);
  }
  box(gum,0,top-.068,.773,1.323,.069,.093);
  part(wheel,ink,0,top,1.053,.039,1.379,.039,0,0,half);
  box(gum,0,.262,1.917,1.261,.092,.086);
  part(wheel,0xa16231,0,.824,.348,.044,1.398,.044,0,0,half);
  part(wheel,0xd1ae76,0,.824,beam,.052,1.394,.052,0,0,half);
  part(wheel,0xe1c08b,0,.824,beam,.062,.73,.062,0,0,half,CLOTH);
  part(wheel,pigments[dye],0,.824,.348,.061,.642,.061,0,0,half,CLOTH);
  box(pigments[dye],0,warp,.413,.629,.009,.139,CLOTH);
  for(const s of signs){
    box(0xcfa263,s*.292,warp+.004,.413,.018,.006,.139,CLOTH);
    // A narrow rest supports the shuttle. Leave room over the
    // recessed outer ledge for the weaver’s curled fingers.
    box(0x774825,s*.439,.806,.597,.245,.028,.144);
    box(oak,s*.324,.841,.599,.036,.048,.065);
    for(const x of [.534,.337])box(gum,s*x,.786,.597,.028,.061,.086);
  }
}

export function loomFrames(m){
  for(let i=0;i<looms.length;i++){
    const {u,v}=looms[i];
    m.frame(u,0,v);
    frame(m,i?1:0);
    m.reset();
  }
}
