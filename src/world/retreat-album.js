import {moonOutline} from '../ink-moon.js';
import * as T from 'three/webgpu';

const {sin,cos,PI}=Math;
const width=.316,length=.408;

// Two leaves share a binding. Write vertically from the right edge, then
// turn the left leaf over the previous right leaf, as in a stitched book.
function paper(){
  const canvas=document.createElement('canvas');
  canvas.width=768;canvas.height=992;
  const c=canvas.getContext('2d');
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
  function column(s,x,y,size,ink='#302a26'){
    size=Math.min(size,(878-y)/(Math.max(1,s.replace(/[，。]/g,'').length-.42)*1.096));
    c.font=size+'px "Brush","Ma Shan Zheng",KaiTi,serif';
    c.fillStyle=ink;c.textAlign='center';c.textBaseline='middle';
    for(const ch of s){
      if(ch==='，'||ch==='。'){
        c.fillRect(x+size*.39,y-size*.49,6,6);
        continue;
      }
      c.fillText(ch,x+cos(y)*1.3,y);
      y+=size*1.096;
    }
  }
  function paint(entry,index,left){
    const fold=c.createLinearGradient(0,0,768,0);
    fold.addColorStop(0,left?'#f0deb7':'#b6996c');
    fold.addColorStop(left?.82:.18,'#fff1cc');
    fold.addColorStop(1,left?'#b6996c':'#f3deb2');
    c.fillStyle=fold;c.fillRect(0,0,768,992);
    let r=385;
    function rnd(){r=48271*r%2147483647;return r/2147483647;}
    for(let i=0;i<3900;i++){
      c.fillStyle=i%2?'#45290a12':'#fff9cd37';
      c.fillRect(rnd()*768,rnd()*992,3+rnd()*8,1+rnd()*2);
    }
    c.strokeStyle='#765637';c.lineWidth=3;
    c.strokeRect(49,62,670,862);c.lineWidth=1.7;c.strokeRect(57,71,653,844);
    if(!left){
      c.strokeStyle='#9f6c4360';
      for(let j=1;j<=6;j++){
        const x=59+j*93;
        c.beginPath();c.moveTo(x,74);c.lineTo(x,912);c.stroke();
      }
      column(entry.title,622,174,88,'#2f473f');
      column(entry.first,460,145,64);
      column(entry.second,274,228,64);
      if(entry.inscription)column(entry.inscription,118,144,Math.min(44,427/entry.inscription.length),'#7a3e25');
      column(entry.light,118,704,53,'#7a3e25');
    }else{
      // One continuous wash per ridge, with a few dry-brush reflections.
      const dark=entry.light==='夜深'||entry.light==='入夜';
      const wintry=entry.id==='snow';
      const ridges=entry.season==='winter'?['#aec0ba99','#708c92b8','#354f5cba']:
        entry.season==='autumn'?['#b59b696d','#9575439c','#76472ab5']:['#81877177','#3e7466a8','#254637b5'];
      c.save();c.beginPath();c.rect(58,72,652,841);c.clip();
      if(dark){c.fillStyle='#53626748';c.fillRect(0,0,768,992);}
      const seed=entry.id.charCodeAt(0)+index;
      c.fillStyle=dark||wintry?'#fff6d9':'#c4522dc4';
      const xMoon=266+59*sin(seed);
      if(dark && entry.date){
        c.save();c.translate(xMoon,298);c.scale(55/9,55/9);
        c.fill(new Path2D(moonOutline(entry.date)));
        c.restore();
      }else{
        c.beginPath();c.arc(xMoon,298,55,0,2*PI);c.fill();
      }
      for(let j=0;j<3;j++){
        c.fillStyle=ridges[j];
        c.beginPath();c.moveTo(0,770);
        for(let x=0;x<=768;x+=3){
          const ridge=sin(x*.011+j*1.41+seed)*85+cos(x*.031+seed)*26+cos(x*.107)*4.4+rnd()*11;
          const y=470+83*j+ridge*(1-j*.23);
          c.lineTo(x,y);
        }
        c.lineTo(768,754);c.fill();
      }
      c.fillStyle='#e6d8ad';c.fillRect(0,735,768,211);
      for(let j=0;j<217;j++){
        c.fillStyle='rgba(31,67,56,'+(.12+.4*rnd())+')';
        c.fillRect(rnd()*768,737+rnd()*192,19+64*rnd(),.8+rnd()*3);
      }
      c.fillStyle='#3e3326';c.beginPath();
      c.moveTo(426,799);c.lineTo(535,799);c.lineTo(511,811);c.lineTo(444,811);c.fill();
      c.beginPath();c.moveTo(475,794);c.lineTo(470,728);c.lineTo(507,784);c.fill();
      const rain=entry.id==='rain';
      if(wintry||rain){
        c.fillStyle=wintry?'#fffef0cf':'#29424a42';
        for(let i=0;i<422;i++){
          const x=68+625*rnd(),y=82+823*rnd();
          if(wintry){
            c.beginPath();c.arc(x,y,1.5+rnd()*3,0,2*PI);c.fill();
          }else c.fillRect(x,y,1+rnd(),8+17*rnd());
        }
      }else if(['garden','home','huaguo','strings','bask','company'].includes(entry.id)){
        c.strokeStyle='#563123';c.lineWidth=7;
        c.beginPath();c.moveTo(44,196);c.quadraticCurveTo(135,232,226,145);c.stroke();
        for(let i=0;i<69;i++){
          const x=68+165*rnd(),y=217-.0019*(x-59)**2+72*rnd()-49;
          c.fillStyle=i%4===1?'#a83e34ad':'#d78172ca';
          c.beginPath();c.arc(x,y,2+7*rnd(),0,2*PI);c.fill();
        }
      }else{
        c.lineWidth=3.38;c.strokeStyle='#45342b';
        for(let i=0;i<4;i++){
          const x=216+45*i,y=354+42*sin(i+seed);
          c.beginPath();c.moveTo(x-17,y-6);c.quadraticCurveTo(x-6,y-11,x,y);
          c.quadraticCurveTo(x+8,y-13,x+21,y-8);c.stroke();
        }
      }
      c.restore();
      column('听澜小记',625,148,61);
      c.fillStyle='#a33726';c.fillRect(426,111,83,128);
      column('山居',467,148,52,'#ffedcc');
      c.fillStyle='#584031';c.font='34px KaiTi,serif';c.fillText(String(index+1),394,958);
    }
    map.needsUpdate=true;
  }
  return {map,paint};
}

