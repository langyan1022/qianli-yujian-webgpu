import * as THREE from 'three/webgpu';
import {abs,diffuseColor,mix,positionGeometry,sin,smoothstep,uniform,uv,vec3} from 'three/tsl';
import {SongStandardNodeMaterial} from '../tsl/material-base.js';
import {
  carve,copies,nearbyCopies,paintedStone,paintedWood,brass,bark,dark,granite,
} from '../world/river-craft.js';

const tau=Math.PI*2, reach=1.052, centre=3.255;
const lacquer=0x692617,bronze=0x876337,verdigris=0x35534a,rim=0x3b3029;
const profile=[[.175,-.329],[.236,-.292],[.292,-.211],[.306,-.136],[.312,0],
               [.306,.136],[.292,.211],[.236,.292],[.175,.329]];

// The tenon goes through the stone socket. Sink the first course far
// enough into the paving for the slope at the edge of the palace walk.
function shoe(){
  return carve(({block,turn,post})=>{
    block(.724,.288,.724,0x646257,0,-.06,0,.058);
    block(.666,.111,.666,granite,0,.115,0,.037);
    turn([[.353,.165],[.354,.183],[.32,.211],[.27,.237],[.242,.291],
      [.249,.332],[.305,.379],[.311,.409],[.275,.437],[0,.437]],0x999388,0,0,0,12);
    post(.25,.03,0x716b5f,0,.283,0,12);
    post(.21,.075,0x635e4f,0,.459,0,12,.233);
  });
}

function lanternPost(){
  return carve(({post,turn,span,block,box})=>{
    post(.105,3.767,0x893320,0,2.331,0,16,.136);
    post(.149,.168,rim,0,.555,0,12,.171);
    for(const [y,r] of [[.645,.151],[3.366,.128],[3.884,.121],[4.104,.126]]){
      post(r,.071,dark,0,y,0,12);
      post(r+.004,.021,bronze,0,y+.018,0,12);
    }
    // Cantilever, tucked brace and a pair of cheeks on the crosspiece.
    block(1.675,.124,.137,lacquer,.484,3.999,0,.014);
    block(.397,.123,.219,rim,.038,3.889,0,.023);
    span([.064,3.403,0],[.629,3.949,0],.096,.092,bark);
    span([.078,3.667,0],[.797,3.947,0],.068,.081,bronze);
    for(const hand of [-1,1]){
      box(1.446,.027,.019,0x9c5e29,.481,3.998,hand*.069);
      block(.34,.094,.077,verdigris,.365,3.907,hand*.076,.008);
    }
    for(const tip of [-.32,1.27]){
      block(.095,.155,.174,bronze,tip,4,0,.018);
      box(.023,.139,.143,rim,tip,3.998,0);
    }
    turn([[.121,4.136],[.171,4.16],[.18,4.198],[.153,4.22],
      [.09,4.253],[.059,4.304],[.041,4.322],[0,4.33]],verdigris,0,0,0,8);
    post(.037,.085,bronze,0,4.342,0,8,.058);
    post(.017,.28,rim,reach,3.806,0,8);
  });
}

// The silk, lacquer caps, bamboo ribs and tassel all share the same
// origin. Scaling a small market lamp cannot detach the tassel.
function caps(){
  return carve(({post,turn})=>{
    turn([[.031,.425],[.124,.369],[.276,.34],[.338,.336],[.344,.32],
      [.284,.308],[.19,.311],[.19,.279]],rim,0,0,0,8);
    post(.219,.047,bronze,0,.311,0,8);
    post(.215,.054,bronze,0,-.311,0,8);
    post(.184,.043,rim,0,-.348,0,8,.161);
    post(.065,.048,dark,0,-.389,0,8,.108);
    post(.014,.139,bronze,0,-.457,0,7);
    post(.037,.066,0x7b1e0e,0,-.545,0,8,.022);
    post(.029,.207,0x8d2815,0,-.669,0,8,.052);
  });
}

function hook(){
  return carve(({post,put,box,strand})=>{
    const ring=(r,t,x,y,z,c)=>put(new THREE.TorusGeometry(r,t,5,18),c,x,y,z);
    // Riveted strap, hook and two intersecting links.
    for(const z of [-.086,.086]){
      for(const x of [-.32,.035,.363,.764,1.27])ring(.016,.009,x,4,z,brass);
      box(.072,.173,.014,rim,reach,4,z);
    }
    ring(.041,.011,reach,3.925,0,bronze);
    ring(.048,.01,reach,3.714,0,bronze);
    strand([[reach-.07,3.957,0],[reach-.061,3.909,0],[reach,3.882,0],
      [reach+.061,3.909,0],[reach+.07,3.957,0]],.011,brass);
    for(const y of [3.775,3.853])post(.031,.028,brass,reach,y,0,10);
  });
}

function detail(){
  return carve(({post,span})=>{
    for(const y of [-.575,-.533,.417])post(.031,.028,brass,0,y,0,10);
    // The flat facets and their bamboo splints share the same eight corners.
    for(let j=0;j<8;j++){
      const point=([r,h],i=j)=>[(r+.003)*Math.sin(i*tau/8),h,(r+.003)*Math.cos(i*tau/8)];
      for(let k=0;k<profile.length-1;k++)span(point(profile[k]),point(profile[k+1]),.008,.008,0x632414,5);
      for(const k of [1,2,6,7]){
        const p=profile[k],wide=k===1||k===7;
        span(point(p),point(p,j+1),wide?.02:.009,.009,wide?lacquer:0xcb7934);
      }
      // Under the eave the fret repeats once on each face.
      for(const h of [-1,1]){
        const at=(t,y)=>point([.308,y*h],j+t);
        const path=[[0,.168],[.36,.168],[.5,.127],[.64,.168],[1,.168]];
        for(let k=1;k<path.length;k++){
          const pt=([u,y])=>at(u,y);
          // Project the infill onto the plane between the two staves.
          const facet=([u,y])=>pt([0,y]).map((c,i)=>c*(1-u)+pt([1,y])[i]*u);
          span(facet(path[k-1]),facet(path[k]),.009,.009,0xb56226);
        }
      }
      const a=j*tau/8;
      span([.02*Math.sin(a),-.588,.02*Math.cos(a)],
           [.058*Math.sin(a),-.786+.03*Math.sin(3*a),.058*Math.cos(a)],.006,.004,0xb74320,4);
    }
  });
}

