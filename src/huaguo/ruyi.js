import * as T from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  abs, attribute, cameraPosition, clamp, cos, dot, float, fract, length, max, min, mix,
  normalWorldGeometry, normalize, positionWorld, reflect, sin, smoothstep, uniform, vec2, vec3,
} from 'three/tsl';
import { createInstancedParticleSprite, tslNoise2, tslSoftParticleMask } from '../tsl/material-base.js';
import { SONG_TERRAIN_TIME_UNIFORM as clock } from '../tsl/terrain-foliage-node.js';
import { foundryMark } from './staff-relief.js';
import { needle, needleDistance, innerPool, randomSource, TAU } from './survey.js';

const {foot,cap,r}=needle;
const span=cap-foot;
const sectors=12;
const sector=TAU/sectors;
const face=-.328;

// Each end is turned from the same profile. The third coordinate is the
// amount of gold left on that course, the fourth is the light inside the cut.
const rim=[
  [-.42,2.122,.13],[.04,2.31,.46],[.16,2.453,.81],[.26,2.468,1],[.407,2.468,.88],
  [.467,2.392,.477],[.51,2.369,.33],[.58,2.439,1],[.73,2.463,.94],[.843,2.403,.55],
  [.88,2.367,.18],[.943,2.367,.18],[.978,2.41,.91],[1.062,2.41,1],[1.107,2.33,.53],
  [1.15,2.312,.181],[1.201,2.306,.181],[1.238,2.362,.589],[1.303,2.362,.877],
  [1.366,2.32,.491],[3.607,2.32,.682],[3.667,2.38,.837],[3.746,2.382,1],
  [3.792,2.295,.088],[3.908,2.295,.181,1],[3.939,2.39,.941],[4.042,2.417,.923],
  [4.184,2.422,.981],[4.264,2.342,.438],[4.303,2.301,.194],[4.411,2.312,.081],
  [4.493,2.385,.892],[4.718,2.381,.723],[4.79,2.331,.643],[4.847,2.306,.198],
  [4.926,2.313,.158],[4.99,2.27,.188],[5.15,r,.081],[5.38,r,.028],
  [5.408,r+.021,.734],[5.464,r+.022,.822],[5.499,r,.192],[5.649,r,.0],
  [5.695,r-.023,.014],[5.783,r-.023,.317,.35],[5.81,r,.042],[5.94,r,0],
];

function bronze(echo,wave,relief=false){
  const mat=new T.MeshStandardNodeMaterial();
  mat.name=relief?'huaguo-ruyi-gilt-filigree':'huaguo-ruyi-iron-gold';
  const p=positionWorld,d=p.xz.sub(vec2(needle.x,needle.z));
  const n=normalWorldGeometry,eye=normalize(cameraPosition.sub(p));
  const faceLight=clamp(dot(n,eye),0,1);
  const height=p.y.sub(foot);
  const band=min(abs(height),abs(height.sub(span)));
  const along=d.x.mul(.733).add(d.y.mul(.961)).add(p.y.mul(.151));
  const scars=tslNoise2(vec2(along.mul(3.262),p.y.mul(15.763)));
  const scale=tslNoise2(vec2(p.x.sub(p.z.mul(.711)).mul(16.7),height.mul(22.1)).add(scars.mul(1.391)));
  const dust=tslNoise2(vec2(along.mul(107.963),p.y.mul(178.31)));
  const wash=tslNoise2(vec2(p.x.add(p.z).mul(1.176),height.mul(.696)).add(scars.mul(.461)));
  const age=clamp(scale.mul(.364).add(wash.mul(.533)).add(dust.mul(.373)).sub(.195),0,1);
  const inlay=relief?vec2(1,.084):attribute('enamel','vec2');
  const gold=inlay.x;
  const iron=mix(vec3(.013,.018,.022),vec3(.097,.111,.126),age);
  const yellow=mix(vec3(.221,.063,.009),vec3(.973,.618,.193),age);
  const tarnish=smoothstep(.594,.874,wash.add(scars.mul(.141))).mul(gold);
  const metal=mix(mix(iron,yellow,gold),vec3(.043,.08,.056),tarnish.mul(.71));
  const edge=faceLight.oneMinus().pow(3.62);
  const flank=reflect(eye.negate(),n);
  const gleam=max(0,dot(flank,normalize(vec3(-.564,.255,.799)))).pow(7.3);
  const shine=gleam.mul(.521).add(edge.mul(.235)).add(age.mul(.071));
  const a=abs(height.sub(wave));
  const pulse=smoothstep(.23,5.85,a).oneMinus().pow(2).mul(echo);
  const ends=smoothstep(3.3,12.7,band).oneMinus();
  const innerLight=echo.mul(.496).mul(ends).add(pulse.mul(1.7)).add(.097);
  mat.colorNode=metal;
  mat.roughnessNode=clamp(float(.64).sub(gold.mul(.225)).add(scars.sub(.54).mul(.31)).add(tarnish.mul(.273)),.238,.917);
  mat.metalnessNode=mix(.662,.891,gold);
  mat.emissiveNode=metal.mul(shine.add(gold.mul(.164)))
    .add(vec3(.021,.044,.064).mul(edge.add(gleam)))
    .add(vec3(1.43,.593,.083).mul(innerLight.mul(gold.mul(.493).add(inlay.y.mul(1.126))).add(pulse.mul(.088))));
  return mat;
}

