import {courtRoute,courtRoster} from './court-procession.js';

const envoy=['courtOfficial','courtOfficial','palaceAttendant'];
const household=['palaceAttendant','courtOfficial','palaceAttendant','palaceAttendant'];
const clerks=['courtClerk','courtOfficial','courtClerk'];
const dyes=[0x3a6463,0x91442d,0x59526b,0x936044,0x3c454a,0x5b6a51];

// Measure both ends from the actual stair and the furnishings. The
// traffic controller interpolates the very same treads as the player.
export function bureauRounds(halls){
  const routes=[];
  function lane(id,roles,axis,south,north,radius,count,pace,eastWest=false,guide){
    const stations=guide??[[0,radius,south],[0,radius,north]];
    const road=courtRoute(id,axis,1,south,north,stations,count,pace,eastWest);
    road.roles=roles;
    routes.push(road);
    return road;
  }
  for(const {plan:p,paths} of halls){
    if(!p.room||p.label==='凝暉殿')continue;
    const v=p.d*.5-p.walk-.724;
    const quiet=p.room==='chamber';
    const books=p.room==='books'||p.room==='school';
    const reception=p.room==='audience'||p.room==='throne';
    const roles=books?clerks:reception||p.room==='office'?envoy:household;
    const radius=reception?1.17:.943;
    const north=p.z-v+(reception||quiet?7.362:5.839);
    const apron=paths.find(a=>a.side>0).end;
    const south=p.z+apron+(p.label==='景福殿'?5.194:p.label==='延和殿'?6.182:9.684);
    const road=lane(p.label,roles,p.x,south,north,radius,reception?7:quiet?3:5,books?1.128:.998);
    // A short pause for the document or the greeting at the inner turn.
    // Place the first file there and space followers round the rest.
    const run=south-north;
    const at=run+(road.poly.totalLen-2*run)*.25;
    road.watch={x:p.x,z:north-5.386,seconds:reception?2.861:quiet?3.204:1.733,at};
    road.assembly=(i,n)=>(at+i*road.poly.totalLen/n)%road.poly.totalLen;
  }
  for(const [x,z0,z1,n] of [[-314,-116,-354,9],[-196,-115,-357,10],
    [-83.21,-115,-359,10],[83.21,-115,-381,11],[204,-116,-371,9],
    [-314,84,-61,6],[-229,81,-60,6],[-196,63,-62,6],[204,85,-62,6]]){
    lane('corridor',x<-210?clerks:household,x,z0,z1,.841,n,1.131);
  }
  // Do not issue parallel patrol orders in the troop lane at z=-90.
  for(const [u,v] of [[-200,-34],[-13,199]]){
    const gate=v<0?-103:103;
    // Form two narrow files on either side of the guards in the arch,
    // then fan back out. Neither file runs through a guardhouse.
    for(const sign of [-1,1]){
      const office=sign>0;
      lane(office?'dispatch':'errand',office?envoy:household,-90,v,u,1,office?9:8,office?1.264:1.101,true,[
        [6.419*sign,1.024,v],[6.419*sign,1.024,gate+21],
        [2.396*sign,.513,gate+6.146],[2.396*sign,.513,gate-6.146],
        [6.419*sign,1.024,gate-21],[6.419*sign,1.024,u],
      ]);
    }
  }
  for(const [x,a,b] of [[-228,-191,-162],[-229,-190,58],[-229,-190,-18],
    [-230,-191,-310]]){
    lane('book-canal',clerks,b,a,x,.925,3,.952,true);
  }
  return routes;
}

export function palaceWorkers(halls,small){
  if(!halls?.length)return [];
  const crew=courtRoster(small,bureauRounds(halls));
  for(const [i,p] of crew.entries()){
    p.role=p.court.roles[i%p.court.roles.length];
    p.scale=(p.role==='courtOfficial'?1.346:1.287)+.042*Math.sin(i*1.877);
    p.phase=i*2.39996%(Math.PI*2);
    p.tint=dyes[i%dyes.length];
  }
  return crew;
}
