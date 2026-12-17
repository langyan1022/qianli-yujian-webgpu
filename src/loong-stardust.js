import * as THREE from 'three/webgpu';
import { Fn, vec3, vec4, dot, smoothstep, normalize, modelWorldMatrix, cameraPosition, float, uniformArray, sin, cos, mix, floor, int, fract, clamp } from 'three/tsl';
import {sculptDragon} from './spectrum-loong-sculpt.js';
import {createInstancedParticleSprite, tslSoftParticleMask} from './tsl/material-base.js';

// Adaptation of Spectrum / dragon-phoenix / spine.vert. Stable seeds form a
// cloud inside the body and arcs along each scale. Only the spine crosses the
// CPU/GPU boundary each frame. Particle motion runs in the vertex stage.
function random(x) {
  x = Math.imul(x ^ (x >>> 16), 0x7feb352d);
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

export function createLoongStardust(frames, {uTime,uIntensity}) {
  const bodyCount = 32000, dots = 11, count = bodyCount + 18*69*dots;
  const positions = new Float32Array(count*3);
  const fire = new Float32Array(count*3);
  const spine = frames.map(f => f.p);
  const axisY = frames.map(()=>new THREE.Vector3()), axisX=frames.map(()=>new THREE.Vector3());
  const centers = uniformArray(spine,'vec3');
  const up = uniformArray(axisY,'vec3'), side = uniformArray(axisX,'vec3');
  for(let k=0;k<count;k++){
    const a=random(k+334102), b=random(k+1378163), c=random(k+1103321);
    const h=random(k+910771), q=random(k+68235);
    let u=1-(1-q)**1.22, theta=a*2*Math.PI;
    let radius=.22+.74*b**.37+.13*(c-.5);
    let glow = .43+.27*c, drift=h**6;
    if (k>=bodyCount) {
      const mark=k-bodyCount, i=Math.floor(mark/dots)%18, j=Math.floor(mark/(18*dots));
      const s=2*((mark%dots)+b)/dots-1, arc=1-s*s;
      const axial=(j+.5*(i%2)+.66*arc+.058*(c-.5))/69;
      u=.019+.941*axial*(1.15-.15*axial);
      theta=.349066*(i+.515*s+.037*(c-.5));
      radius=1.014+.041*(h-.5);
      glow=.58+.55*arc;
      drift=0;
    }
    positions.set([u,theta,radius],k*3);
    fire.set([glow,drift,c],k*3);
  }
  const {sprite}=createInstancedParticleSprite({
    name:'loong-spine-gold', count, positions, extraAttributes:{fire:{array:fire,itemSize:3}},
    materialOptions:{toneMapped:false,depthWrite:false,fog:false,sizeAttenuation:true,blending:THREE.NormalBlending},
    buildNodes({attrs}) {
      const u=attrs.position.x, theta=attrs.position.y, seed=attrs.fire.z;
      const phase=u.mul(16).sub(uTime.mul(2.36));
      const shimmer=sin(seed.mul(125).add(u.mul(33)).sub(uTime.mul(3.7))).mul(.5).add(.5);
      const pose=Fn(()=>{
        const flow=sin(phase.add(theta.mul(3))).add(sin(phase.mul(2.24).sub(theta.mul(4))).mul(.38));
        const tendril=attrs.fire.y.mul(sin(phase.add(theta)).mul(.35).add(.65));
        const r=attrs.position.z.add(flow.mul(.054)).add(tendril.mul(.82));
        const angle=theta.add(flow.mul(.052)).add(tendril.mul(.26));
        const t=clamp(u.mul(frames.length-1),0,frames.length-1.001);
        const i=int(floor(t)), f=fract(t);
        const sample=nodes=>mix(nodes.element(i),nodes.element(i.add(1)),f);
        return sample(centers).add(sample(side).mul(sin(angle).mul(r))).sub(sample(up).mul(cos(angle).mul(r)));
      })();
      return {
        positionNode:pose,
        sizeNode:float(.036).add(seed.mul(.038)).add(shimmer.mul(.012)),
        colorNode:mix(vec3(.77,.24,.032),vec3(1.48,.99,.55),seed.mul(.75).add(shimmer.mul(.25))),
        opacityNode:clamp(tslSoftParticleMask(.97).mul(attrs.fire.x).mul(shimmer.mul(.72).add(.59)).mul(uIntensity),0,1),
      };
    },
  });
  sprite.renderOrder=10;
  return {sprite,update(){
    for(let j=0;j<frames.length;j++){
      const f=frames[j],u=j/(frames.length-1);
      axisY[j].copy(f.up).multiplyScalar(f.radius);
      axisX[j].copy(f.side).multiplyScalar(f.radius*(1+.19*Math.exp(-((u-.18)**2)*60)));
    }
  }};
}


// 原气运金龙的头、下颌、两组三节须和四爪全部用同一套粒子骨骼。
// 顶点着色器插值骨骼，CPU 每帧只写 12 个矩阵。
export function createLoongSculptDust(bones, {uTime,uIntensity}) {
  const {count,positions,skin,tint,fire} = sculptDragon();
  const palette = uniformArray(bones,'mat4');
  const {sprite} = createInstancedParticleSprite({
    name:'loong-gilded-dust', count, positions,
    extraAttributes:{
      skin:{array:skin,itemSize:4},
      tint:{array:tint,itemSize:4},
      fire:{array:fire,itemSize:4},
    },
    materialOptions:{toneMapped:false,depthWrite:false,fog:false,sizeAttenuation:true,blending:THREE.NormalBlending},
    buildNodes({attrs}) {
      const seed = attrs.fire.z;
      const shimmer = sin(uTime.mul(4.11).add(seed)).mul(.5).add(.5);
      const pose = Fn(()=>{
        const wave = uTime.mul(3.62).add(attrs.fire.y);
        const flutter = vec3(0,sin(wave),cos(wave.mul(.86))).mul(attrs.skin.w.mul(.081));
        const local = vec4(attrs.position.add(flutter),1);
        const a = palette.element(int(attrs.skin.x)).mul(local);
        const b = palette.element(int(attrs.skin.y)).mul(local);
        return mix(a.xyz,b.xyz,attrs.skin.z);
      })();
      // 双眼只显示朝镜头一侧，避免穿过空心头骨看见背后的瞳孔。
      const facing = Fn(()=>{
        const head = modelWorldMatrix.mul(palette.element(0));
        const p = head.mul(vec4(1,-.16,0,1)).xyz;
        const outward = normalize(head.mul(vec4(0,0,1,0)).xyz);
        const view = normalize(cameraPosition.sub(p));
        return smoothstep(-.37,-.02,dot(outward,view).mul(attrs.fire.w));
      })();
      // 亮芯外保留一圈暖琥珀色，在明亮的阵盘上也能辨认角、眉、唇缘和龙须。
      const point = tslSoftParticleMask(.83);
      const stroke = smoothstep(1.6,2.4,attrs.tint.w);
      const rim = stroke.mul(float(1).sub(smoothstep(.18,.49,point)));
      const pigment = mix(attrs.tint.xyz,vec3(.78,.215,.019),rim);
      return {
        positionNode:pose,
        sizeNode:attrs.fire.x.mul(shimmer.mul(.24).add(.98)).mul(facing),
        colorNode:pigment.mul(shimmer.mul(.28).add(.88)),
        opacityNode:clamp(point.mul(attrs.tint.w)
          .mul(shimmer.mul(.36).add(.76)).mul(uIntensity),0,1),
      };
    },
  });
  sprite.renderOrder = 12;
  return sprite;
}
