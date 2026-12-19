import * as T from 'three/webgpu';
import {bed,daybed,home} from './retreat-plan.js';

const {sin,cos,abs,exp,PI,pow}=Math;
const {smoothstep,lerp}=T.MathUtils;
const tau=2*PI;
const cut=(x,n)=>Math.sign(x)*pow(abs(x),n);

// One local satin weave for the quilt, bolsters and curtains. The strip
// around each print is sampled inside its border even under mipmapping.
function brocade(){
  if(typeof document==='undefined')return null;
  const paper=document.createElement('canvas');
  paper.width=2048;paper.height=1024;
  const c=paper.getContext('2d');
  function flower(x,y,r,angle){
    c.save();c.translate(x,y);c.rotate(angle);
    c.strokeStyle='#f5d9a2';c.lineWidth=1.4;
    for(let j=0;j<5;j++){
      c.rotate(tau/5);
      c.beginPath();c.moveTo(0,0);
      c.bezierCurveTo(-r*.89,-r*.83,-r*.25,-r*1.21,0,-r*.872);
      c.bezierCurveTo(r*.25,-r*1.21,r*.89,-r*.83,0,0);
      c.fillStyle='#f0dfba72';c.fill();c.stroke();
    }
    c.fillStyle='#f3c270';c.beginPath();c.arc(0,0,r*.171,0,tau);c.fill();c.restore();
  }
  function print(x,y,size,ground,band,pale){
    c.save();c.translate(x,y);c.scale(size/1024,size/1024);
    c.fillStyle=ground;c.fillRect(0,0,1024,1024);
    c.fillStyle=band;c.fillRect(38,38,948,948);
    c.fillStyle=ground;c.fillRect(75,75,874,874);
    for(const d of [12,24,43,68,81,87]){
      c.lineWidth=d===81?5:2;c.strokeStyle='#dfbd7a';
      c.strokeRect(d,d,1024-2*d,1024-2*d);
    }
    c.lineWidth=2.5;
    for(let j=0;j<4;j++){
      for(let i=0;i<32;i++){
        const u=56+28.5*i;
        c.strokeStyle='#e7ce99';c.beginPath();c.moveTo(u-13,56);
        c.lineTo(u,48);c.lineTo(u+13,56);c.lineTo(u,64);c.closePath();c.stroke();
      }
      c.translate(1024,0);c.rotate(PI/2);
    }
    c.lineWidth=1.37;
    const rows=size===1024?11:8;
    for(let i=0;i<8;i++)for(let j=0;j<rows;j++){
      const u=145+i*105,v=145+j*(735/(rows-1));
      c.save();c.translate(u,v);c.scale(1,8/rows);c.translate(-u,-v);
      c.strokeStyle=pale?'#ad94664f':'#efcf9357';
      c.beginPath();c.arc(u,v,41,0,tau);c.stroke();
      for(let k=0;k<4;k++){
        const a=k*PI/2+.786;
        c.beginPath();c.ellipse(u+30*cos(a),v+30*sin(a),23,9,a,0,tau);c.stroke();
      }
      c.globalAlpha=(i+j)%2?.83:.37;
      flower(u,v,(i+j)%2?22:12,i+j);c.restore();
    }
    c.globalAlpha=1;
    for(let i=0;i<size;i++){
      const p=i*1024/size;
      c.fillStyle=i%3?'#fff9db0d':'#23160c14';c.fillRect(0,p,1024,.84);
      c.fillStyle=i%2?'#bc843a0e':'#fffdd713';c.fillRect(p,0,.77,1024);
    }
    c.restore();
  }
  print(0,0,1024,'#47716e','#254748',false);
  print(1024,0,512,'#9ab0a3','#456366',false);
  print(1536,0,512,'#e8d7ae','#a18458',true);
  c.fillStyle='#efdfc4';c.fillRect(1024,512,1024,512);
  for(let j=0;j<512;j++){
    c.fillStyle=j%2?'#fff9ef2d':'#74452814';
    c.fillRect(1024,512+j,1024,1);
    c.fillRect(1024+j*2,512,1,512);
  }
  const texture=new T.CanvasTexture(paper);
  texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4;
  return texture;
}

