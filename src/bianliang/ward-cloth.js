import * as THREE from 'three/webgpu';
import { clamp, dot, float, fwidth, fract, length, max, mix, normalMap, positionGeometry, sin,
  smoothstep, uv, vec2, vec3 } from 'three/tsl';
import { GLOBAL_WIND_UNIFORMS } from '../wind-field.js';
import { SongStandardNodeMaterial, tslNoise2 } from '../tsl/material-base.js';
import { scan } from '../tsl/surface-maps.js';
import { architecturalMesh } from './ward-mesh.js';

const {cos,PI}=Math;
const pine=0x976039,oak=0x563521,light=0xbe9259;
const stick=new THREE.CylinderGeometry(.91,1,1,9);
const collar=new THREE.CylinderGeometry(1,1,1,9,1,true);
const linen=[0x466a7b,0xddd0ac,0xab6a58,0x6b7162,0xdec89b,0x81644e];
const silk=[0x456877,0xaa4431,0xd69d55,0xa35755,0xb28255,0x47566e,0x865151];

export function dyedLinen(){
  const m=new SongStandardNodeMaterial({roughness:.89,side:THREE.DoubleSide,vertexColors:true});
  m.name='indigo-silk-and-linen';
  const p=positionGeometry,coord=uv();
  const {uWindTime:t,uWindStrength:strength,uWindGust:gust,uRainIntensity:rain}=GLOBAL_WIND_UNIFORMS;
  const hanging=max(0,coord.y),drag=float(1).sub(rain.mul(.48));
  const phase=t.mul(2.27).sub(hanging.mul(2.481)).add(p.x.mul(1.15)).sub(p.z.mul(3.1));
  const wave=sin(phase).add(sin(phase.mul(1.81).add(p.x.mul(1.619))).mul(.256));
  const push=strength.add(gust.mul(.314)).mul(.197).add(.016).mul(hanging).mul(drag);
  const shift=push.mul(wave.mul(.48).add(.83));
  // Both folds pass over the same timber at v<=0. Wind lifts the free
  // edge by approximately half the square of the angle of deflection.
  m.localPositionNode=p.add(vec3(shift.mul(.11),shift.mul(shift).div(hanging.mul(2).add(.12)),shift));
  const data=scan('hessian_380',coord.div(.413));
  const yarn=clamp(dot(data.albedo,vec3(1.013,1.354,1.629)),.54,1.374);
  const wash=tslNoise2(coord.mul(vec2(8.33,1.82))).mul(.241).add(.873);
  // A resist-dyed ring on the selvedge, faded with the weave at distance.
  const local=fract(coord.mul(10)).sub(.5);
  const ring=length(local);
  const width=fwidth(ring);
  const band=smoothstep(.112,.19,ring).mul(float(1).sub(smoothstep(.235,.29,ring)));
  const selvedge=float(1).sub(smoothstep(.073,.098,coord.x));
  const print=band.mul(selvedge).mul(float(1).sub(smoothstep(.063,.296,width)));
  m.colorNode=vec3(mix(yarn.mul(wash),1.967,print).mul(drag));
  m.normalNode=normalMap(vec3(data.xy.mul(.5).add(.5),1),vec2(.753));
  m.roughnessNode=data.roughness.mul(.516).add(.426).sub(rain.mul(.235));
  return m;
}

function pole(m,x,y,z,h,r){
  m.part(stick,oak,x,y+h*.5,z,r,h,r);
  for(let i=1;i<h/.731;i++)m.part(collar,pine,x,y+i*.693,z,r*1.054,.048,r*1.054);
  const size=r*1.68;
  m.box(0x817e6a,x,y+.117,z,size*2,.235,size*2);
  for(let i=0;i<3;i++)m.part(collar,light,x,y+h-.059-i*.031,z,r*1.076,.025,r*1.076);
}