export function openAlbum(parent,x,y,z){
  if(typeof document==='undefined')return ()=>{};
  const root=new T.Group(),leaf=new T.Group();
  root.name='tinglan-journal';
  root.position.set(x,y,z);parent.add(root);root.add(leaf);
  const cloth=new T.MeshStandardMaterial({color:0x324e49,roughness:.96});
  const block=new T.MeshStandardMaterial({color:0xc9ab78,roughness:.93});
  function volume(sx,sy,sz,h,material){
    const m=new T.Mesh(new T.BoxGeometry(sx,sy,sz),material);
    m.position.y=h;root.add(m);m.receiveShadow=true;
  }
  volume(2*width+.018,.009,length+.021,.0045,cloth);
  volume(2*width,.026,length,.022,block);
  const textures=[paper(),paper(),paper(),paper()];
  function page(i,left,turning){
    const geo=new T.PlaneGeometry(width,length,20,1);
    geo.rotateX(-PI/2);
    const p=geo.attributes.position,uv=geo.attributes.uv;
    const sign=left?-1:1;
    for(let j=0;j<p.count;j++){
      const f=p.getX(j)/width+.5;
      p.setXYZ(j,sign*width*f,.011*sin(PI*f)+.0025*f,p.getZ(j));
      if(left&&i!==3)uv.setX(j,1-f);
    }
    geo.computeVertexNormals();
    const mat=new T.MeshStandardMaterial({roughness:.9,map:textures[i].map,
      side:i===3||!left?T.FrontSide:T.BackSide,emissiveMap:textures[i].map,emissive:0x6e6454});
    const mesh=new T.Mesh(geo,mat);
    mesh.position.y=turning?0:.036;
    if(turning)leaf.add(mesh);else root.add(mesh);
    return mesh;
  }
  page(0,true,false);
  const right=page(1,false,false);
  page(2,true,true);page(3,true,true);
  let shelf,last=-1;
  leaf.visible=root.visible=false;
  return s=>{
    if(!s||s.kind!=='read'){root.visible=false;last=-1;return;}
    root.visible=true;
    if(shelf!==s.pages||last!==s.page){
      shelf=s.pages;last=s.page;
      const i=last%shelf.length,prior=(last+shelf.length-1)%shelf.length;
      textures[0].paint(shelf[i],i,true);
      const back=last?prior:i;
      textures[1].paint(shelf[back],back,false);
      if(last){
        textures[2].paint(shelf[prior],prior,true);
        textures[3].paint(shelf[i],i,false);
      }
    }
    const u=T.MathUtils.smoothstep(s.elapsed-s.pluckedAt,.029,.606);
    leaf.visible=last>0&&u<1;
    // The original right page stays open underneath the turning leaf.
    right.material.map=right.material.emissiveMap=textures[leaf.visible||!last?1:3].map;
    if(leaf.visible){
      leaf.position.y=.054;
      leaf.rotation.z=-PI*u;
    }
  };
}
