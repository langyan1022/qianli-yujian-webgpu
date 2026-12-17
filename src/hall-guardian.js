import * as T from 'three/webgpu';
import {architecturalMesh} from './world/architectural-mesh.js';

const {PI,sin,cos,pow}=Math, sides=[-1,1];
const lacquer=0x913022, cheek=0xb64929, lip=0x69201a, black=0x291e1b, hair=0x372422;
const robe=0x29504c,lapis=0x1c383c,leaf=0xdba64e,gilt=0xc78d3f,bronze=0x895928;
const orb=new T.SphereGeometry(1,16,12),seed=new T.SphereGeometry(1,9,6);
const plate=new T.CylinderGeometry(1,1,1,40);
const cone=new T.CylinderGeometry(.12,1,1,8);
const band=new T.TorusGeometry(1,.077,6,42);

function brushes(m){
  function oval(colour,x,y,z,w,h,d,roll=0,yaw=0,pitch=0){
    m.part(w+h+d<.227?seed:orb,colour,x,y,z,w,h,d,pitch,yaw,roll);
  }
  function sweep(colour,r,points,segments=10){
    const path=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
    m.surface(new T.TubeGeometry(path,segments,r,6,false),colour);
  }
  function disc(colour,x,y,z,r,h=.056){
    m.part(plate,colour,x,y,z,r,h,r,PI*.5);
  }
  return {oval,sweep,disc};
}

// The face is built in a relief frame in front of a circular nimbus.
// The brows, eyelids, upright eye, hair and crown share the same anchor.
function face(m){
  const {oval,sweep,disc}=brushes(m);
  disc(bronze,0,.093,-.303,.594);
  disc(leaf,0,.093,-.267,.558,.022);
  disc(0xac662f,0,.093,-.248,.482,.021);
  for(let i=0;i<32;i++){
    const a=2*PI*i/32;
    oval(gilt,.559*cos(a),.093+.559*sin(a),-.244,.027,.026,.011);
    const r=i%2?.664:.708;
    m.part(cone,i%2?bronze:gilt,r*cos(a),.093+r*sin(a),-.302,.039,(r-.559)*2,.024,0,0,a-PI/2);
  }
  oval(black,0,.019,-.053,.27,.312,.212);
  oval(lacquer,0,0,.006,.219,.255,.197);
  oval(cheek,0,-.061,.084,.18,.168,.147);
  for(const f of sides){
    oval(cheek,f*.217,-.013,.009,.066,.104,.044,-f*.06);
    m.part(band,leaf,f*.231,-.121,.063,.044,.058,.052);
    oval(lip,f*.098,.019,.17,.099,.052,.049,f*.243);
    oval(0xdbc289,f*.092,.014,.192,.061,.028,.028,f*.283);
    oval(black,f*.083,.014,.219,.018,.023,.011);
    oval(0xffdda2,f*.077,.022,.229,.005,.005,.004);
    oval(cheek,f*.119,-.055,.138,.071,.048,.06,f*.16);
    oval(lacquer,f*.032,-.04,.236,.032,.023,.028);
    oval(lip,f*.028,-.05,.254,.011,.01,.011);
    sweep(black,.024,[[f*.016,.043,.207],[f*.076,.071,.213],[f*.165,.106,.166],[f*.216,.145,.121]]);
    sweep(0x542d1c,.009,[[f*.027,.058,.222],[f*.098,.092,.202],[f*.181,.128,.154]]);
    sweep(black,.013,[[f*.039,.011,.204],[f*.084,.039,.217],[f*.166,.049,.178]]);
    for(let i=0;i<4;i++){
      const x=f*(.162+.022*i);
      sweep(i%2?black:hair,.022,[[x,.028,.116],[x*1.024,-.104,.136],
        [x*1.189,-.202,.131],[x*1.28,-.229,.11],[x*1.331,-.199,.099]]);
    }
  }
  oval(cheek,0,.022,.201,.036,.101,.033);
  oval(cheek,0,-.034,.236,.041,.042,.047);
  oval(black,0,.125,.187,.028,.055,.017);
  oval(leaf,0,.123,.196,.021,.043,.014);
  oval(hair,0,.125,.207,.009,.018,.009);
  oval(lip,0,-.122,.221,.075,.024,.021);
  oval(0xe0b880,0,-.116,.24,.046,.009,.006);
  for(const f of sides){
    sweep(black,.026,[[f*.01,-.071,.242],[f*.078,-.081,.238],
      [f*.156,-.134,.208],[f*.199,-.161,.168],[f*.227,-.144,.151]]);
    sweep(hair,.017,[[f*.046,-.091,.246],[f*.129,-.149,.208],[f*.169,-.238,.193]]);
  }
  oval(hair,0,-.203,.098,.195,.126,.112);
  for(let i=-6;i<=6;i++){
    const a=i/6,d=.499-.127*a*a;
    sweep([0x48291d,black,0x35211c][(i+6)%3],.026,[[a*.14,-.167,.211-.016*a*a],
      [a*.173,-.266,.215-.056*a*a],[a*.137,-.375,.196-.064*a*a],[a*.089+.043,-d,.168-.064*a*a]]);
  }
  oval(bronze,0,.222,-.029,.313,.126,.236);
  m.part(plate,gilt,0,.216,0,.268,.098,.209);
  for(let i=-2;i<=2;i++){
    const x=i*.105,y=.355-i*i*.022;
    oval(gilt,x,y,.164,.063,.137,.051,-i*.231);
    oval(lapis,x,y,.207,.041,.088,.021,-i*.231);
    oval(leaf,x,y-.023,.236,.032,.061,.02,-i*.231);
    oval(i?lacquer:robe,x,y-.04,.255,.023,.027,.014);
    oval(leaf,x*1.294,y+.134,.144,.026,.03,.022);
  }
  for(const f of sides)for(let i=0;i<3;i++){
    oval(i%2?bronze:leaf,f*(.278+i*.043),.287-i*.089,.071,.055,.176,.034,-f*(.914+i*.234));
  }
}

