import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Box3,Group,Mesh,Object3D,Vector3} from 'three/webgpu';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {coachSeat,wheelTracks,advanceAxle} from '../src/world/coach-dimensions.js';
import {prepareHorses} from '../src/world/stable-horses.js';
import {mountPlayerTeam} from '../src/world/player-coach.js';
import {courtyardActors} from './helpers/courtyard-actors.js';

const root=new URL('../public/assets/carriages/',import.meta.url);
const spec=JSON.parse(readFileSync(new URL('manifest.json',root),'utf8'));
const bin=path=>Uint8Array.from(readFileSync(new URL(path,root))).buffer;
async function readCoach(id) {
  const gltf=new GLTFLoader();
  // Inspect the binary data using the same parser as the game. The three
  // shared image files are checked independently of GPU texture decoding.
  gltf.register(parser=>({
    name:'CoachTest',
    loadMaterial(idx) {
      const {images,materials}=parser.json;
      for(const image of images)assert.ok(readFileSync(new URL(image.uri,root)).length>10000);
      assert.ok(materials[idx].extras.coachWheelMask);
      delete materials[idx].normalTexture;
      delete materials[idx].pbrMetallicRoughness;
      return parser.loadMaterial(idx);
    },
  }));
  return (await gltf.parseAsync(bin(id+'.glb'),'')).scene.children[0];
}

test('六款车的轮箍、辐条、轮毂逐面转动，车身和车辕稳固，轮径及轴距符合标注',async()=>{
  for(const [id,cfg] of Object.entries(spec.carriages)){
    const {geometry:g}=await readCoach(id);
    const {position,normal,uv,_wheel:mask}=g.attributes;
    assert.ok(mask);
    const ix=g.index.array;
    assert.equal(ix.length/3,cfg.tris);
    let parts=0,outer=0,badNormal=0;
    const a=new Vector3(),b=new Vector3(),c=new Vector3(),box=new Box3();
    for(let i=0;i<ix.length;i+=3){
      const p=ix[i],q=ix[i+1],r=ix[i+2];
      const hit=mask.getX(p)+mask.getX(q)+mask.getX(r);
      assert.ok(hit===0||hit===3,id+' splits triangle '+i/3);
      const dye=j=>Number(uv.getX(j)>.5&&uv.getY(j)>.5);
      assert.equal((dye(p)+dye(q)+dye(r))%3,0);
      a.fromBufferAttribute(position,p);
      b.fromBufferAttribute(position,q).sub(a);
      c.fromBufferAttribute(position,r).sub(a);
      assert.ok(b.cross(c).lengthSq()>1e-18);
      if(hit)parts++;
    }
    for(let j=0;j<position.count;j++){
      if(Math.abs(a.fromBufferAttribute(normal,j).length()-1)>.001)badNormal++;
      a.fromBufferAttribute(position,j);
      if(!mask.getX(j))continue;
      box.expandByPoint(a);
      outer=Math.max(outer,Math.hypot(a.y-cfg.wheelCenterY,a.z-cfg.wheelCenterZ));
    }
    assert.equal(badNormal,0);
    assert.ok(parts>2000&&parts<cfg.tris);
    assert.ok(Math.abs(outer-cfg.wheelRadius)<1e-5);
    assert.ok(Math.abs(cfg.wheelCenterY-outer)<1e-5);
    assert.ok(Math.abs(box.max.x+box.min.x)<.0001);
    assert.ok(box.max.x>wheelTracks[id]);
    const [,z,x,y]=coachSeat(id);
    assert.ok(z<1.1&&x<.66&&y>.6);
  }
});

test('车轮随实际前进和倒退滚动，停车不空转，跳转不补走远路',()=>{
  for(const size of [.997,1.267])for(const cfg of Object.values(spec.carriages)){
    const state={phase:.04};
    const advance=x=>advanceAxle(state,x,0,1,0,cfg.wheelRadius,size);
    advance(0);
    const r=cfg.wheelRadius*size;
    for(let i=1;i<=36;i++)advance(Math.PI*r*i/18);
    assert.ok(Math.abs(state.wheelAngle-state.phase)<1e-12);
    const final=Math.PI*r*2;
    advance(final+.61);
    const rolled=state.wheelAngle;
    advance(final+.61);
    assert.equal(state.wheelAngle,rolled);
    advance(final);
    assert.ok(Math.abs(state.wheelAngle-state.phase)<1e-12);
    advance(710);
    assert.ok(Math.abs(state.wheelAngle-state.phase)<1e-12);
  }
});

test('玩家敞车在坡上转弯、停车和倒车时车夫与车身同向，座位与玩家绑定',async()=>{
  const people=await courtyardActors(),id='carriage-noble-pavilion';
  const model=await readCoach(id);
  const horses=prepareHorses(await new GLTFLoader().parseAsync(bin('../creatures/river-horse.glb'),''));
  const asset={root:new Group(),seat:new Object3D(),horseRig:{group:new Group()},
    driverGroup:new Group(),lanternPivot:new Group()};
  asset.seat.add(new Mesh());
  model.scale.setScalar(1.1);model.rotation.y=Math.PI;
  model.position.z=.46+1.1*spec.carriages[id].wheelCenterZ;
  const road=(x,z)=>.075*x+.053*z+13;
  asset.root.add(model);
  mountPlayerTeam(asset,model,{id,...spec.carriages[id]},horses,people,road);
  const {root:team,coach,passengers}=asset.team;
  assert.equal(asset.driverGroup.visible,false);
  assert.equal(asset.horseRig.group.visible,false);
  assert.equal(asset.seat.children[0].visible,false);
  const at=new Vector3(),p=new Vector3();
  let phase,backed=0;
  for(let j=0,x=1415.4,z=653.8;j<185;j++){
    const time=j/60,yaw=.223*Math.sin(time);
    const speed=j<70?12.88:j<110?0:-3.2;
    if(!speed&&j>70)continue;
    x+=Math.sin(yaw)*speed/60;z-=Math.cos(yaw)*speed/60;
    asset.root.position.set(x,road(x,z),z);
    asset.root.rotation.set(-.044,-yaw,0,'YXZ');
    asset.syncTeam(1/60,time,speed);
    asset.root.updateMatrixWorld(true);
    assert.ok(team.visible);
    assert.ok(coach.getWorldPosition(at).distanceTo(model.getWorldPosition(p))<.0001);
    assert.ok(coach.getWorldDirection(at).distanceTo(model.getWorldDirection(p))<.0001);
    assert.equal(passengers.people.length,0);
    if(speed<0&&asset.team.phase<phase)backed++;
    phase=asset.team.phase;
  }
  assert.ok(backed>61);
  asset.root.visible=false;
  let seen=0;
  asset.root.traverseVisible(()=>seen++);
  assert.equal(seen,0);
});