function silk(){
  const shade=new SongStandardNodeMaterial({roughness:.88,side:THREE.DoubleSide});
  shade.name='waterfront-silk';
  const light=uniform(0);
  const edge=abs(uv().x.mul(8).fract().sub(.5));
  const warp=sin(uv().x.mul(tau*197)).mul(.022).add(sin(uv().y.mul(416)).mul(.037));
  const vellum=smoothstep(0,.09,edge.oneMinus().sub(.5)).mul(.253).add(.748).add(warp);
  const hot=smoothstep(-.332,-.025,abs(positionGeometry.y.add(.036)).negate());
  shade.postDiffuseColorNode=()=>diffuseColor.rgb.mul(vellum).mul(hot.mul(.22).add(.78));
  shade.emissiveNode=mix(diffuseColor.rgb,vec3(1,.532,.135),hot.mul(.485))
    .mul(hot.mul(1.296).add(.402)).mul(vellum).mul(light);
  const mesh=new THREE.LatheGeometry(profile.map(p=>new THREE.Vector2(...p)),8);
  return {mesh,shade,light};
}

const silkTint=gold=>gold?0xda9a48:0xbf4122;

// Read the nested transforms before static batching. Some shopfronts
// stretch the eaves independently along each axis.
export function collectPendants(group,field,red,gold){
  const lamps=[],p=new THREE.Vector3(),scale=new THREE.Vector3(),transfer=new THREE.Matrix4();
  group.updateWorldMatrix(true,true);
  group.traverse(o=>{
    if(!o.isMesh)return;
    const lamp=o.userData.hangingLamp;
    if(lamp){
      const m=o.matrixWorld,e=m.elements;
      p.set(0,-lamp.drop,0).applyMatrix4(m);
      scale.setFromMatrixScale(m);
      const r=lamp.radius/profile[4][0],h=lamp.height/(profile[8][1]-profile[0][1]);
      lamps.push([p.x,p.y,p.z,Math.atan2(-e[2],e[0]),[scale.x*r,scale.y*h,scale.z*r],silkTint(lamp.gold)]);
    }else if(field&&(o.material===red||o.material===gold)){
      p.setFromMatrixPosition(o.matrixWorld);
    }else return;
    if(field&&p.y>=1&&p.y<=11){
      field.add(transfer.makeTranslation(p.x,p.y,p.z),[{channel:1,x:0,z:0,y:0,r:p.y>7?7.4:5.45,value:.96}]);
    }
  });
  return lamps;
}

export function streetLanterns(root,sites,field,ground,colliders,pendants=[]){
  if(!sites.length&&!pendants.length)return null;
  const group=new THREE.Group();
  group.name='bian-street-lanterns';
  root.add(group);
  const mounts=[],lights=[],transfer=new THREE.Matrix4();
  for(const {x,z,gold,yaw,base} of sites){
    const y=Math.max(ground(x,z),base??-Infinity);
    mounts.push([x,y,z,yaw]);
    const lx=x+reach*Math.cos(yaw),lz=z-reach*Math.sin(yaw);
    lights.push([lx,y+centre,lz,yaw,1,silkTint(gold)]);
    field?.add(transfer.makeTranslation(lx,y+centre,lz),[{channel:1,x:0,z:0,r:5.73,value:.854}]);
    for(const [r,a,b] of [[.339,-.08,.492],[.128,.492,4.321]]){
      colliders.push({type:'box',tag:'street-lamp',min:[x-r,y+a,z-r],max:[x+r,y+b,z+r]});
    }
  }
  const wood=paintedWood(field);
  const foot=copies(group,'street-lamp-plinth',shoe(),paintedStone(field),mounts);
  const posts=copies(group,'street-lamp-post',lanternPost(),wood,mounts);
  const links=copies(group,'street-lamp-hook',hook(),wood,mounts,false);
  links.userData.reflectionDetail=true;
  lights.push(...pendants);
  // Only the silk holds a per-instance colour. Its distant glow stays
  // visible while the opaque parts are culled by viewing distance.
  const fixtures=lights.map(l=>l.slice(0,5));
  const trim=copies(group,'street-lamp-caps',caps(),wood,fixtures,false);
  const cage=copies(group,'street-lamp-fret',detail(),wood,fixtures,false);
  cage.userData.reflectionDetail=true;
  const {mesh,shade,light}=silk();
  copies(group,'street-lamp-silk',mesh,shade,lights,false);
  const cull=[nearbyCopies(foot,322),nearbyCopies(posts,322),nearbyCopies(links,65),
    nearbyCopies(trim,235),nearbyCopies(cage,65)];
  function update(t,night,viewer){
    light.value=.022+night*(1.637+.054*Math.sin(t*6.79)+.023*Math.cos(t*11.2));
    for(const select of cull)select(viewer);
  }
  return {mounts,lights,update};
}
