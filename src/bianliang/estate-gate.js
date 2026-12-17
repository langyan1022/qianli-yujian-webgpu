import * as T from 'three/webgpu';
import {joinery,signs,ink,gum,cedar,brass,PI,PAINT,METAL,STONE,LIME}
  from '../world/landmark-joinery.js';
import {passage,plaque} from './estate-joinery.js';
import {hang} from './music-gate.js';

export const streetGate=6.886,innerGate=4.394;
const post=new T.CylinderGeometry(1,1,1,12);
const petal=new T.SphereGeometry(1,9,6);

function pendant(m,x,y,z,tone){
  const {part}=m;
  part(post,tone.red,x,y-.348,z,.184,.789,.184,0,0,0,PAINT);
  if(!m.near)return;
  for(const [drop,r,color] of [[.489,.213,gum],[.568,.231,brass],[.656,.218,tone.trim]]){
    part(post,color,x,y-drop,z,r,.086,r,0,0,0,color===brass?METAL:PAINT);
  }
  part(petal,0xa3763f,x,y-.831,z,.169,.269,.169);
  for(let i=0;i<8;i++){
    const a=PI*i/4;
    part(petal,i%2?0x867850:brass,x+.137*Math.sin(a),y-.796,z+.137*Math.cos(a),
      .09,.181,.062,.377,a,0,METAL);
  }
}

function infill(m,tone,a,b,h){
  const {box}=m,x=(a+b)*.5,w=Math.abs(a-b);
  box(tone.wall,x,h*.5,0,w,h,.381,LIME);
  box(0x686356,x,.431,0,w,.884,.577,STONE);
  box(0x918571,x,.892,0,w,.113,.604,STONE);
  box(gum,x,.993,0,w,.134,.435);
  m.solid(x,-.162,0,w,h+.162,.438,'gate-wall');
  if(!m.near)return;
  const width=w*.86,high=h-2.013;
  for(const s of signs){
    const z=.211*s,mid=1.14+high*.5;
    box(tone.drape,x,mid,z,width,high,.079,PAINT);
    for(const t of signs){
      box(gum,x+t*width*.5,mid,z,width*.074,high+.118,.142);
      box(gum,x,mid+t*high*.5,z,width,.127,.141);
      box(0xba8c4d,x,mid+t*high*.448,z+s*.043,width,.038,.047,PAINT);
    }
    const r=Math.min(.497,width/4);
    box(gum,x,mid,z+s*.065,r*2.167,r*2.167,.105,0,0,0,PI/4);
    box(0x396358,x,mid,z+s*.117,r*1.849,r*1.849,.058,PAINT,0,0,PI/4);
    for(const t of signs){
      for(const k of signs){
        m.part(petal,0x9b7044,x+t*.427*r,mid+k*.427*r,z+.157*s,.251*r,.622*r,.037,0,0,t*k*-.76);
      }
    }
    m.part(petal,brass,x,mid,z+.168*s,.207*r,.207*r,.063,0,0,0,METAL);
  }
}

function gateway(near,detail,p,street){
  const m=joinery(near),{box}=m;
  const {tone}=p,plan={red:tone.red,d:0};
  const w=street?streetGate:innerGate,v=street?1.797:1.31;
  const h=street?5.44:4.458,b=street?2.766:2.149;
  const e=w-.298;
  passage(m,tone,b*2,h-.041);
  for(const s of signs){
    infill(m,tone,b*s,w*s,h);
    for(const z of [-v,v]){
      const outer=z>0;
      for(const r of [b,e]){
        const x=r*s;
        if(!street&&outer&&r===b)pendant(m,x,h,z,tone);
        else{
          m.post(x,z,0,h,.203,tone.red);
          if(near)detail.add('columnBase',x,0,z,.263);
        }
        if(near){
          detail.add('corbel',x,h-.394,z,.633,.384,.653);
          if(outer)box(tone.wood,x,h-.274,0,.193,.241,2*v+.739);
        }
      }
      if(near)detail.add('beam',(b+e)*.5*s,h-.291,z+(outer?.139:-.139),(e-b)/6,.603,.624);
    }
    box(ink,e*s,h-.12,0,.328,.557,v*2+.67);
    if(street){
      const x=3.768*s;
      box(0x655e51,x,.201,v+.392,1.071,.417,.896,STONE);
      box(0x897d67,x,.503,v+.392,.96,.253,.784,STONE);
      box(0xa49987,x,.673,v+.392,1.15,.128,.936,STONE);
      m.solid(x,-.103,v+.39,1.091,.853,.931,'mounting-block');
    }
  }
  for(const z of [-v,v]){
    box(tone.wood,0,h-.227,z,e*2+.736,.46,.425);
    box(tone.trim,0,h-.264,z,e*2+.261,.302,.482,PAINT);
    box(ink,0,h+.103,z,2*w+.834,.219,.727);
    if(!near)continue;
    for(const s of signs){
      const x=s*b*.933;
      box(tone.wood,x,h-.228,z,.11,.156,1.227);
      hang(m,x,h-.29,z+Math.sign(z)*.541,street?.346:.253,.313);
      box(brass,0,h-.366,z+s*.249,2*e,.036,.043,METAL);
    }
  }
  box(tone.wood,0,h+.21,0,w*2+.219,.254,2*v+.898);
  m.solid(0,h-.408,0,2*w,.74,v*2+.924,'gate-beam');
  if(near){
    const count=street?61:39;
    for(let i=0;i<count;i++){
      const x=(w+.406)*2*((i+.5)/count-.5);
      box(i%2?cedar:gum,x,h+.039,0,.093,.115,2*v+2.128);
      for(const s of signs){
        box(0xb49553,x,h+.038,(v+1.075)*s,.105,.131,.079,PAINT);
      }
    }
  }
  if(street)plaque(m,plan,h-.875,v+.354,3.976,1.134);
  else{
    for(const s of signs){
      box(tone.wood,0,h-.647,v*s,b*2,.378,.194);
      box(tone.trim,0,h-.632,v*s,b*2-.171,.199,.222,PAINT);
    }
  }
  m.roof(0,h+.339,0,w*2+2.348,v*2+2.969,street?2.912:2.026,
    {tone:tone.roof,trim:tone.trim,gable:!street||p.style===2});
  return {geometry:m.finish(),site:m.site,plan};
}

export function estateGate(build,p,u,v,y,street){
  return build(p,u,y,v,0,street?'street-gate':'inner-gate',p.style,
    (near,detail)=>gateway(near,detail,p,street),street?p.label:undefined);
}
