// Keep the film's baked cavity shading, lacquer, paper and wet stone. Parts go
// into the original material buffers before the lantern and reflection bakes.
export function frame(k, tag, x, y, z, yaw=0) {
  const {S,K,M4,withM,paint,box,tb,sb,lathe,addArchOBB,addArchCyl}=k;
  S.M=M4(x,y,z,0,yaw);
  S.m=M4();
  S.mI=true;
  S.tag=tag;
  S.gy=0;
  S.ao=null;
  const at=(a,b,c,turn,fn)=>withM(M4(a,b,c,0,turn),fn);
  const plank=(colour,a,b,c,w,h,d,kind=K.BARE)=>{
    paint(colour,kind);
    box(tb,w,h,d,a,b,c);
  };
  const stone=(colour,a,b,c,w,h,d,kind=K.ASH)=>{
    paint(colour,kind,{tri:1});
    box(sb,w,h,d,a,b,c);
  };
  function tie(colour,start,end,h,d,kind=K.BARE){
    const [a,b,c]=start,[u,v,w]=end;
    const dx=u-a,dy=v-b,dz=w-c,len=Math.hypot(dx,dy,dz);
    withM(M4((a+u)*.5,(b+v)*.5,(c+w)*.5,0,Math.atan2(-dz,dx),Math.asin(dy/len)),
      ()=>plank(colour,0,0,0,len+.014,h,d,kind));
  }
  const solid=(a,b,c,w,h,d)=>addArchOBB(x,y,z,yaw,a,b,c,w*.5,h*.5,d*.5);
  const post=(a,c,start,end,r)=>addArchCyl(x,y,z,yaw,a,c,start,end,r);
  const cylinder=(colour,a,b,c,r,h,kind=K.BARE,segs=10)=>{
    paint(colour,kind);
    lathe(tb,[[r,0],[r,h]],a,b,c,{seg:segs,capT:true,capB:true});
  };
  function reserve(r,min,max,dx=0,dz=0,crown=0) {
    k.keep.push({x:x+dx,z:z+dz,r,y0:y+min,y1:y+max,crown});
  }
  return {...k,at,plank,stone,tie,solid,post,cylinder,reserve};
}

// Keep the original scatter and its deterministic colour stream. Where low
// boughs overhang a flight path, scale the entire instance before both the
// draw and collision batches are built. Trees perched overhead stay intact.
export function fitCrown(tree, variant, clearings) {
  const {p}=tree;
  let scale=tree.s||1;
  const reach=variant.Rc+Math.hypot(variant.cc.x,variant.cc.z);
  if(!(reach>0))return;
  for(const zone of clearings){
    if(!zone.crown || p.y>=zone.y1 || p.y+variant.H*scale<zone.y0)continue;
    const room=Math.hypot(p.x-zone.x,p.z-zone.z)-zone.crown;
    scale=Math.min(scale,Math.max(.21,room/reach));
  }
  tree.s=scale;
}

// A pierced frieze above the passage, stepped dougong, hip roof and
// projecting eaves. Colliders leave a usable opening beneath each beam.
export function canopy(f,w,d,base,height,overhang,rise,options={}) {
  const {K,RED2,GRN,BLU,GOLD,S,at,plank,tie,solid,post,column,beam,brackets,brace,roof,lantern}=f;
  const {radius=.165,hang=true,lights=1}=options;
  const eave=base+height,half=w/2,depth=d/2,by=eave+.95;
  S.ao=f.mkAO([{cx:0,a:half+overhang,b:depth+overhang,y:by,y0:base-.6}],[]);
  S.gy=base;
  for(const i of [-1,1])for(const j of [-1,1]){
    column(i*half,j*depth,base,height,radius);
    post(i*half,j*depth,base,eave,radius+.056);
    if(hang)lantern(i*(half+.49),by-.28,j*(depth+.48),lights,1.13);
  }
  for(let n=0;n<4;n++)at(0,0,0,n*Math.PI/2,()=>{
    const len=n%2?d:w,t=n%2?half:depth;
    at(0,eave-.215,t,0,()=>beam(len,.36,.245));
    at(0,eave,t,0,()=>brackets(len,2,1));
    for(const sign of [-1,1]){
      at(sign*(len/2-radius*.62),eave-.67,t,0,()=>brace(.69,.379,.08,-sign));
    }
    plank(GRN,0,eave-.634,t,len,.067,.092,K.POLY);
    const count=Math.max(3,Math.round((len-.44)/.48)), dx=(len-.44)/count;
    for(let i=0;i<count;i++){
      const a=(i-count*.5)*dx,b=a+dx*.5,c=a+dx;
      tie(RED2,[a,eave-.438,t],[b,eave-.61,t],.045,.052,K.LAC);
      tie(RED2,[b,eave-.61,t],[c,eave-.438,t],.045,.052,K.LAC);
      plank(GOLD,b,eave-.52,t,.04,.146,.055,K.GILT);
    }
    plank(BLU,0,eave-.407,t,len,.042,.124,K.POLY);
  });
  roof(w+overhang*2,d+overhang*2,rise,by,{lift:options.lift??.74,ov:overhang,rl:options.ridge??0});
  solid(0,eave+.25,0,w+overhang*2,1.86,d+overhang*2);
  solid(0,by+rise*.38,0,w+.48,rise*.92,d+.48);
  solid(0,by+rise-.247,0,Math.max(.9,(options.ridge||0)*2+.44),1.3,1.1);
  S.ao=null;
}

export function piercedRail(f,span,h=.89,spacing=1.44) {
  const {plank,tie,lathe,paint,tb,RED2,RED,K,GRN,BRZ}=f;
  const n=Math.max(1,Math.round(span/spacing)),dx=span/n;
  for(let i=0;i<=n;i++){
    const x=dx*i-span*.5;
    plank(RED2,x,h*.51,0,.126,h*1.04,.126,K.LAC);
    plank(GRN,x,h+.026,0,.151,.058,.151,K.POLY);
    paint(BRZ,K.BRZ);
    lathe(tb,[[.08,0],[.079,.039],[.057,.051],[.062,.092],[.01,.16]],x,h+.053,0,{seg:8,capT:1});
    if(i===n)continue;
    for(const q of [.16,.78,1])plank(q===1?RED2:RED,x+dx/2,h*q,0,dx,.074,q===1?.148:.078,K.LAC);
    for(let j=0;j<2;j++){
      const a=x+.06+(dx-.12)*j/2,b=a+(dx-.12)/4,c=2*b-a;
      for(const s of [-1,1]){
        tie(RED2,[a,h*.46,0],[b,h*(.46+s*.30),0],.039,.049,K.LAC);
        tie(RED2,[b,h*(.46+s*.30),0],[c,h*.46,0],.039,.049,K.LAC);
      }
    }
  }
}
