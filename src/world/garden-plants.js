import * as THREE from 'three/webgpu';
import {gardenMaterial,patch} from './garden-surface.js';
import {fenceDetails,lashGate} from './garden-bamboo.js';

const tau=Math.PI*2, {sin,cos}=Math;
const v=(x,y,z)=>new THREE.Vector3(x,y,z);
const earthColors=[0x654735,0x987051,0x805b44,0x594334];
const greens=[0x4b702a,0x587433,0x648632,0x577b34,0x8e9c39,0x78a344,0x97ba52];
const cabbages=[0x47642e,0x4f723b,0x508245,0x63924f,0x76974c,0x819d44,0x779845,0xa2b968,0xc3cb6f,0xb3ca66];

// The centre line, its two folds and the two rippled edges all follow
// the same local stem. A blade has a shaded root and a thin curling edge.
function blade(length,width,rise,sag,seed,kind,color) {
  const g=new THREE.BufferGeometry(),p=[],tex=[],idx=[],rgb=[];
  const n=kind==='vine'?9:7, tint=new THREE.Color(color);
  const edge=kind==='vine'?[.02,.68,.87,.75,1,.81,.62,.56,.28,.012]:[.026,.31,.58,.84,1,.81,.44,.051];
  const twist=sin(seed*1.87)*.33;
  for(let j=0;j<=n;j++){
    const t=j/n;
    const sway=width*.23*sin(seed+2.57*t)*t;
    for(let i=-2;i<=2;i++){
      const s=i*.5;
      const curl=sin(t*12.6+seed+s*2)*.114+sin(t*33+seed)*.05;
      const radius=edge[j]*width*(1+.148*s*sin(3*t+seed));
      const x=s*radius+sway;
      const cup=width*(kind==='vine'?.18:.46);
      const y=t*rise+sin(Math.PI*t)*sag+(cup*s*s+x*twist+width*curl*s*s)*sin(.1+.91*t*Math.PI);
      const l=length*t+(kind==='vine'?(t<.4?-.36:.04):.054)*radius*s*s;
      p.push(x,y,l);
      tex.push(.249+.236*s,.015+.97*t);
      const a=(.59+.57*Math.sqrt(t))*(1+s*s*.114+.053*cos(seed+10*t))*(s===0?1.18:1);
      rgb.push(tint.r*(a+(s===0?.17:0)),tint.g*a,tint.b*(a+(s===0?.14:0)));
      if(j<n&&i<2){
        const k=j*5+i+2;
        idx.push(k,k+5,k+1,k+1,k+5,k+6);
      }
    }
  }
  g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(tex,2));
  g.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function twig(place,points,radius,color,n=5) {
  const path=new THREE.CatmullRomCurve3(points);
  const g=new THREE.TubeGeometry(path,Math.max(3,points.length*2-2),radius,n,false);
  place(patch(g),color,0,0,0);
}

function leafyBed(part,onions) {
  return part((box,place)=>{
    const soil = new THREE.SphereGeometry(1,28,13);
    const p=soil.attributes.position,tint=new THREE.Color(),colors=[];
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
      const grit=sin(38*x+4*z)*cos(17*z+y*2);
      const dip=.016*cos(x*10)*y*y;
      // A spherical seam runs straight through the crown of a flattened
      // sphere. Project fine loam into the bed's horizontal footprint.
      soil.attributes.uv.setXY(i,.5+x*.491,.5+z*.491);
      p.setXYZ(i,x*(1.012+.014*grit),y*(y<0?.256:.128)+grit*.015+dip,z*(.284+.022*grit));
      tint.setHex(0x78563e).multiplyScalar(.74+.19*grit+.16*y+.12*sin(19*x+5*z));
      colors.push(tint.r,tint.g,tint.b);
    }
    soil.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    soil.computeVertexNormals();
    place(patch(soil,'earth'),0x6a4830,0,-.032,0);
    for(let j=0;j<39;j++){
      const x=.857*sin(j*13.76),z=.226*cos(j*7.7);
      const h=.125*Math.sqrt(Math.max(0,1-(x/.997)**2-(z/.284)**2));
      const k=.018+.029*sin(j*15.603)**2;
      place(patch(new THREE.SphereGeometry(k,5,3).scale(1,.699,1.34),'earth'),
        earthColors[j%4],x,h-.041,z,.12,j*1.193);
    }
    if(onions){
      for(let j=0;j<13;j++){
        const x=(j-6)*.134,z=sin(4.8*j)*.116;
        const y=.058-.041*x*x;
        for(let i=0;i<6;i++){
          const a=2.3999*i+j*3.22;
          const wide=.035+.117*sin(a*13.2)**2;
          const length=.14+.224*cos(a*4.35)**2;
          place(blade(wide,.014,length,.055,a,'stalk',greens[1+(j+i)%4]),
            0x79915a,x,y,z,0,a,.026*sin(a));
        }
        place(patch(new THREE.SphereGeometry(.034,8,5).scale(1,1.91,1),'stem'),0xd7dba2,x,y+.034,z);
      }
    }else for(let j=-1;j<=1;j++){
      const x=j*.574, y=.056-Math.abs(j)*.018;
      for(let i=0;i<10;i++){
        const a=i*2.39996+j*3.24;
        const inner=i/10;
        const k=.88+.15*sin(j*6.39+i*7.2)**2;
        place(blade(k*(.287-.26*inner),.099-.027*inner,.064+.213*inner,
          .057+.018*sin(a),a,'cabbage',cabbages[i]),0x6a8935,
          x,y,.028*sin(2.2*j),0,a,.08*cos(a));
      }
    }
  });
}

