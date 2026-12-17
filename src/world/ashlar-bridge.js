import {MathUtils} from 'three/webgpu';
import {carve, copies, paintedWood, grey, granite, warm, pale, stonework, paintedStone, solid, nearbyCopies} from './river-craft.js';

const paving=[0x9c9b8e,0xb2aa9b,0xa09f92,0x979486,0xaaa498,0x8e867b];
const walls=[0x837e73,0x716c63,0x817c74,0x91867b,0x7a7870,0x888373];
const cornice=0xaba592, ink=0x514d46;
const {sin,PI,hypot,ceil,abs}=Math;
const {lerp,clamp} = MathUtils;

// Build all sections from the gameplay deck samples, including at the two
// springings. x is the transverse offset. u counts bays along the centreline.
export function stoneCourse(samples,width) {
  const total=samples.length-1;
  const [ox,oy,oz]=samples[0], [ex,ey,ez]=samples[total];
  const run=hypot(ex-ox,ez-oz), dx=(ex-ox)/run, dz=(ez-oz)/run;
  const edge=width*.5;
  function level(u) {
    const k=clamp(Math.floor(u),0,total-1);
    return lerp(samples[k][1],samples[k+1][1],u-k);
  }
  const at=(x,u,y)=>[ox+dz*x+(ex-ox)*u/total,y,oz-dx*x+(ez-oz)*u/total];
  const deck=(x,u,h=0)=>at(x,u,h+level(u));
  // Height is relative to the straight grade between both landings. A
  // constant arch crown measured from the higher bank breaches the paving
  // on a sloping span. The backing and the radial stones share this curve.
  const rise=level(total*.5)-(oy+ey)*.5;
  const vault=u=>{
    const t=u/total;
    const wave=sin(PI*clamp((t-.08)/.84,0,1));
    return Math.min(level(u)-.41,lerp(.52,lerp(oy,ey,t)+rise-.42,wave));
  };
  return {at,deck,level,vault,run,total,edge,dx,dz,yaw:Math.atan2(dx,dz)};
}

function copingBud() {
  return carve(({post,turn,oval})=>{
    post(.105,.078,grey,0,.004,0,8,.084);
    turn([[.066,.042],[.117,.068],[.119,.111],[.094,.164],[.076,.188],[.053,.223],[0,.286]],pale,0,0,0,10);
    for(let j=0;j<6;j++){
      const a=j*PI/3;
      oval(.032,.066,.032,cornice,.096*sin(a),.097,.096*Math.cos(a),0,6);
    }
  });
}

