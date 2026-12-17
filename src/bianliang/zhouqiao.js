import * as THREE from 'three/webgpu';
import { carve, copies, paintedStone, paintedWood, solid, grey, deep, granite,
  pale, warm, bark, dark, cinnabar, brass } from '../world/river-craft.js';
import { mountFriezes } from './stone-frieze.js';
import { paperLights } from '../world/paper-lights.js';

// Preserve the street profile and the unobstructed navigation channel.
// A row of dressed stone columns takes the load at either side of it.
function pier() {
  return carve(({block,post,box})=>{
    block(2.5,2.29,2.45,deep,0,-.637,0,.192);
    block(2.33,.23,2.29,grey,0,.562,0,.089);
    block(2.18,.131,2.14,granite,0,.733,0,.059);
    post(.895,.277,grey,0,.899,0,12,1.031);
    post(.74,3.991,granite,0,3.014,0,12,.849);
    for(const [i,y] of [1.18,1.52,4.77,5].entries())post(i<2?.863:.798,.124,grey,0,y,0,12);
    post(.945,.297,warm,0,5.168,0,12,.83);
    block(2.09,.314,2.021,granite,0,5.422,0,.09);
    block(2.57,.187,2.17,warm,0,5.617,0,.067);
    box(2.422,.105,2.153,deep,0,5.747,0);
  });
}

function undercroft(width,span,surface,colliders,bz) {
  const half=width*.5;
  return carve(({block,box})=>{
    for(const bank of [-1,1]){
      const z=bank*span/6;
      // A narrow abutment steps down to the carved river wall on each side.
      block(width+.314,5.692,3.15,grey,0,1.424,bank*24.13,.154);
      block(width+.641,.334,3.73,granite,0,4.326,bank*24.13,.116);
      block(width+.547,.213,3.47,pale,0,4.574,bank*24.13,.056);
      block(width+.722,.426,2.767,granite,0,6.001,z,.118);
      block(width+.246,.536,3.14,warm,0,6.432,z,.091);
      for(const sx of [-1,1]){
        const end=sx*(half+.207);
        for(let j=0;j<6;j++)
          block(.421,.776,3.211,j%2?grey:granite,end,j*.75+.177,bank*24.13,.056);
        // Taper the upstream and downstream noses into the current.
        for(let i=0;i<4;i++){
          const radius=1.681-i*.063;
          block(radius,.415,radius,i<2?deep:grey,sx*(half+.167),.184+i*.392,z,.057,0,.785);
        }
        block(1.883,.219,1.883,warm,sx*(half+.166),1.507,z,.083,0,.785);
        block(1.372,.617,1.958,granite,sx*(half+.106),5.602,z,.098);
        block(1.657,.234,2.381,pale,sx*(half+.106),5.896,z,.094);
      }
      const bankCentre=bz+bank*24.13;
      colliders.push({type:'box',tag:'zhouqiao-abutment',min:[-half-.406,-2,bankCentre-1.603],
        max:[half+.406,surface(24.13)-.54,bankCentre+1.603]});
      // Between column bases are real gaps, including above the footing.
      for(let i=0;i<=14;i++){
        const x=(i/14-.5)*(width-.928);
        for(const [low,high,r] of [[-1.84,.99,1.237],[.99,5.31,.86]]){
          colliders.push({type:'box',tag:'zhouqiao-pier',min:[x-r,low,bz+z-r],max:[x+r,high,bz+z+r]});
        }
      }
      for(const side of [-1,1]){
        const x=side*(half+.16);
        colliders.push({type:'box',tag:'zhouqiao-cutwater',min:[x-.934,-1,bz+z-.934],max:[x+.934,1.61,bz+z+.934]});
      }
    }
    // Continuous string courses beneath the paving, cleaved at the same
    // fourteen changes of slope as the gameplay collision and walk mesh.
    for(let j=0;j<14;j++){
      const z0=span*(j/14-.5), z1=span*((j+1)/14-.5);
      const y0=surface(z0), y1=surface(z1);
      const z=(z0+z1)*.5,y=(y0+y1)*.5;
      const len=Math.hypot(y1-y0,z1-z0);
      const tilt=-Math.atan2(y1-y0,z1-z0);
      box(width-.11,.361,len+.08,grey,0,y-.796,z,tilt);
      for(const side of [-1,1]){
        const x=side*(half+.251);
        block(.604,.317,len+.014,granite,x,y-.812,z,.042,tilt);
        block(.869,.136,len+.083,pale,x,y-.639,z,.032,tilt);
        block(.476,.54,len+.028,warm,x,y-.342,z,.034,tilt);
        block(.704,.181,len+.029,pale,x,y-.063,z,.052,tilt);
        if(j<3||j>10){
          const h=y-.82;
          box(.809,h,len+.046,grey,side*(half-.207),h*.5-.124,z);
        }
        for(let k=0;k<6;k++){
          const f=(k+.5)/6;
          const v=THREE.MathUtils.lerp(z0,z1,f);
          block(.068,.337,len/6-.059,k%2?grey:granite,side*(half+.495),
            THREE.MathUtils.lerp(y0,y1,f)-.359,v,.013,tilt);
        }
      }
    }
  });
}

