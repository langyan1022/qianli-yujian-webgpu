import {distantDetails,skyline} from './distance-detail.js';
import {registerWalkablePlatform} from '../walkable-surfaces.js';
import {half} from '../world/landmark-joinery.js';
import {courtGate,crossGate} from './court-gates.js';
import {wallLine} from './court-walls.js';
import {coveredWalk} from './covered-walk.js';
import {imperialKitchen} from './imperial-kitchen.js';
import {pavementTop} from './creek-crossings.js';

// These doors tie into the game's two audience axes. The Jinshui runs at
// x=-214. Keep BOTH towpaths and the six existing stone bridges accessible.
export function innerCourts(kit,ground){
  const court=ground+.11;
  const across=(at,lo,hi,gaps,pale,open)=>wallLine(kit,court,false,at,lo,hi,gaps,pale,open);
  const along=(at,lo,hi,gaps,pale,open)=>wallLine(kit,court,true,at,lo,hi,gaps,pale,open);
  const walk=(x,lo,hi,lanes,reverse=false,quiet=false)=>
    coveredWalk(kit,court,true,x,lo,hi,{lanes,reverse,quiet});
  function gate(x,z,label,large=false,yaw=0){
    const spec=crossGate(x,z,label,large,yaw);
    const y=ground+pavementTop(x,z);
    const entry=kit.landmark(x,y,z,yaw,spec.w*.5+3,'palace-cross-gate',d=>courtGate(spec,d));
    skyline(entry.geometry,342,()=>courtGate({...spec},distantDetails,false).geometry);
    registerWalkablePlatform(entry,{width:spec.gap+.571,depth:spec.d+1.013,
      topY:.071,baseY:-.367,exact:true});
    return [yaw?z:x,spec.w*.5-.127];
  }

  // Gate courts and paired streets along the transverse imperial avenue.
  // The north and south pairs end short of the service lanes at +/-94.
  for(const z of [-108.51,-70.49]){
    const inner=z<-90;
    const a=inner?-268:-262,c=inner?-16:0;
    across(z,-316,-228,[gate(a,z),[-299,2.561],[-239,2.561]],true,true);
    across(z,-197,-102,[gate(-150,z,undefined,true),[-185,3.241],[-113,3.241]]);
    across(z,-77.146,77.146,[gate(c,z,inner?'宣祐門':undefined,true),
      [-61,3.762],[60,3.762],...(inner?[[27,3.54]]:[])]);
    across(z,103,208,[gate(158,z),[119,3.891],[192,2.91]],true,true);
  }
  for(const s of [-1,1]){
    const x=103*s;
    along(x,-108.083,-70.974,[gate(x,-90,s===1?'左嘉肅門':'右嘉肅門',true,s*half)]);
    along(x,-69.911,83,[gate(x,3.48,s===1?'左長慶門':'右長慶門',false,s*half),
      [-42,3.437],[42.5,4.191],[70,4.116]],false,true);
  }

  // Outer offices. Leave the old bell and drum galleries in the central
  // court intact and continue the western screen up to Wende's side gate.
  walk(-314,-66.3,88.4,[-18,18,58],true);
  walk(-229,-64.8,87.1,[-18,19,58],false,true);
  walk(-196,-65,68.812,[-18,19,58],true);
  walk(204,-66.2,88.1,[-18,22,58]);
  coveredWalk(kit,court,false,72,-196,-174.63,{reverse:true,lanes:[-185.51]});
  coveredWalk(kit,court,false,72,-125.37,-103,{reverse:true,lanes:[-114.36]});
  across(92,-316,-227,[gate(-262,92),[-302,3.314],[-230,4.04]],true,true);
  across(92,106,208,[gate(158,92),[118,3.812],[193,3.64]],true,true);

  // The inner west courts are split by the book galleries. West of the
  // canal there is no imperial road, just a succession of smaller gates.
  walk(-314,-363.48,-112.11,[-310,-273,-200,-162,-120],true,true);
  along(-228,-366.55,-108.931,[[-310,7.738],[-226,4.381],[-162,7.8],[-120,4.904]],true,true);
  across(-196,-311.57,-228.45,[gate(-268,-196),[-298,3.36],[-235,3.353]],false,true);
  across(-289,-311.57,-228.45,[gate(-268,-289),[-298,3.36],[-235,3.353]],true,true);
  across(-367,-316,-228.45,[[-268,5.107],[-298,3.36],[-235,3.353]],true,true);

  // A covered way looks over the bank of the canal. The opposite return
  // screens the sleeping quarters from the through lane for attendants.
  walk(-196,-364.41,-112.328,[-310,-280,-204,-162,-120],true);
  along(-102.84,-368.1,-109.073,[[-352,3.75],[-284,4.331],[-204,4.331],[-120,4.54]],false,true);
  across(-199.55,-193.25,-103.34,[gate(-150,-199.55),[-185,4.198],[-112,4.196]]);
  across(-286.55,-193.25,-103.34,[gate(-150,-286.55),[-185,4.198],[-112,4.196]],true,true);
  across(-368.58,-197.62,-102.84,[[-150,6.449],[-185,4.198],[-112,4.196]],true,true);

  // The guard patrols walk straight through these openings. Short wings
  // stagger the views between halls without shutting off the side courts.
  walk(-83.21,-366.11,-112.61,[-344,-278,-204,-120],true);
  walk(83.21,-385.13,-112.61,[-344,-278,-204,-120]);
  across(-195.64,-80.336,80.323,[[-65,4.354],[-16,4.616],gate(24,-195.64),[66,4.354]],false,true);
  across(-272.432,-80.336,80.323,[[-65,5.438],[-16,4.116],[24,6.47],[66,4.354]],true,true);
  along(-23.21,-336.25,-207.154,[[-274,5.697],[-234,4.21]],true,true);
  coveredWalk(kit,court,false,-341.351,-10.29,60.818,{lanes:[24,46],quiet:true});

  // The service yard at the east is open onto the diagonal approach
  // to the water clock. Meals enter from the west side of this yard.
  imperialKitchen(kit,court);
  walk(204,-375.652,-112.46,[-343,-275,-198,-151,-120],false,true);
  across(-193.324,104,201.56,[[118,4.28],gate(158,-193.324),[192,3.644]],true,true);
  across(-266.263,104,201.56,[[118,4.28],[158,6.64],[192,3.644]],true,true);
  along(103.8,-329.62,-109.211,[[-312,6.84],[-265,6.12],[-204,6.814],
    [-151,8.79],[-120,4.341]],true,true);
}
