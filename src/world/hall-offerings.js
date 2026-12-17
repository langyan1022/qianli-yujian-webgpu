import * as T from 'three/webgpu';

const {sin,cos,PI,min}=Math;
const sides=[-1,1],lacquer=0x682a1e,edge=0x3d2118,patina=0x4d594a;
const brass=0xae8145,ochre=0xc6a268,ink=0x193c37,silk=0x8b2823;
function turned(c,x,y,z,section,finish,n=24){
  c.custom(new T.LatheGeometry(section.map(([r,h])=>new T.Vector2(r,h)),n),[x,y,z],finish);
}

// Splayed feet, double stretchers and a narrow embroidered hanging.
// Leave the pierced lower panels open so light passes under the table.
function table(c,x,y,z,w,h){
  const inset=w*.5-.204;
  for(const f of sides){
    const u=x+f*(w*.5-.055);
    c.box([.103,.216*h,1.026],[u,y+h*.993,z],edge);
    c.box([.121,.042*h,1.033],[u,y+h*1.11,z],lacquer);
    c.box([.129,.012*h,1.038],[u,y+h*1.101,z],brass);
    for(const v of [z-.361,z+.361]){
      for(const k of [inset,inset*.355]){
        const leg=x+f*k;
        c.box([.118,.899*h,.124],[leg,y+.477*h,v],lacquer,[0,0,f*.041]);
        for(const [b,a,tone] of [[.08,.119,edge],[.146,.022,brass],[.719,.074,edge]]){
          c.box([.149,a*h,.146],[leg+.015*f,y+b*h,v],tone);
        }
      }
    }
    c.box([w-.453,.067*h,.081],[x,y+.311*h,z+f*.37],edge);
    for(const s of sides){
      c.box([.138,.148*h,.829],[x+f*inset,y+.402*h+s*.128*h,z],s>0?lacquer:edge);
    }
  }
  c.box([w,.082*h,.957],[x,y+.959*h,z],lacquer);
  c.box([w-.083,.036*h,.946],[x,y+.907*h,z],brass);
  c.box([w-.194,.141*h,.831],[x,y+.833*h,z],edge);
  const panel=(w-.58)/3;
  for(let i=-1;i<2;i++){
    const u=x+i*panel,v=z+.461;
    c.box([panel-.058,.232*h,.048],[u,y+.765*h,v],lacquer);
    c.box([panel-.129,.171*h,.039],[u,y+.753*h,v+.015],edge);
    for(const f of sides){
      c.box([.244*h,.059*h,.082],[u+f*(panel*.5-.116*h),y+.583*h,v-.061],lacquer,[0,0,f*.806]);
    }
    for(let k=-3;k<=3;k++){
      const a=u+panel*.115*k,b=y+.748*h;
      c.box([.087*h,.087*h,.03],[a,b,v+.037],k%2?0x895132:brass,[0,0,PI/4]);
      c.box([.048*h,.048*h,.021],[a,b,v+.049],ink,[0,0,PI/4]);
    }
  }
  const w2=min(.924,panel*.58),front=z+.497;
  c.box([w2,.018,.842],[x,y+h,z+.083],silk);
  c.box([w2,.813*h,.026],[x,y+.601*h,front],silk);
  for(const f of sides){
    c.box([.026,h*.785,.008],[x+f*w2*.442,y+.602*h,front+.014],brass);
    c.box([w2*.908,h*.023,.009],[x,y+(.603+f*.371)*h,front+.015],brass);
  }
  for(const [q,d] of [[.381,ochre],[.312,ink],[.205,brass],[.123,0x77271c]]){
    c.box([q*h,q*h,.009],[x,y+h*.59,front+.02+(1-q)*.036],d,[0,0,PI/4]);
  }
  for(let j=-9;j<=9;j++){
    c.cyl(.012,.014,h*.074,[x+j*w2*.048,y+h*.163,front],j%2?brass:0x803321,5);
  }
}

function candles(c,x,y,z,s,flame){
  const foot=[[0,0],[.157,0],[.16,.022],[.143,.038],[.138,.066],[.086,.112],
    [.052,.165],[.042,.226],[.061,.238],[.063,.261],[.041,.276],[.038,.355],
    [.069,.397],[.134,.432],[.153,.472],[.089,.479],[0,.465]];
  turned(c,x,y,z,foot.map(([a,b])=>[a*s,b*s]),0x8b693c);
  for(const [h,r] of [[.038,.158],[.246,.071],[.459,.157]]){
    c.cyl(r*s,r*s,.018*s,[x,y+s*h,z],ochre,18);
  }
  c.cyl(.058*s,.063*s,.398*s,[x,y+.664*s,z],silk,16);
  for(let k=0;k<8;k++){
    const a=k*PI/4,h=.079+.066*cos(7.737*k);
    c.cyl(.012*s,.006*s,h*s,[x+.057*s*cos(a),y+(.857-.5*h)*s,z+.057*s*sin(a)],0xad3d29,6);
  }
  flame(x,y+.863*s,z,s);
}