export function hangingLine(shop,seed=0){
  const m=architecturalMesh(),pos=[],rgb=[],tex=[],faces=[];
  const tone=new THREE.Color(),contrast=new THREE.Color(0xe9d9ad);
  function fold(cx,y,z,r,w,h,back,dye,id){
    const nx=shop?36:26,ny=shop?30:16,k=pos.length/3;
    const angle=cos(id*3.6)*.047,offset=cos(id*5)*.066;
    // Follow the rounded top of the rail, then let the near and
    // returning sides form separate curtains of different lengths.
    for(let row=-7;row<=ny;row++){
      const pinned=row<0&&row>=-4;
      const a=row<0?(1+row*.25)*PI:PI;
      const v=row< -4?(-4-row)*back/3:row>0?row*h/ny:0;
      const side=row< -4?-1:1;
      for(let j=0;j<=nx;j++){
        const u=j/nx,t=v/h;
        const lift=shop?.213:.096;
        const bend=t*(2-t), gain=1-Math.exp(-8*t),phase=u*19.42+t*2.16+id;
        const flute=.053*cos(phase)+.029*cos(u*35.73-id-t)+.018*cos(u*56.77+id*.53);
        const roll=.074*cos(t*4.79+id*.73+u*2.3);
        const x=cx+(u-.5)*w*(1-bend*.059)+offset*t+flute*t*.61;
        const fall=v*(1-.017*gain)-bend*(angle*(u-.47)+flute*.31);
        const pz=pinned?r*-cos(a):side*(r+.047*gain+lift*bend)+flute*gain+roll*bend;
        pos.push(x,y+(pinned?r*Math.sin(a):0)-fall,z+pz);
        tex.push(w*u,v);
        const dist=Math.min(u*w,(1-u)*w),hem=row===ny||row===-7;
        tone.setHex(dye);
        if(hem||dist<.018)tone.lerp(contrast,.412);
        else if(dist<.089)tone.multiplyScalar(.674);
        const light=.91+.124*cos(phase-1)*gain+.079*cos(u*36+t*3)+.044*cos(t*11+u*5);
        tone.multiplyScalar((pinned?.842:side<0?.641:1)*light);
        rgb.push(tone.r,tone.g,tone.b);
        if(j&&row> -7){
          const q=k+(row+7)*(nx+1)+j;
          faces.push(q-nx-2,q-1,q-nx-1,q-nx-1,q-1,q);
        }
      }
    }
  }

  const width=shop?17:4.2,h=shop?6.132:2.219,r=shop?.077:.044;
  for(const z of shop?[-1.8,4]:[0]){
    const row=z>0?3:seed*3;
    for(const x of shop?[-8.5,0,8.5]:[-2.1,2.1]){
      const rad=shop?.112:.051;
      pole(m,x,0,z,h+.23,rad);
      if(shop)for(const side of [-1,1]){
        if(x*side>0)continue;
        m.strut([x,h-.862,z],[x+side*.834,h-.024,z],.083,.086,pine);
      }
    }
    m.part(stick,pine,0,h,z,r,width+.37,r,0,0,PI/2);
    const count=shop?5:3,colors=shop?silk:linen;
    for(let i=0;i<count;i++){
      // Keep the middle post in the gap between bolts.
      const cx=shop?[-6.681,-3.361,1.317,4.119,6.812][i]:(i-1)*1.226;
      const id=i+row;
      const w=shop?1.825+.165*cos(id*4.79):[1.03,.827,1.022][i];
      const drop=shop?3.714+.159*cos(id*2.37):[1.31,1.05,1.441][(i+seed)%3];
      fold(cx,h,z,r+.008,w,drop,shop?.612:.336,colors[id%colors.length],id+1);
      for(const s of [-1,1])m.box(light,cx+w*.374*s,h+.023,z,.029,.153,r*2+.043,0,0,s*.116);
    }
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(tex,2));
  g.setIndex(faces);
  g.computeVertexNormals();
  return {timber:m.finish(),linen:g};
}
