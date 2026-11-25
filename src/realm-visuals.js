import * as THREE from 'three/webgpu';

export const BLADE_COLORS = Object.freeze([
  0x2a5a66,
  0x8a6a1f,
  0x2f6b46,
  0x2f4f8a,
  0x8a3b2a,
  0x9a9480,
]);

export function bladeColorForRealmIndex(index) {
  if (!Number.isFinite(index)) return BLADE_COLORS[0];
  const clamped = Math.max(0, Math.min(BLADE_COLORS.length - 1, Math.round(index)));
  return BLADE_COLORS[clamped];
}

export function applyBladeTint(materials, realm) {
  if (!materials || !Number.isFinite(realm)) throw new TypeError('剑光染色需要有效材质与境界序号');
  const color = bladeColorForRealmIndex(realm);
  for (const key of ['silver', 'silverShade', 'edge']) {
    const material = materials[key];
    if (material?.emissive) material.emissive.setHex(color);
  }
  return new THREE.Color(color);
}
