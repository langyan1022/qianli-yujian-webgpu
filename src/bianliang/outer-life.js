import {indoorActor} from './indoor-cast.js';
import {placeCup,dine} from './wine-life.js';
import {dining} from './wine-tables.js';
import {deskOffset} from './manuscript.js';
import {dressForDistance} from '../world/citizen-pose.js';
import {banquet,writingDesk} from './outer-furnish.js';
import {yard,gardenPoint} from './outer-plan.js';

const {PI,abs}=Math;
const roles=['elder-matron','reader','woman','woman-tan','commoner','elder-woman'];

// The existing brush and tea actions are measured relative to these
// desk and bench offsets. Transform each seat with its room.
export function gardenStaff(root,grounds,greeting){
  const teams=grounds.map((p,i)=>({p,i,actors:[]}));
  const clerks=grounds.map((p,index)=>({
    ...gardenPoint(p,writingDesk.u,yard.axis+writingDesk.v-deskOffset),
    y:yard.y+yard.terrace,yaw:p.yaw,label:p.label,index,job:p.id,role:'registrar',
  }));
  function clear(){
    for(const {actors} of teams)for(const p of actors)if(p)p.actor.visible=false;
  }
  function near(cam){
    return teams.some(({p})=>abs(cam.x-p.x)<86&&abs(cam.z-p.z)<86);
  }
  function prepare(team,j,pack){
    const id=team.i*2+j,role=roles[id],side=j?1:-1,{p}=team;
    const person=indoorActor(id,role,pack['song-'+role],root,
      {name:'garden-tea-guest',height:dining.seat,front:.2565});
    if(!person)return;
    const {x,z}=gardenPoint(p,banquet.u,yard.axis+banquet.v+side*dining.space);
    person.actor.position.set(x,yard.y+yard.terrace,z);
    person.actor.rotation.y=p.yaw+(j?PI:0);
    placeCup(person,role,side);
    greeting.introduce(person,'teaGarden',p.room);
    return person;
  }
  function update(t,hour,cam,pack,actors,shade){
    for(const team of teams){
      const {p,i}=team;
      const d=(cam.x-p.x)**2+(cam.z-p.z)**2+((cam.y??4)-4)**2;
      const open=hour>=7.319+i*.453&&hour<17.618+i;
      for(let j=0;j<2;j++){
        let person=team.actors[j];
        if(d>54**2||!open&&!(person?.actor.visible&&d<24**2)){
          if(person)person.actor.visible=false;
          continue;
        }
        if(!person){
          person=team.actors[j]=prepare(team,j,pack);
          if(!person)continue;
        }
        const {actor,skin}=person,{x,y,z}=actor.position;
        const r=(x-cam.x)**2+(z-cam.z)**2+(y-(cam.y??4))**2;
        if(!actor.visible||t<person.last||t-person.last>.084||r<22**2){
          dine(person,t+i*12.78);
          person.last=t;
        }
        actor.visible=true;
        skin.castShadow=r<23**2;
        actors.push(actor);
        dressForDistance(person,r);
        shade?.person(x,y,z,1);
      }
    }
  }
  return {near,clear,update,clerks,teams};
}