const swatches=[[0,0,1024],[1024,0,512],[1536,0,512],[1280,512,512]];
function sewing(){
  const positions=[],uv=[],colors=[],index=[];
  function panel(nx,ny,swatch,sample){
    const base=positions.length/3,[a,b,w]=swatches[swatch];
    for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){
      const u=i/nx,v=j/ny;
      const [x,y,z,tint=1,s=u,t=v]=sample(u,v);
      positions.push(x,y,z);
      colors.push(tint,tint,tint);
      uv.push((a+4+(w-8)*s)/2048,1-(b+4+(w-8)*t)/1024);
      if(i&&j){
        const k=base+j*(nx+1)+i;
        index.push(k-nx-2,k-1,k,k-nx-2,k,k-nx-1);
      }
    }
  }
  function finish(){
    const g=new T.BufferGeometry();
    for(const [key,list,n] of [['position',positions,3],['color',colors,3],['uv',uv,2]])
      g.setAttribute(key,new T.Float32BufferAttribute(list,n));
    g.setIndex(index);g.computeVertexNormals();g.computeBoundingSphere();
    return g;
  }
  return {panel,finish};
}

function bedding(guest){
  const {panel,finish}=sewing();
  // Flattened superellipsoids, with gathered corners and a pinched seam
  // along the equator. The pillow depresses at the head contact.
  function cushion(x,y,z,w,h,d,pillow){
    panel(64,24,pillow?1:3,(u,v)=>{
      const a=u*tau,b=(v-.5)*PI;
      const r=cut(cos(b),.55),edge=exp(-125*b*b);
      const l=cut(cos(a),.42)*r,k=cut(sin(a),.42)*r;
      const kinks=.009*sin(22*a)*r+(pillow?.004:.002)*sin(43*k+11*l)*r;
      const top=sin(b)>0&&pillow?.037*exp(-4*l*l-5*k*k):0;
      return [x+l*(w+.011*edge),y+h*cut(sin(b),.67)-top+kinks,
        z+k*(d+.014*edge),1-.246*edge+.032*cos(a*43),.5+.493*l,.5+.493*k];
    });
  }
  if(guest){
    cushion(0,daybed.top-.067,0,1.216,.067,.566,false);
    cushion(daybed.pillow,daybed.top+.085,0,.246,.091,.35,true);
    return finish();
  }
  cushion(0,bed.top-.067,0,1.222,.067,.903,false);
  for(const s of [-1,1]){
    cushion(bed.pillow,bed.top+.085,s*-bed.side,.246,.091,.352,true);
    // A tied curtain fans out above and below each silk cord.
    for(const t of [-1,1]){
      panel(27,31,2,(u,v)=>{
        const gather=smoothstep(abs(v-.599),0,v<.599?.59:.401);
        const x=1.251-(.142+.373*gather)*u+.043*sin(v*PI);
        const fold=cos(u*9*PI+.282*sin(v*7));
        return [s*x,2.262-1.761*v+.038*fold*v,t*(1.102+.032*fold*(.396+gather)+.012*sin(4*PI*v)),
          .956+.111*fold];
      });
      panel(21,5,1,(u,v)=>[s*(1.318-.191*u),1.273-.094*v-.028*sin(PI*u),t*(1.144+.008*sin(u*PI)),1]);
    }
    panel(59,9,2,(u,v)=>{
      const sag=abs(sin(2*PI*u));
      const fold=cos(u*53*PI);
      return [2.564*(u-.5),2.308-v*(.142+sag*.206+.014*fold),s*(1.087+.025*fold),.947+.109*fold];
    });
  }
  return finish();
}

