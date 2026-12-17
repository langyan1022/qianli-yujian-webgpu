import * as T from 'three/webgpu';
import {joinery,signs,brass,STONE,METAL} from '../world/landmark-joinery.js';
import {DITCH_HEAD} from './bridge-profile.js';
import {float} from 'three/tsl';
import {structureMaterial} from '../tsl/structure-node.js';
import {vault} from './gate-ashlar.js';

const stone=[0x847b6a,0x938b79,0x918470,0x867d6c,0x796e5d];
const bar=new T.CylinderGeometry(1,1,1,8);
const bronze=0x3b3a31;

export function canalHeads(parent,colliders,light){
  const material=structureMaterial(float(0),true,true);
  light?.light(material,{shade:.37,spill:1.072});
  const arch=joinery(true);
  vault(arch,2.764,1.69,0);
  const stones=arch.finish();
  const m=joinery(true);
  for(const side of signs){
    const x=side*11.2;
    m.frame(x,0,DITCH_HEAD);
    // The first slab returns into the sloping apron. The water continues
    // under the grille, with a dark recess behind its metalwork.
    m.box(0x4a473d,0,3.142,-.597,5.054,1.574,.662,STONE);
    m.box(0x282c26,0,3.183,-.264,3.172,1.128,.041,STONE);
    for(let i=-5;i<=5;i++){
      const dz=.031*Math.cos(4*i);
      m.box(stone[(i+7)%5],i*.46,3.376,-.887+dz*.198,.452,1.162,.097,STONE);
      const h=.103+1.186*Math.sqrt(1-(i/5.422)**2);
      m.part(bar,bronze,i*.261,2.664+h*.5,-.12,.034,h,.034,0,0,0,METAL);
    }
    const rim=new T.Mesh(stones,material);
    rim.position.set(x,2.743,DITCH_HEAD+.1);
    rim.scale.set(.543,.543,.676);
    rim.receiveShadow=rim.castShadow=true;
    rim.name='xuande-ditch-arch';
    parent.add(rim);
    m.box(bronze,0,3.129,-.142,2.874,.079,.069,METAL);
    m.box(0x4b4739,0,3.866,-.324,5.126,.347,.683,STONE);
    for(const s of signs){
      m.box(0x625e4e,s*1.995,3.309,-.191,1.079,1.308,.521,STONE);
      m.box(0x655f53,s*1.552,3.613,-.231,.668,.819,.363,STONE);
      for(let i=0;i<3;i++){
        m.box(stone[4-i],s*2.177,2.851+i*.461,-.04,.637,.448,.383,STONE);
      }
      m.box(0x302c23,s*2.172,3.582,.155,.284,.284,.041,METAL);
      m.box(brass,s*2.172,3.582,.185,.154,.154,.048,METAL);
    }
    m.box(0x474435,0,4.016,-.343,5.191,.137,1.156,STONE);
    for(let i=-2;i<=2;i++){
      m.box(stone[2+i],i*1.065,4.147,-.369,1.054,.152,1.247,STONE);
      m.box(0xaaa18e,i*1.065,4.23,-.375,1.051,.028,1.184,STONE);
    }
    colliders.push({type:'box',tag:'imperial-culvert',
      min:[x-2.657,1.45,DITCH_HEAD-.991],max:[x+2.657,4.245,DITCH_HEAD+.248]});
  }
  const head=new T.Mesh(m.finish(),material);
  head.name='xuande-canal-heads';
  head.receiveShadow=head.castShadow=true;
  parent.add(head);
}
