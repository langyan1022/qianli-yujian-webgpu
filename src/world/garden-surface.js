import * as THREE from 'three/webgpu';
import {float,instanceIndex,positionGeometry,sin,step,uv,vec3} from 'three/tsl';
import {GLOBAL_WIND_UNIFORMS} from '../wind-field.js';
import {SongStandardNodeMaterial} from '../tsl/material-base.js';

function grain(x,y) {
  let h=Math.imul(x|0,0x9e3779b1)^Math.imul(y|0,0x85ebca77);
  h=Math.imul(h^(h>>>16),0x7feb352d);
  return ((h^(h>>>15))>>>0)/4294967296;
}

function value(x,y) {
  const i=Math.floor(x),j=Math.floor(y),s=x-i,t=y-j;
  const u=s*s*(3-2*s),v=t*t*(3-2*t);
  return ((1-u)*grain(i,j)+u*grain(i+1,j))*(1-v)+((1-u)*grain(i,j+1)+u*grain(i+1,j+1))*v;
}

const width=512,height=256;
const byte=x=>Math.max(0,Math.min(255,Math.round(x*255)));
function map(pixels) {
  const m=new THREE.DataTexture(pixels,width,height);
  m.generateMipmaps=true;
  m.minFilter=THREE.LinearMipmapLinearFilter;
  m.magFilter=THREE.LinearFilter;
  m.anisotropy=4;
  m.needsUpdate=true;
  return m;
}

// Linear detail maps modulate the vertex pigments. The left half follows
// individual leaf blades. The right half holds loam, gourds and bamboo.
export function gardenMaps(){
  const color=new Uint8Array(width*height*4), h=new Float32Array(width*height);
  const normal=new Uint8Array(color.length);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const index=y*width+x;
    const u=(x%256+.5)/256,v=(y+.5)/256;
    const spot=grain(x,y)-.5, pore=value(x*.16,y*.16)-.5, dye=value(x*.038,y*.038)-.5;
    let r,g,b,relief;
    if(x<256){
      const d=Math.abs(2*u-1), t=Math.min(1,v);
      const vein=Math.exp(-((d/(.011+.034*(1-t)))**2));
      const f=v*7.5-d*(2.48-t)+.41*Math.sin(d*3.16)+.088*pore+.11*Math.sign(u-.5);
      const twig=Math.exp(-(((f-Math.round(f))/.049)**2))*(1-d*d);
      const cell=Math.pow(.5+.5*Math.sin((d+.02*pore)*138+Math.sin(f*10)),7);
      const rim=smooth(d,.68,.98);
      const light=.66+.27*dye+.20*pore+.106*spot+.17*rim-.14*cell;
      const rib=vein*(1-.62*t)+.48*twig;
      r=light+.47*rib+.09*rim; g=light+.31*rib; b=light+.46*rib;
      relief=.1*spot+.28*pore+.24*dye+.095*cell+.47*rib;
    }else if(v<.5){
      const earth=.62+.74*pore+.48*dye+.51*spot;
      const stone=(value(x*.32,y*.32)>.8?.29:0);
      r=earth+stone;g=.94*earth+stone;b=.88*earth+stone;
      relief=.52*pore+.35*spot+.24*dye+.27*stone;
    }else{
      const field=v<.75;
      const streak=Math.cos(6.283*u*(field?9:42)+.11*Math.sin(v*27));
      const strand=.82+.068*streak+.12*spot+.12*dye+.13*pore;
      r=strand+(field?.072:0);g=strand;b=strand-.056;
      relief=.105*streak+.083*spot+.23*dye+.058*pore;
    }
    h[index]=relief;
    color[4*index]=byte(r);color[4*index+1]=byte(g);color[4*index+2]=byte(b);color[4*index+3]=255;
  }
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const i=y*width+x;
    const dx=(h[x===0?i:i-1]-h[x===width-1?i:i+1])*1.86;
    const dy=(h[y===0?i:i-width]-h[y===height-1?i:i+width])*1.86;
    const s=.5/Math.sqrt(1+dx*dx+dy*dy);
    normal[4*i]=byte(.5+s*dx); normal[4*i+1]=byte(.5+s*dy);
    normal[4*i+2]=byte(.5+s);normal[4*i+3]=255;
  }
  return {map:map(color),normalMap:map(normal)};
}

function smooth(x,l,r) {
  const t=Math.min(1,Math.max(0,(x-l)/(r-l)));
  return t*t*(3-2*t);
}

export function gardenMaterial() {
  const m=new SongStandardNodeMaterial({vertexColors:true,roughness:.827,
    side:THREE.DoubleSide,...gardenMaps(),normalScale:new THREE.Vector2(.66,.66)});
  m.name='trellis-and-vegetable-patch';
  const {uWindTime:t,uWindStrength:strength}=GLOBAL_WIND_UNIFORMS;
  const p=positionGeometry;
  // Flex increases towards the leaf tip. Keep fruit, poles and roots fixed.
  const flex=float(1).sub(step(.5,uv().x)).mul(uv().y).mul(uv().y);
  const phase=t.mul(2.17).add(p.x.mul(4.31)).sub(p.z.mul(3.1)).add(p.y.mul(2.1)).add(instanceIndex.toFloat().mul(1.461));
  const gust=sin(phase).mul(.016).add(sin(phase.mul(1.73)).mul(.007)).mul(strength.add(.19)).mul(flex);
  m.localPositionNode=p.add(vec3(gust.mul(.34),gust.mul(.71),gust));
  return m;
}

export function patch(g,region='stem'){
  const coords=g.attributes.uv;
  const [base,span]=region==='earth'?[.013,.474]:region==='fruit'?[.516,.218]:[.766,.218];
  for(let i=0;i<coords.count;i++)coords.setXY(i,.508+.484*coords.getX(i),base+span*coords.getY(i));
  return g;
}
