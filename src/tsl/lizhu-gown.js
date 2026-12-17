import * as T from 'three/webgpu';
import {abs,add,cos,diffuseColor,dot,float,fwidth,mix,normalMap,normalView,positionLocal,positionViewDirection,
  pow,sin,smoothstep,texture,uniform,uv,vec2,vec3} from 'three/tsl';

const layers={RiverSilk:0,FrostVeil:1,FineGauze:2,CloudSleeve:3,Rivulet:4};

function fabricMaterial(obj,roll,pulse,dusk,thread,rim){
  const {name:id,map}=obj.material;
  const sheer=id!=='RiverSilk';
  const type=sheer?'cloud':'moon';
  const fabric=roll?.[type];
  const dye=texture(fabric?.pigment||map);
  const surface=fabric?texture(fabric.surface):null;
  const silk=new T.MeshPhysicalNodeMaterial({
    side:T.DoubleSide,vertexColors:true,transparent:sheer,depthWrite:!sheer,
    sheen:sheer?.36:.281,sheenColor:0xc7dcff,sheenRoughness:.471,
  });
  if(sheer){
    // Satin lining occludes the opposite side. The muslin, sleeve and
    // ribbon layers are then composed in order without writing depth.
    obj.castShadow=false;
    obj.renderOrder=layers[id];
    const density=id==='FineGauze'?.821:id==='Rivulet'?1.217:1.046;
    silk.opacityNode=dye.a.mul(rim.mul(.647).add(density)).min(1.);
  }
  const inlay=surface?surface.a:float(.072);
  if(surface){
    // BC7 stores XY only. Reconstruct the positive tangent-space Z.
    const xy=surface.rg.mul(2).sub(1);
    const z=float(1).sub(dot(xy,xy)).max(0).sqrt().mul(.5).add(.5);
    silk.normalNode=normalMap(vec3(surface.rg,z),vec2(.761));
    silk.roughnessNode=surface.b.max(.18);
    silk.metalnessNode=inlay.mul(.538);
  }else{
    silk.roughness=.459;
    map.anisotropy=8;
  }
  const blue=vec3(.871,.933,1.044);
  silk.colorNode=dye.rgb.mul(blue);
  const aura=vec3(.291,.724,.836).mul(rim).mul(add(.127,dusk.mul(.228),pulse.mul(.217)));
  const glint=vec3(.442,.856,1.).mul(inlay).mul(thread.mul(1.381).add(.104));
  silk.emissiveNode=diffuseColor.rgb.mul(dusk.mul(.226).add(.037)).add(aura).add(glint);
  return silk;
}