function leaf(place,root,yaw,size,seed,climber=true) {
  const u=sin(yaw), w=cos(yaw);
  const stalk=root.clone().add(v(u*.054,.021+.037*sin(seed*2.34),w*.054));
  twig(place,[root,stalk],.0039,0x6e873a,4);
  const rise=size*(-.24+.43*sin(seed*4.41));
  const color=greens[Math.floor(Math.abs(seed*1.8))%greens.length];
  place(blade(size,size*(climber?.55:.37),rise,.039,seed,'vine',color),
    color,stalk.x,stalk.y,stalk.z,.29*sin(seed),yaw,.57*cos(seed*1.71));
}

function flower(place,root,scale,seed) {
  for(let i=0;i<5;i++){
    const a=i*tau/5+seed;
    place(blade(.033*scale,.014*scale,.016*scale,.004,seed,'petal',0xf8c638),
      0xfad145,root.x,root.y,root.z,.085,a,.22);
  }
  place(patch(new THREE.SphereGeometry(.011*scale,7,4)),0xf79b17,root.x,root.y+.008,root.z);
}

function gourd(place,root,seed){
  const k=.59+.32*cos(seed*1.18)**2;
  const stem=root.clone().add(v(.037*sin(seed),-.108,.091*cos(seed)));
  twig(place,[root,root.clone().lerp(stem,.52).add(v(.008,.024,.024)),stem],.006,0x6c8f38);
  const form=[[.002,-.363],[.022,-.358],[.038,-.337],[.042,-.281],[.038,-.228],
    [.035,-.164],[.029,-.107],[.026,-.045],[.016,-.012],[.005,.004]];
  const g=new THREE.LatheGeometry(form.map(([r,h])=>new THREE.Vector2(r*k,h*k)),18);
  const p=g.attributes.position,colors=[],color=new THREE.Color(0x9eaf55);
  for(let i=0;i<p.count;i++){
    const x=p.getX(i), y=p.getY(i), z=p.getZ(i), ridge=i%20>=10;
    const f=(ridge?1.09:.96);
    p.setXYZ(i,f*x+y*y*.253*sin(seed),y,f*z+y*.071*cos(seed));
    const cc=(ridge?1:.70)+.34*y;
    colors.push(color.r*cc,color.g*cc,color.b*cc);
  }
  g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));g.computeVertexNormals();
  place(patch(g,'fruit'),0x91b041,stem.x,stem.y,stem.z);
}

