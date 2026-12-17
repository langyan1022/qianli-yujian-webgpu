import * as T from 'three/webgpu';
import {joinery,signs,half,PI,gum,ink,brass,cedar,PAINT,METAL,STONE,CLOTH}
  from '../world/landmark-joinery.js';
import {registerWalkablePlatform,registerWalkableRamp} from '../walkable-surfaces.js';
import {nameBoard} from './palace-timber.js';
import {foldingScreen} from './landscape-screen.js';
import {musicBeam,hang} from './music-gate.js';
import {swag,streamer,beadFringe} from './wine-drapery.js';
import {shadowBooth} from './shadow-booth.js';
import {boards as b,floorY} from './washe-plan.js';

const {height:h,width:w,depth:d,front,run,treads,stairW}=b;
const mid=front-d/2,back=front-d,span=8.717;
const proscenium=front-.922,rise=h/(treads+1);
const seal=new T.CylinderGeometry(1,1,1,8);
const rosette=new T.CylinderGeometry(1,1,1,14);
const timber=[0x815236,0x835435,0x87573c,0x845135,0x7b5138];

// The front apron and the two staircases share a single edge. The
// staggered floorboards are the actual walking surface, not decals.
function steps(m,red){
  const {box,part}=m;
  box(0x665d50,0,(h-.808)/2,mid,w-.116,h+.204,d-.123,STONE);
  box(0x897e69,0,.124,mid,w+.038,.202,d+.043,STONE);
  box(ink,0,h-.176,mid,w-.009,.212,d-.009);
  for(const side of signs){
    const x=b.stair*side;
    for(let j=0;j<treads;j++){
      const y=h-rise*(j+1),z=front+(j+.5)*run;
      box(gum,x,y*.5-.038,z,stairW,y+.046,run-.002);
      box(cedar,x,y-.037,z+.01,stairW+.042,.074,run+.039);
      box(0xae8247,x,y-.027,z+run*.5+.032,stairW+.073,.039,.017,METAL);
    }
    for(const s of signs){
      const u=x+s*(stairW*.5+.047);
      const a=[u,h+.042,front-.107],c=[u,.093,front+run*treads+.051];
      m.strut(a,c,.126,.159,red);
      for(const [q,y,z] of [a,c])part(seal,brass,q,y+.027,z,.087,.057,.087,0,0,0,METAL);
    }
    for(let j=0;j<11;j++){
      box(j%2?0x877965:0x827664,side*(w*.5-.056),.37,mid+d*((j+.5)/11-.5),
        .089,.38,d/11-.021,STONE);
    }
  }
  for(let j=0;j<19;j++){
    const x=w*((j+.5)/19-.5);
    box(0x877c68,x,.392,front-.057,w/19-.019,.398,.087,STONE);
    box(gum,x,.761,front-.073,w/19-.01,.454,.178);
    box(red,x,.742,front+.035,w/19-.143,.285,.047,PAINT);
    box(ink,x,.741,front+.061,.194,.194,.02,PAINT,0,0,PI/4);
    part(seal,brass,x,.741,front+.086,.087,.028,.087,half,0,0,METAL);
  }
  const n=34;
  const edge=d/n;
  for(let row=0;row<n;row++){
    const z=front-(row+.5)*edge;
    let x=-w*.5;
    for(let i=0;x<w*.5;i++){
      const end=Math.min(x+(i?4.482:1.318+.796*(row*3%5)),w*.5);
      box(timber[(row+2*i)%timber.length],(x+end)*.5,h-.048,z,end-x-.005,.096,edge-.004);
      x=end;
    }
  }
  box(red,0,h-.111,front+.042,w+.063,.176,.106,PAINT);
  box(0xb78546,0,h-.058,front+.096,w+.083,.022,.017,METAL);
  m.solid(0,-.358,mid,w-.163,h+.242,d-.142,'washe-platform');
}

function mountDeck(entry){
  registerWalkablePlatform(entry,{width:w,z:mid,depth:d,topY:h,baseY:-.24,exact:true});
  for(const s of signs){
    const x=b.stair*s;
    registerWalkableRamp(entry,{x,width:stairW,zStart:front,zEnd:front+treads*run,
      yStart:h,yEnd:0,stepPad:0,treadHeight:(u,z)=>{
        const t=(z-front)/run;
        if(Math.abs(u-x)>stairW*.5+.04||t<0||t>=treads)return null;
        return rise*(treads-Math.floor(t));
      }});
  }
}

