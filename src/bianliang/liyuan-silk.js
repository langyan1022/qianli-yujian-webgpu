import * as T from 'three/webgpu';
import {surfaceMap} from '../tsl/surface-maps.js';
import {SongStandardNodeMaterial} from '../tsl/material-base.js';
import {half,signs,ink,gum,brass,PAINT,CLOTH,METAL} from '../world/landmark-joinery.js';
import {sheetWidth,sheetHeight,works} from './silk-prints.js';

const pole=new T.CylinderGeometry(1,1,1,18);
const brocade=0x8c7142,bronze=0x8b6032,cord=0x503722;
const mounts=[0x53604c,0x866d47,0x645144];

// The handscroll begins on the right. The eastern screen holds the
// opening section and the western one continues it without mirroring.
export function mountPaintings(m){
  const pos=[],uv=[],index=[];
  function print(i,frame,w,h,lo=0,hi=1){
    const {width,height,left,top}=works[i],start=pos.length/3;
    const [x,y,z,yaw]=frame,c=Math.cos(yaw),s=Math.sin(yaw);
    for(const v of [0,1])for(const u of [0,1]){
      const dx=(u-.5)*w;
      pos.push(x+dx*c+.009*s,y+(v-.5)*h,z-dx*s+.009*c);
      const t=u?hi:lo;
      uv.push((left+2+t*(width-4))/sheetWidth,1-(top+2+(1-v)*(height-4))/sheetHeight);
    }
    index.push(start,start+1,start+2,start+2,start+1,start+3);
  }

  const {box,part}=m;
  function hanging(f,j,x){
    const id=1+j*2+(f===1?1:0);
    const item=works[id],h=2.479,w=h*item.width/item.height;
    const b=w+.238,base=4.441,y=base-.048,z=-8.431;
    m.frame(x,base,z);
    box(mounts[j],0,0,-.042,b+.096,3.128,.041,CLOTH);
    box(brocade,0,-.048,-.017,b-.044,h+.171,.018,CLOTH);
    box(ink,0,-.048,-.005,w+.038,h+.041,.009);
    for(const a of signs){
      box(brass,0,h*.5*a-.048+a*.031,0,b-.036,.019,.006,METAL);
      box(0xc6ad71,a*(b*.5+.012),0,-.013,.018,3.103,.01,CLOTH);
      part(pole,ink,0,a*1.544,-.021,a>0?.033:.052,b+.117,a>0?.033:.052,0,0,half);
      part(pole,bronze,a*(b*.5+.083),-1.544,-.021,.061,.069,.061,0,0,half,METAL);
      part(pole,ink,a*(b*.5+.132),-1.544,-.021,.042,.078,.042,0,0,half);
      m.strut([a*b*.411,1.535,-.032],[0,1.935,-.059],.012,.014,cord);
    }
    part(pole,brass,0,1.936,-.057,.029,.142,.029,half,0,0,METAL);
    print(id,[x,y,z,0],w,h);
  }

  function longScreen(f){
    const angle=-f*half,cx=22.938*f,cy=3.697;
    const span=7.46,h=2.518,sections=6;
    m.frame(cx,cy,0,angle);
    box(gum,0,0,-.085,span+.294,3.807,.085);
    box(0x69583b,0,0,-.026,span+.129,3.542,.033,CLOTH);
    const mid=f<0?.284:.736;
    print(0,[cx,cy,0,angle],span,h,mid-.226,mid+.226);
    for(const s of signs){
      box(ink,s*(span*.5+.118),0,0,.129,3.786,.135);
      box(brass,s*(span*.5+.042),0,.033,.023,3.546,.033,METAL);
      box(gum,0,s*1.778,.028,span+.327,.154,.196);
      box(ink,0,s*1.864,.069,span+.492,.068,.122);
      box(brass,0,s*(h*.5+.034),.029,span+.157,.035,.029,METAL);
      for(let j=0;j<sections;j++){
        const u=span*((j+.5)/sections-.5),v=s*1.531;
        box(0x4b5141,u,v,.013,span/sections-.052,.387,.026,CLOTH);
        for(const a of signs){
          box(bronze,u,v+a*.159,.039,1.062,.019,.014,METAL);
          box(bronze,u+a*.525,v,.039,.018,.298,.014,METAL);
          box(brass,u+a*.327,v,.043,.358,.015,.012,METAL);
        }
        box(ink,u,v,.048,.177,.177,.028,PAINT,0,0,half*.5);
        box(brass,u,v,.073,.111,.111,.026,METAL,0,0,half*.5);
      }
    }
    for(let j=0;j<=sections;j++){
      const x=span*(j/sections-.5);
      box(ink,x,0,.027,.034,3.511,.047);
      box(bronze,x,0,.055,.014,3.493,.011,METAL);
    }
  }
  for(const f of signs){
    longScreen(f);
    for(const [j,x] of [11.641,16.103,21.341].entries())hanging(f,j,x*f);
  }
  m.reset();
  return (root,light)=>{
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    g.setIndex(index);
    g.computeVertexNormals();
    const material=new SongStandardNodeMaterial({color:0xffffff,roughness:.887});
    material.name='silk-ink';
    if(typeof document!=='undefined')material.map=surfaceMap('liyuan-silk',false);
    light?.light(material,{shade:.123,spill:1.721});
    const panel=new T.Mesh(g,material);
    panel.name='liyuan-brocade-screen';
    panel.receiveShadow=true;
    panel.userData.roomPiece=true;
    root.add(panel);
  };
}