function writeMasonry(course,open,posts,beam) {
  const {deck,at,level,vault,total,edge,dx,dz,run,yaw}=course;
  const panels=total/3;
  return stonework((quad,relief)=>{
    // Every cap is cut on the slope, while upright joints remain plumb.
    function riser(x,w,a,b,low,high,tint) {
      const l=x-w*.5, r=x+w*.5;
      const place=b-a<.414&&w<1?(x,u,y)=>at(x,u,level((a+b)*.5)+y):deck;
      const p=place(l,a,high),q=place(l,b,high),u=place(r,b,high),v=place(r,a,high);
      const P=place(l,a,low),Q=place(l,b,low),U=place(r,b,low),V=place(r,a,low);
      quad([p,q,u,v],tint,1.06);
      quad([v,u,U,V],tint,.862);
      quad([q,p,P,Q],tint,.889);
      quad([p,v,V,P],tint,.736);
      quad([u,q,Q,U],tint,.918);
      quad([Q,P,V,U],tint,.585);
    }

    // Paving, kerbs and tread grooves. Keep the finished crown less than
    // 2 cm above the walk mesh, including on the steepest end courses.
    const width=2*edge-.523;
    for(let k=0;k<total;k++){
      const steps=Math.abs(k+.5-total*.5)>total*.185;
      const inset=steps?.066:0;
      const n=ceil(width/1.348);
      const x=i=>i===0?-width*.5:i===n?width*.5:width*((i+(k%2?.203:-.203))/n-.5);
      for(let j=0;j<n;j++){
        const a=x(j),b=x(j+1);
        const block=[deck(a,k,.002),deck(a,k+1-inset,.002),deck(b,k+1-inset,.002),deck(b,k,.002)];
        relief(block,paving[(k*11+j*5+Math.floor(k*j/3))%6],[0,.012+.002*sin(k+j),0],.012);
      }
      if(steps){
        riser(0,width,k+1-inset,k+1,-.012,.014,granite);
        riser(0,width,k+.945,k+.972,.013,.018,grey);
        riser(0,width,k+.976,k+.995,.014,.018,warm);
      }
    }

    for(const side of [-1,1]){
      const axis=side*(edge-.131);
      const out=[.021*side*dz,0,-.021*side*dx];
      function face(x,a,b,y0,y1,color,lift) {
        let points=[deck(x,a,y0),deck(x,a,y1),deck(x,b,y1),deck(x,b,y0)];
        if(x<0)points=points.reverse();
        relief(points,color,lift,.059);
      }
      for(let i=0;i<=panels;i++){
        const k=i*3;
        // Upright posts end in a turned lotus. Keep the path beside the
        // inner face clear even where the parapet meets the approach.
        riser(axis,.329,k-.184,k+.184,-.021,.216,grey);
        riser(axis,.286,k-.166,k+.166,.216,.299,granite);
        riser(axis,.219,k-.119,k+.119,.299,.927,pale);
        riser(axis,.269,k-.146,k+.146,.927,.988,grey);
        riser(axis,.293,k-.152,k+.152,.988,1.067,cornice);
        posts.push([...deck(axis,k,1.067),yaw]);
        if(i===panels)continue;
        const a=k+.151,b=k+2.849;
        riser(axis,.133,a,b,.143,.524,granite);
        for(const sign of [-1,1]){
          const x=axis+.064*sign;
          face(x,a+.051,b-.051,.207,.481,grey,out.map(n=>n*sign*side));
          face(x+.026*sign,a+.15,b-.15,.235,.448,cornice,out.map(n=>n*sign*side*.648));
        }
        riser(axis,.178,a,b,.495,.581,pale);
        for(const offset of [.633,1.5,2.367])
          riser(axis,.126,k+offset-.098,k+offset+.098,.564,.791,cornice);
      }
      for(let j=0;j<total;j++){
        // Plinth, undercut, polished handrail and overhanging dripstone.
        riser(axis,.287,j,j+1,-.083,.166,granite);
        riser(axis,.246,j,j+1,.134,.197,cornice);
        riser(axis,.159,j,j+1,.754,.806,grey);
        riser(axis,.212,j,j+1,.806,.894,pale);
        riser(axis,.151,j,j+1,.894,.921,cornice);
        riser((edge+.117)*side,.164,j,j+1,-.348,-.171,grey);
        riser((edge+.117)*side,.238,j,j+1,-.173,-.056,cornice);
        const a=deck(side*(edge+.122),j,-.058);
        const b=deck(side*(edge+.122),j+1,-.058);
        const c=deck(side*(edge+.122),j+1,.022);
        const d=deck(side*(edge+.122),j,.022);
        quad(side>0?[d,c,b,a]:[a,b,c,d],granite);
      }
      if(beam)continue;
      // Splayed abutment courses. Every stone has a real arris on the
      // canal side. The two relief openings are kept clear on moat spans.
      const sideX=side*(edge+.019);
      for(let j=0;j<total;j++){
        const u=(j+.5)/total;
        if(abs(u-.5)<.092)continue;
        if(open&&(abs(u-.22)<.065||abs(u-.78)<.065))continue;
        const l0=vault(j)+.039,r0=vault(j+1)+.039;
        const l1=level(j)-.298,r1=level(j+1)-.298;
        const rows=Math.max(1,ceil((l1+r1-l0-r0)/.691));
        for(let row=0;row<rows;row++){
          const y=(u,v)=>lerp(lerp(l0,l1,v),lerp(r0,r1,v),u);
          const p=(u,v)=>at(sideX,j+u,y(u,v));
          const f=row/rows,t=(row+1)/rows;
          const panel=[p(0,f),p(0,t),p(1,t),p(1,f)];
          relief(side>0?panel:panel.reverse(),walls[(j*5+row*11)%6],out,.029);
        }
      }
    }

    if(beam)return;
    // The radially cut voussoirs close at a single, wider keystone. Back
    // faces extend under the full deck so boats see individual courses too.
    const pieces=37;
    const curve=(phi,v)=>{
      const z=total*(.08+.84*phi);
      const l=Math.max(z-.001,total*.08),r=Math.min(z+.001,total*.92);
      const slope=(vault(r)-vault(l))*total/((r-l)*run);
      const amount=v/hypot(1,slope);
      return [z-amount*slope*total/run,vault(z)+amount];
    };
    for(let j=0;j<pieces;j++){
      const keystone=j===(pieces-1)/2;
      const a=j/pieces,b=(j+1)/pieces;
      const hue=keystone?pale:paving[(j*5+Math.floor(j/4))%6];
      for(const side of [-1,1]){
        const w=side*(edge+.215+(keystone?.065:0));
        const lo=keystone?-.268:-.213,hi=keystone?.323:.209;
        const p=(f,v)=>at(w,...curve(f,v));
        const front=[p(a,lo),p(a,hi),p(b,hi),p(b,lo)];
        const off=[dz*side,0,-dx*side];
        relief(side>0?front:front.reverse(),hue,off.map(n=>n*.032),.046);
        for(const v of [hi,lo]){
          const turned=[p(a,v),at(side*(edge-.071),...curve(a,v)),at(side*(edge-.071),...curve(b,v)),p(b,v)];
          quad(side*v>0?turned:turned.reverse(),hue,v>0?1:.73);
        }
        if(keystone){
          for(const f of [a,b])
            quad([p(f,lo),p(f,hi),at(edge*side,...curve(f,hi)),at(edge*side,...curve(f,lo))],grey);
        }
      }
      const count=ceil(edge*2/1.83);
      for(let c=0;c<count;c++){
        const p=(s,u)=>at((s/count-.5)*2*edge,...curve(u,-.209));
        relief([p(c,a),p(c+1,a),p(c+1,b),p(c,b)],walls[(c+j)%6],[0,-.014,0],.026);
      }
    }
  },ink);
}

