import * as THREE from 'three/webgpu';
import {abs,attribute,cameraPosition,dot,float,max,mix,modelWorldMatrixInverse,normalize,
  normalGeometry,positionGeometry,pow,reflect,sign,smoothstep,uniform,vec3,vec4} from 'three/tsl';
import {carve,solid,brass,bark,cedar,dark} from './river-craft.js';
import {SongStandardNodeMaterial} from '../tsl/material-base.js';
import {counterY,entryPost} from './shop-plan.js';

const {PI,sin,cos}=Math;
const white=0xd6cfad,clay=0x823f28,jade=0x7b9e8e,ink=0x334450,pale=0xabbba6;
const paper=0xd8bf8d,straw=0xa37545,bronze=0x886a39,mahogany=0x652819;
const glaze=[white,pale,jade,0x395856,0x322727,0x547a72];
const silk=[0x9e4234,0x576789,0x368378,0xd99543,0xbc8862,0x8a9f91,0x522a34];
const spice=[0xac4723,0xb48536,0x394839,0x8c6334,0x452f24];
const curves={
  flask:[[.053,0],[.056,.014],[.053,.027],[.089,.047],[.118,.117],[.115,.166],
    [.077,.213],[.038,.233],[.027,.282],[.028,.345],[.044,.376],[.055,.382],
    [.055,.391],[.045,.391],[.023,.359],[.021,.274],[0,.274]],
  jar:[[.061,0],[.067,.018],[.079,.034],[.111,.105],[.129,.171],[.119,.218],
    [.093,.248],[.054,.258],[.048,.28],[.056,.283],[.057,.298],[0,.3]],
  tea:[[.088,0],[.1,.01],[.104,.182],[.096,.197],[.071,.201],[.068,.22],[0,.222]],
  bowl:[[0,0],[.062,0],[.062,.018],[.069,.022],[.111,.038],[.139,.109],[.128,.109],
    [.111,.063],[.074,.04],[0,.031]],
  plate:[[.069,0],[.069,.012],[.112,.017],[.155,.04],[.16,.051],[.148,.048],[.107,.026],[0,.021]],
};

export function pottery(kit,shape,x,y,z,s,tint,{n=14,cap=false,trim=true}={}){
  const {turn,post}=kit;
  const form=curves[shape];
  turn(form.map(([a,b])=>[a*s,b*s]),tint,x,y,z,n);
  const band=(r,h,w,shade,taper=0)=>post((r+taper)*s,w*s,shade,x,y+h*s,z,n,r*s);
  if(trim){
    if(shape==='flask'){
      band(.056,.387,.008,brass);
      band(.031,.331,.008,bronze);
      band(.119,.153,.009,white);
      band(.119,.138,.004,white);
    }else if(shape==='jar'){
      band(.123,.209,.011,brass,-.002);
      band(.126,.191,.004,brass,-.001);
    }else if(shape==='tea'){
      band(.105,.171,.021,brass);
      band(.103,.038,.009,brass);
    }else if(shape==='plate'||shape==='bowl'){
      const a=shape==='plate'?.05:.107;
      const r=shape==='plate'?.157:.136;
      turn([[r*s,(a-.004)*s],[(r+.004)*s,(a+.002)*s],[(r-.008)*s,(a+.002)*s]],
        bronze,x,y,z,n);
    }
  }
  if(cap){
    const jar=shape==='jar',end=jar?.299:.219,r=jar?.056:.071;
    band(r,end+.008,.023,jar?0xa8331a:bark,.009);
    band(r+.011,end+.025,.017,jar?0x943423:dark,-.013);
    band(.022,end+.043,.023,brass);
  }
}

