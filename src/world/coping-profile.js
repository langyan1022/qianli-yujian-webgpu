import * as THREE from 'three/webgpu';

export function copingRandom(seed){
  return ()=>{
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/4294967296;
  };
}

// Segmented ring section of a dressed coping or a rounded rail. The two
// long arrises wear independently. Only a few stones lose a large chip.
export function copingProfile(key){
  const wood=key<0,rand=copingRandom(41389+137*key);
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
