import * as T from 'three/webgpu';
import {hingedFigure} from './puppet-rig.js';

const {PI,sin,cos,hypot,atan2,acos}=Math;
const black=0x331923,blue=0x304043,red=0x942918,ochre=0xbe5524,amber=0xf69b32,wax=0xffd58b;
const circle=new T.CircleGeometry(1,32);
function oval(m,col,x,y,z,a,b=a,r=0){
  m.part(circle,col,x,y,z,a,b,1,0,0,r);
}
function piercing(x,y,a,b,r=0){
  const p=new T.Path();
  p.absellipse(x,y,a,b,0,PI*2,true,r);
  return p;
}
function leaf(m,col,z,tips,holes=[]){
  const s=new T.Shape();
  for(const [i,pt] of tips.entries()){
    if(i===0)s.moveTo(...pt);
    else if(pt.length===4)s.quadraticCurveTo(...pt);
    else s.lineTo(...pt);
  }
  s.closePath();
  s.holes=holes;
  m.part(new T.ShapeGeometry(s,10),col,0,0,z);
}
function pin(m,x,y,z){
  oval(m,black,x,y,z,.032);
  oval(m,amber,x,y,z+.0009,.02);
  oval(m,red,x,y,z+.0018,.008);
}

function feather(m){
  const holes=[];
  for(let i=0;i<7;i++){
    const a=.172*i-.127;
    holes.push(piercing(-.398*cos(a),.386*sin(a),.082,.014,-a));
  }
  leaf(m,blue,.004,[[.057,.016],[-.126,.226,-.347,.476],
    [-.439,.413,-.559,.352],[-.489,.29],[-.627,.251],
    [-.546,.188],[-.678,.136],[-.557,.078],[-.687,.019],
    [-.503,-.016],[-.621,-.091],[-.363,-.074],[-.391,-.123],
    [-.132,-.134,.057,.016]],holes);
  for(let k=0;k<3;k++)for(let i=0;i<6;i++){
    const a=i*.203-.132,r=.113+k*.071;
    oval(m,k===1?ochre:amber,-r*cos(a),r*sin(a),.005+k*.0006,.033,.011,-a);
  }
  pin(m,0,0,.008);
}

function plumage(m){
  leaf(m,red,-.004,[[.238,.079],[.232,-.314,-.198,-.161],
    [-.461,-.027,-.722,.063],[-.563,.074],[-.704,.151],
    [-.476,.145],[-.604,.192],[-.221,.119],[.087,.272,.238,.079]]);
  oval(m,ochre,.018,-.019,-.002,.201,.15);
  for(let j=0;j<11;j++)oval(m,amber,.207-.041*j,.029-.173*sin((j+1)*.246),0,.029,.008,-.881+j*.092);
}

function face(m){
  leaf(m,red,.004,[[.063,.116],[-.073,.226,-.276,.139],[-.171,.119],[-.273,.079],
    [-.086,.082],[-.154,.009],[.077,.031]]);
  oval(m,blue,0,0,.006,.159,.121);
  oval(m,ochre,.068,-.019,.007,.105,.084);
  leaf(m,black,.008,[[.094,.002],[.325,.002,.514,-.024],[.345,-.044,.093,-.052]]);
  leaf(m,amber,.009,[[.143,-.013],[.453,-.025],[.112,-.023]]);
  oval(m,wax,.046,.032,.009,.051,.047);
  oval(m,black,.057,.028,.01,.031);
  oval(m,wax,.064,.039,.011,.009);
  pin(m,-.062,-.056,.012);
}

// The upper valve pivots at the same pin as the lower one. Piercings
// are actual cutouts, so the ink mountains show through the shell.
function valve(m,s){
  const holes=[];
  for(let i=0;i<8;i++){
    const r=i*.084+.059;
    holes.push(piercing(-r,s*.081,.019,.044,-s*.093));
  }
  const edge=[[.025,0],[-.719,0],[-.767,s*.117]];
  for(let i=0;i<8;i++){
    const x=-.724+i*.093,y=s*(.119+.128*sin((i+.5)*PI/8));
    edge.push([x,y+s*.079,x+.047,y]);
  }
  leaf(m,s>0?red:blue,s*.001,edge,holes);
  for(let j=0;j<8;j++){
    const a=j*.084+.059;
    oval(m,amber,-a+.004,s*(.131+.099*sin((j+1)*PI/9)),.004,.028,.014,(3.5-j)*.183*s);
  }
  leaf(m,black,.005,[[0,0],[-.71,0],[-.723,.021*s],[-.018,.028*s]]);
  leaf(m,amber,.006,[[-.034,.008*s],[-.692,.007*s],[-.643,.014*s]]);
  if(s>0)pin(m,0,0,.009);
  else{
    oval(m,ochre,-.48,-.112,.007,.075,.071);
    oval(m,wax,-.476,-.101,.009,.044);
    oval(m,black,-.487,-.104,.011,.023,.028);
    oval(m,amber,-.493,-.095,.012,.009);
  }
}

