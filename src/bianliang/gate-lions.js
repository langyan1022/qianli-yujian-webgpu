import * as T from 'three/webgpu';
import {carvedLimestone} from '../tsl/carved-limestone.js';
import {SIDE_STREET_Y} from './bridge-profile.js';
import {joinery,signs,STONE,PI} from '../world/landmark-joinery.js';
import {mountSongSculptedStatue} from '../song-statue-assets.js';
import {carving} from './stone-chisel.js';

// A chamfered rectangular section. Draw the three courses separately so
// the underside of the drip and the weather face catch different light.
function course(m,tint,rings){
  const faces=[];
  let prev;
  for(const [y,w,c=.063] of rings){
    const d=w+.171;
    const ring=[[-w+c,y,d],[w-c,y,d],[w,y,d-c],[w,y,-d+c],
      [w-c,y,-d],[-w+c,y,-d],[-w,y,-d+c],[-w,y,d-c]];
    for(let i=0;i<8;i++){
      const j=(i+1)%8;
      if(prev)faces.push(...prev[i],...prev[j],...ring[i],...ring[i],...prev[j],...ring[j]);
      else faces.push(...ring[j],...ring[i],0,y,0);
    }
    prev=ring;
  }
  for(let i=0;i<8;i++)faces.push(...prev[i],...prev[(i+1)%8],0,prev[i][1],0);
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(faces,3));
  g.computeVertexNormals();
  m.surface(g,tint,false,1,STONE);
}

function lotusSeat(detail){
  const m=joinery(true);
  const petal=new T.SphereGeometry(1,10,6);
  course(m,0x817969,[[-.168,1.241],[.104,1.241],[.148,1.191],[.172,1.191],
    [.192,1.153],[.236,1.153],[.251,1.134],[.378,1.018],[.405,1.003]]);
  course(m,0x938979,[[.402,.966],[.435,1.026],[.465,1.026],
    [.492,.955],[.721,.955],[.751,1.027],[.794,1.027]]);
  course(m,0xa9a18d,[[.791,1.011],[.837,1.048],[.923,1.124],
    [.964,1.176],[.987,1.164],[1.011,1.195],[1.109,1.195],[1.149,1.146]]);
  // Opposed rows of water lily petals. One carved cloud scroll in each
  // half-panel, turning in towards the blossom in the centre.
  if(detail)for(let i=0;i<4;i++){
    m.frame(0,0,0,i*PI/2);
    const side=i%2,extra=side?0:.171;
    const n=side?5:4;
    const f=.955+extra;
    for(const sign of signs){
      const x=sign*(.851+side*.171);
      m.box(0xa09580,x,.604,f,.123,.268,.077,STONE);
      m.box(0x837663,x,.604,f+.046,.075,.197,.029,STONE);
      const motif=carving(m,sign*(.393+side*.066),.603,f-.004,.404,sign);
      motif.cloud(0,.061,.354);
    }
    const {pebble}=carving(m,0,0,f,.999);
    for(let k=0;k<8;k++){
      const a=k*PI/4;
      pebble(.072*Math.sin(a),.606+.072*Math.cos(a),.011,.029,.055,.025,0xb1a58b,-a);
    }
    pebble(0,.606,.026,.043,.043,.028,0xa79982);
    for(let k=-n;k<=n;k++){
      const x=k*(.942+side*.166)/n;
      for(const sign of signs){
        const up=sign===1;
        const y=up ? .889:.311;
        const z=(up ? 1.087:1.075)+extra;
        // These rows lean with the rake of each course. Coordinates
        // are already in the frame of the seat, not the inset panel.
        const pitch=up ? .716:-.716;
        for(const h of signs)m.part(petal,0xa79a84,x+h*.039,y,z,.056,.108,.043,pitch,0,h*sign*.51,STONE);
        m.part(petal,0xb4a68f,x,y,z+.022,.047,.092,.033,pitch,0,0,STONE);
      }
    }
  }
  const result=m.finish();
  result.name='xuande-carved-lotus-seat';
  return result;
}

export function gateLions(root,colliders){
  const base=lotusSeat(true),far=lotusSeat(false),mat=carvedLimestone();
  for(const s of signs){
    const x=s*20,z=172,y=SIDE_STREET_Y-.015;
    const entry=new T.Group();
    entry.name='xuande-stone-lion';
    entry.position.set(x,y,z);
    const plinth=new T.LOD();
    plinth.userData.noConsolidate=true;
    for(const geometry of [base,far]){
      const mesh=new T.Mesh(geometry,mat);
      mesh.castShadow=geometry===base;
      mesh.receiveShadow=true;
      plinth.addLevel(mesh,geometry===base?0:43,.11);
    }
    entry.add(plinth);
    root.add(entry);
    // The plinth must block the player even before the Draco decode.
    colliders.push({type:'box',tag:'xuande-lion',min:[x-1.217,y-.14,z-1.393],max:[x+1.217,y+1.151,z+1.393]},
      {type:'box',tag:'xuande-lion',min:[x-.77,y+1.149,z-1.063],max:[x+.77,y+3.49,z+1.063]});
    mountSongSculptedStatue(entry,{key:s<0?'gate-lion-curl':'gate-lion-flow',
      pos:[0,1.132,0],rotY:-s*.146,targetHeight:2.374,castShadow:true});
  }
}