const nx=64,nz=68;
// A single continuous quilt. Both edges turn down independently, leaving
// the middle on the bed when the other person sits or gets up.
function support(x,z,partner){
  const dz=z-(partner?-bed.side:bed.side);
  const chest=1-smoothstep(x,-.261,.343);
  const span=.248+.069*chest;
  const side=1-smoothstep(abs(dz),span*.675,span+.211);
  const toes=exp(-105*(x-(partner?.763:.873))**2-88*(abs(dz)-.151)**2);
  const knee=exp(-38*(x-(partner?.303:.431))**2);
  const fall=1-smoothstep(x,partner?.835:.941,1.164);
  const height=(partner?.248:.274)+chest*(partner?.094:.117)+.023*knee-.041*exp(-49*(x-.604)**2);
  return (height*side+.067*toes)*fall;
}
function quilt(a,b,near,far,turn,guest){
  const inset=.025;
  const u=T.MathUtils.clamp((a-inset)/(1-2*inset),0,1);
  const v=T.MathUtils.clamp((b-inset)/(1-2*inset),0,1);
  const edge=1-smoothstep(Math.min(a,b,1-a,1-b),0,inset);
  const top=sin(PI*u);
  const z=lerp(lerp(.034,guest?-.559:-.905,near),guest?.553:.897-.82*turn,v)-.018*sin(u*19);
  const hem=guest?smoothstep(abs(z),.427,.587):smoothstep(abs(z),.703,.929);
  const x=-.471+1.644*u-.029*sin(v*PI)*top+.031*cos(13*v)*top+
    .022*cos(10*z)+.046*hem*(1-u)+.023*(1-u)*cos(6*z+1);
  const back=smoothstep(far,0,.252)*support(x,z,true);
  const front=smoothstep(near,0,.252)*support(x,guest?z+bed.side:z,false);
  const dip=.5*(front+back+Math.sqrt((front-back)**2+.0008));
  const rise=dip*(1-.963*hem);
  const roll=(.038+.017*cos(8*z))*exp(-.5*((u-.077)/.035)**2);
  const pull=exp(-12*(x+.259)**2)*sin(44*z+11*x)+sin(31*x-9*z)*hem;
  const gather=.012*sin(z*18+u*6)+.009*sin(z*44-u*9)+.009*cos(z*13-u*23)+.006*cos(44*u+11*z)+.01*pull;
  const height=lerp(.089+roll+gather,-.019,edge);
  return [x,bed.top+height+rise,z,1-.222*edge-.156*hem+.027*pull];
}

// Integrate the crosswise arc of the cloth so that embroidered circles
// don't stretch into stripes over a raised shoulder or at the hem.
function fitPrint(geometry){
  const {position,uv}=geometry.attributes;
  const arc=new Float32Array(nz+1),stride=nx+1;
  const a=new T.Vector3(),b=new T.Vector3();
  for(let i=0;i<=nx;i++){
    a.fromBufferAttribute(position,i);
    for(let j=1;j<=nz;j++){
      b.fromBufferAttribute(position,j*stride+i);
      arc[j]=arc[j-1]+a.distanceTo(b);
      a.copy(b);
    }
    for(let j=0;j<=nz;j++){
      const t=.84*arc[j]/arc[nz]+.16*j/nz;
      uv.setY(j*stride+i,1-(4+1016*t)/1024);
    }
  }
  uv.needsUpdate=true;
}

export function makeLinen(root){
  const material=new T.MeshStandardMaterial({
    map:brocade(),roughness:.851,side:T.DoubleSide,vertexColors:true,
  });
  const primary=install(root,material,bed,false);
  const spare=install(root,material,daybed,true);
  return state=>{
    const guest=state?.spot?.id==='daybed';
    primary(guest?null:state);
    spare(guest?state:null);
  };
}

function install(root,material,couch,guest){
  function add(geometry,id){
    const mesh=new T.Mesh(geometry,material);
    mesh.name='tinglan-'+(guest?'guest-':'')+id;
    mesh.position.set(home.x+couch.x,guest?home.wing:home.floor,home.z+couch.z);
    mesh.receiveShadow=true;
    mesh.castShadow=true;
    root.add(mesh);return mesh;
  }
  add(bedding(guest),'silk');
  const cloth=sewing();
  cloth.panel(nx,nz,0,(u,v)=>quilt(u,v,0,0,0,guest));
  const geometry=add(cloth.finish(),'quilt').geometry;
  const position=geometry.attributes.position;
  position.setUsage(T.DynamicDrawUsage);
  geometry.attributes.normal.setUsage(T.DynamicDrawUsage);
  geometry.attributes.uv.setUsage(T.DynamicDrawUsage);
  fitPrint(geometry);
  geometry.boundingSphere.set(new T.Vector3(0,.87,0),1.68);
  let last=0,lastFar=0,lastTurn=0;
  return state=>{
    const cover=state?.kind==='sleep'?(state.cover??0):0;
    const other=state?.kind==='sleep'&&state.shared?state.company:null;
    const far=other?.cover??0;
    const turn=smoothstep(other?.progress??0,0,.537)*(1-far);
    if(last===cover&&lastFar===far&&lastTurn===turn)return;
    last=cover;lastFar=far;lastTurn=turn;
    let k=0;
    for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++){
      const [x,y,z]=quilt(i/nx,j/nz,cover,far,turn,guest);
      position.setXYZ(k++,x,y,z);
    }
    fitPrint(geometry);
    position.needsUpdate=true;
    geometry.computeVertexNormals();
  };
}