export function dressSpirit(root,roll=null){
  const pulse=uniform(0),dusk=uniform(0),playhead=uniform(0);
  const discarded=new Set();
  // A glint runs up the embroidery during the offering, strongest on
  // metal thread. Quiet between encounters, even under a very dark sky.
  const turn=add(positionLocal.y.mul(7.676),positionLocal.x.mul(3.531),playhead.mul(-4.06));
  const thread=pow(cos(turn).mul(.5).add(.5),11.).mul(pulse);
  const rim=pow(float(1).sub(abs(dot(normalView,positionViewDirection)).clamp(0,1)),2.84);
  const halo=vec3(.182,.657,.751).mul(rim).mul(add(.246,pulse.mul(.81),dusk.mul(.421)));
  const parts=new Map();
  let shared;
  root.traverse(obj=>{
    if(!obj.isSkinnedMesh)return;
    // Each material has its own draw but every draw follows one palette.
    shared??=obj.skeleton;
    if(obj.skeleton!==shared){
      obj.skeleton.dispose();
      obj.skeleton=shared;
    }
    obj.frustumCulled=false;
    obj.castShadow=obj.receiveShadow=true;
    const src=obj.material,id=src.name;
    parts.set(id,obj);
    let material=src;
    if(id==='Cornea'||id==='Tear'){
      // Two window glints on the wet surface. Diffuse glass in front of
      // the iris would wash out the pupil, especially under a pale sky.
      material=new T.MeshBasicNodeMaterial({
        transparent:true,depthWrite:false,blending:T.AdditiveBlending,
      });
      const p=normalView.xy;
      const glint=(x,y,w,h)=>p.sub(vec2(x,y)).div(vec2(w,h)).length().negate().exp();
      const key=glint(.166,.246,.048,.066).mul(3.84);
      const pin=glint(.074,.262,.019,.026).mul(3.331);
      const shine=glint(-.201,-.119,.141,.052).mul(.168);
      material.colorNode=vec3(.896,.946,1).mul(add(key,pin,shine,rim.mul(.3)));
      material.opacityNode=float(id==='Cornea'?.855:.286);
      obj.castShadow=obj.receiveShadow=false;
    }else if(id==='Iris'){
      material=new T.MeshStandardNodeMaterial({roughness:.882});
      const iris=texture(src.map).rgb;
      material.colorNode=iris.mul(vec3(.83,.764,.738));
      material.emissiveNode=iris.mul(.089);
      obj.receiveShadow=false;
    }else if(id==='CloudLocks'||id==='SilverThreads'){
      material=new T.MeshStandardNodeMaterial({side:T.DoubleSide,vertexColors:true,roughness:.587});
      const p=uv();
      const streak=p.x.mul(89.94).add(sin(p.y.mul(11.43)).mul(.94));
      // Resolve the broad locks first. Stop an individual highlight
      // from blinking on and off as a strand gets thinner than a pixel.
      const span=fwidth(streak);
      const resolve=rate=>smoothstep(1.14,3.09,span.mul(rate)).oneMinus();
      const fibre=add(sin(streak).mul(resolve(1)),cos(streak.mul(.533)).mul(resolve(.533)),
        sin(streak.mul(.288)).mul(resolve(.288))).mul(.096);
      const tint=mix(vec3(.41,.526,.64),vec3(.977,1.011,1.049),smoothstep(0,.46,p.y));
      material.colorNode=tint.mul(fibre.add(id==='SilverThreads'?1.168:.97));
      material.emissiveNode=halo.mul(id==='SilverThreads'?.308:.55)
        .add(diffuseColor.rgb.mul(dusk.mul(.208).add(.058)));
      if(id==='SilverThreads')obj.castShadow=false;
    }else if(Object.hasOwn(layers,id)){
      material=fabricMaterial(obj,roll,pulse,dusk,thread,rim);
      if(roll&&src.map)discarded.add(src.map);
    }else if(id==='BrowSign'){
      material=new T.MeshPhysicalNodeMaterial({
        vertexColors:true,side:T.DoubleSide,metalness:.352,roughness:.286,clearcoat:.426,
      });
      material.emissiveNode=diffuseColor.rgb.mul(dusk.mul(.437).add(.151))
        .add(vec3(.276,.801,1.).mul(pulse).mul(.667));
      obj.castShadow=obj.receiveShadow=false;
    }else if(id==='Porcelain'||id==='Hands'||id==='Neck'||id==='Fingertips'){
      material=new T.MeshStandardNodeMaterial({roughness:.736});
      material.normalMap=src.normalMap;
      material.normalScale.setScalar(.239);
      material.aoMap=src.aoMap;
      material.aoMapIntensity=.148;
      const pigment=texture(src.map).rgb;
      const warmth=pigment.r.sub(pigment.g).mul(.168);
      const base=pigment.add(warmth.mul(vec3(-.057,.198,.256)));
      material.colorNode=base.mul(vec3(1.077,1.046,1.041));
      material.emissiveNode=base.mul(dusk.mul(.244).add(.149)).add(halo.mul(.072));
    }else if(id==='GiltEmbroidery'||id==='Moonstone'||id==='JadeRice'||id==='Silver'){
      if(id==='JadeRice'||id==='GiltEmbroidery'){
        const metal=id==='GiltEmbroidery';
        material=new T.MeshPhysicalNodeMaterial({
          vertexColors:true,side:T.DoubleSide,metalness:metal?.518:.081,roughness:metal?.333:.269,
          clearcoat:metal?.169:.582,clearcoatRoughness:.244,
        });
        material.emissiveNode=diffuseColor.rgb.mul(dusk.mul(.234).add(metal?.168:.084))
          .add(vec3(.254,.719,.786).mul(thread).mul(metal?.358:.198));
      }else{
        src.emissive.setHex(0x194142);
        src.emissiveIntensity=.641;
      }
    }
    if(material!==src){
      material.name=id;
      obj.material=material;
      src.dispose();
    }
  });
  for(const map of discarded){map.dispose();map.image?.close?.();}
  function light(t,night,time=0){
    playhead.value=time;
    pulse.value=t;
    dusk.value=night;
  }
  return {roll,pulse,dusk,parts,light};
}
