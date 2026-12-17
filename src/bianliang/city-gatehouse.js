import * as THREE from 'three/webgpu';
import {renderGroup,uniform} from 'three/tsl';
import {lantern} from './portal-light.js';
import {dressPalaceGates} from './palace-portal.js';
import {
  joinery,brass,ink,ash,cedar,gum,jade,signs,PI,half,
  STONE,PAINT,METAL,LIME,
} from '../world/landmark-joinery.js';
import {xieshanProfile} from '../world/xieshan-roof.js';
import {lip} from '../world/roof-parts.js';
import {structureMaterial} from '../tsl/structure-node.js';
import {paintedSigns} from '../world/painted-plaque.js';

// The names follow the gates in bianliang-gates-walls.js. Keep the reading
// order here. paintedSigns lays out the glyphs right to left, once.
const inscriptions={
  dailou:'戴樓門',nanxun:'南薰門',chenzhou:'陳州門',weizhou:'衛州門',
  xinsuanzao:'新酸棗門',xinfengqiu:'新封丘門',chenqiao:'陳橋門',
  guzi:'固子門',wansheng:'萬勝門',xinzheng:'新鄭門',xincao:'新曹門',xinsong:'新宋門',
  'guangli-water':'廣利水門','puji-water':'普濟水門','yongshun-water':'永順水門',
  'xianfeng-water':'咸豐水門','shanli-water':'善利水門',
  'bianwest-outer-water':'汴河西水門','bianeast-outer-water':'汴河東水門',
  xinmen:'新門',zhuque:'朱雀門',baokang:'保康門',tianbo:'天波門',jinglong:'景龍門',
  jiufengqiu:'舊封丘門',liangmen:'梁門',jiuzheng:'舊鄭門',jiucao:'舊曹門',jiusong:'舊宋門',
  'yanfu-water':'延福水涵','genyue-water':'艮岳水涵',
  'bianwest-inner-water':'西角門子','bianeast-inner-water':'東角門子',
  'east-inner-hua':'東華外門','west-inner-hua':'西華外門',
  xuande:'宣德門',xihua:'西華門',donghua:'東華門',yanghua:'陽華門',yimen:'謻門',
  zuoye:'左掖門',youye:'右掖門',gongchen:'拱辰門','palace-nw-water':'後苑水涵',
};

export function entrancePlan({gateId,gx,gz,alongX,totalW,gateD,walkTopY,archClearTop,
  isPalace,isWaterGate,tripleBay,fiveBay,stories}){
  const label=inscriptions[gateId];
  const major=!!(fiveBay||tripleBay);
  const shape=fiveBay?'throne':major?'avenue':isWaterGate?'wharf':isPalace?'court':'ward';
  const width=Math.min(52,totalW*(major?.571:.666));
  const depth=gateD*(major?.802:.785);
  const tall=stories>=2;
  // The entrance plaque hangs above the crown, below the rampart parapet.
  const headroom=walkTopY-archClearTop;
  const signHeight=Math.min(headroom*.363,major?1.955:1.441);
  return {id:gateId,x:gx,z:gz,y:walkTopY,yaw:alongX?0:Math.PI/2,
    shape,tall,width,depth,major,gateD,signHeight,
    signWidth:signHeight*(label?.length>3?3.82:3.186),
    signDrop:Math.min(headroom*.452,major?3.405:2.866),
    label};
}

const {ceil,cos,sin}=Math;
const palette={
  // Span and bay count, depth, post, beam, tiles, plaster.
  throne:[52,11,12,0x973a29,0x255752,0x8a6742,0xdbc39e],
  avenue:[52,11,12,0x843322,0x294f47,0x44494a,0xc5b695],
  wharf:[36,7,11,0x614331,0x345d55,0x3d6356,0xc3b390],
  court:[31,7,10,0x943925,0x326561,0x856742,0xd6c5aa],
  ward:[38,9,11,0x693627,0x363c36,0x464b4b,0xc4b99e],
  return:[14.79,5,10.768,0x8d3023,0x24504a,0x785f3c,0xbca481],
  twin:[14.666,5,11.715,0x9b3627,0x25564e,0x886741,0xceb491],
  corner:[17.72,5,16.22,0x6c3327,0x345052,0x454546,0xc8b8a2],
  'palace-corner':[15.98,5,14.9,0x933325,0x2e5350,0x825e39,0xc7ad88],
  lookout:[10,3,7.016,0x673726,0x364743,0x454947,0xa2957f],
};
const templates=new Map();
const finial=new THREE.SphereGeometry(1,8,6);

