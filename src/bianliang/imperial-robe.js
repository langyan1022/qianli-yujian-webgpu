import { silk } from './imperial-brocade.js';
import { courtRobes } from '../song-court-colours.js';

const {sin,cos,sign,abs,PI}=Math,tau=2*PI;
const ink=0x191920,selvedge=0x242329,black=0x0e0d11;
const red=courtRobes.emperor,fold=0x821c17,piping=0x671414,lining=0xefdfbd;

// Rings describe a cloth shell in metres. Keep a small radius at corners
// so grazing light models a folded edge rather than a painted line.
function rings(w,n,rows,sample){
  w.sheet(n,rows.length-1,silk.weave,(u,v)=>{
    const a=(u-.5)*tau,j=Math.round(v*(rows.length-1));
    return sample(sin(a),cos(a),rows[j],a,j);
  });
}
function soft(x,p=.613){return sign(x)*abs(x)**p;}

// The two levels in the Song portraits are the low forehead fold and a
// higher, square back. The wings leave the rear just above the ears.
// Dimensions are estimated from the silhouette, not ceremonial regulations.
export function futou(kit,parent){
  const w=kit.piece(parent,'court-black-gauze-futou',0,true);
  const crown=[
    // Height, half width, forward edge, rear edge, dye, drop behind ears
    [.04,.093,.102,-.117,black,.057],
    [.041,.101,.107,-.121,black,.057],
    [.045,.103,.108,-.123,selvedge,.057],
    [.049,.101,.108,-.123,ink,.055],
    [.096,.104,.125,-.129,ink,.024],
    [.131,.105,.135,-.131,ink,.002],
    [.14,.104,.134,-.131,selvedge,0],
    [.146,.101,.13,-.131,ink,0],
    [.148,.095,.123,-.131,ink,0],
    [.148,.094,.04,-.131,black,0],
    [.15,.093,.036,-.131,ink,0],
    [.187,.092,.038,-.126,ink,0],
    [.194,.089,.037,-.122,selvedge,0],
    [.197,.083,.031,-.117,ink,0],
    [.198,0,-.043,-.043,ink,0],
  ];
  rings(w,36,crown,(s,c,[y,r,fore,aft,dye,drop])=>[
    r*soft(s,.738),y+.048-drop*(1-c)*.685,
    (fore+aft+(fore-aft)*soft(c,.729))*.5,dye,
  ]);
  for(const k of [-1,1]){
    // Black gauze stretched over a narrow frame, rounded only at the tips.
    const wing=[[.066,.013,.009],[.108,.0136,.0055],[.234,.0133,.0045],[.43,.0131,.0038],
      [.489,.013,.0035],[.496,.0112,.0033],[.501,.0068,.0025],[.503,0,0]];
    rings(w,12,wing,(s,c,[x,h,t])=>[
      k*x,.046+soft(s,.745)*h,-.077-x*.041+t*soft(c,.556),s>.78?selvedge:ink,
    ]);
    w.rod([k*.089,.046,-.081],[k*.114,.046,-.082],.015,black,.014,.018);
  }
  // Fill the nape between the ear line and the collar. This patch shares
  // the head's rotation so that the ties stay tucked in when looking aside.
  rings(w,24,[
    [-.088,.064,-.012,0x7e5643],[-.052,.068,-.012,0x946853],
    [-.034,.07,-.011,0x653e2f],[-.022,.074,-.011,0x302421],
    [.01,.076,-.01,0x21191a],[.042,.088,-.004,0x21191a],[.096,.088,-.004,ink],
  ],(s,c,[y,r,z,dye])=>[
    (r+(y>-.052&&y<.025?.008*Math.min(1,Math.max(0,.5-2*c)):0))*s,
    y-.013*c,z+c*r*(c>0&&y>-.028?.68:1),dye,
  ]);
  // The crowd model's neck ties were part of the same atlas as its old
  // hat. Short folded ends now follow the new knot instead of the collar.
  for(const k of [-1,1]){
    w.sheet(6,5,silk.weave,(u,v)=>[
      k*(.026+.033*v+.035*(u-.5)),.014-.11*v+.009*(1-u),
      -.091-.016*sin(PI*v)-.009*v+.005*cos(tau*u),u===0?selvedge:ink,
    ]);
  }
  // Small, tapered tufts below the existing moustache and chin.
  for(let i=-9;i<=9;i++){
    const f=i/9;
    w.sheet(5,5,silk.plain,(u,v)=>{
      const rad=(1-.975*v)*.0078;
      const y=-.078-(.101-.041*f*f+.008*sin(i*5.119))*v;
      const tint=v<.15?0x6e5346:v<.32?0x47362e:i%3===0?0x342421:0x241a19;
      return [f*(.037-.029*v)+.0023*sin(i+4*v)+sin(tau*u)*rad,y,
        .088-.015*f*f+.076*(1-(1-v)**2.1)+.003*v+rad*cos(tau*u),tint];
    });
  }
  const mesh=w.finish();
  mesh.position.set(0,2.964,-.332);
  return mesh;
}

