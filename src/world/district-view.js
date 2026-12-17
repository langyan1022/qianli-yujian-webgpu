import {Vector3,Box3,Sphere} from 'three/webgpu';
import {streetPieces,streetProfiles,measurePiece,reaches} from './street-pieces.js';
import {editDistrictIndex} from './district-index.js';

// A material batch can cover several blocks. Keep its original vertex
// buffers and draw it once. Only the index prefix changes with the view.
export function districtCells(mesh,span=24){
  const g=mesh.geometry,index=g.index,xyz=g.attributes.position.array;
  const cells=[],byKey=new Map(),indices=index.array;
  const keys=new Uint32Array(indices.length/3);
  const factor=1/(span*3);
  const scale=mesh.matrixWorld.getMaxScaleOnAxis();
  const ends=streetPieces.get(g),centre=new Vector3();
  const profiles=streetProfiles.get(g);
  let shapeIndex=0,shape=profiles?.[0],shapeKey;
  let cursor=0,next=0,grade=0,partKey,previousKey,previous;
  for(let i=0,j=0;i<indices.length;i+=3,j++){
    const a=indices[i]*3,b=indices[i+1]*3,c=indices[i+2]*3;
    const x=xyz[a],y=xyz[a+1],z=xyz[a+2];
    const shaped=shape&&i>=shape.start;
    if(shaped&&i===shape.start){
      // Keep both streams for a roof together. Its full bounding box
      // still participates in the frustum, reflection and shadow tests.
      shapeKey=(Math.floor(x/span)*65536+Math.floor(z/span))*16+15;
    }
    if(ends&&i>=next){
      const start=cursor?ends[cursor-2]:0;
      next=Math.abs(ends[cursor+1]);
      grade=!shaped&&ends[cursor+1]>0?measurePiece(xyz,start,ends[cursor],scale,centre):0;
      if(grade)partKey=(Math.floor(centre.x/span)*65536+Math.floor(centre.z/span))*16+grade;
      cursor+=2;
    }
    const key=shaped?shapeKey:grade?partKey:(Math.floor((x+xyz[b]+xyz[c])*factor)*65536+
      Math.floor((z+xyz[b+2]+xyz[c+2])*factor))*16;
    // Neighbouring faces of a rail or tile usually belong to one cell.
    let t=key===previousKey ? previous : byKey.get(key);
    if(!t){
      t={i:cells.length,range:reaches[grade-1]||0,x0:x,y0:y,z0:z,x1:x,y1:y,z1:z,count:0};
      byKey.set(key,t);
      cells.push(t);
    }
    if(shaped){
      if(i===shape.start){
        (t.shapes??=[]).push(shape);
        t.reach=Math.max(t.reach||0,shape.reach*scale);
      }
      if(i+3===shape.end)shape=profiles[++shapeIndex];
    }
    previousKey=key;previous=t;
    keys[j]=t.i;
    t.count+=3;
    t.x0=Math.min(t.x0,x,xyz[b],xyz[c]);
    t.x1=Math.max(t.x1,x,xyz[b],xyz[c]);
    t.y0=Math.min(t.y0,y,xyz[b+1],xyz[c+1]);
    t.y1=Math.max(t.y1,y,xyz[b+1],xyz[c+1]);
    t.z0=Math.min(t.z0,z,xyz[b+2],xyz[c+2]);
    t.z1=Math.max(t.z1,z,xyz[b+2],xyz[c+2]);
  }
  if(cells.length<2&&!profiles)return;
  const source=new indices.constructor(indices.length);
  const e=mesh.matrixWorld.elements;
  const point=new Vector3();
  let count=0;
  const blocks=cells.map(t=>{
    point.set((t.x0+t.x1)*.5,(t.y0+t.y1)*.5,(t.z0+t.z1)*.5).applyMatrix4(mesh.matrixWorld);
    const r=Math.hypot(t.x1-t.x0,t.y1-t.y0,t.z1-t.z0)*.5*scale;
    t.start=count;
    count+=t.count;
    const a=(t.x1-t.x0)*.5,b=(t.y1-t.y0)*.5,c=(t.z1-t.z0)*.5;
    const rx=Math.abs(e[0])*a+Math.abs(e[4])*b+Math.abs(e[8])*c;
    const ry=Math.abs(e[1])*a+Math.abs(e[5])*b+Math.abs(e[9])*c;
    const rz=Math.abs(e[2])*a+Math.abs(e[6])*b+Math.abs(e[10])*c;
    let distant=null,skyline=null;
    if(t.shapes){
      const n=t.shapes.reduce((sum,s)=>sum+s.indices.length,0);
      distant=new indices.constructor(n);
      // Keep every silhouette together at the front of the same buffer.
      // In a mixed cell, shapes without a marked crest remain intact.
      let j=0,tail=n;
      for(const s of t.shapes){
        const keep=s.crestCount??s.indices.length;
        for(let i=0;i<keep;i++)distant[j++]=s.base+s.indices[i];
        tail-=s.indices.length-keep;
        for(let i=keep;i<s.indices.length;i++)distant[tail+i-keep]=s.base+s.indices[i];
      }
      if(j<n)skyline=distant.subarray(0,j);
    }
    return {x:point.x,y:point.y,z:point.z,rx,ry,rz,range:t.range,r,show:true,
      indices:source.subarray(t.start,count),distant,skyline,reach:t.reach,far:false,crest:false};
  });
  for(let j=0,i=0;j<keys.length;j++,i+=3){
    const t=cells[keys[j]],k=t.start;
    source[k]=indices[i];
    source[k+1]=indices[i+1];
    source[k+2]=indices[i+2];
    t.start+=3;
  }
  return {index,blocks,g,count};
}

