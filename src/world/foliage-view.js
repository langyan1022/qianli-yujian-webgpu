import { Frustum, Matrix4, Quaternion, Vector3 } from 'three/webgpu';

// Only a small subset of a 20 km instance buffer is near the player. Keep its
// source indices so turning the camera never scans or recopies the whole map.
export function updateNearbyInstances(batch, x, z, radiusSq) {
  let count = 0;
  if ((batch.cx - x) ** 2 + (batch.cz - z) ** 2 <= batch.outerR2) {
    const { xs, zs } = batch;
    for (let i = 0; i < batch.total; i++) {
      if ((xs[i] - x) ** 2 + (zs[i] - z) ** 2 > radiusSq) continue;
      if (count === batch.near.length) {
        const next = new Uint32Array(Math.min(batch.total, Math.max(32, count * 2)));
        next.set(batch.near);
        batch.near = next;
      }
      batch.near[count++] = i;
    }
  }
  batch.nearCount = count;
  batch.dirty = true;
}

function submit(attribute, start, end) {
  // Two compactions can precede a GPU upload (e.g. a teleport during warmup).
  // Include the full live prefix whenever the previous upload is still pending.
  if (attribute.updateRanges?.length) start = 0;
  attribute.clearUpdateRanges();
  attribute.addUpdateRange(start * attribute.itemSize, (end - start) * attribute.itemSize);
  attribute.needsUpdate = true;
}

function copySlot(dst, src, size, slot, source) {
  for (let k = 0; k < size; k++) dst[slot * size + k] = src[source * size + k];
}

function compact(batch, planes, eye, sun, reach, cropScale, output = batch, ramparts) {
  const { obj } = output;
  const { near, nearCount, baseMat, baseCol, instAttrs, xs, ys, zs, radii } = batch;
  if (!output.shown || output.shown.length < nearCount) {
    output.shown = new Uint32Array(near.length);
    output.shownCount = 0;
  }
  let count = 0, first = Infinity;
  outer: for (let k = 0; k < nearCount; k++) {
    const i = near[k];
    if (batch.distant) {
      // Compare the projected size of each clump, not the size of the field.
      // Stagger the transition across rows and keep full blades when zoomed.
      const range = cropScale * radii[i] * (.91 + (i * 7 % 17) * .01125);
      const far = planes && (xs[i]-eye.x)**2 + (ys[i]-eye.y)**2 + (zs[i]-eye.z)**2 > range*range;
      if (Boolean(far) !== (output === batch.distant)) continue;
    } else if (batch.lod) {
      const far = planes && (xs[i]-eye.x)**2 + (ys[i]-eye.y)**2 + (zs[i]-eye.z)**2 > batch.lod.distance ** 2;
      if (Boolean(far) !== batch.lod.far) continue;
    }
    if (planes && ys) {
      const x = xs[i], y = ys[i], z = zs[i];
      // Accept both the instance and its reflection in the river (y=0).
      // The margin covers wind, wave height and sub-threshold camera motion.
      const dx=x-eye.x, dy=y-eye.y, dz=z-eye.z;
      const d2=dx*dx+dy*dy+dz*dz;
      const margin = radii[i] + 3 + Math.sqrt(Math.min(d2, batch.cullR2)) * .024;
      // Keep an independent cylinder around the sun's axis. This covers
      // the diagonal of its depth map, the camera boom and shadow snapping.
      const depth = batch.street && sun ? dx*sun.x+dy*sun.y+dz*sun.z : 0;
      const casts = batch.street && obj.castShadow && sun && d2-depth*depth <= (reach+margin)**2;
      if (!casts && batch.street && ramparts?.covered(x,y,z,radii[i],radii[i],radii[i])) continue;
      for (let j = 0; !casts && j < 6; j++) {
        const { normal: n, constant } = planes[j];
        if (x*n.x + z*n.z + Math.abs(y*n.y) + constant < -margin) continue outer;
      }
    }
    if (count >= output.shownCount || output.shown[count] !== i) {
      first = Math.min(first, count);
      output.shown[count] = i;
      copySlot(obj.instanceMatrix.array, baseMat, 16, count, i);
      if (baseCol) copySlot(obj.instanceColor.array, baseCol, 3, count, i);
      for (const a of instAttrs) copySlot(a.attr.array, a.base, a.itemSize, count, i);
    }
    count++;
  }
  output.shownCount = obj.count = count;
  obj.visible = count > 0;
  if (first >= count) return;
  submit(obj.instanceMatrix, first, count);
  if (baseCol) submit(obj.instanceColor, first, count);
  for (const a of instAttrs) submit(a.attr, first, count);
}

