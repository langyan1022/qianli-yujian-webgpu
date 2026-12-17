import * as T from 'three/webgpu';
import {gatePaving,deckMaterial} from './bridge-deck.js';
import {DITCH_HEAD} from './bridge-profile.js';

const {abs,PI}=Math;

// Stations run from the palace to the street. Each row gives the
// axial position and successive heights, outwards from the centre.
// Keep the bearings above both the door sill and the sloping terrain.
function profile({id,clearHalf:w}){
  switch(id){
    case 'xuande':
      // The ceremonial centre runs high. The side gates meet lower
      // streets, then the paving tapers again to the flanking squares.
      return [[8.715,13.227,15.235,18.73,26.331,30.713],[
        [-10.717,3.719,3.558,3.554,3.54],[-5.112,3.739,3.633,3.602,3.531],
        [-1.669,3.721,3.61,3.598,3.469],[3.61,3.573,3.575,3.566,3.214],
        [4.121,3.566,3.567,3.526,3.157],[7.76,3.268,3.235,3.221,2.822],
        [9.474,3.165,3.116,3.072,2.8],[12.057,3.027,2.979,2.927,2.791],
        [DITCH_HEAD-150-.854,2.93,2.826,2.817,2.789],
      ]];
    case 'gongchen':
      return [[8.145,10.583],[
        [-9.763,3.713,3.573],[-3.338,3.731,3.624],[3.462,3.575,3.575],
        [7.333,3.087,3.044],[11.333,2.775,2.775],
      ]];
    case 'xihua':case 'donghua':
      return [[9.137,11.602],[
        [-9.8,3.659,3.57],[-6.719,3.675,3.586],[-.431,3.615,3.534],
        [3.516,3.569,3.572],[6.392,3.304,3.011],[9.438,3.122,2.717],
        [14.162,2.936,2.668],[19.748,2.703,2.664],
      ]];
    case 'yimen':case 'youye':case 'zuoye':{
      const outer=id==='yimen'?2.678:2.816;
      return [[w-1.935,w+.121],[
        [-9.717,3.564,3.564],[-6.417,3.592,3.572],[3.242,3.572,3.564],
        [8.414,2.961,2.924],[11.016,outer,outer],
      ]];
    }
    // The short gate into the garden sits on an existing raised stone bridge.
    default:return null;
  }
}

function interval(a,x){
  let j=1;
  while(j+1<a.length&&x>a[j])j++;
  return j-1;
}

export function palaceGrade(g){
  const spec=profile(g);
  if(!spec)return;
  const [radii,rows]=spec;
  const xs=radii.slice().reverse().map(n=>-n).concat(radii);
  const zs=rows.map(([z])=>z);
  const half=radii.at(-1),front=zs.at(-1),back=zs[0];
  const heights=rows.map(([, ...levels])=>xs.map(x=>{
    const index=radii.indexOf(abs(x))-(radii.length-levels.length);
    return levels[Math.max(index,0)];
  }));
  // The mesh diagonal goes from the higher column of the first station
  // to the lower column of the next one. Bilinear blending misses the
  // stones along this diagonal on the two sloping outer approaches.
  function at(z,x){
    const i=interval(xs,x),j=interval(zs,z);
    const u=(x-xs[i])/(xs[i+1]-xs[i]),v=(z-zs[j])/(zs[j+1]-zs[j]);
    const a=heights[j],b=heights[j+1];
    return u+v<=1?a[i]*(1-u-v)+a[i+1]*u+b[i]*v:
      b[i+1]*(u+v-1)+a[i+1]*(1-v)+b[i]*(1-u);
  }
  const {gx,gz,alongX,inwardZSign}=g;
  const sign=-inwardZSign;
  const yaw=(alongX?0:PI/2)+(sign===1?0:PI);
  function sample(a,b){
    const dx=a-gx,dz=b-gz;
    const x=sign*(alongX?dx:-dz),z=sign*(alongX?dz:dx);
    if(abs(x)>half||z<back||z>front)return;
    return at(z,x);
  }
  return {gx,gz,xs,zs,yaw,at,sample};
}

export function gateApproaches(parent,gates,light){
  const plans=[];
  const deck=deckMaterial(false,true,light);
  for(const g of gates){
    const p=palaceGrade(g);
    if(!p)continue;
    const mesh=new T.Mesh(gatePaving(p.xs,p.zs,p.at),deck);
    mesh.position.set(p.gx,0,p.gz);
    mesh.rotation.y=p.yaw;
    mesh.receiveShadow=true;
    mesh.name='palace-approach-'+g.id;
    parent.add(mesh);
    plans.push(p);
  }
  return function gateFloor(x,z){
    if(x< -367||x>259||z>168||z< -555)return;
    for(let i=0;i<plans.length;i++){
      const y=plans[i].sample(x,z);
      if(y!=null)return y;
    }
  };
}
