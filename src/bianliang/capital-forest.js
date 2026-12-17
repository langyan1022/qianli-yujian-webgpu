import * as T from 'three/webgpu';
import {cityFrustum,instanceCells} from './instance-cells.js';
import {attribute,cameraPosition,float,mix,positionLocal,smoothstep,vec3} from 'three/tsl';
import {canopyGeometry,canopyMaterial} from '../world/woodland-belt.js';

// Reuse the crown, the pair of side views and the stem lean from the
// close trees. At this size two internal bends aren't visible.
function distantCrown(id){
  const g=canopyGeometry(id);
  g.setIndex([0,1,8,8,1,9,10,11,18,18,11,19,20,22,24,22,28,24,28,26,24,26,20,24]);
  return g;
}

// Continue the same atmospheric perspective across the city wall.
export function canopyHaze(sky,distance){
  const haze=smoothstep(263,3030,distance).mul(.327);
  return mix(sky.uFogColor,sky.uSkyHorizon,.231).mul(haze).mul(vec3(.794,.856,.939));
}

export function capitalForest(root,index,map,sky){
  // A stable subset of the real stems continues the tree line beyond
  // the last full canopy, including the skyline seen in the river.
  const {data,cells}=index;
  const groups=[[],[],[],[]],parts=[];
  for(const {x,z,start,end} of cells.values())for(let p=start;p<end;p+=10){
    const id=data.getUint8(p+6),h=data.getUint8(p+7)/16;
    if(id>=4||h<5.107)continue;
    const y=data.getUint16(p+4,true)*.01;
    const tone=data.getUint8(p+9)/255;
    const keep=.112+.062*T.MathUtils.smoothstep(y,8,37);
    const coin=(Math.imul((p>>>1)^194513,2654435761)>>>0)/4294967296;
    if(coin>keep)continue;
    const u=x+data.getUint16(p,true)/1024,v=z+data.getUint16(p+2,true)/1024;
    const seed=data.getUint8(p+8)/256;
    groups[id].push(u,y,v,seed,tone,h);
  }
  const mat=canopyMaterial(map);
  mat.name='distant-riverside-canopy';
  const tree=attribute('treeAnchor','vec4');
  const d=tree.xyz.sub(cameraPosition).length();
  // Near and far silhouettes meet at the same individual cutoff.
  // A staggered fade avoids an advancing wall while in flight.
  const grow=smoothstep(tree.w.sub(46),tree.w,d);
  const end=tree.w.mul(.518).add(2135);
  const visible=grow.mul(float(1).sub(smoothstep(end.sub(473),end,d)));
  const far=smoothstep(tree.w,tree.w.add(451),d);
  // NodeMaterial evaluates positionNode after instance transforms. Scale
  // about this stem's base, not the model origin at the centre of town.
  mat.positionNode=tree.xyz.add(positionLocal.sub(tree.xyz).mul(visible)
    .mul(mix(vec3(1),vec3(1.916,1.251,1.916),far)));
  mat.emissiveNode=canopyHaze(sky,d);

  const m=new T.Matrix4(),s=new T.Vector3(),c=new T.Color();
  for(const [id,a] of groups.entries()){
    if(!a.length)continue;
    const g=distantCrown(id),n=a.length/6;
    const anchor=new T.InstancedBufferAttribute(new Float32Array(n*4),4);
    g.setAttribute('treeAnchor',anchor);
    const o=new T.InstancedMesh(g,mat,n);
    for(let i=0;i<n;i++){
      const j=i*6,x=a[j],y=a[j+1],z=a[j+2],seed=a[j+3],tone=a[j+4],h=a[j+5];
      const cutoff=285+505*tone*tone;
      anchor.setXYZW(i,x,y,z,cutoff);
      const w=h*(.89+seed*.31);
      m.makeRotationY(seed*Math.PI*2).scale(s.set(w,h,w)).setPosition(x,y-.055*h-.04,z);
      o.setMatrixAt(i,m);
      const light=1.051+.715*seed;
      o.setColorAt(i,c.setRGB(light*(1.078-.311*tone),light*(.977+.124*tone),light*(1.049+.53*tone)));
    }
    o.computeBoundingSphere();
    o.boundingSphere.radius+=23;
    o.name='capital-treeline-'+id;
    o.userData.woodlandBatch=true;
    root.add(o);parts.push(o);
  }
  // The shader fades the farthest possible stem to zero before 2545 m.
  // Keep the full crown expansion and reflected skyline at cell edges.
  const view=cityFrustum(),streams=parts.map(m=>instanceCells(m,256,27));
  const eye=new T.Vector3();
  function inRange(box){return view.visible(box)&&box.distanceToPoint(eye)<2554;}
  return {
    parts,
    update(camera){
      if(!camera?.isPerspectiveCamera)return;
      eye.copy(camera.position);
      view.update(camera);
      for(const batch of streams)batch.select(inRange);
    },
    dispose(){
      for(const obj of parts){
        obj.removeFromParent();obj.geometry.dispose();obj.dispose();
      }
      mat.dispose();
    },
  };
}