// Camera grass is re-seeded when the player crosses a grid boundary. Remember
// the unfiltered layout until then, so a turn in place can bring stems back.
export function snapshotMeadow(batch) {
  const { obj } = batch;
  if (!batch.near) {
    const n = obj.instanceMatrix.count;
    batch.near = Uint32Array.from({length:n}, (_,i)=>i);
    batch.xs = new Float32Array(n);
    batch.ys = new Float32Array(n);
    batch.zs = new Float32Array(n);
    batch.radii = new Float32Array(n);
    batch.baseMat = new Float32Array(16*n);
    batch.instAttrs = [];
    batch.cullR2 = 170**2;
  }
  const count = obj.count;
  batch.baseMat.set(obj.instanceMatrix.array.subarray(0, 16*count));
  if (obj.instanceColor) {
    batch.baseCol ??= new Float32Array(obj.instanceColor.array.length);
    batch.baseCol.set(obj.instanceColor.array.subarray(0, 3*count));
  }
  if (!obj.geometry.boundingSphere) obj.geometry.computeBoundingSphere();
  const s = obj.geometry.boundingSphere, matrix = new Matrix4();
  const extent = s.center.length() + s.radius;
  for (let i = 0; i < count; i++) {
    matrix.fromArray(batch.baseMat, i*16);
    batch.xs[i] = matrix.elements[12];
    batch.ys[i] = matrix.elements[13];
    batch.zs[i] = matrix.elements[14];
    batch.radii[i] = extent * matrix.getMaxScaleOnAxis();
  }
  batch.nearCount = count;
  batch.shownCount = 0;
  batch.dirty = true;
}

export function createFoliageView(districts) {
  const frustum = new Frustum(), matrix = new Matrix4();
  const eye = new Vector3(), rotation = new Quaternion();
  const light = new Vector3();
  let last = null, fx, fy, extent = 0;
  return (batches, camera = null, sun = null, reach = 0) => {
    const lightChanged = extent !== reach || (sun && light.distanceToSquared(sun) > .0001);
    if(lightChanged){
      if(sun)light.copy(sun).normalize();
      else light.set(0,0,0);
      extent=reach;
    }
    let changed = camera !== last;
    if (camera) {
      const p = camera.projectionMatrix.elements;
      const drift=districts?.drift??1;
      changed ||= eye.distanceToSquared(camera.position) > drift*drift ||
        Math.abs(rotation.dot(camera.quaternion)) < .99996 ||
        Math.abs(fx - p[0]) > .01 || Math.abs(fy - p[5]) > .01;
      if (changed) {
        eye.copy(camera.position);
        rotation.copy(camera.quaternion);
        fx = p[0];
        fy = p[5];
        camera.updateWorldMatrix(true, false);
        matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
        frustum.setFromProjectionMatrix(matrix, camera.coordinateSystem, camera.reversedDepth);
      }
    }
    last = camera;
    const zoom=camera?.isOrthographicCamera?Infinity:Math.max(1,(fy||0)/1.664);
    districts?.update(camera?frustum.planes:null,eye,sun?light:null,reach,changed||lightChanged,zoom);
    const cropScale = camera?.isOrthographicCamera ? Infinity : 65 * Math.max(1, (fy || 0) / Math.sqrt(3));
    const planes = camera ? frustum.planes : null;
    for (const batch of batches) {
      if (batch.dirty || (batch.ys && batch.nearCount && (changed || (batch.street && lightChanged)))) {
        compact(batch, planes, eye, sun ? light : null, reach, cropScale, batch, districts?.ramparts);
        if (batch.distant) compact(batch, planes, eye, sun ? light : null, reach, cropScale, batch.distant);
        batch.dirty = false;
      }
    }
  };
}
