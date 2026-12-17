import { BoxGeometry } from 'three/webgpu';
import { STONE, PAVING, signs, LIGHT, METAL } from './landmark-joinery.js';
import { lizhu, lastTread, stairLevel, bankLevel, archSoffit } from './lizhu-plan.js';

const {deck,seat,stairX,first,steps,tread}=lizhu;
const stone=[0x817e71,0x857f70,0x757467,0x727365,0x838578,0x8d887a,0x827e77,0x716f64,0x898a80];
const shale=[0x494e45,0x55584e,0x505343,0x586055,0x626558];
const pick=(i,damp=false)=>damp?shale[Math.abs(i*17)%shale.length]:stone[Math.abs(i*13)%stone.length];

// A closed, six-sided block. Both skins and the soffit use the same
// springing curve, including the last stone where the ring meets each pier.
function shaped(m,n,width,shade,curve){
  const geo=new BoxGeometry(1,1,width,n,1,1);
  const p=geo.attributes.position;
  for(let i=0;i<p.count;i++){
    const [x,y]=curve(p.getX(i)+.5,p.getY(i)+.5);
    p.setXY(i,x,y);
  }
  geo.computeVertexNormals();
  m.surface(geo,shade,false,1,STONE);
  geo.dispose();
}

function ring(m){
  const n=m.near?43:17;
  for(let i=0;i<n;i++){
    const a=-Math.PI*.5+i*Math.PI/n,b=a+Math.PI/n;
    const key=i===(n-1)*.5;
    const center=(a+b)*.5;
    const wet=Math.abs(center)>1.27;
    const thickness=key?.816:.627+.024*Math.sin(i*4.74);
    const at=(u,v)=>{
      const t=a+(b-a)*u;
      const gap=m.near?.00086*(1-u*2):0;
      return [(7.72+v*thickness)*Math.sin(t+gap),12.05+(5.16+v*thickness)*Math.cos(t+gap)];
    };
    shaped(m,m.near?3:2,key?5.265:5.14+.029*Math.sin(i*22.4),key?0xada38a:pick(i+3,wet),at);
    if(m.near&&i>0){
      shaped(m,1,5.115,0x44453e,(u,v)=>{
        const t=a+.00122*(2*u-1);
        return [(7.735+v*.595)*Math.sin(t),(12.05+(5.178+v*.595)*Math.cos(t))];
      });
    }
  }
  // A second, recessed arch holds the staggered infill. Its intrados follows
  // the back of the cut stones so the joints never open onto the sky.
  shaped(m,84,4.938,0x5a594f,(u,v)=>{
    const t=(u-.5)*Math.PI,bottom=12.05+5.674*Math.cos(t);
    return [8.203*Math.sin(t),bottom+(deck-.15-bottom)*v];
  });
  for(const s of signs){
    m.box(0x626155,s*9.75,14.28,0,3.41,7.91,4.96,STONE);
    if(!m.near)continue;
    for(let j=0;j<13;j++){
      const y=12.004+j*.469;
      const inner=h=>8.299*Math.sqrt(Math.max(.0001,1-((h-12.05)/5.707)**2));
      // Lay each course horizontally up to the extrados, with alternating
      // head joints. Never leave the triangular step visible above the ring.
      const length=11.36-inner(y+.45);
      const blocks=Math.max(1,Math.round(length/(1.12+.215*(j%2))));
      for(let k=0;k<blocks;k++){
        const i=(j*113+k*13)*s;
        for(const face of signs){
          m.frame(0,0,face*2.465);
          shaped(m,1,.123+.016*Math.sin(i),pick(i+4,j<2),(u,v)=>{
            const h=y+v*.449;
            const q=(k+(s<0?1-u:u)+.009*(s>0?1-2*u:2*u-1))/blocks;
            const left=inner(h);
            return [s*(left+(11.36-left)*q),h];
          });
        }
      }
    }
    m.reset();
  }
  for(let i=-22;i<=22;i++){
    const u=i*.506;
    const base=archSoffit(Math.min(7.72,Math.abs(u)+.254));
    m.solid(u,base,0,.507,deck-base,5.07,'arch');
  }
  for(const s of signs){
    m.box(0x55584c,9.74*s,11.54,0,3.99,1.26,5.347,STONE);
    m.solid(9.61*s,10.07,0,3.86,2.05,5.32,'foot');
    m.box(0x746f5d,9.74*s,12.258,0,3.92,.232,5.456,STONE);
    m.box(0x505347,9.74*s,12.49,0,3.56,.244,5.299,STONE);
  }
  m.box(0x635f53,0,deck-.195,0,22.85,.263,5.087,STONE);
  for(const s of signs)for(let k=-10;k<=10;k++){
    m.box(pick(k+151),k*1.087,deck-.132,2.492*s,1.079,.208,.279,STONE);
    m.box(0x5d5b4e,k*1.087,deck-.281,2.467*s,1.081,.083,.229,STONE);
  }
}

function pave(m,x,y,z,w,d,rows,cols,depth){
  m.box(0x595950,x,y-.069-depth*.5,z,w,depth,d,STONE);
  if(!m.near){m.box(0x908b79,x,y-.064,z,w,.123,d,PAVING);return;}
  for(let j=0;j<rows;j++){
    const offset=j%2?.5:0;
    for(let i=0;i<cols+offset;i++){
      const start=Math.max(0,i-offset),end=Math.min(cols,i+1-offset);
      m.box(pick(i*27+j*7+23),x+w*((start+end)*.5/cols-.5),y-.054,z+d*((j+.5)/rows-.5),
        w*(end-start)/cols-.009,.107,d/rows-.007,PAVING);
    }
  }
}

