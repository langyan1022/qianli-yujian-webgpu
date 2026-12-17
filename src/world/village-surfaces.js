import * as THREE from 'three/webgpu';

// The whole village shares three 256² maps. UVs on a straw course already span
// four repeats along the eaves, unlike the 0–1 UVs on a plaster wall.
function hash(x, y) {
  let h = Math.imul(x, 0x9e3779b1) ^ Math.imul(y, 0x85ebca77);
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

function noise(x, y, n) {
  x *= n; y *= n;
  const i = Math.floor(x), j = Math.floor(y), a = x-i, b = y-j;
  const u = a*a*(3-2*a), v = b*b*(3-2*b), mask = n-1;
  const s = hash(i&mask,j&mask), t = hash(i&mask,(j+1)&mask);
  return ((1-u)*s+u*hash((i+1)&mask,j&mask))*(1-v)
    + ((1-u)*t+u*hash((i+1)&mask,(j+1)&mask))*v;
}

function texture(data, size, srgb = true) {
  const tex = new THREE.DataTexture(data, size, size);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 2;
  tex.needsUpdate = true;
  return tex;
}

const byte = x => Math.min(255,Math.max(0,Math.round(x)));
export function createVillageSurfaceMaps() {
  const size = 256, bytes = size*size*4;
  const earth = new Uint8Array(bytes), straw = new Uint8Array(bytes), relief = new Uint8Array(bytes);
  for (let y=0; y<size; y++) for (let x=0; x<size; x++) {
    const k = 4*(y*size+x), u = x/size, v = y/size;
    const cloud = noise(u,v,4), lumps = noise(u,v,16), grain = noise(u,v,64);
    const grit = hash(x,y)-.5;
    // Uneven capillary staining, a shaded zone below the lintel and patches
    // of coarse clay exposed through the buff-coloured finish.
    const tide = .17+.11*noise(u,0,8)+.055*grain;
    const damp = Math.max(0,1-v/tide);
    const soot = Math.max(0,v-.81)*1.2;
    const chip = Math.max(0,.39-(lumps*.53+grain*.31+cloud*.16));
    const lum = 211+cloud*24+lumps*14+grain*12+grit*19-damp*53-soot*175-chip*132;
    earth[k] = byte(lum-8*damp);
    earth[k+1] = byte(lum-5-19*chip);
    earth[k+2] = byte(lum-17-damp*14-58*chip);
    earth[k+3] = 255;

    // Reed fibres run down the pitch. Thin fibres share a wavering bundle
    // direction. Courses and their cast shadows come from the 3D roof.
    const sway = noise(u,v,8)-.5;
    const fiberX = x+3.1*sway+.6*(cloud-.5);
    const thin = hash(Math.floor(fiberX)&255,67);
    const tuft = hash(Math.floor(fiberX/8)&31,13);
    const groove = Math.pow(Math.abs(fiberX-Math.floor(fiberX)-.5)*2,5);
    const light = 162+thin*60+tuft*22+cloud*20+grit*22-groove*23;
    straw[k] = byte(light+6);
    straw[k+1] = byte(light+1);
    straw[k+2] = byte(light-10+tuft*8);
    straw[k+3] = 255;
    relief[k] = relief[k+1] = relief[k+2] = byte(63+thin*64+tuft*68-groove*39);
    relief[k+3] = 255;
  }
  // A few hairline cracks and short straw splinters in the earth render.
  for (let i=0; i<270; i++) {
    let x=hash(i,55)*size, y=hash(i,56)*size;
    const crack=i<15, dx=hash(i,61)-.5, dy=hash(i,58)*2-1;
    const n=crack ? 7+hash(i,59)*19 : 1+hash(i,60)*4;
    for (let j=0; j<n; j++) {
      const k=((Math.floor(y)&255)*size+(Math.floor(x)&255))*4;
      const change=crack ? -38*(1-j/n) : 18;
      for (let b=0; b<3; b++) earth[k+b]=byte(earth[k+b]+change);
      y+=crack ? .9 : dy;
      x+=crack ? dx+.95*(hash(i,j)-.5) : 1;
    }
  }
  const thatchMap=texture(straw,size), thatchBump=texture(relief,size,false);
  thatchMap.repeat.set(.72,.75);
  thatchBump.repeat.copy(thatchMap.repeat);
  return {mudMap:texture(earth,size),thatchMap,thatchBump};
}

// Near the tiled houses a single atlas serves lime wash, split cedar, courses of
// blue stone and four hand-lettered lintels. Keep the old walls intact as LOD.
export function createVillageJoineryMap() {
  const n = 512, data = new Uint8Array(n * n * 4);
  function paint(x, y, r, g, b) {
    const i = (y * n + x) * 4;
    data[i] = byte(r);
    data[i + 1] = byte(g);
    data[i + 2] = byte(b);
    data[i + 3] = 255;
  }
  for (let y = 0; y < 256; ++y) {
    for (let x = 0; x < 256; ++x) {
      const u = x / 256, v = y / 256;
      const a = noise(u, v, 4), b = noise(u, v, 16), c = noise(u, v, 64);
      const grit = hash(x, y) - .5;
      const bleed = .18 + .16 * noise(u, 0, 8) + .052 * c;
      const damp = Math.max(0, 1 - v / bleed);
      const shade = 1 - THREE.MathUtils.smoothstep(Math.min(u, 1 - u), 0, .108);
      const flake = Math.max(0, .39 + damp * .27 - a * .27 - b * .39 - c * .34);
      const lime = 215 + 27*a + 14*b + 9*c + grit*18 - 25*shade
        - 53*damp - 143*flake - 66*THREE.MathUtils.smoothstep(v, .74, 1);
      paint(x, y, lime, lime - 5 - 28*flake, lime - 15 - 60*flake - damp*17);

      const knot = Math.hypot((u - .34) * .65, (v - .57) * 2.8);
      const line = x + 6.5*a + b + Math.sin(7*v + 3*u) * 2 - 9*Math.exp(-knot * 12);
      const fiber = hash(Math.floor(line), 91);
      const grain = 178 + 40*fiber + 17*Math.sin(line*.62) + 32*a + grit*14
        - (knot < .13 ? 26 + Math.sin(260*knot)*22 : 0);
      paint(x + 256, y, grain + 13, grain, grain - 9);

      if (y >= 108) continue;
      const sy = y + (b - .5)*3 + grit;
      const course = sy < 48 ? 0 : 1;
      const sx = x + course * 19 + 2.7*(a - .5) + grit*1.3;
      const brick = Math.floor(sx / 41);
      const d = Math.min(Math.abs(sy - 48) * .37, Math.abs(sx - Math.round(sx/41)*41));
      const pit = 154 + 32*a + 24*b + c*22 + grit*36;
      const moss = Math.max(0, 1 - y/43) * (.46 + .8*c);
      const worn = pit + hash(brick, course)*44 - 66*moss
        - (d < 1 ? 78 : d < 2 ? 24 : d < 3 ? -13 : 0);
      paint(x, 256 + y, worn - 12*moss, worn, worn - 25*moss);
      paint(x + 256, 256 + y, pit+24, pit+25, pit+22);
    }
  }

  // Each stroke is in a ten-unit box, with the first character on the right.
  // A small custom brush keeps the signs identical with or without a CJK font.
  const strokes = {
    山: [[5,1,5,8.4],[1.2,3.9,1.2,8.6,8.8,8.2],[8.8,3.5,8.8,9]],
    居: [[2,1.5,8,1,7.9,3.1,2,3.4],[2.1,1.4,2,4.8,1.7,7,.6,9],
      [2.6,5.1,9.2,4.7],[5.9,3.4,5.6,6.6],[3.6,6.5,3.7,9.2],[3.6,6.8,8.2,6.5,8,9],[3.8,8.8,8,8.6]],
    竹: [[2.6,.8,1.9,2.5,.6,4.4],[2,2.9,4.6,2.6],[3.1,2.9,3,9],
      [6.4,.7,5.7,2.6,4.6,4.5],[5.8,2.9,9.4,2.4],[7.7,2.9,7.6,8.7,6.3,8]],
    里: [[1.9,1.5,2.3,5.4],[2,1.6,8,1.2,7.7,5.3],[2.2,3.5,7.9,3],[2.3,5.1,7.7,4.8],
      [5,1.5,5.1,8.6],[1.7,7,8.4,6.5],[.7,9,9.4,8.5]],
    半: [[1.6,1.6,3.2,3.1],[8.4,1.2,6.8,3.2],[1.5,4.4,8.4,4],[.6,6.5,9.3,6.1],[5,.9,5,9.3]],
    水: [[1,3.9,3.5,3.6,2.4,6.2,.6,8.1],[5,1,5,8.9,3.5,8.1],
      [8.6,2.5,6.3,4.6],[5.2,2.8,6.8,6.2,9.3,8.1]],
    月: [[2.8,1.5,2.7,5,2.3,7.7,1,9.2],[2.8,1.6,8,1.1,7.9,8.9,6.3,8.1],
      [2.9,3.9,7.8,3.5],[2.7,6.2,7.8,5.8]],
  };
  for (const [i, title] of ['山居', '竹里', '半山', '水月'].entries()) {
    const x0 = (i % 2)*256, y0 = 364 + Math.floor(i/2)*74;
    for (let y = 0; y < 74; ++y) for (let x = 0; x < 256; ++x) {
      const gold = Math.min(x, 255-x, y, 73-y);
      const p = hash(x,y) * 10 + 6 * Math.sin(.7*y + .015*x);
      if (gold === 6 || gold === 7) paint(x0+x,y0+y,177+p,129+p,67+p);
      else if (x > 38 && x < 53 && y > 17 && y < 32) paint(x0+x,y0+y,157+p,53,33);
      else paint(x0+x,y0+y,39+p,46+p,39+p);
    }
    for (let j = 0; j < title.length; j++) for (const stroke of strokes[title[j]]) {
      for (let k = 2; k < stroke.length; k += 2) {
        for (let step = 0; step <= 50; ++step) {
          const t = step/50, u = 1-t;
          const px = x0 + 134 - 66*j + 5.5*(stroke[k-2]*u+stroke[k]*t);
          const py = y0 + 63 - 5.2*(stroke[k-1]*u+stroke[k+1]*t);
          const r = 1.45 + .98*Math.sin(2.5*t+.6);
          for (let x = Math.floor(px-r); x <= px+r; x++) for (let y = Math.floor(py-r); y <= py+r; y++) {
            if ((x-px)**2 + (y-py)**2 < r*r) paint(x,y,248,205+hash(x,y)*32,131);
          }
        }
      }
    }
  }
  const atlas = texture(data, n);
  atlas.name = 'village-lime-cedar-ashlar-lettering';
  atlas.wrapS = atlas.wrapT = THREE.ClampToEdgeWrapping;
  return atlas;
}

// Replace the shared bamboo fan once, keeping all the original wind uniforms,
// per-tile bounds, stalk positions and instance counts. A raised central crease
// catches the light. Fine branches connect the old floating sprays to the culm.
export function refineVillageBamboo(root) {
  let folded;
  for(const obj of root.children) {
    if (!obj.isInstancedMesh || !obj.name.startsWith('bamboo-crowns-')) continue;
    if (!folded) folded=foldBamboo(obj.geometry);
    obj.geometry=folded;
    obj.computeBoundingSphere();
  }
}

function foldBamboo(source) {
  const {position,color}=source.attributes;
  if(!color||position.count%5!==0) return source;
  const pos=[],rgb=[],indices=[];
  const p = new THREE.Vector3(), a=p.clone(), b=p.clone(), c=p.clone(), d=p.clone(), tip=p.clone();
  const add=(pt,i,scale)=>{
    pos.push(pt.x,pt.y,pt.z);
    rgb.push(color.getX(i)*scale,color.getY(i)*scale,color.getZ(i)*scale);
  };
  const prev=new THREE.Vector3();
  for(let i=0; i<position.count; i+=5) {
    a.fromBufferAttribute(position,i);
    b.fromBufferAttribute(position,i+1);
    c.fromBufferAttribute(position,i+2);
    d.fromBufferAttribute(position,i+3);
    tip.fromBufferAttribute(position,i+4);
    const h=hash(i,9), base=pos.length/3;
    a.lerp(b,.5);
    c.y-=.004*h;
    d.y+=.004*h;
    tip.y-=(.005+hash(i,10)*.017);
    p.lerpVectors(c,d,.5);
    p.y+=.0026;
    add(a,i,.94); add(c,i+2,.82); add(p,i+2,1.32); add(d,i+3,1.04); add(tip,i+4,1.12);
    indices.push(base,base+2,base+1,base,base+3,base+2,base+1,base+2,base+4,base+2,base+3,base+4);

    if(i>0 && a.distanceToSquared(prev)<1e-7) continue;
    prev.copy(a);
    const j=pos.length/3;
    const stemY=a.y-.052;
    p.set(.085*stemY**2.15,stemY,0);
    add(p,i,.8); p.y+=.004; add(p,i,.88); add(a,i,1);
    indices.push(j,j+1,j+2);
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}
