// 《万象声境》Spectrum / projects/dragon-phoenix/src/loong.js 的原始雕塑截面、随机种子和关节权重。
// 按每条轴线的椭圆截面直接采样，无需创建遮挡网格或路径纹理。
import * as THREE from 'three/webgpu';

const M = {
  scales: 0xf49f45, gold: 0xffc451, ivory: 0xffebb2, inside: 0xb65527,
  eye: 0xfffaac, black: 0x9f421c, hair: 0xffac3d, tongue: 0xf08d40,
  fire: 0xffde76, copper: 0xe48228,
};
function randomSequence(state){
  return ()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296);
}

// 沿中线插值截面，宽和厚各自独立。
function sample(path,t){
  const p=t*(path.length-1);
  const i=Math.min(path.length-2,Math.floor(p)),f=p-i;
  const a=path[Math.max(0,i-1)],b=path[i],c=path[i+1],d=path[Math.min(path.length-1,i+2)];
  return b.map((v,k)=>v+.5*f*((c[k]-a[k])+f*((2*a[k]-5*v+4*c[k]-d[k])+f*(3*(v-c[k])+d[k]-a[k]))));
}

function sculpture(seed) {
  const random = randomSequence(seed), draw = randomSequence(seed+8311);
  // 金砂位置、两节骨骼的混合权、发梢权重、颜色，以及尺寸、相位和眼侧。
  // 瞳仁和眼中反光最后绘制，避免鬃毛穿过眼睛。不同材质仍在同一批里。
  const layers = Array.from({length:5}, () => []);
  const p = new THREE.Vector3(), dir = p.clone(), side = p.clone();
  function tube(input, kind, options = {}) {
    const { bone = 0, axis = [0,1,0], shape } = options;
    const path = input.map(([x,y,z,a,b=a]) => [x,y,z,a,b]);
    const tag = random(), basis = new THREE.Vector3(...axis).normalize();
    const whisker = typeof bone === 'function', hair = kind === M.hair;
    const dark = kind === M.black || kind === M.inside;
    const eye = options.eye || 0;
    const layer = layers[eye ? (kind === M.inside ? 2 : kind === M.eye ? 3 : 4) : 0];
    const tint = new THREE.Color(eye && dark ? (kind === M.inside ? 0x753111 : 0x4a1905) : kind);
    const trace = options.trace ?? (whisker ? [0] : []);
    const steps = options.steps ?? Math.max(7,(path.length-1)*4);
    const center = Array.from({length:steps+1}, (_,j) => sample(path,j/steps));
    for (let j = 0; j < steps; j++) {
      const a = center[j], b = center[j+1];
      dir.set(b[0]-a[0],b[1]-a[1],b[2]-a[2]);
      const distance = dir.length();
      if (distance < 1e-7) continue;
      dir.divideScalar(distance);
      if (Math.abs(basis.dot(dir)) > .999) basis.set(0,0,1);
      if (Math.abs(basis.dot(dir)) > .999) basis.set(1,0,0);
      side.crossVectors(dir,basis).normalize();
      basis.crossVectors(side,dir).normalize();
      // 面积决定采样密度，细须、眼缘、牙尖有额外的保底采样。
      const radius = .25*(a[3]+a[4]+b[3]+b[4]);
      const density = eye ? 218+radius*1650 : whisker ? 35 :
        hair ? 12+radius*172 : 22+radius*416;
      const count = Math.max(1,Math.floor(distance*density+draw()));
      for (let k=0; k<count; k++) {
        const f = (k+draw())/count, t = (j+f)/steps;
        const angle = Math.PI*2*((k*.618033989+draw()*.17+tag+j*.381966)%1);
        const r = (shape ? shape(t,angle) : 1)*(.94+.13*draw());
        const w = a[3]+(b[3]-a[3])*f, h = a[4]+(b[4]-a[4])*f;
        p.set(a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f,a[2]+(b[2]-a[2])*f)
          .addScaledVector(basis,w*Math.cos(angle)*r).addScaledVector(side,h*Math.sin(angle)*r);
        const skin = whisker ? bone(t) : [bone,bone,0];
        const seed = draw();
        const light = eye || dark ? 1 : .73+.48*seed;
        const hot = eye || dark ? 0 : Math.max(0,(seed-.62)*2.5);
        const size = (eye ? .060 : whisker ? .057 : hair ? .056 : .073)*(.74+.58*draw());
        const alpha = eye ? 1.45 : dark ? .74 : hair ? .82 : whisker ? 1.05 : .96;
        layer.push(p.x,p.y,p.z,skin[0],skin[1],skin[2],hair?t*t:0,
          tint.r*light+.31*hot,tint.g*light+.39*hot,tint.b*light+.24*hot,alpha,
          size,tag*11-t*6,seed*86,eye);
      }
      // 将一部分面内随机金砂改作等弧长点列。鼻梁、唇缘、角、五趾各有自己的线，
      // 须尾沿用三关节的混合权重，让勾边随须转动。
      for (const edge of trace) {
        const n = Math.max(1,Math.ceil(distance*(options.strands ?? 72)));
        for (let k=0; k<n; k++) {
          const f = (k+.28*draw())/n, t = (j+f)/steps;
          const w = a[3]+(b[3]-a[3])*f;
          p.set(a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f,a[2]+(b[2]-a[2])*f)
            .addScaledVector(basis,w*edge+.006*(draw()-.5));
          const skin = whisker ? bone(t) : [bone,bone,0];
          const size = (options.pen ?? .095)*(.87+.25*draw())*(whisker || hair ? 1-.38*t : 1);
          const warmth = .5+.5*Math.sin(12*t+tag*20);
          layers[1].push(p.x,p.y,p.z,skin[0],skin[1],skin[2],hair?t*t:0,
            1.62, .86+.31*warmth, .26+.39*warmth, 2.6,
            size,tag*11-t*6,tag*61-t*13,options.sideSign ?? 0);
        }
      }
    }
  }

  function oval([x,y,z], [a,b,c], kind, options = {}) {
    const angle = options.angle || 0;
    const path = Array.from({length:13}, (_,i) => {
      const phi = i*Math.PI/12, d = -Math.cos(phi)*a;
      return [x+d*Math.cos(angle),y+d*Math.sin(angle),z,b*Math.sin(phi),c*Math.sin(phi)];
    });
    tube(path,kind,{steps:14,sides:18,...options});
  }

  function particles() {
    const count = layers.reduce((n,row) => n+row.length/15,0);
    const positions = new Float32Array(count*3), skin = new Float32Array(count*4);
    const tint = new Float32Array(count*4), fire = new Float32Array(count*4);
    let index = 0;
    for (const layer of layers) {
      for (let i=0; i<layer.length; i+=15,index++) {
        for (let k=0; k<3; k++) positions[index*3+k] = layer[i+k];
        for (let k=0; k<4; k++) {
          skin[index*4+k] = layer[i+3+k];
          tint[index*4+k] = layer[i+7+k];
          fire[index*4+k] = layer[i+11+k];
        }
      }
    }
    return {count,positions,skin,tint,fire};
  }
  return {tube,oval,random,particles};
}

