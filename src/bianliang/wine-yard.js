import * as T from 'three/webgpu';
import {joinery,signs,ink,gum,brass,red,STONE,PAINT,METAL,CLOTH} from '../world/landmark-joinery.js';
import {wineCourt as f} from './fanlou-plan.js';
import {footed} from './court-cabinetry.js';

const {sin,cos}=Math;
const rim=new T.CylinderGeometry(1,1,1,14);
const bulb=new T.SphereGeometry(1,8,4);
const blade=new T.OctahedronGeometry(1);
const stone=[0x776c59,0x837765,0x8b7f6b,0x7f735e,0x8e8370,0x8a806a];
const ground=f.base+f.yard;

function bed(m,x,z,r,seed){
  const {box,part}=m;
  box(0x66553d,x,.112,z,2*r,.267,2*r,STONE);
  box(0x534435,x,.233,z,2*r-.211,.154,2*r-.211,STONE);
  m.solid(x,-.063,z,r*2,.513,r*2,'tree-bed');
  m.solid(x,.272,z,.624,5,.624,'post');
  for(const s of signs){
    for(let i=0;i<4;i++){
      const a=(i-1.5)*r*.5;
      const k=(i+seed)%6;
      const b=(r-.067)*s;
      box(stone[k],x+a,.338,z+b,r*.5-.009,.197,.218,STONE);
      box(stone[(k+2)%6],x+b,.338,z+a*(1-.181/r),.218,.197,(r-.181)*.5-.009,STONE);
    }
  }
  for(let j=0;j<11;j++){
    const a=j*2.39996+seed;
    const ox=x+r*(.591+.159*sin(j*5.36))*sin(a),oz=z+.666*r*cos(a);
    for(let i=0;i<5;i++){
      const q=a+i*2.4329,u=.099+.036*sin(q),v=.166+.061*cos(2*q);
      part(blade,i%2?0x4f652d:0x637235,ox+u*sin(q),.309+.53*v,oz+u*cos(q),
        .068,v,.049,.817,q,0,PAINT);
    }
    if(j%3===1)part(bulb,seed%2?0xd79223:0xba5941,ox,.543,oz,.061,.086,.064,0,0,0,CLOTH);
  }
}

function lights(m,detail,z,h,sag,n){
  const a=5.916;
  const {box,part}=m;
  for(const side of signs){
    const x=side*a;
    m.post(x,z,0,h+.244,.115,gum);
    for(const y of [.291,.376,h-.11,h+.093]){
      part(rim,brass,x,y,z,.136,.061,.136,0,0,0,METAL);
    }
    part(bulb,0x9a6939,x,h+.338,z,.103,.154,.103,0,0,0,METAL);
    box(red,x,h-.654,z,.153,.868,.172,PAINT);
  }
  // The lanterns hang straight down from a bowed rope. Keep the midspan
  // high enough for a mounted guest and preserve the vista to the house.
  function knot(t){return [a*t,h-sag*(1-t*t),z];}
  let last=knot(-1);
  for(let j=1;j<=2*(n+1);j++){
    const p=knot(-1+j/(n+1));
    m.strut(last,p,.024,.024,0x663e21);
    last=p;
    if(j%2||j>2*n)continue;
    const [x,y]=p,r=j===n+1?.359:j%4?.257:.302;
    const down=r+.131;
    box(ink,x,y-.123,z,.027,.274,.027);
    detail.add('lantern',x,y-down,z,r);
    if(j%4||j===n+1)m.site.lights.push([x,y-down,z,r]);
  }
}

function gardens(ctx,s){
  const {palaces,staticGroup,addOrganicSongTree}=ctx;
  for(const [zone,plots] of [
    ['yard',[[8.149,30.463,1.093,.816,'peach'],[20.856,45.916,1.534,1.214,'broadleaf'],
      [20.628,29.659,1.196,.946,'apricot'],[45.554,45.482,1.714,1.328,'ginkgo']]],
    ['side',[[52.552,-17.912,1.757,1.278,'broadleaf'],[51.277,12.928,1.561,1.159,'peach']]],
    ['rear',[[47.064,-45.715,1.756,1.235,'ginkgo'],[16.433,-36.148,1.741,1.637,'broadleaf'],
      [6.794,-23.814,1.208,1.163,'apricot']]],
  ]){
    const x0=zone==='side'?51:25,z0=zone==='yard'?38:zone==='side'?0:-34;
    palaces.landmark(f.x+s*x0,ground,f.z+z0,0,zone==='side'?24:31,'fanlou-'+zone+'-trees',()=>{
      const m=joinery(true);
      for(const [i,[dx,dz,r,scale,kind]] of plots.entries()){
        const x=s*(dx-x0),z=dz-z0;
        bed(m,x,z,r,i+2+s);
        addOrganicSongTree(staticGroup,f.x+s*dx,ground+.211,f.z+dz,scale,false,kind);
        if(dx>14){
          const q=(dz>0?-1:1)*(r+.572);
          footed(m,x,z+q,0,2*r-.091,.461,.466);
        }
      }
      return {geometry:m.finish(),site:m.site};
    });
  }
}

export function forecourt(ctx){
  for(const s of signs)gardens(ctx,s);
  ctx.palaces.landmark(f.x,ground,f.z+30,0,16,'fanlou-festoon',detail=>{
    const m=joinery(true);
    lights(m,detail,11.595,6.834,1.184,7);
    lights(m,detail,-10.322,6.387,1.085,5);
    return {geometry:m.finish(),site:m.site};
  });
}
