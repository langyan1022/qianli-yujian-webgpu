import * as THREE from 'three/webgpu';
import { uploadInstances } from '../instance-upload.js';
import {plantAtlas} from '../tsl/outdoor-blocks.js';
import {cameraViewMatrix,diffuseColor,length,mix,normalWorldGeometry,positionView,smoothstep,vec3} from 'three/tsl';
import {orchardMaterials,twigWind} from '../tsl/orchard-node.js';
import {geometryBuilder,branchSweep} from './branch-sweep.js';

const {sin,cos,PI,pow,floor,max,min}=Math,tau=2*PI;
const pt=(x,y,z)=>new THREE.Vector3(x,y,z);
const add=(p,a,d,rise)=>pt(p.x+cos(a)*d,p.y+rise,p.z+sin(a)*d);
const mixPoint=(a,b,t)=>a.clone().lerp(b,t);
const ageForms=[
  // Seedling, old spreading pine, split leader, high forest pine, windward pine.
  {height:2.48,radius:.072,reach:.691,base:.234,limbs:19},
  {height:3.84,radius:.164,reach:1.524,base:.368,limbs:21},
  {height:4.29,radius:.137,reach:1.068,base:.405,limbs:18},
  {height:5.71,radius:.132,reach:1.215,base:.393,limbs:25},
  {height:3.753,radius:.134,reach:1.292,base:.389,limbs:19},
];
function source(seed){
  return ()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;};
}

let needles;
function foliage(){
  if(needles)return needles;
  const map=typeof Image==='undefined'
    ? new THREE.DataTexture(new Uint8Array([90,121,70,255]),1,1)
    : plantAtlas('pine-sprays') ?? new THREE.TextureLoader().load('./assets/woodlands/branchlets.webp');
  if(map.isDataTexture)map.needsUpdate=true;
  map.colorSpace=THREE.SRGBColorSpace;
  map.anisotropy=4;
  map.name='scroll-pine-sprays';
  const mat=new THREE.MeshLambertNodeMaterial({
    vertexColors:true,map,side:THREE.DoubleSide,alphaTest:.26,
  });
  mat.name='scroll-pine-needles';
  mat.positionNode=twigWind();
  mat.normalNode=mix(vec3(0,1,0),normalWorldGeometry,.39).normalize().transformNormalByViewMatrix(cameraViewMatrix);
  mat.alphaTestNode=mix(.283,.133,smoothstep(12,84,length(positionView)));
  mat.emissiveNode=diffuseColor.rgb.mul(vec3(.129,.108,.076));
  return needles=mat;
}

