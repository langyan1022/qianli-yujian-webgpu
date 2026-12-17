import * as THREE from 'three/webgpu';
import {SongStandardNodeMaterial} from '../tsl/material-base.js';
import {firedTiles} from '../tsl/settlement-node.js';
import {carve, copies, nearbyCopies, paintedWood, paintedStone, cinnabar, dark, cedar, brass, bark} from './river-craft.js';
import {gateVault,gateBoards,gateDoors,landGate,canalGate} from './gate-vault.js';
import {paintedSigns} from './painted-plaque.js';
import {cutwaters,carpRelief} from './sluice-carving.js';
import {part} from './painted-part.js';
import {tiledSlope,pavilionTiles} from './roof-tiles.js';
import {getCurvedXieshanRoofGeometries} from './xieshan-roof.js';

const {PI,cos,sin}=Math, {lerp}=THREE.MathUtils;
const red=0x852913, lichen=0x30574f, blue=0x244b53, ochre=0xbb8652;
const lower={w:11.838,d:4.468,h:3.716,n:5};
const upper={w:8.973,d:3.552,h:2.963,n:3};
const upperFoot=lower.h+1.179;
const roofSpec=[5.922,11.777,2.016];
const roofPeak=upper.h+roofSpec[2]+.985;

export function hallHeight(scale,water){
  return (roofPeak+(water?0:upperFoot))*scale;
}

// One profile supplies both long and short elevations. The windows sit
// outside the plaster, behind the lattice, with an actual reveal at each end.
function facades(spec,draw) {
  const {w,d,h,n}=spec;
  for(let face=0;face<4;face++){
    const long=face%2===0,run=long?w:d,depth=long?d:w;
    const yaw=PI*face/2, c=cos(yaw),s=sin(yaw);
    const at=(x,y,z)=>[x*c+(z+depth*.5)*s,y,(z+depth*.5)*c-x*s];
    draw(at,yaw,run,h,long?n:2,long);
  }
}

function timber(spec){
  const {w,d,h,n}=spec;
  return carve(({box,block,post,span})=>{
    block(w+.565,.212,d+.553,bark,0,.106,0,.043);
    box(w-.103,h-.395,d-.104,0xe5d5b4,0,h*.5-.018,0);
    box(w+.789,.148,d+.813,dark,0,h-.199,0);
    box(w+1.03,.142,d+.956,cedar,0,h-.079,0);
    for(const sign of [-1,1])for(let i=0;i<=n;i++){
      const x=w*(i/n-.5),z=d*.5*sign;
      post(.196,.23,0x665848,x,.252,z,10,.242);
      post(.138,h-.541,cinnabar,x,h*.5+.031,z,10,.15);
      post(.155,.138,red,x,.442,z,10);
      post(.162,.081,brass,x,h-.642,z,10);
    }
    facades(spec,(at,yaw,length,head,count,long)=>{
      for(const [y,v,b,dye] of [[.348,.213,.152,red],[.917,.113,.148,cedar],
        [head-.83,.216,.167,lichen],[head-.622,.173,.264,red],[head-.413,.283,.424,bark]]){
        box(length+.234,v,b,dye,...at(0,y,.061),0,yaw);
      }
      for(let i=0;i<count;i++){
        const dx=length/count, x=dx*(i+.5)-length*.5;
        const height=head-1.869;
        box(dx-.342,.462,.135,cinnabar,...at(x,.652,.033),0,yaw);
        box(dx-.551,.294,.094,red,...at(x,.639,.105),0,yaw);
        for(const side of [-1,1])box(.092,height,.121,cedar,...at(x+side*(dx*.5-.217),.956+height*.5,.09),0,yaw);
        box(.067,height,.126,bark,...at(x,.956+height*.5,.086),0,yaw);
      }
      if(!long){
        post(.124,head-.245,cinnabar,...at(0,head*.5,.004),10);
        for(const side of [-1,1])span(at(side*.211,.471,-.022),at(side*(length*.5-.217),head-.918,-.043),.095,.133,bark);
      }
    });
  });
}

function paper(spec){
  return carve(({box})=>facades(spec,(at,yaw,length,head,count,long)=>{
    const step=length/count,height=head-1.864;
    for(let i=0;i<count;i++){
      const x=step*(i+.5)-length*.5;
      const tint=!long?0x9c7b53:i%3===1?0xd7b371:0xe9cb8e;
      box(step-.437,height,.047,tint,...at(x,.958+height*.5,.025),0,yaw);
    }
  }));
}

