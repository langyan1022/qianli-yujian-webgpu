import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { diffuseColor, positionWorld, texture, renderGroup, uniform, uv, vec3 } from 'three/tsl';
import { SongStandardNodeMaterial } from '../tsl/material-base.js';
import { rockReliefTexture } from '../world/rock-relief.js';
import { gateCanopy, wallCopings } from './ward-gates.js';
import { GARDEN_ENTRY } from './ward-floorplan.js';
import { counters } from './market-plan.js';

// Each close block has one extra instanced draw. Build it once in the local
// coordinates of its architecture, including the rotated side and back gates.
const half = Math.PI / 2;
const sides=[-1,1];
const ink = 0x242020, slate = 0x3f484b, tile = 0x51585a, stone = 0x77746a;
const timber = 0x543020, blackwood = 0x321d14, vermilion = 0x8c3826;
const flax = 0xd9c396, brass = 0xc69146, porcelain = 0x728678;
const meshBox = new THREE.BoxGeometry();
const shaft = new THREE.CylinderGeometry(1,1,1,7);
const wire = new THREE.CylinderGeometry(1,1,1,14,1,true);
const ring = new THREE.TorusGeometry(1,.105,4,12);
const melon = new THREE.SphereGeometry(1,8,5);
const vessel = new THREE.LatheGeometry([
  [.15,0],[.19,.045],[.212,.27],[.213,.35],[.17,.42],[.123,.45],[.13,.48],[.115,.48],[.11,.44],
].map(p=>new THREE.Vector2(...p)),10);
const shade = new THREE.LatheGeometry([
  [.057,-.205],[.097,-.18],[.143,-.129],[.158,-.071],[.163,0],
  [.158,.071],[.143,.129],[.097,.18],[.057,.205],
].map(a=>new THREE.Vector2(...a)),14);

export function wardTrimMaterial() {
  const night = uniform(0).setGroup(renderGroup);
  const material = new SongStandardNodeMaterial({ vertexColors:true, roughness:.79, side:THREE.DoubleSide });
  material.name = 'ward-doorways-and-stalls';
  const grain = texture(rockReliefTexture(), positionWorld.xz.add(positionWorld.y.mul(.62)).mul(.32)).g;
  material.postDiffuseColorNode = () => diffuseColor.rgb.mul(grain.mul(.37).add(.79));
  // The UV channel carries two paints for lamp paper and its halo.
  material.emissiveNode = vec3(1,.385,.095).mul(uv().x.mul(2.35).add(uv().y.mul(.27))).mul(night);
  return { material, night, update: nf => { night.value = THREE.MathUtils.smoothstep(nf, .14, .86); } };
}

