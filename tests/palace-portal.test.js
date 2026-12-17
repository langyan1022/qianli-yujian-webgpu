import test from 'node:test';
import {readFileSync} from 'node:fs';
import {createSettlementField} from '../src/tsl/settlement-field.js';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {gatePaving} from '../src/bianliang/bridge-deck.js';
import {DECK_CLEARANCE} from '../src/bianliang/bridge-profile.js';
import {palaceGrade} from '../src/bianliang/gate-approaches.js';
import {palaceLeafGeometry} from '../src/bianliang/palace-leaf.js';
import {flightPanels} from '../src/bianliang/gate-relief.js';

test('七座宫门引道逐三角形验脚底，东西向、南北向的转角和坡度一致',()=>{
  const root=new T.Group();
  const point=new T.Vector3(),a=new T.Vector3(),b=new T.Vector3();
  for(const [id,alongX,inwardZSign] of [
    ['xuande',true,-1],['youye',true,-1],['zuoye',true,-1],['gongchen',true,1],
    ['xihua',false,1],['donghua',false,-1],['yimen',false,-1],
  ]){
    const p=palaceGrade({id,gx:-100,gz:150,clearHalf:7.5,alongX,inwardZSign});
    const g=gatePaving(p.xs,p.zs,p.at);
    const pos=g.attributes.position,index=g.index;
    root.position.set(p.gx,0,p.gz);
    root.rotation.y=p.yaw;
    let tested=0;
    for(let i=0;i<index.count;i+=3){
      point.fromBufferAttribute(pos,index.getX(i));
      a.fromBufferAttribute(pos,index.getX(i+1));
      b.fromBufferAttribute(pos,index.getX(i+2));
      point.add(a).add(b).divideScalar(3);
      if(Math.abs(point.x)>p.xs.at(-1)-.001||point.z<p.zs[0]||point.z>p.zs.at(-1))continue;
      root.localToWorld(point);
      const err=p.sample(point.x,point.z)-point.y-DECK_CLEARANCE;
      assert.ok(Math.abs(err)<.00001,[id,point.x,point.z,err]);
      tested++;
    }
    assert.equal(tested,2*(p.xs.length-1)*(p.zs.length-1));
  }
});

test('门环和铜钉都在转轴的扫掠范围内，五道门不越中缝，浮雕不探出门洞',()=>{
  for(const w of [6.2,4,3.9,7.5,10,10.5])for(const dir of [-1,1])for(const near of [true,false]){
    const g=palaceLeafGeometry(w,5.7992,dir,near),{min,max}=g.boundingBox;
    assert.ok(min.z>=-.2855&&max.z<=.2855);
    assert.ok(dir===1?min.x>0&&max.x<w:min.x>-w&&max.x<0);
    assert.ok(min.y>=0&&max.y<=5.79921);
  }
  const g=flightPanels(true);
  assert.ok(g.attributes.normal.array.every(Number.isFinite));
  const p=g.attributes.position;
  for(let i=0;i<p.count;i++)assert.ok(Math.abs(p.getX(i))>27&&Math.abs(p.getX(i))<46);
});

test('两只石狮有各自的顶点色、法线和简化索引，远处石壁保留龙凤轮廓',()=>{
  const file=path=>readFileSync(new URL('../public/assets/statues/'+path,import.meta.url));
  for(const kind of ['curl','flow']){
    const key='gate-lion-'+kind;
    const bytes=file('statue-'+key+'.glb');
    const data=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)));
    const primitive=data.meshes[0].primitives[0];
    const pos=data.accessors[primitive.attributes.POSITION];
    for(const name of ['NORMAL','COLOR_0','TEXCOORD_0']){
      assert.equal(data.accessors[primitive.attributes[name]].count,pos.count);
    }
    const low=file('tiers/'+key+'.bin');
    assert.equal(low.readUInt32LE(4),pos.count);
    const full=data.accessors[primitive.indices].count;
    assert.equal(low.readUInt32LE(8),full);
    const count=(low.length-16)/2;
    assert.ok(count>0&&count%3===0&&count<full*.4);
    for(let i=16;i<low.length;i+=2)assert.ok(low.readUInt16LE(i)<pos.count);
  }
  const g=flightPanels(false),p=g.attributes.position;
  assert.ok(g.index.count/3<17500);
  for(const s of [-1,1]){
    let cuts=0;
    for(let i=0;i<p.count;i++){
      if(p.getX(i)*s>27&&Math.abs(p.getY(i)-7.225)<2.82&&p.getZ(i)>7.763)cuts++;
    }
    assert.ok(cuts>650,s+' 侧的远景纹样丢失');
  }
});

test('灯光图在强光中心饱和，多灯交叠或移动观察点不会让亮心变黑',()=>{
  const light=createSettlementField();
  const matrix=new T.Matrix4().makeTranslation(0,2,0);
  light.add(matrix,[{channel:1,x:0,z:0,r:6.8,y:2,value:1.14},
    {channel:1,x:.514,z:.3,r:5,y:1,value:.69}]);
  for(const x of [0,17,-24]){
    light.update({x,z:0},1);
    const {data,width}=light.map.image;
    const centre=-Math.round(light.origin.value.x*3);
    const at=i=>data[4*(width*(width/2)+centre+i)+1];
    assert.equal(at(0),255);
    assert.ok(at(0)>=at(1)&&at(1)>at(7)&&at(7)>at(30));
  }
  light.map.dispose();
});