function bracketSet(m,x,y,z,post,beam,full){
  // Stepped projecting arms support the purlin at the outer gallery.
  m.box(beam,x,y-.302,z,.615,.319,.547,PAINT);
  m.box(post,x,y-.118,z+.135,1.185,.199,.283);
  m.box(beam,x,y+.06,z+.256,1.584,.176,.237,PAINT);
  m.box(post,x,y+.012,z+.424,.184,.239,1.17);
  m.box(0xd5b16c,x,y+.043,z+1.016,.181,.153,.031,PAINT);
  for(const side of signs){
    m.box(beam,x+side*.446,y+.121,z+.494,.283,.284,.764,PAINT);
    m.box(post,x+side*.546,y+.274,z+.695,.521,.175,.167);
    if(full){
      m.box(0xc6ab73,x+side*.446,y+.118,z+.879,.129,.117,.022,PAINT);
      m.strut([x+side*.095,y-.224,z+.082],[x+side*.851,y+.251,z+.509],.136,.177,post);
    }
  }
}

function parapet(m,x,y,z,span,post,near){
  m.box(ink,x,y+.129,z,span,.163,.138);
  m.box(post,x,y+.932,z,span,.145,.161);
  if(!near)return;
  m.box(0x915338,x,y+.776,z,span,.064,.085);
  const half=span*.5;
  for(const sign of signs){
    m.box(post,x+sign*half*.666,y+.516,z,.087,.664,.103);
    m.box(post,x+sign*half*.332,y+.516,z,.087,.664,.103);
    m.box(post,x+sign*half*.166,y+.516,z,.076,.662,.089);
    m.box(post,x+sign*half*.498,y+.516,z,.076,.662,.089);
    m.box(post,x+sign*half*.83,y+.516,z,.076,.662,.089);
  }
  m.box(post,x,y+.516,z,.089,.667,.092);
}

// A recessed inner wall, a gallery and a line of round columns.
// The gable openings on the first level continue the rampart walk.
function facade(m,{w,h,bays,posts,beam,plaster,upper,parade,side}){
  const {box,near}=m;
  const gap=w/bays,level=h-1.168;
  const frame=side?-.936:-1.048;
  const wallColour=upper?0x713927:plaster;
  const top=level+.27;
  const clear=level-.38;
  box(ink,0,top+.092,-.102,w+.744,.398,.553);
  box(beam,0,top-.17,.018,w+.592,.279,.481,PAINT);
  box(posts,0,level-.191,.157,w+.986,.165,.27);
  box(gum,0,h-.232,.816,w+2.388,.244,.361);
  box(beam,0,h-.219,1.095,w+2.452,.146,.221,PAINT);
  if(near)box(0xbb9053,0,level-.069,.302,w+.781,.045,.087,PAINT);
  for(let j=0;j<=bays;j++){
    const u=-w*.5+gap*j;
    if(!side||(j>0&&j<bays)){
      m.post(u,0,0,level+.356,upper?.178:.211,posts);
      if(near)box(0xb58b50,u,.468,0,.433,.066,.413,METAL);
    }
    if(near)bracketSet(m,u,h-.654,0,posts,beam,true);
    if(j===bays)continue;
    const x=u+gap*.5;
    const entrance=!upper&&side&&j===(bays>>1);
    const end=j===0||j===bays-1;
    if(!entrance){
      if(upper||!end||side)parapet(m,x,0,.042,gap-.24,posts,near);
      box(wallColour,x,clear*.5,frame,gap+.012,clear,.2,upper?PAINT:LIME);
      box(ink,x,.254,frame+.019,gap,.506,.283);
      if(!end||upper||side){
        const screenW=gap*.783;
        const screenH=clear*.661;
        const midY=clear*.584;
        const backing=upper?0xcc9861:0x92693e;
        m.screen(x,midY,frame+.171,screenW,screenH,backing,.129);
        if(near){
          for(const s of signs){
            box(posts,x+s*screenW*.384,midY,frame+.211,.086,screenH,.098);
            box(ink,x,midY+s*screenH*.336,frame+.21,screenW,.057,.097);
          }
          box(ink,x,midY,frame+.245,screenW,.064,.099);
          for(const dz of signs)box(posts,x+dz*gap*.438,clear*.5,frame+.168,.092,clear,.127);
        }
      }else{
        // Narrow lookout slits in the end bays.
        for(const s of signs){
          box(ink,x+s*.417,clear*.582,frame+.121,.276,1.219,.083);
          box(ash,x+s*.417,clear*.582-.636,frame+.126,.416,.106,.178,STONE);
        }
      }
      box(gum,x,clear+.306,frame,gap+.042,.67,.261);
    }else for(const s of signs){
      box(posts,x+s*gap*.441,clear*.5,frame,gap*.123,clear,.591);
    }
    if(!near)continue;
    bracketSet(m,x,h-.666,0,posts,beam,false);
    box(jade,x,level-.362,.045,gap*.753,.165,.22,PAINT);
    const lantern=!side&&(parade?j%2===0:j===1||j===bays-2);
    if(lantern){
      const r=upper?.27:.353;
      m.light(x,level-.474-r*2.3,.604,r);
      box(ink,x,level-.364,.255,.129,.116,1.012);
    }
    const n=ceil(gap/.343);
    for(let i=0;i<n;i++){
      const u=x+((i+.5)/n-.5)*gap;
      box(cedar,u,h-.043,.654,.107,.128,1.617,0,.097);
      box(0xcfa365,u,h-.125,1.466,.081,.091,.021,PAINT);
    }
  }
}

