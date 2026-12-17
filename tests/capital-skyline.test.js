import * as T from 'three/webgpu';
import {wineHouses} from '../src/bianliang/fanlou-towers.js';
import {houses} from '../src/bianliang/panlou-plan.js';
import {riverHall} from '../src/bianliang/panlou-hall.js';
import {musicGalleries} from '../src/bianliang/music-gallery.js';
import {distanceDetail,distantDetails} from '../src/bianliang/distance-detail.js';
import {STAIR_AUDIT_LOG} from '../src/walkable-surfaces.js';
import test from 'node:test';
import assert from 'node:assert/strict';

test('汴河三馆、樊楼五阁和教坊两翼远景保留屋脊轮廓，不重复注册台阶和楼板',()=>{
  const fixed=[],start=STAIR_AUDIT_LOG.length;
  const kit={landmark(x,y,z,yaw,r,name,build){
    const {geometry}=build(distantDetails);
    const m=new T.Mesh(geometry);
    m.name=name;
    m.position.set(x,y,z);
    m.rotation.y=yaw;
    m.updateMatrixWorld();
    if(/^(?:river-house-|music-gallery|fanlou-[^a-z])/.test(name))fixed.push({m,geometry,box:new T.Box3().setFromObject(m)});
    return m;
  }};
  wineHouses(kit);
  musicGalleries({palaces:kit});
  for(const site of houses)riverHall(kit,site);
  const count=STAIR_AUDIT_LOG.length;
  const selection=distanceDetail(fixed,{pack:true,compact:true});
  const camera=new T.PerspectiveCamera(62,1,.2,3000);
  camera.position.z=1962;
  selection.apply(camera,()=>{});
  assert.equal(fixed.length,10);
  assert.equal(STAIR_AUDIT_LOG.length,count);
  for(const {m,geometry:g} of fixed){
    const f=m.geometry;
    assert.notEqual(f,g,m.name);
    assert.ok(f.index.count<g.index.count*.25,m.name);
    assert.ok(f.attributes.position.count<g.attributes.position.count*.3,m.name);
    assert.ok(g.boundingBox.min.distanceTo(f.boundingBox.min)<.14,m.name);
    assert.ok(g.boundingBox.max.distanceTo(f.boundingBox.max)<.14,m.name);
  }
  selection.restore();
  for(const {m,geometry:g} of fixed)assert.equal(m.geometry,g);
  selection.dispose();
  STAIR_AUDIT_LOG.length=start;
});
