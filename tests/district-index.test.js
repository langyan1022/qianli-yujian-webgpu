import {test} from 'node:test';
import assert from 'node:assert/strict';
import {BufferAttribute,BufferGeometry} from 'three/webgpu';
import {editDistrictIndex} from '../src/world/district-index.js';

function parcel(Type,lengths){
  let next=0;
  const blocks=lengths.map(n=>{
    const indices=Type.from({length:3*n},()=>++next);
    return {show:true,indices,distant:indices.slice(3*Math.floor(n*.42)),far:false};
  });
  const g=new BufferGeometry(),index=new BufferAttribute(new Type(next),1);
  g.setIndex(index);
  return {blocks,index,g};
}

for(const Type of [Uint16Array,Uint32Array]){
  test(Type.name+' 街区在变焦、掉头和连续遮挡后只提交完整三角形，上传可跨帧合并',()=>{
    const lengths=Array.from({length:83},(_,i)=>(i*53+41)%302+1);
    const batch=parcel(Type,lengths),{index,g,blocks}=batch;
    const gpu=index.array.slice(),live=new Uint8Array(index.count/3);
    function check(){
      assert.equal(g.drawRange.count,batch.count);
      assert.ok(index.updateRanges.length<=8);
      for(const {start,count} of index.updateRanges){
        assert.equal(start*gpu.BYTES_PER_ELEMENT%4,0);
        assert.ok(start+count<=gpu.length);
        gpu.set(index.array.subarray(start,start+count),start);
      }
      index.clearUpdateRanges();
      live.fill(0);
      for(const b of blocks)if(b.show){
        const s=b.far?b.distant:b.indices;
        live.fill(1,(s[0]-1)/3,(s.at(-1))/3);
      }
      for(let j=0;j<batch.count;j+=3){
        const a=gpu[j];
        if(gpu[j+1]!==a+1||gpu[j+2]!==a+2||!live[(a-1)/3])assert.fail('repeated or misaligned face '+a);
        live[(a-1)/3]=0;
      }
      assert.equal(live.indexOf(1),-1);
    }
    for(let i=0;i<360;i++){
      const b=blocks[i*61%blocks.length];
      b.show=!b.show;
      const zoom=blocks[i*37%blocks.length];
      zoom.far=!zoom.far;
      if(i%83===60)for(const o of blocks)o.show=false;
      if(i%83===70)for(const o of blocks)o.show=true;
      editDistrictIndex(batch);
      if(i%5===0||i%83===60||i===359)check();
    }
  });
}

test('单个门面离开画面时，保持相邻整批屋面驻留',()=>{
  const batch=parcel(Uint32Array,Array(100).fill(352));
  editDistrictIndex(batch);
  batch.index.clearUpdateRanges();
  batch.blocks[0].show=false;
  editDistrictIndex(batch);
  const written=batch.index.updateRanges.reduce((n,r)=>n+r.count,0);
  assert.equal(batch.count,352*3*99);
  assert.ok(written>0&&written<batch.index.count*.02);
});
