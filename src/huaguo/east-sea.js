import * as T from 'three/webgpu';
import {attribute, mix, vec3, abs, normalWorldGeometry, positionLocal, vec2, float, smoothstep} from 'three/tsl';
import {tslNoise2} from '../tsl/material-base.js';
import {scan} from '../tsl/surface-maps.js';
import {eastSea} from '../realm-links.js';
import {isle,riverX,riverWidth,riverY,randomSource} from './survey.js';
import {grid,surveyIsland} from './terrain.js';
import {cataract} from './cascade.js';
import {seaStacks,distantGroves} from './sea-stacks.js';
import {ridgeClouds,islandClouds} from './mists.js';

function islandVista(root){
  const relief=surveyIsland(null,true);
  const stone=new T.MeshStandardNodeMaterial({roughness:.877,side:T.DoubleSide});
  const p=positionLocal,c=attribute('color','vec3');
  const plane=vec2(p.x.add(p.z.mul(.666)),p.y.negate().add(p.z.mul(.342)));
  const granite=scan('marble_cliff_06',plane.div(vec2(42,86))).albedo;
  const cap=smoothstep(.31,.767,abs(normalWorldGeometry.y));
  const n=tslNoise2(plane.mul(vec2(.111,.076)));
  const earth=granite.mul(vec3(.691,.945,.939)).mul(n.mul(.682).add(.524));
  const rock=c.mul(mix(.46,.962,cap)).add(earth.mul(mix(.721,.094,cap)));
  stone.colorNode=mix(rock,vec3(.121,.208,.208),float(1).sub(smoothstep(-161,81,p.z)).mul(.356));
  relief.mesh(root,stone);
  const groups=seaStacks(root,true,stone);
  const rand=randomSource(2619);
  for(let i=0;i<8985;i++){
    const x=rand()*396-198,z=rand()*369-184;
    const y=relief.ground(x,z);
    if(y<.71||Math.abs(x)<15&&z> -63&&z<15)continue;
    if(Math.abs(y-relief.ground(x+2,z))>3.94||Math.abs(y-relief.ground(x,z-2))>3.09)continue;
    const orchard=(x-31)**2+(z-37)**2<1246||(x+38)**2+(z-11)**2<875;
    const blossom=orchard&&rand()>.23;
    groups.push([x,y-.397,z,1.32+rand()*3.46,blossom?(i%3?0xe78c91:0xffd9c2):null]);
  }
  for(let i=0;i<717;i++){
    const x=rand()*117-61;
    if(Math.abs(x)<14.6)continue;
    const z=-19.9+1.4*Math.cos(x*.146),bottom=relief.ground(x,z+1.041),top=relief.ground(x,z-6.57);
    if(top>bottom+4.57)groups.push([x,bottom+rand()*(top-bottom),z-1.28,1.238+rand()*2.064]);
  }
  distantGroves(root,groups);
  const fill=new T.MeshLambertMaterial({color:0x418080,side:T.DoubleSide});
  const brook=new T.Mesh(grid(8,58,(a,b)=>{
    const z=b*144+9;
    return [riverX(z)+(a*2-1)*riverWidth(z),riverY(z),z];
  }),fill);
  root.add(brook);
  cataract(root,false,true);
  cataract(root,true,true);
  const pool=new T.Mesh(new T.CircleGeometry(21.38,32),fill);
  pool.position.set(-2.41,isle.pool,-1.1);
  pool.rotation.x=-Math.PI*.5;
  root.add(pool);
  ridgeClouds(root,[...islandClouds,[0,15,-6,57,13,0],[-223,6,164,214,23,.57],[248,6.5,186,231,38,-.13],
    [-200,89,-45,246,49,.068],[225,58,91,191,28,-.54]],.62);
  // Return for automated matching of summits on the two sides of the gate.
  return relief.ground;
}

export function createEasternHorizon(scene){
  const root=new T.Group();
  root.name='east-sea-huaguo';
  root.position.set(eastSea.summit,0,eastSea.z);
  root.rotation.y=-Math.PI/2;
  root.scale.setScalar(1.82);
  root.visible=false;
  scene.add(root);
  let height;
  function update(x,z){
    const d=(eastSea.summit-x)**2+(eastSea.z-z)**2;
    if(d<3670**2&&!height)height=islandVista(root);
    root.visible=Boolean(height)&&d<3570**2;
  }
  return {root,update,get height(){return height;}};
}
