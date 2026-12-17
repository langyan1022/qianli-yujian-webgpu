import { Float32BufferAttribute } from 'three/webgpu';

// Domestic animal forms in metres, facing +Z. The mask keeps horns, pupils
// and muzzle rigid while the neck bends and the ears flick independently.
export function hillsideGoat({ spherePart, loftSpine, taperedTube, joinParts }) {
  const parts = [], weights = [];
  const wool = (x,y,z) => .72 + .34 * Math.min(1,Math.max(0,(y-.295)/.32))
    + .038*Math.sin(z*46+x*36+y*25) - .032*Math.cos(x*125+z*71);
  const foot = (x,y) => .61 + .39 * Math.min(1, y / .29);
  const put = (neck, leg, ear, ...shapes) => {
    for (const g of shapes) {
      const { position,uv } = g.attributes;
      for (let i=0; i<position.count; i++) {
        const w = neck === -1 ? Math.min(1, uv.getY(i) * 1.65) : neck;
        weights.push(w,leg,ear);
      }
      parts.push(g);
    }
  };
  put(0,0,0,
    loftSpine([
      {z:-.356,y:.476,rx:.062,ry:.096}, {z:-.289,y:.49,rx:.135,ry:.144},
      {z:-.204,y:.506,rx:.153,ryBack:.151,ryBelly:.179},
      {z:-.11,y:.489,rx:.162,ryBack:.154,ryBelly:.181},
      {z:.023,y:.483,rx:.176,ryBack:.156,ryBelly:.194},
      {z:.143,y:.50,rx:.151,ryBack:.165,ryBelly:.184},
      {z:.22,y:.515,rx:.125,ry:.153}, {z:.279,y:.514,rx:.071,ry:.118},
    ],16,0xeee6d4,wool),
    taperedTube([[0,.535,-.309],[0,.59,-.399],[.012,.67,-.427]],
      [.043,.044,.009],8,7,0xe0d4bd,wool),
    taperedTube([[0,.52,-.326],[0,.562,-.404],[.008,.642,-.438]],
      [.025,.035,.003],7,5,0xa88d6d,wool),
  );
  put(-1,0,0,taperedTube([[0,.493,.127],[0,.559,.231],[0,.65,.31],[0,.732,.368],[0,.748,.403]],
    [.132,.127,.095,.07,.071],13,13,0xe9e1d0,wool,1.04));
  put(1,0,0,
    spherePart([.088,.102,.111],[0,.748,.408],0xf1ebdc,12,[.2,0,0],wool),
    loftSpine([
      {y:.736,z:.413,rx:.086,ry:.097},{y:.733,z:.457,rx:.075,ry:.088},
      {y:.702,z:.51,rx:.063,ry:.074},{y:.664,z:.562,rx:.051,ry:.053},
      {y:.643,z:.597,rx:.048,ry:.038},
    ],13,0xf2e9d3,wool),
    spherePart([.049,.024,.028],[0,.65,.608],0x756358,9,[.29,0,0]),
    spherePart([.039,.021,.039],[0,.613,.586],0xc9b398,9,[.16,0,0]),
    taperedTube([[0,.641,.529],[0,.577,.514],[.006,.489,.542]],[.032,.024,.003],7,8,0xc7b99b,wool,.77),
  );
  for(const s of [-1,1]) {
    put(1,0,0,
      // Ridged horn, dark socket, amber iris, horizontal pupil and nostril.
      taperedTube([[s*.038,.809,.39],[s*.052,.871,.367],[s*.079,.94,.295],[s*.1,.962,.206],[s*.119,.928,.145]],
        [.026,.024,.017,.011,.0018],8,15,0x948064,(x,y,z)=>.67+.26*Math.sin((z-y)*161)+.1*Math.sin(x*97)),
      spherePart([.016,.022,.031],[s*.075,.756,.474],0x836a4e,8,[.08,s*.48,0]),
      spherePart([.013,.013,.018],[s*.082,.757,.483],0xc08b44,8,[0,s*.48,0]),
      spherePart([.005,.005,.014],[s*.092,.758,.488],0x211b1a,7,[.04,s*.48,0]),
      spherePart([.0038,.0038,.0038],[s*.093,.763,.493],0xfff8df,5),
      spherePart([.009,.006,.005],[s*.021,.648,.631],0x2f251e,6,[0,s*.24,s*.48]),
      taperedTube([[s*.009,.631,.557],[s*.014,.572,.529],[s*.023,.511,.542]],
        [.015,.012,.0014],6,6,0xefe2c8),
      taperedTube([[s*.023,.624,.611],[s*.048,.632,.588],[s*.052,.646,.563]],
        [.0028,.003,.0008],4,5,0x4e3626),
    );
    put(1,0,s,
      taperedTube([[s*.055,.781,.395],[s*.117,.782,.351],[s*.172,.759,.30],[s*.194,.724,.273]],
        [.018,.034,.026,.002],8,8,0xd3c1a4,null,.62),
      taperedTube([[s*.076,.777,.397],[s*.13,.773,.353],[s*.183,.735,.294]],
        [.008,.021,.002],6,6,0xad7860,null,.59),
    );
    const a=s*.096, b=s*.105;
    put(0,1,0,
      taperedTube([[a,.523,.17],[a,.397,.129],[a,.334,.151],[a,.239,.203],[a,.194,.198],[a,.089,.207],[a,.042,.223]],
        [.069,.056,.034,.027,.021,.018,.021],8,13,0xe8decc,foot),
      taperedTube([[b,.51,-.251],[b,.413,-.223],[b,.329,-.162],[b,.247,-.217],[b,.184,-.29],[b,.08,-.271],[b,.044,-.245]],
        [.083,.081,.057,.033,.023,.017,.02],9,15,0xe4d8bf,foot),
      spherePart([.023,.03,.03],[b,.187,-.284],0xd4c9b2,7),
    );
    for (const [x,z] of [[a,.233],[b,-.239]]) {
      for (const side of [-1,1]) {
        put(0,1,0,spherePart([.0145,.022,.036],[x+side*.012,.022,z],0x483b32,7,[.105,.093*side,0]));
      }
    }
  }
  const goat = joinParts(parts);
  goat.setAttribute('aBrowse', new Float32BufferAttribute(weights,3));
  return goat;
}
