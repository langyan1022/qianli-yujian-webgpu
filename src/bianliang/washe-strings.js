import * as T from 'three/webgpu';
import {pose} from '../world/citizen-pose.js';
import {hold} from '../world/hand-prop.js';
import {architecturalMesh} from '../world/architectural-mesh.js';
import {controls} from './puppet-rig.js';
import {marionette} from './marionette.js';
import {playerLine,stageY} from './washe-plan.js';

const {sin,cos,PI}=Math;
export const stringPeriod=13.74;
const cycle=stringPeriod;
const width=.214;
const grip=new T.Vector3(0,.081,-.081);
const side=[1,-1];
const brass=0xe9a94d,lacquer=0x72251a,handle=0xbd894e;
const smooth=T.MathUtils.smoothstep;
function phrase(t,a,b,c,d){
  return smooth(t,a,b)-smooth(t,c,d);
}

function cross(){
  const {part,box,finish}=architecturalMesh(),pin=new T.CylinderGeometry(1,1,1,12);
  part(pin,handle,0,0,0,.021,.613,.021,0,0,PI/2);
  box(lacquer,0,-.011,.254,.036,.038,.606);
  box(handle,0,.005,.51,1.04,.027,.031);
  box(handle,0,.005,.044,.298,.024,.026);
  box(handle,0,.005,.371,.218,.024,.026);
  for(const s of side){
    for(const u of [.157,.272])part(pin,brass,s*u,0,0,.022,.017,.022,0,0,PI/2);
    for(const [x,z] of [[.49,.51],[.123,.044],[.067,.371]]){
      part(pin,brass,x*s,-.006,z,.012,.055,.012);
    }
  }
  return finish();
}

export function marionettes(root,site){
  const mat=new T.MeshStandardMaterial({vertexColors:true,roughness:.499});
  const beam=cross();
  const roles=[-1,1].map((s,i)=>({
    x:s*.942,z:playerLine-.816,yaw:0,
    role:i?'string-apprentice':'string-master',
    clearance:[[0,.418,.49],[0,.895,.596]],
  }));
  const pieces=roles.map(({x,z},i)=>{
    const frame=new T.Group();
    frame.name='washe-string-set';
    frame.position.set(site.x+x,stageY,site.z+z);
    root.add(frame);
    const bar=new T.Mesh(beam,mat);
    bar.name='washe-crossbar';
    bar.castShadow=bar.receiveShadow=true;
    frame.add(bar);
    const lines=controls(frame,8,.0021,0xdfc590);
    const puppet=marionette(frame,mat,i===1);
    return {frame,bar,lines,puppet};
  });
  const finger=new T.Vector3(),axis=new T.Vector3();
  function update(time,cast,shade){
    const t=(time%cycle+cycle)%cycle;
    const bow=phrase(t,1.03,1.85,2.28,3.093)+phrase(t,10.41,11.36,11.881,12.863);
    const greet=phrase(t,3.241,4.085,5.277,6.277);
    const dance=phrase(t,5.328,6.18,9.416,10.307);
    for(const [k,{frame,bar,lines,puppet}] of pieces.entries()){
      const p=cast[k],turn=k?-1:1;
      const a=t*PI*16/cycle+k*PI;
      const look=turn*(.286+.541*bow+.193*cos(2*PI*t/cycle));
      const wave=k?greet:phrase(t,3.858,4.733,5.913,6.429);
      const swing=.431*sin(a*.5-.424)+.415*sin(a)*dance;
      const hop=puppet.move(a,swing,bow,wave,look,dance);
      pose(p,time,0,0,.077+.046*bow+.025*cos(a),.138*turn+.136*swing,.356+.092*bow+.066*cos(a-.59),0);
      bar.position.set(.104*swing-.116*look,1.404-.062*k+.081*wave+.943*hop-.071*bow,.445+.044*sin(a*.5));
      bar.rotation.set(.118*bow+.042*sin(a*2),look*.49,
        .151*turn*wave-.111*sin(a)*dance+.039*cos(a));
      axis.set(-1,0,0).applyQuaternion(bar.quaternion);
      for(const [j,s] of side.entries()){
        finger.copy(bar.position).addScaledVector(axis,-s*width);
        hold(p,j,finger.x,finger.y,finger.z,axis.x*s,axis.y*s,axis.z*s,null,.538,-.683,grip);
      }
      lines.begin();
      for(const {s,wrist,shin} of puppet.limbs){
        lines.link(bar,s*.49,-.03,.51,wrist,s*.043,-.116,0);
        lines.link(bar,s*.123,-.03,.044,puppet.hips,s*.071,.018,-.119);
        lines.link(puppet.hips,s*.071,.018,-.119,shin,s*.028,-.102,-.052);
        lines.link(bar,s*.067,-.03,.371,puppet.head,s*(k?.103:.052),k?.341:.374,k?-.009:-.045);
      }
      shade?.add(frame.position.x+puppet.hips.position.x,stageY,frame.position.z+puppet.hips.position.z,.48,.396);
    }
  }
  return {roles,pieces,update,grip,width,
    applause:t=>phrase((t%cycle+cycle)%cycle,9.571,10.24,12.302,13.247)};
}
