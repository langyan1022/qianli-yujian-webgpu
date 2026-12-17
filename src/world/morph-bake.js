import * as THREE from 'three/webgpu';

// Animation sampling is shared by the browser worker and the synchronous
// path used by authoring tools or when a model needs a custom loader.
/**
 * 对非索引或扁平化几何体按空间位置自动焊接法线（平滑折面硬棱，保留拓扑索引不变以兼容所有 Morph Targets！）
 */
export function computeWeldedSmoothNormals(posAttr, indexAttr = null, outNormalArray = null, quant = 2000) {
  const vCount = posAttr.count;
  const normals = outNormalArray || new Float32Array(vCount * 3);
  normals.fill(0);

  const pA = new THREE.Vector3();
  const pB = new THREE.Vector3();
  const pC = new THREE.Vector3();
  const cb = new THREE.Vector3();
  const ab = new THREE.Vector3();

  const triCount = indexAttr ? Math.floor(indexAttr.count / 3) : Math.floor(vCount / 3);
  for (let t = 0; t < triCount; t++) {
    const i0 = indexAttr ? indexAttr.getX(t * 3) : t * 3;
    const i1 = indexAttr ? indexAttr.getX(t * 3 + 1) : t * 3 + 1;
    const i2 = indexAttr ? indexAttr.getX(t * 3 + 2) : t * 3 + 2;
    pA.fromBufferAttribute(posAttr, i0);
    pB.fromBufferAttribute(posAttr, i1);
    pC.fromBufferAttribute(posAttr, i2);
    cb.subVectors(pC, pB);
    ab.subVectors(pA, pB);
    cb.cross(ab);
    normals[i0 * 3] += cb.x; normals[i0 * 3 + 1] += cb.y; normals[i0 * 3 + 2] += cb.z;
    normals[i1 * 3] += cb.x; normals[i1 * 3 + 1] += cb.y; normals[i1 * 3 + 2] += cb.z;
    normals[i2 * 3] += cb.x; normals[i2 * 3 + 1] += cb.y; normals[i2 * 3 + 2] += cb.z;
  }

  // 按量化空间坐标聚合共位顶点法线，彻底消除 flatShading 硬棱！
  const buckets = new Map();
  for (let i = 0; i < vCount; i++) {
    const key = `${Math.round(posAttr.getX(i) * quant)},${Math.round(posAttr.getY(i) * quant)},${Math.round(posAttr.getZ(i) * quant)}`;
    let acc = buckets.get(key);
    if (!acc) {
      acc = [0, 0, 0];
      buckets.set(key, acc);
    }
    acc[0] += normals[i * 3];
    acc[1] += normals[i * 3 + 1];
    acc[2] += normals[i * 3 + 2];
  }
  for (let i = 0; i < vCount; i++) {
    const key = `${Math.round(posAttr.getX(i) * quant)},${Math.round(posAttr.getY(i) * quant)},${Math.round(posAttr.getZ(i) * quant)}`;
    const acc = buckets.get(key);
    const len = Math.hypot(acc[0], acc[1], acc[2]) || 1;
    normals[i * 3] = acc[0] / len;
    normals[i * 3 + 1] = acc[1] / len;
    normals[i * 3 + 2] = acc[2] / len;
  }
  return normals;
}

/**
 * 骨骼动画（FBX / GLB SkinnedMesh + AnimationClip）运行时自动烘焙为 WebGPU InstancedMesh Morph Targets！
 * 融合 webgl_loader_fbx.html 与 webgl_instancing_morph.html：任何骨骼模型加载后只需 1 个 Draw Call 即可实例化几百个！
 */
