import test from 'node:test';
import assert from 'node:assert/strict';
import {MathUtils,PerspectiveCamera,Vector3} from 'three/webgpu';
import {captureFlightView,blendFlightView,closeToRider} from '../src/portal/flight-camera.js';

function gaze(p,angle,radius,fov=62) {
  const [x,y,z]=p, camera=new PerspectiveCamera(fov);
  camera.position.set(x+radius*Math.sin(angle),y+4,z+radius*Math.cos(angle));
  camera.lookAt(x,y+2,z);
  return camera;
}

test('起阵时绕过主角，反向机位也不会穿过头部或丢失中心',()=>{
  const a=[-183,56,154],b=[-182,59,148];
  const camera=gaze(a,0,13,71);
  const start=captureFlightView(camera,a);
  for (let i=0;i<=90;i++) {
    const t=MathUtils.smootherstep(i,0,90);
    const p=a.map((k,j)=>MathUtils.lerp(k,b[j],t));
    const shot=gaze(p,Math.PI,19);
    blendFlightView(shot,p,start,t);
    const dx=shot.position.x-p[0],dz=shot.position.z-p[2];
    assert.ok(Math.abs(Math.hypot(dx,dz)-(13+6*t))<1e-6);
    assert.ok(!closeToRider(shot,p));
    const facing=shot.getWorldDirection(new Vector3());
    const expected=new Vector3(p[0],p[1]+2,p[2]).sub(shot.position).normalize();
    assert.ok(facing.dot(expected)>.9999);
    assert.ok(Math.abs(shot.fov-(71-9*t))<1e-6);
  }
});

test('从正负 π 两侧换机位，镜头走短弧，落地前对齐游玩视角',()=>{
  const p=[0,55,111],a=gaze(p,Math.PI-.05,13),b=gaze(p,-Math.PI+.05,17,68);
  const start=captureFlightView(a,p);
  const first=b.clone();
  blendFlightView(first,p,start,0);
  assert.ok(first.position.distanceTo(a.position)<1e-8);
  assert.ok(first.quaternion.angleTo(a.quaternion)<1e-6);
  const middle=b.clone();
  blendFlightView(middle,p,start,.5);
  assert.ok(middle.position.z<p[2]-14.99);
  const last=b.clone();
  blendFlightView(last,p,start,1);
  assert.deepEqual(last.position,b.position);
  assert.deepEqual(last.quaternion.toArray(),b.quaternion.toArray());
  assert.equal(last.fov,b.fov);
});

test('第一人称前后收放时近眼区隐藏骑者，不会绕到剑尖一面',()=>{
  const p=[1,10,2],eye=new PerspectiveCamera(70);
  eye.position.set(1,11.64,1.78);
  const far=gaze(p,0,12);
  const from=captureFlightView(eye,p);
  assert.ok(closeToRider(eye,p));
  for(const t of [0,.05,.5,.8,1]) {
    const shot=far.clone();
    blendFlightView(shot,p,from,t);
    assert.ok(Math.abs(shot.position.x-1)<1e-9);
    assert.equal(closeToRider(shot,p),t<.1);
    const back=eye.clone();
    blendFlightView(back,p,captureFlightView(far,p),1-t);
    assert.ok(shot.position.distanceTo(back.position)<1e-7);
    assert.ok(shot.quaternion.angleTo(back.quaternion)<1e-6);
  }
});
