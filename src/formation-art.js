const TAU = 2 * Math.PI;

// A single painted rim for the scroll, the capital, the island and the
// valley. The WebGL valley keeps its own cinnabar and amber palette.
export function paintDial(warm = false) {
  const canvas = document.createElement('canvas');
  const w = canvas.width = canvas.height = 2048;
  const c = canvas.getContext('2d');
  c.translate(w/2, w/2);
  c.scale(w/1024, w/1024);
  const wash = c.createRadialGradient(0,0,0,0,0,506);
  const tones = warm
    ? ['52,11,9','61,22,13','55,14,7','58,17,9','80,28,14','173,55,19']
    : ['6,30,41','6,31,43','4,25,38','4,29,42','6,47,57','27,143,135'];
  const stops = [[.22,0],[.42,.23],[.60,.88],[.74,.88],[.88,.74],[1,0]];
  stops.forEach(([radius, alpha],i) => wash.addColorStop(radius, `rgba(${tones[i]},${alpha})`));
  c.fillStyle=wash;
  c.fillRect(-512,-512,1024,1024);
  function arc(r,a,b,width,col) {
    c.beginPath(); c.arc(0,0,r,a,b);
    c.lineWidth=width; c.strokeStyle=col; c.stroke();
  }
  const gold=warm?'#fff0b7':'#ffe69b', jade=warm?'#ffaa64':'#87fff0';
  for(const r of [332,352,360,406,437,443]) arc(r,0,TAU,r===437?3:1.6,r===352?jade:gold);
  for(let i=0;i<192;i++) {
    c.rotate(TAU/192);
    c.fillStyle=i%4 ? (warm?'#e3a062':'#91c8bc') : gold;
    c.fillRect(-1,410,2,i%4?7:i%8?15:23);
  }
  // Twelve time branches, abbreviated cloud curls and four cardinal lozenges.
  c.fillStyle=gold;
  c.font='bold 32px KaiTi, STKaiti, serif';
  c.textAlign='center'; c.textBaseline='middle';
  for(const branch of '子丑寅卯辰巳午未申酉戌亥') {
    c.fillText(branch,0,-382);
    for(const side of [-1,1]){
      c.save(); c.scale(side,1);
      c.beginPath(); c.moveTo(23,-380); c.bezierCurveTo(51,-397,60,-355,93,-372);
      c.bezierCurveTo(61,-367,64,-395,45,-388); c.quadraticCurveTo(35,-383,45,-379);
      c.lineWidth=2; c.strokeStyle=jade; c.stroke(); c.restore();
    }
    c.rotate(TAU/12);
  }
  // Cut the eight trigrams into the inner bevel of the same clock face.
  // The centre stays clear right through the player's flight path.
  c.fillStyle = gold;
  for (const mask of [7,6,2,4,0,1,5,3]) {
    for (let i=0;i<3;i++) {
      const y = -294-i*11;
      if (mask & (1<<i)) c.fillRect(-28,y,56,5);
      else {
        c.fillRect(-28,y,23,5);
        c.fillRect(5,y,23,5);
      }
    }
    for (const side of [-1,1]) {
      const center = -Math.PI/2+side*.22;
      arc(303,center-.10,center+.10,1.5,jade);
    }
    c.rotate(TAU/8);
  }
  c.shadowBlur=9*w/1024; c.shadowColor='#ffc253';
  for(let i=0;i<8;i++) {
    c.rotate(TAU/8);
    arc(452,-.31,.31,2,jade);
    c.strokeStyle=gold; c.lineWidth=3;
    c.beginPath(); c.moveTo(0,504); c.lineTo(-16,456); c.lineTo(0,432); c.lineTo(16,456); c.closePath(); c.stroke();
    c.fillRect(-2,445,4,36);
  }
  return canvas;
}
