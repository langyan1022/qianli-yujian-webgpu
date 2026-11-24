import * as THREE from 'three/webgpu';
import { uniform } from 'three/tsl';
import { ImprovedNoise } from 'three/addons/math/ImprovedNoise.js';
import { createMountainCloudLayer } from './tsl/vfx-world-node.js';

function cloudTexture() {
  const width = 256, height = 128, pixels = new Uint8Array(width * height * 4), noise = new ImprovedNoise();
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const u = x / (width - 1) * 2 - 1, v = y / (height - 1) * 2 - 1;
    const billows = noise.noise(u * 3.7 + 5, v * 3.4 + 2, 8) * .17
      + noise.noise(u * 8.4 + 7, v * 7.6, 13) * .075;
    const envelope = Math.max(0, 1 - u * u - v * v + billows);
    const border = THREE.MathUtils.smoothstep(1 - Math.abs(u), 0, .18) * THREE.MathUtils.smoothstep(1 - Math.abs(v), 0, .18);
    const alpha = THREE.MathUtils.smoothstep(envelope, .03, .68) * .76 * border;
    const light = THREE.MathUtils.clamp(.84 + v * .075 + billows * .34, .68, 1);
    const i = (y * width + x) * 4;
    pixels[i] = light * 255; pixels[i + 1] = light * 255; pixels[i + 2] = light * 255; pixels[i + 3] = alpha * 255;
  }
  const texture = new THREE.DataTexture(pixels, width, height, THREE.RGBAFormat);
  texture.needsUpdate = true;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  return texture;
}

export function createAtmosphere() {
  const centers = [
    [-8200, 278, -320, 460, 74], [-7100, 295, -460, 520, 82], [-5800, 286, -390, 480, 76], [-4500, 305, -440, 510, 86],
    [-690, 268, -310, 260, 50], [-390, 276, -370, 230, 44], [260, 272, -345, 255, 48], [620, 282, -370, 310, 58],
    [-1220, 295, -510, 450, 82], [-1460, 315, -680, 520, 92], [-1980, 340, -720, 480, 86], [-2520, 390, -860, 640, 98],
    [-2900, 325, -650, 480, 88], [-3460, 360, -820, 560, 88], [-1900, 285, 420, 460, 68], [-2570, 310, 790, 540, 84],
    [1120, 290, -460, 430, 74], [1600, 315, -650, 460, 86], [2070, 355, -740, 560, 90], [2480, 415, -800, 620, 102],
    [3010, 345, -660, 480, 92], [3620, 365, -760, 540, 84], [2230, 292, 720, 520, 78], [2810, 320, 980, 600, 90],
    [-530, 295, 490, 390, 72], [440, 340, 420, 450, 88], [-1080, 365, 650, 490, 90], [1380, 385, 480, 550, 102],
    [4700, 305, -620, 560, 80], [6100, 315, -720, 620, 86], [7350, 298, -460, 520, 82], [8350, 312, -520, 560, 88],
    [-6400, 295, 680, 520, 80], [5400, 325, 920, 580, 82], [7600, 305, 640, 520, 80],
  ];
  const highCenters = [
    [-7800, 460, -440, 880, 140], [-5600, 480, -480, 900, 145], [-3600, 490, -400, 780, 130],
    [-2600, 470, -430, 820, 130], [-1700, 500, -520, 940, 160], [-700, 450, -360, 700, 110],
    [350, 490, -470, 860, 140], [1400, 455, -390, 740, 120], [2300, 520, -540, 900, 160],
    [3400, 470, -430, 780, 130], [5200, 495, -560, 980, 150], [7400, 475, -450, 860, 136],
  ];

  const cTex = cloudTexture();
  const uTime = uniform(0.0);
  const uCloudDark = uniform(new THREE.Color(0.62, 0.74, 0.71));
  const uCloudLit = uniform(new THREE.Color(0.96, 0.93, 0.81));

  const mainLayer = createMountainCloudLayer({
    name: 'layered-cloud-sea',
    centers,
    layersPerCenter: 3,
    cloudTexture: cTex,
    uTime,
    uAlphaValue: 1.0,
    uCloudDark,
    uCloudLit,
    isHigh: false,
  });

  const highLayer = createMountainCloudLayer({
    name: 'high-cloud-bands',
    centers: highCenters,
    layersPerCenter: 2,
    cloudTexture: cTex,
    uTime,
    uAlphaValue: 0.42,
    uCloudDark,
    uCloudLit,
    isHigh: true,
  });

  mainLayer.sprite.add(highLayer.sprite);

  return {
    clouds: mainLayer.sprite,
    update(time) {
      uTime.value = time;
    },
  };
}