function upperEaves(m,w,d,wide,long,y,tile,beam){
  // A ring beneath the upper deck. No hidden roof runs through the rooms.
  const skirt=lip(w,d,(wide-w)*.5,(long-d)*.5,m.near);
  const surface=skirt.tileGeom.scale(1,3.55,1);
  const fascia=skirt.trimGeom.scale(1,3.55,1);
  m.frame(0,y+.137,0);
  m.surface(surface,tile,true);
  m.surface(fascia,beam);
  m.reset();
  surface.dispose();
  fascia.dispose();
  for(const s of signs){
    for(const k of signs){
      m.strut([w*.49*s,y+1.35,d*.49*k],[wide*.5*s,y+.579,long*.5*k],.254,.221,beam);
      if(m.near){
        m.strut([wide*.491*s,y+.57,long*.489*k],[wide*.509*s,y+.921,long*.523*k],.175,.143,beam);
        m.part(finial,0xb78948,wide*.51*s,y+.948,long*.525*k,.091,.129,.091,0,0,0,METAL);
      }
    }
  }
}

function ridgeEnds(m,w,d,y,paint){
  const ends=xieshanProfile(d-.88,w-.96,1).r;
  for(const s of signs){
    const horn=(a,h)=>[s*(ends+a),y+h,0];
    m.strut(horn(-.31,0),horn(.419,.242),.29,.262,paint);
    m.strut(horn(.419,.242),horn(.678,.581),.247,.241,paint);
    m.strut(horn(.678,.581),horn(.646,1.014),.214,.195,paint);
    if(!m.near)continue;
    m.strut(horn(.646,1.014),horn(.407,1.21),.143,.175,paint);
    m.strut(horn(-.293,.078),horn(.424,.69),.096,.172,paint);
    m.part(finial,0xc5a16a,s*(ends+.333),y+.481,0,.112,.104,.133,0,0,0,METAL);
  }
}

function sections(shape){
  const parade=shape==='throne'||shape==='avenue',watch=shape==='lookout';
  const y=.512,h=parade?6.12:watch?4.535:5.523;
  return {parade,y,h,h2:parade?4.792:4.327,roofH:parade?3.145:watch?2.022:2.812};
}

// Keep the collision envelope local to the actual building. Neither a
// side walk nor the open air above a low gallery is part of the tower.
export function gatehouseBounds({shape,width,depth,tall},solid){
  const [w,bays,d]=palette[shape];
  const sx=width/w,sz=depth/d;
  const {y,h,h2,roofH}=sections(shape),eave=y+h;
  const box=(u,v,b,t,tag)=>solid(u*sx,v*sz,b,t,tag);
  box(w+1.41,d+1.45,0,.504,'plinth');
  box(w+.563,d+.553,.476,eave-.367,'columns');
  const topWidth=tall?w-2*w/bays:w,topDepth=tall?d*.817:d;
  const roof=eave+(tall?1.68+h2:0)+.021;
  if(tall){
    box(w+3.72,d+3.61,eave-.481,eave+.914,'lower-eaves');
    box(w+1.291,d+1.512,eave+.813,eave+1.483,'skirt');
    box(topWidth+.85,topDepth+.89,eave+1.417,roof-.392,'upper');
  }
  box(topWidth+3.912,topDepth+3.944,roof-.494,roof+roofH*.374,'eaves');
  box(topWidth+1.866,topDepth+1.684,roof+roofH*.352,roof+roofH*.714,'tiles');
  box(topWidth+.49,topDepth*.51,roof+roofH*.705,roof+roofH+1.353,'ridge');
}

