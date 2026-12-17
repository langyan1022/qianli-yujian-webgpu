import * as T from 'three/webgpu';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {createUrbanDynamicAssetGeometries} from '../song-creatures.js';
import {createBannerTSLMaterial} from '../tsl/crowd-fauna-node.js';
import {skiffSection} from '../boat.js';

const {PI}=Math;
const colours=[0xa2321e,0x206457,0x7f3035,0x264457];
const gold=0xe5b45e,ochre=0xa76b29,red=0x993124,jade=0x225949,black=0x231e1b;
const eye=0xf6db92;
const both=[-1,1];

function ornament(large){
  const parts=[];
  function dye(geo,tone){
    const n=geo.attributes.position.count;
    const c=new T.Color(tone);
    const a=new T.BufferAttribute(new Float32Array(n*3),3);
    for(let i=0;i<n;i++)a.setXYZ(i,c.r,c.g,c.b);
    geo.setAttribute('color',a);
    parts.push(geo);
  }
  function oval(tone,x,y,z,w,h,d,rx=0,ry=0){
    dye(new T.SphereGeometry(1,12,8).scale(w,h,d).rotateX(rx).rotateY(ry).translate(x,y,z),tone);
  }
  function sweep(tone,r,tip,points,n=11,steps=6){
    const path=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
    const geo=new T.TubeGeometry(path,n,r,steps,false);
    if(tip!==r){
      const p=geo.attributes.position,v=new T.Vector3();
      for(let j=0;j<=n;j++){
        const centre=path.getPointAt(j/n),scale=(1-tip/r)*(j/n)**1.42;
        for(let i=j*(steps+1);i<(j+1)*(steps+1);i++){
          v.fromBufferAttribute(p,i).lerp(centre,scale);
          p.setXYZ(i,v.x,v.y,v.z);
        }
      }
      geo.computeVertexNormals();
    }
    dye(geo,tone);
  }
  // Follow the shipwright's sections at both sides, including the raised
  // stem and stern. A stout thwart carries the banner socket outboard.
  for(const f of both){
    for(const [c,h,r] of [[large?red:jade,.032,.045],[gold,.068,.016],[ochre,-.012,.012]]){
      const points=[];
      for(let i=0;i<=36;i++){
        const [x,y,z]=skiffSection(.012+.982*i/36,f*PI*.5);
        points.push([x+.024*f,y+h,z]);
      }
      sweep(c,r,r,points,42);
    }
    for(let i=0;i<18;i++){
      const [x,y,z]=skiffSection(.095+.842*i/18,f*PI*.5);
      oval(i%3?ochre:gold,x+f*.062,y+.032,z,.017,.027,.031);
    }
  }
  dye(new T.BoxGeometry(.342,.083,.292).translate(-.504,.562,2.62),0x5a3721);
  dye(new T.BoxGeometry(.307,.021,.274).translate(-.52,.612,2.62),ochre);
  dye(new T.BoxGeometry(.078,.334,.156).translate(-.399,.37,2.62),0x5b3724);
  if(large){
    // Painted carving in three layers. Leave daylight through the mouth,
    // between the jaw and the light-bearing pearl, and under the antlers.
    sweep(jade,.155,.208,[[0,.27,-3.56],[0,.54,-3.865],[0,.904,-4.031],[0,1.17,-4.262]],16,13);
    oval(red,0,1.166,-4.272,.256,.244,.292,-.258);
    oval(black,0,1.11,-4.405,.194,.136,.218,.119);
    oval(ochre,0,1.222,-4.473,.172,.122,.267,-.031);
    oval(red,0,1.254,-4.670,.164,.106,.117);
    oval(gold,0,.961,-4.426,.151,.071,.307,-.11);
    oval(red,0,.991,-4.51,.134,.052,.208,-.125);
    for(const f of both){
      oval(gold,f*.141,1.251,-4.647,.062,.088,.111);
      oval(black,f*.151,1.308,-4.71,.043,.042,.051);
      oval(jade,f*.22,1.24,-4.36,.092,.119,.131);
      oval(eye,f*.26,1.254,-4.395,.079,.081,.097);
      oval(black,f*.311,1.263,-4.438,.036,.042,.042);
      oval(0xfff0b5,f*.334,1.283,-4.452,.014,.014,.015);
      sweep(gold,.048,.012,[[f*.207,1.249,-4.529],[f*.267,1.359,-4.389],
        [f*.25,1.328,-4.24],[f*.331,1.418,-4.088]]);
      sweep(ochre,.073,.009,[[f*.114,1.355,-4.276],[f*.191,1.462,-4.146],
        [f*.215,1.582,-3.943],[f*.287,1.774,-3.818]],14,9);
      sweep(gold,.046,.009,[[f*.197,1.477,-4.1],[f*.193,1.625,-4.129],[f*.238,1.718,-4.091]]);
      sweep(gold,.035,.004,[[f*.23,1.615,-3.914],[f*.284,1.635,-3.77],[f*.32,1.686,-3.711]]);
      for(let j=0;j<5;j++){
        const y=1.28-.095*j;
        sweep(j%2?red:gold,.08,.006,[[f*.156,y,-4.19],[f*.231,y+.001,-4.06],
          [f*.186,y-.088,-3.934],[f*.283,y-.047,-3.718+j*.029]]);
      }
      for(const i of [0,1,2]){
        const z=-4.429-.074*i;
        sweep(eye,.027,.004,[[f*.114,1.163,z],[f*.121,1.071+i*.012,z-.027]],4);
      }
      sweep(gold,.017,.005,[[f*.131,1.198,-4.676],[f*.327,1.145,-4.59],
        [f*.409,1.092,-4.248],[f*.444,.954,-4.044],[f*.498,.813,-4.177],[f*.472,.871,-4.278]],19);
      sweep(red,.047,.005,[[f*.079,.946,-4.527],[f*.124,.846,-4.41],[f*.081,.698,-4.395],[f*.066,.588,-4.26]]);
      for(let i=0;i<5;i++){
        const y=.415+i*.099,z=-3.74-i*.069;
        sweep(i%2?gold:ochre,.019,.012,[[f*.037,y,z-.205],[f*.132,y+.035,z-.063],
          [f*.166,y+.061,z+.053]],7,5);
      }
    }
  }
  const geo=mergeGeometries(parts);
  for(const g of parts)g.dispose();
  return geo;
}

