import * as T from 'three/webgpu';
import { buildParametricSongWalker,buildSongFigure } from '../song-creatures.js';
import { createGroundShade } from '../ground-shade.js';
import { courtRobes } from '../song-court-colours.js';
import { courtCast } from './court-cast.js';
import { processionRegalia } from './procession-regalia.js';

// Distances are measured along the street. A turn flips the whole party,
// including the litter pitch, pole offsets and left/right shoulder grips.
export function imperialParty(group,props){
  const {addBox,wood,bronze,signs,batch}=props;
  const regalia=processionRegalia(),cast=courtCast(),units=[],escorts=[];
  const lacquer=new T.MeshStandardMaterial({color:0x771c13,roughness:.392});
  const jade=new T.MeshStandardMaterial({color:0x145347,roughness:.421});
  const velvet=new T.MeshStandardMaterial({color:0x65222a,roughness:.771});

  function unit(obj,x,z,walker,role,side,bar=null){
    group.add(obj);
    units.push({obj,x,z,walker,role,side,bar,phase:bar?bar.phase:x*1.3+z*.7});
    return obj;
  }

  function marcher(x,z,job,colour,model='guard',bar=null){
    const side=Math.sign(x);
    const role=model==='guard'?'imperialGuard':model==='patrol'?'soldier':model==='lady-cloak'?'lady':'bailiff';
    const walker=buildParametricSongWalker({role,carrying:false,hat:false,color:colour,withWeapon:false,
      scale:model==='guard'?.973:1,seed:Math.round(901+x*41+z*13)});
    const pivot=unit(new T.Group(),x,z,walker,job,side,bar);
    pivot.name='bianliang-bearer-'+job;
    pivot.add(walker.group);
    cast.add(pivot,walker.group,'song-'+model,colour,job,side);
    return pivot;
  }

  function makeLitter(queen){
    const litter=new T.Group();
    const z=queen?-6.4:3.8,pole=queen?1.06:1.18,h=queen?1.30:1.32;
    const half=queen?3.131:3.58;
    const w=queen?1.14:1.257,d=queen?1.286:1.443;
    const base=queen?jade:lacquer;
    litter.name=queen?'empress-phoenix-palanquin':'emperor-jade-palanquin';
    const bar={litter,z,h,phase:queen?2.71:.73};
    unit(litter,0,z,null,'litter',0,bar);
    for(const s of [-1,1]){
      addBox(litter,[.128,.118,half*2],[s*pole,h,0],wood);
    }
    addBox(litter,[w*2-.037,.31,d*2-.022],[0,h+.163,0],base);
    addBox(litter,[w*2+.067,.071,d*2+.087],[0,h+.348,0],bronze);
    addBox(litter,[w*2-.014,.034,d*2-.014],[0,h+.388,0],wood);
    const back=queen?1.123:1.241;
    const panel={width:w*1.659,height:1.613,y:2.533,z:-back};
    if(!queen)litter.userData.backPanel=panel;
    addBox(litter,[panel.width,panel.height,.131],[0,panel.y,panel.z],base);
    addBox(litter,[1.13,.379,.964],[0,1.895,-.392],wood);
    addBox(litter,[1.07,.11,.951],[0,2.116,-.387],velvet);
    for(const s of [-1,1]){
      addBox(litter,[.094,.343,.729],[s*.527,2.244,-.35],base);
      addBox(litter,[.101,.036,.747],[s*.527,2.423,-.35],bronze);
    }
    batch(litter);
    regalia.litter(litter,queen);
    const colour=queen?courtRobes.empress:courtRobes.emperor;
    const ruler=buildSongFigure({role:queen?'empress':'emperor',robeColor:colour,scale:1.024,portraitOnly:!queen,
      seed:queen?1002:1001,skipPooled:true});
    const hat=queen?null:regalia.futou(litter);
    if(!queen)bar.robe=regalia.seatedRobe(litter);
    if(queen)ruler.position.set(0,1.713,-.261);
    else ruler.position.copy(hat.position);
    litter.add(ruler);
    cast.add(litter,ruler,queen?'song-lady-cloak':'song-official',colour,'royal',1,hat);
    for(const s of [-1,1]){
      for(const offset of queen?[-2.42,1.643,2.548]:[-2.846,-1.914,1.914,2.846]){
        marcher(s*(pole+.249),z+offset,'carry',queen?0x7c232d:0x9a271d,'guard',bar);
      }
      const parasol=marcher(s*(queen?3.312:3.56),z+.689,'parasol',queen?0x227061:0x8c321b,'patrol');
      regalia.parasol(parasol,s,queen);
      if(queen){
        const maid=marcher(s*2.987,z-2.441,'lamp',0xb4484c,'lady-cloak');
        regalia.handLamp(maid,s);
      }else{
        const fan=marcher(s*3.212,z-2.13,'fan',0x9d2b23,'official');
        regalia.fan(fan,s);
      }
    }
  }

  makeLitter(false);
  makeLitter(true);
  for(const side of [-1,1]){
    for(const rear of [false,true]){
      const bearer=marcher(side*3.2,rear?-16.8:16.5,'standard',rear?0x6b2122:0x9c2822);
      regalia.standard(bearer,side,rear);
    }
    const usher=marcher(side*2.8,13,'standard',0x9c2822);
    regalia.sign(usher,side);
    addBox(usher,[.552,.966,.047],[.26,2.55,.323],signs[+(side>0)]);
    const musician=marcher(side*2.4,9.8,side<0?'drum':'horn',0x963023,'official');
    regalia.musicians(musician,side<0);
    for(const z of [-11.5,-5.5,.5,6.5,12.5]){
      const escort=marcher(side*6.4,z,'lance',0x8f241a);
      regalia.lance(escort,side,z*.634);
      escorts.push(escort.position);
    }
    const rearGuard=marcher(side*2.8,-13.2,'lance',0x6b2122);
    regalia.lance(rearGuard,side,side*1.75);
  }

  function fitBar(u,z,dir,t,moving,surface){
    const {obj,bar,phase}=u;
    const front=surface(0,z+dir*2.49),back=surface(0,z-dir*2.49);
    const bob=moving?.024*Math.sin(t*6.8+phase):0;
    obj.position.y=(front+back)*.5+(1.556-bar.h)+bob;
    obj.rotation.x=-Math.atan2(front-back,4.98);
    obj.rotation.z=moving?.006*Math.sin(t*3.4+phase):0;
    obj.updateMatrix();
  }

  const contacts=typeof document==='undefined'?null:
    createGroundShade(group,90,'court-shoe-shadows',{walker:true,opacity:.67});
  const shoulder=new T.Vector3();
  function place(state,t,moving,surface,range){
    const {dir}=state,yaw=dir>0?0:Math.PI;
    regalia.advance(t,moving);
    for(const u of units){
      const {obj,walker,bar,role,phase}=u;
      const x=u.x*dir,z=state.z+u.z*dir;
      obj.position.set(x,0,z);
      obj.rotation.set(0,yaw,0,'YXZ');
      if(role==='litter'){
        fitBar(u,z,dir,t,moving,surface);
        if(bar.robe){
          const breath=.004*Math.sin(t*1.91);
          bar.robe.scale.y=1+breath;
          bar.robe.position.y=-breath*1.716;
        }
        continue;
      }
      const stride=moving?Math.sin(t*6.8+phase):0;
      if(bar){
        // Solve the height from the pitched pole rather than from the
        // centre of the deck. Eight independent bobs would break contact.
        shoulder.set(u.x-u.side*.249,bar.h,u.z-bar.z).applyMatrix4(bar.litter.matrix);
        obj.position.x=shoulder.x+dir*u.side*.249;
        obj.position.z=shoulder.z;
        obj.position.y=surface(obj.position.x,obj.position.z);
        obj.scale.y=T.MathUtils.clamp((shoulder.y-obj.position.y)/1.556,.916,1.082);
      }else{
        obj.position.y=surface(x,z)+Math.abs(stride)*.019;
        obj.rotation.z=stride*.009;
      }
      if(range<81)contacts?.person(obj.position.x,obj.position.y,obj.position.z,1,surface);
      if(walker.group.visible){
        walker.leftLeg.rotation.x=stride*.547;
        walker.rightLeg.rotation.x=-stride*.547;
        walker.leftArm.rotation.x=role==='carry'&&u.side>0?-stride*.392:-.641;
        walker.rightArm.rotation.x=role==='lance'&&u.side>0?stride*.392:-.591;
      }
    }
    contacts?.commit();
    cast.update(t,state.z,range);
  }
  return {place,escorts,prepare:cast.prepare,shade:sun=>contacts?.setSun(sun),animatedWalkerCount:units.filter(u=>u.walker).length};
}