function vestments(m){
  const {oval,sweep,disc}=brushes(m);
  // Raised lotus petals on a stepped seat. The robe drapes across the
  // front, leaving the receding feet and the back edge inside the dais.
  for(const [y,r,h,tone] of [[.048,.82,.096,bronze],[.143,.71,.108,lapis],[.223,.794,.059,gilt]]){
    m.part(plate,tone,0,y,0,r,h,r*.593);
  }
  for(let i=0;i<24;i++){
    const a=i*PI/12;
    oval(i%2?gilt:leaf,.731*sin(a),.164,.428*cos(a),.099,.097,.051,0,a,.411);
  }
  oval(robe,0,.576,-.117,.742,.388,.399);
  oval(lacquer,0,1.231,-.061,.457,.623,.317);
  oval(lapis,0,1.354,-.012,.461,.421,.362);
  oval(gilt,0,1.694,0,.201,.223,.174);
  for(const f of sides){
    oval(robe,f*.479,.549,.126,.339,.251,.254,f*.173);
    for(let i=0;i<4;i++){
      const y=.376+i*.081,x=.693-i*.042;
      sweep(i%3?lapis:gilt,.018,[[f*.028,y+.106,.39],[f*(x-.164),y,.404],[f*x,y+.079,.329],[f*(x+.068),y+.155,.248]]);
    }
    for(let i=0;i<4;i++){
      const v=1.558-i*.041;
      sweep(i%2?gilt:bronze,.024,[[f*.141,v+.139,.133],[f*.342,v+.016,.237],[f*.409,v-.167,.139]]);
    }
    oval(0x703121,f*.508,1.159,-.04,.217,.408,.242,f*.228);
    oval(gilt,f*.519,1.443,0,.238,.206,.228);
    disc(bronze,f*.526,1.446,.186,.167);
    disc(gilt,f*.526,1.446,.222,.127,.037);
    oval(leaf,f*.532,1.443,.239,.08,.079,.047);
    for(let j=0;j<10;j++){
      const a=PI*j/5;
      oval(leaf,f*.526+.141*sin(a),1.446+.141*cos(a),.216,.017,.017,.016);
    }
    for(let j=0;j<4;j++){
      const dx=.588+j*.025,y=1.323-j*.099;
      oval(j%2?lacquer:bronze,f*dx,y,-.011,.144,.106,.263,f*.329);
      sweep(leaf,.014,[[f*(dx-.094),y-.051,.194],[f*dx,y-.083,.258],[f*(dx+.133),y-.007,.167]]);
    }
    oval(robe,f*.586,.913,-.023,.227,.309,.291,-f*.213);
    oval(robe,f*.422,1.036,.221,.212,.348,.193,-f*.966);
    for(let j=0;j<3;j++){
      const x=.437+j*.058,y=1.038-.047*j;
      sweep(j?lapis:gilt,.013,[[f*(x-.078),y-.181,.332],[f*x,y-.082,.414],
        [f*(x+.073),y+.027,.394],[f*(x+.069),y+.19,.237]]);
    }
    oval(bronze,f*.296,1.139,.286,.116,.206,.176,-f*.577);
    oval(gilt,f*.249,1.166,.305,.072,.182,.164,-f*.577);
    oval(cheek,f*.14,1.211,.343,.103,.107,.095,-f*.621);
    for(let j=0;j<4;j++){
      const x=.103-(j-1.7)**2*.003;
      oval(cheek,f*x,1.162+.032*j,.416,.069,.021,.032,f*.076);
    }
    oval(lacquer,f*.135,1.291,.389,.052,.029,.043,-f*.481);
    sweep(leaf,.021,[[f*.191,1.671,.135],[f*.422,1.47,.157],[f*.297,1.269,.256],[f*.128,1.102,.316]]);
  }
  // A pale jade tablet held between both hands.
  m.box(0xc7c7a2,0,1.264,.368,.146,.5,.04,-.093);
  m.box(gilt,0,1.023,.389,.155,.047,.052);
  oval(0x94aa87,0,1.361,.382,.043,.062,.012);
  m.box(lacquer,0,.584,.365,.464,.666,.122,-.166);
  for(const k of sides){
    m.box(gilt,k*.21,.58,.435,.026,.658,.027,-.166);
    for(let j=0;j<6;j++){
      const y=.349+j*.079;
      oval(leaf,k*.139,y,.483-j*.013,.024,.05,.014,-k*.587);
    }
  }
  disc(bronze,0,.724,.44,.171);
  disc(gilt,0,.724,.474,.149,.032);
  oval(robe,0,.724,.49,.11,.11,.031);
  for(let j=0;j<8;j++){
    const a=j*PI/4;
    oval(leaf,.059*cos(a),.724+.059*sin(a),.521,.041,.013,.011,a);
  }
}