function tripod(c,x,y,z,s){
  const body=[[0,.122],[.154,.151],[.219,.191],[.25,.237],[.261,.32],[.235,.362],
    [.232,.391],[.283,.411],[.285,.445],[.27,.451],[.244,.427],[.22,.412],[.206,.371],[0,.362]];
  turned(c,x,y,z,body.map(([a,b])=>[a*s,b*s]),patina,36);
  c.cyl(.21*s,.183*s,.036*s,[x,y+.379*s,z],0x706354,26);
  for(const [h,r] of [[.218,.246],[.319,.26],[.407,.278],[.439,.286]]){
    c.cyl(r*s,r*s,.018*s,[x,y+s*h,z],0x988152,36);
  }
  for(let j=0;j<3;j++){
    const a=2*j*PI/3;
    const px=x+.171*s*sin(a),pz=z+.171*s*cos(a);
    c.cyl(.038*s,.029*s,.22*s,[px,y+.11*s,pz],patina,10);
    c.cyl(.035*s,.045*s,.029*s,[px,y+.015*s,pz],brass,10);
    const u=x+(j-1)*.056*s,h=(.329+.061*sin(j))*s;
    c.cyl(.006*s,.007*s,h,[u,y+.389*s+h*.5,z],0x5e3724,6);
    c.cyl(.007*s,.008*s,.022*s,[u,y+.382*s+h,z],0xd96926,6);
  }
  for(const f of sides){
    const ring=new T.TorusGeometry(.083*s,.017*s,6,14);
    c.custom(ring,[x+f*.294*s,y+.368*s,z],brass);
    c.sphere([.057*s,.043*s,.052*s],[x+f*.246*s,y+.324*s,z],0x806838,8);
  }
  for(let j=0;j<24;j++){
    const a=j*PI/12;
    c.box([.043*s,.042*s,.019*s],[x+.258*s*sin(a),y+.271*s,z+.258*s*cos(a)],
      j%2?0x8b754e:0x67705a,[0,a,.73]);
  }
}

function rolls(c,x,y,z,s){
  c.box([.653,.065,.561],[x,y+.032,z],edge);
  for(const f of sides)c.box([.648,.068,.04],[x,y+.084,z+f*.254],lacquer);
  for(const [dy,v,tone] of [[.13,-.135,0xd8c59b],[.13,0,0x5e756c],[.13,.135,0xcbb586],
    [.24,-.068,0xccb17a],[.24,.068,0x4c5b5d]]){
    const at=[x,y+dy,z+v],orient=[0,0,PI*.5];
    c.cyl(.065,.065,.565,at,tone,12,orient);
    c.cyl(.024,.024,.692,at,edge,9,orient);
    c.cyl(.067,.067,.042,at,s>0?0x8e3523:0x876e46,12,orient);
  }
}

export function ritualTable(c,{cx:x,floorY,cz,width,depth,scale,pushCol,flame}){
  // Furniture keeps close to human scale even when the architecture
  // has been enlarged. The raised ceremonial path stays clear.
  const s=min(1,1.16/scale);
  const y=floorY+.052,z=cz+depth*.09;
  const w=min(6.4,Math.max(4.4,width*.42)),h=.917*s;
  table(c,x,y,z,w,h);
  pushCol(x,floorY,z,w+.061,h+.452,1.046);
  tripod(c,x,y+h+.009,z,s*1.214);
  for(const f of sides){
    const u=x+f*w*.391;
    candles(c,u,y+h,z,s,flame);
    rolls(c,x+f*w*.248,y+h,z,f);
    for(const k of [-1,0,1]){
      const px=x+f*w*.133,pz=z+k*.244;
      turned(c,px,y+h,pz,[[.074,0],[.071,.032],[.041,.046],[.043,.076],
        [.081,.106],[.097,.194],[.107,.201],[.103,.214],[.082,.196],[.071,.129],[0,.113]],patina,14);
      c.cyl(.11,.105,.011,[px,y+h+.206,pz],brass,14);
    }
  }
  const rz=z+1.433,step=.924*s;
  for(const k of [-1,0,1]){
    const at=x+step*k*1.247;
    const r=.414*s;
    // A low round kneeling pad. Keep the raised seam below a shoe sole.
    const base=y+.019;
    c.cyl(r*.93,r,.035*s,[at,base+.018*s,rz],0xb19156,24);
    c.cyl(r*.778,r*.913,.047*s,[at,base+.057*s,rz],0x8f3222,24);
    c.custom(new T.TorusGeometry(r*.771,.011*s,5,26),[at,base+.081*s,rz],ochre,[PI/2,0,0]);
  }
}

export function shrineScreens(c,cx,y,back,width,height){
  const pitch=(width-.368)/5;
  for(let k=-2;k<=2;k++){
    const u=cx+k*pitch,z=back;
    const h=min(height-.386,k===0?4.259:3.611);
    c.box([pitch-.013,h,.163],[u,y+h*.5,z],edge);
    c.box([pitch-.174,h-.223,.057],[u,y+h*.49,z+.087],0x834334);
    c.box([pitch-.224,h-.266,.044],[u,y+h*.49,z+.114],k?0x244343:0x1c4542);
    for(const f of sides){
      c.box([.024,h-.391,.04],[u+f*(pitch*.5-.18),y+h*.491,z+.131],brass);
      c.box([pitch-.368,.026,.044],[u,y+h*.491+f*(h*.5-.209),z+.132],brass);
      c.box([.097,h+.041,.182],[u+f*(pitch*.5-.051),y+h*.5,z+.022],lacquer);
    }
    c.box([pitch-.034,.067,.235],[u,y+h-.041,z+.052],brass);
    const centre=y+h*.543;
    for(const [r,tint] of [[.323,brass],[.294,ink],[.263,0x7c4d2c]]){
      c.custom(new T.TorusGeometry(pitch*r,.012,6,48),[u,centre,z+.145],tint);
    }
    for(let j=0;j<24;j++){
      const a=2*PI*j/24;
      c.box([.079,.042,.023],[u+pitch*.294*sin(a),centre+pitch*.294*cos(a),z+.161],
        j%2?brass:ochre,[0,0,-a+PI/4]);
    }
  }
}
