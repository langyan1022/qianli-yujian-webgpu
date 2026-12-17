import * as THREE from 'three/webgpu';
import { replyCooldown } from '../reply-cooldown.js';
import { loadRealSongHumanPack } from '../instanced-morph-pipeline.js';
import { createGroundShade } from '../ground-shade.js';
import { castMember,partKey,blocking,perform,CAPACITY } from './story-cast.js';
import { handProps } from './story-props.js';
import { stories,showTime,crossings,stepInStory } from './story-beat.js';
import { DRUM } from './market-plan.js';

const limit=2;
const venueCount=(site,hour)=>CAPACITY-((site.id%4)+Number(hour<10||hour>19));

// A cast follows the closest playing stages, not the full city population.
// Retain the actors and their clip state when walking between nearby squares.
export function storyLife(group,wards,humanPack){
  const root=new THREE.Group();
  root.name='capital-storytellers';
  group.add(root);
  const props=handProps();
  const mat=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.682,side:THREE.DoubleSide});
  const pack=humanPack??{};
  if(!humanPack&&typeof document!=='undefined')loadRealSongHumanPack({onBatch:batch=>Object.assign(pack,batch)});
  const sites=wards.filter(site=>site.key==='marketPlaza');
  const stats={sites:sites.length,actors:0,replies:0,lines:0,beats:0,stages:0};
  const pool=Array.from({length:limit},()=>({cast:[],site:null,called:-Infinity}));
  const actors=[],around=[],memory=new Map();
  const shade=typeof document!=='undefined'?createGroundShade(root,CAPACITY*limit*4,'story-contact'):null;
  const sole=new THREE.Vector3();
  let now=0,hear=null;
  const reply=replyCooldown(.813);

  function response(show,player,hand){
    const site=show.site;
    if(!site||!show.cast[0]?.actor.visible||Math.abs(player.position[1]-site.floor)>.754)return;
    const [x,,z]=player.position;
    const u=((x-site.x)*site.c-(z-site.z)*site.s)/site.scX;
    const v=((x-site.x)*site.s+(z-site.z)*site.c)/site.scZ;
    if(v< -7.69||v>(hand?3.29:7.73)||Math.abs(u)>(hand?5.41:4.971))return;
    const pos=show.cast[0].actor.position;
    const f=((pos.x-x)*Math.sin(player.yaw)-(pos.z-z)*Math.cos(player.yaw))/Math.hypot(pos.x-x,pos.z-z);
    if(f<.22)return;
    const count=memory.get(site.id)??0;
    const story=stories[(site.id+Math.floor(count/3))%stories.length];
    return {kind:'story',label:(count%3?'接着听':'听书')+'《'+story[0]+'》',respond(say,wave=false){
      if(show.site!==site||!show.cast[0].actor.visible||!reply.accept(now,wave))return false;
      show.called=now;
      show.wave=wave;
      if(wave){
        say('说书人　「来得巧！前排还有座，往里请。」',3.3);
        stats.replies++;
      }else{
        say('《'+story[0]+'》　'+story[1+count%3],5.7);
        memory.set(site.id,count+1);
        stats.lines++;
      }
      return true;
    }};
  }
  function nearby(player,hand=false){
    if(!root.visible||!player?.position||player.isJumping)return;
    for(const show of pool){
      const option=response(show,player,hand);
      if(option)return option;
    }
  }

  function update(t,hour,cam,hero){
    if(t<now)reply.reset();
    now=t;
    actors.length=around.length=0;
    if(cam&&cam.y<63){
      for(const site of sites){
        const dx=site.x-5*site.s-cam.x,dz=site.z-5*site.c-cam.z;
        const distance=dx*dx+dz*dz+(site.floor+1.54-cam.y)**2;
        if(distance>55**2||!stepInStory(site,hour))continue;
        around.push({site,distance});
      }
      around.sort((a,b)=>a.distance-b.distance);
      if(around.length>limit)around.length=limit;
    }
    for(const show of pool)if(show.site&&!around.some(place=>place.site===show.site)){
      for(const p of show.cast)if(p)p.actor.visible=false;
      show.site=null;
    }
    let budget=3;
    for(const {site} of around){
      let show=pool.find(s=>s.site===site);
      if(!show){
        show=pool.find(s=>!s.site);
        Object.assign(show,{site,called:-Infinity,last:-Infinity,wave:false});
        for(const p of show.cast)if(p)blocking(p,site);
      }
      const phase=showTime(t,site.id);
      const count=venueCount(site,hour);
      for(let i=0;i<CAPACITY;i++){
        let person=show.cast[i];
        if(i>=count){
          if(person)person.actor.visible=false;
          continue;
        }
        if(!person){
          const entry=pack[partKey(i)];
          if(!budget||!entry?.sourceScene||!entry.idleClip||!entry.walkClip)continue;
          budget--;
          person=castMember(i,entry,root,props,mat);
          if(!person)continue;
          show.cast[i]=person;
          blocking(person,site);
        }
        const {actor}=person;
        actor.visible=true;
        actors.push(actor);
        perform(person,show,t,phase,hero,cam);
        const p=actor.position;
        if(!shade)continue;
        if(i<2)shade.person(p.x,p.y,p.z,1.04);
        else{
          shade.add(p.x,p.y+person.height,p.z,.512,.48);
          shade.add(p.x-site.s*.37,p.y,p.z-site.c*.37,.88,.817);
        }
        const a=actor.rotation.y;
        for(const bone of [person.rig.nodes.footL,person.rig.nodes.footR]){
          bone.getWorldPosition(sole);
          shade.add(sole.x+.066*Math.sin(a),p.y,sole.z+.066*Math.cos(a),.318,.38);
        }
      }
      if(show.cast[1])crossings(show.last,phase,(hand,volume)=>{
        stats.beats++;
        if(!hear)return;
        const a=show.cast[1].actor.position;
        hear(a.x+site.s*DRUM.stand,a.y+DRUM.top*site.sy,a.z+site.c*DRUM.stand,hand,volume);
      });
      show.last=phase;
    }
    shade?.commit();
    stats.actors=actors.length;
    stats.stages=around.length;
  }

  function isPlaying(x,z,hour){
    return sites.some(s=>(s.x-x)**2+(s.z-z)**2<14**2&&stepInStory(s,hour));
  }
  return {root,actors,nearby,update,stats,pool,isPlaying,setSound:cb=>{hear=cb;},
    answerWave:(p,say)=>nearby(p,true)?.respond(say,true)};
}
