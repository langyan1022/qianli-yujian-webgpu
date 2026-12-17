import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {stoneSpanGeometry,stoneIntrados} from '../src/bianliang/canal-bridges.js';
import {canalArches,stoneBridgeYAt,stoneDeck} from '../src/bianliang/creek-crossings.js';

test('每种石桥的拱洞留出行水净高，实际桥面与双向通行高度相同',()=>{
  const seen=new Set();
  const surface=new T.MeshBasicMaterial({side:T.DoubleSide});
  const probe=new T.Raycaster();
  probe.ray.direction.set(0,-1,0);
  for(const p of canalArches){
    const key=[p.channel,p.shore,p.axial].join('/');
    for(let i=-35;i<=35;i++){
      const u=p.half*i/35;
      const y=stoneBridgeYAt(p.x+(p.alongZ?u:0),p.z+(p.alongZ?0:u));
      assert.ok(Math.abs(y-stoneDeck(p,u))<1e-5,key+' walk '+u);
    }
    if(seen.has(key))continue;
    seen.add(key);
    const bridge=new T.Mesh(stoneSpanGeometry(p),surface);
    const {opening}=stoneIntrados(p);
    for(let i=-35;i<=35;i++){
      const u=p.half*i/35;
      probe.ray.origin.set(u,8,1.13);
      const hits=probe.intersectObject(bridge);
      assert.ok(hits.length,key+' open seam '+u);
      const top=hits[0].point.y,bottom=hits.at(-1).point.y;
      assert.ok(Math.abs(top-stoneDeck(p,u))<1e-5,key+' collision '+u);
      assert.ok(top-bottom>.48,key+' thin span '+u);
      if(Math.abs(u)<opening*.74)assert.ok(bottom>p.water+.5,key+' blocked waterway');
      if(!i)assert.ok(bottom>p.water+1.3,key+' submerged crown');
    }
    bridge.geometry.dispose();
  }
  surface.dispose();
  assert.ok(seen.size>=7);
});
