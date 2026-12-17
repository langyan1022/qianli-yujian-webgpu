import * as T from 'three/webgpu';
import {joinery,ink,brass,gum,PI,half,signs,STONE,PAINT,METAL,LIGHT} from '../world/landmark-joinery.js';

const pine=0x28504c, blue=0x254959, green=0x51827a, ochre=0xb48a4c;
const garnet=0x732c22, red=0x9c4328, soot=0x30241c, cream=0xddcba4;
const round=new T.CylinderGeometry(1,1,1,12);
const brassHead=new T.SphereGeometry(1,8,5);
const ring=new T.TorusGeometry(1,.123,5,16);
const globe=new T.LatheGeometry([[.41,-.82],[.61,-.66],[.725,-.38],[.76,0],[.725,.38],[.61,.66],[.41,.82]]
  .map(([x,y])=>new T.Vector2(x,y)),12);
const shoe=new T.LatheGeometry([[1.13,0],[1.28,.09],[1.28,.183],[1.12,.22],[1.07,.39],
  [1.27,.49],[1.32,.64],[1.32,.73],[.926,.78],[.91,.83]].map(([x,y])=>new T.Vector2(x,y)),16);

// Brackets are a flared seat cut to receive a pair of crossing arms.
// Coordinates are measured out from the face of the outer column.
function arm(){
  const outline=new T.Shape();
  outline.moveTo(-.51,0);outline.lineTo(.51,0);
  outline.quadraticCurveTo(.69,.12,1,.119);
  outline.lineTo(1,.277);outline.lineTo(-1,.277);
  outline.lineTo(-1,.119);outline.quadraticCurveTo(-.69,.12,-.51,0);
  return new T.ExtrudeGeometry(outline,{depth:.274,steps:1,curveSegments:3,bevelEnabled:false}).translate(0,0,-.137);
}
const bow=arm();
function corbel(m){
  const {box,part}=m;
  function block(x,y,z,w,c){
    box(c,x,y+.082,z,w*.79,.164,w*.758,PAINT);
    box(green,x,y+.179,z,w,.118,w*.942,PAINT);
  }
  block(0,0,0,.81,blue);
  for(let i=0;i<3;i++){
    const h=.217+i*.416,z=i*.46,span=.91+i*.34;
    part(bow,i===1?blue:pine,0,h,z,span,1,1,0,0,0,PAINT);
    part(bow,i===1?green:garnet,0,h+.068,z+.224,.629,.98,.92,0,half,0,PAINT);
    for(const s of signs){
      const x=s*span*.793;
      block(x,h+.237,z,.357,blue);
      box(ochre,x,h+.184,z+.142,.105,.081,.022,METAL);
    }
    block(0,h+.244,z+.558,.394,green);
    box(ochre,0,h+.277,z+.855,.228,.092,.022,PAINT);
  }
  for(const s of signs){
    box(pine,s*.742,1.53,1.123,.202,.19,1.47,PAINT);
    box(red,s*.742,1.53,1.838,.239,.239,.112,PAINT);
    box(cream,s*.742,1.53,1.901,.121,.121,.019,PAINT);
  }
  box(blue,0,1.581,1.531,2.372,.24,.264,PAINT);
  box(green,0,1.69,1.552,2.476,.056,.325,PAINT);
  box(garnet,0,1.264,1.339,.247,.231,1.704,PAINT,.248);
  box(ochre,0,1.063,2.166,.263,.178,.122,PAINT,.248);
}

// One painted beam panel. The gilded diamond sits proud of the recessed
// blue-green field. The carved ends meet the bracket blocks, not the wall.
function beam(m){
  const {box}=m;
  box(pine,0,0,0,6,.586,.099,PAINT);
  box(blue,0,0,.054,3.204,.425,.036,PAINT);
  for(const s of signs){
    box(ochre,0,s*.248,.091,5.954,.024,.018,PAINT);
    box(green,s*2.18,0,.072,1.245,.314,.046,PAINT);
    box(cream,s*2.021,0,.102,.479,.039,.021,PAINT);
    for(const t of signs){
      box(ochre,s*1.32,t*.097,.083,.641,.029,.041,PAINT,0,0,-t*s*.324);
      box(green,s*.597,t*.091,.081,.918,.038,.053,PAINT,0,0,t*s*.191);
    }
    box(blue,s*2.592,0,.116,.196,.196,.054,PAINT,0,0,PI/4);
    box(ochre,s*2.592,0,.144,.117,.117,.026,METAL,0,0,PI/4);
  }
  box(ochre,0,0,.136,.289,.289,.046,METAL,0,0,PI/4);
  box(red,0,0,.163,.22,.22,.041,PAINT,0,0,PI/4);
  box(cream,0,0,.19,.079,.079,.021,PAINT);
}

