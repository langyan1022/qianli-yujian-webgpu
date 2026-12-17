import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {skiffSection} from '../src/boat.js';
import {cityFleet,stowMast} from '../src/bianliang/city-boats.js';
import {crewDepthSamples} from '../src/bianliang/river-crew.js';
import {moor} from '../src/bianliang/moorings.js';
import {dock,berths} from '../src/bianliang/western-lakes.js';

const fleet=cityFleet(new T.MeshStandardMaterial());
const vec=(...args)=>new T.Vector3(...args);

test('进城只预备两种船夫的投影，不挪动真船或复制骨骼',()=>{
  const root=new T.Group();
  for(const action of ['row','pole','row'])root.add(fleet({canopy:true,action}));
  const first=root.children[0].userData.rig.skin;
  first.visible=false;
  const samples=crewDepthSamples(root);
  assert.equal(samples.children.length,2);
  const proxy=samples.children[0];
  assert.equal(proxy.skeleton,first.skeleton);
  assert.equal(proxy.geometry,first.geometry);
  assert.ok(proxy.visible&&!proxy.frustumCulled&&proxy.castShadow);
  assert.equal(proxy.layers.mask,1<<29);
  assert.ok(!first.visible&&first.layers.isEnabled(0)&&first.parent);
  assert.equal(root.children.length,3);
});

test('汴京舟子按真人身量撑篙与摇橹，手不离柄、脚不离板、篙不穿笠',()=>{
  for(const job of ['pole','row']){
    const pole=job==='pole';
    for(const s of [1.02,1.1,1.17,1.22,1.32,1.46,pole?1.68:1.65]){
      const b=fleet({canopy:true,action:job});
      b.scale.setScalar(s);
      b.position.set(-1637,.172,371);
      const {rig}=b.userData;
      if(s===1.68)stowMast(b);
      let deepest=0,highest=-10,raised=0;
      const start=vec(),end=vec();
      for(let i=0;i<=68;i++){
        const t=i/68,a=2*Math.PI*t;
        b.rotation.set(.032*Math.sin(2*a),a,.042*Math.cos(a),'YXZ');
        b.userData.animate(t/.143);
        b.updateMatrixWorld(true);
        const local=(o,x=0,y=0,z=0)=>rig.root.worldToLocal(o.localToWorld(vec(x,y,z)));
        assert.ok(Math.abs(rig.root.getWorldScale(vec()).x-1)<1e-6);
        const stance=[];
        for(let j=0;j<2;j++){
          const {fore}=rig.shoulders[j],side=(j?-1:1)*(pole?1:-1);
          const gap=local(fore,0,-.255).distanceTo(local(rig.hands[j].node,side*.065));
          assert.ok(gap<.004,[job,s,t,'wrist',gap].join(','));
          const foot=rig.legs[j].foot,heel=local(foot,0,-.078,-.045);
          assert.ok(heel.y>-.001&&heel.y<.079);
          stance.push(heel.y);
          raised=Math.max(raised,heel.y);
          for(const q of [heel,local(foot,0,-.052,.198)]){
            const width=skiffSection((q.z/s+4.05)/7.3)[0];
            assert.ok(width*s>Math.abs(q.x)+.049);
            assert.ok(pole?q.z/s<-.54:q.z/s>.91);
          }
        }
        assert.ok(Math.min(...stance)<.001);
        if(pole){
          rig.head.worldToLocal(rig.pole.getWorldPosition(start));
          rig.head.worldToLocal(rig.pole.localToWorld(end.set(0,3.6,0)));
          const u=(.024-start.y)/(end.y-start.y);
          if(u>=0&&u<=1){
            const hat=start.lerp(end,u);
            assert.ok(Math.hypot(hat.x,hat.z-.004)>.351);
          }
          if(s===1.68)assert.ok(b.worldToLocal(rig.head.getWorldPosition(vec())).x>0);
        }else{
          const grip=local(rig.oar,0,3.6),blade=local(rig.oar);
          const lock=vec(0,.442*s,3.02*s);
          const bearing=new T.Line3(grip,blade).closestPointToPoint(lock,true,vec());
          assert.ok(lock.distanceTo(bearing)<.001);
        }
        const tip=(rig.oar??rig.pole).getWorldPosition(vec()).y;
        deepest=Math.min(deepest,tip);
        highest=Math.max(highest,tip);
      }
      assert.ok(deepest<-.22);
      if(pole)assert.ok(highest>.17&&raised>.055);
      else assert.ok(highest<0,'橹叶离开水面 '+[s,highest]);
    }
  }
});

test('四条泊舟随水起伏，八根缆绳的陆端始终系在栈桥木桩上',()=>{
  for(const {x,z,size,side} of berths){
    const b=fleet({action:'moored'});
    b.scale.setScalar(size);
    b.position.set(x,.162,z);
    b.rotation.y=Math.PI;
    const update=moor(b,side);
    const lines=b.children.filter(o=>o.name==='boat-mooring');
    assert.equal(lines.length,2);
    assert.equal(b.userData.rig,undefined);
    for(let j=0;j<15;j++){
      b.position.y=.162+.03*Math.sin(j);
      b.rotation.z=.03*Math.cos(1.3*j);
      update();
      b.updateMatrixWorld(true);
      for(const [i,line] of lines.entries()){
        const p=line.geometry.attributes.position,tip=vec();
        for(let k=p.count-7;k<p.count-1;k++)tip.add(vec().fromBufferAttribute(p,k));
        line.localToWorld(tip.multiplyScalar(1/6));
        const pin=vec(x+side*(1.23*size+.268),dock.y+.536,z+(i?-2.931:3.49)*size);
        assert.ok(pin.distanceTo(tip)<.001);
      }
    }
  }
});