function galleryLamp(m,x,y,z){
  const {box}=m;
  m.solid(x,y,z,.361,1.146,.361,'lamp');
  box(shale[3],x,y+.079,z,.368,.159,.368,STONE);
  box(stone[0],x,y+.183,z,.269,.084,.269,STONE);
  box(stone[3],x,y+.454,z,.179,.492,.179,STONE);
  box(shale[1],x,y+.719,z,.382,.085,.382,STONE);
  m.source(x,y+.957,z,.184);
  box(0xdf9643,x,y+.958,z,.243,.418,.243,LIGHT);
  for(const sx of signs)for(const sz of signs){
    box(0x393528,x+sx*.132,y+.952,z+sz*.132,.032,.408,.032,METAL);
    box(0x494033,x+sx*.126,y+.927,z+sz*.117,.019,.011,.05,METAL);
  }
  for(const h of [.794,1.104])box(0x594131,x,y+h,z,.289,.032,.289,METAL);
  box(shale[0],x,y+1.166,z,.461,.069,.461,STONE);
  for(let i=0;i<4;i++)box(stone[3],x,y+1.207+i*.028,z,.396-i*.079,.037,.396-i*.079,STONE);
  box(shale[2],x,y+1.342,z,.067,.106,.067,STONE);
}

function revetment(m){
  if(!m.near)return;
  // Stagger the vertical joints all around the exposed foundation.
  for(let course=0;course<9;course++){
    const y=seat-.276-course*.309;
    for(const [x,z,width,side] of [[9.161,18.924,10.022,0],[4.15,17.29,3.26,1],[8.831,15.658,4.94,0]]){
      const n=Math.round(width/.841),offset=course%2*.5;
      for(let i=0;i<n+offset;i++){
        const a=Math.max(0,i-offset),b=Math.min(n,i+1-offset),w=(b-a)*width/n-.014;
        const t=((a+b)*.5/n-.5)*width;
        const d=.132+.028*Math.sin(i*84.891+course*2.143);
        m.box(pick(i*4+course+6,course>2),x+(side?0:t),y,z+(side?t:0),
          side?d:w,.297,side?w:d,STONE);
      }
    }
  }
  galleryLamp(m,4.421,seat,18.68);
  galleryLamp(m,13.795,seat,18.622);
  for(const [x,v] of [[6.545,7.83],[3.935,-3.877]]){
    const y=bankLevel(v);
    m.box(shale[3],x,y-1.147,v,.462,2.173,.522,STONE);
    m.box(stone[0],x,y-.074,v,.558,.148,.627,STONE);
    galleryLamp(m,x,y,v);
  }
}

function stairs(m){
  revetment(m);
  for(let j=0;j<steps;j++){
    const z=first+(j+.5)*tread,y=stairLevel(z);
    m.box(pick(58+j),stairX,y-.124,z,2.847,.247,tread-.004,PAVING);
    m.box(0x5c5b52,stairX,y-.579,z,2.741,.84,tread+.009,STONE);
    if(m.near)m.box(pick(j*7+23),stairX,y-.048,z+tread*.5-.014,2.829,.068,.049,STONE);
    for(const s of signs){
      const edge=stairX+s*1.352;
      m.box(pick(154+j),edge,y-.072,z,.21,.481,tread-.007,STONE);
      if(s<0)m.box(pick(j+32),edge,(y+10.27)*.5,z,.248,y-10.27,tread+.001,STONE);
      if(j%4===1 || j===steps-1){
        m.box(pick(213+j),edge,y+.543,z,.221,1.136,.221,STONE);
        m.box(0x989386,edge,y+1.1,z,.29,.125,.29,STONE);
      }
    }
  }
  for(const s of signs) {
    const x=stairX+s*1.352;
    for(const h of [.456,.926])m.strut([x,deck+h,first],[x,seat+h,lastTread],.111,.116,0x807865,STONE);
    for(let k=0;k<19;k++){
      const z=first+(2*k+1)*tread,base=stairLevel(z)-.214;
      m.solid(x,base,z,.203,1.349,2*tread,'rail');
    }
  }
  pave(m,9.161,seat,(lastTread+18.92)*.5,10.022,18.92-lastTread,5,9,2.74);
  const rows=m.near?44:14;
  for(let k=0;k<rows;k++){
    const step=(lastTread+4.29)/rows;
    const v=-4.29+k*step;
    const low=bankLevel(v+step),high=bankLevel(v);
    for(let j=0;j<2;j++){
      m.box(pick(15*k+j),4.6975+j*1.095,(high+low)*.5-.105,v+step*.5,
        1.088,.203,Math.hypot(step,high-low)-.006,PAVING,Math.atan2(high-low,step));
    }
    m.box(k%4===0?0x555c4d:0x58584c,5.245,low-1.57,v+step*.5,2.17,2.92,step+.003,STONE);
  }
}

export function lizhuStone(m){
  ring(m);
  for(const s of signs){
    pave(m,s*14.53,deck,0,6.66,5.16,8,6,1.38);
    for(const face of signs){
      if(s>0&&face>0)continue;
      const z=face*2.437;
      for(let i=0;i<5;i++)m.box(pick(28+i),s*(11.87+i*1.327),deck+.23,z,1.313,.46,.338,STONE);
      m.box(0x98917e,s*14.52,deck+.508,z,6.64,.114,.376,STONE);
      m.solid(s*14.52,deck,z,6.64,.599,.33,'coping');
    }
  }
  stairs(m);
}
