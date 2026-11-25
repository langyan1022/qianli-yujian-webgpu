import * as THREE from 'three/webgpu';
import {
  createGateRingTSLMaterial,
  createGateCoronaTSLMaterial,
  createGateDustSprite,
} from './tsl/vfx-flight-aura-node.js';

const PASS_DURATION=.9;
const DUST_COUNT=22;

export class FlightGates {
  constructor(scene,course){
    if(!Array.isArray(course)||course.length===0)throw new TypeError('Flight gates require a nonempty course.');
    this.root=new THREE.Group();this.root.name='flight-gates';scene.add(this.root);
    this.clock=0;this.index=0;this.phase='ready';this.gates=[];
    const ringGeometry=new THREE.TorusGeometry(1,.1,8,112);
    const coronaGeometry=new THREE.RingGeometry(.67,1.48,160,8);
    const dustPositions=new Float32Array(DUST_COUNT*3);
    for(let i=0;i<DUST_COUNT;i++){
      dustPositions[i*3]=i*2.3999632297;
      dustPositions[i*3+1]=(i*.61803398875)%1;
      dustPositions[i*3+2]=(i*.41421356237)%1;
    }
    for(let i=0;i<course.length;i++){
      const target=course[i],spec=target.gate;
      if(!spec||!Number.isFinite(spec.width)||spec.width<=0||!Number.isFinite(spec.height)||spec.height<=0)throw new RangeError(`Gate ${target.id} requires positive width and height radii.`);
      if(!Array.isArray(spec.normal)||spec.normal.length!==3||!spec.normal.every(Number.isFinite)||Math.abs(spec.normal[1])>1e-6||Math.hypot(spec.normal[0],spec.normal[2])<1e-6)throw new TypeError(`Gate ${target.id} requires a horizontal normal.`);
      if(!Array.isArray(target.position)||target.position.length!==3||!target.position.every(Number.isFinite))throw new TypeError(`Gate ${target.id} requires a finite position.`);
      const group=new THREE.Group();group.name=`flight-gate-${target.id}`;group.position.set(target.position[0],target.position[1]+1.1,target.position[2]);group.rotation.y=Math.atan2(spec.normal[0],spec.normal[2]);this.root.add(group);
      const radius=new THREE.Vector2(spec.width,spec.height),tube=THREE.MathUtils.clamp(Math.min(spec.width,spec.height)*.006,.018,.055);
      const coreMaterial=createGateRingTSLMaterial(radius,tube,0,i*.73);
      const haloMaterial=createGateCoronaTSLMaterial(radius,i*.73);
      const dustBuilt=createGateDustSprite(dustPositions,radius,i*.73);
      const core=new THREE.Mesh(ringGeometry,coreMaterial),halo=new THREE.Mesh(coronaGeometry,haloMaterial),dust=dustBuilt.sprite;
      core.name='gate-gold-outline';halo.name='gate-soft-halo';dust.name='gate-drifting-dust';
      halo.renderOrder=2;core.renderOrder=3;dust.renderOrder=4;
      core.frustumCulled=false;halo.frustumCulled=false;dust.frustumCulled=false;
      group.add(halo,core,dust);
      this.gates.push({root:group,core,halo,dust,materials:[coreMaterial,haloMaterial,dust.material],intensity:i===0?1:i===1?.17:0,passedAt:-1,passIntensity:0});
    }
    this.update(0,0,{phase:'ready',index:0});
  }

  update(dt,time,challengeState){
    if(!Number.isFinite(dt)||dt<0)throw new RangeError('Gate animation dt must be finite and nonnegative.');
    const {index,phase}=challengeState;
    if(!Number.isInteger(index)||index<0||index>this.gates.length)throw new RangeError('Gate progress is outside the course.');
    if(index<this.index||(phase==='ready'&&this.phase!=='ready')){
      this.clock=0;
      for(let i=0;i<this.gates.length;i++){
        const gate=this.gates[i];gate.passedAt=-1;gate.passIntensity=0;gate.intensity=i===index?1:i===index+1?.17:0;
      }
    }
    this.clock+=dt;
    if(index>this.index){
      for(let i=this.index;i<index;i++){
        this.gates[i].passedAt=this.clock;
        this.gates[i].passIntensity=Math.min(1,this.gates[i].intensity);
      }
    }
    this.index=index;this.phase=phase;this.root.visible=phase==='ready'||phase==='running'||phase==='finished';
    for(let i=0;i<this.gates.length;i++){
      const gate=this.gates[i],passed=gate.passedAt>=0;
      let progress=0;
      if(passed){
        progress=THREE.MathUtils.clamp((this.clock-gate.passedAt)/PASS_DURATION,0,1);
        gate.intensity=gate.passIntensity*(1-progress)*(1-progress);
      }else{
        const target=i===index?1:i===index+1?.17:0;
        gate.intensity=THREE.MathUtils.lerp(gate.intensity,target,1-Math.exp(-7*dt));
      }
      const expansion=1+progress*(2-progress)*.18;
      gate.root.scale.set(expansion,expansion,1);
      gate.root.visible=this.root.visible&&gate.intensity>.002&&(passed?progress<1:i===index||i===index+1);
      for(const material of gate.materials){material.uniforms.uTime.value=this.clock;material.uniforms.uIntensity.value=gate.intensity;}
      gate.dust.material.uniforms.uPassed.value=progress;
    }
  }
}