// Both levels share all leader and branch attachment points. The auxiliary
// geometry has a separate seed so a missing twig cannot move the next bough.
export function pineModel(form,far=false){
  const wood=geometryBuilder(),sprays=geometryBuilder();
  const rand=source(67513+form*157),twig=source(4891+form*997);
  const cut=branchSweep(wood,source(47287+form),1.34,false);
  const {height:H,radius:R,reach:W,base,limbs}=ageForms[form];
  const old=form===1,split=form===2,lean=form===4,sapling=form===0;
  const light=new THREE.Color(1.016,.991,.797),cool=new THREE.Color(.712,.835,.822);
  function tips(p,yaw,tilt,roll,len,width,lightness){
    const ix=sprays.mark(),col=twig()<.31?2:1,row=twig()<.5?0:1;
    const side=pt(-sin(yaw)*cos(roll),sin(roll),cos(yaw)*cos(roll));
    const dir=pt(cos(yaw)*cos(tilt),sin(tilt),sin(yaw)*cos(tilt));
    side.addScaledVector(dir,-side.dot(dir)).normalize();
    const tint=twig()<.51?light:cool;
    const normal=pt(.47*cos(yaw),.51+sin(tilt)*.31,.47*sin(yaw));
    const steps=far?1:2,bend=.064+twig()*.091;
    for(let i=0;i<=steps;i++){
      const f=i/steps,m=p.clone().addScaledVector(dir,len*f);
      m.y-=4*f*(1-f)*len*bend;
      for(const j of [-1,1]){
        const n=normal.clone().addScaledVector(side,j*.31).normalize();
        const pos=m.clone().addScaledVector(side,j*len*width*.5);
        sprays.point(pos,(col+.5+j*.492)/4,(row+.049+.94*f)/2,lightness*(.52+.48*f),n,tint);
      }
      if(i)sprays.strip(ix+2*(i-1),1);
    }
  }
  function fan(p,a,rise,len,shade,count,seed){
    const samples=source(seed);
    for(let j=0;j<count;j++){
      const u=(j+samples()*.51)/count-.5;
      const tilt=rise+.53*samples()+.097*Math.sin(u*4);
      const roll=(samples()-.5)*1.78;
      const l=len*(.92+samples()*.28)*(far?1.133:1);
      tips(p,a+u*2.802,tilt,roll,l,far?1.482:1.067,shade);
    }
  }
  function bough(p,a,reach,rise,h,special){
    const weight=R*(.173+.144*(1-h))*(special?1.55:1);
    const yaw=a+.421*(rand()-.5),knee=add(p,a,reach*.238,rise*.382+.038);
    const elbow=add(knee,yaw,reach*.287,rise*.157-.026-reach*.068);
    const outer=add(elbow,a-.538*(rand()-.5),reach*.235,rise*.174);
    const end=add(outer,yaw,reach*.24,rise*.287+.051);
    const tint=.914+.205*h;
    if(!far)cut([p,knee,elbow,outer,end],[weight,weight*.852,weight*.637,weight*.432,.007],special?8:5,1.1);
    else cut([p,elbow,end],[weight,weight*.679,.012],3,1.1);
    const len=(sapling?.37:.485)*(.84+.46*rand())*(special?1.233:1);
    const seed=floor(rand()*1e8),r=source(seed);
    fan(end,yaw,.022+h*.32,len,tint,far?3:6,seed);
    const forks=special?9:6;
    for(let j=0;j<forks;j++){
      const u=(j+.5)/forks,side=(j%2===0?1:-1);
      const from=u<.44?mixPoint(knee,elbow,u/.44):u<.75?
        mixPoint(elbow,outer,(u-.44)/.31):mixPoint(outer,end,(u-.75)/.25);
      const angle=yaw+side*(.735+r()*.704);
      const d=(.335+r()*.299)*len*(1.53-.771*u);
      const fork=add(from,angle,d*.644,(r()-.32)*d*.66);
      const tip=add(fork,angle-.134*side,d*.356,.037+r()*d*.52);
      if(!far){
        cut([from,fork,tip],[.0126,.0085,.0032],3,.983);
        fan(tip,angle-side*.317,-.167+.362*h,len*.8,tint*(.84+.165*u),5,seed+j+1);
        tips(fork,angle+side*1.182,.427,.716*side,len*.652,.982,.894*tint);
      }else if(j===1||j===2||j===forks-2||j===forks-1){
        fan(from,angle-side*.238,-.049+.273*h,len*.925+d*.804,tint*.915,2,seed+j+1);
      }
    }
    if(!far)for(let j=0;j<3;j++){
      const angle=yaw+PI*.5*(j%2?-1:1);
      tips(j===2?outer:elbow,angle,.76,.09,len*.928,1.129,tint);
    }
  }
  function leader(fork){
    const knots=[],radii=[];
    const N=12,Y=fork?H*.768:H;
    for(let i=0;i<=N;i++){
      const h=i/N;
      const wave=(old?.178:lean?.128:.072)*(sin(10.81*h)+sin(23.2*h)*.29)*min(1,h*4);
      const x=wave+(split?-.753*pow(max(0,h-.25)*1.333,.88):lean?1.763*pow(h,1.067):.124*h);
      const z=.14*sin(9.652*h)*min(1,h*3)+.052*h;
      const p=fork?add(fork,-.267,1.221*pow(h,.731)+wave,(Y-fork.y)*h):pt(x,Y*h,z);
      knots.push(p);
      radii.push(R*(fork?.646:1)*(.103+.916*pow(1-h,.677)));
    }
    if(!fork){
      knots.unshift(pt(0,-.43,0),pt(0,.016,0));
      radii.unshift(R*1.08,R*1.538);
      knots[2].y=.133;
      radii[2]*=1.179;
      if(!far)for(let i=0;i<8;i++){
        const a=tau*i/8+twig()*.412,reach=R*(2.574+twig()*1.952);
        cut([pt(0,R*1.877,0),add(knots[1],a,R*1.074,R*.583),
          add(knots[1],a-.172,reach*.672,.017),add(knots[1],a,reach,-.228)],
          [R*.731,R*.526,R*.264,.014],7,.942);
      }
    }
    if(far){
      const keep=(_,i)=>!(i%2)||i===knots.length-1;
      cut(knots.filter(keep),radii.filter(keep),5,1.138);
    }else cut(knots,radii,old?14:11,1.138);
    const core=knots.slice(fork?0:2);
    const start=fork?.358:base,amount=fork?13:limbs;
    for(let i=0;i<amount;i++){
      const h=start+(1-start)*(i+.751*rand())/amount;
      const k=floor(h*N),origin=mixPoint(core[k],core[k+1],h*N-k);
      const angle=2.39996*i+.351*(rand()-.5)+(fork?1.782:lean?.98:0);
      const special=old&&!i;
      const falloff=pow((1-h)/(1-start),old?.396:.693);
      const spread=W*(.227+.792*falloff)*(.724+.356*rand())*(fork?.818:1)*(lean?1-.191*cos(angle):1);
      const rise=.132+.171*rand()+(h-.367)*.27;
      bough(origin,angle,special?2.018:spread,special?.033:rise,h,special);
    }
    for(let j=0;j<6;j++)fan(core[N],j*2.41,.286+j*.092,sapling?.287:.417,1.251,far?1:3,j+49);
    if(split&&!fork)leader(core[3]);
  }
  leader(null);
  return {trunk:wood.finish(),crown:sprays.finish()};
}