export function regatta(night){
  const barge=ornament(true),skiff=ornament(false);
  const pearl=new T.SphereGeometry(.094,14,10);
  const gilding=new T.MeshStandardMaterial({vertexColors:true,roughness:.51,metalness:.18});
  const standard=createUrbanDynamicAssetGeometries({compact:true}).banner;
  const silk=createBannerTSLMaterial();
  return (boat,i,large)=>{
    const carved=new T.Mesh(large?barge:skiff,gilding);
    carved.name=large?'jinming-dragon-prow':'racing-gunwales';
    carved.castShadow=carved.receiveShadow=true;
    boat.add(carved);
    if(large){
      const orb=new T.Mesh(pearl,night);
      orb.position.set(0,1.063,-4.717);
      boat.add(orb);
    }
    const geo=new T.BufferGeometry();
    geo.index=standard.index;
    for(const [k,attr] of Object.entries(standard.attributes))geo.setAttribute(k,attr);
    geo.setAttribute('aBannerAnim',new T.InstancedBufferAttribute(new Float32Array([i*2.42,3.71+i%5*.24,1,0]),4));
    const banner=new T.InstancedMesh(geo,silk,1);
    banner.name='jinming-brocade';
    banner.setColorAt(0,new T.Color(large?0xebac3c:colours[i%4]));
    banner.position.set(-.521,.624,2.62);
    banner.rotation.y=-PI/2;
    banner.scale.setScalar(large?.571:.529);
    banner.castShadow=true;
    boat.add(banner);
  };
}