// Leave a return passage behind the painted screen with working exits
// on both sides. Keep the bottom of the drapery above a walking head.
function dressingRoom(m,site){
  const {box}=m,{red,cloth,trim}=site;
  const z=b.screen,lo=back+.437;
  m.wall({z:lo+.126,y:h,w:span*2,h:5.64,bays:5,beams:red,trim});
  m.solid(0,h,lo,span*2,5.726,.347,'stage-back');
  const gap=1.087;
  for(const s of signs){
    const x=s*b.exit,edge=b.exit+gap;
    m.frame(span*s,h,mid,s*-half);
    m.rail(0,0,0,d-1.037,red,.81);
    m.reset();
    for(const dx of [-gap,gap]){
      box(red,x+dx,h+2.457,z,.214,4.946,.226);
      box(brass,x+dx,h+2.725,z+.123,.228,.104,.045,METAL);
      m.solid(x+dx,h,z,.237,4.891,.26,'stage-jamb');
    }
    box(gum,x,h+2.937,z,gap*2+.237,.183,.261);
    m.solid(x,h+2.79,z,gap*2.19,2.525,.235,'stage-lintel');
    const u=(edge+span)*.5*s,wd=span-edge;
    box(trim,u,h+2.282,z,wd,4.562,.155,PAINT);
    m.screen(u,h+2.027,z+.079,wd-.253,2.713,0x916444);
    m.solid(u,h,z,wd,4.573,.237,'stage-side');
    for(const j of signs)streamer(m,x+.984*j,h+3.013,z+.334,.354,2.959,cloth);
    swag(m,x,h+3.413,z+.238,2.39,.789,cloth);
    hang(m,x,h+4.686,z+.527,.259,.217);
  }
  box(ink,0,h+2.318,z-.264,9.129,4.65,.15);
  m.solid(0,h,z-.218,9.129,4.66,.159,'stage-scenery');
  return foldingScreen(m,0,h,z+.036,9,4.196,site.kind==='strings'?.37:site.kind==='shadow'?.842:.167);
}

function overhead(m,site,sign){
  const {red,cloth,trim,roof}=site,{box,part}=m;
  const y=h+5.585,far=back+.48;
  const front=proscenium;
  for(const side of signs){
    const x=span*side;
    for(const z of [front,mid,far]){
      m.post(x,z,h,y-h+.424,.223,red);
      for(const v of [h+.412,y-.572,y-.364]){
        part(rosette,brass,x,v,z,.233,.066,.233,0,0,0,METAL);
      }
      m.bracket(x,y-.186,z,red,trim);
    }
    box(ink,x,y+.192,mid,.332,.341,d+.919);
    box(trim,x,y-.063,mid,.281,.194,d+.881,PAINT);
    box(red,x-side*.343,y+.332,mid,.287,.208,d+.872);
    box(gum,x*.452,y+.352,mid,.26,.266,d+.497);
    box(ink,x*.277,y+.19,mid,.17,.146,d+.553);
    const v=side*7.966;
    streamer(m,v,y-.237,front+.133,1.073,5.357,cloth);
    streamer(m,v+side*.226,y-.157,front+.554,.183,5.224,0xaf8548);
    for(const z of [front-2.104,far+1.224])hang(m,x,y-.291,z,.316,.327);
    hang(m,x-.87*side,y+.289,front+1.396,.411,.373);
    hang(m,x*.752,y+.289,front+1.296,.258,.204);
    for(let k=0;k<2;k++){
      const u=side*(2.365+4.288*k);
      swag(m,u,y-.221,front+.335,4.556,k?.967:.826,cloth);
      swag(m,u-.181*side,y+.157,front+.246,4.673,.846,trim);
    }
  }
  for(const z of [far,mid]){
    box(ink,0,y+.057,z,span*2+.731,.356,.364);
    box(red,0,y+.272,z,span*2+.913,.156,.317);
  }
  musicBeam(m,span*2,y+.241,front,5);
  box(ink,0,y+.613,mid,span*2+.671,.243,d+.552);
  for(let k=0;k<=16;k++)box(cedar,(k-8)*span/8,y+.466,mid,.106,.139,d-.512);
  const cy=y-.249,cz=mid+.311;
  part(seal,gum,0,y+.083,cz,3.098,.636,3.098,0,PI/8,0);
  for(const [i,tone] of [red,trim,0xa58041,0x72261e,trim].entries()){
    part(seal,tone,0,cy-i*.082,cz,3.195-i*.396,.115,3.195-i*.396,0,PI/8,0,PAINT);
  }
  for(let i=0;i<16;i++){
    const a=i*PI/8,x=Math.cos(a),z=Math.sin(a);
    part(seal,brass,x*2.094,cy-.282,cz+z*2.094,.152,.067,.152,0,a,0,METAL);
    part(rosette,0xd19452,x*.772,cy-.397,cz+z*.772,.159,.043,.579,0,half-a,0,PAINT);
  }
  part(seal,brass,0,cy-.471,cz,.337,.167,.337,0,0,0,METAL);
  const trimY=y-1.337;
  beadFringe(m,0,trimY+.376,front+.414,11.723,.413);
  nameBoard(m,sign,0,y-.249,front+.774,3.916,1.287);
  m.solid(0,y-.796,front,w-.939,1.757,.707,'stage-beam');
  const lotus=site.kind==='strings',moon=site.kind==='shadow';
  const rise=lotus?3.871:moon?3.206:3.456;
  m.roof(0,y+1.22,mid,w+(lotus?3.906:3.233),d+3.563,rise,
    {tone:roof,trim:moon?site.trim:gum,gable:lotus});
}

export function playhouseStage(kit,site){
  const sign={red:site.red,label:site.sign,d:0};
  const entry=kit.landmark(site.x,floorY,site.z,0,18,'washe-stage',()=>{
    const m=joinery(true);
    steps(m,site.red);
    const screen=dressingRoom(m,site);
    overhead(m,site,sign);
    if(site.kind==='shadow')shadowBooth(m,site);
    return {geometry:m.finish(),site:m.site,plan:sign,bind(root){
      mountDeck(root);
      screen(root,kit.paint);
    }};
  });
  return entry;
}