// Read the anchors before districts get merged, preserving any transformation
// inherited from a courtyard, island or palace group.
export function pinePlacements(root,anchors){
  root.updateWorldMatrix(true,false);
  const inv=root.matrixWorld.clone().invert(),stands=ageForms.map(()=>[]);
  for(const tree of anchors){
    if(!tree.parent)continue;
    tree.updateWorldMatrix(true,false);
    const pose=new THREE.Matrix4().multiplyMatrices(inv,tree.matrixWorld);
    const {pineForm:form,pineTone:tone}=tree.userData;
    const [x,y,z]=pose.elements.slice(12,15);
    const s=pose.getMaxScaleOnAxis();
    const range=THREE.MathUtils.clamp(42*s,28,74);
    stands[form].push({x,y,z,pose,tone,detail:range*range});
    tree.removeFromParent();
  }
  anchors.length=0;
  return stands;
}

// Some district and shrine pines are seeded before the paddy network.
// Resolve them in world coordinates, after the last plot is registered but
// before populating either level of detail or the trunk collision grid.
export function moveFieldPines(stands,groundAt){
  const guard=groundAt.collisionGuard;
  const reserve=(x,z)=>groundAt.isInPaddy(x,z,.64)||Number.isFinite(groundAt.fields?.sample(x,z));
  const stats={moved:0,removed:0};
  const occupied=stands.flat();
  function move(p){
    if(!reserve(p.x,p.z))return true;
    const phase=Math.sin(p.x*13+p.z*19)*4.72;
    for(const r of [2,3.7,5.9,8.7,12.3,16.9,22.36]){
      for(let k=0;k<14;k++){
        const angle=phase+k*2.39996+r;
        const x=p.x+r*Math.cos(angle),z=p.z+r*Math.sin(angle);
        if(reserve(x,z)||groundAt.isInPavedZone?.(x,z,1.31))continue;
        if(guard?.pointNearRoad(x,z,1.55)||guard?.pointInObstacle(x,z,2.45))continue;
        const y=groundAt(x,z);
        if(y<1.1||Math.abs(y-p.y)>2.25)continue;
        if(occupied.some(q=>q!==p&&(x-q.x)**2+(z-q.z)**2<12.25))continue;
        p.x=x;p.z=z;p.y=y-.122;
        p.pose.setPosition(p.x,p.y,p.z);
        stats.moved++;
        return true;
      }
    }
    stats.removed++;
    return false;
  }
  for(let i=0;i<stands.length;i++)stands[i]=stands[i].filter(move);
  return stats;
}