function staffBody(root,echo,wave){
  const profile=rim.concat(rim.slice().reverse().map(([y,w,t,e])=>[span-y,w,t,e]));
  const lathe=new T.LatheGeometry(profile.map(([y,w])=>new T.Vector2(w,y)),104);
  const enamel=[];
  for(let i=0;i<lathe.attributes.position.count;i++){
    const entry=profile[i%profile.length];
    enamel.push(entry[2],entry[3]||0);
  }
  lathe.setAttribute('enamel',new T.Float32BufferAttribute(enamel,2));
  const body=new T.Mesh(lathe,bronze(echo,wave));
  body.name='huaguo-ruyi-staff';
  body.castShadow=body.receiveShadow=true;
  root.add(body);
  const capGeo=new T.CircleGeometry(2.127,84);
  capGeo.rotateX(-Math.PI*.5);
  const end=new T.Mesh(capGeo,new T.MeshStandardMaterial({color:0x715224,roughness:.461,metalness:.728}));
  end.position.y=span+.42;
  root.add(end);
}

// A mirrored ruyi head above two breaking waves. All the ribs of a panel
// share one geometry and are repeated around both collars in a single draw.
function repousse(root,echo,wave){
  const ribs=[];
  function raise(coords,radius,wire,sign=1){
    const points=coords.map(([u,v,h=0])=>{
      const a=u*sign*sector;
      return new T.Vector3((radius+h)*Math.sin(a),v,(radius+h)*Math.cos(a));
    });
    const path=new T.CatmullRomCurve3(points);
    ribs.push(new T.TubeGeometry(path,Math.max(8,points.length*3),wire,7,false));
  }
  for(const s of [-1,1]){
    raise([[0,3.486],[.11,3.381],[.154,3.219],[.344,3.137],[.413,2.938],
      [.331,2.794],[.188,2.806],[.139,2.954],[.249,3.024],[.29,2.967]],2.343,.052,s);
    raise([[0,2.117],[.065,2.39],[.25,2.551],[.461,2.481],[.393,2.323],
      [.277,2.284],[.208,2.382],[.287,2.406]],2.345,.046,s);
    raise([[0,3.251],[.078,2.934],[.101,2.712],[0,2.455]],2.353,.042,s);
    raise([[.476,3.609],[.33,3.396],[.254,3.35]],2.343,.037,s);
    raise([[0,1.729],[.159,1.623],[.321,1.788],[.5,1.866]],2.336,.034,s);
    raise([[0,1.894],[.161,1.782],[.376,1.957],[.5,1.997]],2.336,.041,s);
    raise([[0,4.908],[.176,5.131],[.253,5.226],[.097,5.252]],2.273,.032,s);
    raise([[.5,4.9],[.277,5.131],[.386,5.273],[.5,5.309]],2.282,.029,s);
    for(let i=0;i<3;i++){
      const x=i/6;
      raise([[x,.554],[x+.072,.71],[x+.1667,.55]],2.464,.021,s);
    }
  }
  const g=mergeGeometries(ribs);
  ribs.forEach(q=>q.dispose());
  const mesh=new T.InstancedMesh(g,bronze(echo,wave,true),2*sectors);
  const pose=new T.Object3D();
  for(let j=0;j<2*sectors;j++){
    const reverse=j>=sectors;
    pose.rotation.set(0,face+sector*(j%sectors),reverse?Math.PI:0,'YXZ');
    pose.position.y=reverse?span:0;
    pose.updateMatrix();
    mesh.setMatrixAt(j,pose.matrix);
  }
  mesh.name='huaguo-gold-clouds-and-breakers';
  mesh.receiveShadow=true;
  root.add(mesh);
}

