import * as THREE from 'three/webgpu';

// Head points along +Z. The swimming shader drives a travelling wave down
// this axis. The fork and the peduncle share the same moving centreline.
export function riverKoi(){
  const pos=[],rgb=[],ix=[];
  const tone=new THREE.Color();
  const {sin,cos,PI}=Math;
  function point(x,y,z,hex,light=1){
    tone.setHex(hex).multiplyScalar(light);
    pos.push(x,y,z);
    rgb.push(tone.r,tone.g,tone.b);
  }
  function patch(m,n,f){
    let k=pos.length/3;
    for(let i=0;i<=m;i++)for(let j=0;j<=n;j++,k++){
      f(i/m,j/n,i,j);
      if(i&&j){
        const a=k-n-2,b=k-1;
        ix.push(a,b,k,a,k,a+1);
      }
    }
  }
  const red=0xe64d23,pearl=0xf4e8cd,yellow=0xe7ad69,ink=0x38312f;
  const body=[
    [.253,.004,.005,-.011],[.245,.016,.015,-.008],[.228,.026,.026,-.003],
    [.204,.037,.036,0],[.177,.043,.043,.003],[.154,.047,.048,.004],
    [.123,.051,.055,.005],[.094,.054,.061,.006],[.061,.056,.063,.006],
    [.017,.054,.064,.005],[-.018,.051,.061,.004],[-.058,.047,.056,.002],
    [-.093,.041,.051,.001],[-.125,.035,.041,0],[-.153,.027,.033,0],
    [-.184,.019,.027,.002],[-.211,.014,.022,.004],[-.238,.009,.021,.004],
  ];
  patch(body.length-1,16,(u,v,i,j)=>{
    const [z,w,h,y]=body[i],a=v*2*PI;
    const x=w*cos(a),dy=h*sin(a);
    const spots=(z-.183)**2+((x+.012)*1.83)**2<.054**2||
      (z-.064)**2+((x-.021)*.99)**2<.058**2||
      (z+.049)**2+((x+.03)*1.57)**2<.062**2||
      (z+.152)**2+((x-.009)*1.2)**2<.027**2;
    const c=spots&&dy>-.013?red:dy>.021&&Math.abs(z+.008)<.051&&x>.023?ink:pearl;
    const shine=.88+.155*sin(a)+.066*cos(j*PI+i*PI);
    point(x,y+dy,z,c,shine);
  });
  for(const s of [-1,1]){
    patch(4,7,(u,v)=>{
      // The caudal membrane narrows into a crescent fork.
      const lead=-.217-.009*v;
      const end=-.284-.071*v**1.51+.006*sin(v*PI);
      const height=.008+.012*v+.049*u*v;
      point(.001+.006*sin(v*PI)*u,.003+s*height*(v+.155-.16*u),
        lead+(end-lead)*u,u<.45&&s<0?red:pearl,.71+.22*u+.068*cos(v*PI*7));
    });
    patch(4,6,(u,v)=>{
      const span=.047+.071*u*(.4+.6*sin((v+.24)*PI*.73));
      point(s*span,-.012-.009*u+.009*sin(v*PI),.142-.033*v-u*(.051+.046*v),
        u<.49?yellow:pearl,.801+.169*cos(6*PI*v));
    });
    patch(4,8,(u,v)=>{
      const r=.0091*sin(u*PI),a=v*2*PI;
      point(s*(.037+r*cos(a)),.009+r*sin(a),.197+.012*cos(PI*u),u<.36?ink:yellow,.92);
    });
    patch(3,6,(u,v)=>{
      const a=PI*v*2,r=.0053*sin(u*PI);
      point(s*(.0436+r*cos(a)),.010+r*sin(a),.199+.006*cos(u*PI),0x241a17);
    });
  }
  patch(3,8,(u,v)=>{
    const z=.078-.228*v-.036*u;
    const y=.050-.03*v+.049*u*(.52+.41*sin((1-v)*PI));
    point(.003*u*cos(PI*v),y,z,v<.57?red:pearl,.76+.19*u);
  });
  const g=new THREE.BufferGeometry();
  g.name='river-koi';
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
  g.setIndex(ix);
  g.computeVertexNormals();
  g.computeBoundingBox();
  return g;
}
