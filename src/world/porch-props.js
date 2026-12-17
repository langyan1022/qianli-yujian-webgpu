import * as THREE from 'three/webgpu';
import { clamp, dot, positionGeometry, length, mix, normalMap, sin, smoothstep, uv, vec2, vec3 } from 'three/tsl';
import { SongStandardNodeMaterial, tslNoise2 } from '../tsl/material-base.js';
import { scan } from '../tsl/surface-maps.js';

const tau=Math.PI*2;
function mesh(pos,tex,rgb,index){
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(tex,2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

function cutLogs(){
  const pos=[],rgb=[],tex=[],index=[];
  const color=new THREE.Color(),n=15;
  let seed=714;
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const add=(x,y,z,u,v,hex,k)=>{
    color.setHex(hex).multiplyScalar(k).toArray(rgb,pos.length);
    pos.push(x,y,z);
    tex.push(u,v);
    return pos.length/3-1;
  };
  const cuts=[0xbd925e,0xa27742,0xce9d62,0xaf8051,0x997248];
  // Settle each irregular cut on the actual outline of the previous row.
  // Split billets have a flat edge so a fixed row spacing leaves air gaps.
  const support=new Float32Array(1001).fill(.063);
  function seat(x,outline){
    const bottom=[],top=[];
    for(let i=0;i<outline.length;i++){
      const a=outline[i],b=outline[(i+1)%outline.length];
      const first=Math.ceil((x+Math.min(a.u,b.u))*1000)+500;
      const last=Math.floor((x+Math.max(a.u,b.u))*1000)+500;
      for(let j=first;j<=last;j++){
        const t=((j-500)*.001-x-a.u)/(b.u-a.u||1);
        const v=a.v+(b.v-a.v)*t;
        top[j]=Math.max(top[j]??-1,v);
        bottom[j]=Math.min(bottom[j]??1,v);
      }
    }
    let y=0;
    bottom.forEach((v,j)=>{y=Math.max(y,support[j]-v);});
    top.forEach((v,j)=>{support[j]=v+y;});
    return y;
  }
  // A common irregular contour keeps the bark and the cut ends together.
  // The local grain follows an off-centre pith even on a split piece.
  function log(x,z,r,split){
    const bark=rand()<.5?0x593e2a:0x49352b, cut=cuts[Math.floor(rand()*cuts.length)];
    const phase=rand()*tau, slope=(rand()-.5)*.35;
    const bounds=[],bias=.19+.17*rand(),pith=.19*rand()-.1;
    const lean=(rand()-.5)*.004;
    const back=-.305+.024*rand();
    const roll=split?.17*(rand()-.5):0;
    const groove=Math.floor(rand()*n);
    for(let i=0;i<n;i++){
      const a=tau*(i+rand()*.19)/n;
      const d=r*(1+Math.sin(phase+3*a)*.042+rand()*.046);
      const u=Math.cos(a)*d;
      const v=split?Math.min(Math.sin(a)*d,bias*r+u*roll):Math.sin(a)*d;
      bounds.push({u,v,w:z+slope*v+rand()*.006,k:.58+.58*rand()});
    }
    const y=seat(x,bounds);
    const p=pos.length/3;
    for(let j=0;j<=n;j++){
      const {u,v,w,k}=bounds[j%n];
      const face=split&&v>=bias*r+u*roll-.0001;
      for(const t of [0,.82,1]){
        const shrink=t===1?.964:1;
        add(x+u*shrink+(1-t)*lean,y+v*shrink,back+(w-back)*t,
          j/n,3+t*.66,face?cut:bark,k*(.54+.46*t));
      }
      if(j<n){
        for(let l=0;l<2;l++){
          const i=p+3*j+l;
          index.push(i,i+3,i+4,i,i+4,i+1);
        }
      }
    }
    const center=add(x,y-.005,z+.002,pith,-.073,cut,.71);
    const rim=pos.length/3;
    for(let j=0;j<n;j++){
      const {u,v,w,k}=bounds[j];
      for(const t of [.75,.873,.932,.964]){
        const wood=t<.932;
        add(x+u*t,y+v*t,w+.0006,(u*t/r)+pith,(v*t/r)-.073,
          wood?cut:bark,wood?(t<.87?.845:1.045):k*(t<.96?1.16:.56));
      }
      const a=rim+4*j, b=rim+4*((j+1)%n);
      index.push(center,a,b);
      for(let l=0;l<3;l++)index.push(a+l,a+l+1,b+l,b+l,a+l+1,b+l+1);
    }
    for(let i=0;i<2;i++){
      const {u,v,w}=bounds[(groove+7*i)%n];
      const t=.21+.46*rand();
      const mid=add(x+u*t,y+v*t,z+(w-z)*t+.007,0,0,0x412612,.49);
      for(const sign of [-1,1])add(x+u*.9+sign*v*.017,y+v*.9-sign*u*.017,w+.002,0,0,0x38291c,.82);
      index.push(mid,mid+1,mid+2);
    }
  }
  for(let j=0;j<4;j++){
    const count=j%2?5:6;
    for(let i=0;i<count;i++){
      const x=(i-(count-1)/2)*.147+.003*(rand()-.5);
      log(x,-.035+rand()*.094,.061+.005*rand(),j===3 || (i===0&&j===2));
    }
  }
  for(let i=0;i<3;i++)log((i-1.06)*.145,.01+rand()*.029,.048+.018*rand(),i!==2);
  return mesh(pos,tex,rgb,index);
}

export function stackedFirewood(part){
  const geometry=part((box,place)=>{
    place(cutLogs(),0xffffff,0,0,0);
    // UVs beyond the end-grain disc use the same bark finish as the stack.
    function support(w,h,d,x,y,z) {
      const g=new THREE.BoxGeometry(w,h,d),q=g.attributes.uv;
      for(let i=0;i<q.count;i++)q.setXY(i,.14*q.getX(i),3+.73*q.getY(i));
      place(g,0x825434,x,y,z);
    }
    for(const z of [-.277,-.012])support(.972,.068,.098,0,.029,z);
    for(const s of [-1,1]){
      for(const z of [-.259,-.033])support(.047,.632,.049,.463*s,.307,z);
      for(const h of [.478,.512])support(.061,.016,.297,.463*s,h,-.146);
    }
  });
  const material=new SongStandardNodeMaterial({roughness:.88,side:THREE.DoubleSide,vertexColors:true});
  const bark=scan('chinese_cedar_bark',uv());
  const strip=smoothstep(1.6,2.6,uv().y);
  const knot=tslNoise2(uv().mul(3.4)).mul(.092);
  const grain=length(uv()).add(knot);
  const rings=sin(grain.mul(79)).mul(.074).add(sin(grain.mul(32)).mul(.067));
  const ends=tslNoise2(uv().mul(53)).mul(.33).add(.801).add(rings);
  const b=clamp(dot(bark.albedo,vec3(4.75,6.93,2.67)).add(.23),.32,1.67);
  material.colorNode=vec3(mix(ends,b,strip));
  material.normalNode=normalMap(vec3(bark.xy.mul(.5).add(.5),1),vec2(strip.mul(.75)));
  material.name='split-firewood';
  return {name:'firewood',geometry,material,matrices:[]};
}

// Profile coordinates include the return of the lip. The third value
// darkens recesses and the fourth controls how much glaze is left.
function pot(profile,hex,k,round=27){
  const g=new THREE.LatheGeometry(profile.map(([r,y])=>new THREE.Vector2(r*k,y*k)),round);
  const {position:p,uv:q}=g.attributes;
  const arr=new Float32Array(p.count*3),c=new THREE.Color();
  for(let i=0;i<p.count;i++){
    const [r,h,tone,glaze]=profile[i%profile.length];
    const a=q.getX(i)*tau;
    const d=r*k*(1+.007*Math.cos(3*a+2*h)+.006*Math.sin(6*a));
    p.setXYZ(i,d*Math.sin(a),k*(h+.0018*Math.sin(5*a)),d*Math.cos(a));
    c.setHex(hex).multiplyScalar(tone).toArray(arr,i*3);
    q.setXY(i,glaze,h);
  }
  g.setAttribute('color',new THREE.BufferAttribute(arr,3));
  return g;
}

const jar=[
  [.066,-.018,.25,.09],[.127,-.012,.51,.11],[.131,.011,.77,.2],[.119,.017,.57,.1],
  [.122,.035,.88,.28],[.149,.08,.97,.34],[.191,.171,1.02,.36],[.215,.259,.95,.5],
  [.224,.342,1.03,.88],[.223,.389,1.02,.81],[.221,.409,.79,.88],[.217,.415,.68,.84],
  [.222,.422,1.3,.97],[.221,.431,1.17,.93],[.212,.437,.61,.96],[.209,.45,.89,.89],
  [.199,.479,1.1,.92],[.179,.502,.91,.95],[.136,.529,1.11,.95],[.117,.542,.7,.94],
  [.113,.56,.68,1],[.124,.581,1.09,.96],[.138,.586,1.27,.9],[.139,.597,.8,.95],
  [.135,.604,1.45,.86],[.124,.61,1.67,.9],[.111,.607,1.25,.95],[.104,.596,.74,.89],
  [.101,.581,.42,.79],[.1,.561,.28,.77],[.104,.537,.22,.72],[.138,.516,.16,.48],
];
const lid=[
  [0,.6,.43,.72],[.12,.601,.55,.77],[.143,.597,.7,.79],[.148,.607,1.36,.89],
  [.143,.619,1,.86],[.136,.625,1.41,.9],[.129,.631,1.09,.89],[.072,.649,1.12,.89],
  [.045,.651,.92,.89],[.02,.655,.69,.83],[.019,.675,.88,.87],[.036,.683,1.03,.9],
  [.034,.695,1.19,.98],[.014,.704,1.22,.95],[0,.706,.91,.98],
];
function jarKit(part){
  return part((box,place)=>{
    for(const [x,z,k,hue] of [[-.24,.06,1,0x84482c],[.22,-.059,.796,0x47685d],[.153,.283,.52,0xa56039]]) {
      const top=k===1?jar:jar.map(([r,y,...rest])=>[
        r*(1+(k<.6?.18:.09)*Math.sin(Math.PI*y/.61)),
        y,...rest,
      ]);
      place(pot(top,hue,k),0xffffff,x,0,z);
      if(k===1){
        const water=new THREE.CircleGeometry(.112,29);
        const tex=water.attributes.uv;
        for(let i=0;i<tex.count;i++)tex.setXY(i,1.1,.56);
        place(water,0x21302c,x,.56,z,-Math.PI*.5);
      }else{
        place(pot(lid,k<.6?0x955127:0x324d44,k),0xffffff,x,0,z);
      }
      for(const sign of [-1,1]){
        const points=[[.172,.5],[.212,.523],[.236,.505],[.241,.474],[.224,.45],[.202,.447]]
          .map(([dx,y])=>new THREE.Vector3(dx*sign*k,y*k,.02));
        const ear=new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points),10,.014*k,7,false);
        const {uv:q,position:p}=ear.attributes;
        for(let i=0;i<q.count;i++)q.setXY(i,.8,p.getY(i)/k);
        place(ear,hue,x,0,z);
      }
    }
  });
}

export function yardJars(part){
  const material=new SongStandardNodeMaterial({side:THREE.DoubleSide,vertexColors:true});
  const glaze=uv().x;
  const p=positionGeometry.xz.add(positionGeometry.y.mul(vec2(.31,.436)));
  const patch=tslNoise2(p.mul(18));
  const clay=tslNoise2(p.mul(364));
  const wheel=sin(uv().y.mul(307).add(patch.mul(2.76))).mul(.056);
  const style=mix(vec3(.773,.68,.573),vec3(1.213,1.121,1.144),patch);
  const pores=mix(.434,1.06,smoothstep(.073,.177,clay));
  material.colorNode=style.mul(pores).mul(clay.mul(.23).add(.84).add(wheel));
  material.roughnessNode=mix(.912,.181,glaze).add(patch.mul(.074)).add(wheel);
  material.name='hand-thrown-glaze';
  return {geometry:jarKit(part),material};
}