export function sculptDragon(){
  const mesh=sculpture(87331);
  const {tube,oval,random}=mesh;
  const jaw={bone:1},chisel={sides:24};
  const face={sides:36,shape:(t,a)=>1-.046*Math.cos(4*a)+.025*Math.sin(5*a)*Math.sin(t*3.14)};
  // 头骨、吻部和颧弓。横截面在眉峰处最宽，鼻梁向前收窄。
  tube([[-.72,.03,0,.12,.14],[-.42,.02,0,.35,.36],[0,0,0,.424,.448],
    [.38,-.016,0,.461,.54],[.72,-.061,0,.43,.503],[1,-.058,0,.32,.373],
    [1.29,-.016,0,.202,.274],[1.54,-.019,0,.174,.27],[1.81,-.067,0,.208,.338],
    [1.964,-.086,0,.154,.269],[2.018,-.069,0,.037,.054]],M.scales,face);
  // 鼻镜正面与鼻翼连续，中央的浅沟一直延伸到上唇。
  tube([[1.786,-.089,0,.113,.192],[1.918,-.087,0,.204,.343],[2.019,-.083,0,.16,.314],
    [2.075,-.073,0,.111,.223],[2.096,-.07,0,.01,.025]],M.gold,
    {sides:36,axis:[0,1,0],trace:[-1,1],shape:(t,a)=>1-.098*Math.cos(4*a)});
  tube([[2.061,-.189,0,.007],[2.095,-.105,0,.011],[2.093,-.023,0,.01],[2.053,.066,0,.006]],M.copper,
    {axis:[0,0,1]});
  tube([[.49,.215,0,.136,.408],[.91,.187,0,.144,.35],[1.38,.103,0,.088,.294],
    [1.885,.109,0,.071,.257],[2,.068,0,.028,.134]],M.inside,chisel);
  tube([[.38,.206,0,.106,.25],[.79,.274,0,.169,.388],[1.16,.322,0,.097,.277],
    [1.59,.349,0,.087,.226],[1.862,.335,0,.089,.249],[1.967,.296,0,.016,.138]],M.gold,{...jaw,...chisel,trace:[1],pen:.112});
  tube([[.67,.19,0,.118,.32],[1.08,.24,0,.109,.247],[1.46,.278,0,.057,.221],
    [1.858,.278,0,.048,.177]],M.inside,{...jaw,...chisel});
  tube([[.996,.218,0,.068,.15],[1.364,.252,0,.061,.143],[1.61,.276,0,.035,.112],
    [1.794,.256,0,.023,.064],[1.865,.237,0,.004,.024]],M.tongue,jaw);
  tube([[.406,-.377,0,.142,.253],[.868,-.414,0,.103,.189],[1.19,-.261,0,.074,.15],
    [1.46,-.186,0,.061,.117],[1.79,-.211,0,.03,.04]],M.gold,{...chisel,trace:[-.9],pen:.11});
  for(let j=0;j<6;j++){
    const x=1.38-.17*j,h=.105+j*.047;
    tube([[x,-.19-.044*j,0,.093,.103],[x-.096,-.2-.048*j-h*.7,0,.052,.058],
      [x-.233,-.216-.05*j-h,0,.002]],j<2?M.gold:M.hair);
  }
  for(const sign of [-1,1]){
    const side=path=>path.map(([x,y,z,...r])=>[x,y,z*sign,...r]);
    const rod=(p,m=M.gold,opts={})=>tube(side(p),m,opts);
    const gem=(x,y,z,rx,ry,rz,m,angle=0,eye=0)=>oval([x,y,sign*z],[rx,ry,rz],m,{angle,eye:sign*eye});
    // 分杈龙角具有环状起伏。角根延伸进颅骨，两侧向外舒展。
    const horn={trace:[0],pen:.11,sides:14,steps:32,axis:[0,0,1],shape:(t,a)=>1+.05*Math.cos(11*a)+.062*Math.sin(106*t)};
    rod([[.51,-.275,.27,.144],[.36,-.55,.41,.117],[.072,-.775,.535,.083],
      [-.324,-.859,.68,.066],[-.635,-1.04,.85,.042],[-.854,-1.33,.87,.002]],M.gold,horn);
    rod([[.298,-.605,.444,.082],[.282,-.825,.483,.064],[.38,-1.08,.571,.028],[.348,-1.207,.61,.002]],M.gold,horn);
    rod([[-.182,-.828,.61,.068],[-.315,-1.072,.61,.052],[-.315,-1.29,.55,.019],[-.388,-1.404,.516,.002]],M.ivory,horn);
    rod([[-.321,-.879,.678,.063],[-.62,-.83,.803,.043],[-.993,-.909,.936,.003]],M.gold,horn);
    rod([[.432,-.256,.339,.069],[.12,-.379,.568,.119,.068],[-.214,-.541,.763,.105,.052],
      [-.42,-.76,.875,.003]],M.copper);
    rod([[.321,-.301,.41,.045],[.038,-.476,.652,.048],[-.31,-.631,.81,.001]],M.ivory);
    gem(.649,.071,.385,.404,.25,.192,M.scales,-.053);
    gem(1.028,-.165,.458,.137,.066,.043,M.inside,.32,1);
    gem(1.051,-.162,.486,.084,.041,.029,M.eye,.32,1);
    gem(1.075,-.154,.507,.014,.035,.018,M.black,.24,1);
    gem(1.09,-.174,.518,.009,.009,.009,M.ivory,0,1);
    rod([[1.292,-.119,.241,.015],[1.125,-.245,.372,.082],[.893,-.336,.489,.103],
      [.604,-.389,.541,.072],[.344,-.51,.592,.007]],M.gold,{sides:16,trace:[-.45, .7],pen:.114,sideSign:sign});
    rod([[1.158,-.228,.386,.022],[.87,-.408,.457,.047],[.637,-.54,.518,.033],
      [.374,-.596,.489,.003]],M.hair);
    rod([[1.183,-.107,.383,.017],[1.037,-.069,.482,.032],[.826,-.141,.525,.051],
      [.537,-.185,.586,.034],[.275,-.275,.731,.001]],M.gold,{trace:[0],sideSign:sign});
    rod([[1.276,-.061,.224,.057],[1.487,-.088,.222,.086],[1.722,-.126,.241,.118],
      [1.92,-.139,.201,.128],[2.02,-.113,.16,.051]],M.gold,{trace:[-.85],sideSign:sign});
    gem(1.963,-.181,.229,.136,.102,.12,M.gold,-.28);
    gem(2.023,-.217,.237,.091,.06,.081,M.copper,-.47);
    gem(2.048,-.229,.243,.065,.046,.068,M.black,-.59);
    rod([[1.681,-.073,.299,.018],[1.889,-.041,.339,.036],[2.037,-.028,.284,.026],
      [2.094,-.009,.124,.018],[2.063,.045,.006,.013]],M.gold,{trace:[0],sideSign:sign});
    rod([[.257,-.003,.474,.012],[.57,.13,.524,.071],[.85,.227,.44,.06],
      [1.098,.17,.329,.048],[1.447,.109,.268,.049],[1.767,.079,.308,.051],[1.96,.072,.2,.047],[2.032,.085,.0,.023]],M.gold,{trace:[.72],pen:.122,sideSign:sign});
    rod([[.75,.21,.347,.045],[1.058,.277,.316,.045],[1.389,.313,.231,.031],
      [1.72,.312,.229,.032],[1.896,.278,.202,.046],[1.947,.273,0,.023]],M.gold,{...jaw,trace:[0],pen:.108,sideSign:sign});
    for(let i=0;i<7;i++){
      const x=1.139+i*.116,y=.119-.009*i,z=.259-.029*Math.sin(i*.6),l=i===5?.249:.086+.042*random();
      rod([[x,y,z,.049],[x+.014,y+.5*l,z+.008,.029],[x-.059,y+l,z-.026,.002]],M.ivory,{sides:10,trace:[0],pen:.071});
      if(i%2===0)rod([[x+.04,.326,z*.85,.039],[x+.053,.239,z*.9,.025],[x+.044,.174,z,.003]],M.ivory,jaw);
    }
    // 龙须由吻部向两侧伸出，经过三个关节后向后飘动。
    const index=sign<0?6:9;
    const whisker=(t)=>{
      const f=t*3,i=Math.min(2,Math.floor(f));
      return [i===0?0:index+i-1,index+i,f-i];
    };
    rod([[1.711,.013,.244,.054],[1.923,.038,.462,.032],[1.736,-.007,.765,.02],
      [1.188,-.024,1.027,.015],[.65,.155,1.123,.013],[.056,.272,1.018,.012],
      [-.624,.146,1.22,.01],[-1.082,-.131,1.354,.006],[-1.649,-.034,1.271,.001]],M.fire,
      {bone:whisker,steps:46,sides:8,pen:.12,strands:95});
    for(let j=0;j<7;j++){
      const y=.119+j*.04;
      rod([[.867,y-.13,.386,.074],[.581,y,.563,.092],[.131,y-.128,.68+.041*j,.021],
        [-.27-.077*j,y-.1-.037*j,.754+.057*j,.001]],j%3?M.gold:M.hair,{trace:j===2?[0]:[],pen:.08});
    }
    for(let j=0;j<17;j++){
      const a=j/16,l=.45+.87*random(),p=.13*random(),w=.019+.044*random();
      rod([[1.84-.52*a,.356,.158*a,w],[1.691-.54*a,.58+.18*a,.24*a+p,w*1.18],
        [1.48-.45*a-.36*l,.62+.34*l,.29*a+p,w*.62],[1.359-.36*a-.6*l,.48+.51*l,.33*a+p,w*.4],
        [1.25-.56*a-l,.63+.52*l,.54*a+p,.001]],j%3?M.hair:M.gold,{...jaw,sides:6,trace:j%6===0?[0]:[],pen:.083,strands:56});
    }
  }
  // 整圈鬃毛从额头、颊部、颈背分层生长，轮廓随风和音乐起伏。
  for(let j=0;j<142;j++){
    const a=2.64*(2*random()-1),sn=Math.sin(a),cs=Math.cos(a);
    const x=.25+.46*random(),len=.95+1.44*random(),y=.097*random(),r=.6+.395*random();
    const w=(j<53?.068+.077*random():.011+.022*random());
    const path=Array.from({length:7},(_,i)=>{
      const t=i/6,f=.392+r*(1.12*t-.38*t*t)+.071*Math.sin(10*t+y*44);
      return [x-len*t,-cs*f-.19*t+.128*Math.sin(7*t+x*8)*t,sn*f+.146*t*Math.cos(8*t+x*13),
        w*[.46,1,.91,.58,.38,.16,.012][i],w*[.56,.89,.7,.51,.34,.143,.014][i]];
    });
    tube(path,j%7===0?M.copper:M.hair,{steps:15,sides:7,axis:[0,cs,-sn],trace:j%10===0?[0]:[],pen:.079,strands:52});
  }
  for(let i=0;i<4;i++)sculptClaw(mesh,2+i,i>1);
  return mesh.particles();
}

