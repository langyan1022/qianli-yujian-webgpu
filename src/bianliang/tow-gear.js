import * as T from 'three/webgpu';
import {carve,bark,dark,cedar,brass,cinnabar} from '../world/river-craft.js';
import {warp} from './tow-plan.js';
const {PI,sin,cos}=Math;
const fibre=0xbb965a,ash=0x948975,iron=0x483a2e;
const up=new T.Vector3(0,1,0);
const delta=new T.Vector3();
export function haulLine(){
  // Three laid strands. One connected skin keeps the silhouette round
  // and avoids a draw per thread or per link in the rope.
  const geo=new T.CylinderGeometry(1,1,1,12,264,true);
  const p=geo.attributes.position,tint=new T.Color(),colors=[];
  for(let j=0;j<=264;j++)for(let k=0;k<=12;k++){
    const i=j*13+k;
    const a=k*PI/6,f=j/264,b=a+j*.386;
    const r=.026+.003*cos(a*3);
    p.setXYZ(i,r*sin(b),.5-f,r*cos(b));
    tint.setHex(fibre).multiplyScalar(.861+.228*cos(a*3)+.077*sin(j*.41));
    colors.push(tint.r,tint.g,tint.b);
  }
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.computeVertexNormals();
  return geo;
}

export function stretch(line,a,b){
  delta.subVectors(b,a);
  line.position.lerpVectors(a,b,.5);
  line.scale.y=delta.length();
  line.quaternion.setFromUnitVectors(up,delta.normalize());
}

export function capstan(){
  return carve(({put,post,block,strand,box})=>{
    block(.728,.171,.707,ash,0,.071,0,.036);
    block(.597,.169,.597,0x6a6358,0,.217,0,.032);
    post(.158,1.163,bark,0,.727,0,12,.215);
    for(const h of [.338,.758,.923])post(.231,.076,iron,0,h,0,16);
    for(let i=0;i<7;i++)
      put(new T.TorusGeometry(.194-i*.004,.019,6,19),fibre,0,.439+i*.041,0,PI/2,.066);
    for(const s of [-1,1]){
      block(.412,.436,.074,dark,0,1.123,s*.14,.021);
      box(.415,.067,.088,brass,0,1.379,s*.14);
      put(new T.CylinderGeometry(.066,.066,.096,14),brass,0,1.178,s*.181,PI/2);
      put(new T.TorusGeometry(.211,.022,6,24),brass,0,1.17,s*.052);
    }
    post(.092,.143,brass,0,1.454,0,12,.147);
    for(const sign of [-1,1]){
      strand([[0,.79,.05],[.09,.664,.164],[.21,.264,.212],[.379,.077,.09],[.53,.026,.217*sign]],.02,fibre);
    }
    for(let k=0;k<5;k++){
      const g=new T.TorusGeometry(.232+k*.024,.017,5,26);
      g.scale(1,.74,1);
      put(g,k%2?fibre:0x9b7a46,.611,.019+.019*k,.116,PI/2,.21);
    }
  });
}

export function towCargo(){
  return carve(({post,put,span,strand,block,box})=>{
    const [,,z]=warp.eye;
    post(.058,1.896,cedar,0,1.095,z,14,.088);
    for(const h of [.25,.36,1.492,2.035])post(.096,.071,dark,0,h,z,14);
    post(.042,.189,brass,0,2.126,z,10,.089);
    for(let j=-2;j<=2;j++)post(.088,.033,fibre,0,warp.eye[1]+j*.039,z,13);
    span([0,.47,z],[0,.174,z+.474],.061,.058,bark);
    for(const s of [-1,1]){
      strand([[0,1.572,z],[s*.283,.927,-1.981],[s*.531,.22,-1.625]],.014,fibre,5,9);
      block(.111,.256,.122,bark,s*.531,.267,-1.625,.015);
    }
    for(let row=0;row<3;row++){
      const x=(row-1)*.411;
      for(let k=0;k<2;k++){
        const z=-1.091+k*.784;
        const h=row===1?.715:.541;
        block(.38,h,.744,row===1?0x785233:0x926139,x,.168+h/2,z,.023);
        for(const s of [-1,1])box(.396,h+.018,.047,dark,x,.168+h/2,z+s*.234);
        box(.146,.013,.221,0xd6bb8f,x,h+.177,z);
        box(.072,.012,.084,cinnabar,x,h+.187,z+.061);
      }
    }
    for(const u of [-1.299,-.856,-.512,-.109])
      strand([[-.716,.226,u],[-.55,.731,u],[-.157,.922,u],[.151,.922,u],[.558,.741,u],[.716,.226,u]],.013,fibre,6,21);
    for(let j=0;j<5;j++)put(new T.TorusGeometry(.163+j*.021,.016,5,22),
      fibre,0,.188+j*.012,.608,PI/2,.142);
  });
}
