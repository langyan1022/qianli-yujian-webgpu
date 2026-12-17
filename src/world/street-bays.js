import {streetProfile,gridStrip} from './street-pieces.js';
import {carve, cedar, dark, bark, brass} from './river-craft.js';

export const storey=3.384, loft=2.683, doorHeight=2.308;
export const roofSpec={rd:4.172,rw:4.542,roofRise:1.356,overhang:.433};
export const face=1.734, edge=2.178;
const walnut=0x67412f,ash=0x755544,black=0x30221c;
const green=0x43544c,pale=0xa3764d,iron=0x49372c;
const sides=[-1,1];

export function streetWalls(upper=false){
  return carve(({box})=>{
    const h=upper?loft:storey;
    // Side and rear bays. The front is open all the way to the shelves.
    for(const s of sides)box(.132,h,3.388,0xf8f4e7,s*edge,h/2,0);
    box(4.289,h,.12,0xe5d9c4,0,h/2,-1.668);
    if(upper)box(4.288,h,.128,0xfff9e6,0,h/2,1.642);
  });
}

export function houseCourse(){
  return carve(({block,box})=>{
    for(const k of sides){
      block(.204,.232,3.452,0x8a8579,k*edge,.116,.024,.012);
      for(const t of sides){
        block(.246,.118,.236,0x827a6d,k*edge,.061,t*face,.013);
        block(.215,.111,.21,0x9d9282,k*edge,.174,t*face,.011);
      }
      box(4.124,.184,.2,0x726f66,0,.092,k*1.698);
    }
  });
}

function jamb({box},x,y,z,w,h,d,tone=dark) {
  for(const s of sides){
    box(w+.086,.082,d,tone,x,y+s*h*.5,z);
    box(.076,h,d,tone,x+s*w*.5,y,z);
  }
}

export function streetPost(upper=false){
  const h=upper?loft:storey;
  return carve(kit=>{
    const {box,span}=kit;
    box(4.399,.182,3.515,black,0,h+.053,0);
    box(4.403,.098,3.528,0x442b1e,0,h-.089,0);
    // The side rail runs continuously even on party walls. Rear shutters
    // are smaller than the street-facing lattice panels.
    for(const s of sides){
      const x=s*edge;
      for(const k of sides){
        box(.168,h,.166,bark,x,h/2,face*k);
        box(.138,h,.128,walnut,x,h/2,k*.593);
        if(k>0)box(.085,.098,3.447,walnut,x+s*.054,h-.359,0);
        span([x,h-.694,k*face],[x,h-.026,k*2.119],.086,.106,cedar);
        box(.184,.112,.683,walnut,x,h-.059,k*1.966);
        if(s>0){
          box(4.529,.165,.173,bark,0,h-.177,k*face);
          box(4.48,.074,.1,ash,0,h-.044,k*face);
        }
        box(.137,h,.151,walnut,1.008*s,h/2,k*face);
      }
      box(.122,.138,3.441,walnut,x+s*.039,.284,0);
      box(.093,.111,3.435,ash,x+s*.055,.942,0);
      const cy=upper?1.541:1.902;
      jamb(kit,s*1.536,cy,-1.764,.91,.873,.087);
      box(.066,.794,.084,walnut,s*1.536,cy,-1.774);
      box(.92,.052,.092,walnut,s*1.536,cy,-1.78);
      // A recessed ventilation window between the centre uprights.
      const ox=s*2.261;
      for(const v of sides){
        box(.087,.068,1.14,dark,ox,cy+.436*v,0);
        box(.078,.831,.054,bark,ox,cy,.543*v);
      }
      box(.085,.056,1.081,bark,ox,cy,0);
      box(.091,.84,.062,bark,ox,cy,0);
    }
    if(upper){
      box(4.41,.144,.132,bark,0,.323,face);
      box(4.408,.126,.159,bark,0,.74,face);
      for(const [x,w] of [[-1.567,.95],[0,1.823],[1.567,.95]]){
        jamb(kit,x,1.458,1.769,w,1.302,.119);
        box(w,.061,.124,bark,x,1.838,1.778);
        box(w,.06,.126,walnut,x,1.104,1.778);
        box(.058,1.246,.133,bark,x,1.454,1.778);
      }
    }else{
      // The door header sits above a standing adult even on narrow plots.
      box(4.259,.143,.184,dark,0,doorHeight+.081,face);
      box(4.253,.522,.133,green,0,2.712,face-.041);
      box(4.335,.121,.141,bark,0,3.021,face);
      box(4.38,.074,.18,cedar,0,2.994,face);
      box(4.331,.057,.158,walnut,0,2.469,face);
      for(const s of sides)box(.186,.182,.206,ash,s*1.008,.122,face);
      box(4.404,.102,3.401,0x5b402d,0,.049,0);
      box(4.409,.104,.154,ash,0,.175,-face);
    }
  });
}

