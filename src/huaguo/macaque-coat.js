import * as T from 'three/webgpu';
import {attribute,diffuseColor,float,mix,smoothstep,texture,vec2,vec3} from 'three/tsl';
import {SONG_MOUNTAIN_LIGHT_UNIFORMS as sky} from '../tsl/terrain-foliage-node.js';
import {randomSource} from './survey.js';

const {abs,sin,cos}=Math;

// Anisotropic grain on the undercoat, with a second, shorter direction
// at the brow. Use a frozen chart derived from the bind pose so running
// or wrinkling the brow cannot cause the pattern to swim.
function fibre(){
  const n=512,data=new Uint8Array(n*n*4),rnd=randomSource(80247);
  for(let j=0;j<n;j++){
    let a=rnd(),b=rnd();
    for(let i=0;i<n;i++){
      const k=(j*n+i)*4;
      a=.913*a+.087*rnd();
      b=.673*b+.327*rnd();
      const tone=Math.max(28,Math.min(255,166+(a-.5)*367+(b-.5)*149+(rnd()-.5)*44));
      data.set([tone,tone,tone,255],k);
    }
  }
  const tex=new T.DataTexture(data,n,n,T.RGBAFormat);
  tex.name='huaguo-macaque-fibre';
  tex.magFilter=T.LinearFilter;
  tex.minFilter=T.LinearMipmapLinearFilter;
  tex.wrapS=tex.wrapT=T.RepeatWrapping;
  tex.anisotropy=4;
  tex.generateMipmaps=true;
  tex.needsUpdate=true;
  return tex;
}
function comb(p,n,v){
  const {x,y,z}=p;
  if(y>.662){
    if(z>.145&&abs(x)<.103&&y<.856&&y>.695)return 0;
    if(abs(x)>.103&&z>.093&&z<.139&&y>.75&&y<.831)return 0;
    if(y>.831)v.set(.51*x,-.35,-1);
    else v.set(Math.sign(x)*.444,-.788,-.429);
    return .76;
  }
  if(y<.103||abs(x)>.206&&z>.142)return 0;
  if(z<-.131)v.set(.03,-.13,-1);
  else if(abs(x)>.156)v.set(.654*Math.sign(x),-1,.303);
  else v.set(.15*n.x,-1,-.373);
  return z<-.137?.611:y<.32?.618:1;
}

export function macaqueCoats(base){
  const {position,normal,color,skinIndex,skinWeight}=base.attributes;
  const chart=[],p=new T.Vector3(),n=new T.Vector3(),g=new T.Vector3(),l=new T.Vector3(),width=new T.Vector3();
  const rnd=randomSource(59371);
  const positions=[],colours=[],skin=[],weights=[],normals=[];
  const seen=new Set();
  const c=new T.Color();
  for(let i=0;i<position.count;i++){
    p.fromBufferAttribute(position,i);n.fromBufferAttribute(normal,i);
    const exposed=comb(p,n,g);
    chart.push(p.y*2.28-p.z*.593,p.x*1.884+p.z*.955+.045*sin(p.y*14.98+p.x*9.52),
      exposed);
    if(!exposed||rnd()>.688)continue;
    // A UV seam must not sprout a second identical clump.
    const key=((Math.round(p.x*601)+300)*1024+Math.round(p.y*601))*1024+Math.round(p.z*601);
    if(seen.has(key))continue;
    seen.add(key);
    c.fromBufferAttribute(color,i);
    const span=(.0089+rnd()*.022)*exposed;
    g.addScaledVector(n,-g.dot(n)).normalize();
    width.crossVectors(g,n).normalize();
    const copies=p.y>.7?4:2;
    for(let j=0;j<copies;j++){
      const spread=(j%2?1:-1)*rnd()*.005;
      const length=span*(.618+rnd()*.796);
      const r=.00042+.00077*rnd();
      const pigment=.524+rnd()*.824;
      const tilt=rnd()*.19;
      for(const [a,b,u,k] of [[-r,-.0016,0,.713],[r,-.0016,0,.875],[spread,.0022+.203*length,1,1.318]]){
        l.copy(p).addScaledVector(n,b).addScaledVector(g,u*length).addScaledVector(width,a);
        l.toArray(positions,positions.length);
        l.copy(n).addScaledVector(width,tilt).normalize().toArray(normals,normals.length);
        const s=pigment*k;
        colours.push(c.r*s,c.g*s,c.b*s);
        for(let b=0;b<4;b++){
          skin.push(skinIndex.getComponent(i,b));
          weights.push(skinWeight.getComponent(i,b));
        }
      }
    }
  }
  base.setAttribute('tuft',new T.Float32BufferAttribute(chart,3));
  const fleece=new T.BufferGeometry();
  fleece.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  fleece.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
  fleece.setAttribute('color',new T.Float32BufferAttribute(colours,3));
  fleece.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4));
  fleece.setAttribute('skinIndex',new T.Uint16BufferAttribute(skin,4));
  fleece.computeBoundingSphere();
  const map=fibre();
  const palettes=[
    [.847,.715,.553],[1.088,.948,.782],[.543,.564,.612],[.847,.929,1.073],
  ];
  const surfaces=palettes.map(t=>{
    const mat=new T.MeshStandardNodeMaterial({vertexColors:true,roughness:.718});
    const coat=attribute('tuft','vec3');
    const grain=texture(map,coat.xy).r.mul(.849).add(texture(map,coat.xy.mul(vec2(.685,1.98))).r.mul(.484));
    const factor=mix(vec3(.918,.799,.777),vec3(...t).mul(grain),smoothstep(.03,.53,coat.z));
    mat.name='huaguo-macaque-undercoat';
    mat.colorNode=factor;
    mat.roughnessNode=mix(float(.531),float(.792),coat.z);
    mat.emissiveNode=diffuseColor.rgb.mul(vec3(.128,.102,.073)).mul(sky.uNightFactor.mul(-.72).add(1));
    mat.userData.fibre=map;
    return mat;
  });
  const hair=palettes.map(([r,g,b])=>new T.MeshStandardMaterial({
    color:new T.Color(r,g,b),side:T.DoubleSide,roughness:.811,vertexColors:true,
  }));
  function attach(skin,style){
    skin.material=surfaces[style];
    const coat=new T.SkinnedMesh(fleece,hair[style]);
    coat.name='huaguo-macaque-guard-hairs';
    coat.bind(skin.skeleton,skin.bindMatrix);
    coat.boundingSphere=skin.boundingSphere.clone();
    coat.receiveShadow=true;
    skin.add(coat);
    return coat;
  }
  return {attach,map,fleece,surfaces,hair};
}
