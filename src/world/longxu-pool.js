import * as T from 'three/webgpu';
import { streamPoolMaterial } from '../tsl/longxu-stream.js';
import { lizhu, streamLine, streamLevel, poolWidth, poolElevation, longxuBed, isLizhuGlen, archSoffit } from './lizhu-plan.js';
import { longxuLedges } from './longxu-ledges.js';
import { riverbankPool } from './riverbank-pool.js';
import { joinery, STONE } from './landmark-joinery.js';

function gravel(ground){
  const cols=139,rows=154,g=new T.PlaneGeometry(27.5,30.85,cols,rows);
  g.rotateX(-Math.PI*.5);
  const p=g.attributes.position, colors=[];
  const dark=new T.Color(0x35463e),light=new T.Color(0x6b745f),c=new T.Color();
  for(let i=0;i<p.count;i++){
    const u=p.getX(i),v=p.getZ(i)+1.325;
    const x=lizhu.x+u,z=lizhu.z+v;
    const bed=ground(x,z);
    const y=longxuBed(x,z,bed)-.041;
    const edge=T.MathUtils.smoothstep(y-bed,-.042,.017);
    p.setXYZ(i,u,y-.269*(1-edge),v);
    c.copy(dark).lerp(light,T.MathUtils.smoothstep(y-poolElevation(v),-.38,.33));
    c.multiplyScalar(1+.211*Math.sin(i*.97+v*4.721)+.165*Math.cos(u*6.1-v*3.41));
    colors.push(c.r,c.g,c.b);
  }
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.computeVertexNormals();
  const mat=new T.MeshStandardMaterial({roughness:.78,vertexColors:true});
  const base=new T.Mesh(g,mat);
  base.name='longxu-alluvium';
  base.position.set(lizhu.x,0,lizhu.z);
  base.receiveShadow=true;
  return base;
}

