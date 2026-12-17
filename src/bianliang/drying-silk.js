import * as T from 'three/webgpu';
import {SongStandardNodeMaterial} from '../tsl/material-base.js';
import {fabricUV,makeBoltAtlas,pigments} from './dye-pattern.js';
import {hangingSilk,railRadius} from './dye-plan.js';

const {sin,cos,PI,sqrt}=Math;
const R=railRadius+.006;

// The two hanging faces are one indexed sheet. They share the vertices
// tangent to the bamboo. Wind only displaces vertices below the tangent.
export function silkGeometry(fine=true,textured=true){
  const cols=fine?24:9,rows=fine?22:6,turns=fine?10:5,back=fine?10:4;
  const points=[],indices=[],uvs=[],rgb=[],waves=[[],[],[],[]];
  const colour=new T.Color();
  for(const {u,v,w,h,hem,tail,k,dye} of hangingSilk){
    const phase=k*3.367,drop=h-hem;
    const first=points.length/3;
    const base=new T.Color(textured?0xfffbef:pigments[dye]);
    for(let j=0;j<=rows+turns+back;j++){
      const side=j<=rows?1:j>=rows+turns?-1:0;
      const angle=PI*T.MathUtils.clamp((j-rows)/turns,0,1);
      const t=side===1?1-j/rows:side===-1?(j-rows-turns)/back:0;
      const y=t*(side===1?drop:tail);
      const f=y/h,loose=f*sqrt(f),selvedge=t**9;
      for(let i=0;i<=cols;i++){
        const a=i/cols,x=a-.5;
        const ripple=sin(phase*.49+a*17+y*.448)*.673+sin(a*29-y*.306+phase)*.327;
        const gather=f*(.164*ripple+.046*cos(phase+7*a));
        const edge=(.052*sin(phase+a*9)+.046*ripple)*selvedge;
        const bend=loose*(.16+.11*cos(phase)+.052*sin(14*a));
        const X=u+x*(w-.114*f)+loose*.099*sin(phase+.375*y);
        const Y=h-y+R*sin(angle)+edge+.091*loose*x*cos(phase);
        const Z=v+R*cos(angle)+gather+side*bend;
        points.push(X,Y,Z);
        fabricUV(uvs,dye,a,side===1?t:f);
        const facing=.56+.44*(.5+.5*cos(angle));
        const shade=(.814+.186*f-.069*ripple*f)*facing;
        colour.copy(base).multiplyScalar(shade);
        rgb.push(colour.r,colour.g,colour.b);
        if(fine){
          const arc=phase+.243*a+.778*y;
          const A=.327*loose,B=.073*f;
          // Side-independent offsets keep both layers clear of each
          // other even when the cloth moves upwind.
          waves[0].push(A*.259*cos(arc),A*.034*sin(arc),A*cos(arc));
          waves[1].push(-A*.259*sin(arc),A*.034*cos(arc),A*sin(arc));
          waves[2].push(0,B*.19*cos(arc),B*cos(arc+10*x));
          waves[3].push(0,B*.19*sin(arc),B*sin(arc+10*x));
        }
        const a0=first+j*(cols+1)+i,b0=a0+cols+1;
        if(j<rows+turns+back&&i<cols)indices.push(a0,a0+1,b0,b0,a0+1,b0+1);
      }
    }
  }
  const g=new T.BufferGeometry();
  g.setIndex(indices);
  const set=(k,a,n=3)=>g.setAttribute(k,new T.Float32BufferAttribute(a,n));
  set('position',points);set('uv',uvs,2);set('color',rgb);
  g.computeVertexNormals();
  if(fine){
    const base=g.attributes.normal.array,trial=new T.BufferGeometry();
    trial.setIndex(g.index);
    g.morphTargetsRelative=true;
    const normals=[];
    for(const wave of waves){
      trial.setAttribute('position',new T.Float32BufferAttribute(points.map((p,j)=>p+wave[j]),3));
      trial.computeVertexNormals();
      const n=trial.attributes.normal.array;
      normals.push(new T.BufferAttribute(n.map((value,j)=>value-base[j]),3));
    }
    g.morphAttributes.position=waves.map(a=>new T.Float32BufferAttribute(a,3));
    g.morphAttributes.normal=normals;
  }
  g.computeBoundingBox();g.computeBoundingSphere();
  return g;
}

export function dryingSilk(parent,light){
  const map=makeBoltAtlas();
  const mat=new SongStandardNodeMaterial({map,vertexColors:true,side:T.DoubleSide,roughness:.706});
  mat.name='indigo-and-madder';
  light?.light(mat,{shade:.371,spill:1.187});
  function folds(near){
    const mesh=new T.Mesh(silkGeometry(near,!!map),mat);
    mesh.name=near?'drying-silk':'drying-silk-distant';
    mesh.visible=near;mesh.receiveShadow=true;
    parent.add(mesh);
    return mesh;
  }
  const silk=folds(true),far=folds(false);
  return {mat,update(t,d,wind){
    silk.visible=d<(silk.visible?115:103);
    far.visible=!silk.visible;
    silk.castShadow=silk.visible;
    far.castShadow=d<157;
    if(!silk.visible)return;
    const a=t*1.092,b=t*2.321,weights=silk.morphTargetInfluences;
    const strength=(.624+.156*sin(.341*t)+.089*cos(.771*t))*wind;
    weights[0]=strength*sin(a);weights[1]=strength*cos(a);
    weights[2]=strength*cos(b);weights[3]=strength*sin(b);
  }};
}
