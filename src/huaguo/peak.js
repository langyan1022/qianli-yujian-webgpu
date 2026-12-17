import * as T from 'three/webgpu';
import {attribute, float, fract, mix, sin, cos, uniform, vec3} from 'three/tsl';
import {createInstancedParticleSprite,tslSoftParticleMask} from '../tsl/material-base.js';
import {SONG_TERRAIN_TIME_UNIFORM as clock} from '../tsl/terrain-foliage-node.js';
import {scrollPines} from '../world/scroll-pines.js';
import {stones} from './rock-garden.js';
import {cliffs} from './minerals.js';
import {isle,noise,randomSource,TAU} from './survey.js';

const {sin:S,cos:C,abs,hypot}=Math;
const centre=[-33.714,isle.summitY,-113.252];

// Two faces of a single fault, displaced outwards after the split. The
// fractured interior is a separate surface with thin seams of warm quartz.
function splitStone(group,flare){
  const rock=cliffs('rocks');
  rock.name='huaguo-birthstone';
  const cracks=attribute('veins','float');
  rock.emissiveNode=vec3(1.833,.783,.213).mul(cracks)
    .mul(flare.mul(3.843).add(.453).add(sin(clock.mul(1.434)).mul(.16)));
  const p=[],idx=[],colour=[],veins=[];
  const c=new T.Color();
  const rows=58,steps=64;
  for(const side of [-1,1]){
    const start=p.length/3;
    for(let j=0;j<=rows;j++){
      const h=j/rows;
      const y=5.063*h-.373;
      const swell=.165+1.63*Math.max(0,1-((h-.452)/.584)**2)**.657;
      const seam=.128*S(y*2.761)+.164*noise(y*1.927,1.617)+.097*noise(y*6.628,-5.66);
      for(let i=0;i<steps;i++){
        const t=i/steps,outer=i<=41;
        const u=outer?S(i/41*Math.PI):0;
        const v=outer?C(i/41*Math.PI):(i-41)/23*2-1;
        const z=v*swell*.859;
        const fault=seam+.134*noise(z*1.573,y*2.66)+.111*noise(z*4.744,y*7.115);
        const w=swell*(.734+.142*noise(u*4.89+v*2.876,y*.993)+.083*noise(y*4.7,v*4.337));
        const x=fault+side*(u*w+.083+h*h*(side===1?.977:.407));
        const cut=side===1?.718+.256*noise(x*2.06,z*1.876):.277*noise(z*1.424,x*2.06);
        const elevation=y-cut*h**4+.067*S(z*3.16+y*3.573);
        p.push(x,elevation,z-.06*x+.162*noise(x*1.92+side,y*.785));
        c.setHex(outer?0x685f50:0x553320);
        c.multiplyScalar(.806+.226*noise(y*2.471+z,x*3.8)+.279*noise(x*14.97,y*9.782)+y*.057);
        colour.push(c.r,c.g,c.b);
        const vein=abs(noise(z*2.376+x*3.93,y*1.716)+noise(z*9.399,y*6.11)*.193);
        const edge=Math.min(t,abs(t-41/steps));
        const inner=outer?Math.max(0,1-edge*25):1;
        veins.push(inner*(.139+.794*Math.exp(-vein*15)+.663*Math.exp(-edge*128)));
        if(j){
          const a=start+(j-1)*steps+i,b=start+(j-1)*steps+(i+1)%steps;
          const tri=[a,b,b+steps,a,b+steps,a+steps];
          if(side<0)tri.reverse();
          idx.push(...tri);
        }
      }
    }
    // The roof of the broken lobes is visible from flight.
    for(let k=1;k<steps-1;k++){
      const a=start+rows*steps;
      if(side<0)idx.push(a,a+k,a+k+1);
      else idx.push(a,a+k+1,a+k);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colour,3));
  g.setAttribute('veins',new T.Float32BufferAttribute(veins,1));
  g.setIndex(idx);g.computeVertexNormals();
  const mesh=new T.Mesh(g,rock);
  mesh.name='huaguo-open-stone';
  mesh.castShadow=mesh.receiveShadow=true;
  group.add(mesh);
}