// A seated broad-sleeved round-necked robe has a continuous body, a
// double return of the belt and two sleeves hanging well past the wrists.
function tunic(w){
  rings(w,42,[
    [2.225,.248,.242,-.351,fold],[2.289,.247,.234,-.365,red],
    [2.352,.217,.206,-.372,red],[2.419,.215,.204,-.371,red],
    [2.526,.211,.196,-.368,fold],[2.572,.224,.209,-.376,red],
    [2.692,.236,.196,-.38,red],[2.77,.215,.163,-.381,red],
    [2.819,.184,.135,-.372,red],[2.85,.13,.12,-.365,red],
    [2.861,.076,.081,-.356,piping],
  ],(s,c,[y,rx,rz,z,dye],a)=>{
    const pull=Math.max(0,1-Math.abs(y-2.511)*3.14);
    const edge=.0031*sin(a*13+7*y)+.0063*sin(a*9-5*y)+pull*.009*cos(a*14+32*y);
    return [(rx+edge)*s,y-.019*Math.max(c,0)**2,z+(rz+edge)*c,dye];
  });
  rings(w,32,[
    [2.826,.066,0x87573f],[2.921,.067,0xb6856c],
  ],(s,c,[y,r,dye])=>[r*s,y,-.344+c*r,dye]);
  // Neckline follows the shoulder slope. Ivory lining just above the red.
  rings(w,40,[
    [2.835,.14,piping],[2.848,.136,fold],[2.86,.116,red],[2.864,.106,piping],
    [2.867,.098,lining],[2.879,.09,lining],[2.883,.085,0xd2be9e],[2.889,.065,0xb69d79],
  ],(s,c,[y,r,dye])=>[s*r,y-.027*c,-.356+c*r*1.127,dye]);
  for(const upper of [false,true]){
    rings(w,44,[
      [-.025,.212,0x5b1e13],[-.023,.224,0xbe6740],[-.019,.228,0x8b3118],
      [.017,.228,0xac4120],[.021,.229,0xca7544],[.024,.212,fold],
    ],(s,c,[h,r,dye])=>[
      r*s,(upper?2.524:2.436)+h+(upper?.019:-.024)*c,-.37+(r-.009)*c,dye,
    ]);
  }
  for(const side of [-1,1]){
    for(const a of [.429,.798]){
      w.sheet(8,4,silk.plain,(u,v)=>{
        const t=a+(u-.5)*.22,edge=.005*sin(u*PI)*sin(v*PI);
        return [side*(.23+edge)*sin(t),2.437-.024*cos(t)+.046*(v-.5),
          -.37+(.222+edge)*cos(t),u===0||u===1||v===0||v===1?0xb0773d:0xc4c69a,0,.265];
      });
    }
  }
}

function sleeves(w,side){
  // Inner seam, outside fold, front and back. The seam runs inwards at
  // the joined hands and opens out again as the silk spills over a knee.
  const rows=[
    [2.819,.093,.154,-.294,-.411],
    [2.802,.096,.207,-.254,-.487],
    [2.737,.094,.269,-.207,-.531],
    [2.59,.124,.326,-.153,-.564],
    [2.491,.16,.352,-.096,-.549],
    [2.448,.126,.371,-.017,-.531],
    [2.424,.064,.379,.061,-.489],
    [2.395,.022,.384,.121,-.424],
    [2.359,.048,.387,.19,-.359],
    [2.322,.074,.392,.243,-.293],
    [2.286,.143,.397,.287,-.222],
    [2.25,.194,.404,.321,-.172],
    [2.188,.235,.411,.328,-.102],
    [2.114,.254,.427,.327,-.064],
    [1.962,.26,.438,.339,-.012],
    [1.858,.263,.43,.337,.02],
    [1.793,.272,.394,.331,.081],
    [1.77,.29,.349,.299,.182],
    [1.776,.316,.332,.258,.242],
  ];
  function pleat(t,j,hem=0){
    const [y,inner,outer,front,back]=rows[j];
    const f=.5-.5*cos(t),b=sin(t);
    const ripple=.012*sin(7*t+j*.243+side*.331)+.006*sin(t*13-j*.291)+.003*cos(t*16+j*.162);
    const weight=Math.min(j*.27,1)*Math.min(1,(rows.length-1-j)*.48);
    const x=inner+(outer-inner)*f+weight*ripple;
    const drape=soft(b,.73)+.701*Math.max(0,1-5*f)*Math.min(1,Math.max(0,(j-5)*.376));
    const z=(back+front)*.5+(front-back)*.5*drape+weight*ripple*b;
    return [side*(x-hem),y+(.015*sin(t*4-j*.515)+.006*side*cos(t))*weight,z+hem];
  }
  w.sheet(38,rows.length-1,silk.weave,(u,v)=>{
    const j=Math.round(v*(rows.length-1)),a=tau*u;
    const shade=sin(7*a+j*.243)+.76*sin(a*13-j*.291);
    return [...pleat(a,j),sin(a)<-.1||j>16||shade<-.95?fold:red];
  });
  // The white selvedge follows the actual folds, including the hand opening.
  w.sheet(3,rows.length-8,silk.plain,(u,v)=>{
    const j=7+Math.round(v*(rows.length-8));
    return [...pleat(.103+.176*u,j,.005),u===1?piping:lining];
  });
}

export function seatedRobe(kit,parent){
  const w=kit.piece(parent,'court-round-collar-robe',0,true);
  tunic(w);
  for(const side of [-1,1]){
    sleeves(w,side);
    // Rounded black shoes show only at the very bottom of the hem.
    rings(w,18,[
      [1.716,.061,.121,0xbbab8d],[1.724,.079,.151,0xbeb49f],
      [1.737,.081,.153,black],[1.759,.078,.142,ink],[1.778,.061,.085,black],[1.81,.048,.063,black],
    ],(s,c,[y,rx,rz,dye])=>[side*(.183+c*.023)+s*rx,y+.015*Math.max(0,c)**4,.19+c*rz,dye]);
  }
  // A hint of the undyed undersleeve between the two hands.
  rings(w,30,[
    [2.323,.115,.021,0xbea97d],[2.346,.084,.033,0xdeca9e],
    [2.376,.048,.025,lining],[2.397,.027,.013,0xc9ad81],
  ],(s,c,[y,r,d,dye])=>[s*r,y+.009*s,(2.42-y)*1.56+.004+c*d,dye]);
  return w.finish();
}