function riverGrid(ground){
  const cols=70,rows=130,points=[],channel=[],faces=[];
  const {x,z}=lizhu;
  for(let j=0;j<=rows;j++){
    const v=-12.83+26.3*j/rows;
    const w=poolWidth(v),u=streamLine(v);
    for(let i=0;i<=cols;i++){
      const across=i/cols*2-1;
      const a=across*w,px=x+u+a,pz=z+v;
      const bed=ground(px,pz);
      const water=poolElevation(v);
      // On the inlet and spillway, stitch into the aerated waterfall ribbon.
      const end=Math.min(i,cols-i,2*j,2*(rows-j));
      const edge=1-T.MathUtils.smoothstep(end,0,3.4);
      const y=water-Math.max(0,water-bed+.043)*edge;
      points.push(px,y,pz);
      channel.push(a,v,Math.max(0,y-bed));
      if(i&&j){
        const h=j*(cols+1)+i;
        faces.push(h-cols-2,h-1,h-cols-1,h-cols-1,h-1,h);
      }
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(points,3));
  g.setAttribute('channel',new T.Float32BufferAttribute(channel,3));
  g.setIndex(faces);
  g.computeVertexNormals();
  g.computeBoundingBox();
  return g;
}

const wet=[0x3e5144,0x55584b,0x626454,0x4c544c,0x3c4a44,0x555f58];
const pale=[0x58594f,0x525d4d,0x696453,0x726f62,0x63664e,0x4c5044];

function riverside(root,ground){
  const pool=riverbankPool(root,'longxu','stream');
  const {grass,shrubs,details,willow,place}=pool;
  const shade=[0xcdddaf,0xcadb97,0xb6d1a4,0xe5d9a7,0xcde28b,0xe4c680];
  const slate=[0x849187,0x83877a,0xa6a17c,0xa39988,0x879383];
  const {x,z}=lizhu;
  let state=77213;
  const roll=()=>((state=Math.imul(1664525,state)+1013904223>>>0)/4294967296);
  const pick=a=>a[Math.floor(roll()*a.length)];
  for(const [u,v,a,s] of [[-7.87,6.51,.53,1.324],[-8.58,-9.14,-1.12,1.529],
    [9.59,-7.98,2.57,1.267],[-13.49,11.23,-.409,1.74],[18.96,8.71,2.521,1.52]]){
    const y=ground(x+u,z+v);
    place(willow,x+u,y-.175,z+v,a,s,s*1.104,0xd4e5bb);
  }
  // Sedges colonise the shoal and ferns take the spray on the boulders.
  // Exclude a whole plant radius on the dry stair and by the walking ledge.
  for(let i=0;i<1093;i++){
    const v=roll()*34-14.5,s=i%2?1:-1;
    const u=s*(3.35+roll()*9.85)+streamLine(v);
    if(Math.abs(v)<3.18||encroaches(u,v,.73))continue;
    const px=x+u,pz=z+v,y=ground(px,pz);
    const h=y-streamLevel(v);
    if(h<-.424||y>18.65)continue;
    const a=roll()*6.283,sc=.376+.866*roll();
    if(h<.284&&roll()<.71){
      place(details,px,y-.084,pz,a,sc*.989,sc*1.28,pick(shade),'sedge');
    }else if(roll()<.32&&h<1.28){
      const w=.269+roll()*.733;
      place(details,px,y-.225*w,pz,a,w*.96,w*.742,pick(slate),pick(['moss','stone','crag']));
    }else if(roll()<.45){
      place(details,px,y-.064,pz,a,sc,sc,pick(shade),'fern');
    }else if(h>.145){
      place(roll()>.815?shrubs:grass,px,y-.117*sc,pz,a,sc,sc*(.624+roll()*.616),pick(shade));
    }
  }
  // The spray gardens grow in small clumps along the folds of the cliff.
  for(let i=0;i<109;i++){
    const v=-14.32-roll()*38.917;
    const centre=streamLine(v)+(i%2?-1:1)*(2.871+roll()*5.56);
    for(let j=0;j<5;j++){
      const px=x+centre+(roll()-.5)*1.335,pz=z+v+(roll()-.5)*.71;
      const y=ground(px,pz);
      const slope=Math.abs(ground(px,pz+.169)-ground(px,pz-.169));
      if(slope>.435)continue;
      const patch=roll()<.27,sc=patch?.713+roll()*1.196:.392+roll()*.749;
      place(patch?shrubs:details,px,y-.12*sc,pz,roll()*6.283,sc,sc*.935,pick(shade),patch?null:'fern');
    }
  }
  return {update:pool.install(),submit:pool.submit};
}

function encroaches(u,v,r){
  return (u+r>4.06 && u-r<6.45 && v+r> -4.43)
    || (u+r>4 && v+r>15.36) || (u+r>10.94 && v+r>2.29);
}

function pebbles(ground){
  const m=joinery(true);
  const shapes=[0,1,2,3].map(i=>{
    const g=new T.IcosahedronGeometry(1,[0,1,2,3][i]),p=g.attributes.position;
    for(let k=0;k<p.count;k++){
      const u=p.getX(k),v=p.getY(k),w=p.getZ(k);
      const r=1+.113*Math.sin(u*5+w*7+v*i)+.071*Math.cos(v*17+w);
      const layer=.096*Math.sin(19*v-3*u+1.311*i);
      p.setXYZ(k,u*r+.18*v+layer,Math.min(.769,v*r)+.17*u,w*r-layer);
    }
    g.computeVertexNormals();
    return g;
  });
  let seed=16942;
  const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  const {x,z}=lizhu;
  function clast(u,v,s,high=false){
    const size=s*(.64+rand()*.58);
    if(encroaches(u,v,size*1.52))return;
    const bed=ground(x+u,z+v);
    if(bed>17.44||bed<9.62)return;
    const y=streamLevel(v);
    const palette=bed<y+.275?wet:pale;
    const j=(size>.398?2:0)+Math.floor(rand()*2);
    const a=rand()*.42-.21,b=rand()*6.28,c=rand()*.29-.145;
    m.part(shapes[j],palette[Math.floor(rand()*palette.length)],u,bed+size*.082,v,
      size,size*(high?.65:.37+.34*rand()),size*(.59+rand()*.321),a,b,c,STONE);
  }
  for(let i=0;i<710;i++){
    const v=rand()*31-14.02,s=(i%2?1:-1);
    const d=3.31+rand()*5.57;
    clast(streamLine(v)+s*d,v,.092+rand()**3*.384);
  }
  for(const side of [-1,1])for(let i=0;i<39;i++){
    const v=i*.765-13;
    if(Math.abs(v)<2.87)continue;
    clast(side*(7.18+rand()*1.667),v,.438+rand()*.943,true);
  }
  for(let i=0;i<125;i++){
    const v=rand()*30-12.5;
    clast(streamLine(v)-(5.2+rand()*3.16),v,.267+rand()*.844);
  }
  for(let i=0;i<113;i++){
    const v=(i%2?-1:1)*(8.9+rand()*3.7);
    clast(streamLine(v)+(rand()-.5)*5.39,v,.184+rand()*.455);
  }
  for(let i=0;i<199;i++){
    const v=(i%3?1:-1)*(6.66+rand()*7.16);
    const d=poolWidth(v)+(rand()-.413)*2.326;
    clast(streamLine(v)+(i%2?d:-d),v,.186+rand()**2*.937,true);
  }
  for(const g of shapes)g.dispose();
  return m.finish();
}

export function buildLongxuPool(terrain,material,pulse){
  const ledges=longxuLedges(terrain,material);
  const ground=(x,z)=>Math.max(ledges.field.heightAt(x,z),longxuBed(x,z,terrain(x,z)));
  const {x,z,pool:water}=lizhu;
  const group=new T.Group();
  group.name='longxu-brook';
  const shores=riverside(group,ground);
  const grid=riverGrid(ground);
  const stream=new T.Mesh(grid,streamPoolMaterial(pulse));
  stream.name='longxu-pool';
  stream.receiveShadow=true;
  stream.renderOrder=1;
  const shallows=new T.Mesh(pebbles(ground),material);
  shallows.name='longxu-shingle';
  shallows.position.set(x,0,z);
  shallows.receiveShadow=true;
  const gravelBed=gravel(terrain);
  group.add(stream,shallows,gravelBed,ledges.mesh);
  const x0=x-8.1,x1=x+8.1,z0=z-8.65,z1=z+7.65;
  const box=new T.Box3(new T.Vector3(x0,water-.2,z0),new T.Vector3(x1,water+.2,z1));
  function update(viewer){
    if(!viewer)return;
    const d=(viewer.x-x)**2+(viewer.z-z)**2;
    stream.visible=gravelBed.visible=d<550**2;
    shallows.visible=d<128**2;
    ledges.mesh.visible=d<378**2;
    shores.update(viewer);
  }
  update(new T.Vector3(Infinity,0,Infinity));
  function blocksView(p){
    if(!isLizhuGlen(p.x,p.z)||p.y>lizhu.deck+.3)return false;
    const u=p.x-x,v=p.z-z;
    if(Math.abs(v)<2.78&&Math.abs(u)<8.6&&p.y>archSoffit(u)-.26)return true;
    const padding=Math.abs(u)>6.43&&Math.abs(u)<11.37?1.193:.411;
    return p.y<ground(p.x,p.z)+padding;
  }
  return {group,stream,shallows,gravelBed,shores,ledges,update,blocksView,reflection:{water,x0,x1,z0,z1,box,homes:[]}};
}
