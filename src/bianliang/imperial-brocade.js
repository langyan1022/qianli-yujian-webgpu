import * as T from 'three/webgpu';

// Four standards, four radial silk gores, four woven borders and three
// furnishings. The last square holds black and red silk grain, a round fan
// and a plain white swatch for the metal, wood and thread colours.
export const silk={
  sun:0,moon:1,dragon:2,phoenix:3,amber:4,jade:5,vermilion:6,indigo:7,
  redBand:8,blueBand:9,yellowBand:10,plumBand:11,damask:12,plum:13,feather:14,plain:15,
  weave:16,roundFan:17,
};
export const grounds=[0xc48744,0xb1261d,0x931e1d,0x11625c,0xb57a35,0x16716d,0x98231e,0x184451,
  0x98231e,0x153f50,0xcf8a28,0x8d2d3b,0x9a2419,0x8f2e43,0x194950,0xffffff];

const tau=Math.PI*2;
const cream='#ffde8c',gold='#e9ad47',ink='#48201b',ruby='#971f1a',blue='#104850';
const cloud='M-65 7 Q-34 8 -27 -8 C-18 -26 -2 -23 2 -13 C9 -37 43 -24 31 -4 Q25 5 19 -1 Q18 -10 23 -10 M30 -5 Q57 -18 52 0 Q49 9 29 8 L-27 9 Q-2 16 12 11';
const bud='M0 -46 Q8 -27 21 -17 Q28 -10 0 7 Q-29 -9 -21 -17 Q-7 -27 0 -46 Z';
const head='M-57 2 L-43 -17 L-18 -14 Q-5 -33 14 -24 L42 -29 L25 -12 L52 -2 L36 5 L47 24 Q24 22 12 10 L-5 22 L-22 15 L-45 19 Z';