function needed(cell,planes,eye,sun,reach,ramparts,zoom=1,street=false){
  if(!planes)return true;
  const {x,y,z,r}=cell,dx=x-eye.x,dz=z-eye.z,dy=y-eye.y;
  const d2=dx*dx+dy*dy+dz*dz;
  const pad=r+3.2+Math.sqrt(d2)*.027;
  if(sun && d2<(reach+pad)**2)return true;
  if(sun){
    const depth=dx*sun.x+dy*sun.y+dz*sun.z;
    if(d2-depth*depth<(reach+pad)**2)return true;
  }
  if(cell.range&&d2>(cell.range*zoom+pad)**2)return false;
  // The Jinxi shops are excluded from the river pass. All other
  // scenery can also appear in a canal or a raised rice paddy.
  if(street){
    for(let j=0;j<6;j++){
      const p=planes[j],n=p.normal;
      if(x*n.x+z*n.z+y*n.y+p.constant < -pad)return false;
    }
  }else{
    const reflected=Math.max(Math.abs(y),Math.abs(2*eye.y-y));
    for(let j=0;j<6;j++){
      const p=planes[j],n=p.normal;
      if(x*n.x+z*n.z+reflected*Math.abs(n.y)+p.constant < -pad)return false;
    }
  }
  // Reject offscreen blocks before projecting them against city walls.
  return !ramparts||!ramparts.covered(x,y,z,cell.rx,cell.ry,cell.rz);
}

export function drawDistrict(batch,planes,eye,sun,reach,ramparts,zoom=1,street=false){
  const {blocks}=batch;
  let changed=false;
  for(let i=0;i<blocks.length;i++){
    const b=blocks[i];
    const show=needed(b,planes,eye,sun,reach,ramparts,zoom,street);
    if(show!==b.show){b.show=show;changed=true;}
    if(!show||!b.distant)continue;
    const limit=b.reach*zoom+b.r+(b.far?4:12);
    const d2=(b.x-eye.x)**2+(b.y-eye.y)**2+(b.z-eye.z)**2;
    const far=!!planes&&d2>limit**2;
    if(far!==b.far){b.far=far;changed=true;}
    if(b.skyline){
      // The auxiliary hip caps are now narrower than a pixel at 2160p.
      // The independent tiled slopes still meet along their entire edge.
      const crest=far&&d2>(b.reach*1.88*zoom+b.r+(b.crest?4:12))**2;
      if(crest!==b.crest){b.crest=crest;changed=true;}
    }
  }
  if(!changed)return false;
  editDistrictIndex(batch);
  return true;
}

