import * as T from 'three/webgpu';
import { buildSeatedRiderGeometryFromHuman, createSongHumanPBRMaterial } from '../instanced-morph-pipeline.js';
import { getSongCreatureMaterial } from '../song-creatures.js';
import { precompileObjectAsync } from '../tsl/webgpu-core.js';

// Middle distance uses the same fitted labourer's body as the close coach.
// Tackle follows the driver's seat, including when a road changes pitch.
export async function coachCrew(root, pack, reins, capacity, prefix) {
  const id = ['song-laborer', 'song-commoner'].find(k => pack[k]?.sourceScene);
  if (!id || !capacity) return null;
  const entry = pack[id];
  const seat = buildSeatedRiderGeometryFromHuman(entry, { coach: true, saddleY: .185, saddleZ: .016, scale: .86 });
  if (!seat) return null;
  const cloth = createSongHumanPBRMaterial(entry.srcMaterial, {
    isStaticInstanced: true, tintStrength: .75, archetypeKey: id,
  });
  const driver = new T.InstancedMesh(seat, cloth, capacity);
  driver.name = prefix + '-carriage-coachmen';
  driver.userData.model = id;
  driver.instanceMatrix.setUsage(T.DynamicDrawUsage);
  const tint = new T.Color(0x547378);
  for (let i = 0; i < capacity; i++) driver.setColorAt(i, tint);
  const lines = new T.InstancedMesh(reins, getSongCreatureMaterial(), capacity);
  lines.name = prefix + '-carriage-reins';
  lines.instanceMatrix = driver.instanceMatrix;
  for (const mesh of [driver, lines]) {
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    mesh.count = 0;
    mesh.visible = false;
    await precompileObjectAsync(mesh);
  }
  root.add(driver, lines);
  return {driver, lines};
}
