import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import { loadRig } from '../tools/measure-rig.mjs';
import { royalPortrait } from '../src/bianliang/court-tailoring.js';
import { courtCast } from '../src/bianliang/court-cast.js';
import { fanStem } from '../src/bianliang/procession-regalia.js';
import { courtRobes } from '../src/song-court-colours.js';
import { imperialParty } from '../src/bianliang/imperial-party.js';

const group=new T.Group();
const boxes=[];
const party=imperialParty(group,{
  addBox(parent,size,centre){
    if(size[2]>5)boxes.push({parent,size,centre});
  },
  batch(){},signs:[],
});
const props=[];
group.traverse(o=>{if(o.material?.name==='court-woven-silk-and-gilt')props.push(o);});

test('御街巡幸用朱袍，皂纱幞头前低后高，两脚平伸，不改动同源官员',async()=>{
  const litter=group.getObjectByName('emperor-jade-palanquin');
  const ruler=litter.getObjectByName('song-emperor');
  assert.equal(ruler.userData.humanParams.robeColor,courtRobes.emperor);
  const dye=new T.Color(courtRobes.emperor);
  assert.ok(dye.r>.26&&dye.g<.035&&dye.b<.03);
  const crown=litter.getObjectByName('court-black-gauze-futou');
  assert.equal(crown.parent,litter);
  const {position,color}=crown.geometry.attributes;
  let fore=-Infinity,back=-Infinity,wing=0;
  for(let i=0;i<position.count;i++){
    const x=position.getX(i),y=position.getY(i),z=position.getZ(i);
    if(z>.085)fore=Math.max(fore,y);
    if(z<-.07)back=Math.max(back,y);
    if(Math.abs(x)>.25){
      assert.ok(y>.03&&y<.064);
      wing=Math.max(wing,Math.abs(x));
    }
    // The shared draw also contains the nape and beard below the ears.
    if(y>=.01||Math.abs(x)>.1)assert.ok(color.getX(i)<.023&&color.getY(i)<.023);
  }
  assert.ok(wing>.46&&wing<.56&&fore>.175&&back>fore+.036);
  const {sourceScene}=await loadRig(new URL('../public/assets/humans/song-official.glb',import.meta.url));
  let o;
  sourceScene.traverse(c=>{if(c.isSkinnedMesh)o=c;});
  const original=o.geometry,indices=original.index.array.slice();
  const portrait=royalPortrait(o);
  assert.deepEqual(original.index.array,indices);
  assert.ok(portrait.index.count>8000&&portrait.index.count<indices.length);
  const bounds=new T.Box3();
  for(const i of portrait.index.array)bounds.expandByPoint(new T.Vector3().fromBufferAttribute(portrait.attributes.position,i));
  assert.ok(bounds.min.y<1.46&&bounds.max.y>1.62);
  assert.ok(bounds.max.x<.13&&bounds.min.x>-.13&&bounds.max.y<1.65);
});

test('凤辇的团扇穿过两只手的握持区，行进时袖口不从膝上扯出尖角',async()=>{
  const id='song-lady-cloak';
  const rig=await loadRig(new URL('../public/assets/humans/song-lady-cloak.glb',import.meta.url));
  let original;
  rig.sourceScene.traverse(o=>{if(o.isSkinnedMesh)original=o;});
  const cast=courtCast({[id]:{...rig,srcMaterial:original.material}});
  const seat=new T.Group(),proxy=new T.Group();
  seat.add(proxy);
  cast.add(seat,proxy,id,courtRobes.empress,'royal');
  cast.update(0,0,23);
  let skin;
  seat.traverse(o=>{if(o.isSkinnedMesh)skin=o;});
  const {skinIndex,skinWeight}=skin.geometry.attributes;
  const pos=original.geometry.attributes.position;
  const rest=Array.from({length:pos.count},(_,i)=>new T.Vector3().fromBufferAttribute(pos,i));
  const hands=['handL','handR'].map(name=>{
    const joint=skin.skeleton.bones.findIndex(b=>b.name===name);
    return rest.flatMap((_,i)=>skinIndex.getX(i)===joint&&skinWeight.getX(i)>.87?[i]:[]);
  });
  const handle=new T.Line3(...fanStem.map(a=>new T.Vector3(...a)));
  const index=skin.geometry.index.array;
  for(const t of [0,.625,1.543,2.192]){
    cast.update(t,t*1.62,23);
    seat.updateMatrixWorld(true);
    const points=rest.map((_,i)=>skin.getVertexPosition(i,new T.Vector3()).applyMatrix4(skin.matrixWorld));
    for(const hand of hands){
      assert.ok(hand.length>80);
      const centre=hand.reduce((c,i)=>c.add(points[i]),new T.Vector3()).divideScalar(hand.length);
      const distance=p=>p.distanceTo(handle.closestPointToPoint(p,true,new T.Vector3()));
      assert.ok(distance(centre)<.028);
      assert.ok(hand.some(i=>distance(points[i])<.012));
    }
    let stretch=0;
    for(let k=0;k<index.length;k+=3){
      for(let n=0;n<3;n++){
        const i=index[k+n],j=index[k+(n+1)%3];
        if(points[i].y<2.1||points[j].y<2.1)continue;
        stretch=Math.max(stretch,points[i].distanceTo(points[j])-1.067*rest[i].distanceTo(rest[j]));
      }
    }
    assert.ok(stretch<.185,'衣袖三角边最大拉伸 '+stretch);
  }
});