function hangingBracket(){
  return carve(({block,span,post})=>{
    block(.176,.134,.138,0x624732,.063,.936,0,.018);
    block(.927,.082,.082,0x613621,.456,1.009,0,.012);
    span([.058,.566,0],[.514,1.036,0],.034,.038,0x684733,6);
    post(.047,.153,0xb78b56,.893,1.079,0,8);
    post(.027,.128,0x604026,.811,.934,0,7);
  });
}

export function archStoneKit(parent, streetLights) {
  const stone=paintedStone(), posts=[],hooks=[];
  function add(samples,width,open,name,{course=stoneCourse(samples,width),beam=false}={}){
    const geometry=writeMasonry(course,open,posts,beam);
    const mesh=solid(parent,name+'-cut-stone',geometry,stone);
    mesh.userData.bridgeSpan=course.run;
    // Side lights sit outside the footpath at the second and sixth bays.
    for(const side of [-1,1])for(const q of [.25,.75]){
      const u=course.total*q;
      const x=side*(course.edge-.131);
      const yaw=course.yaw+(side===1?0:PI);
      hooks.push([...course.deck(x,u),yaw]);
      const [a,b,c]=course.deck(x,u,.374);
      streetLights.push([a+side*.811*Math.cos(course.yaw),b,c-side*.811*Math.sin(course.yaw),.742,true]);
    }
    return mesh;
  }
  function finish(){
    const buds=copies(parent,'qingxi-balustrade-buds',copingBud(),stone,posts,false);
    const arms=copies(parent,'qingxi-bridge-hooks',hangingBracket(),paintedWood(),hooks,false);
    buds.userData.reflectionDetail=arms.userData.reflectionDetail=true;
    return nearbyCopies(buds,54);
  }
  return {add,finish};
}