function vineCanopy(part){
  return part((box,place)=>{
    lashGate(place);
    // Hang the longer fruit by the posts outside the player's headroom.
    const points=[];
    for(let i=0;i<=24;i++){
      const p=v((i-12)*.105,.043*sin(i*1.17)-.01,.065*cos(i*1.16));
      points.push(p);
      const yaw=i%2?0:Math.PI;
      leaf(place,p,yaw+.89*sin(3.76*i),.167+.088*sin(8.38*i)**2,i+1);
      leaf(place,p,yaw+2.42+.55*sin(6.8*i),.124+.084*cos(i*1.8)**2,i+14.46);
      if(i%5===2)flower(place,p,.85+.32*sin(i),i);
      if(i===2||i===5||i===21)gourd(place,p,i);
    }
    twig(place,points,.0091,0x516732);
    for(const sign of [-1,1]){
      const knots=[];
      for(let i=0;i<=28;i++){
        const a=i*1.02+sign;
        const p=v(sign*1.146+.062*cos(a),.010-i*.09,.061*sin(a));
        knots.push(p);
        if(i%2===0 && i<25)leaf(place,p,a+.16,.159+.036*sin(i),i+sign*.57);
        if(i===3||i===11)flower(place,p,.68,a);
        if(i%8===1){
          const tips=[p];
          for(let t=0;t<14;t++)tips.push(p.clone().add(v(.02*cos(t*.91),-.013*t,.024*sin(t*.91)+t*.008)));
          twig(place,tips,.0023,0x96ac47,3);
        }
      }
      twig(place,knots,.009,0x516c2f);
    }
  });
}

function beanPoles(part){
  return part((box,place)=>{
    for(let i=0;i<5;i++){
      const x=(i-2)*.386;
      for(const s of [-1,1]){
        place(patch(new THREE.CylinderGeometry(.014,.019,1.738,8)),0xa48856,x,.794,s*.068,-s*.202,0,.034*sin(i));
      }
      for(let j=0;j<3;j++){
        place(patch(new THREE.TorusGeometry(.029,.006,4,9)),0xbc9966,x,1.289+j*.012,0,.5*Math.PI,.23);
      }
      const nodes=[];
      for(let j=0;j<14;j++){
        const y=.117*j+.082;
        const p=v(x+.032*sin(j*1.99+i),y,.222-y*.19+.029*cos(j*2.12+i));
        nodes.push(p);
        const id=i*13.17+j;
        if(j%2)leaf(place,p,id*2.158,.117+.065*cos(id)**2,id,false);
        if(j===4||j===11){
          leaf(place,p,id*2.158+2.74,.145,id+2,false);
          for(const side of [-1,1]){
            const k=v(side*.02,-.062,.027+.028*side);
            twig(place,[p,p.clone().add(k),p.clone().add(v(.042*side,-.131,.067)),p.clone().add(v(.047*side,-.18,.106))],
              .0067,0x92a04a);
          }
          if(i%2)flower(place,p,.5,j);
        }
      }
      twig(place,nodes,.005,0x536a24,4);
    }
    for(let j=0;j<3;j++)place(patch(new THREE.CylinderGeometry(.017,.017,1.98,7)),0x967242,
      0,.52+j*.528,.08-j*.036,0,0,Math.PI*.5);
  });
}

export function cropRows(part){
  return {
    cabbage:leafyBed(part,false),
    onions:leafyBed(part,true),
    trellis:beanPoles(part),
  };
}

export function growVegetables(part,item){
  const rows=cropRows(part);
  const bed=item('crop',rows.cabbage);
  const bulbs=item('allium',rows.onions);
  const vine=item('vine',vineCanopy(part));
  const trellis=item('trellis',rows.trellis);
  const [cane,lash]=fenceDetails(part,item);
  const material=gardenMaterial();
  for(const recipe of [bed,bulbs,vine,trellis,cane,lash]){
    recipe.material=material;
    recipe.tints=[];
  }
  return function plant(place,d){
    const seed=Math.abs(Math.floor((d.gate?.x??0)*1473+d.width*1281+(d.gate?.z??0)*713));
    function instance(record,offset,params){
      place(record,...params);
      record.tints.push([0xffffff,0xe6ecc2,0xe1f0e6,0xf4ebd2][(seed+offset)%4]);
    }
    if(d.gate?.vine)instance(vine,7,d.gate.vine);
    d.canes?.forEach(([x,y,z,yaw,height],i)=>{
      const sunBleached=(i+seed)%3===1;
      place(cane,x,y,z,yaw,1,height,1);
      cane.tints.push(sunBleached?0xffda98:(i%2 ? 0xddebdd : 0xe7ecba));
      instance(lash,i,[x,y,z,yaw]);
    });
    if(!d.rows?.length)return;
    d.rows.forEach((row,i)=>instance(i && (seed+i)%3===0?bulbs:bed,i,row));
    if (d.rows.length>=3)instance(trellis,5,d.rows[0]);
  };
}