function legs(joint,body){
  return [-1,1].map(s=>{
    const thigh=joint(body,s*.093,-.109,-.008,({strut})=>{
      strut([0,0,0],[.319,0,0],.034,.006,black);
      strut([.052,.005,.004],[.306,.005,.004],.007,.001,amber);
    });
    const shin=joint(thigh,.319,0,0,m=>{
      m.strut([0,0,0],[.322,0,0],.023,.006,black);
      pin(m,0,0,.004);
    });
    const toe=joint(shin,.322,0,0,m=>{
      leaf(m,black,0,[[-.079,-.012],[0,.024],[.177,-.024],[.038,-.008],[.093,-.039],[0,-.013]]);
    });
    return {s,thigh,shin,toe};
  });
}

function film(parent,rig,name){
  const dye=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,toneMapped:false});
  const mesh=rig.finish(parent,name,dye,3.026);
  mesh.castShadow=mesh.receiveShadow=false;
  // The figures touch the back of the silk. All joints rotate in XY,
  // so the same rig casts a matching colour silhouette on the front.
  const backing=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.87});
  const hide=new T.SkinnedMesh(mesh.geometry.clone().translate(0,0,-.122),backing);
  hide.name=name+'-leather';
  hide.bind(mesh.skeleton,mesh.bindMatrix);
  hide.boundingSphere=mesh.boundingSphere;
  parent.add(hide);
  return mesh;
}

export const fablePeriod=17.18;
const step=T.MathUtils.smoothstep;
const pulse=(t,a,b,c,d)=>step(t,a,b)-step(t,c,d);
const mix=T.MathUtils.lerp;
export function snipeAndClam(parent){
  const bird=hingedFigure(),clam=hingedFigure();
  const body=bird.joint(null,0,0,0,plumage);
  const wing=bird.joint(body,-.026,.027,0,feather);
  const neck=bird.joint(body,.168,.079,0,m=>{
    leaf(m,blue,.001,[[-.046,-.037],[.075,.006,.127,.224],[.167,.396,.326,.393],
      [.341,.314],[.238,.347,.21,.183],[.193,-.031,.004,-.073]]);
    for(let i=0;i<6;i++)oval(m,amber,.107+.022*i,.028+.057*i,.002,.009,.019,-.423);
    pin(m,0,0,.002);
  });
  const head=bird.joint(neck,.301,.346,0,face);
  const feet=legs(bird.joint,body);
  const lower=clam.joint(null,0,0,0,m=>valve(m,-1));
  const upper=clam.joint(lower,0,0,.005,m=>valve(m,1));
  film(parent,bird,'washe-snipe');
  film(parent,clam,'washe-clam');

  function move(t){
    const a=t*PI*16/fablePeriod,clash=pulse(t,6.42,7.389,10.628,11.062);
    const open=pulse(t,1.217,2.146,7.108,7.382)+pulse(t,10.594,10.787,11.691,12.742);
    const strike=pulse(t,5.916,6.786,10.732,11.434);
    const toward=pulse(t,2.649,5.581,11.133,14.076);
    const shake=clash*sin(a*3.731);
    const cx=1.159-.096*toward+.047*shake;
    const lip=1.347+.041*shake+.011*cos(a);
    lower.position.set(cx,lip,.077);
    upper.rotation.z=-open*(.856+.118*cos(a));
    const peck=.173*sin(2*a)+.147*sin(a);
    const tilt=mix(.036+peck,-1.139+.068*shake,strike);
    const pitch=mix(.023-.227*toward-.062*sin(a),-.257+.041*shake,strike);
    neck.rotation.z=tilt;
    head.rotation.z=pitch-tilt;
    // Solve from the clamped point backwards during the tug. Both
    // drawing pins translate together until the upper shell releases.
    const tx=cx-.701-(.514*cos(pitch)+.024*sin(pitch))-.168-(.301*cos(tilt)-.346*sin(tilt));
    const ty=lip-(.514*sin(pitch)-.024*cos(pitch))-.079-(.301*sin(tilt)+.346*cos(tilt));
    body.position.set(mix(-1.278+.485*toward+.052*cos(a),tx,strike),
      mix(1.589+.027*cos(2*a),ty,strike),.05);
    const flutter=clash+pulse(t,10.909,11.478,12.724,13.722);
    wing.rotation.z=.181*cos(a)-.173-flutter*(.373+.516*sin(a*4));
    for(const {s,thigh,shin,toe} of feet){
      const walk=pulse(t,2.308,2.979,5.383,5.824)+pulse(t,11.423,11.935,13.769,14.493);
      const dx=s*(.076+.141*cos(a*2)*walk)-.073*shake;
      const dy=1.021-body.position.y+.109+.107*walk*Math.max(0,s*sin(2*a));
      const r=T.MathUtils.clamp(hypot(dx,dy),.012,.64);
      const angle=atan2(dy,dx),bend=acos((.319**2+r*r-.322**2)/(2*.319*r));
      thigh.rotation.z=angle-bend;
      shin.rotation.z=PI-acos((.319**2+.322**2-r*r)/(2*.319*.322));
      toe.rotation.z=-thigh.rotation.z-shin.rotation.z;
    }
  }
  return {move,body,head,wing,lower,upper,feet};
}
