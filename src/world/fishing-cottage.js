import * as THREE from 'three/webgpu';
import {joinery,ink,oak,gum,signs,half,PI,LIME,WOOD,brass,METAL} from './landmark-joinery.js';
import {fishWork,interior,workingSide} from './fish-work.js';

const W=3.586,D=2.651,bay=1.181;
const ring=new THREE.TorusGeometry(.063,.012,4,13);
const choices=[
  // Infill, timber frame, roof, height, rise, overhang, straw
  [0xaf956d,0x5d3923,0x80623c,3.025,1.691,1.042,true],
  [0xc9b88f,0x563326,0x464a47,3.432,1.471,1.105,false],
  [0xc4a87c,0x6d452d,0x7a603d,3.191,1.817,.865,true],
  [0xa28764,0x533729,0x785d36,3.268,1.639,.89,true],
  [0xbda883,0x754c30,0x836539,3.064,1.758,1.119,true],
  [0xd0bf9d,0x64402b,0x374849,3.574,1.605,1.093,false],
];

function shutters(m,x,y,width){
  // A top-hung timber shutter with a pair of bamboo props. The inside
  // remains a true opening: the view from the opposite bank goes through.
  const drop=.213;
  m.box(0x705137,x,y-drop,.443,width,.059,.956,WOOD,drop*2);
  for(const s of signs){
    const u=x+s*(width/2-.178);
    m.strut([u,1.022,.082],[u,y-.397,.814],.038,.036,0x705538);
    m.box(gum,u,y-drop-.041,.435,.059,.054,.946,WOOD,drop*2);
  }
  for(let i=0;i<7;i++){
    const u=x+width*((i+.5)/7-.5);
    m.box(i%3?0x735136:0x5e4231,u,y-drop+.034,.444,width/7-.009,.026,.952,WOOD,drop*2);
  }
}

function windowBay(m,u,width,h,wall,beam,open=false){
  const sill=.989,top=Math.min(h-.477,2.393);
  m.solid(u,0,0,width,h,.184,'wall');
  m.box(wall,u,sill/2,0,width,sill,.164,LIME);
  m.box(wall,u,(h+top)/2,0,width,h-top,.151,LIME);
  m.box(beam,u,sill,0,width+.026,.101,.229);
  m.box(beam,u,top,0,width+.044,.109,.213);
  if(open){
    if(m.near){
      shutters(m,u,top,width-.183);
      for(const sign of signs)m.box(beam,u+sign*(width/2-.178),(sill+top)/2,0,.061,top-sill,.121);
    }
  }else m.screen(u,(sill+top)/2,.009,width-.077,top-sill-.042,0x9e8053,0.083);
}

function facades(m,design,h,wall,beam){
  for(const side of signs){
    m.frame(0,0,D*side,side===1?0:PI);
    const front=side===1;
    m.box(beam,0,h-.134,0,W*2+.216,.269,.223);
    m.box(beam,0,h-.397,.029,W*2+.098,.081,.142);
    if(front)m.solid(0,h-.448,0,bay*2,.448,.219,'lintel');
    for(const s of signs){
      const x=s*bay;
      m.post(x,0,0,h-.054,.093,beam);
      m.post(s*W,0,0,h-.054,.119,beam);
      windowBay(m,s*(W+bay)/2,W-bay,h,wall,beam,front?s===workingSide(design):s===1&&design%2===0);
      if(!m.near)continue;
      m.box(ink,s*(W+bay)/2,.082,0,W-bay,.16,.195);
      m.strut([x,h-.866,.106],[x,h-.083,.867],.109,.09,beam);
      if(front){
        // Open leaves stand against the two jambs. No box spans the door.
        const cx=x+s*.073;
        m.solid(cx,0,-.582,.102,2.39,1.084,'door');
        for(let i=0;i<5;i++)m.box(i%2?0x734630:0x65462c,cx,1.237,-.153-i*.213,.077,2.349,.207);
        for(const y of [.369,1.947])m.box(beam,cx-s*.047,y,-.573,.047,.108,1.114);
        m.part(ring,brass,cx-s*.082,1.128,-.852,1,1,1,0,half,0,METAL);
      }
    }
    if(!front)windowBay(m,0,bay*2,h,wall,beam,true);
    else if(m.near){
      m.box(0x634127,0,.041,.008,bay*2,.082,.151);
      m.light(-workingSide(design)*1.41,h-.691,.807,.191);
      m.box(beam,-workingSide(design)*1.41,h-.18,.474,.116,.137,1.217);
    }
  }
  for(const s of signs){
    m.frame(s*W,0,0,s*half);
    m.box(wall,0,h/2,0,D*2,h,.166,LIME);
    m.solid(0,0,0,D*2,h,.166,'wall');
    m.box(beam,0,h-.091,0,D*2+.329,.222,.228);
    if(!m.near)continue;
    m.box(ink,0,.123,0,D*2,.243,.18);
    for(const flank of signs){
      m.box(beam,flank*.811,h/2,0,.109,h,.21);
      m.strut([flank*.871,.284,.096],[flank*(D-.163),h-.375,.091],.093,.061,beam);
    }
    m.screen(0,1.717,.103,1.528,1.181,0xa28655);
  }
  m.reset();
}

function beams(m,h,rise,beam,over){
  const depth=D+over;
  for(const s of signs){
    m.box(beam,0,h-.129,s*(depth-.136),2*W+1.128,.148,.16);
    for(const x of [-3.292,-1.187,1.187,3.292]){
      m.strut([x,h+rise-.226,0],[x,h-.161,s*(depth-.154)],.093,.106,oak);
    }
    for(const u of [-W,W]){
      m.box(beam,u,h-.226,s*D,.156,.157,2*over+.131);
    }
  }
  m.box(ink,0,h+rise-.263,0,2*W+.634,.207,.243);
  for(const u of [-W,-1.187,1.187,W]){
    m.box(beam,u,h-.262,0,.161,.186,2*D+.422);
    m.box(beam,u,h+(rise-.524)/2,0,.167,rise-.098,.131);
  }
}

export function cottage(design,near){
  const m=joinery(near);
  const [wall,beam,tone,h,rise,over,straw]=choices[design];
  facades(m,design,h,wall,beam);
  if(near){
    beams(m,h,rise,beam,over);
    interior(m,design);
    fishWork(m,design);
  }
  m.roof(0,h,0,2*W+1.526,2*(D+over),rise,{gable:true,tone,trim:ink,end:.763,straw});
  return {geometry:m.finish(),...m.site};
}
