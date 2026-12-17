import * as THREE from 'three/webgpu';
import {jinxiLinks} from './jinxi-links.js';
import {riverbankPool} from './riverbank-pool.js';
import {barrowKit,rimRadius} from './handcart-art.js';
import {createGroundShade} from '../ground-shade.js';
import {paintedStone,solid,stonework} from './river-craft.js';
import {pushAlignedOrObbCollider} from '../song-metrics.js';

const flagstone=[0x8d8d80,0x7d7e72,0x777d75,0x838176,0x909081,0x7d8076,0x89887d];
const shade=[0xd6dbaf,0xcfd69b,0xdfe7b5,0xd6cf91,0xcddea6,0xbfd1a5];
const {abs,cos,sin,PI,min,max}=Math;

// 'out' is distance away from the wall, perpendicular to the towpath.
// The landing ends at the cutwater on either bank. Keep the crown of the
// bridge and its two different slopes out of this lattice of paving stones.
function grade(a,ground){
  const y=ground+.046;
  const lip=a<10?max(0,min(1,(a-4.36)/1.53)):max(0,min(1,(31.94-a)/2.38));
  return y+max(0,min(.192,2.515-y))*lip;
}

export function quayHeight(x,z,ground){
  if(abs(z-926)>3.3)return -Infinity;
  for(const {wallX,side,tz} of jinxiLinks){
    const a=(x-wallX)*side;
    if(a>=-2.427&&a<=(side<0?6.52:5.964)&&abs(z-tz)<2.402||
      a>=(side<0?29.12:29.677)&&a<=41.937&&abs(z-tz)<2.646-(a-29.677)*.059)
      return grade(a,ground)+.013;
  }
  return -Infinity;
}

function paving(link,ground,random){
  const {wallX,side,tz}=link;
  function point(a,u){
    const x=wallX+side*a,z=tz+u;
    return [x,grade(a,ground(x,z)),z];
  }
  return stonework((quad,relief)=>{
    function stone(a,b,u,v,edge=false){
      const verts=[point(a,u),point(a,v),point(b,v),point(b,u)];
      if(side<0)verts.reverse();
      const color=edge?0x807b6b:flagstone[Math.floor(random()*flagstone.length)];
      relief(verts,color,[0,.006+random()*.011,0],.014+random()*.012);
      for(let i=0;i<4;i++){
        const p=verts[i],q=verts[(i+1)%4];
        quad([q,p,[p[0],p[1]-.125,p[2]],[q[0],q[1]-.125,q[2]]],color,.674);
      }
    }
    function strip(start,end,n,width,rough){
      const step=(end-start)/n;
      for(let i=0;i<n;i++){
        const a=start+step*i,b=start+step*(i+1);
        const t=i/n;
        const half=width+(rough?-.795*t+random()*.208:.182*t);
        const curb=.182;
        if(!rough||i<8){
          stone(a,b,-half-curb,-half,true);
          stone(a,b,half,half+curb,true);
        }
        let u=-half;
        for(let k=0;u<half-.001;k++){
          const next=u+(k===0&&i%2?.531:1.089)+.153*(random()-.5);
          const v=next>half-.411?half:next;
          if(!rough||i<n-3||random()>.131)stone(a,b,u,v);
          u=v;
        }
      }
    }
    strip(-2.427,side<0?6.52:5.964,17,2.298,false);
    strip(side<0?29.12:29.677,41.937,24,side<0?2.798:2.626,true);
  });
}