export function teaPot(kit,x,y,z,s,tint){
  const {strand,span,post,turn,oval}=kit;
  turn([[.062,0],[.064,.019],[.094,.039],[.109,.107],[.095,.134],
    [.066,.15],[.073,.161],[.058,.174],[.018,.19],[0,.19]].map(([a,b])=>[a*s,b*s]),tint,x,y,z,24);
  post(.072*s,.008*s,bronze,x,y+.152*s,z,24);
  oval(.019*s,.016*s,.019*s,tint,x,y+.201*s,z);
  const point=(a,b)=>[x+s*a,y+s*b,z];
  const spout=[point(.076,.082),point(.129,.096),point(.155,.15),point(.172,.163)];
  for(let i=1;i<4;i++)span(spout[i-1],spout[i],(.032-.005*i)*s,(.036-.005*i)*s,tint,12);
  strand([point(-.065,.134),point(-.13,.139),point(-.161,.087),
    point(-.133,.044),point(-.074,.051)],.013*s,tint,8,14);
}

function bale({block,post,span,box},x,y,z,width,tint,wrap=true){
  block(width,.068,.312,tint,x,y+.034,z,.024);
  span([x-width*.5,y+.036,z+.137],[x+width*.5,y+.036,z+.137],.031,.031,tint,9);
  if(!wrap)return;
  for(const k of [-1,1]){
    box(.022,.073,.324,0xe1c386,x+k*width*.34,y+.036,z);
    post(.015,.009,bronze,x+k*width*.34,y+.074,z,7);
  }
}

function volume({box},x,y,z,width,tint){
  box(width,.052,.248,paper,x,y+.028,z);
  for(const h of [.004,.056])box(width+.012,.007,.262,tint,x,y+h,z);
  box(.017,.064,.253,tint,x+width*.493,y+.03,z);
  box(.044,.004,.156,white,x+width*.34,y+.061,z+.03);
  box(width*.943,.002,.249,straw,x,y+.029,z);
  for(const k of [-1,1])box(.01,.064,.265,straw,x+k*width*.31,y+.031,z);
}

function herbBowl(kit,x,y,z,s,k,rich){
  const {post,oval}=kit;
  pottery(kit,'bowl',x,y,z,s,clay,{trim:rich});
  post(.113*s,.039*s,spice[k%5],x,y+.091*s,z,14,.093*s);
  oval(.115*s,.043*s,.116*s,spice[k%5],x,y+.108*s,z,0,9);
  if(!rich)return;
  for(let i=0;i<14;i++){
    const r=s*Math.sqrt(i)*.028;
    oval(.009*s,.006*s,.022*s,i%3?spice[k%5]:straw,
      x+r*sin(i*2.4),y+s*(.156-.0018*i),z+r*cos(i*2.4),i*1.22,6);
  }
}

function backStock(kit,trade){
  const {box,block,post,span}=kit;
  for(let j=0;j<4;j++)for(let q=0;q<4;q++){
    const mid=(j-1.5)*1.337,y=.338+.524*q,z=-2.38,idx=q*4+j;
    if(trade==='silk'||trade==='books'){
      const count=trade==='books'?3:2;
      for(let k=0;k<count;k++){
        const x=mid+(k-(count-1)*.5)*(1.171/count);
        const h=2+(idx*17+k*31)%4;
        for(let i=0;i<h;i++){
          const a=x+.018*sin(idx*7.814+i*1.43),b=z+.017*cos(idx+2*i);
          if(trade==='silk')bale(kit,a,y+.071*i,b,.517,silk[(idx+3*i+2*k)%7],i===h-1);
          else volume(kit,a,y+.064*i,b,.308,[ink,dark,0x56655f,0x715033][(i+idx+k)%4]);
        }
      }
    }else if(trade==='spice'&&q<3){
      for(let k=0;k<4;k++){
        const x=mid+(k-1.5)*.3;
        for(let i=0;i<2;i++){
          const h=y+.111+.231*i;
          box(.29,.221,.349,(k+q+i)%3===1?mahogany:cedar,x,h,z);
          box(.116,.059,.009,paper,x,h+.043,z+.175);
          post(.021,.018,bronze,x,h-.03,z+.201,10);
          span([x,h-.021,z+.169],[x,h-.021,z+.211],.011,.01,brass,7);
        }
      }
    }else{
      const n=3+((idx*7+q)%3);
      for(let k=0;k<n;k++){
        const m=k+idx,x=mid+(k-(n-1)*.5)*1.173/n;
        const c=trade==='wine'?[0x422826,0x824622,0x582a1e][m%3]:glaze[(k+2*q+j)%6];
        const shape=trade==='tea'?'tea':trade==='wine'?'jar':trade==='spice'?'bowl':q===0||j===1?'bowl':(j+q)%2?'flask':'jar';
        const s=Math.min(1.155,3.721/n)*(.91+.094*sin(k*1.18+idx));
        if(shape==='bowl'){
          if(trade==='spice')herbBowl(kit,x,y,z,s,m,false);
          else for(let i=0;i<3+m%3;i++){
            pottery(kit,shape,x,y+s*i*.054,z,s,c,{n:12,trim:false});
          }
        }else{
          pottery(kit,shape,x,y,z,s,c,{n:12,cap:shape==='jar'||shape==='tea',trim:n<5});
        }
      }
    }
    if(q!==3||j%2===0)continue;
    block(.19,.072,.019,mahogany,mid,y-.028,z+.239,.003);
    box(.161,.036,.007,paper,mid,y-.026,z+.252);
  }
}

