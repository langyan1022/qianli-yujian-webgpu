import test from 'node:test';
import assert from 'node:assert/strict';
import {Matrix4,Vector3} from 'three/webgpu';
import {isInsideUrbanCityZone} from '../src/world/urban-zones.js';
import {fitPatch,swardGeometry} from '../src/world/sward.js';

test('grass can reach the outside of the moat without moving city limits for farm animals',()=>{
  for(const [x,z] of [[197,1001],[44,861],[309,891],[157,770]]){
    assert.equal(isInsideUrbanCityZone(x,z),true);
    assert.equal(isInsideUrbanCityZone(x,z,true),false);
  }
  for(const [x,z] of [[59,830],[178,920],[297,886],[112,787],[138,985],[4400,1128]]){
    assert.equal(isInsideUrbanCityZone(x,z,true),true);
  }
});

test('the grass patch follows a sloping tangent plane after arbitrary rotation',()=>{
  const m=new Matrix4(),p=new Vector3();
  const g=swardGeometry();
  for(const a of Object.values(g.attributes))assert.ok(a.array.every(Number.isFinite));
  assert.ok(g.index.count/3<620);
  for(let i=0;i<12;i++){
    fitPatch(m,30,15,998,i*.54,.6+i*.031,.8,.257,-.129);
    for(let j=-1;j<=1;j+=.2){
      p.set(j,0,1-j*j).applyMatrix4(m);
      assert.ok(Math.abs(p.y-(15+.257*(p.x-30)-.129*(p.z-998)))<1e-9);
    }
  }
});