function lattice(spec){
  return carve(({box,span})=>facades(spec,(at,yaw,length,h,count,long)=>{
    const step=length/count;
    for(const s of [-1,1])box(length,.033,.051,ochre,...at(0,h-.831+s*.082,.153),0,yaw);
    for(let i=0;i<count;i++){
      const x=step*(i+.5)-length*.5, width=step-.458,height=h-1.865;
      const n=long?12:7;
      for(let k=1;k<n;k++){
        box(.027,height,.046,dark,...at(x+width*(k/n-.5),.957+height*.5,.075),0,yaw);
      }
      for(const t of [.157,.679,.894])box(width,.038,.052,bark,...at(x,.957+t*height,.092),0,yaw);
      box(width,.049,.086,brass,...at(x,.884,.142),0,yaw);
      for(const s of [-1,1]){
        span(at(x,h-.901,.162),at(x+s*.128,h-.826,.163),.027,.026,ochre);
        span(at(x,h-.752,.162),at(x+s*.128,h-.826,.163),.027,.026,ochre);
      }
    }
    for(let i=0;i<=count;i++){
      const x=step*i-length*.5;
      box(.316,.156,.391,lichen,...at(x,h-.566,.192),0,yaw);
      box(.471,.142,.651,cinnabar,...at(x,h-.414,.307),0,yaw);
      box(.168,.166,.758,lichen,...at(x,h-.287,.359),0,yaw);
      box(.726,.122,.26,red,...at(x,h-.218,.584),0,yaw);
      for(const s of [-1,1]){
        span(at(x,h-.5,.483),at(x+.417*s,h-.243,.506),.118,.127,blue);
        box(.168,.139,.188,ochre,...at(x+.36*s,h-.198,.577),0,yaw);
      }
    }
  }));
}

// The splayed waist eaves start under the upper gallery, leaving the
// walkway and the outside balcony intact. All four hips meet on one curve.
function waistSlope(side) {
  const a=upper.w*.5-.173,b=upper.d*.5-.114;
  return (u,v)=>{
    const spread=1-(1-v)**1.14;
    const corner=Math.abs(u)**2.76*v*v;
    const x=lerp(a,7.347,spread)+.157*corner;
    const z=lerp(b,3.672,spread)+.157*corner;
    const y=1.183*(1-v)**1.735+.132*v**6+.397*corner;
    return [u*(side?z:x),y,side?x:z];
  };
}
const thick=.144;
function waist(finish) {
  return part((_,place)=>{
    for(let i=0;i<4;i++){
      const slope=waistSlope(i%2);
      const piece=finish?part((_,put)=>{
        const rows=Array.from({length:8},(_,v)=>Array.from({length:13},(_,u)=>slope(u/6-1,v/7)));
        tiledSlope({thick},rows,put);
      }):carve(({panel,span})=>{
        panel(12,7,(u,v)=>slope(u*2-1,v),0x41484b);
        panel(12,1,(u,v)=>{
          const [x,y,z]=slope(1-u*2,1);
          return [x,y-thick*v,z];
        },0x353536);
        panel(12,1,(u,v)=>{
          const [x,y,z]=slope(1-u*2,1);
          return [x*(.677+.323*v),.02*(1-v)+(y-thick)*v,z*(.677+.323*v)];
        },0x553423);
        for(let j=0;j<7;j++){
          const ridge=(k,h)=>{
            const [x,y,z]=slope(1,k/7);
            return [x,y+h,z];
          };
          span(ridge(j,.066),ridge(j+1,.066),.218,.214,0x333b40);
          span(ridge(j,.206),ridge(j+1,.206),.126,.112,0x687171);
        }
      });
      place(piece,0,0,0,0,0,i*PI*.5);
    }
  });
}

function gallery(){
  return carve(({box,post})=>{
    const {w,d,n}=upper;
    box(w-.142,1.331,d-.152,dark,0,-.621,0);
    box(w+1.46,.139,d+1.35,cedar,0,-.024,0);
    for(const sign of [-1,1]){
      const reach=(d*.5+.546)*sign;
      for(const h of [.211,.599,.788]){
        box(w+1.27,.081,.081,h===.788?cinnabar:bark,0,h,reach);
        box(.081,.081,d+1.077,bark,(w*.5+.593)*sign,h,0);
      }
      for(let i=0;i<=n*8;i++){
        const x=(i/(n*8)-.5)*(w+1.194);
        if(i%3===0){
          post(.072,.858,red,x,.441,reach,8);
          post(.086,.122,ochre,x,.932,reach,8,.044);
        }else box(.056,.685,.065,cinnabar,x,.413,reach);
      }
      for(let i=-4;i<=4;i++)
        box(.071,.791,.06,cedar,(w*.5+.593)*sign,.425,i*(d+1.064)/10);
    }
  });
}

const nameMap={'临江门':'臨江門','望山门':'望山門','通津门':'通津門','迎春门':'迎春門','清溪南水关':'清溪南水關','通津东水关':'通津東水關'};
export const gateTitle=title=>nameMap[title]??title;

