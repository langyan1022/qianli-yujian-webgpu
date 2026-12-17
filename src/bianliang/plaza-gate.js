import * as T from 'three/webgpu';
import {joinery,signs,STONE,PAINT,METAL,PI,ink,brass} from '../world/landmark-joinery.js';
import {hippedRoof} from './palace-roofs.js';
import {nameBoard} from './palace-timber.js';

const warm=0xbdb398,ash=0x978c77,dark=0x685b48;
const paint=0x822a19,blue=0x275454,slate=0x354644;
const shaft=new T.CylinderGeometry(.889,1,1,12);
const knob=new T.LatheGeometry([[.423,0],[.432,.123],[.31,.177],[.255,.296],[.359,.416],
  [.286,.684],[.113,.949],[0,1.204]].map(([x,y])=>new T.Vector2(x,y)),16);
const cheek=new T.TorusGeometry(1,.186,6,18);

// Mortised stone standards, drums on both sides, and a higher central
// roof. An independent board on the back reads correctly on departure.
function standard(m,x,h){
  const {box,part}=m;
  box(dark,x,.091,0,2.317,.272,3.85,STONE);
  box(ash,x,.276,0,2.084,.178,3.578,STONE);
  box(warm,x,.39,0,2.153,.136,3.651,STONE);
  m.solid(x,0,0,2.082,.544,3.686,'gate-base');
  part(shaft,warm,x,h*.5+.164,0,.701,h-.328,.701,0,PI/12,0,STONE);
  m.solid(x,.38,0,1.414,h,1.414,'post');
  for(const [y,w,d,tone] of [[.679,1.689,.434,ash],[.958,1.784,.17,warm],[1.156,1.479,.296,ash],
    [1.344,1.544,.119,warm],[h-1.212,1.488,.283,ash],[h-.943,1.66,.182,warm],
    [h-.633,1.576,.441,paint],[h-.328,1.712,.173,blue]]){
    box(tone,x,y,0,w,d,w,STONE);
  }
  for(const sign of signs){
    const z=1.084*sign;
    box(ash,x,.857,z,1.036,.839,.812,STONE);
    part(shaft,warm,x,1.446,z,.716,.622,.716,0,0,PI/2,STONE);
    for(const s of signs){
      part(cheek,dark,x+.327*s,1.446,z,.426,.426,.323,0,PI/2,0,STONE);
      part(cheek,ash,x+.327*s,1.446,z,.213,.213,.412,0,PI/2,0,STONE);
    }
    m.solid(x,.171,z,.982,1.895,1.422,'stone-drum');
  }
  part(knob,brass,x,h-.271,0,1.209,1.119,1.209,0,0,0,METAL);
}

function gate(detail){
  const m=joinery(true),{box}=m;
  const plan={label:'萬世師表',d:0,red:paint};
  for(const side of signs){
    standard(m,side*7.364,10.822);
    standard(m,side*15.614,8.836);
    const x=11.489*side;
    box(blue,x,6.918,0,8.527,1.451,.498,PAINT);
    box(paint,x,6.136,0,9.214,.39,.843,PAINT);
    box(ink,x,7.706,0,9.594,.373,1.994);
    m.solid(x,5.944,0,9.55,2.402,1.323,'architrave');
    m.roof(x,7.892,0,10.493,4.996,2.761,{tone:slate,trim:blue});
  }
  box(ink,0,9.846,0,16.687,.482,2.178);
  box(paint,0,8.383,0,14.849,2.617,.69,PAINT);
  box(blue,0,6.919,0,15.563,.516,.837,PAINT);
  m.solid(0,6.644,0,15.882,3.447,1.583,'architrave');
  for(const a of [0,PI]){
    m.frame(0,0,0,a);
    detail.face(0,0,0,a);
    for(const sign of signs){
      // Brackets and pierced diagonal supports leave every arch walkable.
      for(const x of [1.626,4.129,6.927])detail.add('corbel',sign*x,9.427,.424,.624);
      for(const x of [8.824,11.486,14.148])detail.add('corbel',sign*x,7.081,.437,.481);
      detail.add('beam',sign*11.489,6.846,.252,1.138,1.424,1.417);
      for(const [x,v,h] of [[7.364,4.512,6.586],[7.364,9.82,5.975],[15.614,12.769,5.975]]){
        m.strut([sign*x,h-2.081,.362],[sign*v,h,.362],.407,.26,paint,PAINT);
        m.strut([sign*x,h-1.631,.391],[sign*v,h+.44,.391],.141,.271,brass,METAL);
      }
      const u=5.448*sign;
      box(blue,u,8.297,.419,2.668,1.833,.321,PAINT);
      box(brass,u,8.297,.597,.998,.998,.13,METAL,0,0,PI/4);
      box(paint,u,8.297,.672,.843,.843,.134,PAINT,0,0,PI/4);
      m.part(cheek,brass,u,8.297,.742,.248,.248,.396,0,0,0,METAL);
      for(const [x,y,r] of [[11.494,4.814,.51],[4.962,5.265,.588]]){
        box(ink,sign*x,y+r*2.306,.711,.14,.174,1.768);
        detail.add('lantern',sign*x,y,1.465,r);
        m.site.lights.push([Math.cos(a)*x*sign,y,Math.cos(a)*1.465,r]);
      }
    }
    nameBoard(m,plan,0,8.281,.653,7.623,1.997);
  }
  plan.board.reverse=true;
  m.reset();
  hippedRoof(m,detail,10.236,18.682,6.642,3.418,slate,0x426458);
  m.solid(0,9.84,0,17.863,3.521,5.742,'arch-roof');
  return {geometry:m.finish(),site:m.site,plan};
}

export function plazaGate(kit,x,y,z){
  return kit.landmark(x,y,z,0,19,'plaza-gate',gate);
}