// Reserve the centre of the counter for the sample tray.
function showStock(kit,trade){
  const {box,block,span,oval}=kit;
  for(const side of [-1,1]){
    const y=counterY,x=side*1.389,z=-.364;
    block(1.326,.026,.596,mahogany,x,y+.013,z,.009);
    for(const k of [-1,1])box(1.32,.024,.014,brass,x,y+.03,z+k*.29);
    if(trade==='tea'){
      teaPot(kit,x+side*.333,y+.026,z,1.294,side===1?clay:jade);
      for(let i=0;i<3;i++)for(let j=0;j<2;j++){
        const a=x+(i*.23-.52)*side,b=z+(j-.5)*.245;
        pottery(kit,'bowl',a,y+.026,b,.693,side===1?white:ink,{n:19});
      }
    }else if(trade==='wine'){
      for(let i=-1;i<=1;i++){
        pottery(kit,'jar',x+i*.401,y+.026,z+.055*sin(i*3.833+side),1.437-.251*Math.abs(i),
          i===0?clay:0x4a2d23,{n:20,cap:true});
      }
    }else if(trade==='silk'){
      for(let i=0;i<2;i++)for(let k=0;k<3+i;k++){
        bale(kit,x+(i-.5)*.632,y+.072*k+.026,z+.051*sin(i*1.08+k*3.9),.598,silk[(k+3*i+(side+1))%7]);
      }
      for(let i=0;i<3;i++){
        const b=z+.211,h=y+.088+i*.093;
        span([x-.581,h,b],[x+.587,h,b],.045,.045,silk[i+2],14);
        for(const s of [-1,1])span([x+s*.55,h,b],[x+s*.62,h,b],.027,.027,dark,10);
      }
    }else if(trade==='china'){
      if(side<0){
        for(let i=-1;i<=1;i++){
          const a=x+i*.403,shape=i?'jar':'flask';
          pottery(kit,shape,a,y+.026,z-.018*i,i===0?1.595:1.187,i===0?jade:pale,{n:28,cap:i!==0});
        }
      }else{
        for(let i=-1;i<=1;i++)for(let k=0;k<4-i;k++){
          pottery(kit,i!==0?'plate':'bowl',x+.392*i,y+.026+(i!==0?.036:.062)*k,
            z+.041*sin(i*1.635),1.18,i?jade:white,{n:22});
        }
      }
    }else if(trade==='spice'){
      for(let i=0;i<4;i++)for(let j=0;j<2;j++){
        herbBowl(kit,x+(i-1.5)*.313,y+.026,z+(j-.5)*.273,.937,i+j+(side+1),true);
      }
    }else{
      for(let i=-1;i<=1;i++)for(let j=0;j<2+(i+side+2)%4;j++){
        volume(kit,x+i*.398,y+.026+.064*j,z-.075+.02*sin(j+side),.368,i===1?dark:ink);
      }
      for(let i=-1;i<=1;i++){
        const a=x+i*.389,b=z+.177;
        span([a-.169,y+.082,b],[a+.169,y+.082,b],.051,.051,paper,14);
        span([a-.181,y+.082,b],[a+.187,y+.082,b],.019,.019,bark,10);
        oval(.029,.057,.054,mahogany,a,y+.082,b,0,9);
      }
    }
  }
}