export function screens(upper=false){
  return carve(({box})=>{
    const cy=upper?1.541:1.902;
    for(const s of sides){
      box(.887,.834,.044,0x786344,1.537*s,cy,-1.75);
      box(.036,.856,1.05,0x766449,2.261*s,cy,0);
    }
    if(upper){
      for(const [x,w] of [[-1.567,.95],[0,1.823],[1.567,.95]]){
        box(w-.018,1.28,.044,0xad9066,x,1.458,1.738);
      }
    }
  });
}

export function upperLattice(){
  return carve(({box,span,post})=>{
    for(const [x,w,n] of [[-1.567,.95,6],[0,1.823,12],[1.567,.95,6]]){
      for(let i=1;i<n;i++){
        const dx=x+w*(i/n-.5);
        if(i!==n/2)box(.022,1.197,.035,walnut,dx,1.458,1.776);
      }
      for(let i=0;i<n;i++){
        const dx=x+w*((i+.5)/n-.5);
        for(const s of sides)span([dx,1.956,1.79],[dx+w/n*.51*s,1.852,1.79],.018,.018,ash);
      }
      for(let j=0;j<3;j++)box(w,.021,.026,walnut,x,1.237+j*.211,1.783);
    }
    for(const s of sides){
      for(let i=1;i<8;i++)box(.032,.796,.025,walnut,s*2.275,1.541,(i-4)*.133);
      for(let i=1;i<6;i++)box(.022,.814,.034,dark,1.536*s+(i-3)*.145,1.541,-1.762);
      for(const x of [.314,.878,1.488,2.112]){
        post(.034,.481,ash,s*x,.443,2.105,6);
        post(.046,.078,pale,s*x,.606,2.105,6);
        box(.071,.119,.387,walnut,s*x,.215,1.969);
      }
    }
    box(4.401,.062,.094,bark,0,.728,2.105);
    box(4.358,.056,.069,cedar,0,.341,2.104);
  });
}


// Keep the same contour, wall openings, plaques and roof shells for the
// opposite riverbank. Only the internal partitions and fine woodwork go.
export function farJoinery(upper=false){
  return carve(({box})=>{
    const h=upper?loft:storey;
    for(const s of sides){
      for(const k of sides)box(.17,h,.164,bark,s*edge,h/2,face*k);
      box(4.493,.251,.174,bark,0,h-.14,face*s);
      box(.116,.173,3.442,bark,s*2.244,h-.148,0);
      box(.124,.148,3.437,walnut,s*2.244,.332,0);
      box(.138,h,.149,bark,s*1.004,h*.5,face);
      box(.112,h,.106,bark,s*2.24,h/2,.593*s);
    }
    if(upper){
      for(const y of [.726,1.183,2.117])box(4.336,.109,.191,bark,0,y,face);
      box(4.836,.099,.67,0x555550,0,-.106,2.003,.35);
    }else{
      box(4.233,.824,.183,green,0,2.719,face);
      box(4.332,.23,.141,greyTone,0,.117,1.69);
      box(4.331,.156,.138,bark,0,2.368,face);
      box(4.491,.272,3.453,dark,0,h+.013,0);
    }
  });
}

const greyTone=0x766f62;
export function farCounter(){
  return carve(({box})=>{
    box(4.088,.837,.628,walnut,0,.471,1.397);
    box(4.168,.096,.74,pale,0,.907,1.396);
    box(4.114,1.42,.122,0x2b1d17,0,1.613,.261);
    for(const x of [-1.578,1.578])for(const y of [1.334,1.769,2.198]){
      box(1.022,.051,.376,bark,x,y,1.447);
    }
  });
}

export function distantShade(){
  return carve(({panel})=>{
    panel(4,2,(u,v)=>[(u-.5)*4.272,3.143-v*.162-.041*Math.sin(Math.PI*u),1.8+v*1.224],0xffffff);
    panel(8,1,(u,v)=>[(u-.5)*4.272,2.981-v*.121-.041*Math.sin(Math.PI*u),3.024],0xf1e9d1);
  });
}