export function stonePost(){
  return carve(({block,post,turn,oval})=>{
    block(.583,.188,.564,granite,0,.091,0);
    block(.434,.119,.423,warm,0,.237,0,.031);
    block(.334,1.065,.334,pale,0,.786,0,.042);
    block(.435,.071,.435,granite,0,1.307,0,.026);
    block(.498,.105,.498,pale,0,1.386,0,.03);
    post(.195,.12,grey,0,1.481,0,8);
    turn([[.116,1.497],[.202,1.541],[.18,1.626],[.129,1.682],[.067,1.782],[0,1.861]],
      pale,0,0,0,12);
    for(let k=0;k<6;k++){
      const a=k*Math.PI/3;
      oval(.052,.091,.052,warm,.151*Math.cos(a),1.583,.151*Math.sin(a),0,6);
    }
  });
}

export function railing(panels,span){
  const length=span/panels;
  return carve(({block,box,oval})=>{
    block(.39,.186,length+.015,granite,0,.097,0,.039);
    block(.303,.116,length,pale,0,.214,0,.023);
    block(.28,.136,length,grey,0,1.091,0,.061);
    block(.28,.089,length,pale,0,1.202,0,.041);
    block(.168,.412,length-.258,warm,0,.506,0,.025);
    for(const s of [-1,1]){
      box(.049,.284,length-.599,grey,s*.081,.506,0);
      block(.031,.188,length-.754,granite,s*.113,.506,0,.014);
      oval(.031,.087,.277,pale,s*.141,.506,0);
    }
    block(.236,.121,length,granite,0,.75,0,.031);
    for(let i=-1;i<=1;i++)block(.142,.264,.168,pale,0,.921,i*length*.223,.032);
  });
}

function lampSupports(rows){
  return carve(({box,span,post,turn})=>{
    for(const [x,y,z,s,,side] of rows){
      const u=x-side*1.21;
      box(.18,.126,.184,dark,u,y+.23,z);
      box(1.362,.118,.117,bark,u+.572*side,y+.667*s,z);
      span([u,y+.127,z],[x-.276*side,y+.667*s,z],.077,.071,cinnabar);
      box(.151,.166,.159,brass,x+.106*side,y+.667*s,z);
      if(Math.abs(z)<31) continue;
      post(.133,3.441,cinnabar,u,y+1.369,z,12,.171);
      post(.211,.231,bark,u,y+2.923,z);
      post(.221,.089,brass,u,y+3.077,z);
      box(.711,.144,.547,dark,u,y+3.161,z);
      turn([[.357,3.214],[.378,3.266],[.244,3.338],[.149,3.557],[.088,3.603],[0,3.77]],
        0x4e5651,u,y,z,8);
      box(1.332,.156,.156,bark,u+.56*side,y+2.82,z);
      span([u,y+2.144,z],[x-.274*side,y+2.82,z],.101,.098,cinnabar);
    }
  });
}

export function buildZhouqiao({parent,groundAt,colliders,bz,span,width,baseY,archRise,light,bridgeLanterns}){
  const zone=new THREE.Group(),axis=new THREE.Group();
  zone.name='zhouqiao-masonry-and-lights';
  axis.name='zhouqiao-stone-crossing';
  axis.position.z=bz;
  zone.add(axis);
  parent.add(zone);
  const stone=paintedStone(light),wood=paintedWood(light);
  const at=z=>baseY+Math.cos(Math.PI*z/span)*archRise;
  const posts=[],slabs=[],lamps=[],columns=[],bulbs=[];
  const panels=28,half=width*.5;
  for(const s of [-1,1]){
    for(let i=0;i<=14;i++)columns.push([(i/14-.5)*(width-.928),0,s*span/6]);
    for(let j=0;j<=panels;j++){
      const x=(half-.265)*s,z=(j/panels-.5)*span;
      const y=at(z);
      posts.push([x,y-.038,z]);
      if(j<panels){
        const next=z+span/panels;
        const height=at(next);
        const pitch=-Math.atan2(height-y,next-z);
        slabs.push([x,(height+y)/2,z+.5*(next-z),0,1,null,pitch]);
      }
      if(j%2===1){
        const lx=x+1.21*s, warm=j%6===3;
        lamps.push([lx,y+.572,z,1.24,warm,s]);
        if(Math.abs(z)>31)bulbs.push([lx,y+1.715,z,1.61,true]);
      }
    }
  }
  bulbs.push(...lamps);
  const illuminants=bulbs.map(([x,y,z,s,gold])=>[x,y,z+bz,s,gold]);
  solid(axis,'zhouqiao-sills',undercroft(width,span,at,colliders,bz),stone);
  copies(axis,'zhouqiao-columns',pier(),stone,columns);
  copies(axis,'zhouqiao-posts',stonePost(),stone,posts);
  copies(axis,'zhouqiao-open-balustrade',railing(panels,span),stone,slabs);
  solid(axis,'zhouqiao-lamp-brackets',lampSupports(lamps),wood);
  const panels3D=mountFriezes(zone,groundAt,stone);
  const sources=[];
  const glow=paperLights(zone,illuminants,wood,light,sources);
  for(const [x,y,z] of illuminants)bridgeLanterns.push([x,y,z]);
  return {
    zone,sources,
    update(t,night,cam){
      const distance=cam?Math.hypot(cam.x,cam.y*.65,cam.z-bz):0;
      zone.visible=distance<565;
      if(!zone.visible)return;
      panels3D.visible=distance<148;
      glow(t,night,distance);
    },
  };
}
