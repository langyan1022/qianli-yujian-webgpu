import * as THREE from 'three/webgpu';

// One indexed cluster per planter. Petals turn out from a pale throat,
// folded leaflets grow on alternate sides of the same stem.
const {PI,sin,cos}=Math;
export function courtPeonies(coarse=false){
  const material=new THREE.MeshStandardMaterial({side:THREE.DoubleSide,vertexColors:true,roughness:.76});
  material.name='庭中牡丹';
  const palette=[0xd74255,0xffadac,0xfce4bf,0xa82941,0xf68892].map(hex=>new THREE.Color(hex));
  return function plant(parent,x,y,z,count,seed,scale=1){
    const positions=[],colors=[],indices=[];
    const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    function vertex(x,y,z,color,level){
      positions.push(x,y,z);
      colors.push(color.r*level,color.g*level,color.b*level);
    }
    function grid(n,m,fn){
      const start=positions.length/3;
      for(let i=0;i<=n;i++)for(let j=0;j<=m;j++){
        fn(i/n,j/m);
        const k=start+i*(m+1)+j;
        if(i&&j)indices.push(k-m-2,k-1,k,k-m-2,k,k-m-1);
      }
    }
    const tint=new THREE.Color(),leaf=new THREE.Color();
    const stem=new THREE.Color(0x5d682f),sun=new THREE.Color(0xffc04d);
    const blush=new THREE.Color(0xffe4c6);
    for(let s=0;s<count;s++){
      const a=2*PI*(s+.22*random())/count;
      const reach=s===0?.034:.20+random()*.153;
      const u=cos(a)*reach,v=sin(a)*reach,h=.39+random()*.239+(s?0:.129);
      grid(coarse?1:2,coarse?3:4,(t,j)=>{
        const r=.007-.003*t;
        vertex(u*t+r*cos(j*2*PI),t*(h+.009)-.009,v*t+r*sin(j*2*PI),stem,.58+.42*t);
      });
      for(let i=0;i<6;i++){
        const f=.14+.126*i,b=a+i*2.41+random()*.51;
        leaf.setHex([0x345831,0x4d6e31,0x537439,0x2f552a,0x677e39][Math.floor(random()*5)]);
        const len=.175+random()*.091;
        // Consume the same sequence for both levels, so leaves and flowers
        // stay in place when a whole bed changes detail together.
        if(coarse&&i%2===0)continue;
        for(const side of [-1,0,1]){
          const angle=b+.665*side;
          grid(coarse?2:3,coarse?1:2,(t,j)=>{
            const sideFold=2*j-1,dist=t*len*(side?.748:1);
            const w=sideFold*(.001+(coarse?.073:.048)*sin(PI*t));
            vertex(u*f+cos(angle)*dist-sin(angle)*w,
              h*f+dist*(.724-t*.797)-Math.abs(w)*.55,
              v*f+sin(angle)*dist+cos(angle)*w,leaf,(.52+.56*f)*(.72+.43*t+.12*sin(j*PI)));
          });
        }
      }
      const color=palette[Math.floor(random()*palette.length)],bud=random()<.22;
      const size=(bud?.041:.103)*(.83+.36*random()),tilt=random()*.45;
      const petals=bud?9:24;
      if(coarse){
        // A lobed cup keeps the spread, colour, tilt and heart of each flower.
        const n=7;
        for(let i=0;i<petals;i++)random();
        if(!bud)for(let i=0;i<22;i++)random();
        const base=positions.length/3;
        vertex(u,h+.063*size,v,color,.52);
        for(let i=0;i<n;i++){
          const b=i*2*PI/n+a,rad=size*(.911+.091*sin(3*b));
          const lift=rad*cos(b-a)*tilt;
          vertex(u+cos(b)*rad,h+(.631+.123*sin(b*4))*size+lift,v+sin(b)*rad,tint.copy(color).lerp(blush,.234),.98);
          vertex(u+.45*cos(b)*rad,h+(.966+.064*sin(b*3))*size+.45*lift,v+.45*sin(b)*rad,color,.897);
          const j=base+1+2*i,k=base+1+2*((i+1)%n);
          indices.push(base,j,k,j,j+1,k,k,j+1,k+1,base,k+1,j+1);
        }
        continue;
      }
      for(let i=0;i<petals;i++){
        const inner=i/petals,b=a+i*2.39996,crinkle=random()*.8;
        grid(3,4,(t,j)=>{
          const edge=2*j-1,theta=b+edge*(.49+.16*t);
          const radius=size*(.044+sin(t*1.61)*(.93-.58*inner))*(1+.075*cos(6*j+t));
          const lift=size*(t*(.74+.71*inner+(bud?.42:0))-.35*t*t*(1-inner)
            +.18*edge*edge*t+.082*sin(12*j+crinkle)*t*t-.195*inner);
          tint.copy(color).lerp(blush,.065+.225*t*t+.045*cos(i));
          vertex(u+radius*cos(theta),h+lift+radius*cos(theta-a)*tilt,v+radius*sin(theta),
            tint,(.54+.58*t)*(1-inner*.19));
        });
      }
      if(!bud)for(let i=0;i<11;i++){
        const angle=i*2.39996,r=.014+.014*random(),top=h+size*(.87+.22*random());
        grid(1,1,(t,j)=>vertex(u+cos(angle)*r*t+.007*(j-.5)*sin(angle),
          h+(top-h)*t,v+sin(angle)*r*t-.007*(j-.5)*cos(angle),sun,.55+.75*t));
      }
    }
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    g.setIndex(indices);
    g.computeVertexNormals();
    const m=new THREE.Mesh(g,material);
    m.position.set(x,y,z);m.scale.setScalar(scale);
    m.receiveShadow=m.castShadow=true;
    parent.add(m);
    return m;
  };
}