export function doorLeaves(){
  return carve(kit=>{
    const {box,post,span}=kit;
    box(4.232,2.243,.116,0x543328,0,1.179,1.642);
    for(const s of sides){
      const x=s*1.585;
      jamb(kit,x,1.622,face+.018,.984,1.09,.1);
      box(.934,.998,.053,0x322019,x,1.622,face);
      box(.096,2.2,.113,walnut,s*.842,1.205,face);
      for(let i=-3;i<=3;i++)box(.041,.992,.056,ash,x+i*.119,1.623,1.779);
      for(const v of sides)box(.934,.063,.068,bark,x,1.622+.288*v,1.781);
      box(.781,2.192,.089,walnut,s*.419,1.206,1.724);
      for(let i=0;i<4;i++)box(.172,2.042,.025,i%2?0x703e28:0x623827,s*(.128+i*.195),1.226,1.779);
      for(const y of [.257,1.199,2.177])box(.768,.092,.067,black,s*.417,y,1.801);
      box(.144,.152,.039,iron,s*.177,1.219,1.846);
      span([s*.178,1.236,1.843],[s*.178,1.236,1.911],.043,.037,brass,8);
      post(.035,.136,brass,s*.178,1.178,1.905,8);
    }
    box(4.321,.128,.216,black,0,.138,face);
    box(1.978,.082,.257,walnut,0,2.266,face);
  });
}

export function balconyRoof(){
  return carve(({box,panel})=>{
    for(const s of sides){
      const hood=(u,v)=>[(u-.5)*5.018,-.201+.334*v**1.43+.096*Math.abs(2*u-1)**3,s*(2.34-.634*v)];
      panel(12,5,hood,0x5e6260);
      box(4.89,.087,.099,0x403e3c,0,-.221,s*2.322);
      box(4.75,.068,.115,0x534436,0,-.287,s*2.238);
      for(let i=0;i<25;i++)box(.069,.063,.337,0x715340,(i-12)*.183,-.224,s*2.123,-s*.23);
    }
  });
}

export function cabinet(){
  return carve(({box,block})=>{
    // Built into the plot. The end of the counter stays behind the
    // collision line, keeping the entire public pavement passable.
    box(4.118,.793,.612,walnut,0,.505,1.397);
    block(4.183,.086,.751,0x95603b,0,.913,1.391,.013);
    box(3.996,.091,.698,black,0,.154,1.384);
    box(4.166,.062,.065,0x8b5533,0,.846,1.719);
    for(let i=0;i<4;i++){
      const x=(i-1.5)*.965;
      box(.844,.491,.041,bark,x,.518,1.714);
      box(.702,.362,.024,walnut,x,.511,1.746);
      box(.935,.056,.076,black,x,.241,1.736);
    }
    for(let i=0;i<=4;i++)box(.074,.683,.096,black,(i-2)*.965,.52,1.731);
    box(3.871,2.255,.084,black,0,1.238,-1.497);
    for(let i=0;i<4;i++){
      const x=(i-1.5)*.995;
      box(.083,2.212,.397,bark,x,1.229,-1.257);

    }
    for(const y of [.243,.776,1.278,1.802,2.315]){
      box(3.924,.058,.469,walnut,0,y-.029,-1.237);
      box(3.931,.036,.026,pale,0,y-.038,-.994);
    }
    for(const s of sides){
      box(.377,2.207,.379,walnut,s*1.73,1.234,-1.269);
      box(.969,1.291,.123,black,1.565*s,1.593,1.079);
      for(const y of [1.37,1.798,2.214])box(1.01,.048,.415,walnut,s*1.578,y-.024,1.341);
      for(let j=0;j<4;j++){
        const y=(j+.5)*.517+.18;
        box(.263,.445,.114,cedar,s*1.721,y,-1.044);
        box(.055,.052,.064,brass,s*1.721,y,-.958);
      }
    }
  });
}

