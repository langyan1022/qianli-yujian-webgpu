import * as THREE from 'three/webgpu';
import { ash,oak,gum,cedar,brass,signs,STONE,METAL,CLOTH } from './landmark-joinery.js';

function turned(profile,steps=10){
  return new THREE.LatheGeometry(profile.map(p=>new THREE.Vector2(...p)),steps);
}
const cup=turned([[.02,.002],[.026,.003],[.028,.014],[.046,.031],[.054,.061],
  [.046,.061],[.042,.038],[.035,.024],[.012,.013],[0,.012]]);
const jug=turned([[.076,0],[.089,.02],[.121,.084],[.106,.147],[.067,.182],
  [.07,.21],[.087,.223],[.078,.241],[.054,.238],[.06,.213]],14);
const ring=new THREE.TorusGeometry(.079,.013,5,12);
const bowl=turned([[.31,.003],[.355,.021],[.36,.094],[.431,.291],[.491,.361],
  [.497,.402],[.456,.412],[.448,.373],[.411,.282],[.312,.111],[0,.111]],16);
const stem=turned([[.129,.01],[.148,.036],[.146,.093],[.101,.123],[.116,.308],
  [.156,.348],[.151,.371],[.224,.393],[.226,.439],[.211,.456],[0,.456]],10);
const rock=new THREE.DodecahedronGeometry(1,0);
const clay=0x735044;

function teaSet(b,x,y,z){
  const green=0x89a98b;
  b.box(0x432519,x,y+.027,z,.642,.04,.422);
  b.box(0x907252,x,y+.048,z,.571,.028,.36);
  for(const s of signs){
    b.part(cup,s===1?green:0xc4ccb0,x+s*.168,y+.064,z+.072,1,1,1);
    b.part(cup,green,x+s*.231,y+.064,z-.102,.89,.88,.89);
  }
  b.part(jug,clay,x-.021,y+.062,z-.036,.931,1,.934);
  b.part(ring,clay,x-.136,y+.166,z-.036,.91,1,1);
  b.strut([x+.069,y+.154,z-.041],[x+.166,y+.263,z-.049],.038,.04,clay);
}
function plantingBed(b,x,y,z,size,wide){
  const w=size*1.241,d=size;
  b.site.tree={x,y:y+.281,z,size:wide?3.315:2.137};
  b.solid(x,y,z,w,.417,d,'bed');
  b.solid(x,y,z,.434,wide?3.24:1.97,.419,'tree');
  b.box(0x4e3c2b,x,y+.171,z,w,.341,d,10);
  for(const s of signs){
    b.box(0x686350,x,y+.197,z+s*d*.5,w+.208,.413,.155,STONE);
    b.box(ash,x+s*w*.5,y+.203,z,.153,.422,d,STONE);
    if(!b.near)continue;
    b.box(0x9a9280,x,y+.422,z+s*d*.5,w+.232,.079,.203,STONE);
    b.box(0x908272,x+s*w*.5,y+.423,z,.211,.074,d-.193,STONE);
  }
  if(!b.near)return;
  for(let i=0;i<11;i++){
    const a=i*2.4;
    const f=.147+.069*Math.sin(i*4.6);
    const tx=x+w*.284*Math.sin(a),tz=z+d*.28*Math.cos(a);
    b.part(rock,i%2?0x68704e:0x7a795a,tx,y+.347,tz,f*1.231,f,f,.15*i,a,0,STONE);
    for(let j=0;j<3;j++)
      b.part(rock,j%2?0x506235:0x687740,tx+.068*j,y+.461,tz,.022,.132+.021*j,.068,.32,j,.411*j);
  }
  if(wide)for(let j=0;j<4;j++){
    b.part(rock,j%2?0x626454:0x88806b,x-.677+.127*j,y+.449,z-.411+.133*j,
      .214,.376+.161*j,.378,j*.039,j*.34,-.241,0);
  }
}

function rainBasin(b,x,y,z){
  b.solid(x,y,z,.889,.584,.93,'basin');
  b.box(0x666254,x,y+.084,z,.836,.166,.877,STONE);
  b.part(bowl,0x6e735e,x,y+.167,z,1,1,1,0,0,0,STONE);
  if(b.near){
    b.part(new THREE.CylinderGeometry(.425,.412,.037,20),0x485e55,x,y+.459,z,1,1,1,0,0,0,METAL);
    for(let i=0;i<3;i++){
      const a=i*2.35;
      b.part(rock,0x738242,x+.191*Math.sin(a),y+.49,z+.183*Math.cos(a),.146,.011,.124,-.026,a,.039);
    }
    b.strut([x-.536,y+.558,z-.126],[x+.517,y+.621,z+.175],.032,.029,oak);
    b.part(cup,0xb5894e,x+.342,y+.627,z+.138,1.814,1.271,1.814,0,0,-.412);
  }
}

export function courtyardUse(b,wide){
  const base=wide?.289:.272;
  plantingBed(b,wide?-5.682:-2.917,base,wide?2.19:2.684,wide?2.387:1.173,wide);
  rainBasin(b,wide?3.159:3.256,base,wide?.117:3.539);
  // Two stone seats face the low tea table. Keep the lane from the gate
  // to the house clear and let the player stop beside the setting.
  const x=wide?5.41:2.576,z=wide?2.619:1.881;
  const w=wide?1.78:1.369,d=wide?.78:.736;
  b.solid(x,base,z,w,.841,d,'table');
  b.box(cedar,x,base+.762,z,w,.099,d);
  b.box(gum,x,base+.662,z,w-.213,.131,d-.132);
  for(const s of signs){
    for(const t of signs)b.box(gum,x+s*(w*.44-.054),base+.328,z+t*.259,.093,.697,.087);
    const a=wide?x:x+s*.707,c=wide?z+s*1.106:z+.677;
    b.solid(a,base,c,.432,.459,.432,'seat');
    if(b.near)b.part(stem,0x828478,a,base,c,1,1,1,0,0,0,STONE);
  }
  if(!b.near)return;
  teaSet(b,x-.099,base+.814,z);
  if(wide){
    for(let j=0;j<3;j++)b.box(j%2?0x586974:0xbca476,x+.486,base+.841+j*.037,z-.083,
      .319,.039,.422,CLOTH,0,.29-.095*j);
    b.solid(5.246,base,-.417,2.98,.674,.526,'chest');
    b.box(gum,5.246,base+.351,-.417,2.98,.651,.524);
    b.box(oak,5.246,base+.689,-.417,3.064,.082,.573);
    for(let j=-1;j<=1;j++){
      b.box(cedar,5.246+j*.956,base+.363,-.148,.907,.514,.069);
      b.box(brass,5.246+j*.956,base+.507,-.075,.084,.112,.045,METAL);
    }
  }
}
