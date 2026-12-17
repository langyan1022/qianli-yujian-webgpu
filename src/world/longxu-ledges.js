import {BufferAttribute, Color, MathUtils, Mesh, PlaneGeometry} from 'three/webgpu';
import {lizhu, streamLine} from './lizhu-plan.js';
import {STONE} from './landmark-joinery.js';

const {smoothstep:fade}=MathUtils;
const {sin,cos,floor,abs}=Math;
const x0=lizhu.x-11, z0=lizhu.z-60;
const width=23, depth=49, cols=138, rows=294;
const stride=cols+1;

// Water cuts across the bedding. A common vein passes through several
// ledges at a time, with shorter cross joints and damp moss on their lips.
// The low apron at every boundary disappears into the mountain grid.
function shale(u,v,ground,pigment){
  const offset=u-streamLine(v);
  const d=abs(offset);
  const edge=fade(d,1.44,2.79)*(1-fade(d,7.3,9.1))*
    fade(v,-60,-55)*(1-fade(v,-16.7,-11.15));
  const fold=sin(.514*v+.818*u)+.511*sin(1.638*u-.111*v);
  const layer=.792*ground+.141*v+.193*u+.289*fold;
  const cut=layer-floor(layer);
  const lip=fade(cut,.023,.263)-cut;
  const cleft=abs(sin(u*1.208+v*.292+.133*fold));
  const slot=abs(sin(u*.475-v*.556-.713*fold));
  const joint=fade(cleft,0,.247)*fade(slot,0,.36);
  const rib=.5+.5*cos(u*1.146+v*.246+sin(.41*v));
  const ledge=.45+.336*fold+1.289*rib+.27*sin(.431*v+u);
  const grit=.058*cos(11.029*v-3.351*u)*sin(7.18*u-.607*v);
  const height=edge*(.542+Math.max(.171,ledge)*(.519+.481*joint)+.631*lip+grit);
  const slope=fade(d,2.2,6.71);
  const moss=fade(cut,.342,.849)*fade(mossBands(u,v),-.34,.55);
  pigment.setHex(0x364545).lerp(dry,slope).lerp(lichen,moss*.851)
    .multiplyScalar((.655+.373*joint)*(.916+.298*lip+.094*fold+grit*2.871));
  return ground+height-.496;
}

const dry=new Color(0x767560),lichen=new Color(0x687844);
function mossBands(u,v){
  return sin(u*3.591+v*.745)*cos(v*1.888-.246*u)+.518*sin(v*4+u*7);
}

export function longxuLedges(terrain,material){
  const geom=new PlaneGeometry(width,depth,cols,rows).rotateX(-Math.PI*.5);
  const {position:p,uv}=geom.attributes;
  const color=new BufferAttribute(new Float32Array(p.count*3),3);
  const stone=new BufferAttribute(new Float32Array(p.count).fill(STONE),1);
  const tint=new Color();
  for(let i=0;i<p.count;i++){
    const x=x0+width*(i%stride)/cols,z=z0+depth*floor(i/stride)/rows;
    const y=shale(x-lizhu.x,z-lizhu.z,terrain(x,z),tint);
    p.setY(i,y);
    uv.setXY(i,STONE,-1);
    color.setXYZ(i,tint.r,tint.g,tint.b);
  }
  geom.setAttribute('color',color);
  geom.setAttribute('finishId',stone);
  geom.computeVertexNormals();
  geom.computeBoundingBox();
  const mesh=new Mesh(geom,material);
  mesh.name='longxu-wet-schist';
  mesh.position.set(x0+width*.5,0,z0+depth*.5);
  mesh.receiveShadow=true;
  const field={type:'heightfield',min:[x0,geom.boundingBox.min.y,z0],max:[x0+width,geom.boundingBox.max.y,z0+depth],
    heightAt(x,z){
      if(x<x0||x>x0+width||z<z0||z>z0+depth)return -Infinity;
      const a=(x-x0)*cols/width,b=(z-z0)*rows/depth;
      const i=Math.min(cols-1,floor(a)),j=Math.min(rows-1,floor(b));
      const k=i+j*stride,fx=a-i,fz=b-j;
      // PlaneGeometry's diagonal links (0,1) to (1,0). Use the same
      // triangles for the actor, camera and vegetation as the visible rock.
      const x1=p.getY(k+1),z1=p.getY(k+stride);
      if(fx+fz<1)return (1-fx-fz)*p.getY(k)+fx*x1+fz*z1;
      return (fx+fz-1)*p.getY(k+stride+1)+(1-fz)*x1+(1-fx)*z1;
    }};
  return {mesh,field};
}