function sculptClaw({tube,oval},bone,hind){
  const opt={bone,sides:13};
  const elbow=hind?-.45:-.19;
  tube([[0,0,0,.256],[elbow,.31,.37,.3],[elbow-.152,.72,.67,.221],
    [.148,.852,.91,.179],[.628,.894,1.069,.155],[.924,1.045,1.216,.198]],M.scales,{...opt,trace:[-1,1],pen:.097});
  oval([.98,1.075,1.22],[.39,.204,.307],M.gold,{...opt,angle:.23});
  for(let j=0;j<5;j++){
    const f=j-2,z=1.29+.259*f,l=.89-.083*Math.abs(f);
    const y=1.11+.078*Math.abs(f);
    tube([[.857,1.094,1.25+.11*f,.136],[1.162,y,1.257+.164*f,.116],
      [.86+l*.81,y+.056,z,.086],[.93+l*.81,y+.18,z+.04*f,.059]],M.gold,{...opt,trace:[-.47],pen:.09});
    tube([[.89+l*.81,y+.09,z,.078],[.917+l*.81,y+.223,z+.04*f,.061],
      [.873+l*.81,y+.367,z+.05*f,.032],[.746+l*.81,y+.438,z+.033*f,.002]],M.ivory,{...opt,trace:[0],pen:.106});
  }
  for(let i=0;i<6;i++){
    const y=i*.119;
    tube([[.173,.368+y,.8,.101],[elbow-.228,.337+y,.851,.127],
      [elbow-.749,.254+y,.83+i*.062,.083],[elbow-1.306+.139*i,-.158+y,1.327,.002]],M.hair,opt);
  }
}
