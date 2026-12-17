// Sizes are in world metres. Restrain the eaves on the glazed tower and
// leave more space for the wider, recessed brick panels of Tianqing.
export const kaibao=Object.freeze({
  id:'kaibao',x:620,z:-1040,sides:8,count:13,radius:7.182,first:7.883,storey:6.385,
  topRadius:.507,reach:1.413,firstDoor:2.73,spire:7.216,apron:15.74,lift:1.958,
  stairW:6.17,steps:12,run:4.298,viewing:3.45,
  arch:0x835936,post:0x57301e,tile:0x433532,glaze:0x5e4939,beam:0x5a3d2d,bronze:0x8c7950,
});
export const tianqing=Object.freeze({
  id:'tianqing',x:645,z:1310,sides:6,count:9,radius:9.608,first:8.657,storey:7.339,
  topRadius:.612,reach:2.004,firstDoor:3.262,spire:8.101,apron:14.154,lift:1.167,
  stairW:5.399,steps:7,run:2.524,viewing:8.181,
  arch:0x98836b,post:0x736352,tile:0x39494a,glaze:0x49645e,beam:0x5e5041,bronze:0xa38550,
});

export function pagodaLayout(p){
  const angle=2*Math.PI/p.sides,half=Math.tan(angle*.5);
  const tiers=[];
  let y=0;
  for(let i=0;i<p.count;i++){
    const f=i/(p.count-1),last=i===p.count-1;
    const k=1-f*(1-p.topRadius)*(.84+.16*f);
    const radius=p.radius*k;
    const h=i===0?p.first:p.storey*(1-.286*f);
    const unit=h/p.first;
    const eave=h*(last?.614:i===0?.848:.839);
    const reach=p.reach*(.455+.545*k);
    const pitch=h-eave;
    const bracketH=(.723*unit+.504)*(p.sides===8?1:1.113);
    const openingH=eave-bracketH-.771*unit;
    const doorway=i===0?p.firstDoor:Math.min(half*radius*.73,1.548*unit+.264,openingH*.723);
    const spring=i===0?(p.sides===8?2.984:3.16):openingH-.5*doorway;
    tiers.push({i,y,radius,h,halfWidth:half*radius,unit,eave,reach,pitch,doorway,spring,bracketH,last});
    y+=h;
  }
  for(const level of tiers)level.innerRadius=tiers[level.i+1]?.radius??.22;
  return {tiers,angle,half,height:y,top:y+p.spire};
}

// Radii are measured perpendicular to each face. Every corner lies on
// the same ray from the centre, including the swept-up eave tips.
export function tilePoint(level,t,u){
  const {radius,reach,halfWidth,pitch,last}=level;
  const inner=level.innerRadius??(last?.22:radius*.883);
  const d=inner+(radius+reach-inner)*t;
  const y=pitch*(1-t)**1.388+(.163+.143*reach)*t**3.15*Math.abs(u)**4.37;
  return [u*halfWidth*d/radius,y,d];
}
