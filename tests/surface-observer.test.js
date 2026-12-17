import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import { uniform, renderGroup } from 'three/tsl';
import { SurfaceObserver } from '../src/tsl/surface-observer.js';
import { structureMaterial } from '../src/tsl/structure-node.js';
import { SongStandardNodeMaterial } from '../src/tsl/material-base.js';

const {FULL,SHARED,NONE}=T.RenderObjectRefreshType;
function sample(){
  const night=uniform(0).setGroup(renderGroup);
  const material=structureMaterial(night,false);
  const geometry=new T.BoxGeometry(),object=new T.Mesh(geometry,material);
  const target=new T.RenderTarget(16,16),context={width:16,height:16};
  const renderer={backend:{isWebGPUBackend:true},getMRT:()=>null,getRenderTarget:()=>target};
  const builder={material,object,renderer,context:{}};
  const monitor=material.setupObserver(builder);
  const frame={renderer,renderId:1};
  const textureNode={value:new T.DataTexture(new Uint8Array([1,2,3,4]),1,1)};
  const groups=[{bindings:[{isSampledTexture:true,textureNode}]}];
  const job={renderer,object,material,geometry,context,scene:new T.Scene(),bundle:null,
    _geometries:{attributes:{disposeVersion:0}},lightsNode:{getBuiltinLights:()=>[]},
    getBindings:()=>groups};
  const step=()=>monitor.needsRefresh(job,frame);
  return {job,step,frame,textureNode,night,builder,monitor};
}

test('同批梁架仅共享昼夜和天气参数，局部材质、动画和自定义通道保持逐物更新',()=>{
  const {job,step,frame,night,builder,monitor}=sample();
  assert.ok(monitor instanceof SurfaceObserver);
  assert.equal(step(),FULL);
  frame.renderId++;
  night.value=.76;
  assert.equal(step(),SHARED);
  assert.equal(step(),NONE);
  job.material.color.setHex(0xfdfdfd);
  frame.renderId++;
  assert.equal(step(),FULL);
  job.object.position.y=1;
  job.object.updateMatrixWorld(true);
  assert.equal(step(),FULL);
  assert.equal(step(),NONE);
  const moving=structureMaterial(uniform(0),false);
  assert.ok(!(moving.setupObserver({...builder,material:moving}) instanceof SurfaceObserver));
  assert.equal(job.material.clone().sharedSurface,false);
  assert.equal(new SongStandardNodeMaterial().sharedSurface,false);
  assert.equal(job.material.setupObserver({...builder,context:{ao:{}}}).hasNode,true);
  job.material.localPositionNode=uniform(0);
  assert.ok(!(job.material.setupObserver(builder) instanceof SurfaceObserver));
});

test('贴图更新、切换地图后原纹理复用、分段索引及视口改变都触发重传',()=>{
  const {job,step,frame,textureNode}=sample();
  assert.equal(step(),FULL);
  frame.renderId++;
  assert.equal(step(),SHARED);
  for(const change of [
    ()=>{textureNode.value.needsUpdate=true;},
    ()=>textureNode.value.dispose(),
    ()=>{textureNode.value=new T.Texture();},
    ()=>job.geometry.setDrawRange(0,12),
    ()=>{job.geometry.index.needsUpdate=true;},
    ()=>{job.context.width++;},
  ]){
    change();
    frame.renderId++;
    assert.equal(step(),FULL);
    assert.equal(step(),NONE);
  }
  job.renderer.getMRT=()=>new Set(['velocity']);
  assert.equal(step(),FULL);
});
