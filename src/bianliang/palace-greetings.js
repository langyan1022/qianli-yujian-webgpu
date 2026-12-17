import {MathUtils} from 'three/webgpu';
import { replyCooldown } from '../reply-cooldown.js';

const {clamp,smoothstep}=MathUtils;
const {sin,cos,atan2,hypot,abs}=Math;
const words={
  teaGarden:['向茶客问好','茶客','坐久了才晓得，这堂里过的风带着草木香。','我同他约好，喝罢这一盏就绕园子走一遭。','壶里还有茶呢。'],
  yujin:['问池边记事','园吏','才把水尺上的新痕记下。圆池那头的鱼，听见脚步就往荷叶底下钻。','方池的藕密了，过两日得分几株到圆池去。','赏荷去？当心脚下青苔。'],
  yichun:['问花期','司花人','昨夜才开的那几朵，晨起已剪给东棚插瓶了。还有一畦含苞的，留着明日看。','西边那株花大枝细，我才叫人拿竹篾去扶。','轻点走，莫碰了新芽。'],
  ruisheng:['问收成','典仓','最饱满的那一斗得单放。明春留种，就指望它了。','若有雨来，先收席上的谷，再把麦束往檐下挪。','看过麦田，来廊下歇脚。'],
  account:['问掌柜','掌柜','记着呢，车钱另算。客官若只歇脚，廊下的热茶管够。','今日挑过桥来的新米，午后就能下锅。','慢走，带好包袱。'],
  hostel:['问堂倌','堂倌','客官几位？楼上临河的座儿看得见过桥的船。','上楼走东边的木梯，沿着栏杆拐进来便是。','来啦，里头请！'],
  oarsman:['问船期','邻座客','这阵子风小，桥那头的船得靠纤夫一道使劲。','你听，外头一响篙声，我也该回船上了。','回头见，船上等你！'],
  traveller:['问路','过路客','我刚从西边的染坊来，那边晒了满院子的绢。','桥下有渡口，挑担子的走桥上倒更快些。','赶了一路，坐下歇歇。'],
  register:['问值守','当直吏','木桶都在东棚。劳驾替我瞧瞧，最靠里的水缸可满了？','要上楼看街景，先从左边上去。到了窗前折回来，一共四趟。','上去慢些，留心脚底。'],
  lookout:['问远景','望火人','这楼上能看出好几条街。','一过黄昏，四下的灯就亮了。','看见了！当心栏杆。'],
  dyer:['问染色','染工','劳驾，向旁边让半步。起杆的时候，袖口最容易沾上颜色。','这一匹起了缸，便挂到中间那排竹架上。','这手上全是颜色，就不给你作揖了。'],
  weaver:['看织布','织工','看我脚底下，踏一下，线张开了，梭子才过得去。','我身后那一卷画的是蚕桑。缫出丝来，才轮到我这架机。','容我把这梭打紧。'],
  silkTea:['问布行','行商','那车上捆好的几匹，要赶着天黑前送到码头去。','我家娘子挑了半日，还是爱那幅团花。','这壶刚续了水，坐下歇歇脚。'],
  silk:['看花色','绢铺掌柜','挑一幅看看吧。','还有别的花色。','进来看看，料子都在这边。'],
  host:['问茶','席间客','茶是刚点的。把盏沿略略一转，泡沫就绕着盏心走了。','从前院那对耳房穿过去，园子里有座小桥。','这边坐，别挡着过门的人。'],
  callingCard:['问路','门客','拜帖留在这里吧。过了垂花门，正厅里有人候着。','往花园去，穿过对面的耳房便到。','若来寻书，后楼一侧有木梯。'],
  author:['问书','写书人','楼下茶刚好，我这一页还剩几行。','写字时别急着蘸墨，笔里还有，慢慢提一提。','脚下留神，转出去便是楼梯。'],
  embroiderer:['看绣花','绣娘','这瓣花心里用深线，越到边上越浅。你绕到那边看，颜色又有些不同。','一针长，一针短，接头藏在里头，花瓣才显得软和。','且让我收住这一针。'],
  pan:['问楼市','楼中客','五更看书画，午后买果子。若惦记簪环，就去那张铺着绛绢的长案。','银钱兑过，账上还得再对一遍。','当心别碰翻那一匣珠子。'],
  peach:['问画','茶客','我最喜欢西边那卷远山。眼下有雾，竟同窗外连成了一片。','桃枝上头一双小鸟，一只回头，一只向前。','茶还烫，先去看画吧。'],
  tune:['问乐楼','听曲人','楼上奏的是《汴水归舟》。笛声歇下去的时候，听听琵琶是怎么接的。','船家来得早，坐在窗边，天黑就能看见河灯。','楼梯在两侧，扶着栏杆上去吧。'],
  jeweller:['看花簪','掌柜','这枝珊瑚簪缀了一点青，斜着插才看得清。','别急，转个面儿，瞧瞧这背后的金丝。','相中了哪件？我拿来给你看。'],
  cascade:['问百戏','看客','数数，六个呢。等这两人抬眼，彩丸就要换手了。','我站这儿看了三回，还是没瞧清那一抛。','进来吧，台口留了条路。'],
  strings:['问傀儡','看客','盯着提线人的手看。他一收指头，小人儿就会作揖。','我头一回见，光顾着找线了，连戏都忘了看。','从廊下这边看得清。'],
  shadow:['问影戏','看客','瞧那鹬的翅膀，羽纹是一刀一刀刻出来的。','嘘，等着看哪一个先松口。','灯亮了，快找个空座。'],
  prefect:['问府事','府尹','先让书吏把桥西缺石的步数记下，明早一同往河边去看。','水痕还在不在？退水以后，那道印子看得最清楚。','请，堂前说话。'],
  clerk:['问府吏','府吏','桥西递来的图就在案头。等我查过旧簿，再去回话。','户籍往西厢问，借看旧卷得去东厢。','有礼。别蹭了衣袖，墨还湿着。'],
  archive:['问掌卷人','掌卷人','西架放旧簿，东架是新抄的。进出各有个记号。','要找汴河的图？在案头第二函，系青绦的那卷。','我替你查一查。'],
  listener:['问曲名','听客','这曲叫《隔水听春》。你听，水榭那边的笛子，正好接着这边的琴。','我在东廊上也听过一回。上楼的木梯在背巷里。','坐这边，能看清台上。'],
  shade:['问曲名','茶客','案头的小卷上写着呢，《隔水听春》。要看转袖，往池边走两步。','这树底下风凉，坐久了，茶也凉了。','过来喝口茶。'],
  musicHost:['问演出','迎客人','沿这条石道走就是水榭。若想听钟磬，过了两座桥，再上正殿。','两边回廊的楼梯都在外侧。上楼看，转袖像一朵花。','里边请。'],
  fan:['问看客','看客','这里看得清，楼下牵袖，楼上跟着打拍子。','你听，笛子停一口气，筝声就从池面上传过来了。','看那边，起舞了。'],
  visiting:['问乐师','乐客','两厢都有人试琴，西边那位是我师姐。','听完这支曲子，再去莲池边看一回水袖。','等你半晌了。'],
  guest:['与食客攀谈','食客','挑个靠里的座儿吧，从这儿能看清拨弦的手。','若要看街景，院子两边的木梯都能上楼。','快来，给你留了个位子。'],
  elder:['问老客','老客','旧相识每月在这里聚一回，席面都不用点。','小时候跟着家里人来，还没这几座飞桥呢。','过来歇歇脚吧。'],
  server:['问酒家','堂倌','当心烫。果子先上，汤饼得现下。','沿着东边的飞桥过去，拐个弯便是听雨阁。','好嘞，这就来！'],
  weiqi:['观棋','棋客','这手我想了半日。你看，还守得住角么？','且让我悔一手。方才那子，落早了。','轻些，他正算着呢。'],
  scribe:['问抄书人','书吏','劳驾，衣袖略抬一抬，这行墨还湿着。','今儿誊到第三卷了。抄完这页，正好换盏热茶。','有礼了。容我写完这一笔。'],
  reader:['问校书人','校书人','这两个字的点画只差一笔，得拿旧抄本再核一遍。','背光处看不真切。我总爱坐这扇窗下。','这厢有礼。莫惊了廊下读书的人。'],
  tray:['问送膳人','送膳人','借过，汤还滚着，当心溅着。','走廊下近些，端到时饭菜还热。','两手腾不开，见谅，见谅。'],
};

