import * as T from 'three/webgpu';
import { coastGeometry, coastHeight } from './world-terrain-merge.js';
import { court,home } from './retreat-plan.js';

const { sin,cos,abs,hypot,exp } = Math;
const { smoothstep,lerp } = T.MathUtils;
const rise = (x,z)=>exp(-x*x-z*z);
const half = 40, pitch = .5, size = 2*half/pitch+1;

function slope(x,z) {
  // The sand spit on the west shelters the landing. Narrow the opposite
  // bank around the head of the pier to give a cast open water at any tide.
  const r = hypot((x+1.5)/29,(z-3)/24) + .047*sin(.34*x+.157*z)
    + .024*sin(.518*z-.59*x) + .041*cos(.312*z-.15*x)
    + .144*rise(x/5,(z+17)/7) - .123*rise((x+16)/5,(z+14)/9);
  const edge = smoothstep(Math.max(abs(x)-(court.wingX+court.outer+.566),-z-8.28,z-court.rear-.96),0,6);
  const fold = 3.95*rise((x+12)/6,(z-13)/5) + 2.59*rise((x-14)/7,(z-12)/8)
    + 1.76*rise((x-18)/4,(z+1)/5) + 1.38*rise((x+17)/5,(z+5)/7);
  const h = home.y + edge*(fold+.18*sin(x*.67+z*.41)+.075*cos(z*.91));
  const path = 1-smoothstep(abs(x),1.54,4.9);
  const approach = home.y-.23*smoothstep(-z,8,13);
  return lerp(lerp(h,approach,path*smoothstep(-z,7,10)),-.32,smoothstep(r,.736,1.042));
}

// The foot and flight queries interpolate exactly the same triangles as
// the rendered riverbank. Reuse the river's submerged skirt at the tide line.
export function retreatShore(root,mats,colliders) {
  const heights=[],position=[],colors=[],faces=[];
  const moss=new T.Color(0x647346),straw=new T.Color(0x978954),sand=new T.Color(0xc8ae7b);
  const c=new T.Color();
  let highest=0;
  for(let j=0;j<size;j++)for(let i=0;i<size;i++){
    const x=i*pitch-half,z=j*pitch-half,h=slope(x,z);
    highest=Math.max(highest,h);
    heights.push(h);
    position.push(home.x+x,h,home.z+z);
    c.copy(moss).lerp(straw,.39+.164*sin(x*.45+z*.33)+.084*cos(x*1.13-z*.3)+.073*sin(z*1.97))
      .lerp(sand,1-smoothstep(h,.23,1.04));
    c.multiplyScalar(.78+.22*smoothstep(Math.max(abs(x)-5.5,abs(z-6)-4),-.4,1.42));
    colors.push(c.r,c.g,c.b);
    if(i&&j){
      const k=j*size+i;
      faces.push(k-size-1,k-1,k-size,k-1,k,k-size);
    }
  }
  const ground=new T.Mesh(coastGeometry(position,colors,faces),mats.earth);
  ground.name='tinglan-shore';
  ground.receiveShadow=true;
  root.add(ground);
  function heightAt(x,z){
    const a=(x-home.x+half)/pitch,b=(z-home.z+half)/pitch;
    if(a<0||b<0||a>=size-1||b>=size-1)return -14.32;
    const i=Math.floor(a),j=Math.floor(b),k=j*size+i,u=a-i,v=b-j;
    return coastHeight(u+v<=1
      ? heights[k]*(1-u-v)+heights[k+1]*u+heights[k+size]*v
      : heights[k+size+1]*(u+v-1)+heights[k+1]*(1-v)+heights[k+size]*(1-u));
  }
  const field={type:'heightfield',tag:'tinglan-shore',min:[home.x-half,-16,home.z-half],
    max:[home.x+half,highest+.01,home.z+half],heightAt};
  colliders.push(field);
  return field;
}