// Trace just the staff in the reflected direction instead of rendering the
// entire island in a second planar reflector. The echo radiates over the pool.
function spring(chamber,echo,radius){
  const lake=new T.MeshBasicNodeMaterial({side:T.DoubleSide});
  lake.name='huaguo-echo-water';
  const p=positionWorld.xz;
  const drift=tslNoise2(p.mul(vec2(.971,.472)).add(vec2(clock.mul(.186),clock.mul(.111))));
  const ripples=tslNoise2(p.mul(vec2(3.213,2.587)).add(drift.mul(1.23)).sub(vec2(clock.mul(.151),clock.mul(.482))));
  const current=tslNoise2(p.mul(vec2(7.379,11.49)).add(ripples.mul(1.16)).add(clock.mul(.556)));
  const d=vec2(needle.x,needle.z).sub(p),distance=length(d);
  const front=distance.sub(radius).add(drift.mul(.347));
  const pulse=smoothstep(.1,2.76,abs(front)).oneMinus().mul(echo);
  const train=sin(front.mul(7.85)).mul(pulse);
  const dx=drift.sub(.5).mul(.064).add(current.sub(.5).mul(.032));
  const dz=ripples.sub(.5).mul(.095).add(current.sub(.5).mul(.062));
  const slope=vec2(dx,dz).add(d.div(max(.01,distance)).mul(train.mul(.071)));
  const N=normalize(vec3(slope.x,1,slope.y));
  const V=normalize(cameraPosition.sub(positionWorld));
  const R=reflect(V.negate(),N);
  const direction=R.xz.div(max(.002,length(R.xz)));
  const tangent=dot(d,direction);
  const lateral=length(d.sub(direction.mul(tangent)));
  const yHit=R.y.mul(tangent).div(max(.01,length(R.xz)));
  const hit=smoothstep(1.92,2.47,lateral).oneMinus().mul(smoothstep(.05,.37,tangent))
    .mul(smoothstep(.02,.768,yHit)).mul(smoothstep(63,66,yHit).oneMinus());
  const gilt=smoothstep(5.13,6.194,min(abs(yHit),abs(yHit.sub(64.33)))).oneMinus();
  const image=mix(vec3(.011,.025,.029),vec3(.882,.432,.103).mul(current.mul(.47).add(.449).add(echo.mul(.648))),gilt);
  const depth=clamp(drift.mul(.219).add(ripples.mul(.179)).add(current.mul(.196)),0,1);
  const glint=max(0,dot(R,normalize(vec3(-.415,.441,-.832)))).pow(45);
  const cliffs=tslNoise2(vec2(p.x.add(slope.x.mul(2.919)),p.y.mul(.385).add(slope.y.mul(5.377))));
  const sky=mix(vec3(.018,.048,.055),vec3(.153,.264,.334),cliffs.mul(.716).add(current.mul(.294)));
  const reflection=mix(sky.add(vec3(.327,.583,.768).mul(glint)),image,hit);
  const fresnel=clamp(dot(V,N),0,1).oneMinus().pow(3).mul(.656).add(.316);
  const clear=mix(vec3(.006,.024,.033),vec3(.024,.119,.108),depth);
  const lap=sin(distance.mul(5.846).sub(clock.mul(1.674)).add(drift.mul(5))).mul(.5).add(.5);
  const edge=smoothstep(9.6,13.4,distance).oneMinus().mul(lap.pow(6)).mul(ripples);
  lake.colorNode=mix(clear,reflection,fresnel)
    .add(vec3(.443,.798,.684).mul(edge.mul(.264)))
    .add(vec3(1.296,.598,.114).mul(pulse).mul(train.mul(.8).add(.97)).mul(current));
  const surface=new T.Mesh(new T.PlaneGeometry(63.1,67),lake);
  surface.rotation.x=-Math.PI*.5;
  surface.position.set(innerPool.x,innerPool.y,innerPool.z);
  surface.name='huaguo-sacred-spring';
  chamber.add(surface);
}

