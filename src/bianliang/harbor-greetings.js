import * as THREE from 'three/webgpu';
import { replyCooldown } from '../reply-cooldown.js';
import { dock } from './harbor-plan.js';

const script={
  porter:['脚夫','劳驾借个道，这一箱怕磕着。','多谢。往江面看，船头那块板搭稳了就能走。'],
  clerk:['点货伙计','一箱、两箱……等我打个记号，免得又数重了。','挑担的走左边，过河的往石阶那头去。'],
  boatman:['船家','脚下留神。船一晃，跳板也跟着动。','等到掌灯，州桥底下能看见两个月亮。'],
  traveller:['候船客','赶了半日的路，正好歇歇脚。','听说桥那边新开了间茶坊，你可去过？'],
  bookkeeper:['渡头账房','过河的客人先在篷下坐坐，听见招呼再上船。','今儿来往的人多，行李可得看牢了。'],
  merchant:['掌柜','这一路水气重，开包得先检验封口。','沿岸往桥边走，石壁上刻着海马，旁边还有两只鹤。'],
};
const hello={porter:'好嘞，等我卸了这箱！',clerk:'这厢有礼了！',boatman:'客官，船在这儿！',
  traveller:'你也来等船么？',bookkeeper:'那位客人，这边请。',merchant:'来啦，先吃盏茶吧。'};
const {smoothstep}=THREE.MathUtils;
const eye=new THREE.Vector3(),p=new THREE.Vector3(),face=new THREE.Quaternion();

export function harborGreetings(root,sites,stats){
  let playing=null,clock=0;
  stats.greetings=stats.replies=0;
  const options=[];
  for(const site of sites)for(const staff of site.crew.staff){
    const [label,first,second]=script[staff.job];
    const outlying=site.area!=='州桥';
    const again=outlying&&staff.job==='boatman'?'要找船，认准岸上写着“'+site.sign+'”的幌子。':
      outlying&&staff.job==='merchant'?'账桌在里面，过来我替你看货。':second;
    const reply=replyCooldown(.94);
    const moment={kind:'harbor-'+staff.job,label:'与'+label+'搭话',site,staff,visits:0,respond};
    function respond(say,wave=false){
      if(!root.visible||!staff.actor.visible||!reply.accept(clock,wave))return false;
      if(playing)playing.staff.reply=null;
      playing={staff,start:clock,wave,site};
      if(wave)stats.replies++;else stats.greetings++;
      const line=wave?hello[staff.job]:moment.visits++%2?again:first;
      say(label+'　「'+line+'」',wave?2.8:4.35);
      return true;
    }
    options.push(moment);
  }
  function nearby(player,waving=false){
    if(!root.visible||!player?.position||player.isJumping)return;
    const [x,y,z]=player.position;
    if(Math.abs(y-dock.deck)>.74)return;
    const f=Math.sin(player.yaw),g=-Math.cos(player.yaw);
    let best=waving?5.8:2.794,candidate;
    for(const option of options){
      const {site,staff}=option;
      if(!staff.actor.visible||!site.stage.visible)continue;
      const dx=site.ox-x,dz=site.oz-z;
      if(dx*dx+dz*dz>244)continue;
      const v=-(site.s*dx+site.c*dz);
      if(staff.job==='boatman'?v<5.49:v>5.596)continue;
      staff.actor.getWorldPosition(eye);
      const u=eye.x-x,w=eye.z-z,d=Math.hypot(u,w);
      const facing=(u*f+w*g)/Math.max(.001,d);
      if(facing<(waving?.412:-.28))continue;
      const score=d+.36*(1-facing);
      if(score<best){best=score;candidate=option;}
    }
    return candidate;
  }
  function tick(time,hero){
    clock=time;
    if(!playing)return;
    const {staff,start,wave}=playing,a=time-start;
    const x=hero?.x??hero?.[0],z=hero?.z??hero?.[2];
    staff.actor.getWorldPosition(eye);
    p.set(x-eye.x,0,z-eye.z);
    if(!(p.lengthSq()<(wave?42:15))||a>2.09||!staff.actor.visible||!root.visible){
      staff.reply=null;
      playing=null;
      return;
    }
    staff.actor.getWorldQuaternion(face);
    p.applyQuaternion(face.invert());
    const focus=smoothstep(a,0,.264)-smoothstep(a,1.519,2.063);
    const hand=p.x>0?0:1;
    staff.reply={focus,hand,turn:THREE.MathUtils.clamp(Math.atan2(p.x,p.z),-.847,.847),
      nod:.091+.181*Math.sin(a*7.257)*Math.exp(-a*.982),
      raise:wave?focus:0,sway:.079*Math.sin(a*12.69)};
  }
  return {nearby,tick,answerWave:(player,say)=>nearby(player,true)?.respond(say,true)};
}
