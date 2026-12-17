import { CanvasTexture } from 'three/webgpu';
import { clamp, float, floor, fract, mix, step, texture, uv, vec2, vec3, vertexColor } from 'three/tsl';

// Silk ground, dark dye, and picked gold thread share one mipmapped atlas.
// Each pattern reads on both sides of the crossbar without mirrored writing.
let atlas;
function brocades() {
  if (atlas) return atlas;
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 576;
  const c = canvas.getContext('2d');
  if (!c) return null;
  c.lineJoin = c.lineCap = 'round';
  const silk = '#000000', gold = '#ff0000', ink = '#00ff00';
  const draw = (d, pen = gold, width = 4, fill = null) => {
    const p = new Path2D(d);
    if (fill) { c.fillStyle = fill; c.fill(p); }
    if (width > 0) { c.strokeStyle = pen; c.lineWidth = width; c.stroke(p); }
  };
  function circle(r, width = 3, pen = gold) {
    c.strokeStyle = pen; c.lineWidth = width;
    c.beginPath(); c.arc(0, 0, r, 0, 2 * Math.PI); c.stroke();
  }
  function turn(n, body) {
    c.save();
    for (let i = 0; i < n; ++i) { body(i); c.rotate(2 * Math.PI / n); }
    c.restore();
  }
  function cloud() {
    draw('M-85 21 Q-54 13 -46 -8 C-35 -40 12 -29 6 -5 C0 19 -23 4 -12 -4 M-85 21 Q-17 9 8 15 C29 19 55 11 46 -9 Q38 -27 23 -18 Q8 -11 24 0 Q37 6 30 -5 M44 -10 Q60 -35 79 -16 Q52 -21 58 -6', gold, 4);
    draw('M-32 -19 Q-23 -59 11 -48 Q27 -43 23 -22 M-25 -21 Q-15 -50 8 -39 Q22 -30 10 -19', gold, 3);
  }
  function bird() {
    draw('M-104 40 Q-53 12 -40 -3 Q-67 -32 -39 -49 Q-12 -63 16 -17 Q48 11 79 -13 Q55 26 13 24 Q-21 57 -54 48 L-26 23 Q-65 30 -104 40Z', gold, 4, gold);
    draw('M-42 -25 Q-30 -65 -3 -16 M-36 -11 Q-14 27 40 13 M-36 3 Q-16 30 16 19', ink, 4);
    draw('M-20 -18 Q-2 -106 84 -94 Q55 -78 43 -54 Q72 -60 98 -44 Q50 -41 30 -8 Q12 -26 -20 -18Z', gold, 4);
    for(let j=0;j<3;j++) draw('M'+(-13+j*12)+' -26 Q'+(7+j*9)+' -65 '+(52-j*9)+' -78', gold, 3);
    draw('M-43 -46 L-84 -35 L-41 -36', gold, 2, gold);
  }
  function flower(n) {
    turn(n, () => {
      draw('M0 -19 C-41 -51 -30 -87 0 -112 C30 -87 41 -51 0 -19 Z',gold,4);
      draw('M0 -29 Q-17 -65 0 -88 Q17 -65 0 -29Z',gold,3,gold);
      draw('M0 -18 L0 -63',ink,3);
    });
    circle(19, 7); circle(7, 8);
  }

  for (let i = 0; i < 4; ++i) {
    c.save(); c.translate(i * 512,0);
    c.fillStyle = silk; c.fillRect(0,0,512,576);
    c.globalAlpha=.255;
    for(let j=0;j<9;j++) for(let k=0;k<9;k++) {
      c.save(); c.translate(k*65+(j%2?0:32),j*65+31); c.scale(.31,.31); cloud(); c.restore();
    }
    c.globalAlpha=1;
    for (const [inset,pen,w] of [[20,ink,38],[9,gold,4],[32,gold,3],[45,gold,2]]) {
      c.strokeStyle=pen; c.lineWidth=w; c.strokeRect(inset,inset,512-2*inset,576-2*inset);
    }
    for(let k=0;k<2;k++){
      for(let x=19;x<=482;x+=28)draw('M'+x+' 25 h17 v-9 h-9 v4',gold,2.4);
      for(let y=27;y<=531;y+=28)draw('M25 '+y+' v17 h-9 v-9 h4',gold,2.4);
      c.translate(512,576); c.rotate(Math.PI);
    }
    c.translate(238,288);
    circle(145,11,ink); circle(146,5); circle(134,2);
    if(i===0)bird();
    if(i===1)flower(8);
    if(i===2){ c.save(); c.scale(1.34,1.34); cloud(); c.restore(); circle(106,2); }
    if(i===3){ c.save(); c.scale(.72,.72); flower(6); c.restore();
      turn(6,()=>draw('M0 -86 Q-11 -119 -30 -109 Q-45 -95 -21 -93 Q-14 -106 -25 -102 M0 -86 Q12 -122 35 -101',gold,4));
    }
    turn(2,()=>{
      c.save(); c.translate(0,-190); c.scale(.98,.75); cloud(); c.restore();
      draw('M-158 -205 V-145 H-139 V-182 H-100 V-205Z M173 -205 V-145 H154 V-182 H115 V-205Z',gold,4);
    });
    c.restore();
  }
  const image=c.getImageData(0,0,canvas.width,canvas.height);
  let seed=42672;
  for(let y=0;y<canvas.height;y++)for(let x=0;x<canvas.width;x++) {
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    image.data[(x+y*canvas.width)*4+2]=178+(seed>>>27)+(x%3?9:-13)+(y%3?5:-39);
  }
  c.putImageData(image,0,0);
  atlas=new CanvasTexture(canvas);
  atlas.name='song-brocade-cloud-bird-lotus';
  atlas.anisotropy=4;
  return atlas;
}

export function embroideredBanner(dye, anim) {
  const map = typeof document !== 'undefined' && typeof Path2D !== 'undefined' && brocades();
  if (!map) return dye;
  const pick = floor(fract(anim.x.mul(1.84)).mul(4));
  const coord = uv().mul(.994).add(.003).add(vec2(pick,0)).div(vec2(4,1));
  const thread = texture(map,coord);
  const isSilk = step(1.5,vertexColor().r);
  const hem = mix(dye.mul(.766),dye.mul(.241),thread.g);
  const gold = vec3(.894,.591,.229).mul(float(1).sub(clamp(dye.g,0,1).mul(.23)));
  const woven = mix(hem,gold,thread.r.mul(.865)).mul(thread.b.mul(1.234).add(.134));
  return mix(dye,woven,isSilk);
}
