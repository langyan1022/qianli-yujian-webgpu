import test from 'node:test';
import assert from 'node:assert/strict';
import {Group,Mesh,MeshStandardMaterial,Raycaster,Vector3} from 'three/webgpu';
import {gateTitle,gateHalls} from '../src/world/gate-halls.js';
import {gateVault,landGate,canalGate} from '../src/world/gate-vault.js';
import {plaqueGlyphs} from '../src/plaque.js';

test('the four county doors and two sluices each carry their own outward-reading tablet',()=>{
  const parent=new Group(),lanterns=[];
  const mat=new MeshStandardMaterial();
  const kit=gateHalls(parent,{roof:mat,darkWood:mat},lanterns);
  const sites=[
    [178,3.235,804,Math.PI,'临江门',7.5,'門江臨'],
    [178,3.174,968,0,'望山门',7.5,'門山望'],
    [76,3.278,886,-Math.PI/2,'通津门',7.5,'門津通'],
    [280,3.155,886,Math.PI/2,'迎春门',7.5,'門春迎'],
    [138,0,968,0,'清溪南水关',10.2,'關水南溪清'],
    [280,0,842,Math.PI/2,'通津东水关',10.1,'關水東津通'],
  ];
  for(const [i,[x,y,z,yaw,title,h,order]] of sites.entries()){
    assert.equal(Array.from(plaqueGlyphs(gateTitle(title))).join(''),order);
    const top=kit.register(x,y,z,yaw,title,h,i>3,i<2);
    assert.ok(top>h+(i<4?9:4));
  }
  const update=kit.finish();
  assert.equal(lanterns.length,64);
  const at=k=>parent.getObjectByName('qingxi-city-'+k);
  assert.equal(at('road-boards').count,8);
  assert.equal(at('canal-boards').count,4);
  assert.equal(at('gallery-paper').count,6);
  const camera=new Vector3(178,5,796);
  update(camera,1);
  assert.equal(at('tiles').count,1);
  assert.ok(at('ground-paper').material.emissiveIntensity>.5);
  update(camera,0);
  assert.ok(at('gallery-paper').material.emissiveIntensity<.1);
  parent.traverse(o=>{
    if(o.isMesh)assert.ok(o.geometry.attributes.position.array.every(Number.isFinite),o.name);
  });
});

test('清溪陆门和水关的包角沿正面砖缝收口，四面法线朝外',()=>{
  for(const spec of [landGate,canalGate]){
    const top=spec===landGate?7.5:10.2,base=spec===landGate?-.23:-.986;
    const mesh=new Mesh(gateVault(spec,top)),ray=new Raycaster();
    const x=spec.inner+spec.wing;
    for(const side of [-1,1])for(const face of [-1,1]){
      for(let j=0;j<19;j++){
        const y=base+(top-.218-base)*(j+.5)/19;
        ray.set(new Vector3(side*(x+1),y,face*(spec.depth-.166)),new Vector3(-side,0,0));
        const hit=ray.intersectObject(mesh,false)[0];
        assert.ok(hit&&Math.abs(hit.distance-.983)<.0001);
        assert.ok(hit.face.normal.x*side>.99);
      }
    }
  }
});

test('the voussoirs form unbroken arched soffits above both the towpath and the road',()=>{
  for(const spec of [landGate,canalGate]){
    const {inner,depth,spring,rise}=spec;
    const mesh=new Mesh(gateVault(spec,spec===landGate?7.5:10.2));
    const ray=new Raycaster(),up=new Vector3(0,1,0);
    for(const t of [-.91,-.232,.411,.977])for(let i=-49;i<=49;i++){
      const x=inner*i/50;
      ray.set(new Vector3(x,0,depth*t),up);
      const hit=ray.intersectObject(mesh,false)[0];
      assert.ok(hit&&hit.distance>spring,'missing or low ceiling '+x);
      const curve=spring+rise*Math.sqrt(1-(x/inner)**2);
      assert.ok(Math.abs(hit.distance-curve)<.055,x+' '+hit.distance+' '+curve);
    }
  }
});
