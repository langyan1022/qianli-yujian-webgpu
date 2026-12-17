import test from 'node:test';
import assert from 'node:assert/strict';
import {Box3,Group,Raycaster,Vector3} from 'three/webgpu';
import {archStoneKit,stoneCourse} from '../src/world/ashlar-bridge.js';
import {assignCanalFerry,canalRuns,qingxiCanal,sailCanal} from '../src/world/canal-runs.js';
import {createBoat,createBoatMaterials} from '../src/boat.js';

function crossing({x=178,z=830.8,rise=2.35,span=18.4,width=9.3,start=3.16,end=3.18,east=false}={}){
  const samples=Array.from({length:25},(_,j)=>{
    const t=j/24,u=t*span;
    return [east?x+u:x,start+(end-start)*t+Math.sin(t*Math.PI)*rise,east?z:z+u];
  });
  const group=new Group(),lamps=[];
  const kit=archStoneKit(group,lamps);
  const surface=kit.add(samples,width,east,'test-bridge');
  const cull=kit.finish();
  group.updateMatrixWorld(true);
  return {group,lamps,cull,surface,course:stoneCourse(samples,width)};
}

test('石桥坡顶、坡脚和反向高差下均不穿过通行面，灯杆都在栏外',()=>{
  for(const config of [{},{span:22.7,width:9.2,rise:2.48,east:true},{span:15.6,width:3.6,rise:1.72},
    {span:22.7,width:9.2,rise:2.45,start:4.02,end:7.58},{span:22.7,width:9.2,rise:2.45,start:7.58,end:4.02}]){
    const {group,lamps,cull,surface,course}=crossing(config);
    const {dx,dz,edge,level,run,total}=course;
    for(let i=1;i<total*24;i++){
      const u=i/24;
      assert.ok(course.vault(u)<level(u)-.409);
    }
    const pos=surface.geometry.attributes.position;
    assert.ok(pos.array.every(Number.isFinite));
    const lateral=(x,z)=>(x-178)*dz-(z-830.8)*dx;
    let top=0;
    for(let i=0;i<pos.count;i++){
      const x=pos.getX(i),z=pos.getZ(i);
      if(Math.abs(lateral(x,z))>edge-.35)continue;
      const u=((x-178)*dx+(z-830.8)*dz)*total/run;
      const h=pos.getY(i)-level(u);
      assert.ok(h<.019);
      if(h>.01)top++;
    }
    assert.ok(top>200);
    assert.equal(lamps.length,4);
    for(const [x,,z] of lamps)assert.ok(Math.abs(lateral(x,z))>edge+.6);
    const tips=group.getObjectByName('qingxi-balustrade-buds');
    cull(new Vector3(300,1,800));assert.equal(tips.count,0);
    cull(new Vector3(178,4,841));assert.equal(tips.count,18);
  }
});

test('清溪州桥按渡船往返路径核对拱腹净高，船篷、船夫和长篙一起计算',()=>{
  const {surface}=crossing({start:3.1859143,end:3.1592022});
  const run=canalRuns(qingxiCanal())[2];
  const boat=createBoat(createBoatMaterials(),{canopy:true,action:'pole'});
  boat.scale.setScalar(.86);
  assignCanalFerry(run,boat);
  const ray=new Raycaster(new Vector3(),new Vector3(0,1,0),0,11);
  const span=Array.from({length:101},(_,i)=>{
    const z=837.5+i*.05;
    ray.ray.origin.set(178,0,z);
    const hit=ray.intersectObject(surface,false)[0];
    assert.ok(hit,'拱券缺口 '+z);
    return [z,hit.point.y];
  });
  const box=new Box3();
  let count=0;
  for(let i=0;i<190;i++){
    sailCanal(run,2*run.half*i/190,null);
    if(Math.abs(boat.position.x-178)>9)continue;
    boat.updateMatrixWorld(true);
    box.setFromObject(boat,true);
    if(box.max.x<173.03||box.min.x>182.97)continue;
    assert.ok(box.min.z>837.5&&box.max.z<842.5);
    const ceiling=span.filter(([z])=>z>box.min.z-.05&&z<box.max.z+.05);
    assert.ok(ceiling.length>12);
    for(const [,bottom] of ceiling) assert.ok(bottom-box.max.y>1.65);
    count++;
  }
  assert.ok(count>32);
});