export function bakeSkinnedClipToMorphTargets(rootObj, skinnedMesh, clip, {
  numFrames = 12,
  targetHeight = 0.62,
  rotY = 0,
  alignMinYToZero = true,
  weldQuant = 400,
  bakeMorphNormals = true,
  idleClip = null,
} = {}) {
  const srcGeo = skinnedMesh.geometry;
  const posAttr = srcGeo.attributes.position;
  const vCount = posAttr.count;
  const mixer = new THREE.AnimationMixer(rootObj);
  const action = mixer.clipAction(clip);
  action.play();

  const dur = Math.max(0.05, clip.duration);
  const sampledFrames = [];
  const tmpV = new THREE.Vector3();
  const meshWorldMat = new THREE.Matrix4();

  // Preserve the artist's split normals at garment seams. Sampling the
  // posed attribute includes both blend shapes and the bone transforms.
  const poseNormals=[];
  const yaw=new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().makeRotationY(rotY));
  const toNormal=new THREE.Matrix3();
  const baseFrame=idleClip?numFrames:0;
  let minX = Infinity, maxX = -Infinity;
  let minY = Infinity, maxY = -Infinity;
  let minZ = Infinity, maxZ = -Infinity;
  let globalMinY = Infinity;

  // An inactive instance has zero morph weights. Give it a grounded
  // resting silhouette instead of freezing the first swing of a walk.
  for (let f = 0; f < numFrames + (idleClip ? 1 : 0); f++) {
    if (f === numFrames) {
      action.stop();
      mixer.clipAction(idleClip).play();
    }
    mixer.setTime(f === numFrames ? 0 : (f / numFrames) * dur);
    rootObj.updateMatrixWorld(true);
    skinnedMesh.skeleton.update();
    meshWorldMat.copy(skinnedMesh.matrixWorld);

    const frameArr = new Float32Array(vCount * 3);
    let directions=srcGeo.attributes.normal&&(bakeMorphNormals||f===baseFrame)
      ?new Float32Array(vCount*3):null;
    if(directions)toNormal.getNormalMatrix(meshWorldMat).premultiply(yaw);
    for (let i = 0; i < vCount; i++) {
      if(directions){
        skinnedMesh.getVertexAttribute('normal',i,tmpV).applyNormalMatrix(toNormal);
        if(tmpV.lengthSq()>.99)tmpV.toArray(directions,i*3);
        else directions=null; // A degenerate input falls back to the posed triangles.
      }
      skinnedMesh.getVertexAttribute('position',i,tmpV).applyMatrix4(meshWorldMat);
      frameArr[i * 3] = tmpV.x;
      frameArr[i * 3 + 1] = tmpV.y;
      frameArr[i * 3 + 2] = tmpV.z;
      if (tmpV.y < globalMinY) globalMinY = tmpV.y;
      if (f === 0) {
        if (tmpV.x < minX) minX = tmpV.x; if (tmpV.x > maxX) maxX = tmpV.x;
        if (tmpV.y < minY) minY = tmpV.y; if (tmpV.y > maxY) maxY = tmpV.y;
        if (tmpV.z < minZ) minZ = tmpV.z; if (tmpV.z > maxZ) maxZ = tmpV.z;
      }
    }
    sampledFrames.push(frameArr);
    poseNormals.push(directions);
  }
  mixer.stopAllAction();

  // 2) 归一化至真实米制尺寸并构建相对 Morph Targets + 平滑法线增量（全局最低点对齐 y=0，彻底杜绝奔跑爪足陷地！）
  const scale = (targetHeight && (maxY - minY) > 1e-4) ? targetHeight / (maxY - minY) : 1.0;
  const cx = idleClip ? 0 : (minX + maxX) * 0.5;
  const cy = alignMinYToZero ? globalMinY : (minY + maxY) * 0.5;
  const cz = idleClip ? 0 : (minZ + maxZ) * 0.5;
  const cosR = Math.cos(rotY);
  const sinR = Math.sin(rotY);

  const transformArr = (srcArr) => {
    const out = new Float32Array(vCount * 3);
    for (let i = 0; i < vCount; i++) {
      const x0 = (srcArr[i * 3] - cx) * scale;
      const y0 = (srcArr[i * 3 + 1] - cy) * scale;
      const z0 = (srcArr[i * 3 + 2] - cz) * scale;
      out[i * 3] = x0 * cosR + z0 * sinR;
      out[i * 3 + 1] = y0;
      out[i * 3 + 2] = -x0 * sinR + z0 * cosR;
    }
    return out;
  };

  const basePosArr = transformArr(idleClip ? sampledFrames[numFrames] : sampledFrames[0]);
  const bakedGeo = new THREE.BufferGeometry();
  const basePosAttr = new THREE.Float32BufferAttribute(basePosArr, 3);
  bakedGeo.setAttribute('position', basePosAttr);
  if (srcGeo.index) bakedGeo.setIndex(srcGeo.index.clone());
  if (srcGeo.attributes.uv) bakedGeo.setAttribute('uv', srcGeo.attributes.uv.clone());
  if (srcGeo.attributes.color) bakedGeo.setAttribute('color', srcGeo.attributes.color.clone());

  const baseNormArr = poseNormals[baseFrame] ?? computeWeldedSmoothNormals(basePosAttr, bakedGeo.index, null, weldQuant);
  bakedGeo.setAttribute('normal', new THREE.Float32BufferAttribute(baseNormArr, 3));

  const morphPositions = [];
  const morphNormals = [];
  const fNormTmp = bakeMorphNormals ? new Float32Array(vCount * 3) : null;
  for (let f = 0; f < numFrames; f++) {
    const fPosArr = !idleClip && f === 0 ? basePosArr : transformArr(sampledFrames[f]);
    const posDelta = new Float32Array(vCount * 3);
    for (let k = 0; k < vCount * 3; k++) posDelta[k] = fPosArr[k] - basePosArr[k];
    morphPositions.push(new THREE.Float32BufferAttribute(posDelta, 3));

    if (bakeMorphNormals && fNormTmp) {
      const current=poseNormals[f]??computeWeldedSmoothNormals(
        new THREE.BufferAttribute(fPosArr,3),bakedGeo.index,fNormTmp,weldQuant);
      const normDelta = new Float32Array(vCount * 3);
      for (let k = 0; k < vCount * 3; k++) normDelta[k] = current[k] - baseNormArr[k];
      morphNormals.push(new THREE.Float32BufferAttribute(normDelta, 3));
    }
  }

  bakedGeo.morphAttributes.position = morphPositions;
  if (bakeMorphNormals && morphNormals.length === morphPositions.length) {
    bakedGeo.morphAttributes.normal = morphNormals;
  }
  bakedGeo.morphTargetsRelative = true;
  bakedGeo.computeBoundingBox();
  bakedGeo.computeBoundingSphere();

  return { geometry: bakedGeo, scale, offset: new THREE.Vector3(-cx * scale, -cy * scale, -cz * scale) };
}

export function bakeCrowdPose(scene,skin,clip,cfg,idleClip,animal=false) {
  const vertices=skin.geometry.attributes.position.count;
  return bakeSkinnedClipToMorphTargets(scene,skin,clip,animal ? {
    numFrames:Math.min(cfg.numFrames??10,10),
    targetHeight:cfg.targetHeight??.60,
    rotY:cfg.rotY??0,
    alignMinYToZero:cfg.alignMinYToZero!==false,
    bakeMorphNormals:vertices<=1200,
  } : {
    numFrames:10, targetHeight:null, alignMinYToZero:true,
    weldQuant:2000,bakeMorphNormals:vertices<=8192,idleClip,
  });
}