export function gateHalls(parent,mats,streetLights){
  const sites=[];
  function register(x,y,z,yaw,title,top,water=false,main=false) {
    const scale=water?.753:main?1:.917;
    const profile=water?canalGate:landGate;
    const point=(a,b,c)=>[x+cos(yaw)*a+sin(yaw)*c,y+b,z-sin(yaw)*a+cos(yaw)*c];
    const plaque=top-.919;
    const upperBase=top+(water?0:scale*upperFoot);
    for(const dir of [-1,1]){
      for(const sign of [-1,1]){
        streetLights.push([...point((profile.inner+.53)*sign,plaque-.477,dir*(profile.depth+.909)),.829,water]);
        if(!water)streetLights.push([...point(sign*lower.w*scale*.495,top+scale*(lower.h-.875),dir*2.86*scale),scale*.93,true]);
        streetLights.push([...point(sign*upper.w*scale*.485,upperBase+scale*(upper.h-.802),dir*2.393*scale),scale*.844,false]);
      }
    }
    const site={x,y,z,yaw,title,top,water,profile,scale,point,upperBase,plaque};
    sites.push(site);
    return top+hallHeight(scale,water);
  }

  function finish(){
    const wood=paintedWood(),stone=paintedStone(),tiles=firedTiles();
    const paperMat=new SongStandardNodeMaterial({vertexColors:true,roughness:.9,emissive:0xffa550,emissiveIntensity:.021});
    paperMat.name='qingxi-city-window-paper';
    const filters=[];
    const road=sites.filter(o=>!o.water);
    const boardNames=sites.map(o=>gateTitle(o.title));
    const ids=[],faces=[];
    function make(name,geo,mat,rows,cast=true,range=0){
      if(!rows.length)return;
      const mesh=copies(parent,'qingxi-city-'+name,geo,mat,rows,cast);
      if(range){
        filters.push(nearbyCopies(mesh,range));
        mesh.userData.reflectionDetail=true;
      }
      return mesh;
    }
    for(const water of [false,true]){
      const group=sites.filter(o=>o.water===water);
      if(!group.length)continue;
      const spec=group[0].profile;
      const rows=group.map(o=>[o.x,o.y,o.z,o.yaw]);
      const signs=[];
      for(const o of group)for(const dir of [-1,1]){
        const angle=o.yaw+(dir<0?PI:0);
        signs.push([...o.point(0,o.plaque,dir*(spec.depth+.085)),angle]);
        faces.push([...o.point(0,o.plaque,dir*(spec.depth+.229)),angle]);
        ids.push(sites.indexOf(o));
      }
      make(water?'canal-boards':'road-boards',gateBoards(spec.inner),wood,signs,false);
      if(water){
        make('cutwaters',cutwaters(),stone,rows);
        const lintels=[];
        for(const [i,o] of group.entries()){
          make('water-vault-'+i,gateVault(spec,o.top),stone,[rows[i]]);
          const foot=spec.spring+spec.rise+.669, head=o.plaque-.589;
          const size=Math.min(1,(head-foot)*.49);
          if(size>.37)for(const s of [-1,1]){
            lintels.push([...o.point(0,(foot+head)*.5,s*(spec.depth+.145)),o.yaw+(s<0?PI:0),size]);
          }
        }
        make('carp-frieze',carpRelief(),stone,lintels,false,91);
      }else{
        make('road-vault',gateVault(spec,group[0].top),stone,rows);
        make('entrance-doors',gateDoors(),wood,rows);
      }
    }
    const sign=paintedSigns(boardNames,ids,3.56,.865,null,'qingxi-outer-gates');
    if(sign)copies(parent,sign.name,sign.geometry,sign.material,faces,false);
    for(const [spec,group,floor] of [[lower,road,'ground'],[upper,sites,'gallery']]){
      if(!group.length)continue;
      const low=spec===lower;
      const rows=group.map(o=>[o.x,o.y+(low?o.top:o.upperBase),o.z,o.yaw,o.scale]);
      make(floor+'-frame',timber(spec),wood,rows);
      make(floor+'-lattice',lattice(spec),wood,rows,false,96);
      make(floor+'-paper',paper(spec),paperMat,rows,false);
      const roof=rows.map(([x,y,z,yaw,s])=>[x,y+s*spec.h,z,yaw+(low?0:PI*.5),s]);
      if(low){
        make('skirt',waist(false),tiles,roof);
        make('skirt-tiles',waist(true),tiles,roof,false,53);
      }else{
        const {tileGeom,trimGeom}=getCurvedXieshanRoofGeometries(...roofSpec);
        make('hipped-roof',tileGeom,mats.roof,roof);
        make('bargeboards',trimGeom,mats.darkWood,roof);
        make('tiles',pavilionTiles(part,...roofSpec),tiles,roof,false,58);
      }
    }
    const balconies=road.map(o=>[o.x,o.y+o.upperBase,o.z,o.yaw,o.scale]);
    make('balcony',gallery(),wood,balconies,false);
    return (viewer,night)=>{
      for(const filter of filters)filter(viewer);
      paperMat.emissiveIntensity=.016+night*.724;
    };
  }
  return {register,finish,sites};
}