export function gatehouseGeometry(shape,tall,near){
  const key=shape+'-'+Number(tall)+'-'+Number(near);
  if(templates.has(key))return templates.get(key);
  const [w,bays,d,posts,beam,tile,plaster]=palette[shape];
  const {parade,y,h,h2,roofH}=sections(shape);
  const m=joinery(near);
  const {box}=m;
  const build=(base,width,depth,count,rise,upper)=>{
    box(0x583521,0,base-.152,0,width+.962,.325,depth+.953);
    box(ink,0,base+rise-.297,0,width+.131,.238,depth+.125);
    for(const sign of signs){
      m.frame(0,base,sign*depth*.5,sign===1?0:PI);
      facade(m,{w:width,h:rise,bays:count,posts,beam,plaster,upper,parade,side:false});
      m.frame(sign*width*.5,base,0,sign*half);
      facade(m,{w:depth,h:rise,bays:3,posts,beam,plaster,upper,parade,side:true});
    }
    m.reset();
  };
  box(0x7e7767,0,.169,0,w+1.444,.44,d+1.452,STONE);
  build(y,w,d,bays,h,false);
  const topWidth=tall?w-2*w/bays:w,topDepth=tall?d*.817:d;
  if(tall){
    const deck=y+h+1.68;
    upperEaves(m,topWidth+.794,topDepth+.82,w+3.73,d+3.63,y+h,tile,ink);
    box(beam,0,deck-.226,0,topWidth+.952,.527,topDepth+.952,PAINT);
    build(deck,topWidth,topDepth,bays-2,h2,true);
  }
  const base=y+h+(tall?1.68+h2:0)+.021;
  const width=topWidth+3.994,depth=topDepth+3.986;
  m.roof(0,base,0,width,depth,roofH,{tone:tile,trim:0x3b3730,edge:near});
  ridgeEnds(m,width,depth,base+roofH+.073,shape==='throne'?0x715235:0x3e413b);
  const geometry=m.finish();
  geometry.name=key;
  templates.set(key,geometry);
  return geometry;
}

function lintelPosts(m,plan){
  const {gateD,signHeight:h,signWidth:w,signDrop:drop,major}=plan;
  const depth=gateD*.493;
  // The surround straddles the junction between the battered piers and
  // the arch shoulder. The face sits 28 mm proud of its gilt frame.
  for(const s of signs){
    m.frame(0,-drop,s*depth,s===1?0:PI);
    m.box(0x494639,0,0,-.497,w+.782,h+.666,1.05,STONE);
    m.box(ink,0,0,.114,w+.591,h+.466,.205);
    m.box(brass,0,0,.202,w+.193,h+.129,.104,METAL);
    m.box(ink,0,0,.266,w+.097,h+.066,.041);
    m.box(0x665e50,0,h*.5+.415,.015,w+1.435,.266,1.094,STONE);
    m.box(0x877e6c,0,h*.5+.602,-.105,w+1.716,.141,1.267,STONE);
    for(const sign of signs){
      m.box(0x7e705c,sign*(w*.5+.474),.046,-.18,.232,h+.385,.994,STONE);
      m.box(0x574632,sign*(w*.5+.527),h*.5+.226,-.19,.552,.284,1.11);
      if(m.near){
        const x=sign*(w*.5+.49);
        for(let i=0;i<3;i++)m.part(finial,brass,x,h*(i-1)*.341,.323,.067,.067,.068,0,0,0,METAL);
      }
    }
    if(!m.near)continue;
    for(let j=-2;j<=2;j++){
      const u=j*(w+.55)/5;
      m.box(0x52483b,u,h*.5+.274,.224,.341,.192,.412,STONE);
      m.box(0x918062,u,h*.5+.091,.196,.196,.225,.277,STONE);
    }
    if(major)for(const side of signs){
      const x=side*(w*.5+1.173);
      m.box(ink,x,1.065,-.076,.219,.183,1.623);
      m.box(cedar,x,.68,-.437,.223,.884,.511);
      m.strut([x,.39,-.241],[x,1.036,.364],.145,.13,cedar);
      m.box(brass,x,1.066,.738,.187,.146,.066,METAL);
      lantern(m,x,.121,.59,.352);
    }
  }
  m.reset();
}

