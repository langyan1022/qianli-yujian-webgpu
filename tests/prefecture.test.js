import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {palaceHalls} from '../src/bianliang/palace-halls.js';
import {capitalPrefecture} from '../src/bianliang/prefecture.js';
import {hearing,notice} from '../src/bianliang/prefecture-plan.js';
import {palaceService} from '../src/bianliang/palace-service.js';
import {finalizeWalkableArchitectureSurfaces,resetStairAuditLog,sampleWalkableArchitectureY} from '../src/walkable-surfaces.js';
import {courtyardActors} from './helpers/courtyard-actors.js';

function court(){
  resetStairAuditLog();
  const root=new T.Group(),palaces=palaceHalls(root,null,[]);
  capitalPrefecture({groundAt:()=>2.6,palaces,staticGroup:root,addOrganicSongTree(){}});
  palaces.finish();
  root.updateMatrixWorld(true);
  finalizeWalkableArchitectureSurfaces();
  const surface=(x,z)=>sampleWalkableArchitectureY(x,z)??2.6;
  return {root,palaces,surface};
}

test('从两侧和正面走近开封府，门楼题字上下左右均露出梁外',()=>{
  const {palaces}=court();
  const ray=new T.Raycaster(),target=new T.Vector3();
  let boards=0;
  for(const {entry,plan} of palaces.landmarks){
    const b=plan.board;
    if(!b)continue;
    for(const side of b.reverse?[1,-1]:[1]){
      boards++;
      for(const dx of [-1.7,0,1.7])for(const h of [1.57,2.142]){
        const eye=entry.localToWorld(new T.Vector3(dx,h,side*(b.localZ+6.3)));
        for(let i=-2;i<=2;i++)for(let j=-1;j<=1;j++){
          entry.localToWorld(target.set(i*b.width*.222,b.localY+j*b.height*.382,side*b.localZ));
          ray.set(eye,target.clone().sub(eye).normalize());
          ray.far=eye.distanceTo(target)-.003;
          assert.equal(ray.intersectObject(entry,true).length,0,plan.label);
        }
      }
    }
  }
  assert.ok(boards>=2);
});

test('府内座席可问事，门外三榜能分读，鼓槌随手且击中鼓面才响',async()=>{
  const {root,palaces,surface}=court();
  const pack=Object.assign(await courtyardActors(),await courtyardActors('assets/humans/palace/manifest.json'));
  const duty=palaceService(root,palaces,surface,pack);
  const cam=new T.Vector3(-255,5.7,294.3);
  duty.update(0,12,cam);
  assert.equal(duty.clerks.length,8);
  assert.equal(duty.stats.writers,8);
  for(const {x,y,z,yaw,job} of duty.clerks){
    const a=x+1.948*Math.sin(yaw),b=z+1.948*Math.cos(yaw);
    assert.ok(Math.abs(surface(x,z)-y)<.001);
    const prompt=duty.nearby({position:[a,surface(a,b),b],yaw:-yaw});
    assert.equal(prompt?.kind.split('-').pop(),job);
  }
  for(const [offset,title] of [[-1.1,'招領'],[0,'開封府榜'],[1.06,'報修']]){
    const prompt=duty.nearby({position:[notice.x+offset,notice.y,notice.z+2.438],yaw:0});
    assert.equal(prompt?.kind,'court-notice');
    assert.ok(prompt.label.endsWith(title));
  }
  const {x,y,z,face}=hearing,player={position:[x,y,z+2.88],yaw:0};
  const hits=[],wrist=new T.Vector3(),grip=new T.Vector3(),tip=new T.Vector3();
  let now=0;
  const tick=t=>{now=t;duty.update(t,12,cam);};
  cam.set(x,y+2,z+4);
  duty.watch.setSound((a,b,c,delay,force)=>hits.push([now,c,force]));
  tick(0);
  const drum=duty.nearby(player);
  assert.equal(drum?.kind,'court-drum');
  assert.equal(duty.nearby({...player,yaw:Math.PI}),undefined);
  assert.equal(drum.respond(()=>{}),true);
  assert.equal(drum.respond(()=>{}),false);
  const {prop,rig,actor}=duty.watch.cast.keeper;
  for(let i=1;i<=3300;i++){
    const count=hits.length;
    tick(i/1000);
    actor.updateMatrixWorld(true);
    wrist.set(0,.085,-.032).applyMatrix4(rig.arms[0].wrist.matrixWorld);
    prop.getWorldPosition(grip);
    assert.ok(wrist.distanceTo(grip)<.0001);
    tip.set(0,0,.417).applyMatrix4(prop.matrixWorld);
    const gap=tip.z-.045-z-face;
    assert.ok(gap>-.0001);
    if(hits.length>count)assert.ok(Math.abs(gap)<.0001);
  }
  assert.deepEqual(hits,[[.784,z+face,.896],[1.464,z+face,.726],[2.357,z+face,1.07]]);
  tick(4);
  assert.equal(drum.respond(()=>{}),true);
  tick(8);
  assert.equal(hits.length,3);
  cam.x+=73;
  duty.update(8.1,22,cam);
  assert.equal(duty.nearby(player),undefined);
  assert.equal(actor.visible,false);
});