function leaf(m){
  const {box,part}=m;
  // Carved brass ring and lock plate, nail heads, raised panels. The
  // underlying door slab remains in the continuous silhouette mesh.
  for(const side of signs){
    const x=side*.736;
    for(const s of signs){
      box(garnet,x+s*.637,1.986,.028,.105,3.928,.097,PAINT);
      for(let j=0;j<3;j++){
        const y=.71+j*1.276;
        box(0x68271a,x,y+s*.575,.061,1.255,.123,.095,PAINT);
        box(red,x+s*.509,y,.054,.061,.971,.065,PAINT);
        box(brass,x,y+s*.487,.063,1.064,.027,.016,METAL);
      }
    }
    for(let j=0;j<4;j++)for(let k=-1;k<=1;k++)
      part(brassHead,ochre,x+k*.49,.14+1.277*j,.116,.062,.062,.047,0,0,0,METAL);
    const h=2.023;
    part(round,0x8a6936,side*.322,h,.139,.237,.121,.237,half,0,0,METAL);
    part(ring,brass,side*.322,h,.215,.189,.189,.189,0,0,0,METAL);
    part(brassHead,brass,side*.322,h,.246,.079,.089,.109,0,0,0,METAL);
    part(ring,brass,side*.322,h-.127,.32,.14,.171,.143,0,0,0,METAL);
    for(const y of [.397,3.648]){
      box(soot,side*1.304,y,.093,.415,.112,.074,METAL);
      part(brassHead,ochre,side*1.181,y,.132,.046,.046,.043,0,0,0,METAL);
    }
  }
}

function lantern(m){
  const {part,box}=m;
  part(globe,0xcd5223,0,0,0,1,1,1,0,0,0,LIGHT);
  for(let i=0;i<8;i++){
    const a=i*PI/4,x=Math.cos(a),z=Math.sin(a);
    for(const s of signs){
      m.strut([x*.777,0,z*.777],[x*.744,.382*s,z*.744],.031,.03,0x9b5a33);
      m.strut([x*.744,.382*s,z*.744],[x*.628,.666*s,z*.628],.03,.033,0x9b5a33);
      m.strut([x*.628,.666*s,z*.628],[x*.429,.83*s,z*.429],.029,.033,0x94522d);
    }
  }
  for(const s of signs){
    part(round,ink,0,s*.84,0,.487,.142,.487);
    part(round,brass,0,s*.775,0,.517,.044,.517,0,0,0,METAL);
    part(round,red,0,s*.953,0,.326,.12,.326);
  }
  box(soot,0,1.673,0,.048,1.443,.048);
  part(round,brass,0,-1.123,0,.104,.236,.104,0,0,0,METAL);
  for(let i=-2;i<=2;i++)box(i%2?red:garnet,i*.052,-1.622,0,.041,.801,.087,PAINT,0,0,.028*i);
}

function columnBase(m){
  m.part(shoe,0x9c9886,0,0,0,1,1,1,0,0,0,STONE);
  for(let j=0;j<12;j++){
    const a=j*PI/6;
    m.part(brassHead,0xada894,1.21*Math.sin(a),.556,1.21*Math.cos(a),.246,.148,.134,0,a,0,STONE);
  }
  m.part(round,0x725838,0,.87,0,1.013,.102,1.013,0,0,0,METAL);
}

const roundTile=new T.CylinderGeometry(1,1,1,8);
const endTile=new T.CircleGeometry(1,8);
function rafter(m){
  m.box(gum,0,-.263,-.475,.123,.138,1.235,0,-.097);
  m.box(0xa84d29,0,-.321,.137,.149,.158,.046,PAINT);
  m.box(cream,0,-.321,.163,.086,.089,.024,PAINT);
  m.part(roundTile,0x2d5e51,0,-.075,.053,.092,.196,.092,half,0,0,PAINT);
  m.part(endTile,0x668074,0,-.075,.154,.06,.06,1,0,0,0,PAINT);
}

// Reuse all small fittings across the district. Their transforms never
// change. Repack only on crossing the hysteresis band of an actual facade.
const pear=new T.LatheGeometry([[.18,0],[.24,.062],[.214,.155],[.153,.168],[.182,.245],[.143,.344],
  [.053,.431],[0,.455]].map(([x,y])=>new T.Vector2(x,y)),8);
function pierCap(m){
  m.part(pear,0xb5ab95,0,0,0,1,1,1,0,0,0,STONE);
  m.box(0x8a8274,0,.074,0,.424,.085,.424,STONE);
}
function fret(m){
  // A pierced stone balustrade panel with five interlocking lozenges.
  for(let i=-2;i<=2;i++){
    const x=i*.588;
    for(const s of signs)for(const t of signs){
      m.strut([x,.236*s,0],[x+t*.292,.013*s,0],.067,.103,0xb7ac95,STONE);
    }
    m.box(0x9c9481,x,.01,0,.084,.398,.143,STONE);
  }
}

// Small fired-clay corbels are part of the masonry on both pagodas.
function brickBracket({box}){
  const taupe=0x614539;
  box(taupe,0,.071,.063,.367,.147,.308,STONE);
  box(0x8d6c44,0,.211,.129,.451,.143,.414,STONE);
  box(0x494039,0,.345,.34,.873,.136,.198,STONE);
  box(taupe,0,.369,.311,.156,.133,.742,STONE);
  for(const s of signs){
    box(0x8e7150,.353*s,.481,.327,.187,.147,.224,STONE);
    box(0x71503a,.361*s,.604,.421,.128,.126,.707,STONE);
  }
  box(0x835939,0,.574,.639,.252,.203,.237,STONE);
  box(0x4a413b,0,.716,.708,1.117,.146,.196,STONE);
  box(taupe,0,.813,.811,.161,.148,.67,STONE,.237);
}