export function gateTables(plans){
  const records=[];
  for(const p of plans){
    if(!p.label)continue;
    for(const sign of signs){
      const offset=sign*(p.gateD*.493+.3145);
      records.push({id:p.id,label:p.label,x:p.x+offset*sin(p.yaw),y:p.y-p.signDrop,z:p.z+offset*cos(p.yaw),
        width:p.signWidth,height:p.signHeight,yaw:p.yaw+(sign>0?0:PI)});
    }
  }
  return records;
}

function mountInscriptions(root,records,light){
  const labels=[...new Set(records.map(r=>r.label))];
  const pack=paintedSigns(labels,records.map(r=>labels.indexOf(r.label)),1,1,light,'city-gate');
  if(!pack)return;
  const signs=new THREE.InstancedMesh(pack.geometry,pack.material,records.length);
  signs.name=pack.name;
  const matrix=new THREE.Matrix4(),scale=new THREE.Vector3();
  for(const [i,r] of records.entries()){
    matrix.makeRotationY(r.yaw).setPosition(r.x,r.y,r.z).scale(scale.set(r.width,r.height,1));
    signs.setMatrixAt(i,matrix);
  }
  root.add(signs);
}

export function gatehouses(root,plans,light,controllers=[],surface,ramparts=[]){
  const night=uniform(0).setGroup(renderGroup);
  const updatePortals=dressPalaceGates(root,controllers,night,light,surface);
  const buildings=[];
  const detailed=structureMaterial(night,true);
  const outline=structureMaterial(night,false);
  light?.light(detailed,{shade:.238,spill:1.213});
  light?.light(outline,{shade:.238,spill:1.213});
  const all=plans.flatMap(p=>p.outer?[p,p.outer]:[p]);
  const signs=gateTables(all);
  const group=new THREE.Group();
  group.name='capital-gatehouses';
  root.add(group);
  const frames=new Map();
  for(const p of all.concat(ramparts)){
    const entry=new THREE.Group();
    entry.position.set(p.x,p.y,p.z);
    entry.rotation.y=p.yaw;
    entry.name=p.id?'song-rampart-tower':'capital-'+p.shape;
    entry.userData.gateName=p.label;
    entry.userData.gateId=p.id;
    const attach=(geometry,near)=>{
      const mesh=new THREE.Mesh(geometry,near?detailed:outline);
      mesh.castShadow=near;
      mesh.receiveShadow=true;
      mesh.visible=!near;
      entry.add(mesh);
      return mesh;
    };
    const full=attach(p.near??gatehouseGeometry(p.shape,p.tall,true),true);
    const far=attach(p.far??gatehouseGeometry(p.shape,p.tall,false),false);
    if(!p.near){
      const [w,,d]=palette[p.shape];
      for(const mesh of [full,far])mesh.scale.set(p.width/w,1,p.depth/d);
    }
    if(p.label){
      const key=[p.gateD,p.signHeight,p.signWidth,p.signDrop].join('/');
      if(!frames.has(key)){
        const m=joinery(true);
        lintelPosts(m,p);
        const geom=m.finish();
        geom.name='gate-tablet';
        frames.set(key,geom);
      }
      const frame=attach(frames.get(key),true);
      frame.visible=true;
    }
    buildings.push({entry,full,far});
    if(p.lights&&light){
      entry.updateMatrix();
      light.add(entry.matrix,p.lights);
    }
    group.add(entry);
  }
  mountInscriptions(group,signs,light);
  function update(viewer,nf){
    night.value=nf;
    if(!viewer)return;
    updatePortals(viewer);
    for(const {entry,full,far} of buildings){
      const near=entry.position.distanceToSquared(viewer)<(full.visible?246:219)**2;
      full.visible=near;
      far.visible=!near;
    }
  }
  return {plans,signs,group,update,ramparts};
}