function verge(pool,link,ground,colliders,random){
  const {side,tz,wallX}=link;
  const {willow,shrubs,grass,place}=pool;
  const tint=()=>shade[Math.floor(random()*shade.length)];
  const sites=[
    [4.081,-6.177,.737],[5.791,8.302,1.01],[6.405,15.47,.767],
    [31.3,-6.83,1.135],[33.87,6.46,.939],[36.64,12.62,1.264],
    [38.63,-9.77,.756],[29.2,-15.37,.848],
  ];
  for(const [a,u,h] of sites){
    const x=wallX+a*side,z=tz+u,y=ground(x,z);
    if(y<1.83||abs(ground(x+.52,z)-ground(x-.52,z))>.54)continue;
    const angle=(side===1?0:PI)+(random()-.5)*1.397+(a>20?PI:0);
    const w=h*(.85+.241*random());
    place(willow,x,y-.064*h,z,angle,w,h,tint());
    pushAlignedOrObbCollider(colliders,{ox:x,oz:z,baseY:y,ly0:-.111,w:.455*w,d:.455*w,h:h*2.872,tag:'jinxi-willow'});
    ground.collisionGuard?.registerObstacle({x,z,width:.772*w,depth:.772*w,kind:'willow'});
    for(let i=0;i<37;i++){
      const yaw=i*2.398+random()*.346;
      const r=.387+random()*(a<10?1.259:2.41);
      const dx=x+cos(yaw)*r,dz=z+sin(yaw)*r;
      const g=ground(dx,dz);
      if(g<2.197||abs(dz-tz)<3.166||abs(dx-wallX)<3.131||abs(g-y)>.251)continue;
      const woody=i<6;
      const d=(woody?.712:.322)*(.72+.731*random());
      place(woody?shrubs:grass,dx,g-.095*d,dz,yaw,d,d*(.657+.553*random()),tint());
    }
  }
}

export function jinxiQuays(parent,ground,colliders,box,mats){
  const root=new THREE.Group();
  root.name='jinxi-bridge-approaches';
  root.userData.noConsolidate=true;
  parent.add(root);
  const stone=paintedStone(),pool=riverbankPool(root,'jinxi');
  const kit=barrowKit(),loads=[];
  let seed=91236;
  const random=()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;};
  for(const link of jinxiLinks){
    const {wallX,tz,side}=link;
    for(const [a,b,w] of [[-2.427,6.52,2.673],[29.12,41.937,2.731]]){
      const xa=wallX+side*a,xb=wallX+side*b;
      ground.addPavedZone?.(min(xa,xb),max(xa,xb),tz-w,tz+w);
    }
    const landing=paving(link,ground,random);
    solid(root,'jinxi-granite-threshold',landing,stone,false);
    verge(pool,link,ground,colliders,random);
    // A rest on either side of the axle keeps a loaded handcart upright.
    const a=side<0?4.336:30.982;
    const x=wallX+a*side,z=tz+(side<0?4.056:-4.149),y=ground(x,z);
    const yaw=side<0?.718:-.387;
    const cart=new THREE.Group();
    cart.position.set(x,y+rimRadius,z);
    cart.rotation.y=yaw;
    root.add(cart);
    loads.push(cart);
    kit(cart,side<0?2:1);
    const shade=createGroundShade(cart,4,'jinxi-load-shadow',{opacity:.582});
    shade.mesh.userData.noConsolidate=true;
    shade.add(0,-rimRadius,-.036,1.954,1.924);
    shade.add(0,-rimRadius,0,.315,.694);
    for(const s of [-1,1]){
      shade.add(s*.393,-rimRadius,-.397,.382,.414);
      box(cart,[.061,.499,.068],[s*.393,-.186,-.391],mats.oiledTeak);
      box(cart,[.114,.048,.143],[s*.393,-.41,-.397],mats.cedarWood);
    }
    shade.commit();
    pushAlignedOrObbCollider(colliders,{ox:x,oz:z,baseY:y,yaw,lz:-.249,w:1.04,d:1.671,h:1.119,tag:'jinxi-cargo'});
  }
  const trees=pool.install();
  function update(viewer){
    if(!viewer)return;
    trees(viewer);
    for(const cart of loads)cart.visible=cart.position.distanceToSquared(viewer)<117*117;
  }
  return {root,update};
}