export function rackTrim(){
  return carve(({box,span})=>{
    for(const s of sides){
      for(let i=0;i<4;i++){
        const x=s*(1.218+i*.225);
        box(.14,.046,.134,0x845536,x,2.636,1.792);
        box(.034,.339,.147,ash,x,2.712,1.79);
      }
      for(const y of [1.318,1.752,2.167])box(1.01,.026,.052,0x996f46,s*1.578,y,1.555);
      for(const x of [.573,1.527])span([s*x,.801,1.784],[s*x,.733,1.784],.029,.025,brass,8);
      for(let i=1;i<=8;i++)box(.062,.856,.027,i%2?bark:walnut,s*(.038+i*.231),.532,1.748);
      box(.059,.92,.148,0x724e35,s*2.015,1.664,1.557);
      box(.081,.91,.132,0x75492b,s*1.136,1.67,1.564);
    }
    box(2.229,.641,.146,black,0,2.714,1.812);
    for(const y of [2.424,3.004])box(2.254,.048,.142,0xa27439,0,y,1.854);
    for(const x of [-1.081,1.081])box(.053,.617,.143,0x916137,x,2.716,1.854);
  });
}

export function awningRails(){
  return carve(({span,box})=>{
    for(const s of sides){
      const x=s*2.02;
      span([x,2.387,1.764],[x,2.966,2.782],.064,.078,bark);
      span([x,3.082,1.777],[x,2.921,3.021],.073,.069,walnut);
      box(.129,.49,.143,dark,x,2.828,1.759);
      box(.172,.089,.193,cedar,x,2.907,1.769);
      for(let i=0;i<3;i++){
        const z=2.851+i*.057;
        span([x-.054,2.98-.009*i,z],[x+.059,2.98-.009*i,z],.014,.013,pale,6);
      }
    }
    span([-2.205,2.946,2.965],[2.205,2.946,2.965],.044,.045,bark,8);
    span([-2.212,3.102,1.816],[2.212,3.102,1.816],.053,.054,bark,8);
  });
}

export function clothCanopy(){
  const profile=[];
  let first=0;
  const geom=carve(({panel})=>{
    // PlaneGeometry uses the reverse winding to roof-carpentry. Both
    // edges of the scallop keep the very same folds as the canopy.
    function cloth(u,v,step,down,...args){
      panel(u,v,...args);
      gridStrip(profile,first,v,u,true,step,down);
      first+=(u+1)*(v+1);
    }
    const {sin,cos,PI}=Math;
    const edge=(u,v=1)=>[(u-.5)*4.272,
      3.143-v*.162-.049*sin(PI*v)-.041*sin(PI*u)+.023*cos(PI*16*u)*sin(v*PI*.832),1.8+v*1.224];
    const scallop=(u,v)=>{
      const [x,y,z]=edge(u);
      return [x,y-v*(.096+.045*sin(8*PI*u)**2),z+.017*v*sin(u*16*PI)];
    };
    cloth(48,9,2,3,edge,0xffffff, (u,v,i,k,dye)=>dye.multiplyScalar(.92+.078*cos(16*PI*u)+.054*v));
    cloth(48,3,2,3,scallop,0xebe2cc);
    cloth(48,1,2,1,(u,v)=>{
      const [x,y,z]=scallop(u,.918+.061*v);return [x,y,z+.007];
    },0xffcf75);
    for(const u of [0,.988])cloth(2,9,2,3,(t,v)=>{
      const [x,y,z]=edge(u+t*.012,v);return [x,y+.009,z];
    },0xffda9d);
  });
  streetProfile(geom,169,profile);
  return geom;
}

export function rollGate(){
  return carve(({box})=>{
    box(4.104,2.117,.089,0x553c29,0,-1.069,1.842);
    for(let i=0;i<21;i++){
      const y=-.064-i*.1;
      box(4.086,.096,.037,i%3?0xa47849:0x96683f,0,y,1.902);
      box(4.087,.014,.036,walnut,0,y+.042,1.912);
    }
    box(4.202,.087,.14,dark,0,-2.164,1.873);
    for(const x of [-1.736,-.912,.912,1.736])box(.056,2.131,.041,bark,x,-1.093,1.94);
  });
}

export function closedBay(){
  return carve(({box})=>{
    box(4.228,2.171,.119,dark,0,1.202,1.683);
    for(let k=0;k<10;k++){
      const x=(k-4.5)*.407;
      box(.382,2.114,.081,k%2?0x885633:0x794927,x,1.193,1.754);
      for(const y of [.248,1.88])box(.288,.133,.061,bark,x,y,1.806);
    }
    for(const y of [.451,1.713])box(4.117,.132,.081,black,0,y,1.828);
    box(4.151,.101,.171,ash,0,.146,1.736);
    box(2.211,.634,.142,bark,0,2.716,1.832);
  });
}
