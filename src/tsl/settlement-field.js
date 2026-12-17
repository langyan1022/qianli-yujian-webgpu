import * as THREE from 'three/webgpu';
import { abs, diffuseColor, float, max, mix, positionWorld, smoothstep, texture, renderGroup, uniform, vec3 } from 'three/tsl';

// A world-space light and wear atlas. Only the blocks around the viewer
// are rasterized, in metres, on a snapped grid. An empty border prevents
// edge clamping from projecting the last texel onto distant mountains.
const SPAN=128, SIZE=384, SCALE=SIZE/SPAN, CELL=64;
const key=(x,z)=>x*65536+z;

export function createSettlementField() {
  const raw=new Uint8Array(SIZE*SIZE*4);
  const map=new THREE.DataTexture(raw,SIZE,SIZE);
  map.name='settlement-light-and-wear';
  map.magFilter=map.minFilter=THREE.LinearFilter;
  map.needsUpdate=true;
  const origin=uniform(new THREE.Vector2()).setGroup(renderGroup);
  const dusk=uniform(0).setGroup(renderGroup);
  const coord=positionWorld.xz.sub(origin).div(SPAN);
  const sample=texture(map,coord);
  const border=abs(coord.sub(.5));
  const inside=float(1).sub(smoothstep(.38,.49,max(border.x,border.y)));
  const ao=float(1).sub(sample.r.mul(inside));
  const height=positionWorld.y.sub(sample.b.mul(16));
  const falloff=float(1).div(height.mul(height).mul(.24).add(1));
  const intensity=sample.g.mul(inside).mul(dusk).mul(falloff);
  const warmth=vec3(1,.335,.076).mul(intensity);
  const wear=sample.a.mul(inside);
  const blocks=new Map();
  let cx=Infinity,cz=Infinity;

  // Each source is either a point or a segment. Reuse the same local
  // source array for thousands of copies of a city block.
  function add(m,sources) {
    if(!sources.length)return;
    const e=m.elements.slice();
    const k=key(Math.floor(e[12]/CELL),Math.floor(e[14]/CELL));
    if(!blocks.has(k))blocks.set(k,[]);
    blocks.get(k).push({e,sources});
    cx=Infinity;
  }
  function stamp(channel,x,z,x2,z2,radius,amount,y) {
    const r=radius*SCALE;
    const minX=Math.max(1,Math.floor(Math.min(x,x2)-r)),maxX=Math.min(SIZE-2,Math.ceil(Math.max(x,x2)+r));
    const minZ=Math.max(1,Math.floor(Math.min(z,z2)-r)),maxZ=Math.min(SIZE-2,Math.ceil(Math.max(z,z2)+r));
    if(minX>maxX||minZ>maxZ)return;
    const vx=x2-x,vz=z2-z,inv=1/(vx*vx+vz*vz||1);
    const h=Math.round(Math.max(0,Math.min(1,y/16))*255);
    for(let j=minZ;j<=maxZ;j++)for(let i=minX;i<=maxX;i++) {
      const dx=i+.5-x,dz=j+.5-z;
      const t=Math.min(1,Math.max(0,(dx*vx+dz*vz)*inv));
      const a=dx-t*vx,b=dz-t*vz;
      const d=(a*a+b*b)/(r*r);
      if(d>=1)continue;
      const p=(j*SIZE+i)*4+channel;
      const strength=(1-d)*(1-d)*amount;
      if(channel===1){
        // A strong source must saturate instead of wrapping through zero
        // when encoded into the Uint8 atlas at a lantern's centre.
        const value=Math.min(255,Math.round(255*strength/(1+5.8*d)));
        if(value>raw[p]){
          raw[p]=value;
          raw[p+1]=h;
        }
      } else raw[p]=Math.max(raw[p],Math.min(255,Math.round(255*strength)));
    }
  }
  function update(viewer,night) {
    dusk.value=THREE.MathUtils.smoothstep(night,.11,.86);
    if(!viewer)return;
    const x=Math.round(viewer.x/16)*16,z=Math.round(viewer.z/16)*16;
    if(x===cx&&z===cz)return;
    cx=x;cz=z;
    const ox=x-SPAN/2,oz=z-SPAN/2;
    origin.value.set(ox,oz);
    raw.fill(0);
    const col=Math.floor(x/CELL),row=Math.floor(z/CELL);
    for(let u=-2;u<=2;u++)for(let v=-2;v<=2;v++) {
      const block=blocks.get(key(col+u,row+v));
      if(!block)continue;
      for(const {e,sources} of block){
        if(Math.abs(e[12]-x)>106||Math.abs(e[14]-z)>106)continue;
        const dx=e[12]-ox,dz=e[14]-oz;
        for(const s of sources) {
          const {x:a,z:b,x2:c=a,z2:d=b}=s;
          stamp(s.channel,(dx+a*e[0]+b*e[8])*SCALE,(dz+a*e[2]+b*e[10])*SCALE,
            (dx+c*e[0]+d*e[8])*SCALE,(dz+c*e[2]+d*e[10])*SCALE,
            s.r,s.value,e[13]+(s.y??0)*e[5]);
        }
      }
    }
    map.needsUpdate=true;
  }
  function light(material,{shade=.48,spill=1,earth=false}={}) {
    const paint=material.postDiffuseColorNode;
    if(material.isSongStandardNodeMaterial && (shade||earth)){
      material.postDiffuseColorNode=builder=>{
        let c=typeof paint==='function'?paint(builder):paint??diffuseColor.rgb;
        if(earth){
          // Preserve the fine scanned aggregate in the worn area. Only
          // replace the green pigment with a warmer, drier tone.
          const grit=c.r.mul(2.86).add(c.g.mul(2.04)).add(.39);
          c=mix(c,vec3(.167,.112,.053).mul(grit),wear.mul(.81));
        }
        return c.mul(ao.mul(shade).add(1-shade));
      };
    }
    // Emission is modulated by actual surface albedo. The original paper
    // and flame emission remains independent of wood, limewash and paving.
    const reflected=warmth.mul(diffuseColor.rgb.add(.032)).mul(spill);
    material.emissiveNode=material.emissiveNode?material.emissiveNode.add(reflected):reflected;
    return material;
  }
  return {add,update,light,map,dusk,origin};
}
