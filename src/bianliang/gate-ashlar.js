import * as T from 'three/webgpu';
import {PI,signs,STONE} from '../world/landmark-joinery.js';

const {cos,sin,hypot,round,min}=Math;
const granite=[0x908977,0xa0957f,0x9b907c,0xa29784,0x898471,0x938972,0xa69b84,0x918976,0xaca18b];
const dark=0x565042,rim=0xb4a689;

// Wedges follow normals to an ellipse. The exposed perimeter is an
// inset bevel, not a series of boxes tangent to the arch.
function block(m,arc,a,b,inner,outer,rear,face,bevel,tone){
  const pts=[arc(a,inner),arc(a,outer),arc(b,outer),arc(b,inner)];
  const pos=[],indices=[];
  function quad(p,q,r,s){
    const j=pos.length/3;
    pos.push(...p,...q,...r,...s);
    indices.push(j,j+1,j+2,j+2,j+3,j);
  }
  const back=[],edge=[],lip=[];
  for(let j=0;j<4;j++){
    const [x,y]=pts[j];
    let u=x,v=y;
    for(const i of [1,3]){
      const [a,b]=pts[(j+i)%4],d=hypot(a-x,b-y);
      const s=min(.266,bevel/d);
      u+=(a-x)*s;
      v+=(b-y)*s;
    }
    back.push([x,y,rear]);
    edge.push([x,y,face-bevel]);
    lip.push([u,v,face]);
  }
  for(let i=0;i<4;i++){
    const j=(i+1)%4;
    quad(back[i],back[j],edge[j],edge[i]);
    if(bevel)quad(edge[i],edge[j],lip[j],lip[i]);
  }
  quad(...lip);
  quad(...back.reverse());
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setIndex(indices);
  g.computeVertexNormals();
  m.surface(g,tone,false,1,STONE);
}

export function vault(m,r,rise,spring){
  const arc=(a,off)=>{
    const x=cos(a),y=sin(a),d=hypot(rise*x,r*y);
    return [x*(r+off*rise/d),spring+y*(rise+off*r/d)];
  };
  const n=2*round((r+rise)*PI/2.66)+1;
  const pitch=PI/n;
  for(let j=0;j<n;j++){
    const a=j*pitch,b=a+pitch,top=j===(n-1)/2;
    const gap=m.near?.009/hypot(r*sin(a),rise*cos(a)):.0003;
    const proud=.121+.012*sin(j*14.71)+(top?.115:0);
    const tone=top?0xb6ab94:granite[(j*5+n)%granite.length];
    if(m.near)block(m,arc,a,b,-.071,.624,-.665,.018,0,dark);
    block(m,arc,a+gap,b-gap,top?-.166:-.091,top?.717:.506,m.near?-.123:-.564,
      proud,m.near?.019:0,tone);
    if(m.near&&!top){
      block(m,arc,a+gap,b-gap,.505,.578,-.018,.081,.009,0x777260);
      block(m,arc,a+gap,b-gap,.581,.692,-.101,.155,.012,rim);
    }
  }
}

function jambs(m,r,h){
  for(const s of signs){
    const x=s*(r+.338);
    m.box(dark,x,h*.5,-.384,.701,h+.074,.833,STONE);
    const n=m.near?round((h-1.249)/.511):1;
    const pitch=(h-1.267)/n;
    for(let j=0;j<n;j++){
      const w=.599+.059*(j%2);
      m.box(granite[(j*5+1)%9],s*(r+w*.5-.013),.742+(j+.5)*pitch,-.211,w,
        pitch-.014,.668+.017*sin(j*7.441),STONE);
    }
    m.box(0x675f54,x,-.266,-.19,.781,1.322,.683,STONE);
    m.box(0x948b79,x,.49,-.154,.731,.201,.613,STONE);
    m.box(0x7e715f,x,.666,-.154,.693,.141,.629,STONE);
    m.box(rim,x,h-.115,-.138,.846,.24,.738,STONE);
    m.box(0x968c76,x,h-.391,-.139,.694,.318,.599,STONE);
    if(m.near){
      m.box(dark,x,.581,-.163,.803,.063,.77,STONE);
      m.box(rim,x,.712,-.115,.762,.069,.681,STONE);
      m.box(dark,x,h-.269,-.166,.776,.087,.722,STONE);
      m.box(0x8a7964,x,h-.531,-.156,.769,.096,.694,STONE);
    }
  }
}

export function archStonework(m,pairs,depth){
  const face=.48*depth;
  for(const {leftPivot:l,rightPivot:r,leafW,lintelY,archTop} of pairs){
    const spring=lintelY-l.position.y-.06;
    const rise=archTop-lintelY+.14;
    const mid=(l.position.x+r.position.x)*.5;
    for(const s of signs){
      m.frame(mid,0,s*face,s<0?PI:0);
      vault(m,leafW,rise,spring);
      jambs(m,leafW,spring);
    }
  }
  m.reset();
}
