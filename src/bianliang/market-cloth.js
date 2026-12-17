import * as THREE from 'three/webgpu';
import { clamp, dot, float, fract, fwidth, length, mix, normalMap, positionGeometry,
  sin, smoothstep, uv, vec2, vec3 } from 'three/tsl';
import { GLOBAL_WIND_UNIFORMS } from '../wind-field.js';
import { SongStandardNodeMaterial } from '../tsl/material-base.js';
import { scan } from '../tsl/surface-maps.js';
import { BOARDS } from './market-plan.js';

const {PI,cos,sin:sine}=Math;
const turn=PI*2;
const accent=0xdcb164,shadow=0x692525,red=0xa53830;

export function marketCloth(){
  const mat=new SongStandardNodeMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.874});
  mat.name='market-printed-silk';
  const p=positionGeometry,st=uv();
  const {uWindTime:t,uWindStrength:strength,uWindGust:gust,uRainIntensity:rain}=GLOBAL_WIND_UNIFORMS;
  const ripple=sin(t.mul(2.91).add(p.x.mul(2.478)).sub(p.z.mul(2.136)).add(p.y.mul(4.79)));
  const wind=strength.add(gust.mul(.343)).add(.13).mul(ripple.mul(.47).add(.54));
  // Tension in the paper canopy keeps the cloth taut over the ribs.
  // The hanging edge and the curtain below the knot have positive V.
  const shift=smoothstep(0,.5,st.y).mul(wind);
  mat.localPositionNode=p.add(vec3(shift.mul(.026),shift.mul(.009),shift.mul(.081)));
  const data=scan('hessian_380',st.div(.315));
  const weave=clamp(dot(data.albedo,vec3(.947,1.518,1.657)),.653,1.314);
  const local=fract(st.mul(4.75)).sub(.5),r=length(local);
  const loop=length(fract(local.mul(2)).sub(.5));
  const ink=smoothstep(.214,.25,loop).mul(float(1).sub(smoothstep(.287,.334,loop)));
  const pattern=ink.mul(.17).add(float(1).sub(smoothstep(.08,.135,r)).mul(.385));
  const fade=float(1).sub(smoothstep(.009,.049,fwidth(st.x).add(fwidth(st.y))));
  mat.colorNode=vec3(mix(weave,2.329,pattern.mul(fade)).mul(float(1).sub(rain.mul(.243))));
  mat.normalNode=normalMap(vec3(data.xy.mul(.5).add(.5),1),vec2(.619));
  mat.roughnessNode=data.roughness.mul(.398).add(.495).sub(rain.mul(.157));
  return mat;
}

export function umbrellaY(f){
  return 3.148+.672*(1-.271*f-.729*f*f);
}

// The roof is stretched over two round eave rails and a ridge pole.
// The two long free edges drop below the rails and can catch the wind.
export const boothRise=f=>3.923-.747*f-.153*sine(PI*f);
function clothBooth(grid,x,z,r,dye,type){
  for(const side of [-1,1]){
    grid(48,[0,.06,.13,.205,.297,.42,.545,.64,.746,.833,.916,.953,.982,1,
      1.03,1.12,1.29,1.66,1.845,1.897,1.973,2],(s,t,row,j)=>{
      const u=(s-.5)*2,f=Math.min(t,1),edge=t-f,a=PI*s*12;
      const wave=.54*cos(a)+.37*cos(a*3+.614)+.173*sine(5*a);
      const sag=.05*cos(u*PI*.837)**2+.021*wave;
      const width=(r+.118)*u;
      const depth=f*2.114+.017*wave+.024*sag+edge*(.033*wave+.048);
      const y=boothRise(f)-sag*sine(PI*f)-edge*(.281+.026*wave+.044*(1+cos(a))*.5);
      const tint=row===3||row===12||row===18||row===20?accent:
        row===14||row===21?shadow:type===2&&j%16<4?0xc3af88:dye;
      return [x+width,y,z+side*depth,s*2*r,(t-1)*(edge?.33:2.23),
        tint,.936+.038*wave+.041*cos(s*turn*6)];
    });
  }
}

export function fairDrapery(stalls,stage){
  const pos=[],tex=[],colors=[],idx=[];
  const color=new THREE.Color();
  function grid(columns,levels,point){
    const offset=pos.length/3;
    for(let i=0;i<levels.length;i++)for(let j=0;j<=columns;j++){
      const [x,y,z,u,v,dye,light]=point(j/columns,levels[i],i,j);
      pos.push(x,y,z);
      tex.push(u,v);
      color.setHex(dye).multiplyScalar(light);
      colors.push(color.r,color.g,color.b);
      if(i&&j){
        const k=offset+i*(columns+1)+j;
        idx.push(k-columns-2,k-columns-1,k-1,k-1,k-columns-1,k);
      }
    }
  }
  for(const {x,z,dye,r,awning} of stalls){
    if(awning){clothBooth(grid,x,z,r,dye,awning);continue;}
    grid(64,[.024,.089,.123,.289,.549,.763,.906,.94,.982,1,1.052,1.082,1.103],(t,f,i,j)=>{
      const a=t*turn,b=cos(a*16),u=Math.min(1,f);
      const sag=(1-b)*u*.5;
      const drop=f>1?(f-1)*r:0;
      const radius=u*r-.024*sag+drop*(.183-b*.076);
      const y=umbrellaY(u)-.042*sag-drop*(.72+.316*sag);
      const light=.873+.086*b+.065*cos(a*8)+.051*cos(a*7.0+z);
      const trim=i===1||i===7||i===12;
      const ink=i===0||i===9?0x70271b:trim?accent:dye;
      return [x+radius*sine(a),y,z+radius*cos(a),t*turn*r,(f-1)*r,ink,light*(j%8<4?.957:1.063)];
    });
  }
  if(stage){
    const yTop=5.282,drop=yTop-BOARDS-.026;
    for(const sign of [-1,1]){
      // Drawn-back side curtains. The folds converge into a tie then
      // open again under gravity. A free hem lifts in the breeze.
      grid(48,[0,.08,.171,.27,.372,.465,.542,.601,.633,.654,.703,.791,.886,.946,.967,.983,1],(s,t,row,col)=>{
        const below=t>.633;
        const fall=below?(t-.633)/.367:1-t/.633;
        const fan=Math.pow(fall,1.46);
        const phase=turn*(6*s+.056*sine(7*t+s*8));
        const width=.317+fan*(below?.769:1.269);
        const x=(3.63-width*s+fan*.214)*sign;
        const f=cos(phase)+.23*cos(phase*1.941+t*6);
        const y=yTop-t*drop+(below?.077*(1-cos(phase))*.5*fan:0);
        const z=-8.242+(.049+.095*fan)*f+.13*sine(2.64*t);
        const dye=row===8||row===14||col===48?accent:col===47||row===16?shadow:red;
        return [x,y,z,1.713*s,(t-.7)*drop,dye,.786+.148*f+.06*cos(phase-1.21)];
      });
    }
    // Three swags above the playing area share the height of the side ties.
    for(let k=-1;k<=1;k++){
      grid(32,[0,.129,.276,.417,.566,.657,.791,.861,.928,1],(u,v,row)=>{
        const a=u*PI,span=sine(a),d=.212+(.342+(k?0:.133))*span;
        const fold=cos(v*turn*3.25-.73*span);
        return [2.726*(k+u-.5),5.34-d*v,-7.974+.093*span+.059*fold,
          u*2.726,-1+v*.615,row===8?accent:row===9?shadow:red,.813+.207*fold];
      });
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(tex,2));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}
