// Each page holds complete triangles and starts at a four-byte boundary
// for either index type. Keep full pages dense, then append the short
// tails as a single run. No padding triangles or extra draw calls.
const page=96;

function slots(batch){
  const count=Math.floor(batch.index.count/page);
  let first=0;
  for(const block of batch.blocks){
    block.firstPage=first;
    block.stream=null;
    block.tail=null;
    first+=Math.floor(block.indices.length/page);
  }
  return {
    owner:new Uint32Array(count),position:new Uint32Array(count),
    touched:new Uint8Array(count),used:0,
  };
}

function markWrites(index,touched,used,count){
  // The renderer may have skipped this mesh for several frames. Keep
  // unconsumed writes to pages that stayed in the live prefix.
  for(const {start,count:n} of index.updateRanges){
    touched.fill(1,Math.floor(start/page),Math.ceil((start+n)/page));
  }
  index.clearUpdateRanges();
  // Bridge small gaps. A camera cut may touch hundreds of pages, in
  // which case one contiguous upload is cheaper than many tiny ones.
  const gap=index.array.BYTES_PER_ELEMENT===2?12:6;
  let start=-1,end=-1;
  for(let i=0;i<used;i++){
    if(!touched[i])continue;
    if(start<0)start=i;
    else if(i-end>gap){
      if(index.updateRanges.length>=7){
        start=index.updateRanges[0].start/page;
        end=used;
        index.clearUpdateRanges();
        break;
      }
      index.addUpdateRange(start*page,(end-start)*page);
      start=i;
    }
    end=i+1;
  }
  touched.fill(0);
  if(start>=0&&used-end>gap&&index.updateRanges.length<7){
    index.addUpdateRange(start*page,(end-start)*page);
    start=used;
  }
  if(start<0)start=used;
  // The tail is rebuilt on every edit. The backend word-aligns the
  // last half-word when the Uint16 capacity itself is odd.
  if(count>start*page){
    const aligned=count+Number(index.array.BYTES_PER_ELEMENT===2&&count%2===1&&count<index.count);
    index.addUpdateRange(start*page,aligned-start*page);
  }
  if(index.updateRanges.length)index.needsUpdate=true;
}

function visibleIndices(b){
  return b.crest?b.skyline:b.far?b.distant:b.indices;
}

export function editDistrictIndex(batch){
  const {index,blocks}=batch;
  const state=batch.slots??=slots(batch);
  const {owner,position,touched}=state;
  const out=index.array;
  let used=state.used;

  // Swap the last page into each hole. Most of the visible district
  // stays at the same GPU offsets when a single shop leaves the view.
  for(const b of blocks){
    if(!b.stream||b.show&&b.stream===visibleIndices(b))continue;
    for(let j=Math.floor(b.stream.length/page)-1;j>=0;--j){
      const slot=position[b.firstPage+j];
      if(slot===--used)continue;
      out.copyWithin(slot*page,used*page,(used+1)*page);
      owner[slot]=owner[used];
      position[owner[slot]]=slot;
      touched[slot]=1;
    }
    b.stream=b.tail=null;
  }
  for(const b of blocks){
    if(!b.show||b.stream)continue;
    const stream=b.stream=visibleIndices(b);
    const n=Math.floor(stream.length/page);
    // Most shops stay visible across many edits. Keep the short view
    // until the block leaves or switches between near and distant detail.
    b.tail=n===0?stream:n*page===stream.length?null:stream.subarray(n*page);
    if(!n)continue;
    out.set(b.tail ? stream.subarray(0,n*page) : stream,used*page);
    for(let j=0;j<n;j++){
      position[b.firstPage+j]=used;
      owner[used]=b.firstPage+j;
      touched[used++]=1;
    }
  }
  let count=used*page;
  for(const b of blocks){
    if(b.tail){
      out.set(b.tail,count);
      count+=b.tail.length;
    }
  }
  state.used=used;
  batch.count=count;
  batch.g.setDrawRange(0,count);
  markWrites(index,touched,used,count);
}