function batch(root,form,list,far){
  const geo=pineModel(form,far);
  const name='scroll-pine-'+form+(far?'-far':'-close');
  const trunk=new THREE.InstancedMesh(geo.trunk,orchardMaterials().bark,list.length);
  const crown=new THREE.InstancedMesh(geo.crown,foliage(),list.length);
  const order=new Int32Array(list.length).fill(-1);
  trunk.name=name+'-trunks';
  crown.name=name+'-needles';
  for(const m of [trunk,crown]){
    m.instanceMatrix.setUsage(THREE.StreamDrawUsage);
    m.userData.woodlandBatch=true;
    m.userData.reflectionDetail=far;
    m.matrixAutoUpdate=false;
    m.castShadow=!far;
    m.receiveShadow=true;
    m.count=0;
    m.visible=false;
    root.add(m);
  }
  crown.setColorAt(0,list[0].tone);
  crown.instanceColor.setUsage(THREE.StreamDrawUsage);
  let n=0,didChange=false;
  function place(i){
    if(order[n]!==i){
      const p=list[i];
      trunk.setMatrixAt(n,p.pose);
      crown.setMatrixAt(n,p.pose);
      crown.setColorAt(n,p.tone);
      order[n]=i;
      didChange=true;
    }
    n++;
  }
  function finish(){
    if(n!==trunk.count||didChange){
      for(const m of [trunk,crown]){
        m.count=n;
        m.visible=n>0;
        if(!n)continue;
        if(didChange)uploadInstances(m);
        m.computeBoundingSphere();
        m.boundingSphere.radius+=.14;
      }
    }
    n=0;
    didChange=false;
  }
  return {place,finish};
}

export function scrollPines(root,stands,preview=false){
  const batches=[],last=pt(Infinity,Infinity,Infinity);
  const stats={total:0,near:0,distant:0,forms:stands.map(list=>list.length)};
  stands.forEach((list,form)=>{
    if(!list.length)return;
    stats.total+=list.length;
    const near=preview?null:batch(root,form,list,false),distant=batch(root,form,list,true);
    batches.push({list,near,distant});
  });
  function update(eye){
    if(!eye||last.distanceToSquared(eye)<1.96)return;
    last.copy(eye);
    stats.near=stats.distant=0;
    for(const {list,near,distant} of batches){
      for(let i=0;i<list.length;i++){
        const p=list[i],dist=(eye.x-p.x)**2+(eye.y-p.y)**2+(eye.z-p.z)**2;
        if(preview||dist<395**2){
          if(!preview&&dist<p.detail){
            near.place(i);stats.near++;
          }else{
            distant.place(i);stats.distant++;
          }
        }
      }
      near?.finish();
      distant.finish();
    }
  }
  function indexTrunks(addTrunk){
    stands.forEach((list,i)=>{
      const {height,radius}=ageForms[i];
      const profile={height:height*.867,radius:radius*1.12};
      for(const p of list)addTrunk(p.pose,profile);
    });
  }
  if(preview)update(pt(0,0,0));
  return {update,indexTrunks,stats};
}
