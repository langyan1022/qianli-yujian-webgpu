import * as T from 'three/webgpu';
import {MarchingCubes} from 'three/addons/objects/MarchingCubes.js';
import {SongStandardNodeMaterial} from '../tsl/material-base.js';
import {dressQuarryStone} from '../tsl/settlement-node.js';

const {sin,cos,min,max,abs,hypot}=Math;
const cache=new Map();

// Broken bedding, one darker waterline and a flat, lichen-coloured cap.
// Duplicate vertices at the bedding planes preserve the natural fractures.
function limestone(kind){
  const stone=new T.DodecahedronGeometry(1,kind==='bank'?1:2);
  const pos=stone.attributes.position,c=[],shade=new T.Color();
  const crag=kind!=='bank';
  for(let i=0;i<pos.count;i++){
    const u=pos.getX(i),v=pos.getY(i),w=pos.getZ(i);
    const seams=.066*sin(6*u+7*w)+.083*cos(3*w-4*u+1.72*v)+.038*sin(21*v+u);
    const offset=crag?.164*v+.089*sin(v*4.17):-.141*v;
    const x=u*(1.032+seams)+offset,z=w*(.946+seams)+.193*u;
    const y=min(v+seams,.681+.082*cos(6*u+3*w)+.031*sin(9*u-7*w))+.117*x-.061*z;
    pos.setXYZ(i,x,y,z);
    const ledge=T.MathUtils.smoothstep(y,.249,.678);
    shade.setRGB(1-.079*ledge,1+.086*ledge,1-.203*ledge);
    shade.multiplyScalar(.736+.27*v+.146*seams);
    c.push(shade.r,shade.g,shade.b);
  }
  stone.setAttribute('color',new T.Float32BufferAttribute(c,3));
  stone.computeVertexNormals();
  return stone;
}

function perforated(){
  const size=40,mc=new MarchingCubes(size,new T.MeshBasicMaterial(),false,false,16500);
  // A crag eroded through from several angles. Positive field is stone.
  // The bores cut fully through the mass, including the reflected side.
  const volumes=[
    [0,-.618,.012,.57,.239,.395],[-.082,-.393,0,.41,.34,.322],
    [-.257,.073,.013,.285,.572,.254],[.238,-.117,-.08,.231,.41,.253],
    [.124,.234,0,.443,.27,.268],[-.181,.471,.018,.224,.274,.229],
    [-.282,.592,.061,.344,.217,.206],[.263,.44,.066,.187,.25,.154],
  ];
  mc.isolation=0;
  for(let k=0,i=0;k<size;k++)for(let j=0;j<size;j++)for(let a=0;a<size;a++,i++){
    const x=a*2/size-1,y=j*2/size-1,z=k*2/size-1;
    const p=x+.048*sin(y*13.51+z*3)+.018*cos(z*19.6+x*7.17);
    const q=y+.027*cos(x*17.27+z*8.17)+.012*sin(37*z-19*x);
    const s=z+.036*sin(13*p-8*y);
    let field=-2;
    for(const [u,v,w,rx,ry,rz] of volumes){
      const dx=(p-u)/rx,dy=(q-v)/ry,dz=(s-w)/rz;
      const d=1-dx*dx-dy*dy-dz*dz;
      field=max(field,d)+.08*max(0,1-abs(field-d)/.32)**2;
    }
    const core=hypot((p-.048-s*.22)/.159,(q+.033-p*.42)/.209)-1;
    const upper=hypot((p+.199+s*.08)/.113,(q-.497+.2*p)/.084)-1;
    const notch=hypot((q+.366-p*.19)/.093,(s-.181)/.117)-1;
    const hole=hypot((q-.215+p*.11)/.086,(s+.093)/.083)-1;
    mc.field[i]=min(field,core,upper,notch,hole,.84-abs(x),.84-abs(y),.84-abs(z));
  }
  mc.update();
  const stone=new T.BufferGeometry(),c=[];
  const count=mc.geometry.drawRange.count;
  for(const key of ['position','normal']){
    const a=mc.geometry.getAttribute(key).array.slice(0,3*count);
    stone.setAttribute(key,new T.BufferAttribute(a,3));
  }
  stone.normalizeNormals();
  for(let j=0;j<count;j++){
    const y=stone.attributes.position.getY(j),n=stone.attributes.normal.getY(j);
    const t=.797+.194*y+.139*n;
    c.push(t,t*(1.015+.038*n),t*(.983-.125*n));
  }
  stone.setAttribute('color',new T.Float32BufferAttribute(c,3));
  mc.material.dispose();
  mc.geometry.dispose();
  return stone;
}

export function gardenStone(kind){
  if(!cache.has(kind))cache.set(kind,kind==='scholar'?perforated():limestone(kind));
  return cache.get(kind);
}

export function mountStones(group,batches,light){
  const mat=dressQuarryStone(new SongStandardNodeMaterial({vertexColors:true,roughness:.859}));
  mat.name='御苑叠石';
  light?.light(mat,{shade:.34,spill:.77});
  const tint=new T.Color();
  for(const [kind,list] of Object.entries(batches)){
    if(!list.length)continue;
    const o=new T.InstancedMesh(gardenStone(kind),mat,list.length);
    o.name='garden-rock-'+kind;
    o.userData.wardRange=kind==='bank'?[166,225]:[275,416];
    o.receiveShadow=true;
    o.castShadow=kind!=='bank';
    list.forEach(([pose,tone],i)=>{
      o.setMatrixAt(i,pose);
      o.setColorAt(i,tint.setHex(tone));
    });
    group.add(o);
  }
}
