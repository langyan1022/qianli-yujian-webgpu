import {lightDrift} from './light-drift.js';
import {qingxiCanal} from './canal-runs.js';
import {evalJinxiLongCanalX,evalJinxiLongCanalHalfW} from '../plains-and-basins.js';
import {riverCenterAt,riverHalfAt} from '../terrain-field.js';

export function scrollDrifts(ground){
  const routes=[];
  const wet=(x,z)=>ground(x,z)<-.148;
  const canal=qingxiCanal(),length=canal.getLength();
  const pos=canal.getPointAt(0),tangent=pos.clone();
  for(const side of [-1,1]){
    routes.push(lightDrift('qingxi-quay',336,(u,v,p)=>{
      p.x=10+336*u;
      p.z=703+side*7.122+4.366*Math.sin(8*u+side*1.4)+v;
    },{wet,interval:17.9,speed:.343+.08*side,scale:1.12,spread:2.39,seed:451+side*91}));
    routes.push(lightDrift('qingxi-canal',length,(u,v,p)=>{
      canal.getPointAt(u,pos);
      canal.getTangentAt(u,tangent);
      const f=side*(2.58+v);
      p.x=pos.x+tangent.z*f;
      p.z=pos.z-tangent.x*f;
    },{wet,interval:20.65,spread:.392,speed:.264+.037*side,scale:.849,seed:85+side*27}));
    routes.push(lightDrift('qingxi-moat',211,(u,v,p)=>{
      p.x=72.5+211*u;
      p.z=786.4+side*(2.617+Math.sin(17*u)+v);
    },{wet,interval:28.6,speed:.224,spread:.611,scale:.868,seed:111+side*23}));
    routes.push(lightDrift('yunshuo',391,(u,v,p)=>{
      p.x=-2830+391*u;
      p.z=-1392+side*8.22+11*Math.sin(7*u+.7)+v;
    },{wet,interval:24.2,speed:.424+.058*side,spread:2.755,scale:1.08,seed:816+side*17}));
    // Keep the open river dark away from inhabited stretches.
    routes.push(lightDrift('river',817,(u,v,p)=>{
      p.x=-572+817*u;
      p.z=riverCenterAt(p.x)+side*(riverHalfAt(p.x)*.52+v+3.9*Math.sin(31*u));
    },{wet,interval:31.4,speed:.551+.072*side,spread:2.981,scale:1.17,seed:174+side}));
    for(let i=0;i<5;i++){
      routes.push(lightDrift('jinxi-'+i,468,(u,v,p)=>{
        p.z=728+u*468;
        const w=evalJinxiLongCanalHalfW(i,p.z);
        p.x=evalJinxiLongCanalX(i,p.z)+side*(w*.53+v);
      },{wet,speed:.259+.056*side+.017*i,spread:.613,interval:i===2?16.75:27.41,
        spacing:1.35,seed:380+i*61+side*5,scale:.962}));
    }
  }
  return routes;
}

// The great river has a large triangular grid. Interpolate its displaced
// vertices just as the GPU does, so a 5 cm reed hull stays in the water even
// in gusts. Sample each touched vertex only once per water animation tick.
export function riverHeight(river){
  const data=river?.geometry?.parameters,uniforms=river?.material?.uniforms;
  if(!data||!uniforms?.uWindStrength||!uniforms?.uWindDir||!uniforms?.time)return ()=>-.06;
  const w=data.width/data.widthSegments,d=data.height/data.heightSegments;
  const x0=river.position.x-data.width*.5,z0=river.position.z-data.height*.5;
  const table=new Map();
  let time=-1,strength=0,xWind=0,zWind=0;
  function at(i,j){
    const key=j*(data.widthSegments+1)+i;
    if(table.has(key))return table.get(key);
    const x=x0+i*w,z=z0+j*d;
    const swell=Math.sin(x*.021+z*.014+time*.48)*.026
      +Math.sin(z*.038-x*.009-time*.34)*.014
      +Math.sin((x*xWind+z*zWind)*.045-time*(.95+strength*1.45))*.032*strength;
    const y=river.position.y+swell*(.72+Math.max(.05,Math.min(1.4,strength))*2.15);
    table.set(key,y);
    return y;
  }
  return (x,z)=>{
    if(time!==uniforms.time.value||strength!==uniforms.uWindStrength.value){
      time=uniforms.time.value;
      strength=uniforms.uWindStrength.value;
      const wind=uniforms.uWindDir.value;
      const norm=Math.hypot(wind.x,wind.y)||1;
      xWind=wind.x/norm;zWind=wind.y/norm;
      table.clear();
    }
    const a=(x-x0)/w,b=(z-z0)/d,i=Math.floor(a),j=Math.floor(b);
    const u=a-i,v=b-j;
    return u+v<=1?at(i,j)*(1-u-v)+at(i+1,j)*u+at(i,j+1)*v:
      at(i+1,j+1)*(u+v-1)+at(i+1,j)*(1-v)+at(i,j+1)*(1-u);
  };
}
