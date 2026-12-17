import {MathUtils} from 'three/webgpu';
import {indoorActor} from './indoor-cast.js';
import {placeCup,dine} from './wine-life.js';
import {dining} from './wine-tables.js';
import {deskOffset} from './manuscript.js';
import {dressForDistance} from '../world/citizen-pose.js';
import {inn,innTables,innPoint,ledger,serviceDoor} from './wayside-plan.js';

const roles=['laborer','woman','elder-matron','copyist','commoner','reader',
  'woman-tan','elder-woman','peasant-woman','commoner','reader','woman'];
const {PI,hypot,cos,sin,min,abs}=Math;
const {smoothstep}=MathUtils;
const seats=innTables.length*2;

// Walk along the gallery, turn towards arriving guests at each end,
// then steady the tray. Brake if the visitor steps into this short run.
export function porchRound(t,span,out={}){
  // Stop short of the corner so a guest can turn into the side gallery
  // without brushing either the server or the end of the tray.
  const leg=8.693,run=1.944;
  const inward=t%(leg*2)>=leg;
  const u=t%leg,q=MathUtils.clamp((u-2.036)/3.596,0,1);
  const f=min(1-q,q),r=.159;
  const ease=(f<r?f*f/(2*r):f-r*.5)/(1-r);
  const d=run*(q<.5?ease:1-ease);
  const enter=smoothstep(u,1.113,2.036),exit=smoothstep(u,5.632,6.555);
  out.x=serviceDoor.x-(inward?run-d:d);
  out.yaw=(inward?1:-1)*(enter-exit)*PI*.5;
  out.stride=(Math.floor(t/leg)*run+d)/span;
  out.walk=min(1,f/r);
  out.greet=smoothstep(u,6.608,7.293)-smoothstep(u,7.572,8.416);
  out.pivot=sin(PI*enter)+sin(PI*exit);
  out.turn=inward?enter-exit:exit-enter;
  return out;
}

export function waysideLife(root,sites,greeting,material,brush,write,tray,serve){
  const staff=sites.map(site=>({site,cast:[],path:{}}));
  const near=cam=>!!cam&&sites.some(p=>(cam.x-p.x)**2+(cam.z-p.z)**2<72**2);
  function clear(){
    for(const team of staff)for(const p of team.cast)if(p)p.actor.visible=false;
  }

  function person(team,i,pack){
    const {site}=team;
    const keeper=i===seats,host=i>seats,ford=site.id==='ford';
    const role=keeper?'registrar':host?(ford?'laborer':'peasant-woman'):roles[(i+(ford?3:0))%roles.length];
    const p=indoorActor(i+(ford?14:0),role,pack['song-'+role],root,{
      name:keeper?'wayside-keeper':host?'wayside-host':'wayside-guest',
      material,geo:keeper?brush:host?tray:null,prop:keeper?'writing-brush':'covered-tray',
      height:keeper?.525:host?0:dining.seat,front:keeper||host?undefined:.2565});
    if(!p)return;
    const f=i%2?1:-1;
    const [u,h,v]=keeper?[ledger.x,ledger.y,ledger.z-deskOffset]:
      host?[serviceDoor.x,serviceDoor.y,serviceDoor.z]:innTables[i>>1];
    const loc=innPoint(site,u,i<seats?v+f*dining.space:v);
    p.actor.position.set(loc.x,inn.base+h,loc.z);
    p.actor.rotation.y=site.yaw+(i<seats&&f>0?PI:0);
    if(i<seats)placeCup(p,role,f);
    if(host)p.actor.userData.bearer=true;
    greeting.introduce(p,keeper?'account':host?'hostel':ford?'oarsman':'traveller',site.label);
    return p;
  }

  function update(t,hour,cam,pack,actors,shade,hero){
    for(const team of staff){
      const {site,cast,path}=team;
      const dx=cam.x-site.x,dz=cam.z-site.z,d=dx*dx+dz*dz+((cam.y??5)-5)**2;
      const offset=site.id==='cups'?0:4.196;
      const local=t+offset;
      const open=hour>5.231+offset*.163&&hour<22.154+offset*.231;
      const busy=hour>=10.75&&hour<14.35||hour>16.67&&hour<20.57;
      for(let i=0;i<seats+2;i++){
        const keeper=i===seats,host=i>seats;
        const wanted=open&&(keeper||host||busy||i<4||hour>=8.7&&hour<21.11&&i<8);
        let p=cast[i];
        if(d>51**2||!wanted&&!(d<18**2&&p?.actor.visible&&abs(t-p.last)<.65)){
          if(p)p.actor.visible=false;
          continue;
        }
        if(!p){
          p=cast[i]=person(team,i,pack);
          if(!p)continue;
        }
        const {actor,skin}=p;
        const refresh=!actor.visible||t<p.last||t-p.last>.088||d<22**2;
        actor.visible=true;
        actors.push(actor);
        const pos=actor.position;
        if(refresh){
          if(keeper)write(p,local);
          else if(host){
            const dt=t-p.last;
            const stride=pack[p.key].strideMeters||1.29;
            let pace=1;
            if(dt<0||dt>.751||team.time==null)team.time=local;
            else{
              const hx=hero?.x-pos.x,hz=hero?.z-pos.z;
              const ahead=hx*sin(actor.rotation.y)+hz*cos(actor.rotation.y);
              const close=ahead>0&&abs(hero?.y-pos.y)<1.32;
              pace=p.reply?0:close?smoothstep(hypot(hx,hz),1.308,1.973):1;
              team.time+=dt*pace;
            }
            porchRound(team.time,stride,path);
            path.walk*=pace;
            path.pivot*=pace;
            pos.x=site.x+site.sign*path.x;
            actor.rotation.y=site.yaw+path.yaw;
            serve(p,local,path);
          }else dine(p,local);
          p.last=t;
        }
        const distance=(pos.x-cam.x)**2+(pos.z-cam.z)**2+((cam.y??5)-pos.y)**2;
        skin.castShadow=distance<22**2;
        dressForDistance(p,distance);
        shade?.person(pos.x,pos.y,pos.z,1);
      }
    }
  }
  return {staff,near,clear,update};
}
