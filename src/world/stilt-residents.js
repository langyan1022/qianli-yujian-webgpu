export function wayfarers(pavilions=[]) {
  const routes=[];
  for(const {x,z,s,floor,seed,side,teaX,teaZ} of pavilions){
    const px=x+s*teaX+side*.561,pz=z+s*teaZ;
    const turn=-side*Math.PI/2;
    routes.push({
      purpose:'serve-travellers', turn, phase:seed%43/43, speed:.36,
      points:[[px,floor,pz-.24],[px,floor,pz+.24]],
      distances:[0,.48], length:.48, heightAt:()=>floor,
      opens:5.41+seed%5*.29, closes:20.39+seed%7*.26, pause:7.1+seed%6,
    });
    const pair=seed%3!==1;
    for(const k of pair?[-1,1]:[1]){
      // Fixed setback from the front edge avoids clipping a larger bench.
      const seatX=x-side*(s*3.1625+.143);
      const seatZ=z+teaZ*s+(pair?k*.729:0);
      const look=pair?k*side*.39:0;
      routes.push({
        purpose:'rest-on-bench', turn:-turn+look, phase:(seed*k%47+47)%47/47,
        speed:0, length:0, distances:[0], points:[[seatX,floor,seatZ]],
        seat:{look,turn:0,greets:null,guest:k},
        opens:6.18+seed%6*.38+(k+1)*.86, closes:18.11+seed%5*.417+(1-k)*.67,
      });
    }
  }
  return routes;
}

// All paths are tied to the same local coordinates as their furniture.
// Keep separate storeys separate even where the outdoor ground sampler
// only knows about the first landing.
export function stiltResidents(buildings, groundAt) {
  const tasks = [];
  for (const { group, stiltDesign: d } of buildings) {
    if (!d) continue;
    const { x, y, z } = group.position;
    const yaw = group.rotation.y, scale = group.scale.x;
    const c = Math.cos(yaw) * scale, s = Math.sin(yaw) * scale;
    let seed = Math.abs(Math.floor(3719 * x + 137 * z)) | 1;
    function random() {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    }
    function route(purpose, a, b, floor, turn, opens, closes, pause) {
      const deck = floor == null ? null : y + floor * scale;
      const points = [a,b].map(([u,v]) => {
        const px = x + c*u + s*v, pz = z - s*u + c*v;
        return [px, deck ?? groundAt(px,pz), pz];
      });
      const length = Math.hypot(a[0]-b[0],a[1]-b[1])*scale;
      tasks.push({
        purpose, points, distances:[0,length], length,
        heightAt:deck==null ? null : () => deck,
        turn:yaw+turn, phase:random(), speed:.37+.18*random(),
        opens:opens+random(), closes:closes+random(), pause:pause+3*random(),
      });
    }

    // A host moves beside the tea table, leaving the entire stair approach clear.
    const side = Math.sign(d.teaX);
    const u = d.teaX + side*(.394+.329/scale);
    route('brew-tea', [u,1.54], [u,2.084], d.floor, -side*Math.PI/2, 6, 20.5, 6);
    if (d.gallery) {
      const v = d.gallery.front-.433;
      route('watch-river', [-1.18,v], [1.13,v], d.gallery.y, 0, 5.1, 19.5, 8);
    }
    const rack = d.garden?.rack;
    if (rack) {
      const [x,,z] = rack;
      route('dry-harvest', [x-.34,z+.57/scale], [x+.36,z+.57/scale],
        null, Math.PI, 7.4, 16.7, 4);
    }
  }
  return tasks;
}
