import * as THREE from 'three/webgpu';
import {canalStone,wornRedWood} from '../tsl/canal-stone.js';

function random(seed){
  return ()=>{
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/4294967296;
  };
}

// Segmented ring section of a dressed coping or a rounded rail. The two
// long arrises wear independently. Only a few stones lose a large chip.
export function copingProfile(key){
  const wood=key<0,rand=random(41389+137*key);
  const points=[],index=[],rgb=[],uv=[];
  const rim=[];
  const bx=wood?.004:.007+rand()*.009, bz=wood?.076:.023+rand()*.038;
  const bite=rand()>.65?1:-1;
  for(const side of [-1,1]){
    const dir=-side;
    const mark=rand()*.62-.31;
    const chipped=side===bite&&key>1;
    const parts=chipped?[-.5+bx,mark-.069,mark-.026,mark,mark+.04,mark+.077,.5-bx]:
      wood?[-.5+bx,.5-bx]:[-.5+bx,-.16,.26,.5-bx];
    for(let i=0;i<parts.length;i++){
      const wedge=chipped?([0,0,.69,1,.38,0,0][i]):0;
      rim.push([dir*parts[i],side*.5,wedge]);
    }
    rim.push([dir*.5,side*(.5-bz),0],[dir*.5,-side*(.5-bz),0]);
  }
  const stages=wood?[
    [-1,.002,.093,.67],[-.897,0,0,.94],[-.128,0,0,1],[-.04,.002,.061,1.03],[0,.004,.157,1.04],
  ]:[
    [-1,.009,.026,.41],[-.949,0,0,.78],[-.77,0,0,.99],[-.193,0,0,1],
    [-.088,.003,.007,.996],[-.027,.008,.023,1.03],[0,.018,.058,1.025],
  ];
  const N=rim.length;
  const edge=Array.from({length:N},()=>wood?0:rand()-.5);
  for(let i=0;i<stages.length;i++){
    const [height,inset,squeeze,k]=stages[i];
    for(let j=0;j<N;j++){
      const [x,z,w]=rim[j];
      const chip=w*(i===3?.43:i>=4?1:0);
      const lip=i>=stages.length-2;
      const end=Math.abs(x)>.47;
      const irregular=edge[j]*(wood?0:.014);
      const py=height+irregular*.78-(lip?.009:0)*w-chip*([0,0,0,.25,.18,.12,.045][i]);
      points.push(x*(1-2*inset),py,z*(1-2*squeeze+irregular-.157*chip));
      const t=k*(1-.241*chip)*(1+irregular*1.6)*(end&&!lip&&!wood?.76:1);
      rgb.push(t,t,t);
      uv.push(Math.max(end&&!lip?.79:0,chip,i===0?1:0,lip&&!wood?.11:0),height);
      if(i){
        const a=(i-1)*N+j,b=(i-1)*N+(j+1)%N;
        index.push(a,a+N,b,b,a+N,b+N);
      }
    }
  }
  const top=(stages.length-1)*N;
  const v=points.length/3;
  points.push(0,0,0,0,-1,0);
  rgb.push(1,1,1,.58,.58,.58);uv.push(0,0,1,-1);
  for(let j=0;j<N;j++){
    const b=(j+1)%N;
    index.push(v,top+b,top+j,v+1,j,b);
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

export function carvedCanalBanks({staticGroup,parent,addBox}){
  const roll=random(72234);
  const stone=canalStone(),wood=wornRedWood();
  const core=new THREE.MeshStandardMaterial({color:0x747367,roughness:.94});
  const bronze=new THREE.MeshStandardMaterial({color:0x896742,roughness:.54,metalness:.57,vertexColors:true});
  const iron=new THREE.MeshStandardMaterial({color:0x352820,roughness:.68,metalness:.34,vertexColors:true});
  const batches=new Map();
  const stats={blocks:0,chipped:0,posts:0,metres:0};
  const pose=new THREE.Object3D();
  const shade=new THREE.Color();
  function place(key,x,y,z,w,h,d,yaw,gain,tint){
    pose.position.set(x,y,z);
    pose.rotation.set(0,yaw,0);
    pose.scale.set(w,h,d);
    pose.updateMatrix();
    if(!batches.has(key))batches.set(key,[]);
    shade.setRGB(gain*(1+tint),gain,gain*(1-tint));
    batches.get(key).push({matrix:pose.matrix.clone(),color:shade.clone()});
  }
  function course(x,z,alongZ,len,top,height,depth,nominal,tint,waterSide){
    const n=Math.max(1,Math.round(len/nominal));
    let pos=-len*.5;
    let remaining=len;
    for(let i=0;i<n;i++){
      const avg=remaining/(n-i);
      const span=i===n-1?remaining:avg*(.775+.45*roll());
      const size=Math.max(.044,span-(.006+.009*roll()));
      const offset=pos+span*.5;
      const jitter=(roll()-.5)*.007;
      const px=x+(alongZ?jitter:offset),pz=z+(alongZ?offset:jitter);
      const v=roll(),key=v<.41?0:v<.83?1:v<.94?2:3;
      const gain=(.761+roll()*.383)*(1+tint);
      // The +Z face is the side exposed to the water.
      const yaw=(alongZ?Math.PI/2:0)+(waterSide<0?Math.PI:0);
      place(key,px,top+(roll()-.5)*.009,pz,size,height,depth+jitter,yaw,gain,roll()*.137-.061);
      stats.blocks++;
      if(key>=2)stats.chipped++;
      remaining-=span;
      pos+=span;
    }
  }
  function edge(x,z,alongZ,len,bottom,top,width,capWidth=width,royal=false,waterSide=1){
    const depth=width-.073,h=top-bottom;
    const dim=alongZ?[depth,h-.023,len]:[len,h-.023,depth];
    const support=addBox(staticGroup,dim,[x,(bottom+top-.023)*.5,z],core);
    support.castShadow=false;
    const pale=royal?.133:0;
    const coping=Math.min(h*.362,capWidth>.66?.171:.129);
    const below=top-coping-.0065;
    const mid=Math.max(bottom+.104,below-.246);
    course(x,z,alongZ,len,top,coping,capWidth,1.328,pale,waterSide);
    if(mid-bottom>.082)course(x,z,alongZ,len,mid-.004,mid-bottom-.004,width-.026,1.196,pale-.25,waterSide);
    course(x,z,alongZ,len,below,below-mid,width-.015,.918,pale-.142,waterSide);
    stats.metres+=len;
  }
  function rail(x,a,b){
    const n=Math.max(1,Math.ceil((b-a)/2.87));
    const step=(b-a-.154)/n;
    for(let i=0;i<=n;i++){
      const z=a+.077+step*i,main=i%4===0||i===n;
      const top=main?3.764:3.666, w=main?.177:.12;
      const gain=.77+roll()*.27;
      place(-1,x,top,z,w,top-3.224,w,0,gain,0);
      place(-2,x,3.327,z,w+.042,.074,w+.042,0,gain,0);
      if(main){
        place(-3,x,top-.045,z,w+.018,.023,w+.018,0,gain,0);
        place(-2,x,top+.026,z,w+.037,.066,w+.037,0,gain,0);
        place(-3,x,top+.044,z,w-.02,.025,w-.02,0,gain,0);
      }
      if(i<n){
        place(-1,x,3.594,z+step*.5,step,.119,.126,Math.PI/2,gain,.038);
        place(-1,x,3.342,z+step*.5,step,.079,.104,Math.PI/2,gain,.013);
      }
      stats.posts++;
    }
  }
  function finish(){
    for(const [key,items] of batches){
      const mat=key>=0?stone:key===-1?wood:key===-2?iron:bronze;
      const mesh=new THREE.InstancedMesh(copingProfile(key),mat,items.length);
      mesh.name='imperial-canal-'+(key>=0?'ashlar-':'rail-')+Math.abs(key);
      mesh.receiveShadow=true;
      mesh.userData.wardRange=key>=0?[89,131]:[151,239];
      for(let i=0;i<items.length;i++){
        mesh.setMatrixAt(i,items[i].matrix);
        mesh.setColorAt(i,items[i].color);
      }
      parent.add(mesh);
    }
    batches.clear();
    return stats;
  }
  return {edge,rail,finish};
}
