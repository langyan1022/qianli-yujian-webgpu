// Regenerate the six original, fully articulated city coaches in their
// riding coordinates. Run from the game root with sharp available to Node.
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {coachCabins,coachSeat,wheelTracks} from '../src/world/coach-dimensions.js';
import {bakeCoachSurfaces} from './coach-materials.mjs';
import {joinery,saveCoach,pt,metal,wood,paint,flax,damask} from './coach-joinery.mjs';
const dir=process.argv[2]??'public/assets/carriages';
const {sin,cos,PI,abs}=Math;
const sides=[-1,1];
// Style, role, title, wheel radius, axle Z, half body width,
// rear override, front pillar, eave, frame, embroidered canopy.
const variants=[
 ['wood-cabin','merchant','北宋木构卷棚厢车',.6214,.029,.65,null,.75,2.016,wood(0xa06a41),0x617467],
 ['noble-pavilion','noble','北宋青漆鎏金锦盖敞轩车',.6555,-.0174,.676,null,.577,2.237,paint(0x2f625e),0x55867c],
 ['lacquer-noble','noble','北宋黑漆鎏金紫帷油壁车',.6423,-.238,.658,null,.49,2.01,paint(0x342528),0x65375a],
 ['vermilion-canopy','official','北宋朱漆攒尖亭顶敞车',.7,-.28,.657,null,.388,2.236,paint(0xae4122),0x932a1b],
 ['freight-cart','freight','北宋双轮木栏商运大车',.6562,-.3665,.71,-1.46,.545,1.47,wood(0xad7645),0x715134],
 ['folk-covered','folk','北宋市井简朴卷棚双轮车',.5474,.055,.591,-.981,.792,1.89,wood(0x8f603e),0xab9466],
];
const brass=metal(0xeab66c),bronze=metal(0xb67e40),band=metal(0x665545),rope=flax(0xcda874);
const walnut=wood(0x76452b),oak=wood(0xb68550),umber=wood(0x563725);
const red=paint(0x882f20),hem=flax(0xd1a663);
const spec={version:2,description:'千里江山 · 木作车马。局部 +Z 为车前。_WHEEL 标记完整转动部件。',carriages:{}};
await mkdir(dir,{recursive:true});
if(!process.argv.includes('--mesh-only'))await bakeCoachSurfaces(dir);