export function imperialBrocade(){
  if(typeof document==='undefined'||typeof Path2D==='undefined')return null;
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=2048;
  const c=canvas.getContext('2d');
  c.lineCap='round';
  c.lineJoin='round';
  function turn(x,y,angle,scale,paint){
    c.save();
    c.translate(x,y);
    c.rotate(angle);
    c.scale(scale,scale);
    paint();
    c.restore();
  }
  function path(d,colour,width,fill){
    const shape=new Path2D(d);
    if(fill){c.fillStyle=fill;c.fill(shape);}
    if(width){c.strokeStyle=colour;c.lineWidth=width;c.stroke(shape);}
  }
  function disc(x,y,r,fill,stroke,w=2){
    c.beginPath();c.arc(x,y,r,0,tau);
    if(fill){c.fillStyle=fill;c.fill();}
    if(stroke){c.lineWidth=w;c.strokeStyle=stroke;c.stroke();}
  }
  function repeat(n,f){
    for(let i=0;i<n;i++)turn(0,0,i*tau/n,1,()=>f(i));
  }
  function bloom(x,y,r){
    turn(x,y,0,r,()=>{
      repeat(8,i=>path(bud,cream,2.4,i%2?gold:ruby));
      disc(0,0,13,blue,cream,3);
      disc(0,0,6,gold);
    });
  }
  function beast(bird){
    if(bird){
      // Keep the eye, beak and crest separated in silhouette at street level.
      // The five plumes begin underneath the rump, all on the same curve.
      for(let i=0;i<5;i++)turn(13,5,.31*i-.33,1-.061*i,()=>{
        path('M-10 -6 C68 28 -19 91 91 92 C59 148 -37 105 -19 48 Q-8 19 -10 -6Z',ink,5,i%2?ruby:blue);
        path('M-8 -5 Q14 25 -3 57 Q-16 110 73 100 C5 135 -35 94 -17 48Z',cream,3,gold);
        disc(10,94,8,ruby,cream,3);
      });
      path('M-41 -23 Q-93 -58 -146 -12 Q-104 -25 -72 -11 Q-111 -11 -130 31 Q-96 8 -64 10 Q-104 33 -103 60 Q-54 18 -29 17Z',cream,4,gold);
      path('M-99 -71 C-76 -87 -59 -60 -71 -38 C-88 2 -26 45 60 15 Q26 10 13 -11 Q3 -37 -43 -34 C-30 -85 -60 -113 -99 -90Z',ink,5,cream);
      path('M-95 -85 L-129 -73 Q-101 -78 -91 -64Z',cream,3,gold);
      path('M-77 -97 Q-59 -124 -20 -112 M-69 -92 Q-30 -108 -9 -89 M-80 -102 Q-88 -118 -59 -131',gold,6);
      disc(-82,-83,7,ink,gold,3);
      path('M-62 -68 Q-47 -55 -60 -29 Q-63 7 -9 13 M-51 -14 Q-32 6 -12 -3',ruby,5);
      path('M-33 -23 Q-14 -116 69 -127 Q43 -110 35 -79 Q79 -114 109 -86 Q78 -83 57 -57 Q111 -72 132 -44 Q91 -47 79 -28 Q115 -30 140 -1 Q85 -17 41 5 Q-4 17 -33 -23Z',ink,5,gold);
      path('M-19 -24 Q10 -63 29 -93 M-7 -18 Q38 -64 78 -78 M7 -13 Q51 -47 98 -47 M37 -8 Q71 -25 98 -20',ruby,4);
      path('M-42 -26 Q-28 -73 23 -59 L0 -39 L34 -39 L15 -24 L45 -18 Q-4 4 -42 -26Z',cream,4,ruby);
      disc(-15,-34,8,gold,cream);
      return;
    }
    const dragon='M-29 -69 C79 -175 177 -31 54 -14 C-75 4 46 99 108 58 Q66 118 -11 91 C-106 53 -7 6 -74 -2 Q-139 0 -100 60 Q-156 6 -109 -29 Q-76 -59 -22 -25';
    for(const [colour,size] of [[ink,37],[cream,32],[gold,24],[ruby,13],[cream,4]])path(dragon,colour,size);
    path('M39 50 Q-24 40 -24 -38 L-46 -66 Q-66 -85 -112 -90 M-31 -63 Q-72 -125 -28 -119 M6 -47 Q-39 -109 27 -128 M-83 -44 Q-114 -53 -112 -84',cream,5);
    turn(-43,-60,-.4,1.08,()=>{
      path(head,ink,4,gold);
      path('M-37 19 Q-27 46 -82 51 Q-102 49 -93 37 Q-86 30 -76 37 M-13 -8 L1 -3 L12 -14 M-41 7 L-24 3 L-15 9',cream,4);
      disc(-36,-6,3,ink);
      disc(0,-4,5,ink,cream,1.8);
    });
    for(const [x,y,a] of [[75,-70,.94],[-100,9,-.8],[-14,81,2.3]]){
      turn(x,y,a,1,()=>path('M0 0 Q-3 -33 10 -45 M10 -45 L-10 -50 M10 -45 L13 -63 M10 -45 L28 -47',cream,6));
    }
    disc(-86,-2,12,ruby,cream,4);
  }
  function standard(i){
    const bird=i%2;
    for(const [r,fill,stroke,w] of [[173,i===0?ruby:blue,ink,7],[166,null,cream,5],[149,i===3?blue:ruby,gold,3]])disc(0,0,r,fill,stroke,w);
    repeat(40,()=>path('M-5 -154 L0 -161 L5 -154 Z',cream,1.2,gold));
    turn(0,-3,0,.893,()=>beast(bird));
    for(const sign of [-1,1]){
      for(const k of [-1,1])turn(sign*155,k*168,sign*k*.74,.932,()=>path(cloud,cream,5));
      turn(sign*191,0,sign*tau/4,.67,()=>path(cloud,gold,7));
      turn(0,sign*204,Math.PI*(sign>0),.94,()=>path(cloud,cream,4));
    }
    for(const r of [244,232,214]){
      c.strokeStyle=r===232?blue:cream;c.lineWidth=r===232?14:4;c.strokeRect(-r,-r,2*r,2*r);
    }
    repeat(4,()=>{for(let x=-224;x<229;x+=28)path('M'+x+' -226 l12 -11 l12 11',gold,3);});
    repeat(4,()=>bloom(211,-211,.58));
  }
  function panel(i){
    const band=i>=8;
    const line=i===4||i===10?ruby:gold;
    if(!band){
      for(let k=-2;k<=2;k++){
        turn(0,k*81+29,0,1,()=>{
          path('M-184 36 Q-91 -46 0 36 Q91 -46 184 36 M-190 -38 Q-72 7 0 -39 Q72 7 190 -38',line,4);
          turn(-103,4,-.19,.95,()=>path(cloud,line,4));
          turn(103,4,.19,.95,()=>path(cloud,line,4));
        });
      }
      bloom(0,71,1.02);
      bloom(0,171,.64);
      for(const x of [-241,241]){c.fillStyle=cream;c.fillRect(x-4,-256,8,512);}
    }else{
      for(let x=-192;x<=192;x+=128){
        turn(x,50,0,1,()=>{
          path('M-64 118 Q-34 123 0 142 Q36 122 64 118 M-64 -166 Q-4 -196 64 -166',line,6);
          path('M-56 -37 Q-35 19 0 43 Q35 19 56 -37 Q0 -142 -56 -37Z',cream,3,i===9?ruby:blue);
          bloom(0,-28,.91);
          turn(0,66,0,.85,()=>path(cloud,cream,5));
        });
      }
    }
    for(const y of [-249,-223,212,241]){
      c.fillStyle=y===212||y===-223?line:cream;c.fillRect(-256,y,512,y===-223?12:6);
    }
  }
  function dress(){
    // Low contrast oblique weave. The mip chain takes the individual
    // threads away before they can shimmer in the wider street views.
    c.save();
    c.beginPath();c.rect(-256,-256,227,512);c.clip();
    c.fillStyle='#f6f6f6';c.fillRect(-256,-256,227,512);
    for(let y=-256;y<=256;y+=2){
      c.fillStyle='rgba(20,18,16,.067)';c.fillRect(-256,y,227,.82);
      const dx=y%6;
      for(let x=-262;x<-28;x+=6){
        c.fillStyle='rgba(5,4,4,.123)';c.fillRect(x+dx,y,2.36,1);
      }
    }
    for(let y=-222;y<310;y+=91)for(let x=-242;x<2;x+=118){
      turn(x,y,-.377,.82,()=>path(cloud,'rgba(55,43,41,.076)',2.25));
    }
    c.restore();
    // A flowering plum painted on a pale silk fan. Leave the rest of the
    // quadrant white, well clear of the sampling point for plain metal.
    turn(120,-128,0,1,()=>{
      disc(0,0,110,'#eaddb8','#bd864d',3);
      disc(0,0,98,null,'#b9a174',2);
      path('M-76 64 Q-18 60 4 -23 L48 -82 M-17 27 Q4 3 66 16 M-17 30 L-34 -24 L-26 -58','#674632',4);
      path('M26 -56 L3 -79 M45 12 L64 -11 M-29 -1 L-68 -37 M27 -57 L63 -49','#764531',2);
      for(const [x,y,a,r] of [[-37,46,-1,1],[4,-28,.2,.64],[37,10,.2,.6],[-39,-14,-.94,.49]]){
        turn(x,y,a,r,()=>path('M0 0 Q-38 -16 -21 -60 Q6 -41 0 0Z','#4d7767',1.7,'#648277'));
      }
      for(const [x,y,r] of [[12,-47,.52],[-34,-20,.42],[28,8,.57],[-5,-6,.34],[46,-68,.27],[64,-11,.26],[-26,-55,.31],[-63,-33,.39]]){
        turn(x,y,x*.084,r,()=>{
          repeat(5,()=>path(bud,'#a93f34',2.8,'#c95749'));
          disc(0,0,10,cream,ruby,2);
        });
      }
    });
  }
  for(let tile=0;tile<16;tile++){
    c.save();
    c.translate((tile%4)*512+256,Math.floor(tile/4)*512+256);
    c.beginPath();c.rect(-256,-256,512,512);c.clip();
    c.fillStyle='#'+grounds[tile].toString(16).padStart(6,'0');
    c.fillRect(-256,-256,512,512);
    if(tile===silk.plain){dress();c.restore();break;}
    c.globalAlpha=.152;
    for(let y=-256;y<=256;y+=32)for(let x=-256;x<=256;x+=32){
      path('M'+x+' '+(y-15)+' l15 15 l-15 15 l-15 -15 Z',cream,1.9);
      disc(x,y,2.1,cream);
    }
    c.globalAlpha=1;
    if(tile<4)standard(tile);
    else if(tile<14)panel(tile);
    else{
      for(const side of [-1,1]){
        for(let i=-12;i<=12;i++){
          path('M0 '+i*21+'l'+side*255+' -58',i%3?gold:cream,i%3?3:5);
        }
      }
      disc(0,-116,94,gold,cream,14);
      disc(0,-126,69,blue);disc(0,-119,35,ruby,cream,7);
    }
    for(let x=-256;x<=256;x+=3){
      c.fillStyle='rgba(255,236,184,.083)';c.fillRect(x,-256,1,512);
      c.fillStyle='rgba(48,15,0,.13)';c.fillRect(-256,x,512,1);
    }
    c.restore();
  }
  const map=new T.CanvasTexture(canvas);
  map.name='bianliang-court-brocade';
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=4;
  return map;
}
