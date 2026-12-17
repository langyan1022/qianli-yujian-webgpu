import * as T from 'three/webgpu';
import {joinery,signs,PI,half,ink,brass,PAINT,METAL} from '../world/landmark-joinery.js';

const {round,max,min,sin,cos}=Math;
const panelColours=[0x9f3323,0xa43625,0x992f20,0xa43524,0x972e24,0x9f3022];
const band=0x432d24,patina=0x76512a,gilding=0xe1b762,red=0x78231a;
const nail=new T.SphereGeometry(1,10,5,0,2*PI,0,half);
const disc=new T.CylinderGeometry(1,1,1,12);
const washer=new T.CylinderGeometry(.9,1,1,10);
const stud=new T.SphereGeometry(1,8,5);
const ring=new T.TorusGeometry(.19,.032,7,24);

function pull(m,x,y,direction){
  const s=direction;
  // Cast bronze rosette and a loose round pull under the stud field.
  // Keep both faces inside the swept 571 mm leaf collider.
  const part=(geo,c,u,v,z,w,h,d,a=0)=>
    m.part(geo,c,x+u,y+v,z*s,w,h,d,s*half,a,0,METAL);
  part(disc,band,0,0,.186,.311,.035,.311);
  part(washer,patina,0,0,.204,.277,.016,.277);
  for(let i=0;i<12;i++){
    const a=(i+.5)*PI/6;
    m.part(stud,i%2?brass:0xc59d62,x+.193*sin(a),y+.193*cos(a),.212*s,
      .054,.088,.016,0,0,-a,METAL);
  }
  part(washer,brass,0,0,.222,.158,.023,.158);
  part(nail,patina,0,0,.236,.121,.043,.121);
  for(const j of signs){
    part(nail,gilding,.06*j,.029,.251,.026,.03,.026);
    m.box(patina,x+j*.063,y-.113,.235*s,.054,.122,.067,METAL);
  }
  m.part(ring,gilding,x,y-.291,.247*s,1,1,1,.026*s,0,0,METAL);
}

export function palaceLeafGeometry(w,h,dir,near){
  const m=joinery(near),centre=dir*w*.5;
  const boards=round(w/.411),pitch=(w-.076)/boards;
  // A single solid core keeps plank seams dark at grazing angles.
  m.box(near?0x441516:0x942e20,centre,h*.5,0,w-.042,h,.326,PAINT);
  if(near)for(let i=0;i<boards;i++){
    const x=dir*(.038+pitch*(i+.5));
    m.box(panelColours[(i*5+boards)%panelColours.length],x,h*.5,0,pitch-.009,h-.027,.361,PAINT);
    for(const s of signs)m.box(0xbc462d,x+pitch*.466,h*.5,s*.181,.008,h-.29,.004,PAINT);
  }
  for(const s of signs){
    for(const end of [.15,w-.143]){
      const hinge=end<.18;
      const x=dir*end;
      m.box(hinge?red:band,x,h*.5,s*.178,hinge?.252:.222,h,.092,hinge?PAINT:METAL);
      if(near){
        m.box(hinge?ink:patina,x+dir*(hinge?.111:-.084),h*.5,s*.221,.041,h,.029,METAL);
        m.box(brass,x+dir*(hinge?.082:-.054),h*.5,s*.228,.013,h,.014,METAL);
      }
    }
    for(const v of [.167,h-.142]){
      m.box(band,centre,v,.181*s,w-.066,.269,.126,METAL);
      if(near)for(const k of signs)m.box(patina,centre,v+k*.112,.238*s,w-.086,.021,.027,METAL);
    }
    for(const v of [.671,h*.511,h-.737]){
      if(!near&&s===1)continue;
      const span=s===1?w*.224:w-.196;
      const x=dir*(.051+span*.5);
      m.box(s===1?band:0x632017,x,v,.191*s,span,.242,.103,s===1?METAL:PAINT);
      if(near){
        m.box(patina,dir*.212,v,.206*s,.293,.424,.068,METAL);
        for(const k of signs)m.part(nail,brass,dir*.201,v+.141*k,.234*s,.044,.032,.044,s*half,0,0,METAL);
      }
    }
  }
  const rows=h<5.5?7:9,cols=max(5,min(11,round((w-1)/.696)+1));
  const step=(h-1.15)/(rows-1);
  for(let i=0;i<cols;i++){
    const x=dir*(.549+i*(w-1.108)/(cols-1));
    for(let k=0;k<rows;k++){
      const y=.58+k*step;
      if(i===cols-1&&Math.abs(y-1.639)<.638)continue;
      if(near){
        m.part(washer,patina,x,y,.198,.125,.044,.125,half,0,0,METAL);
        m.part(nail,(k*3+i)%5?gilding:0xd4a455,x,y,.217,.096,.067,.096,half,0,0,METAL);
        m.part(nail,brass,x,y,-.222,.058,.046,.058,-half,0,0,METAL);
      }else m.box(brass,x,y,.206,.137,.137,.083,METAL);
    }
  }
  if(near)for(const s of signs)pull(m,dir*(w-.559),1.639,s);
  const result=m.finish();
  result.name=near?'palace-vermilion-door':'palace-door-silhouette';
  return result;
}
