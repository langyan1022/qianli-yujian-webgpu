import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';

let sharedDracoLoader = null;

/**
 * 创建统一配置的 GLTFLoader，自动挂载本地 public/draco/ WASM 解码器，
 * 同时无缝兼容未压缩与 KHR_draco_mesh_compression 压缩的宋代建筑/人物/车马/生灵 GLB 资产。
 */
export function createSongGLTFLoader() {
  const loader = new GLTFLoader();
  if (typeof window !== 'undefined') {
    if (!sharedDracoLoader) {
      sharedDracoLoader = new DRACOLoader();
      sharedDracoLoader.setDecoderPath('./draco/');
    }
    loader.setDRACOLoader(sharedDracoLoader);
  }
  return loader;
}