// Faces can acknowledge a visitor without pulling a brush, tray or
// playing stone away from its target. Keep the response on the same
// actor even if another passerby becomes closer during the exchange.
export function palaceGreetings(root,actors){
  const options=new WeakMap();
  let current=null,clock=0;
  function introduce(p,job,place,board=null){
    const [label,name,first,second,wave]=words[job];
    let count=0;
    const reply=replyCooldown(1.29);
    function respond(say,waving=false){
      if(!root.visible||!p.actor.visible||!reply.accept(clock,waving))return false;
      if(current)current.p.reply=null;
      current={p,start:clock,waving,job};
      const line=waving?wave:board?.move.reverse?'等我把这几手收回去，咱们从这里重摆。':p.offer?.(clock)??(count++%2?second:first);
      say((place?place+' · ':'')+name+'　「'+line+'」',waving?2.79:4.02);
      return true;
    }
    options.set(p.actor,{kind:'palace-'+job,label,respond,p,board});
  }
  function nearby(player,waving=false){
    if(!root.visible||!player?.position||player.isJumping)return;
    const [x,y,z]=player.position;
    const f=sin(player.yaw),g=-cos(player.yaw);
    let best=waving?4.16:2.592,found;
    for(const a of actors){
      const r=options.get(a);
      if(!r||!a.visible||abs(a.position.y-y)>.58)continue;
      const dx=a.position.x-x,dz=a.position.z-z,d=hypot(dx,dz);
      if(d>best||d<.001)continue;
      const facing=(f*dx+g*dz)/d;
      const front=-(dx*sin(a.rotation.y)+dz*cos(a.rotation.y))/d;
      if(facing<(waving?.52:.144)||front<-.254&&r.kind!=='palace-lookout')continue;
      const score=d+.42*(1-facing)+.233*(1-front);
      if(score<best){
        best=score;
        found=r;
      }
    }
    return found;
  }
  function tick(time,hero){
    clock=time;
    if(!current)return;
    const {p,start,waving,job}=current,t=time-start;
    const {actor:a}=p;
    const dx=(hero?.x??hero?.[0])-a.position.x,dz=(hero?.z??hero?.[2])-a.position.z;
    if(!root.visible||!a.visible||t<0||t>2.46||!(dx*dx+dz*dz<(waving?27:17))){
      p.reply=null;
      current=null;
      return;
    }
    const c=cos(a.rotation.y),s=sin(a.rotation.y);
    const turn=atan2(dx*c-dz*s,dx*s+dz*c);
    const focus=smoothstep(t,0,.331)-smoothstep(t,1.784,2.46);
    const nod=(job==='tray'?.019:-.328)+.136*sin(t*6.913)*Math.exp(-.904*t);
    p.reply={focus,turn:clamp(turn,-1.032,1.032),nod};
  }
  return {introduce,tick,nearby,answerWave:(player,say)=>nearby(player,true)?.respond(say,true)};
}
