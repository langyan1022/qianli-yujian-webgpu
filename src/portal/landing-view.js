import { Group, Sphere } from 'three/webgpu';

// A portal can look into a streamed-out district. Check its ground footprint
// against the landing shot rather than enabling it in the departure view.
// Include the near field on both sides for the sun and water passes.
export function landingView(root, target, aspect, resident) {
  const [x,,z] = target.arrivalPosition;
  const dx = Math.sin(target.arrivalYaw), dz = -Math.cos(target.arrivalYaw);
  const halfWidth = Math.tan(75 * Math.PI / 360) * aspect;
  const corner = Math.hypot(1, halfWidth);
  const sphere = new Sphere(), seen = new Set(), meshes = [];
  root.traverse(mesh => {
    if (!mesh.isMesh || mesh.isSkinnedMesh || mesh.isWater ||
        mesh.morphTargetInfluences || !mesh.material?.visible) return;
    // Ground-level shop displays, ornamental tiles, animated crowds and
    // distant props are streamed separately when the player goes on foot.
    if ((mesh.userData.reflectionDetail && !mesh.material.map) || mesh.morphTexture || mesh.walkCycle ||
        /^(Statue_|display-)/.test(mesh.name)) return;
    const geometry = mesh.geometry, position = geometry?.attributes.position;
    const bounds = mesh.isInstancedMesh ? mesh.boundingSphere : geometry?.boundingSphere;
    if (!position?.array || !bounds || bounds.isEmpty() || seen.has(geometry) ||
        resident.has(position.data || position)) return;
    sphere.copy(bounds).applyMatrix4(mesh.matrixWorld);
    const a = sphere.center.x - x, b = sphere.center.z - z;
    const radius = sphere.radius, d2 = a*a+b*b;
    const reach = mesh.name==='long-scroll-static-chunk' ? 325 : 275;
    if (d2 > (reach + radius)**2 || !Number.isFinite(radius)) return;
    const forward = a*dx + b*dz + 37;
    const side = Math.abs(b*dx - a*dz);
    if (d2 > 110**2 && (forward < -radius || side > halfWidth*forward + corner*radius)) return;
    seen.add(geometry);
    meshes.push(mesh);
  });
  return meshes;
}

// In r188 the render list is captured synchronously. Borrow individual
// leaves for that capture only. No reparenting, matrix updates or changes
// to the live world's visibility while the asynchronous work is in flight.
export function withVisibleLeaves(meshes, capture) {
  const group = new Group();
  group.matrixWorldAutoUpdate = false;
  const restore = [];
  try {
    for (const mesh of meshes) {
      if (mesh.children.length) continue;
      restore.push([mesh,mesh.visible,mesh.frustumCulled,mesh.layers.mask]);
      group.children.push(mesh);
      mesh.visible = true;
      mesh.frustumCulled = false;
      if (mesh.userData.districtLayers != null) mesh.layers.mask = mesh.userData.districtLayers;
    }
    if (group.children.length) return capture(group);
  } finally {
    for (const [mesh,visible,cull,mask] of restore) {
      mesh.visible = visible;
      mesh.frustumCulled = cull;
      mesh.layers.mask = mask;
    }
  }
}

// r188 shares the attributes registered here with its shadow, water and
// normal passes. Use its geometry manager so normal disposal still frees
// everything. Never detach a mesh or upload mutable instance transforms.
export async function sendLandingBuffers(renderer, meshes, active, paint) {
  const manager = renderer._geometries, resident = renderer.info.memoryMap;
  if (!manager?.updateForRender) return;
  const limit = 6 * 1024 * 1024;
  let used = 0, count = 0, until = performance.now() + 5;
  for (const mesh of meshes) {
    if (!active()) return;
    const geometry = mesh.geometry, position = geometry.attributes.position;
    if (resident.has(position.data || position)) continue;
    const attributes = Object.values(geometry.attributes);
    const bytes = attributes.reduce((n,attr) => n + (attr.array?.byteLength || 0),
      geometry.index?.array.byteLength || 0);
    if (used && (used+bytes > limit || count>=36 || performance.now()>=until)) {
      await paint();
      if (!active()) return;
      used = count = 0;
      until = performance.now() + 5;
      if (resident.has(position.data || position)) continue;
    }
    manager.updateForRender({geometry,material:mesh.material,getAttributes:()=>attributes});
    used += bytes;
    count++;
  }
}