test('四面织锦大纛沿杆固定，飘带和旗尾能随风动，旗面没有厚板',()=>{
  const flags=props.filter(o=>o.name.startsWith('court-standard-'));
  assert.equal(flags.length,4);
  const tiles=new Set();
  for(const flag of flags){
    const {position,brocade,uv}=flag.geometry.attributes;
    const seam=[],fly=[];
    for(let i=0;i<position.count;i++){
      const u=uv.getX(i),v=uv.getY(i);
      if(v<.75)continue;
      tiles.add(Math.floor(u*4));
      if(brocade.getX(i)===0)seam.push(i);
      if(brocade.getX(i)===1)fly.push(i);
    }
    assert.ok(seam.length>=20&&fly.length>=20);
    const first=seam[0];
    for(const i of seam){
      assert.equal(position.getX(i),position.getX(first));
      assert.equal(position.getZ(i),position.getZ(first));
    }
    for(const i of fly)assert.ok(position.getZ(i)<-1);
  }
  assert.equal(tiles.size,4);
});

test('御辇、凤辇、宫伞和障扇共用织锦，伞面不与辇盖相交',()=>{
  assert.equal(party.animatedWalkerCount,42);
  assert.equal(new Set(props.map(o=>o.material)).size,1);
  const canopies=props.filter(o=>o.name.includes('canopy'));
  const parasols=props.filter(o=>o.name.includes('parasol'));
  assert.equal(canopies.length,2);
  assert.equal(parasols.length,4);
  assert.equal(props.filter(o=>o.name.includes('pheasant-fan')).length,2);
  let triangles=0;
  for(const prop of props){
    const geo=prop.geometry;
    triangles+=geo.index.count/3;
    for(const attribute of Object.values(geo.attributes))assert.ok(attribute.array.every(Number.isFinite),prop.name);
    assert.ok(geo.index.array.every(i=>i<geo.attributes.position.count));
  }
  assert.ok(triangles<130000);
  for(const dir of [-1,1]){
    party.place({z:300,dir},.473,true,()=>3,30);
    group.updateMatrixWorld(true);
    for(const roof of canopies){
      const box=new T.Box3().setFromObject(roof);
      box.expandByScalar(.112);
      for(const canopy of parasols){
        assert.equal(box.intersectsBox(new T.Box3().setFromObject(canopy)),false);
      }
    }
  }
});

test('上坡、下坡、折返和停驻时十四位抬辇人以肩承杠，双足留在桥面',()=>{
  const carriers=group.children.filter(o=>o.name==='bianliang-bearer-carry');
  assert.equal(carriers.length,14);
  assert.equal(boxes.length,4);
  const surface=(x,z)=>6+(z-300)*.091;
  for(const dir of [1,-1])for(const time of [0,1.08,1.63,2.31]){
    party.place({z:300,dir},time,!!time,surface,30);
    group.updateMatrixWorld(true);
    for(const person of carriers){
      const {x,y,z}=person.position;
      assert.ok(Math.abs(surface(x,z)-y)<.001);
      const shoulder=new T.Vector3(x-Math.sign(x)*.249,y+person.scale.y*1.556,z);
      assert.ok(boxes.some(({parent,centre,size})=>{
        const local=parent.worldToLocal(shoulder.clone());
        return Math.abs(local.z)<size[2]*.5&&Math.hypot(local.x-centre[0],local.y-centre[1])<.019;
      }),'shoulder at '+shoulder.toArray());
    }
  }
});
