import * as T from 'three/webgpu';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {orchardMaterials} from '../tsl/orchard-node.js';
import {cliffs} from './minerals.js';
import {randomSource,TAU,noise} from './survey.js';
import {peachGeometry,peachSkin} from './orchard.js';

export const picker={x:7.137,z:36.922,y:14.681,yaw:-.881,scale:.942};

// The top of the perch and the tip of this low limb are constrained by
// the seat and left palm in the exported Pluck action, in metres.
export function ladenBough(root,colliders){
  const {x,y,z,yaw,scale}=picker;
  const branch=new T.Group();
  branch.name='huaguo-low-peach-branch';
  root.add(branch);
  const rand=randomSource(643246);
  const rock=new T.SphereGeometry(1,18,14);
  const pos=rock.attributes.position;
  const colours=[],c=new T.Color();
  for(let i=0;i<pos.count;i++){
    const u=pos.getX(i),h=pos.getY(i),v=pos.getZ(i);
    const q=.941+.196*noise(v*2.421+h,u*4.271)-h*.14;
    pos.setXYZ(i,x+u*q*.737,y+Math.min(0,(h-.528)*.969)+Math.min(0,h-.4)*u*.19,z+v*q*.851);
    c.setHex(h>.35?0x80825f:0x565645).multiplyScalar(.813+rand()*.306);
    colours.push(c.r,c.g,c.b);
  }
  rock.setAttribute('color',new T.Float32BufferAttribute(colours,3));
  rock.computeVertexNormals();
  const stool=new T.Mesh(rock,cliffs('rocks'));
  stool.castShadow=stool.receiveShadow=true;
  branch.add(stool);
  colliders.push({type:'box',tag:'peach-rock',min:[x-.54,13.4,z-.57],max:[x+.54,y,z+.57]});

  const anchor=new T.Vector3(.149,.888,.249).multiplyScalar(scale);
  anchor.applyAxisAngle(new T.Vector3(0,1,0),yaw).add(new T.Vector3(x,y,z));
  const limbEnd=anchor.clone().add(new T.Vector3(0,.071,0));
  const twigs=[],leaves=[],shade=[],tri=[];
  function limb(points,r0,r1){
    const path=new T.CatmullRomCurve3(points.map(p=>p.isVector3?p:new T.Vector3(...p)));
    const n=points.length*5,g=new T.TubeGeometry(path,n,1,8);
    const {position:p,uv}=g.attributes,paint=[],v=new T.Vector3(),axis=new T.Vector3();
    for(let i=0;i<p.count;i++){
      const t=uv.getX(i),r=r0*(1-t)+r1*t;
      path.getPointAt(t,axis);
      v.fromBufferAttribute(p,i).sub(axis).multiplyScalar(r*(.925+.086*sinWave(t))).add(axis);
      p.setXYZ(i,v.x,v.y,v.z);
      uv.setXY(i,t*path.getLength()*.711,uv.getY(i)*.294);
      paint.push(.87,.74,.581);
    }
    g.setAttribute('color',new T.Float32BufferAttribute(paint,3));
    g.computeVertexNormals();
    twigs.push(g);
    return path;
  }
  const sinWave=t=>Math.sin(t*23.821);
  function bud(p,a,w){
    const n=leaves.length/3;
    const dir=new T.Vector3(Math.cos(a),-.17+rand()*.537,Math.sin(a)).normalize();
    const right=new T.Vector3(-dir.z,-.39+rand()*.781,dir.x).normalize();
    c.setHex(rand()<.37?0x759335:0x446930).multiplyScalar(.867+rand()*.477);
    for(const [d,s,h] of [[0,0,0],[.46,-.129,.073],[.51,0,.136],[.45,.147,.081],[1,0,-.117]]){
      const pt=p.clone().addScaledVector(dir,d*w).addScaledVector(right,s*w);
      leaves.push(pt.x,pt.y+h*w,pt.z);
      const f=.588+d*.63;
      shade.push(c.r*f,c.g*f,c.b*f);
    }
    for(const j of [0,1,2,0,2,3,1,4,2,2,4,3])tri.push(n+j);
  }
  const main=limb([[8.446,14.51,38.23],[8.25,14.972,38.226],[8.163,15.597,37.994],
    [7.904,15.841,37.664],[7.647,15.739,37.512],[7.183,15.886,37.21],limbEnd],.122,.008);
  const fruits=[];
  for(let i=0;i<15;i++){
    const a=2.3999*i,r=.384+rand()*.331;
    const o=main.getPointAt(.398+i*.0392);
    const tip=o.clone().add(new T.Vector3(Math.cos(a)*r,-.117+rand()*.404,Math.sin(a)*r));
    const mid=tip.clone().lerp(o,.426);
    mid.y+=.185;
    if(tip.x<x+.18&&tip.z<z+.481)tip.z+=.79;
    const spur=limb([o,mid,tip],.019,.0031);
    if(i===2||i===8||i===10)fruits.push(tip);
    for(let j=0;j<14;j++){
      const u=.12+j*(.88/14);
      bud(spur.getPointAt(u),a+j*2.325,.116+rand()*.187);
    }
  }
  const stem=new T.Mesh(mergeGeometries(twigs),orchardMaterials().bark);
  for(const g of twigs)g.dispose();
  stem.castShadow=stem.receiveShadow=true;
  branch.add(stem);
  const blade=new T.BufferGeometry();
  blade.setAttribute('position',new T.Float32BufferAttribute(leaves,3));
  blade.setAttribute('color',new T.Float32BufferAttribute(shade,3));
  blade.setIndex(tri);
  blade.computeVertexNormals();
  const buds=new T.Mesh(blade,new T.MeshStandardMaterial({side:T.DoubleSide,roughness:.731,vertexColors:true}));
  buds.receiveShadow=true;
  branch.add(buds);
  const peach=new T.InstancedMesh(peachGeometry(),peachSkin(),fruits.length);
  for(let i=0;i<fruits.length;i++){
    const m=new T.Matrix4().makeRotationY(rand()*TAU).scale(new T.Vector3().setScalar(.081));
    peach.setMatrixAt(i,m.setPosition(fruits[i].add(new T.Vector3(0,-.064,0))));
  }
  branch.add(peach);
  return {anchor,branch};
}