// A small periodic grain in object space. Use the same wear for diffuse
// colour and roughness, so the bands of exposed ground catch the light.
function polychrome(){
  const w=192,pixels=new Uint8Array(w*w*4);
  let seed=37791;
  function noise(){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/4294967296;
  }
  for(let j=0;j<w;j++)for(let i=0;i<w;i++){
    const x=2*PI*i/w,y=2*PI*j/w,k=(j*w+i)*4;
    const veining=sin(9*x+sin(11*y)*.774+sin(4*x-2*y))*sin(7*y+sin(2*x+6*y));
    const dent=veining<-.515&&noise()<.291?.417:noise()<.039?.615:1;
    const value=214+21*veining+noise()*18;
    pixels[k]=value*dent;
    pixels[k+1]=value*(.089+.911*dent);
    pixels[k+2]=value*(.081+.919*dent);
    pixels[k+3]=255;
  }
  const map=new T.DataTexture(pixels,w,w);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.generateMipmaps=true;
  map.magFilter=T.LinearFilter;
  map.minFilter=T.LinearMipmapLinearFilter;
  map.needsUpdate=true;
  return new T.MeshStandardMaterial({
    vertexColors:true,map,bumpMap:map,bumpScale:.0034,roughnessMap:map,
    roughness:.638,metalness:.375,emissive:0x180905,emissiveIntensity:.419,
  });
}

export function lingguanIcon(){
  const m=architecturalMesh();
  vestments(m);
  m.frame(0,1.945,.119);
  face(m);
  const g=m.finish();
  const {position:p,color:c,normal:n}=g.attributes;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    g.attributes.uv.setXY(i,1.255*x+.436*z,y*.935+.318*z);
    const wash=.94+.043*sin(39*x+sin(21*z))*sin(45*y)+.021*sin(x*219+y*613-z*571);
    const ao=1-.182*pow(1-Math.max(0,n.getY(i)),2);
    c.setXYZ(i,c.getX(i)*wash*ao,c.getY(i)*wash*ao,c.getZ(i)*wash*ao);
  }
  const material=polychrome();
  const icon=new T.Mesh(g,material);
  icon.receiveShadow=true;
  icon.name='lingguan-polychrome';
  return icon;
}