function driftingGold(root,flare){
  const rnd=randomSource(45172),n=346;
  const positions=new Float32Array(n*3),seeds=new Float32Array(n*3);
  for(let i=0;i<n;i++){
    positions.set([.14*(rnd()-.5),.1+rnd()*2.463,(rnd()-.5)*1.637],i*3);
    seeds.set([rnd()*TAU,rnd(),rnd()],i*3);
  }
  const {sprite}=createInstancedParticleSprite({
    count:n,positions,extraAttributes:{seed:{array:seeds,itemSize:3}},
    cacheKey:'huaguo-cloud-motes',name:'huaguo-cloud-motes',
    materialOptions:{blending:T.AdditiveBlending},
    buildNodes({attrs}){
      const q=attrs.seed;
      const age=fract(q.z.add(clock.mul(.173).mul(q.y.add(.692))));
      const a=age.mul(7.11).add(q.x).add(clock.mul(1.696));
      const w=age.pow(1.4).mul(flare.mul(3.823).add(.626)).mul(q.y.add(.664));
      return {
        positionNode:attrs.position.add(vec3(cos(a).mul(w),age.mul(flare.mul(3.221).add(4.65)),sin(a).mul(w))),
        sizeNode:q.y.mul(.123).add(.041).mul(flare.add(.702)),
        colorNode:mix(vec3(1.97,.528,.064),vec3(2.156,1.366,.573),q.y),
        opacityNode:tslSoftParticleMask(1.597).mul(sin(age.mul(Math.PI)))
          .mul(float(.577).add(flare.mul(.423))),
      };
    },
  });
  root.add(sprite);
}

export function celestialStone(root,land,trail,colliders){
  const [cx,cy,cz]=centre;
  const rnd=randomSource(524183),g=new T.Group();
  g.name='huaguo-rock-of-origin';
  g.position.fromArray(centre);
  g.rotation.y=.734;
  root.add(g);
  const flare=uniform(0);
  splitStone(g,flare);driftingGold(g,flare);
  const light=new T.PointLight(0xffaa58,4,8.62,1.77);
  light.position.set(.069,1.961,1.546);
  g.add(light);
  const garden=stones(root,cliffs('rocks'),'summit-scree',78411);
  const stands=[[],[],[],[],[]];
  function barrier(x,y,z,r,h){
    colliders.push({type:'box',tag:'huaguo-summit',min:[x-r,y-.2,z-r],max:[x+r,y+h,z+r]});
  }
  barrier(cx,cy,cz,1.47,4.27);
  for(let i=0;i<164;i++){
    const a=(i%38)*2.39996;
    const r=i<38?1.35+rnd()*.824:6.48+rnd()*8.949;
    const x=cx+S(a)*r,z=cz+C(a)*r;
    if(trail.projection(x,z,2.487)||i>=38&&z>cz-.629&&x>cx-4.576)continue;
    const h=(.147+rnd()**2*1.132)*(i<38?.693:1.183);
    const y=land.ground(x,z);
    garden.put(x,y-.113,z,h*1.13,h*.914,h*1.34,a,.25*rnd(),-.281*rnd());
    if(h>.391)barrier(x,y,z,h*.834,h*.819);
  }
  garden.finish();
  for(let i=0;i<265;i++){
    const form=i%2?1:4;
    const a=i*2.39996,r=i<8?7.94+rnd()*2.36:14.73+rnd()*96;
    const x=cx+S(a)*r,z=cz+C(a)*r;
    if(r<16.96&&x>cx-5.4&&z>cz-7.5||trail.projection(x,z,3.018))continue;
    const y=land.ground(x,z);
    if(y<80||abs(y-land.ground(x+.491,z))>1.31||abs(y-land.ground(x,z+.591))>1.05)continue;
    const s=.85+rnd()*1.424;
    const pose=new T.Matrix4().makeRotationY(a+.731).scale(new T.Vector3(s,s,s)).setPosition(x,y-.154,z);
    const tone=new T.Color(1.028,1.14+rnd()*.137,.93+rnd()*.067);
    stands[form].push({pose,x,y,z,tone,detail:38*38});
    barrier(x,y,z,.146*s,2.26*s);
  }
  const pines=scrollPines(root,stands);
  let t=32,previous=32;
  function nearby(p){
    return hypot(p.position[0]-cx,p.position[1]-cy,p.position[2]-cz)<10.81;
  }
  function listen(p,audio){
    if(!nearby(p)||t<4.96)return;
    audio.lakeQin(cx,cy+1.8,cz,195.998,.956,p);
    t=0;
  }
  function update(dt,camera,p,audio){
    pines.update(camera.position);
    g.visible=g.position.distanceToSquared(camera.position)<315*315;
    previous=t;t+=dt;
    if(!g.visible)return;
    for(const [at,hz] of [[.473,293.665],[1.144,391.995],[1.79,493.883],[2.681,440]]){
      if(previous<at&&t>=at)audio.lakeQin(cx,cy+1.8,cz,hz,.834,p);
    }
    flare.value=1.29*Math.exp(-t*.474)*Math.min(t*3.86,1)*(.93+.167*S(6.24*t));
    light.intensity=5.22+flare.value*29.56;
  }
  return {nearby,listen,update,centre,flare};
}
