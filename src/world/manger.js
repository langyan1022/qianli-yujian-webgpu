import * as T from 'three/webgpu';
import {STRAW,cedar,gum,signs} from './landmark-joinery.js';

// An uneven heap and three shades of loose, crossing stem tips.
function fodder(){
  let seed=703;
  const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  function crest(a,b){
    return .61-.057*a*a-.081*b*b+.012*Math.sin(13*a+2*b)+.014*Math.cos(b*7-a*6);
  }
  function shape(fn){
    const g=new T.BufferGeometry(),vertices=[],index=[];
    fn(vertices,index);
    g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    g.setIndex(index);
    g.computeVertexNormals();
    return g;
  }
  const heap=shape((v,i)=>{
    for(let j=0;j<=8;j++)for(let k=0;k<=18;k++){
      const a=(k-9)/9,b=(j-4)/4;
      v.push(a*.47,crest(a,b),b*.261);
      const n=j*19+k;
      if(k&&j)i.push(n-20,n-1,n,n-20,n,n-19);
    }
  });
  const straw=[0xbe8644,0xca9954,0x987341].map(tint=>[tint,shape((v,i)=>{
    for(let j=0;j<125;j++){
      const a=rand()*1.96-.98,b=rand()*1.93-.965;
      const x=a*.47,z=b*.252,y=crest(a,b)-.015,n=v.length/3;
      const dx=(rand()-.5)*.159+.021*a,dz=(rand()-.5)*.281+.058*b,h=.016+rand()*.063;
      v.push(x-.003,y,z+.004,x+.003,y,z-.004,
        x+dx*.41-.002,y+h,z+dz*.41+.004,x+dx*.41+.002,y+h,z+dz*.41-.004,
        x+dx,y+h*.645,z+dz);
      i.push(n,n+2,n+1,n+1,n+2,n+3,n+2,n+4,n+3);
    }
  })]);
  return [[0xa07943,heap],...straw];
}

const hay=fodder();

// A feeding muzzle is 0.57 m above the hooves at its lowest. Keep the
// timber rims below it and the centreline 1.046 m in front of the root.
export function manger(m,x,y,z,width,turn=0){
  const {box}=m;
  m.frame(x,y,z,turn);
  for(const s of signs){
    box(0x543427,s*width*.367,.138,0,.166,.187,.604);
    box(cedar,s*(width*.5-.052),.359,0,.102,.404,.543);
    box(cedar,0,.342,s*.274,width,.413,.083,0,s*.179);
    box(gum,0,.524,s*.301,width+.031,.068,.08);
  }
  box(gum,0,.179,0,width-.042,.071,.494);
  box(0x966537,0,.369,0,width-.188,.307,.458,STRAW);
  for(const [tint,geo] of hay)m.part(geo,tint,0,0,0,width-.096,1,1,0,0,0,STRAW);
  m.solid(0,-.013,0,width+.022,.572,.638,'manger');
  m.reset();
}
