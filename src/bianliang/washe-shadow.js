import * as T from 'three/webgpu';
import {pose} from '../world/citizen-pose.js';
import {hold} from '../world/hand-prop.js';
import {stageY} from './washe-plan.js';
import {cloth} from './shadow-booth.js';
import {controls} from './puppet-rig.js';
import {snipeAndClam,fablePeriod} from './shadow-figures.js';
import {lanternScreen} from './lantern-screen.js';

const {PI,cos,sin}=Math;
const stick=new T.Vector3(0,.079,-.0657);
const step=T.MathUtils.smoothstep;


export function shadowPlay(root,site){
  const frame=new T.Group();
  frame.name='washe-shadow-screen';
  frame.position.set(site.x,stageY,site.z+cloth.z);
  root.add(frame);
  const lamp=lanternScreen(frame),cast=snipeAndClam(frame);
  const rods=controls(frame,8,.0091,0x74452a);
  const roles=[-1,1].map((s,k)=>({
    x:s*(k?.747:.831),z:cloth.z-.876,yaw:0,
    role:k?'string-master':'string-apprentice',clearance:[[0,.421,.326]],
  }));
  const pins=[
    [cast.head,-.062,-.056,-.11],[cast.wing,0,0,-.114],
    [cast.lower,0,0,-.122],[cast.upper,-.527,.15,-.119],
  ];
  const tip=new T.Vector3(),handle=tip.clone(),inverse=new T.Matrix4();
  function update(time,people){
    const t=(time%fablePeriod+fablePeriod)%fablePeriod;
    const a=t*PI*16/fablePeriod;
    lamp(t);
    cast.move(t);
    rods.begin();
    inverse.copy(frame.matrixWorld).invert();
    for(const [k,p] of people.entries()){
      const {x}=roles[k];
      const link=k?cast.lower:cast.body;
      pose(p,time,0,0,.041+.022*cos(a),.514*(link.position.x-x)+.086*sin(a),-.132+.174*sin(a*.5),0);
      for(let j=0;j<2;j++){
        const s=j?-1:1;
        const [piece,u,v,w]=pins[k*2+j];
        tip.set(u,v,w).applyMatrix4(piece.matrixWorld).applyMatrix4(inverse);
        handle.set(x+.167*s+.141*(tip.x-x),1.246+.176*(tip.y-1.54)+.031*sin(a),
          -.476+.044*cos(a+s));
        // A short upright handle pivots under the long bamboo lever.
        hold(p,j,handle.x-x,handle.y,handle.z+.876,0,1,.042,null,0,-.812,stick);
        const {x:dx,y,z}=handle;
        rods.link(frame,dx,y-.094,z-.003948,frame,dx,y+.094,z+.003948);
        rods.link(frame,dx,y+.094,z+.003948,piece,u,v,w);
      }
    }
  }
  return {roles,cast,rods,update,stick,applause:time=>{
    const t=(time%fablePeriod+fablePeriod)%fablePeriod;
    return step(t,10.597,11.302)-step(t,13.28,14.193);
  }};
}