const waresSurface=()=>new SongStandardNodeMaterial({side:THREE.DoubleSide,vertexColors:true,roughness:.337});
// Reflect the three bright arcade openings in the celadon. The ray is
// evaluated in shop space so highlights slide across a shoulder as either
// the customer or a sample moves. No scene-wide screen reflection pass.
function glazing(geometry,site,moving=false){
  const material=waresSurface();
  const {trade}=site;
  material.roughness=trade==='silk'||trade==='books'?.786:trade==='spice'?.629:.438;
  material.name='wares-'+trade;
  if(trade==='books'||trade==='silk')return material;
  site.sky??=uniform(1);
  const palette=new Set([...glaze,clay,0x422826,0x824622,0x582a1e,brass,bronze,ink]);
  const {color}=geometry.attributes,albedo=new THREE.Color(),mask=new Float32Array(color.count);
  for(let i=0;i<color.count;i++)mask[i]=palette.has(albedo.fromBufferAttribute(color,i).getHex())?1:0;
  geometry.setAttribute('porcelain',new THREE.BufferAttribute(mask,1));
  const ceramic=attribute('porcelain','float');
  material.roughnessNode=mix(.542,.208,ceramic);
  const pos=positionGeometry;
  const eye=modelWorldMatrixInverse.mul(vec4(cameraPosition,1)).xyz;
  const n=normalize(normalGeometry);
  const view=normalize(eye.sub(pos));
  const ray=reflect(view.negate(),n);
  const origin=moving?pos.add(vec3(0,1.132,-.589)):pos;
  const depth=float(2.786).sub(origin.z).div(max(ray.z,.009));
  const x=abs(origin.x.add(ray.x.mul(depth)));
  const y=origin.y.add(ray.y.mul(depth));
  const window=(a,low,high,feather)=>smoothstep(low-feather,low+feather,a)
    .mul(smoothstep(high-feather,high+feather,a).oneMinus());
  const bars=smoothstep(.054,.241,abs(x.sub(entryPost)));
  const front=window(y,.276,2.782,.209).mul(window(x,-.298,3.128,.184))
    .mul(bars).mul(smoothstep(.039,.342,ray.z));
  const distance=float(3.166).sub(origin.x.mul(sign(ray.x))).div(max(abs(ray.x),.013));
  const side=window(origin.z.add(ray.z.mul(distance)),1.011,2.563,.211)
    .mul(window(origin.y.add(ray.y.mul(distance)),.276,2.762,.204)).mul(.712);
  const gloss=pow(abs(dot(view,n)).oneMinus().max(0),3).mul(.46).add(.078);
  const warm=vec3(1,.376,.093),cool=vec3(.831,.945,1);
  material.emissiveNode=mix(warm.mul(.34),cool,site.sky)
    .mul(max(front,side)).mul(gloss).mul(ceramic);
  return material;
}

export function stockShop(body,site){
  const {trade}=site;
  const wares=carve(kit=>{
    backStock(kit,trade);
    showStock(kit,trade);
  });
  const surface=glazing(wares,site);
  return solid(body,'display-'+trade,wares,surface,false);
}