for(const [style,role,label,r,axle,w,customRear,front,eave,base,dye] of variants){
  const id='carriage-'+style,mesh=joinery();
  const track=wheelTracks[id],rear=customRear??coachCabins[id][0];
  const {beam,bar,lathe,wheel,knob,pipe,fabric}=mesh;
  const [deck,seat,sx,sy]=coachSeat(id);
  const freight=role==='freight',folk=role==='folk',open=role==='official'||style==='noble-pavilion';
  const rich=role==='noble'||role==='official';
  const woodwork=rich?base:walnut,hardware=rich?brass:band;
  const roof=folk?flax(0xd6bd92):damask(dye),panels=rich?base:oak;
  const span=front-rear,mid=(front+rear)/2;
  const end=seat+.093,length=end-rear,centre=(end+rear)/2;
  const sideBeam=(s,height,z0,z1,width=.067,thick=.063,mat=base)=>
    bar(mat,width,thick,z1-z0,s*w,height,(z0+z1)/2);
  const crossbar=(y,z,size=.081,mat=base)=>bar(mat,2*w+.122,size,size,0,y,z);
  const peg=(s,y,z,x=w+.047)=>knob(hardware,s*x,y,z,.013,.02,.02,6);

  // Continuous axle with two separated hubs, spokes, segmented felloes,
  // an iron tyre and a metal pin. Only the outboard parts turn.
  lathe(band,0,r,axle,[[.064,-track],[.085,-track+.173],[.085,track-.173],[.064,track]],1,12);
  for(const s of sides){
    wheel(s,track,r,axle,r,rich);
    bar(umber,.138,deck-r-.041,.196,s*(w-.102),(deck+r-.041)*.5,axle);
    bar(band,.149,.047,.218,s*(w-.102),r-.036,axle);
    const rx=s*(w-.094);
    bar(walnut,.12,.122,length+.19,rx,deck-.133,centre);
    for(const q of [rear,axle,front])bar(hardware,.126,.125,.068,rx,deck-.134,q,0);
    // Shafts flare around the footboard. The leather wraps mark the
    // real harness attachment positions used by driving-lines.js.
    const shaft=(z)=>pt(s*sx,sy+(deck-.129-sy)*(2.221-z)/2.221,z);
    beam(base,shaft(-.41),shaft(2.348),.103,.101,.009,null,.79);
    for(const z of [1.03,1.708,2.161,2.235,2.315]){
      beam(z<2.18?umber:hardware,shaft(z-.034),shaft(z+.034),.106,.105,.008);
    }
    if(rich)bar(brass,.018,.019,length+.05,s*(w+.023),deck-.038,centre,0);
  }
  for(const z of [rear,front,axle,end-.023])crossbar(deck-.111,z,.096,woodwork);
  for(let j=0;j<10;j++){
    const x=(j-4.5)*w*.2;
    bar(oak,w*.2-.003,.067,length,x,deck-.0335,centre);
  }
  for(const s of sides)sideBeam(s,deck-.045,rear-.054,end+.041,.078,.11);
  crossbar(deck-.045,rear,.088);
  crossbar(deck-.05,end,.084);

  function tassel(x,y,z,len,c=red){
    const at=h=>y-len*h;
    pipe(umber,[pt(x,y,z),pt(x+.004,at(.27),z),pt(x,at(.47),z)],.005,4);
    knob(brass,x,at(.49),z,.023,.031,.023,6);
    lathe(c,x,y,z,[[.001,-len],[.037,-len*.98],[.031,-len*.82],[.012,-len*.55]],0,8);
    lathe(bronze,x,y,z,[[.02,-len*.671],[.02,-len*.602]],0,8);
  }
  function cab(){
    for(const s of sides){
      for(const z of [rear,front]){
        const pole=(y)=>pt(s*w,y,z);
        beam(base,pole(deck-.021),pole(eave+.012),.092,.098,.008,null,.839);
        for(const y of [deck+.064,deck+.42,eave-.064]){
          bar(hardware,.103,.052,.102,s*w,y,z);
          if(rich)bar(brass,.094,.009,.094,s*w,y+.043,z,0);
        }
        beam(woodwork,pole(eave-.248),pt(s*(w-.209),eave-.028,z),.047,.044);
        const dz=z===rear?1:-1;
        beam(woodwork,pole(eave-.248),pt(s*w,eave-.028,z+dz*.211),.047,.044);
      }
      sideBeam(s,deck+.44,rear-.057,front+.056,.09,.077);
      sideBeam(s,eave,rear-.118,front+.119,.086,.096);
      if(rich) {
        sideBeam(s,eave-.033,rear-.111,front+.113,.092,.012,brass);
        sideBeam(s,deck+.428,rear-.061,front+.06,.095,.011,brass);
      }
      const n=folk?3:4;
      for(let j=0;j<n;j++){
        const z=rear+(j+.5)*span/n;
        if(!folk) {
          bar(panels,.042,.345,span/n-.014,s*w,deck+.217,z);
          for(const f of [-1,1]){
            bar(woodwork,.022,.027,span/n-.066,s*(w+.022),deck+.22+f*.132,z,.003);
          }
          if(rich) {
            const points=[[-.083,0],[0,.142],[.083,0],[0,-.142]];
            for(let k=0;k<4;k++){
              const p=j=>pt(s*(w+.024),deck+.222+points[j][0],z+points[j][1]);
              beam(bronze,p(k),p((k+1)%4),.012,.01,0);
            }
            peg(s,deck+.222,z,w+.034);
          }
        }else{
          for(let v=0;v<3;v++)bar(base,.04,.109,span/n-.013,s*w,deck+.077+v*.12,z);
        }
        const t=z+span*.5/n;
        bar(woodwork,.074,.4,.041,s*w,deck+.208,t);
        peg(s,deck+.44,t);
      }
      if(open){
        // Spaced railing and two projecting grips on the front posts.
        sideBeam(s,deck+.606,rear,front,.053,.046);
        for(let j=0;j<10;j++){
          bar(woodwork,.024,.164,.028,s*w,deck+.519,rear+(j+.5)*span/10,.002);
        }
        pipe(brass,[pt(s*w,deck+.72,front),pt(s*w,deck+.698,front+.087),
          pt(s*w,deck+.524,front+.092),pt(s*w,deck+.494,front)],.016,10);
      }
    }
    for(const z of [rear,front])crossbar(eave,z,.092);
    for(let j=0;j<(open?4:10);j++)
      bar(panels,2*w,.109,.045,0,deck+.061+j*.11,rear);
    crossbar(deck+.445,rear,.061);
    // Sitting board at the back, with woven cushion and bolster.
    if(!freight&&!folk) {
      bar(walnut,2*w-.058,.168,.463,0,deck+.087,rear+.304,.017);
      bar(flax(0x8a4431),2*w-.11,.057,.447,0,deck+.196,rear+.305,.014);
      lathe(flax(0xb6844a),0,deck+.31,rear+.134,
        [[.001,-w+.123],[.081,-w+.092],[.093,0],[.081,w-.092],[.001,w-.123]],1,14);
    }
  }

  function lattice(){
    const baseY=deck+.467,dy=eave-baseY-.052;
    const paper=flax(0xe6d1ad);
    for(const s of sides){
      const point=(y,z)=>pt(s*(w+.021),baseY+y*dy,z);
      const n=3;
      for(let j=0;j<n;j++){
        const z=rear+j*span/n+.034,width=span/n-.066;
        bar(woodwork,.067,dy+.04,.052,s*w,eave-.041-dy*.5,z-.021);
        if(j===1||rich){
          fabric(flax(rich?0x5c3b52:0x5e7066),(u,v)=>pt(s*(w-.02+.021*sin(u*32)),
            baseY+dy*(1-v*.66)+.022*sin(u*PI),z+width*u),15,3,s===-1);
        }else bar(paper,.014,dy,width,s*(w-.015),baseY+dy*.5,z+width*.5,0);
        for(let k=0;k<=4;k++) {
          const t=z+width*k/4;
          beam(woodwork,point(0,t),point(1,t),.021,.016,0);
        }
        for(const p of [.23,.8]){
          beam(woodwork,point(p,z),point(p,z+width),.021,.023,0);
        }
        for(const h of [.114,.893])for(let k=0;k<4;k++){
          const t=z+(k+.5)*width/4;
          beam(woodwork,point(h-.102,t),point(h,t+width*.125),.013,.013,0);
          beam(woodwork,point(h,t-width*.125),point(h-.102,t),.013,.013,0);
        }
      }
    }
  }

  function curtains(){
    const width=w*(folk?.43:.565),top=eave-.044;
    for(const s of sides){
      const fold=(u,v)=>pt(s*(w-.025-width*u*(1-.806*sin(PI*v*.786))+.024*sin(PI*v)),
        top-v*(top-deck-.064-.066*u),front+.024*cos(31*u+v*.9)+.062*sin(PI*v));
      fabric(roof,fold,24,11,s>0);
      const selvedge=Array.from({length:10},(_,i)=>fold(1,i/9));
      pipe(hem,selvedge,.009,16,5);
      for(const v of [.635,.652])
        pipe(bronze,[fold(0,v),fold(.5,v).add(pt(0,0,.043)),fold(1,v)],.013,8);
      const tie=fold(.49,.644);
      tassel(tie.x,tie.y,tie.z+.043,.21,hem);
    }
  }
  function vault(){
    const a=folk?.514:.319,h=folk?eave+.012:eave+.055;
    const edge=w+.092,drop=folk?.036:.086;
    const cover=(u,v)=>{
      const angle=PI*(u-.5);
      const spanZ=span+.341;
      const ripple=.012*sin(49*v+u*1.7)*(folk?1:.43);
      return pt(edge*sin(angle),h+(a+ripple)*cos(angle)-.026*sin(v*PI),
        mid+(v-.5)*spanZ);
    };
    fabric(roof,cover,24,19,true);
    for(const side of sides){
      const x=side*edge,dy=h-deck-.426;
      if(folk){
        fabric(flax(0xbba583),(u,v)=>pt(side*(edge-.003+.023*sin(u*62)*sin(PI*v)),
          h-v*dy,mid+(span+.09)*(u-.5)),41,4,side<0);
      } else {
        bar(base,.076,.123,span+.38,x,h-.024,mid);
        bar(hardware,.083,.014,span+.381,x,h-.069,mid);
      }
      const z=side>0?front:rear;
      const cap=(u,v)=>pt(edge*(2*u-1),h-drop+v*(drop+a*Math.sqrt(Math.max(0,1-(2*u-1)**2))),z);
      fabric(folk?flax(0xb7945a):panels,cap,24,3,side<0);
    }
    for(let j=0;j<=6;j++){
      const t=j/6,edgeBand=j===0||j===6;
      pipe(edgeBand?woodwork:folk?rope:base,Array.from({length:13},(_,i)=>cover(i/12,t)),
        edgeBand?.032:.014,22,6);
      if(folk){
        for(const s of sides){
          const z=mid+(t-.5)*(span+.341);
          pipe(rope,[pt(s*edge,h,z),pt(s*(edge+.019),h-.225,z),pt(s*(w+.036),deck+.345,z)],.012,6);
        }
      }
    }
    if(!folk){
      for(const s of sides)tassel(s*edge,h,front+.144,.295,red);
    }
  }

  function canopy(){
    const peaked=role==='official';
    const x=w+.223,z=span*.5+.235,apex=peaked?.588:.319;
    const crown=peaked?.085:.572;
    function at(i,u,v) {
      const a=1-(1-crown)*v;
      const f=2*u-1;
      const y=eave+.094+apex*(v*.58+v*v*.42)+.127*f**4*(1-v)**2;
      return pt((i%2?1:f)*x*a*(i>=2?-1:1),y,mid+(i%2?-f:1)*z*a*(i>=2?-1:1));
    }
    for(let i=0;i<4;i++){
      fabric(roof,(u,v)=>at(i,u,v),16,7);
      const rim=(u,v)=>{
        const p=at(i,u,0);
        const ripple=.014*sin(u*122+v);
        const l=v*(.158+.062*abs(sin(PI*u*6)));
        return p.add(pt((i%2?ripple:0)*(i>1?-1:1),-l,(i%2?0:ripple)*(i>1?-1:1)));
      };
      fabric(roof,rim,60,3,true);
      for(const v of [0,.955]){
        pipe(v?hem:brass,Array.from({length:37},(_,j)=>rim(j/36,v)),v?.009:.015,48,5);
      }
      const corner=at(i,0,0);
      pipe(brass,Array.from({length:7},(_,j)=>at(i,0,j/6)),.017,13);
      for(let j=0;j<6;j++){
        const p=rim((j+.5)/6,1);
        tassel(p.x,p.y,p.z,.092,hem);
      }
      knob(brass,corner.x,corner.y,corner.z,.037);
      tassel(corner.x,corner.y,corner.z,.403,red);
    }
    const y=eave+.094+apex;
    const lid=(u,v)=>pt(x*crown*(2*u-1),y+.035*sin(u*PI)*sin(v*PI),mid+z*crown*(2*v-1));
    fabric(roof,lid,8,8,true);
    lathe(brass,0,y,mid,[[.112,0],[.144,.02],[.087,.059],[.053,.087],[.082,.124],[.056,.169],[.002,.259]],0,14);
    for(let j=0;j<8;j++){
      const t=j*PI*.25;
      knob(bronze,.063*sin(t),y+.069,mid+.063*cos(t),.034,.047,.034,6);
    }
  }
  function load(){
    for(const s of sides){
      for(const y of [.175,.416]){
        sideBeam(s,deck+y,rear-.091,front+.154,.061,.095);
        crossbar(deck+y,rear,.076);
      }
      for(let j=0;j<=5;j++){
        const z=rear+span*j/5;
        bar(walnut,.078,.636,.079,s*w,deck+.202,z);
        bar(band,.086,.051,.086,s*w,deck+.493,z);
        peg(s,deck+.418,z);
      }
    }
    function basket(x,y,z,r,h) {
      // Bound willow with a slight flare and a lapped lid.
      lathe(flax(0xd3a366),x,y,z,[[r*.78,0],[r*.965,h*.81],[r,h],[r*.92,h+.027],[.003,h+.036]],0,19);
      for(let i=0;i<15;i++) {
        const a=i*PI*2/15;
        const side=(d,v)=>pt(x+r*d*cos(a),y+h*v,z+r*d*sin(a));
        beam(walnut,side(.783,0),side(1,1),.013,.012,0);
      }
      for(const v of [.08,.35,.73,.976]){
        const d=r*(.82+.2*v);
        lathe(rope,x,y+h*v,z,[[d-.015,-.016],[d,-.009],[d,.009],[d-.015,.016]],0,18);
      }
      pipe(walnut,[pt(x-r,y+h,z),pt(x,y+h+.046,z),pt(x+r,y+h,z)],.016,8);
    }
    for(const s of sides){
      for(let j=0;j<2;j++) {
        const z=rear+.353+j*.592,x=s*.306;
        const h=.569+.136*mesh.rnd(),y=deck+h;
        const sack=flax(j===(s>0?1:0)?0xbb9560:0xd1b980);
        const body=(u,v)=>{
          const angle=u*2*PI,girth=Math.pow(Math.max(.0001,sin(v*PI)),.21)*(1+.043*sin(angle*4+v*6));
          return pt(x+.314*cos(angle)*girth+.052*v,deck+h*v,z+.284*sin(angle)*girth);
        };
        fabric(sack,body,24,13,true);
        knob(sack,x+.056,y,z,.082,.062,.07);
        pipe(rope,[pt(x-.031,y-.026,z),pt(x+.043,y-.022,z+.064),pt(x+.111,y-.026,z)],.013,7);
      }
      basket(s*.314,deck,front-.266,.269,s>0?.536:.667);
    }
    for(const s of sides){
      const z=rear+.655+s*.277;
      pipe(rope,[pt(-w,deck+.105,z),pt(-w-.042,deck+.45,z),pt(-.513,deck+.66,z),
        pt(0,deck+.689,z),pt(.5,deck+.663,z),pt(w+.044,deck+.433,z),pt(w,deck+.039,z)],.019,28);
    }
  }

  if(freight)load();
  else {
    cab();
    if(open)canopy();
    else{
      if(!folk)lattice();
      curtains();
      vault();
    }
  }
  const info=await saveCoach(mesh,id,join(dir,id+'.glb'));
  console.log(id,info.tris,'triangles',info.sizeKB,'KiB');
  spec.carriages[id]={url:'./assets/carriages/'+id+'.glb',label,role,...info,
    hasTintZone:!freight,wheelCenterY:r,wheelCenterZ:axle,wheelRadius:r,
    wheelMinX:Math.round((track-.138)*10000)/10000,horseOffsetZ:2.19,shaftFrontZ:2.35};
}
await writeFile(join(dir,'manifest.json'),JSON.stringify(spec,null,2)+'\n','utf8');