// The suspension, cast bell and leaf-shaped sail share an instance
// at each hip. The open mouth reads distinctly against the sky.
function windBell({part,box}){
  const bell=new T.LatheGeometry([[.202,-.632],[.234,-.616],[.23,-.592],
    [.169,-.55],[.13,-.34],[.09,-.303],[0,-.303]].map(([x,y])=>new T.Vector2(x,y)),10);
  part(bell,0x8f7442,0,0,0,1,1,1,0,0,0,METAL);
  part(round,0x36261a,0,-.611,0,.211,.023,.211);
  part(round,0x58442a,0,-.431,0,.02,.882,.02,0,0,0,METAL);
  part(brassHead,brass,0,-.683,0,.053,.058,.053,0,0,0,METAL);
  box(0x8d7144,0,-.967,0,.176,.172,.036,METAL,0,.327,PI/4);
  box(0x5c4f32,0,-1.077,0,.119,.122,.025,METAL,0,.327,PI/4);
}
const fittings={corbel,beam,leaf,lantern,columnBase,rafter,pierCap,fret,windBell,brickBracket};
export function palaceFittings(parent,material){
  const areas=[],batches=[];
  let area,frame;
  const local=new T.Matrix4();
  function begin(x,y,z,yaw,span){
    const matrix=new T.Matrix4().makeRotationY(yaw).setPosition(x,y,z);
    area={x,z,span,matrix,close:null,parts:{}};
    areas.push(area);
    frame=matrix;
  }
  function face(x,y,z,turn){
    frame=new T.Matrix4().makeRotationY(turn).setPosition(x,y,z).premultiply(area.matrix);
  }
  function add(type,x,y,z,w=1,h=w,d=w){
    const list=(area.parts[type]??=[]);
    local.makeScale(w,h,d).setPosition(x,y,z).premultiply(frame);
    list.push(...local.elements);
  }
  function finish(){
    for(const [key,build] of Object.entries(fittings)){
      const count=areas.reduce((n,a)=>n+(a.parts[key]?.length??0),0)/16;
      if(!count)continue;
      const m=joinery(true);
      build(m);
      const mesh=new T.InstancedMesh(m.finish(),material,count);
      mesh.name='palace-'+key;
      mesh.frustumCulled=false;
      mesh.count=0;
      mesh.visible=false;
      mesh.receiveShadow=true;
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      const tiles=new Map(),bounds=new T.Box3();
      if(!mesh.geometry.boundingBox)mesh.geometry.computeBoundingBox();
      // Count distance to individual bays. A camera beside an outer
      // column does not need every rafter in the next two quadrangles.
      for(const a of areas){
        const data=a.parts[key];
        if(!data)continue;
        for(let j=0;j<data.length;j+=16){
          const x=Math.floor(data[j+12]/16),z=Math.floor(data[j+14]/16);
          const cell=x*65536+z;
          if(!tiles.has(cell))tiles.set(cell,{x:16*x+8,z:16*z+8,items:[],close:false,visible:false,box:new T.Box3()});
          const tile=tiles.get(cell),target=tile.items;
          tile.box.union(bounds.copy(mesh.geometry.boundingBox).applyMatrix4(local.fromArray(data,j)));
          for(let k=j;k<j+16;k++)target.push(data[k]);
        }
        delete a.parts[key];
      }
      const cells=Array.from(tiles.values());
      for(const cell of cells)cell.items=Float32Array.from(cell.items);
      const reach=({rafter:49,columnBase:57,leaf:93,lantern:147,fret:81,pierCap:77,windBell:121,brickBracket:159})[key]??89;
      batches.push({mesh,key,cells,reach});
      parent.add(mesh);
    }
  }
  function update(viewer,view){
    for(const {mesh,cells,reach} of batches){
      let changed=false;
      for(const cell of cells){
        const dx=viewer.x-cell.x,dz=viewer.z-cell.z;
        // Turning the camera must not reset distance hysteresis.
        cell.close=dx*dx+dz*dz<(reach+(cell.close?22:11))**2;
        const drawable=cell.close&&(!view||view.visible(cell.box));
        if(cell.visible===drawable)continue;
        changed=true;
        cell.visible=drawable;
      }
      if(!changed)continue;
      const attr=mesh.instanceMatrix;
      let i=0;
      for(const cell of cells){
        if(!cell.visible)continue;
        attr.array.set(cell.items,i);
        i+=cell.items.length;
      }
      mesh.count=i/16;
      mesh.visible=i!==0;
      if(!i)continue;
      attr.clearUpdateRanges();
      attr.addUpdateRange(0,i);
      attr.needsUpdate=true;
    }
  }
  return {begin,face,add,finish,update,batches};
}