// A two-metre bay centred on the same soil ridge used for walking.
// The matrices shear only the longitudinal axis to follow the incline.
// The canes stay upright and the hanging fruit stays vertical.
function gourdBay(part,variant){
  return part((box,place)=>{
    for(const x of [-.634,.483]){
      for(const side of [-1,1]){
        const tilt=.011*sin(x+side*3.56);
        twig(place,[v(x,-.14,side*.61),v(x+tilt,.914,side*.285),v(x,2.067,-side*.082)],.025,0xa28449,7);
        if((x<0?1:-1)*side!==(variant?1:-1))continue;
        const stem=[];
        for(let i=0;i<=18;i++){
          const a=2.14*i+x*3.72;
          const p=v(x+.043*cos(a),i*.104+.103,side*(.54-.0334*i)+.042*sin(a));
          stem.push(p);
          if(i>0&&i<17){
            leaf(place,p,side*Math.PI*.473+sin(a)*.972,.143+.071*cos(a*.66)**2,a+variant);
          }
          if(i===9||i===16)flower(place,p,.714,a);
          if(i===13)gourd(place,p.clone(),a);
        }
        twig(place,stem,.0083,0x607438);
      }
      for(let j=-1;j<=1;j++)place(patch(new THREE.TorusGeometry(.069,.012,5,11)),0x87552a,x,1.894+j*.017,0,1.391,.011,j*.17);
    }
    for(const side of [-1,1]){
      twig(place,[v(-1.016,.97,.302*side),v(.01,.939,.319*side),v(1.016,.97,.302*side)],.017,0x8b773e,6);
    }
    twig(place,[v(-1.016,1.939,0),v(0,1.912,0),v(1.016,1.939,0)],.031,0x967644,7);
    const crown=[];
    for(let i=0;i<=21;i++){
      const a=i*.981+2.45*variant,sign=i%2?1:-1;
      const p=v(-1+2*i/21,1.941+.045*cos(a),.079*sin(a));
      crown.push(p);
      leaf(place,p,(sign>0?0:Math.PI)+.579*sin(a),.182+.093*sin(a*4.61)**2,a);
      if(i%3!==0)leaf(place,p,(sign<0?0:Math.PI)-.193+.611*cos(a),.129+.073*sin(a*.53)**2,a+6.97);
      if(i%6===3)flower(place,p,.92,a+.57);
      if(i===2+variant*3||i===11+5*variant)gourd(place,p,a+.57);
    }
    twig(place,crown,.011,0x526e32);
    const trail=[];
    for(let i=0;i<=11;i++){
      const p=v(-.075+.084*cos(i*.653)-.029*i,1.937-i*.079,(variant?1:-1)*(.194*sin(i*.488)+.062*i));
      trail.push(p);
      if(i%3!==0)leaf(place,p,i*2.174,.13+.063*cos(i)**2,i*1.18);
      if(i===3)gourd(place,p,i+variant);
    }
    twig(place,trail,.007,0x658138,4);
  });
}

export function gourdRows(part,root,rows){
  if(!rows.length)return [];
  const mat=gardenMaterial();
  const bays=[[],[]];
  for(const {stations,seed} of rows){
    for(let i=1;i<stations.length;i++){
      const a=stations[i-1],b=stations[i],dx=b.bx-a.bx,dz=b.bz-a.bz;
      const len=Math.hypot(dx,dz);
      if(len<.54||len>4.9)continue;
      const m=new THREE.Matrix4();
      const step=(b.bg-a.bg)*.5;
      const h=.982+.041*cos(seed*.813);
      m.set(
        dx*.5,0,-dz/len,(a.bx+b.bx)*.5,
        step,h,0,(a.bg+b.bg)*.5,
        dz*.5,0,dx/len,(a.bz+b.bz)*.5,
        0,0,0,1,
      );
      bays[(seed+i)&1].push(m);
    }
  }
  return bays.map((list,k)=>{
    const mesh=new THREE.InstancedMesh(gourdBay(part,k),mat,list.length);
    const tints=[0xfff0bf,0xdde194,0xe4efcf,0xe8f7ef,0xf5f6de];
    mesh.name='crop-gourd-vines-'+k;
    mesh.userData.reflectionDetail=true;
    mesh.receiveShadow=true;
    for(let i=0;i<list.length;i++){
      mesh.setMatrixAt(i,list[i]);
      mesh.setColorAt(i,new THREE.Color(tints[i%tints.length]));
    }
    mesh.computeBoundingSphere();
    root.add(mesh);
    return mesh;
  });
}
