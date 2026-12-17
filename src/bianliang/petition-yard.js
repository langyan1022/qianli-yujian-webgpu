import * as T from 'three/webgpu';
import {joinery,signs,PI,half,ink,gum,brass,METAL,PAINT,STONE,CLOTH} from '../world/landmark-joinery.js';
import {longRoof} from './court-walls.js';
import {nameBoard} from './palace-timber.js';
import {prefecture as f,yardY,hearing,notice} from './prefecture-plan.js';
import {noticeCase} from './prefecture-notice.js';

const {sin,cos}=Math;
const red=0x762315,elm=0x63331e,jade=0x335048;
const coin=new T.CylinderGeometry(1,1,1,48);
const casing=new T.LatheGeometry([[-.385,.684],[-.316,.697],[-.169,.724],[0,.731],
  [.169,.724],[.316,.697],[.385,.684]].map(([z,r])=>new T.Vector2(r,z)),48);
const stud=new T.SphereGeometry(1,7,5),ring=new T.TorusGeometry(1,.028,6,48);
const palette=[0x897045,0xb18e53,0xae833c];

function drum(m){
  const {box,part,strut}=m;
  const b=hearing.centre;
  part(casing,red,0,b,0,1,1,1,half,0,0,PAINT);
  for(const s of signs){
    part(coin,0xcda971,0,b,s*(hearing.face-.041),.677,.082,.677,half,0,0,CLOTH);
    part(coin,ink,0,b,s*.368,.706,.032,.706,half);
    part(coin,brass,0,b,s*.298,.713,.022,.713,half,0,0,METAL);
    part(ring,0x794826,0,b,s*hearing.face,.572,.572,.103,0,0,0,PAINT);
    part(ring,0x92572b,0,b,s*hearing.face,.527,.527,.113,0,0,0,PAINT);
    for(let i=0;i<40;i++){
      const a=i*PI/20;
      part(stud,palette[i%3],.634*sin(a),b+.634*cos(a),s*.458,.027,.027,.023,0,0,0,METAL);
      part(stud,0x985c2d,.699*sin(a),b+.699*cos(a),s*.329,.024,.024,.023,0,0,0,METAL);
    }
    // Twin trestles with split saddles cradling the curved shell.
    const z=s*.211;
    box(ink,0,.349,z,1.813,.147,.162);
    box(red,0,.572,z,1.424,.094,.114,PAINT);
    for(const t of signs){
      const x=t*.667;
      box(0x8a8068,x,.09,z,.394,.205,.36,STONE);
      box(elm,x,.547,z,.163,.826,.169);
      box(gum,x,.879,z,.212,.183,.19);
      strut([t*.154,.388,z],[x,.884,z],.139,.114,red,PAINT);
    }
    box(ink,s*.671,.473,0,.143,.127,.942);
  }
  m.solid(0,0,0,1.623,2.082,.938,'court-drum');
}

function shelter(ctx,b,isDrum){
  const plan={red,d:3.526,label:isDrum?'鼓亭':'申明亭'};
  ctx.palaces.landmark(b.x,b.y,b.z,0,5.928,'prefecture-'+(isDrum?'drum':'notice'),detail=>{
    const m=joinery(true),{box,strut}=m;
    for(const s of signs){
      for(const t of signs){
        const x=s*2.275,z=t*plan.d*.5;
        m.post(x,z,0,3.337,.159,elm);
        detail.add('columnBase',x,0,z,.172);
        detail.add('corbel',x,3.217,z,.57);
        strut([x,2.462,z],[s*1.606,3.123,z],.121,.149,gum);
      }
      box(gum,s*2.275,3.289,0,.249,.313,3.984);
      box(jade,0,3.309,s*plan.d*.5,5.267,.362,.217,PAINT);
      box(red,0,3.104,s*plan.d*.5,5.461,.159,.284,PAINT);
      box(ink,s*1.812,2.952,1.959,.068,.215,.486);
      detail.add('lantern',s*1.812,2.194,2.124,.291);
      m.site.lights.push([s*1.812,2.194,2.124,.291]);
    }
    box(ink,0,3.418,0,5.324,.137,4.189);
    box(jade,0,3.573,0,5.673,.198,4.684,PAINT);
    box(gum,0,3.763,0,5.894,.211,4.874);
    m.solid(0,3.016,0,5.91,2.113,4.811,'ceiling');
    const bind=isDrum?drum(m):noticeCase(m,ctx.settlementLight);
    nameBoard(m,plan,0,3.053,.37,isDrum?1.719:2.196,.577);
    longRoof(m,detail,4.03,6.833,5.851,1.341);
    return {geometry:m.finish(),site:m.site,plan,bind};
  });
}

export function petitionYard(ctx){
  shelter(ctx,hearing,true);
  shelter(ctx,notice,false);
  for(const s of signs){
    for(const [dx,dz,scale,tree] of [[20.843,27.366,1.21,'broadleaf'],[16.586,16.46,1.146,'ginkgo'],
      [9.712,6.892,.791,s>0?'peach':'apricot'],[17.291,-23.764,1.252,'broadleaf']]){
      const x=f.x+dx*s,z=f.z+dz;
      const r=scale*.886;
      ctx.palaces.landmark(x,yardY,z,0,2.77,'prefecture-tree-seat',()=>{
        const m=joinery(true);
        m.box(0x56422b,0,.126,0,r*2,.296,r*2,STONE);
        for(const t of signs){
          m.box(0x877d68,r*t,.147,0,.154,.412,2*r,STONE);
          m.box(0x796f5b,0,.147,r*t,2*r-.152,.412,.157,STONE);
          for(let k=-1;k<=1;k++){
            m.box(0x95836a,r*t,.369,k*.691*r,.221,.107,.683*r,STONE);
            m.box(0x928773,k*.591*r,.372,r*t,.582*r,.109,.211,STONE);
          }
        }
        m.solid(0,0,0,2*r+.183,.431,2*r+.183,'tree-bed');
        m.solid(0,.281,0,.673,5,.673,'post');
        return {geometry:m.finish(),site:m.site};
      });
      ctx.addOrganicSongTree(ctx.staticGroup,x,yardY+.171,z,scale,false,tree);
    }
  }
}
