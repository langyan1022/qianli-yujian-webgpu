import * as T from 'three/webgpu';
import { visibleShoot } from '../tsl/canopy-sight.js';
import { canopyGeometry,canopyMaterial } from '../world/woodland-belt.js';
import { noise, TAU, randomSource } from './survey.js';

// The ring of sea stacks leaves both the estuary and the view from
// the landing open. Each column has its own eroded rim and faults.
const crags=[
  [-211,-265,56,198,54],[-169,-305,57,246,72],[-120,-331,64,214,63],
  [121,-340,73,232,72],[221,-302,74,193,43],[258,-288,92,224,76],
  [-241,-147,57,193,57],[-298,-73,59,211,68],[-296,-14,48,174,43],
  [271,-201,51,214,51],[301,-72,56,212,48],
  [-211,114,38,63,34],[-186,138,51,24,33],[-257,38,38,115,47],
  [-167,174,22,15,28],[-114,183,13,9,9],[175,127,32,39,38],
  [195,157,13,25,14],[244,54,41,83,57],[212,64,29,111,41],
  [186,25,49,43,56],[263,-106,58,153,46],[226,-147,27,111,44],
  [134,-216,36,67,51],[-90,-234,47,89,31],[-23,-253,61,79,27],
  [124,158,41,8,31],[-260,177,27,12,24],[301,166,31,27,26],
  [74,178,28,9,17],[-135,157,39,12,31],[-175,-173,58,137,63],[-205,-119,39,166,51],[-228,-51,47,93,64],
];

export function seaStacks(root,distant=false,stone=null){
  const p=[],col=[],indices=[],stems=[];
  const rand=randomSource(93282);
  const c=new T.Color();
  function pillar(x,z,rx,h,rz,detail,salt){
    const n=distant?(detail?23:11):detail?40:19;
    const rows=distant?(detail?21:11):detail?37:17;
    const shift=rand()-.5;
    const cap=.161+rand()*.219;
    const start=p.length/3;
    for(let j=0;j<=rows;j++){
      const t=j/rows;
      const scale=j===rows?.001:.962*Math.pow(1-t,.764)+cap*t+.372*(1-t)**5
        -.067*Math.sin((t*6.6+salt)*1.137);
      const band=.078*Math.sin(t*23.72+salt)+.036*Math.sin(t*55.08);
      for(let i=0;i<n;i++){
        const angle=i/n*TAU;
        const u=Math.cos(angle),v=Math.sin(angle);
        const strata=noise(u*4.38+salt+t*.839,v*4.566+t*3.326);
        const bump=noise(u*11.5+salt-t*1.44,v*12.55+t*9.51);
        const w=scale*(1+band*.68+.32*strata+.106*bump);
        const a=x+rx*(w*u+t*shift*.56),b=z+rz*(w*v-t*shift*.177);
        const y=-4+(h+4)*(t+.031*strata+.034*noise(a*.05,b*.062));
        p.push(a,y,b);
        const green=j>=rows-1||strata>.715&&t>.21;
        c.setHex(green?0x40643c:t<.083?0x333f3b:0x59635c);
        c.multiplyScalar((.921+.27*bump+.35*strata+band*2.69)*(.535+.48*t));
        col.push(c.r,c.g,c.b);
        if(t>.1&&j<rows&&((j>=rows-3&&i%2===1)||strata>.178&&i%3===1&&j%2===0)){
          const s=.861+rand()*3.231;
          stems.push([a-rx*u*.021,y-s*.14,b-rz*v*.021,s]);
        }
        if(j){
          const a0=start+(j-1)*n+i,b0=start+(j-1)*n+(i+1)%n;
          indices.push(a0,a0+n,b0,b0,a0+n,b0+n);
        }
      }
    }
  }
  for(const [x,z,rx,h,rz] of crags){
    pillar(x,z,rx,h,rz,true,rand()*433);
    for(let j=0;j<5;j++){
      const a=TAU*j/5,r=.673+rand()*.463;
      pillar(x+Math.cos(a)*rx*r,z+Math.sin(a)*rz*r,rx*(.23+rand()*.43),
        h*(.123+.707*rand()),rz*(.27+.297*rand()),false,rand()*447);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  g.setAttribute('color',new T.Float32BufferAttribute(col,3));
  g.setIndex(indices);
  g.computeVertexNormals();
  const m=new T.Mesh(g,stone??new T.MeshStandardMaterial({roughness:.833,vertexColors:true,side:T.DoubleSide}));
  m.name='huaguo-sea-stacks';
  root.add(m);
  return stems;
}

export function distantGroves(root,positions){
  const rand=randomSource(40731);
  const map=typeof Image==='undefined'?new T.DataTexture(new Uint8Array([97,117,46,255]),1,1)
    :new T.TextureLoader().load('./assets/woodlands/canopies.webp');
  const mat=canopyMaterial(map),o=new T.Object3D(),col=new T.Color();
  mat.maskNode=visibleShoot;
  const sets=[[],[],[]];
  for(const item of positions)sets[item[4]?2:rand()>.41?0:1].push(item);
  const grove=new T.Group();
  grove.name='huaguo-horizon-canopy';
  root.add(grove);
  for(const [j,list] of sets.entries()){
    if(!list.length)continue;
    const subset=new T.InstancedMesh(canopyGeometry([0,2,3][j]),mat,list.length);
    let n=0;
    for(const [x,y,z,r,tint] of list){
      const h=r*(1.72+rand()*.967);
      o.position.set(x,y-h*.113,z);
      o.scale.set(h*(.833+rand()*.341),h,h);
      o.rotation.set(rand()*.14-.07,rand()*TAU,rand()*.14-.07);
      o.updateMatrix();
      subset.setMatrixAt(n,o.matrix);
      if(tint)col.setHex(tint).multiply(new T.Color(3.63,5.94,9.615));
      else col.setRGB(.798+rand()*.59,1.173+rand()*.746,1.237+rand()*.922);
      subset.setColorAt(n++,col);
    }
    grove.add(subset);
  }
  return grove;
}
