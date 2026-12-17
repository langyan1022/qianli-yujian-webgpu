import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import Attributes from 'three/src/renderers/common/Attributes.js';
import UniformsGroup from 'three/src/renderers/common/UniformsGroup.js';
import {NumberNodeUniform} from 'three/src/renderers/common/nodes/NodeUniform.js';
import WebGPUBindingUtils from 'three/src/renderers/webgpu/utils/WebGPUBindingUtils.js';
import {batchSmallUniformWrites} from '../src/tsl/webgpu-core.js';
import { AttributeType } from 'three/src/renderers/common/Constants.js';
import { instanceCells } from '../src/bianliang/instance-cells.js';
import { uploadInstances } from '../src/instance-upload.js';

test('分散的小型材质常量合并为一次上传，保留未改字节和大缓冲的局部更新',()=>{
  const writes=[];
  const backend={
    isWebGPUBackend:true,device:{queue:{
      writeBuffer(gpu,offset,array,from,count){
        const data=array.subarray(from,count===undefined?undefined:from+count);
        writes.push([offset,data.length]);
        gpu.set(data,offset/4);
      }
    }},
    get:binding=>({buffer:binding.gpu}),
    updateBinding(binding){this.utils.updateBinding(binding);},
  };
  backend.utils=new WebGPUBindingUtils(backend);
  function group(size){
    const u=new UniformsGroup('object');
    for(let i=0;i<size;i++)u.addUniform(new NumberNodeUniform({name:'v'+i,value:i+1,type:'float'}));
    u.gpu=new Float32Array(u.buffer.length);
    flush(u);
    return u;
  }
  function flush(u){
    writes.length=0;
    if(u.update())backend.updateBinding(u);
    u.clearUpdateRanges();
    assert.deepEqual(u.gpu,u.buffer);
  }
  const small=group(8),large=group(144);
  const change=u=>{
    u.uniforms[0].nodeUniform.value++;
    u.uniforms[6].nodeUniform.value++;
    flush(u);
  };
  change(small);
  assert.deepEqual(writes,[[0,1],[24,1]]);
  batchSmallUniformWrites(backend);
  change(small);
  assert.deepEqual(writes,[[0,8]]);
  flush(small);
  assert.deepEqual(writes,[]);
  small.uniforms[2].nodeUniform.value++;
  flush(small);
  assert.deepEqual(writes,[[8,1]]);
  change(large);
  assert.deepEqual(writes,[[0,1],[24,1]]);
  const gl={isWebGPUBackend:false,updateBinding:backend.updateBinding};
  batchSmallUniformWrites(gl);
  assert.equal(gl.updateBinding,backend.updateBinding);
});

test('a treeline changed by a turn uploads once across reflection, main and subsequent still frames',()=>{
  const geometry=new T.BoxGeometry();
  const anchors=new T.InstancedBufferAttribute(new Float32Array(4*1000),4);
  geometry.setAttribute('treeAnchor',anchors);
  const mesh=new T.InstancedMesh(geometry,new T.MeshBasicMaterial(),1000);
  for(let i=0;i<mesh.count;++i){
    mesh.setMatrixAt(i,new T.Matrix4().makeTranslation(i*2,0,0));
    mesh.setColorAt(i,new T.Color(i/1000,0,0));
    anchors.setXYZW(i,2*i,0,0,100);
  }
  const {select}=instanceCells(mesh,2);
  const writes=[];
  // Use the same version/usage test as the WebGPU renderer, without a GPU.
  const cache=new Attributes({
    createAttribute(){},
    updateAttribute(a){
      writes.push(a.updateRanges.map(r=>[r.start,r.count]));
      a.clearUpdateRanges();
    },
  },{createAttribute(){}});
  function draw(){
    for(const a of [mesh.instanceMatrix,mesh.instanceColor,anchors])cache.update(a,AttributeType.VERTEX);
  }
  draw();
  for(let i=0;i<8;i++){
    select(box=>box.min.x>1970);
    draw();
    draw();
  }
  assert.equal(mesh.count,14);
  assert.deepEqual(writes,[[[0,224]],[[0,42]],[[0,56]]]);
  assert.equal(anchors.getX(0),1972);
  assert.equal(mesh.instanceMatrix.array[12],1972);
});

test('shrinking the live range before an upload preserves pending tail edits',()=>{
  const mesh=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial(),80);
  mesh.setColorAt(0,new T.Color());
  for(const n of [29,5,0,18]){
    mesh.count=n;
    uploadInstances(mesh);
  }
  for(const a of [mesh.instanceMatrix,mesh.instanceColor]){
    assert.deepEqual(a.updateRanges,[{start:0,count:29*a.itemSize}]);
    a.clearUpdateRanges();
  }
  mesh.count=3;
  uploadInstances(mesh);
  assert.deepEqual(mesh.instanceMatrix.updateRanges,[{start:0,count:48}]);
  assert.deepEqual(mesh.instanceColor.updateRanges,[{start:0,count:9}]);
});
