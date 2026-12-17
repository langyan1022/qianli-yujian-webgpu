import * as THREE from 'three/webgpu';
import {mergeVertices} from 'three/addons/utils/BufferGeometryUtils.js';
import {carve,grey,granite,deep,pale,warm} from './river-craft.js';
import {canalGate} from './gate-vault.js';

// Local +Z faces upstream. Lay the staggered courses of the cutwaters
// into each pier and keep the entire opening clear, even at water level.
export function cutwaters(){
  const {inner,wing,depth}=canalGate;
  return carve(({block,turn})=>{
    for(const dir of [-1,1]){
      const x=dir*(inner+wing*.5);
      for(const [y,h,p,w,color] of [
        [-.038,.447,.194,2.951,0x494e40],[.269,.15,.149,2.823,0x68664f],
        [.391,.095,.099,2.659,grey],
      ]){
        block(w,h,p*2+depth*2,color,x,y,0,.014);
      }
      for(const sign of [-1,1]){
        const z=depth*sign;
        for(let i=0;i<5;i++){
          const span=1.578-.068*i, tint=[0x4d5245,0x626353,0x737366,0x767669,0x807e73][i];
          // Squared limestone blocks turned against the current.
          block(span,.365,span,tint,x,-.083+.361*i,z+sign*.24,.022,0,Math.PI*.25);
          block(.893,.212,.713,i<2?0x585c4a:grey,x,.015+.361*i,z,.019);
        }
        block(1.421,.118,1.421,granite,x,1.606,z+sign*.218,.026,0,Math.PI*.25);
        block(1.306,.127,1.306,0x9f9d91,x,1.723,z+sign*.218,.034,0,Math.PI*.25);
        turn([[.28,0],[.28,.099],[.209,.119],[.177,.418],[.226,.431],[.221,.512],
          [.186,.561],[.058,.585],[0,.585]],grey,x,1.781,z+sign*.543,10);
      }
    }
  });
}

// Twin leaping carp and an open lotus. Every fin and wave has its own projection
// from the stone. Mount the carving equally on both banks of a sluice.
export function carpRelief(){
  return carve(({block,strand,put,oval})=>{
    const cream=0xb7b49e,celadon=0x8e9285;
    const line=(xy,r,z=.184,tint=cream,n=12)=>{
      strand(xy.map(([x,y])=>[x,y,z]),r,tint,5,n);
    };
    function fin(tint,z,thickness,pts){
      const shape=new THREE.Shape();
      shape.moveTo(...pts[0]);
      for(const p of pts.slice(1)){
        if(p.length===2)shape.lineTo(...p);
        else shape.bezierCurveTo(...p);
      }
      shape.closePath();
      put(mergeVertices(new THREE.ExtrudeGeometry(shape,{depth:thickness,bevelSize:.014,bevelThickness:.013,
        bevelSegments:1,curveSegments:7})),tint,0,0,z);
    }
    for(let i=-4;i<=4;i++)block(1.069,1.711,.183,i%2?0x676960:0x6a6a5e,1.074*i,0,0,.013);
    for(const s of [-1,1]){
      block(10.126,.134,.332,granite,0,.909*s,0,.033);
      block(9.821,.053,.294,0x9f9d8f,0,.815*s,.016,.012);
      block(.193,1.689,.324,grey,s*4.886,0,.008,.029);
      block(.062,1.623,.331,0xada794,s*4.775,0,0,.012);
      const pts=a=>a.map(p=>p.map((v,i)=>i%2?v:v*s));
      const lip=.215;
      fin(celadon,.09,.05,pts([[1.682,.386],[2.051,.819,2.73,.736,2.802,.551],
        [2.576,.547,2.634,.311,2.424,.117]]));
      fin(cream,.094,.082,pts([[2.934,-.003],[3.206,.102,3.383,.463,3.819,.299],
        [3.564,.165,3.516,-.036,3.308,-.116],[3.666,-.161,3.782,-.321,3.866,-.468],
        [3.534,-.359,3.284,-.529,2.914,-.217]]));
      fin(0xaaa999,.108,.089,pts([[.891,.026],[1.157,.414,1.892,.685,2.462,.324],
        [2.742,.195,2.699,-.039,3.115,-.052],[3.044,-.205],
        [2.512,-.181,2.201,-.288,1.676,-.225],[1.292,-.177,1.164,-.22,1.021,-.073],[1.177,-.012]]));
      fin(celadon,.187,.046,pts([[1.749,-.022],[1.937,-.029,2.111,-.241,2.198,-.39],
        [1.994,-.294,1.915,-.444,1.782,-.331],[1.745,-.216,1.733,-.115,1.749,-.022]]));
      line(pts([[1.501,.277],[1.626,.158],[1.627,-.002],[1.555,-.19]]),.032,lip);
      oval(.091,.079,.043,pale,s*1.275,.113,.224,0,8);
      oval(.049,.046,.03,deep,s*1.271,.12,.264,0,7);
      for(let i=0;i<6;i++){
        const x=1.721+i*.143,y=.224-.011*i*i;
        line(pts([[x,y+.083],[x+.077,y],[x,y-.083]]),.018,lip,cream,5);
      }
      line(pts([[.965,-.021],[.815,-.015],[.686,-.179],[.801,-.238],[.836,-.182]]),.021,.189);
      for(const [x,y,k] of [[.377,-.44,1],[1.811,-.599,.819],[3.205,-.49,1.133],[4.276,.374,.644]]){
        const p=[[0,.158],[.076,.226],[.071,.103],[-.059,.083],[-.142,.184],[-.041,.318],
          [.145,.307],[.341,.107],[.732,.048],[1.17,.133]];
        const q=pts(p.map(([a,b])=>[x+(y<0?a:-a)*k,y+(y<0?b:-b)*k]));
        line(q,.039*k,.144,cream,20);
        line(q.map(([u,v])=>[u,v-.117*k]),.028*k,.121,celadon,20);
      }
      for(let j=0;j<7;j++){
        const q=.683*j+.096;
        line(pts([[q,-.747],[q+.358,-.627],[q+.626,-.681],[q+.866,-.711]]),.036,.142,granite,9);
      }
      for(const q of [.3,.527]){
        fin(warm,q>.4?.123:.151,.083,pts([[0,-.202],[0,.244,q*.654,.291,q,.401],
          [q,.139,q*.911,-.131,0,-.202]]));
      }
    }
    fin(cream,.185,.099,[[0,-.206],[-.163,.04,-.201,.321,0,.571],[.201,.321,.163,.04,0,-.206]]);
    line([[0,-.235],[0,-.585],[0,-.772]],.026,.166,celadon);
  });
}
