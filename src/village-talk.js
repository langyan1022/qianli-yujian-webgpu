// Pause route time during a conversation so the walker resumes at the
// same point. Tea tables stay put while the sorter rests their hands.
export function createVillageTalk(villagers) {
  let listener = null, remaining = 0;
  let greeting = null;
  const visits = new WeakMap();

  // Face the nearest villager in a forward cone. A greeting doesn't advance
  // their conversation or interrupt an ongoing exchange.
  function answerWave({position:[x,y,z],yaw}, hour, notify) {
    if (listener) return false;
    const fx = Math.sin(yaw), fz = -Math.cos(yaw);
    let candidate = null, best = 5.8 ** 2;
    for (const actor of villagers) {
      if (actor.userData.indoors) continue;
      const p = actor.position, dx = p.x-x, dz = p.z-z, dist = dx*dx + dz*dz;
      if (Math.abs(y-p.y)>1.4 || dist >= best || dx*fx + dz*fz < Math.sqrt(dist)*.62) continue;
      if (actor.userData.working && !actor.userData.chore && Math.sin(actor.userData.heading)*dx + Math.cos(actor.userData.heading)*dz > 0) continue;
      candidate = actor;
      best = dist;
    }
    if (!candidate) return false;
    listener = candidate;
    remaining = 2.35;
    greeting = { time: 0, hour, notify, x, z };
    return true;
  }

  function talk([x,y,z], hour, rain=0, yaw, preview=false) {
    let nearest = null, best = 3.8 ** 2;
    let facing = null, frontDistance = best;
    const fx = Math.sin(yaw), fz = -Math.cos(yaw);
    for (const actor of villagers) {
      if (actor.userData.indoors) continue;
      const p = actor.position;
      const d = (x-p.x)**2 + (z-p.z)**2;
      if (Math.abs(y-p.y) > 1.55) continue;
      if (d < frontDistance && (p.x-x)*fx + (p.z-z)*fz >= Math.sqrt(d)*.62) {
        facing = actor;
        frontDistance = d;
      }
      if (d < best) { nearest = actor; best = d; }
    }
    nearest = facing ?? nearest;
    if (!nearest) return null;
    if (preview) return true;
    listener = nearest;
    greeting = null;
    remaining = 4.8;
    const n = visits.get(nearest) ?? 0;
    visits.set(nearest,n+1);
    const {working,carrying,chore} = nearest.userData;
    const who = chore==='rest-on-bench' ? '行脚客' : chore==='serve-travellers' ? '茶博士'
      : chore==='plant-rice' ? '插秧人' : chore==='inspect-rice' ? '巡田人'
      : chore==='feed-horses' ? '马夫' : chore==='mill-grain' ? '磨豆人' : chore ? '主人家' : working ? '拣茶人' : carrying ? '挑夫' : '乡人';
    const late = hour >= 18 || hour < 5;
    const lines = chore==='rest-on-bench' ? [
      rain>.18?'来，包袱搁我这儿。这一头淋不着雨。':'脚下这双新鞋，走出十来里才知道磨脚。',
      '原说歇一盏茶的工夫，这壶已经添了三回水了。',
      late?'村口的灯亮了，我也该走了。':'这一带的茶有股松香，凉了也好喝。'
    ] : chore==='serve-travellers' ? [
      rain>.18?'伞靠柱子放吧，等雨脚疏些再动身。':'新沏的茶，沿着盏边慢些喝，烫着呢。',
      late?'这盏灯留给赶夜路的客人。':'刚才歇脚的挑夫，走得急，落下把蒲扇。',
    ] : chore==='mill-grain' ? [
      '昨晚泡的豆子，掰开来瞧瞧，里面也软透了。',
      '一勺豆，半瓢水，手上要慢些，磨出来的浆才细。',
      '我家那小子，豆腐还没点好，碗先端来了。'
    ] : chore==='feed-horses' ? [
      rain>.18 ? '里头有地方避雨，别站在檐下淋着。' : '看那匹白额头的，隔着两道栅栏就认得我的脚步。',
      late ? '末一道草喂完，我也该回去了。' : '小马吃得慢，给它单留了半槽。',
      '那匹枣红的最爱闹。每次低头，都要拱得一地草。'
    ] : chore==='plant-rice' ? [
      rain>.18?'雨越下越急了，帮我瞧瞧那头的水漫过埂没？':'别踩着这行秧。往左两步，有条空垄。',
      '瞧这几棵，根儿白生生的。等过两日就能挺起腰来。',
      '手里这把秧快分完了，地头还搁着两捆。',
    ] : chore==='inspect-rice' ? [
      rain>.18?'这水来得快。趁还看得见路，得再去下头看看。':'过水沟走那座小桥。埂上窄，你先过。',
      '那头牛认得回家的路，倒要我跟在后头走。',
      '水车响一夜，低处这几畦就够了。',
    ] : chore==='brew-tea' ? [
      rain>.18 ? '听，雨打在竹帘上了。等这壶水滚了再走吧。' : '坐会儿吧。泉水是今早从山腰挑下来的。',
      late ? '茶别喝得太浓，仔细夜里睡不着。' : '楼上看得远，船过了弯我就知道家里来客人了。',
      '先烫盏，再注汤。茶沫挂在盏边，才算点得好。'
    ] : chore==='dry-harvest' ? [
      rain>.18 ? '帮我看着天，我去拿块油布来。' : '这盘柿子还得翻个面。你瞧，底下还湿着呢。',
      '留到冬日里煮一锅，半条街都能闻见甜味。'
    ] : chore==='watch-river' ? [
      '从这里望过去，能看见两道江湾。', '船过去了，水上的白痕还留着呢。'
    ] : chore==='tend-garden' ? [
      rain>.18 ? '这一场雨下透了，明早省得挑水。' : '踩石板过来吧。畦边的豆苗还没站稳呢。',
      '这架豆子肯长，隔两日就得往高处再牵一道绳。',
      '等结了荚，摘一把带走。清水焯过，拌点麻油就好。',
    ] : chore==='sweep-yard' ? [
      rain>.18 ? '院门口滑，扶着门框走。' : '刚扫过，风一吹，又落了满院的叶子。',
      '今儿有人来串门，得把院子拾掇干净。',
    ] : working ? [
      rain>.18 ? '快，帮我搭把手！这匾茶可沾不得雨。'
        : late ? '白日里挑剩的粗梗，烘干了给自家煮茶。' : '这匾是今早摘的。你闻闻，嫩芽还带着兰花香。',
      '有些叶子看着漂亮，一翻面，虫眼都藏在背后。',
      '留两钱新茶给渡头的船家。他今早替我捎了封信。',
    ] : nearest.userData.errand==='jinxi-silk' ? [
      rain>.18?'先在廊桥上等一等，绸子可沾不得水。':late?'栖霞门这会儿背着光，过桥可留神脚下。':'柳树旁那车绫子，才从染坊拉来的。新染的藕荷色，你去瞧瞧。',
      '桥头歇脚那块石头都磨亮了，我爹挑担子时就坐那儿。',
    ] : nearest.userData.errand==='jinxi-cellar' ? [
      rain>.18?'石桥上滑得很，酒瓮摔了可得赔钱。':late?'还差两坛，送到酒楼就收工。':'闻见酒香了？东门外那车是今早开坛的。',
      '桥拱高，上坡扶一把车辕，下坡得拉住。都是手上的活儿。',
    ] : carrying ? [
      rain>.18 ? '石板上有青苔，落脚慢些。' : late ? '送完这一担，回去还能赶上热饭。' : '劳驾，让我歇歇肩。担子轻了，脚底下可还晃呢。',
      '一头是茶，一头是空篓。还得压块石头才稳当。',
    ] : nearest.userData.errand==='neighbour' ? [
      rain>.18 ? '坏了，院里的笋干还晒着呢！' : late ? '隔壁刚蒸的炊饼，趁热给阿婆送两个。' : '借了邻家的竹筛，趁这会儿还回去。',
      '听见鸡叫没？一撒谷子，它们全跑来了。',
    ] : nearest.userData.errand==='market' ? [
      late ? '市都散了。明早要赶集，得比鸡起得早。' : '去集上换点盐。顺路给隔壁捎包针线。',
      '碰到挑担的，记得让半边路。他那双筐不好收。',
    ] : [
      rain>.18 ? '檐下还有空处，过来避避雨吧。' : late ? '看那江上，一点灯火便是一户人家。' : hour<9 ? '早啊，第一趟渡船才过去。' : '挑担的往渡口去了。你要买新茶，找门前摆竹匾的那家。',
      '听说汴京州桥边的茶坊，点出来的白沫能浮一朵花。',
      '傍晚江风一吹，炊烟就都往山那头走了。',
    ];
    return who+'　「'+lines[n%lines.length]+'」';
  }

  function update(dt, hero) {
    if (!listener) return;
    remaining -= dt;
    const p = listener.position;
    if (!hero || remaining <= 0 || Math.abs(hero.y-p.y)>2 || (hero.x-p.x)**2+(hero.z-p.z)**2>6**2 ||
        (greeting && (hero.x-greeting.x)**2+(hero.z-greeting.z)**2 > 1.5**2)) {
      listener = null;
      greeting = null;
      return;
    }
    const data = listener.userData;
    if (greeting) {
      greeting.time += dt;
      if (greeting.notify && greeting.time >= .52) {
        const late = greeting.hour >= 18 || greeting.hour < 5;
        const words = data.chore==='mill-grain' ? '磨豆人　「晚点来，给你留碗热浆！」'
          : data.chore==='feed-horses' ? '马夫　「来瞧马呀？走这边，蹄下泥深。」'
          : data.chore==='plant-rice' ? '插秧人　「嗳！别下水，鞋会湿！」'
          : data.chore==='inspect-rice' ? '巡田人　「你先走，我在这儿等一等。」'
          : data.chore==='serve-travellers' ? '茶博士　「走累了吧？亭子里有茶。」'
          : data.chore==='rest-on-bench' ? '行脚客　「过来坐坐！这儿还有空位。」'
          : data.chore==='brew-tea' ? '主人家　「上来喝盏茶吧！」'
          : data.chore ? '主人家　「进来歇会儿，门开着呢！」'
          : data.working ? (late ? '拣茶人　「炉上还有热茶，进来暖暖手。」' : '拣茶人　「来啦！这边坐，避避日头。」')
          : data.carrying ? '挑夫　「得空再叙，船还在等我哩！」'
          : late ? '乡人　「天晚了，慢些走。」' : '乡人　「客官好！也来赶集呀？」';
        greeting.notify(words);
        greeting.notify = null;
      }
    }
    if (!data.working || data.chore) {
      data.restTime = (data.restTime ?? 0) + dt;
      const turn = Math.atan2(hero.x-p.x,hero.z-p.z) - data.heading;
      if(data.seat) {
        const look=Math.max(-1.24,Math.min(1.24,Math.atan2(Math.sin(turn),Math.cos(turn))));
        data.seat.turn+=(look-data.seat.turn)*(1-Math.exp(-6*dt));
      }else data.heading += Math.atan2(Math.sin(turn),Math.cos(turn)) * (1-Math.exp(-6*dt));
    }
  }

  return {talk, answerWave, update, isTalking: actor => actor===listener,
    waveTime: actor => actor === listener && greeting ? greeting.time : null};
}
