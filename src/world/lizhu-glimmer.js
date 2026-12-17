import * as T from 'three/webgpu';
import {mix, vec3} from 'three/tsl';
import {createInstancedParticleSprite,tslSoftParticleMask} from '../tsl/material-base.js';
import {lizhu} from './lizhu-plan.js';

const {sin,cos,exp}=Math;
const {smoothstep:sm}=T.MathUtils;
const turn=Math.PI*2;
const fireflies=108,streaks=342,bloom=162;
const count=fireflies+streaks+bloom;
const hi=count-bloom;
function seed(i){
  const x=sin(i*13.597+.115)*1492.97;
  return x-Math.floor(x);
}

function lightVeil(){
  const c=document.createElement('canvas');
  const size=c.width=c.height=128;
  const g=c.getContext('2d'),o=size*.5,r=g.createRadialGradient(o,o,0,o,o,o);
  r.addColorStop(.0,'rgba(255,255,240,.97)');
  r.addColorStop(.116,'rgba(251,247,223,.61)');
  r.addColorStop(.379,'rgba(208,251,246,.226)');
  r.addColorStop(1,'rgba(230,251,246,0)');
  g.fillStyle=r;g.fillRect(0,0,size,size);
  const map=new T.CanvasTexture(c);
  const sprite=new T.Sprite(new T.SpriteMaterial({map,blending:T.AdditiveBlending,transparent:true,depthWrite:false}));
  sprite.name='lizhu-pearl-aura';
  return sprite;
}

export function spiritLight(parent){
  const dust=new Float32Array(count*3),colour=new Float32Array(count*3);
  const random=Float32Array.from({length:count},(_,j)=>seed(j+14));
  const flakes=createInstancedParticleSprite({
    count,positions:dust,dynamicPositions:true,name:'lizhu-silver-dust',
    extraAttributes:{glint:{array:colour,itemSize:3,dynamic:true}},
    materialOptions:{blending:T.AdditiveBlending,depthTest:true,depthWrite:false},
    buildNodes({attrs}){
      return {positionNode:attrs.position,sizeNode:attrs.glint.x,
        colorNode:mix(vec3(.551,1.781,2.33),vec3(3.19,1.978,.661),attrs.glint.z),
        opacityNode:tslSoftParticleMask(1.43).mul(attrs.glint.y)};
    },
  });
  const glow=lightVeil(),bead=new T.Mesh(new T.IcosahedronGeometry(.0275,2),
    new T.MeshStandardMaterial({color:0xffedb3,metalness:.52,roughness:.17,
      emissive:0xffdb85,emissiveIntensity:2.133}));
  bead.name='lizhu-brook-pearl';
  const orbit=new T.Group();
  orbit.name='lizhu-floating-ripples';
  for(let j=0;j<3;j++){
    const ring=new T.Mesh(new T.TorusGeometry(.059+j*.029,.000968,5,54),
      new T.MeshBasicMaterial({color:j===1?0x88edfe:0xffe09e,transparent:true,depthWrite:false,
        blending:T.AdditiveBlending}));
    ring.rotation.order='YXZ';
    orbit.add(ring);
  }
  parent.add(flakes.sprite,glow,bead,orbit);
  const centre=bead.position,seedPoint=new T.Vector3();
  const source=new T.Vector3(lizhu.x,13.774,lizhu.z+.063);
  const path=new T.CatmullRomCurve3([
    source,new T.Vector3(lizhu.x+.044,15.76,lizhu.z+.195),
    new T.Vector3(lizhu.x-.19,16.263,lizhu.z+2.64),
    new T.Vector3(lizhu.x-.451,17.931,lizhu.z+3.06),
    new T.Vector3(lizhu.x-.314,lizhu.deck+1.699,lizhu.z+2.363),
    new T.Vector3(lizhu.x+.135,lizhu.deck+1.612,lizhu.z+1.319),new T.Vector3(),
  ],false,'centripetal');
  function trace(p,t,a,b){
    if(t<7.418){
      path.points[6].copy(a);
      return path.getPoint(sm(t,3.446,7.418),p);
    }
    const s=sm(t,10.684,11.976);
    p.lerpVectors(a,b,s);
    p.y+=s*(1-s)*1.096;
    p.z+=.051*sin(s*Math.PI);
    return p;
  }
  function paint(clock,o,t,offering,receiving){
    const active=t>=3.439&&t<13.764;
    const burst=sm(t,11.879,12.681);
    const up=sm(t,3.433,3.823)*(1-sm(t,12.058,13.648));
    const catchLight=exp(-(((t-11.956)*4.23)**2));
    const wave=sm(t,3.421,3.917)*(1-sm(t,4.496,5.546));
    const pulse=up*(.792+.121*sin(6.117*t)+catchLight*1.076);
    glow.visible=bead.visible=orbit.visible=active;
    const {position,glint}=flakes.attributes;
    flakes.sprite.count=active?count:fireflies;
    for(let i=0;i<fireflies;i++){
      const k=random[i],u=clock*(.122+k*.211)+i*2.4;
      const w=.341+.301*seed(i+119);
      const h=(i/fireflies+clock*(.076+seed(i)*.084))%1;
      const e=sin(h*Math.PI)*(.543+.405*sin(clock*2.493+i));
      position.setXYZ(i,o.x+w*sin(u),o.y+.11+h*1.87,o.z+w*cos(u));
      glint.setXYZ(i,.01+k*.028,(.714+.41*up)*e,.083+.697*seed(3*i));
    }
    if(active){
      trace(centre,t,offering,receiving);
      orbit.position.copy(centre);
      glow.position.copy(centre);
      glow.scale.setScalar(.334+.277*pulse);
      glow.material.opacity=.728*up;
      glow.material.color.setRGB(.818+.297*burst,1,1-.425*burst);
      bead.scale.setScalar(sm(up,0,.59)*(1+catchLight*.42));
      for(let j=0;j<3;j++){
        const hoop=orbit.children[j];
        hoop.rotation.set(1.41+.647*sin(t*2.18+j),t*1.913+j*.902,j*1.237+t);
        hoop.scale.setScalar(up*(.928+.088*sin(t*6+j)+.793*burst));
        hoop.material.opacity=(.294+.412*sm(t,5.3,7.441))*up;
      }
      for(let i=fireflies;i<hi;i++){
        const u=(i-fireflies)/streaks;
        const phase=2.39996*i+u*9.47+t*4.716;
        const r=.016+(.057+wave*.481)*random[i]*u;
        trace(seedPoint,t-u*.723,offering,receiving);
        position.setXYZ(i,seedPoint.x+r*cos(phase),seedPoint.y+r*sin(i*74.58+t*1.913),seedPoint.z+r*sin(phase));
        glint.setXYZ(i,.014+(.031+.047*wave)*random[i],(1-u*.867)*up*.916,.738*random[i]+burst*.224);
      }
      for(let i=hi;i<count;i++){
        const f=(i-hi)/bloom,spin=f*turn*13+t*2.77;
        const ring=burst*(.138+.481*random[i])+wave*(.218+.655*random[i]);
        const angle=f*Math.PI;
        position.setXYZ(i,centre.x+cos(spin)*ring*sin(angle),centre.y+cos(angle)*ring+burst*.42,centre.z+sin(spin)*ring*sin(angle));
        glint.setXYZ(i,.023+.057*random[i],(wave+burst)*up,.48+.52*burst);
      }
    }
    glint.needsUpdate=position.needsUpdate=true;
    return pulse;
  }
  return {paint,centre,bead};
}