export function createDistrictView(ramparts,skyline=null){
  const items=[],used=new Set(),parcels=[];
  const stats={batches:0,prepared:0,input:0,visible:0,uploads:0,sheltered:0};
  const box=new Box3(),size=new Vector3(),centre=new Vector3();
  function add(mesh,span=24,street=false){
    const g=mesh.geometry;
    if(ramparts && mesh.name==='long-scroll-static-chunk' && !mesh.isInstancedMesh && !mesh.isSkinnedMesh &&
        (!g?.index||g.index.count<14400||g.boundingSphere?.radius<32)){
      if(!g.boundingBox)g.computeBoundingBox();
      box.copy(g.boundingBox).applyMatrix4(mesh.matrixWorld);
      if(!box.isEmpty()){
        box.getSize(size).multiplyScalar(.5);
        box.getCenter(centre);
        parcels.push({mesh,street,x:centre.x,y:centre.y,z:centre.z,rx:size.x,ry:size.y,rz:size.z,r:size.length(),mask:null,active:false,shadows:null});
      }
    }
    if(mesh.isInstancedMesh||mesh.isSkinnedMesh||mesh.material?.transparent||
      !g?.index||g.index.count<14400||g.attributes.position.itemSize!==3||
      g.attributes.position.isInterleavedBufferAttribute||g.groups.length||
      g.drawRange.count!==Infinity||used.has(g)||g.boundingSphere?.radius<32)return;
    used.add(g);
    items.push({mesh,span,street,batch:null,active:false,ready:false,hiddenLayers:null});
    stats.batches++;
  }

  function prepare(item){
    item.batch=districtCells(item.mesh,item.span);
    item.ready=true;
    stats.prepared++;
  }

  // A camera cut can reveal several million faces at once. Construct the
  // nearby index lists while the asynchronous shader work is in flight.
  // This only reads the geometry. The next view update selects the ranges.
  async function prepareNear(eye,paint,reach=540){
    const bounds=new Sphere();
    let deadline=performance.now()+7;
    for(const item of items){
      const {mesh}=item;
      if(item.ready||!mesh.visible)continue;
      const g=mesh.geometry;
      if(!g.boundingSphere)g.computeBoundingSphere();
      bounds.copy(g.boundingSphere).applyMatrix4(mesh.matrixWorld);
      if(bounds.distanceToPoint(eye)>reach)continue;
      if(performance.now()>=deadline){
        await paint();
        deadline=performance.now()+7;
      }
      if(!item.ready)prepare(item);
    }
  }

  // The Jinxi water capture excludes the shop and quay group. Test only
  // that group against shop walls, after preserving the sun footprint.
  // Global meshes remain eligible for reflections from every canal.
  let walls=null,streets=null;
  const skylineMask={
    covered(x,y,z,rx,ry,rz){
      return walls?.covered(x,y,z,rx,ry,rz) ||
        skyline.covered(x-rx,y-ry,z-rz,x+rx,y+ry,z+rz);
    },
  };
  function update(planes,eye,sun,reach,changed,zoom=1){
    if(changed){
      walls=ramparts?.update(planes?eye:null)?ramparts:null;
      streets=skyline?.update(planes&&Number.isFinite(zoom)?eye:null)?skylineMask:null;
    }
    for(const parcel of parcels){
      const {mesh}=parcel;
      // The streamer already excluded most of the scroll. Test those
      // parcels when they come back, even if the camera has since stopped.
      if(!mesh.visible&&planes){parcel.active=false;continue;}
      if(!changed&&parcel.active&&parcel.shadows===mesh.castShadow)continue;
      parcel.active=true;
      parcel.shadows=mesh.castShadow;
      const mask=parcel.street&&streets||walls;
      if(mask&&!needed(parcel,planes,eye,mesh.castShadow?sun:null,reach,mask,zoom,parcel.street)){
        if(parcel.mask===null){
          parcel.mask=mesh.userData.districtLayers=mesh.layers.mask;
          mesh.layers.disableAll();
          stats.sheltered++;
        }
      }else if(parcel.mask!==null){
        mesh.layers.mask=parcel.mask;
        parcel.mask=null;
        mesh.userData.districtLayers=null;
        stats.sheltered--;
      }
    }
    let opened=0;
    stats.input=stats.visible=stats.uploads=0;
    for(const item of items){
      const m=item.mesh;
      if(!m.visible){item.active=false;continue;}
      if(!item.ready){
        // Spread the initial work across frames and only build cells
        // for material batches that have reached the active district.
        if(opened>=78432)continue;
        prepare(item);
        opened+=m.geometry.index.count;
      }
      if(!item.batch)continue;
      if(changed||!item.active||item.shadows!==m.castShadow){
        const mask=item.street&&streets||walls;
        if(drawDistrict(item.batch,planes,eye,m.castShadow?sun:null,reach,mask,zoom,item.street)){
          // Empty draw ranges still reach WebGPU as drawIndexed(0). Leave
          // visibility to the streaming system so a turn can revive the cell.
          if(item.batch.count===0){
            item.hiddenLayers=m.userData.districtLayers=m.layers.mask;
            m.layers.disableAll();
          }else{
            if(item.hiddenLayers!==null){
              m.layers.mask=item.hiddenLayers;
              item.hiddenLayers=null;
              m.userData.districtLayers=null;
            }
            stats.uploads++;
          }
        }
        item.active=true;
        item.shadows=m.castShadow;
      }
      stats.input+=item.batch.index.count/3;
      stats.visible+=item.batch.count/3;
    }
  }
  return {add,update,stats,ramparts,prepareNear,get drift(){return streets?skyline.drift:1;}};
}