// A shallow counter and two side cabinets in a narrow street-front shop.
// The middle stays empty for the keeper's scale, ledger or sampling tray.
export function stockStreetShelf(trade){
  return carve(kit=>{
    const {box,post,span}=kit;
    function show(x,y,z,width,i,front=false){
      const s=width/.393,k=i%glaze.length;
      if(trade==='books'){
        for(let j=0;j<=i%3;j++)volume(kit,x,y+j*.064,z,width*.811,j%2?0x674537:ink);
        if(i%2===0)span([x-width*.45,y+.064*(i%3+1)+.033,z],[x+width*.45,y+.064*(i%3+1)+.033,z],.033,.033,paper,8);
      }else if(trade==='silk'){
        for(let j=0;j<2+i%2;j++)bale(kit,x,y+j*.077,z,width*.837,silk[(i+j)%7],front);
      }else if(trade==='spice'&&front){
        herbBowl(kit,x,y,z,s,i,i%2===0);
      }else if(trade==='spice'){
        box(width*.831,.205,.263,0x7e4d2b,x,y+.102,z);
        box(width*.782,.108,.283,0x603827,x,y+.096,z);
        box(.128,.072,.026,paper,x,y+.102,z+.147);
        post(.085,.024,0x90532c,x,y+.214,z,8);
      }else if(trade==='wine'){
        pottery(kit,'jar',x,y,z,s*(i%2?1.106:.881),i%2?0x422826:clay,{n:front?14:9,cap:true,trim:front});
      }else if(trade==='tea'){
        if(i%5===0&&front)teaPot(kit,x,y,z,.794,glaze[k]);
        else if(i%3===1){
          pottery(kit,'bowl',x,y,z,s*.925,white,{n:11,trim:false});
          post(.112*s,.035,0x72804e,x,y+.092*s,z,10,.091*s);
        }else pottery(kit,'tea',x,y,z,s,glaze[k],{n:10,trim:front});
      }else if(i%3===0){
        for(let j=0;j<3;j++)pottery(kit,'bowl',x,y+j*.057*s,z,s,glaze[k],{n:10,trim:false});
      }else pottery(kit,i%3===1?'flask':'jar',x,y,z,s*.885,glaze[k],{n:front?14:9,trim:front});
    }
    let i=0;
    for(const s of [-1,1]){
      for(const y of [.956,1.37,1.798]){
        for(const x of [1.381,1.812])show(x*s,y,1.346,.368,i++);
      }
      for(const y of [.776,1.278,1.802]){
        for(const x of [.226,.776,1.213])show(x*s,y,-1.226,.417,i++);
      }
      for(const x of [.528,.848])show(x*s,.956,1.427,.319,i++,true);
    }
  });
}

export const trayPalm=.216,gripY=.068,gripZ=-.083;
export function tray(actor,site){
  const {trade}=site;
  const geometry=carve(kit=>{
    const {span,box,block}=kit;
    block(.327,.016,.296,mahogany,0,.012,0,.007);
    for(const k of [-1,1]){
      box(.34,.027,.012,bark,0,.023,.146*k);
      box(.012,.03,.298,bark,.164*k,.023,0);
      box(.34,.004,.014,brass,0,.038,.146*k);
      span([k*.149,gripY,gripZ],[k*.284,gripY,gripZ],.017,.017,dark,12);
      span([k*.158,.015,gripZ],[k*.158,gripY,gripZ],.013,.014,brass,9);
      span([k*.279,gripY,gripZ],[k*.295,gripY,gripZ],.023,.021,bronze,10);
    }
    if(trade==='tea')teaPot(kit,0,.02,0,.891,jade);
    else if(trade==='china')pottery(kit,'flask',0,.02,0,.861,jade,{n:28});
    else if(trade==='wine')pottery(kit,'jar',0,.02,0,.873,clay,{n:21,cap:true});
    else if(trade==='spice')herbBowl(kit,0,.02,0,.903,0,true);
    else if(trade==='books')volume(kit,0,.02,0,.281,ink);
    else {
      for(let i=0;i<3;i++){
        span([-.132,.051,i*.082-.082],[.132,.051,i*.082-.082],.031,.031,silk[i],16);
        span([-.15,.051,i*.082-.082],[.15,.051,i*.082-.082],.013,.013,dark,9);
      }
    }
  });
  return solid(actor,'samples-'+trade,geometry,glazing(geometry,site,true));
}
