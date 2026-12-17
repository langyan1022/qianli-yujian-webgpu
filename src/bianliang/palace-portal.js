import * as T from 'three/webgpu';
import {joinery,PI,signs,ink,brass,gum,jade,STONE,METAL,PAINT} from '../world/landmark-joinery.js';
import {structureMaterial} from '../tsl/structure-node.js';
import {palaceLeafGeometry} from './palace-leaf.js';
import {archStonework} from './gate-ashlar.js';
import {flightPanels} from './gate-relief.js';
import {portalLight} from './portal-light.js';

const {sin,cos,ceil}=Math;
const gold=0xcca063;

function tympanum(m,pair,base){
  const {leftPivot:left,rightPivot:right,leafW:r,lintelY,archTop}=pair;
  const x=(left.position.x+right.position.x)*.5,y=lintelY-base,z=left.position.z;
  const rise=archTop-lintelY;
  for(const side of signs){
    m.frame(x,y,z+side*.351,side===1?0:PI);
    m.box(ink,0,.062,.043,2*r+.062,.302,.228);
    m.box(0x822e20,0,.116,.147,2*r-.044,.187,.076,PAINT);
    m.box(brass,0,.194,.188,2*r-.061,.029,.038,METAL);
    const point=(a,t,d)=>[(r-.169)*t*cos(a),.203+(rise-.483)*t*sin(a),d];
    const n=ceil(r*1.291)*2;
    for(let j=1;j<n;j++){
      const a=j*PI/n;
      m.strut(point(a,.241,.048),point(a,.984,.048),.061,.094,gum);
    }
    for(const t of [.213,.317,.768,.981]){
      for(let j=0;j<n;j++){
        const w=t===.981?.149:.087;
        m.strut(point(PI*j/n,t,.086),point(PI*(j+1)/n,t,.086),w,.124,t===.317?brass:0x843720,t===.317?METAL:PAINT);
      }
    }
    for(const sign of signs){
      const u=sign*r*.567;
      m.box(jade,u,1.761,.106,.169,.214,.807,PAINT);
      m.light(u,1.142,.453,.247);
    }
  }
}

// A string course follows the battered wall above the arches and returns
// around the two end piers. Maintain distinct silhouettes at street level.
function bands(m,gate,y,throne){
  const {gateD:d,clearHalf:w}=gate,ends=throne?46.82:w+10;
  for(const s of signs){
    m.frame(0,0,s*d*.484,s===1?0:PI);
    m.box(0x4b4641,0,y+.711,-.171,2*w+1.28,.244,.69,STONE);
    m.box(0x867965,0,y+.851,-.071,2*w+1.455,.092,.573,STONE);
    m.box(jade,0,y+.965,-.083,2*w+1.672,.184,.724,PAINT);
    m.box(ink,0,y+1.087,-.137,2*w+1.876,.076,.859);
    if(m.near){
      m.box(gold,0,y+1.044,.312,2*w+1.611,.023,.066,METAL);
      const n=ceil((2*w+.277)/.619);
      for(let j=0;j<n;j++){
        const x=((j+.5)/n-.5)*(2*w+.49);
        m.box(0x744635,x,y+.764,.162,.24,.153,.296);
        m.box(0x6e8070,x,y+.671,.171,.163,.068,.177,PAINT);
      }
    }
    for(const k of signs){
      const len=ends-w;
      for(const [v,h,z,c] of [[-.296,1.446,.211,0x595346],[.506,.166,.249,0x968b76],
        [1.024,.887,.146,0x676257],[1.542,.159,.226,0x978870],[1.688,.135,.128,0x847b69]]){
        const n=m.near?ceil(len/1.78):1;
        for(let i=0;i<n;i++){
          m.box(c,k*(w+len*(i+.5)/n),v,z-.272,len/n-.009,h,.819,STONE);
        }
      }
    }
  }
  m.reset();
}

function shell(gate,base,near,feet,drop){
  const m=joinery(near);
  archStonework(m,gate.doorPairs,gate.gateD);
  bands(m,gate,gate.archClearTop-base,gate.id==='xuande');
  portalLight(m,gate.clearHalf,gate.gateD,-gate.inwardZSign,feet,drop);
  if(near)for(const pair of gate.doorPairs)tympanum(m,pair,base);
  const g=m.finish();
  g.name=near?'imperial-gate-stonework':'imperial-gate-outline';
  return g;
}

export function dressPalaceGates(root,gates,night,light,surface){
  const detailed=structureMaterial(night,true,true);
  const distant=structureMaterial(night,false);
  light?.light(detailed,{shade:.21,spill:1.841});
  light?.light(distant,{shade:.21,spill:1.841});
  const cache=new Map(),parts=[];
  function pair(parent,hi,lo){
    const mesh=new T.Mesh(lo,distant);
    mesh.name=hi.name;
    mesh.receiveShadow=true;
    parent.add(mesh);
    return {mesh,hi,lo};
  }
  for(const gate of gates){
    if(!gate.isPalace||gate.isWaterGate||!gate.doorPairs.length)continue;
    const base=gate.doorPairs[0].leftPivot.position.y-.08;
    const entry=new T.Group();
    entry.name='imperial-portal-'+gate.id;
    entry.position.set(gate.gx,base,gate.gz);
    entry.rotation.y=gate.alongX?0:PI/2;
    root.add(entry);
    const feet={},drop=Math.max(0,9.2-(gate.archClearTop-base));
    for(const s of signs){
      const u=s*(gate.clearHalf+1.8),v=-gate.inwardZSign*(gate.gateD*.5+3.2);
      const x=gate.gx+(gate.alongX?u:v),z=gate.gz+(gate.alongX?v:-u);
      feet[s]=(surface?.(x,z)??base)-base;
    }
    const objects=[pair(entry,shell(gate,base,true,feet,drop),shell(gate,base,false,feet,drop))];
    if(gate.id==='xuande')objects.push(pair(entry,flightPanels(true),flightPanels(false)));
    const lights=[];
    for(const s of signs){
      const half=gate.gateD*.5;
      lights.push({channel:1,x:s*(gate.clearHalf+1.8),y:feet[s]+1.75,z:-gate.inwardZSign*(half+3.2),r:5.931,value:.861});
      for(const k of signs){
        lights.push({channel:1,x:s*(gate.clearHalf+1.466),y:7.302-drop,z:k*(half+1.41),r:8.642,value:1.14});
      }
    }
    for(const {leftPivot:l,rightPivot:r,height:h,leafW:w,lintelY} of gate.doorPairs){
      for(const [pivot,dir] of [[l,1],[r,-1]]){
        const key=[w,h,dir].join('/');
        if(!cache.has(key))cache.set(key,[palaceLeafGeometry(w,h,dir,true),palaceLeafGeometry(w,h,dir,false)]);
        objects.push(pair(pivot,...cache.get(key)));
        const {x,z}=pivot.position;
        lights.push({channel:1,x:x+dir*w*.433,y:lintelY-base+1.142,z,r:6.33,value:.935});
      }
    }
    entry.updateMatrix();
    light?.add(entry.matrix,lights);
    parts.push({entry,objects,detail:false});
  }
  return function update(viewer){
    for(const p of parts){
      const near=p.entry.position.distanceToSquared(viewer)<(p.detail?169:147)**2;
      if(near===p.detail)continue;
      p.detail=near;
      for(const {mesh,hi,lo} of p.objects){
        mesh.material=near?detailed:distant;
        mesh.geometry=near?hi:lo;
        mesh.castShadow=near;
      }
    }
  };
}