function traces(root,echo,radius){
  const rng=randomSource(9752638),vertices=[],alpha=[];
  // Thin branching faults radiate from the buried iron foot, following
  // the dry island shelf. The pulse is invisible between interactions.
  function fault(theta,start,end,width){
    let x=start*Math.sin(theta),z=start*Math.cos(theta);
    for(let d=start+.32;d<end;d+=.32){
      const a=theta+(rng()-.5)*.058;
      const x1=d*Math.sin(a),z1=d*Math.cos(a),w=width*(end-d)/(end-start);
      const u=w*Math.cos(theta),v=-w*Math.sin(theta);
      vertices.push(x-u,.017,z-v,x1-u,.017,z1-v,x+u,.017,z+v,
        x+u,.017,z+v,x1-u,.017,z1-v,x1+u,.017,z1+v);
      for(let j=0;j<6;j++)alpha.push(.44+rng()*.56);
      x=x1;z=z1;
    }
  }
  for(let j=0;j<37;j++){
    const theta=rng()*TAU,l=4.45+rng()*4.96;
    fault(theta,2.13,l,.047+rng()*.069);
    fault(theta+.046+rng()*.045,3.33,l-.349,.029);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  geo.setAttribute('strength',new T.Float32BufferAttribute(alpha,1));
  const mat=new T.MeshBasicNodeMaterial({side:T.DoubleSide,transparent:true,depthWrite:false,blending:T.AdditiveBlending});
  mat.forceSinglePass=true;
  const d=length(positionWorld.xz.sub(vec2(needle.x,needle.z)));
  const light=smoothstep(0,5.74,abs(d.sub(radius))).oneMinus().mul(1.22).add(echo.mul(.436));
  mat.colorNode=vec3(1.149,.552,.112);
  mat.opacityNode=clamp(light.mul(attribute('strength','float')).mul(echo),0,1);
  const ground=new T.Mesh(geo,mat);
  ground.name='huaguo-molten-seams';
  root.add(ground);
  const count=515,positions=new Float32Array(count*3),data=new Float32Array(count*4);
  for(let i=0;i<count;i++)data.set([rng(),rng(),rng(),rng()],4*i);
  const {sprite}=createInstancedParticleSprite({
    materialOptions:{blending:T.AdditiveBlending},count,positions,name:'huaguo-spiral-motes',
    extraAttributes:{silt:{array:data,itemSize:4}},cacheKey:'huaguo-needle-echo',
    buildNodes({attrs}){
      const q=attrs.silt;
      const t=fract(q.x.add(clock.mul(q.z.mul(.162).add(.102))));
      const a=t.mul(4.29).add(q.w.mul(TAU)).add(clock.mul(.418));
      const reach=q.y.mul(6.5).mul(float(1).sub(t)).add(2.763);
      const y=heightOfMote(q,t);
      return {
        positionNode:attrs.position.add(vec3(sin(a).mul(reach),y,cos(a).mul(reach))),
        sizeNode:q.w.mul(.104).add(.026),
        colorNode:mix(vec3(1.931,.439,.042),vec3(2.792,1.593,.46),q.z),
        opacityNode:tslSoftParticleMask(1.663).mul(sin(t.mul(Math.PI))).mul(echo),
      };
    },
  });
  function heightOfMote(q,t){
    return q.y.mul(t).mul(29.49).add(t.mul(4.24)).add(.17);
  }
  sprite.frustumCulled=false;
  root.add(sprite);
  return [sprite,ground];
}

export function ruyiStaff(chamber){
  const group=new T.Group();
  group.name='huaguo-dinghai';
  group.position.set(needle.x,foot,needle.z);
  chamber.add(group);
  const echo=uniform(0),wave=uniform(-9),radius=uniform(-6);
  staffBody(group,echo,wave);
  repousse(group,echo,wave);
  foundryMark(group,face,echo,wave);
  spring(chamber,echo,radius);
  const flare=traces(group,echo,radius);
  let time=20,listener,audio;
  function knock(player,sound){
    const [x,y,z]=player.position;
    if(time<5.8||needleDistance(x,z)>13.5||Math.abs(y-foot)>5.6)return false;
    time=0;
    listener=player;audio=sound;
    sound?.streamEcho?.(needle.x,foot+1.5,needle.z,player);
    sound?.lakeQin?.(needle.x,foot+1.82,needle.z,97.999,.97,player);
    return true;
  }
  function update(dt){
    const t0=time;
    time+=dt;
    if(t0<6.8){
      for(const [at,hz] of [[.21,146.832],[.68,220],[1.49,293.665],[2.47,391.995],[3.059,195.998]]){
        if(t0<at&&time>=at)audio?.lakeQin?.(needle.x,foot+2.41,needle.z,hz,.824,listener);
      }
    }
    const amplitude=T.MathUtils.smoothstep(time,0,.372)*(1-T.MathUtils.smoothstep(time,2.63,6.37));
    echo.value=amplitude;
    wave.value=time*22.18-3.18;
    radius.value=time*8.61;
    for(const obj of flare)obj.visible=amplitude>.001;
    return amplitude;
  }
  return {group,knock,update,echo};
}
