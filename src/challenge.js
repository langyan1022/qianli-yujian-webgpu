export {createFlightCourse,createFlightRoutes} from './routes.js';

export function medalTargetsFor(gatesCount,medalTimes){
  return {金:{time:medalTimes.gold,score:gatesCount*500},银:{time:medalTimes.silver,score:gatesCount*250},铜:{time:medalTimes.bronze,score:gatesCount*100}};
}

export class FlightChallenge {
  constructor(course,best=null,{routeId='beginner',medalTimes={gold:80,silver:115,bronze:160}}={}){
    if(!Array.isArray(course)||course.length===0)throw new TypeError('A flight challenge requires at least one gate.');
    this.course=course;this.best=best;this.routeId=routeId;this.medalTimes=medalTimes;this.reset();
  }
  reset(){
    this.previousPosition=null;this.bridgeCrossed=false;this.lastPassTime=null;
    const total=this.course.length,medalTargets=medalTargetsFor(total,this.medalTimes);
    this.state={phase:'ready',index:0,total,elapsed:0,best:this.best,splits:[],target:this.course[0],event:null,score:0,combo:0,comboRemaining:0,maxCombo:0,lastPass:null,medal:null,medalTargets,routeId:this.routeId};
  }
  explore(){this.state.phase='exploring';this.state.event=null;this.state.comboRemaining=0;}
  update(dt,player){
    const s=this.state;s.event=null;
    if(s.phase==='finished'||s.phase==='exploring')return;
    if(s.phase==='ready'&&player.speed>.7)s.phase='running';
    if(s.phase!=='running')return;
    s.elapsed+=dt;
    const target=s.target,p=player.position,previous=this.previousPosition;
    const comboWindow=(target.legDistance??100)/42+7;
    if(this.lastPassTime!==null&&s.elapsed-this.lastPassTime>comboWindow)s.combo=0;
    s.comboRemaining=s.combo>0?Math.max(0,comboWindow-(s.elapsed-this.lastPassTime)):0;
    this.previousPosition=[...p];
    if(target.crossing){
      const gate=target.crossing;
      if(previous&&previous[2]>=gate.z&&p[2]<gate.z){
        const t=(previous[2]-gate.z)/(previous[2]-p[2]);
        const x=previous[0]+(p[0]-previous[0])*t,y=previous[1]+(p[1]-previous[1])*t;
        this.bridgeCrossed=Math.abs(x-gate.x)<gate.halfWidth&&y>=1.7&&y<gate.ceiling;
      }
      if(!this.bridgeCrossed)return;
    }
    if(!previous)return;
    const [nx,,nz]=target.gate.normal,center=target.position;
    const before=(previous[0]-center[0])*nx+(previous[2]-center[2])*nz;
    const after=(p[0]-center[0])*nx+(p[2]-center[2])*nz;
    if(before*after>0||Math.abs(after-before)<.00001)return;
    const fraction=-before/(after-before);
    if(fraction<0||fraction>1)return;
    const x=previous[0]+(p[0]-previous[0])*fraction,z=previous[2]+(p[2]-previous[2])*fraction,y=previous[1]+(p[1]-previous[1])*fraction;
    const side=(x-center[0])*nz-(z-center[2])*nx;
    const accuracy=Math.hypot(side/target.radius,(y-center[1])/target.height);
    if(accuracy>1)return;
    const quality=accuracy<=.35?'穿心':accuracy<=.7?'流畅':'通过',wind=player.speed>=40;
    const base=quality==='穿心'?300:quality==='流畅'?200:100,energyReward=quality==='穿心'?35:quality==='流畅'?25:15;
    s.combo=Math.min(5,s.combo+1);s.maxCombo=Math.max(s.maxCombo,s.combo);
    const score=base*s.combo+(wind?100:0);
    s.score+=score;this.lastPassTime=s.elapsed;
    const award={name:target.name,quality,wind,tags:[quality,...(wind?['凌风']:[])],score,totalScore:s.score,combo:s.combo,energyReward,accuracy,time:s.elapsed};
    s.lastPass=award;
    s.splits.push({id:target.id,name:target.name,time:s.elapsed,score,quality,combo:s.combo});
    s.index++;
    if(s.index===this.course.length){
      s.phase='finished';s.target=null;s.comboRemaining=0;s.newBest=this.best===null||s.elapsed<this.best;
      if(s.newBest)this.best=s.elapsed;
      s.best=this.best;
      s.medal=['金','银','铜'].find(medal=>s.elapsed<=s.medalTargets[medal].time&&s.score>=s.medalTargets[medal].score)??'完成';
      s.event={type:'finish',...award};
    }else{s.target=this.course[s.index];s.comboRemaining=(s.target.legDistance??100)/42+7;s.event={type:'pass',...award};}
  }
}

export function formatTime(seconds){const minutes=Math.floor(seconds/60),whole=Math.floor(seconds%60),tenths=Math.floor(seconds*10)%10;return `${String(minutes).padStart(2,'0')}:${String(whole).padStart(2,'0')}.${tenths}`;}

