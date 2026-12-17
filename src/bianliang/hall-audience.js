import {dining} from './wine-tables.js';
import {indoorActor} from './indoor-cast.js';
import {dine,placeCup} from './wine-life.js';
import {accompany} from './wine-qin.js';
import {indoorStage as hall} from './liyuan-chamber.js';
import {dressForDistance} from '../world/citizen-pose.js';

const {PI}=Math;
const guests=['woman-tan','copyist','reader','elder-matron','woman','commoner',
  'registrar','woman','woman-tan','elder-woman','reader','woman'];
const sideTables=['woman','woman-tan'];

export function hallAudience(root,greeting){
  const cast=[],stats={guests:0,players:0};
  let hear;
  const count=hall.seats.length*2;
  function update(t,hour,cam,pack,actors,shade){
    stats.guests=stats.players=0;
    const d2=(cam.x-hall.x)**2+(cam.z-hall.z)**2+((cam.y??6)-hall.floor)**2;
    if(d2>65**2&&!cast.length)return;
    for(let i=0;i<count+2;i++){
      const tuning=i>=count,s=i%2?1:-1;
      let p=cast[i];
      const rehearsal=hour>=7.15&&hour<22.87;
      const full=hour>=10.43&&hour<14.16||hour>=17.22&&hour<22.16;
      const present=tuning?rehearsal:hour>=9.16&&hour<22.71&&(full||[0,4,5].includes(i>>1));
      const stay=p?.actor.visible&&d2<18**2&&hour>=7.15&&hour<22.94;
      if(d2>54**2||!present&&!stay){
        if(p){p.actor.visible=false;p.last=-Infinity;}
        continue;
      }
      if(!p){
        const role=tuning?sideTables[i-count]:guests[i];
        p=indoorActor(i,role,pack['song-'+role],root,{name:tuning?'liyuan-qin':'liyuan-listener',
          height:dining.seat,front:tuning?.1925:.2565});
        if(!p)continue;
        cast[i]=p;
        if(tuning){
          p.actor.position.set(hall.x+s*14.512,hall.floor,hall.z-3.384);
          p.actor.rotation.y=-s*PI/2;
        }else{
          const [x,z]=hall.seats[i>>1];
          p.actor.position.set(hall.x+x,hall.floor,hall.z+z+s*dining.space);
          p.actor.rotation.y=s<0?0:PI;
          p.gaze=s*Math.sign(x)*.78;
          placeCup(p,role,s);
          greeting.introduce(p,i%3?'listener':'visiting','梨園');
        }
      }
      const a=p.actor,wasHidden=!a.visible;
      a.visible=true;
      actors.push(a);
      if(tuning)stats.players++;
      else stats.guests++;
      const range=(a.position.x-cam.x)**2+(a.position.z-cam.z)**2;
      dressForDistance(p,range);
      p.skin.castShadow=range<18**2;
      if(wasHidden||range<26**2||t<p.last||t-p.last>.078){
        if(tuning)accompany(p,t,s<0?'bass':'treble',hear);
        else dine(p,t);
        p.last=t;
      }
      shade?.person(a.position.x,hall.floor,a.position.z,1);
    }
  }
  return {cast,stats,update,setSound(fn){hear=fn;}};
}