export function wardTrimGeometry(kind, houses, sources=[]) {
  const parts = [];
  let seed = kind.length * 1773;
  const rand = () => ((seed = (Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const basis = new THREE.Matrix4(), local = new THREE.Matrix4();
  const euler = new THREE.Euler(), q = new THREE.Quaternion(), p = new THREE.Vector3(), sc = new THREE.Vector3();
  const color = new THREE.Color();
  function face(x,z,rot=0) {
    basis.makeRotationY(rot).setPosition(x,0,z);
  }
  function source(channel,x,y,z,r,value,x2=x,z2=z) {
    const a = new THREE.Vector3(x,y,z).applyMatrix4(basis);
    const b = new THREE.Vector3(x2,y,z2).applyMatrix4(basis);
    sources.push({channel,x:a.x,y:a.y,z:a.z,r,value,x2:b.x,z2:b.z});
  }
  for (const house of houses) {
    const {x,z,w,d,rotY}=house;
    face(x,z,rotY);
    for(const s of [-1,1]){
      source(0,-w/2,0,s*d/2,1.72,.83,w/2,s*d/2);
      source(0,s*w/2,0,-d/2,1.72,.83,s*w/2,d/2);
      if(!house.thatch)source(1,-w*.36,2.22,s*(d/2+.1),3.1,.245,w*.36,s*(d/2+.1));
      if(!house.thatch)source(1,s*(w*.5+.082),1.91,0,2.29,.164);
    }
  }
  function part(geometry, tint, x,y,z, w,h,d, rx=0,ry=0,rz=0, glow=0) {
    const g = geometry.clone();
    local.compose(p.set(x,y,z),q.setFromEuler(euler.set(rx,ry,rz)),sc.set(w,h,d));
    g.applyMatrix4(local.premultiply(basis));
    const count = g.attributes.position.count;
    const rgb = new Float32Array(count*3);
    color.setHex(tint).multiplyScalar(.86 + rand()*.22);
    const normals = g.attributes.normal;
    for (let i=0; i<count; i++) {
      const k = .82 + .18 * normals.getY(i);
      rgb[i*3]=color.r*k;
      rgb[i*3+1]=color.g*k;
      rgb[i*3+2]=color.b*k;
      const rim=Math.min(1,Math.abs(normals.getY(i)));
      g.attributes.uv.setXY(i,glow>0?glow*(1-.73*rim):0,glow<0?-glow:0);
    }
    g.setAttribute('color',new THREE.BufferAttribute(rgb,3));
    parts.push(g);
  }
  const box = (...args) => part(meshBox,...args);
  const rod = (t,x,y,z,r,h,rx=0,rz=0) => part(shaft,t,x,y,z,r,h,r,rx,0,rz);
  function lantern(x,y,z,red) {
    source(1,x,y,z,red?4.71:4.2,red?.89:.76);
    rod(blackwood,x,y+.292,z,.012,.327);
    part(shade,red ? 0xb93c20 : 0xe5bc72,x,y,z,1,1,1,0,0,0,red?.41:.72);
    for (const dy of [-.105,0,.105]) {
      const r=dy?.155:.166;
      part(wire,red?0x7b2415:0xa16e36,x,y+dy,z,r,.007,r);
    }
    for (const side of [-1,1]) {
      rod(blackwood,x,y+.208*side,z,.067,.036);
      rod(brass,x,y+.174*side,z,.102,.013);
    }
    rod(0xa52216,x,y-.31,z,.021,.18);
  }
  for(const house of houses)if(house.withLantern){
    const {x,z,w,d,rotY,withAwning}=house;
    face(x,z,rotY);
    for(const sign of [-1,1]){
      const u=sign*w*(withAwning?.382:.296);
      const y=withAwning?2.077:2.886, at=d*.5+(withAwning?2.213:.478);
      box(blackwood,u,y+.428,at-.179,.079,.087,.532);
      box(timber,u,y+.357,at-.21,.068,.08,.326,-.526);
      lantern(u,y,at,sign<0);
    }
  }
  function crock(x,z,floor,size=1,blue=false) {
    part(vessel,blue?porcelain:0x513726,x,floor,z,size,size,size);
    rod(ink,x,floor+.443*size,z,.11*size,.02);
  }
  function lattice(x,y,z,w,h) {
    source(1,x,y,z+.075,2.46,.22);
    box(blackwood,x,y,z,w+.12,h+.125,.076);
    box(0x978060,x,y,z+.044,w,h,.026,0,0,0,-.75);
    for(let i=-3;i<=3;i++) box(timber,x+i*w/8,y,z+.07,.027,h,.034);
    for(let i=-1;i<=1;i++) box(blackwood,x,y+i*h*.31,z+.075,w,.029,.037);
    box(slate,x,y-h*.5-.09,z+.03,w+.21,.085,.185);
  }
  function portal(x,wallH,red=false,open=false) {
    const floor=.28, top=2.618, paint=red?vermilion:timber;
    box(stone,x,.173,.265,2.4,.244,.61);
    box(slate,x,.12,.644,2.58,.148,.26);
    if(!open)box(blackwood,x,(top+floor)*.5,.096,2.12,top-floor,.19);
    for(const sign of [-1,1]) {
      const sx=x+.966*sign;
      box(blackwood,sx,1.47,.217,.173,2.35,.214);
      box(stone,sx,.449,.217,.25,.34,.29);
      if(open){
        // Leaves are folded into the yard, clear of the walkable opening.
        const u=x+sign*.934;
        box(blackwood,u,1.391,-.388,.094,2.221,1.071);
        for(let i=0;i<6;i++)box(paint,u-sign*.058,1.403,.021-i*.168,.031,2.156,.159);
        for(const y of [.487,1.231,2.267]){
          box(blackwood,u-sign*.08,y,-.396,.048,.081,1.035);
          for(const dz of [.038,-.766])box(brass,u-sign*.109,y,dz,.023,.047,.047);
        }
        rod(brass,u,2.39,.064,.044,.145);
      }else{
        box(0x39251b,x+.435*sign,1.403,.2,.842,2.105,.055);
        for (let i=0;i<5;i++) {
          box(paint,x+(.10+i*.165)*sign,1.41,.238,.158,2.1,.045);
        }
        for(const h of [.57,1.24,2.15]) {
          box(blackwood,x+.434*sign,h,.262,.837,.066,.043);
          for(const dx of [.158,.712]) box(brass,x+dx*sign,h,.294,.034,.034,.033);
        }
        part(melon,brass,x+.135*sign,1.376,.281,.054,.061,.021);
        part(ring,brass,x+.135*sign,1.33,.323,.064,.072,.058);
      }
      box(blackwood,x+1.04*sign,top+.147,.36,.124,.126,.88);
      box(timber,x+1.04*sign,top-.038,.46,.072,.083,.557,-.47);
    }
    box(paint,x,top,.15,2.71,.238,.291);
    box(ink,x,top+.155,.245,3.1,.144,.732);
    box(blackwood,x,top+.115,.667,3.24,.094,.13);
    const h = Math.max(wallH+.10,top+.58);
    const rise = Math.min(.49,h-top-.23);
    const canopy=gateCanopy(rise);
    part(canopy.roof,slate,x,top,0,1,1,1);
    part(canopy.fascia,blackwood,x,top,0,1,1,1);
    canopy.roof.dispose();
    canopy.fascia.dispose();
    for(const [i,a] of canopy.tiles.entries()){
      rod(i%3===1?tile:slate,x+a.x,top+a.y,a.z,.058,a.length,a.angle);
      rod(0x35393a,x+a.x,top+a.tipY,a.tipZ,.064,.075,half);
      rod(0x666761,x+a.x,top+a.tipY,a.tipZ+.042,.029,.015,half);
    }
    for(const side of [-1,1]){
      box(timber,x+1.05*side,top+.234,.467,.19,.196,.614);
      box(blackwood,x+1.05*side,top+.15,.479,.512,.094,.21);
      box(timber,x+1.299*side,top+.183,.138,.102,.179,.446);
      box(blackwood,x+1.482*side,top+.334,.184,.171,.349,.294);
    }
    if(wallH<3.2){
      box(slate,x,top+.315+rise,-.109,3.655,.163,.192);
      for(const s of sides)box(tile,x+s*1.657,top+.383+rise,-.109,.442,.137,.193,0,0,s*.26);
    }
    lantern(x-1.034,top-.292,.652,red);
    if(red) lantern(x+1.034,top-.292,.652,true);
    crock(x+1.52,.253,.28,1.13);
    if(rand()>.37) crock(x+1.921,.199,.28,.79,true);
  }
  function wall(width,height,gateX,isRed,open=false) {
    const spans=open?[[-width/2,gateX-.985],[gateX+.985,width/2]]:[[-width/2,width/2]];
    for(const [left,right] of spans){
      const mid=(left+right)*.5,w=right-left;
      source(0,left,0,.08,1.94,.93,right,.08);
      box(slate,mid,.483,.044,w,.43,.141);
      box(stone,mid,.712,.07,w+.05,.089,.167);
      const blocks=Math.ceil(w/1.054);
      for(let row=0;row<2;row++)for(let j=0;j<blocks+row;j++){
        const start=Math.max(-.5,(j-row*.5)/blocks-.5);
        const end=Math.min(.5,(j+1-row*.5)/blocks-.5);
        const paint=[0x595a56,0x565a59,0x63635f,0x4e5353][(j+row*3)%4];
        box(paint,mid+w*(start+end)*.5,.389+row*.19,.12,(end-start)*w-.015,.177,.075);
      }
    }
    box(blackwood,0,height-.082,.051,width,.127,.161);
    box(slate,0,height+.002,.003,width+.18,.129,.564,.155);
    box(tile,0,height+.116,-.219,width+.07,.095,.14);
    const cap=wallCopings(width+.212);
    part(cap,slate,0,height,0,1,1,1);
    cap.dispose();
    for(let j=-3;j<=3;j++){
      const x=width*j/7;
      if(Math.abs(x-gateX)<2.36||Math.abs(x)<.72||Math.abs(Math.abs(x)-width*.333)<.952)continue;
      box(0x8d8980,x,height*.5+.114,.034,.206,height-.266,.172);
      box(0x5b5750,x,.518,.104,.344,.516,.213);
      box(0x77776d,x,.823,.121,.316,.107,.195);
      box(0x454643,x,height-.167,.11,.31,.158,.196);
    }
    for(let i=-1;i<=1;i++) {
      const x=i*width*.333;
      if(Math.abs(x-gateX)<2.25)continue;
      lattice(x,1.622,.012,1.103,.79);
    }
    portal(gateX,height,isRed,open);
  }
  if (['courtyards','officialMansion','richEstate'].includes(kind)) {
    const plain=kind==='courtyards', official=kind==='officialMansion';
    const hx=plain?18.014:official?18.512:18.245, hz=plain?15.814:official?16.115:15.845;
    const h=plain?2.5:official?3.8:3.0;
    for(const sign of [-1,1]) {
      face(sign*hx,0,sign*half);
      wall(hz*2,h,plain?-sign*GARDEN_ENTRY:sign*3.16,official,plain);
      face(0,sign*hz,sign<0?Math.PI:0);
      wall(hx*2,h,plain?-9.4:0,!plain);
      if(plain)portal(9.4,h);
    }
  }
  if (kind==='poorQuarter') {
    face(0,0);
    for(let i=0;i<4;i++) crock(1.41+i*.46,14.95,.284,.88+rand()*.45,i===2);
  }

  if(kind==='marketPlaza'){
    face(0,0);
    source(0,-4.56,0,-7.68,1.17,.84,4.56,-7.68);
    for(const s of sides){
      box(blackwood,s*3.528,5.31,-7.206,.138,.117,1.714);
      rod(blackwood,s*3.528,5.012,-6.519,.015,.705);
      lantern(s*3.528,4.393,-6.519,true);
      lantern(s*2.636,4.022,-11.43,false);
      rod(blackwood,s*2.636,5.184,-11.43,.019,1.663);
    }
  }
  for(const {x,z,w,facing,lantern:red} of counters(kind)){
    face(x,z,facing);
    source(0,-w*.49,0,0,1.85,.85,w*.49,0);
    for(const s of sides)lantern(s*.855,2.66,.821,red);
  }
  if (!['courtyards','richEstate','officialMansion'].includes(kind)) {
    for(const house of houses) {
      const {x,z,w,d,rotY} = house;
      if (w < 5.5) continue;
      for(const sign of [-1,1]) {
        const facing = rotY + (sign < 0 ? Math.PI : 0);
        const offset = d * .5 + .09;
        face(x+Math.sin(facing)*offset,z+Math.cos(facing)*offset,facing);
        if (kind!=='pocket'&&Math.hypot(x,z)<6)continue;
        const wide = house.stories>=2;
        const door = Math.min(w*.357,3.4);
        const dh = house.thatch ? 2.08 : 2.47;
        box(ink,0,(dh+.31)*.5,.021,door+.084,dh-.31,.043);
        for(let j=0;j<10;j++) {
          box(timber,(j-4.5)*door/10,(dh+.31)*.5,.051,door*.096,dh-.31,.045);
        }
        for (const side of [-1,1]) {
          box(blackwood,side*(door*.5+.054),dh*.5+.14,.068,.096,dh-.21,.138);
          for(const y of [.55,dh*.78])box(blackwood,door*side*.25,y,.089,door*.47,.06,.038);
          part(ring,brass,side*.13,1.27,.1,.078,.081,.078);
          if(wide)box(blackwood,side*w*.469,1.841,.027,.128,2.987,.123);
        }
        box(blackwood,0,dh,.055,door+.38,.168,.235);
        box(stone,0,.283,.197,door+.25,.13,.54);
        if (house.thatch) lattice(w*.328,1.57,.018,w*.174,.82);
        if (sign===1) {
          crock(door*.55+.42,.252,.28,.95);
          if (!house.thatch && !house.withLantern) lantern(-door*.5-.14,2.06,.157,false);
        }
      }
    }
  }
  if (!parts.length) return null;
  const geometry = mergeGeometries(parts,false);
  for (const g of parts) g.dispose();
  geometry.computeBoundingSphere();
  return geometry;
}
