import { readFile, writeFile, mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { createRequire } from "node:module";

const nodeRequire = createRequire(import.meta.url);

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function eulerXYZToQuat(rx, ry, rz) {
  const c1 = Math.cos(rx * 0.5), s1 = Math.sin(rx * 0.5);
  const c2 = Math.cos(ry * 0.5), s2 = Math.sin(ry * 0.5);
  const c3 = Math.cos(rz * 0.5), s3 = Math.sin(rz * 0.5);
  return [
    s1 * c2 * c3 + c1 * s2 * s3,
    c1 * s2 * c3 - s1 * c2 * s3,
    c1 * c2 * s3 + s1 * s2 * c3,
    c1 * c2 * c3 - s1 * s2 * s3,
  ];
}

function mat4Multiply(a, b) {
  const out = new Float32Array(16);
  for (let col = 0; col < 4; col++) {
    const b0 = b[col * 4], b1 = b[col * 4 + 1], b2 = b[col * 4 + 2], b3 = b[col * 4 + 3];
    out[col * 4 + 0] = a[0] * b0 + a[4] * b1 + a[8] * b2 + a[12] * b3;
    out[col * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9] * b2 + a[13] * b3;
    out[col * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
    out[col * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
  }
  return out;
}

function mat4FromTRS(t, q) {
  const [x, y, z, w] = q;
  const x2 = x + x, y2 = y + y, z2 = z + z;
  const xx = x * x2, xy = x * y2, xz = x * z2;
  const yy = y * y2, yz = y * z2, zz = z * z2;
  const wx = w * x2, wy = w * y2, wz = w * z2;
  return new Float32Array([
    1 - (yy + zz), xy + wz, xz - wy, 0,
    xy - wz, 1 - (xx + zz), yz + wx, 0,
    xz + wy, yz - wx, 1 - (xx + yy), 0,
    t[0], t[1], t[2], 1,
  ]);
}

function mat4InvertRigid(m) {
  const out = new Float32Array(16);
  out[0] = m[0]; out[1] = m[4]; out[2] = m[8]; out[3] = 0;
  out[4] = m[1]; out[5] = m[5]; out[6] = m[9]; out[7] = 0;
  out[8] = m[2]; out[9] = m[6]; out[10] = m[10]; out[11] = 0;
  const tx = m[12], ty = m[13], tz = m[14];
  out[12] = -(out[0] * tx + out[4] * ty + out[8] * tz);
  out[13] = -(out[1] * tx + out[5] * ty + out[9] * tz);
  out[14] = -(out[2] * tx + out[6] * ty + out[10] * tz);
  out[15] = 1;
  return out;
}

function readGLB(buffer) {
  if (buffer.toString("ascii", 0, 4) !== "glTF") throw new Error("Cabeçalho GLB inválido");
  let offset = 12;
  let json = null;
  let bin = null;
  while (offset + 8 <= buffer.byteLength) {
    const len = buffer.readUInt32LE(offset);
    const type = buffer.readUInt32LE(offset + 4);
    offset += 8;
    if (type === 0x4e4f534a) {
      json = JSON.parse(buffer.toString("utf8", offset, offset + len).replace(/\0+$/g, "").trim());
    } else if (type === 0x004e4942) {
      bin = buffer.subarray(offset, offset + len);
    }
    offset += len;
  }
  return { json, bin };
}

function writeGLB(json, binBuffer) {
  const jsonStr = JSON.stringify(json);
  const jsonRaw = Buffer.from(jsonStr, "utf8");
  const jsonPadLen = Math.ceil(jsonRaw.length / 4) * 4;
  const jsonChunk = Buffer.alloc(jsonPadLen, 0x20);
  jsonRaw.copy(jsonChunk);

  const binPadLen = Math.ceil(binBuffer.length / 4) * 4;
  const binChunk = Buffer.alloc(binPadLen, 0x00);
  binBuffer.copy(binChunk);

  const totalLen = 12 + 8 + jsonPadLen + 8 + binPadLen;
  const out = Buffer.alloc(totalLen);
  out.write("glTF", 0, 4, "ascii");
  out.writeUInt32LE(2, 4);
  out.writeUInt32LE(totalLen, 8);

  let cursor = 12;
  out.writeUInt32LE(jsonPadLen, cursor);
  out.writeUInt32LE(0x4e4f534a, cursor + 4);
  jsonChunk.copy(out, cursor + 8);
  cursor += 8 + jsonPadLen;

  out.writeUInt32LE(binPadLen, cursor);
  out.writeUInt32LE(0x004e4942, cursor + 4);
  binChunk.copy(out, cursor + 8);
  return out;
}

async function decodeDracoMesh(root, compressedBuffer, dracoExt) {
  const code = await readFile(join(root, "apps/web/public/draco/draco_decoder.js"), "utf8");
  const dracoDir = join(root, "apps/web/public/draco");
  const dracoFile = join(dracoDir, "draco_decoder.js");
  const DracoDecoderModule = new Function(
    "module",
    "exports",
    "require",
    "__dirname",
    "__filename",
    code + "; return DracoDecoderModule;"
  )({ exports: {} }, {}, nodeRequire, dracoDir, dracoFile);
  const wasmBinary = await readFile(join(root, "apps/web/public/draco/draco_decoder.wasm"));
  const draco = await new Promise((resolve) => DracoDecoderModule({ wasmBinary, onModuleLoaded: resolve }));

  const decoder = new draco.Decoder();
  const decBuf = new draco.DecoderBuffer();
  decBuf.Init(new Int8Array(compressedBuffer), compressedBuffer.byteLength);
  const mesh = new draco.Mesh();
  const status = decoder.DecodeBufferToMesh(decBuf, mesh);
  if (!status.ok()) throw new Error(`Draco decode falhou: ${status.error_msg()}`);

  const numPoints = mesh.num_points();
  const numFaces = mesh.num_faces();

  const extractFloatAttr = (uniqueId, comps) => {
    const attr = decoder.GetAttributeByUniqueId(mesh, uniqueId);
    const arr = new draco.DracoFloat32Array();
    decoder.GetAttributeFloatForAllPoints(mesh, attr, arr);
    const out = new Float32Array(numPoints * comps);
    for (let i = 0; i < numPoints * comps; i++) out[i] = arr.GetValue(i);
    draco.destroy(arr);
    return out;
  };

  const positions = extractFloatAttr(dracoExt.attributes.POSITION, 3);
  const normals = extractFloatAttr(dracoExt.attributes.NORMAL, 3);
  const uvs = extractFloatAttr(dracoExt.attributes.TEXCOORD_0, 2);

  const indices = new Uint32Array(numFaces * 3);
  const ia = new draco.DracoInt32Array();
  for (let f = 0; f < numFaces; f++) {
    decoder.GetFaceFromMesh(mesh, f, ia);
    indices[f * 3 + 0] = ia.GetValue(0);
    indices[f * 3 + 1] = ia.GetValue(1);
    indices[f * 3 + 2] = ia.GetValue(2);
  }
  draco.destroy(ia);
  draco.destroy(mesh);
  draco.destroy(decBuf);
  draco.destroy(decoder);

  return { numPoints, numFaces, positions, normals, uvs, indices };
}

// 21-bone headless humanoid rig (Torso + Arms + Legs, no Head bone)
const BONE_DEFS = [
  { name: "Hips",           parent: -1, worldPos: [ 0.0000, -0.0100,  0.0000] }, // 0
  { name: "Spine",          parent:  0, worldPos: [ 0.0000, -0.0020,  0.0000] }, // 1
  { name: "Spine1",         parent:  1, worldPos: [ 0.0000,  0.0060,  0.0000] }, // 2
  { name: "Spine2",         parent:  2, worldPos: [ 0.0000,  0.0140,  0.0000] }, // 3
  { name: "Neck",           parent:  3, worldPos: [ 0.0000,  0.0240,  0.0000] }, // 4 (top torso stump)
  // Left Arm (+X side)
  { name: "LeftShoulder",   parent:  3, worldPos: [ 0.0100,  0.0180, -0.0020] }, // 5
  { name: "LeftArm",        parent:  5, worldPos: [ 0.0170,  0.0160, -0.0020] }, // 6
  { name: "LeftForeArm",    parent:  6, worldPos: [ 0.0210,  0.0040,  0.0020] }, // 7
  { name: "LeftHand",       parent:  7, worldPos: [ 0.0230, -0.0080,  0.0080] }, // 8
  // Right Arm (-X side)
  { name: "RightShoulder",  parent:  3, worldPos: [-0.0100,  0.0180, -0.0020] }, // 9
  { name: "RightArm",       parent:  9, worldPos: [-0.0170,  0.0160, -0.0020] }, // 10
  { name: "RightForeArm",   parent: 10, worldPos: [-0.0210,  0.0040,  0.0020] }, // 11
  { name: "RightHand",      parent: 11, worldPos: [-0.0230, -0.0080,  0.0080] }, // 12
  // Left Leg
  { name: "LeftUpLeg",      parent:  0, worldPos: [ 0.0080, -0.0140,  0.0000] }, // 13
  { name: "LeftLeg",        parent: 13, worldPos: [ 0.0100, -0.0260,  0.0020] }, // 14
  { name: "LeftFoot",       parent: 14, worldPos: [ 0.0100, -0.0380,  0.0080] }, // 15
  { name: "LeftToeBase",    parent: 15, worldPos: [ 0.0100, -0.0400,  0.0140] }, // 16
  // Right Leg
  { name: "RightUpLeg",     parent:  0, worldPos: [-0.0080, -0.0140,  0.0000] }, // 17
  { name: "RightLeg",       parent: 17, worldPos: [-0.0100, -0.0260,  0.0020] }, // 18
  { name: "RightFoot",      parent: 18, worldPos: [-0.0100, -0.0380,  0.0080] }, // 19
  { name: "RightToeBase",   parent: 19, worldPos: [-0.0100, -0.0400,  0.0140] }, // 20
];

const BONE_INDEX = Object.fromEntries(BONE_DEFS.map((b, i) => [b.name, i]));

function createMinHeap() {
  const heap = [];
  return {
    get length() { return heap.length; },
    push(item) {
      heap.push(item);
      let idx = heap.length - 1;
      while (idx > 0) {
        const p = (idx - 1) >> 1;
        if (heap[p][0] <= heap[idx][0]) break;
        const tmp = heap[p]; heap[p] = heap[idx]; heap[idx] = tmp; idx = p;
      }
    },
    pop() {
      const top = heap[0], last = heap.pop();
      if (heap.length > 0) {
        heap[0] = last;
        let idx = 0;
        while (true) {
          let l = idx * 2 + 1, r = idx * 2 + 2, s = idx;
          if (l < heap.length && heap[l][0] < heap[s][0]) s = l;
          if (r < heap.length && heap[r][0] < heap[s][0]) s = r;
          if (s === idx) break;
          const tmp = heap[idx]; heap[idx] = heap[s]; heap[s] = tmp; idx = s;
        }
      }
      return top;
    },
  };
}

function runBoundaryGeodesic(nS, spatialCoords, adj, branchMask, targetBranch, fromBranch) {
  const dist = new Float32Array(nS).fill(1e9);
  const heap = createMinHeap();

  for (let u = 0; u < nS; u++) {
    if (branchMask[u] !== targetBranch) continue;
    let touchesSource = false;
    for (const v of adj[u]) {
      if (branchMask[v] === fromBranch) { touchesSource = true; break; }
    }
    if (touchesSource) {
      dist[u] = 0;
      heap.push([0, u]);
    }
  }

  while (heap.length > 0) {
    const [d, u] = heap.pop();
    if (d > dist[u]) continue;
    const ux = spatialCoords[u * 3], uy = spatialCoords[u * 3 + 1], uz = spatialCoords[u * 3 + 2];
    for (const v of adj[u]) {
      if (branchMask[v] !== targetBranch) continue;
      const w = Math.hypot(ux - spatialCoords[v * 3], uy - spatialCoords[v * 3 + 1], uz - spatialCoords[v * 3 + 2]);
      if (d + w < dist[v]) {
        dist[v] = d + w;
        heap.push([dist[v], v]);
      }
    }
  }
  let maxD = 0.001;
  for (let i = 0; i < nS; i++) {
    if (branchMask[i] === targetBranch && dist[i] < 1e8 && dist[i] > maxD) maxD = dist[i];
  }
  return { dist, maxD };
}

function distributeOverChain(w, boneIds, knots, s) {
  if (s <= knots[0]) {
    w[boneIds[0]] += 1;
    return;
  }
  if (s >= knots[knots.length - 1]) {
    w[boneIds[boneIds.length - 1]] += 1;
    return;
  }
  for (let i = 0; i < knots.length - 1; i++) {
    if (s >= knots[i] && s <= knots[i + 1]) {
      const t = smoothstep(knots[i], knots[i + 1], s);
      w[boneIds[i]] += 1 - t;
      w[boneIds[i + 1]] += t;
      return;
    }
  }
}

function computeAllWeightsTopological(nS, spatialCoords, adj) {
  const branch = new Int8Array(nS).fill(-1);
  const gDist = new Float32Array(nS).fill(1e9);
  const heap = createMinHeap();

  for (let i = 0; i < nS; i++) {
    const x = spatialCoords[i * 3];
    const y = spatialCoords[i * 3 + 1];
    const z = spatialCoords[i * 3 + 2];
    let b = -1;
    if (Math.abs(x) < 0.012 && y > -0.018 && y < 0.032) b = 0;
    else if (x > 0.016 && y > -0.012 && y < 0.024) b = 1;
    else if (x < -0.016 && y > -0.012 && y < 0.024) b = 2;
    else if (x > 0.003 && y < -0.012) b = 3;
    else if (x < -0.003 && y < -0.012) b = 4;
    if (b >= 0) {
      branch[i] = b;
      gDist[i] = 0;
      heap.push([0, i]);
    }
  }

  while (heap.length > 0) {
    const [d, u] = heap.pop();
    if (d > gDist[u]) continue;
    const ux = spatialCoords[u * 3], uy = spatialCoords[u * 3 + 1], uz = spatialCoords[u * 3 + 2];
    const bu = branch[u];
    for (const v of adj[u]) {
      const w = Math.hypot(ux - spatialCoords[v * 3], uy - spatialCoords[v * 3 + 1], uz - spatialCoords[v * 3 + 2]);
      if (d + w < gDist[v]) {
        gDist[v] = d + w;
        branch[v] = bu;
        heap.push([gDist[v], v]);
      }
    }
  }

  const leftArmGeo = runBoundaryGeodesic(nS, spatialCoords, adj, branch, 1, 0);
  const rightArmGeo = runBoundaryGeodesic(nS, spatialCoords, adj, branch, 2, 0);
  const leftLegGeo = runBoundaryGeodesic(nS, spatialCoords, adj, branch, 3, 0);
  const rightLegGeo = runBoundaryGeodesic(nS, spatialCoords, adj, branch, 4, 0);

  const numBones = BONE_DEFS.length;
  const weights = new Float32Array(nS * numBones);

  for (let i = 0; i < nS; i++) {
    const x = spatialCoords[i * 3];
    const y = spatialCoords[i * 3 + 1];
    const z = spatialCoords[i * 3 + 2];
    const b = branch[i];
    const off = i * numBones;
    const w = new Float32Array(numBones);

    if (b === 0) {
      const spineBones = [BONE_INDEX.Hips, BONE_INDEX.Spine, BONE_INDEX.Spine1, BONE_INDEX.Spine2, BONE_INDEX.Neck];
      const spineKnots = [-0.018, -0.006, 0.006, 0.018, 0.030];
      distributeOverChain(w, spineBones, spineKnots, y);

      const lBlend = smoothstep(0.006, 0.016, x) * smoothstep(-0.010, 0.020, y);
      const rBlend = smoothstep(-0.016, -0.006, x) * smoothstep(-0.010, 0.020, y);
      const totalSh = clamp(lBlend + rBlend, 0, 0.85);
      if (totalSh > 0.001) {
        for (let k = 0; k < numBones; k++) w[k] *= (1 - totalSh);
        if (lBlend > 0.001) w[BONE_INDEX.LeftShoulder] += lBlend;
        if (rBlend > 0.001) w[BONE_INDEX.RightShoulder] += rBlend;
      }
    } else if (b === 1) {
      const u = clamp(leftArmGeo.dist[i] / leftArmGeo.maxD, 0, 1);
      distributeOverChain(
        w,
        [BONE_INDEX.LeftShoulder, BONE_INDEX.LeftArm, BONE_INDEX.LeftForeArm, BONE_INDEX.LeftHand],
        [0.0, 0.22, 0.52, 0.80],
        u
      );
    } else if (b === 2) {
      const u = clamp(rightArmGeo.dist[i] / rightArmGeo.maxD, 0, 1);
      distributeOverChain(
        w,
        [BONE_INDEX.RightShoulder, BONE_INDEX.RightArm, BONE_INDEX.RightForeArm, BONE_INDEX.RightHand],
        [0.0, 0.22, 0.52, 0.80],
        u
      );
    } else if (b === 3) {
      const u = clamp(leftLegGeo.dist[i] / leftLegGeo.maxD, 0, 1);
      distributeOverChain(
        w,
        [BONE_INDEX.LeftUpLeg, BONE_INDEX.LeftLeg, BONE_INDEX.LeftFoot, BONE_INDEX.LeftToeBase],
        [0.0, 0.32, 0.68, 0.90],
        u
      );
    } else if (b === 4) {
      const u = clamp(rightLegGeo.dist[i] / rightLegGeo.maxD, 0, 1);
      distributeOverChain(
        w,
        [BONE_INDEX.RightUpLeg, BONE_INDEX.RightLeg, BONE_INDEX.RightFoot, BONE_INDEX.RightToeBase],
        [0.0, 0.32, 0.68, 0.90],
        u
      );
    } else {
      w[BONE_INDEX.Hips] = 1;
    }

    let sum = 0;
    for (let k = 0; k < numBones; k++) sum += w[k];
    if (sum <= 1e-6) {
      weights[off + BONE_INDEX.Hips] = 1;
    } else {
      for (let k = 0; k < numBones; k++) weights[off + k] = w[k] / sum;
    }
  }

  return weights;
}

function buildRestMatrices() {
  const locals = BONE_DEFS.map((b) => {
    const pPos = b.parent >= 0 ? BONE_DEFS[b.parent].worldPos : [0, 0, 0];
    const rel = [b.worldPos[0] - pPos[0], b.worldPos[1] - pPos[1], b.worldPos[2] - pPos[2]];
    return { rel, mat: mat4FromTRS(rel, [0, 0, 0, 1]) };
  });
  const worlds = [];
  const invBinds = [];
  for (let i = 0; i < BONE_DEFS.length; i++) {
    const p = BONE_DEFS[i].parent;
    const w = p >= 0 ? mat4Multiply(worlds[p], locals[i].mat) : locals[i].mat;
    worlds.push(w);
    invBinds.push(mat4InvertRigid(w));
  }
  return { locals, worlds, invBinds };
}

function evaluatePose(poseMap, invBinds) {
  const worlds = [];
  const skinMats = [];
  for (let i = 0; i < BONE_DEFS.length; i++) {
    const b = BONE_DEFS[i];
    const pPos = b.parent >= 0 ? BONE_DEFS[b.parent].worldPos : [0, 0, 0];
    const baseT = [b.worldPos[0] - pPos[0], b.worldPos[1] - pPos[1], b.worldPos[2] - pPos[2]];
    const ov = poseMap[b.name] || {};
    const t = ov.t ? [baseT[0] + ov.t[0], baseT[1] + ov.t[1], baseT[2] + ov.t[2]] : baseT;
    const q = ov.r ? eulerXYZToQuat(ov.r[0], ov.r[1], ov.r[2]) : [0, 0, 0, 1];
    const localMat = mat4FromTRS(t, q);
    const w = b.parent >= 0 ? mat4Multiply(worlds[b.parent], localMat) : localMat;
    worlds.push(w);
    skinMats.push(mat4Multiply(w, invBinds[i]));
  }
  return { worlds, skinMats };
}

function deformPoint(x, y, z, j0, j1, j2, j3, w0, w1, w2, w3, skinMats) {
  const js = [j0, j1, j2, j3];
  const ws = [w0, w1, w2, w3];
  let ox = 0, oy = 0, oz = 0;
  for (let k = 0; k < 4; k++) {
    const wk = ws[k];
    if (wk <= 0) continue;
    const m = skinMats[js[k]];
    ox += wk * (m[0] * x + m[4] * y + m[8] * z + m[12]);
    oy += wk * (m[1] * x + m[5] * y + m[9] * z + m[13]);
    oz += wk * (m[2] * x + m[6] * y + m[10] * z + m[14]);
  }
  return [ox, oy, oz];
}

function verifyDeformations(meshData, jointsArr, weightsArr, invBinds) {
  console.log("\n[VerifyDeform-Monstro10] Executando verificação de deformação, costuras e esticamento...");
  const { numPoints, numFaces, positions, indices } = meshData;

  const posMap = new Map();
  let maxSeamWeightDiff = 0;
  let seamPairs = 0;
  for (let i = 0; i < numPoints; i++) {
    const key = `${Math.round(positions[i * 3] * 1e5)},${Math.round(positions[i * 3 + 1] * 1e5)},${Math.round(positions[i * 3 + 2] * 1e5)}`;
    const prev = posMap.get(key);
    if (prev !== undefined) {
      seamPairs++;
      for (let k = 0; k < 4; k++) {
        if (jointsArr[i * 4 + k] !== jointsArr[prev * 4 + k]) {
          maxSeamWeightDiff = Math.max(maxSeamWeightDiff, 1);
        }
        maxSeamWeightDiff = Math.max(maxSeamWeightDiff, Math.abs(weightsArr[i * 4 + k] - weightsArr[prev * 4 + k]));
      }
    } else {
      posMap.set(key, i);
    }
  }
  console.log(`[VerifyDeform-Monstro10] Costuras (seam vertices verificados=${seamPairs}): max diff de peso = ${maxSeamWeightDiff.toFixed(6)}`);

  const testPoses = {
    "HandAttack": {
      Hips: { t: [0, 0.003, 0], r: [0.05, 0.10, 0] },
      Spine: { r: [0.08, 0, 0] },
      LeftArm: { r: [-0.30, -0.10, 0.25] },
      LeftForeArm: { r: [-0.35, 0, 0] },
      LeftHand: { r: [0.20, 0, 0] },
      RightArm: { r: [0.10, 0, -0.15] },
    },
    "HeadAttack": {
      Hips: { t: [0, 0.004, 0.01], r: [-0.10, 0, 0] },
      Spine: { r: [-0.12, 0, 0] },
      Spine1: { r: [-0.10, 0, 0] },
      Spine2: { r: [-0.08, 0, 0] },
      Neck: { r: [-0.20, 0, 0] },
      LeftArm: { r: [0.15, 0, 0.20] },
      RightArm: { r: [0.15, 0, -0.20] },
    },
  };

  for (const [poseName, pose] of Object.entries(testPoses)) {
    const { skinMats } = evaluatePose(pose, invBinds);
    const deformed = new Float32Array(numPoints * 3);
    for (let i = 0; i < numPoints; i++) {
      const [ox, oy, oz] = deformPoint(
        positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2],
        jointsArr[i * 4], jointsArr[i * 4 + 1], jointsArr[i * 4 + 2], jointsArr[i * 4 + 3],
        weightsArr[i * 4], weightsArr[i * 4 + 1], weightsArr[i * 4 + 2], weightsArr[i * 4 + 3],
        skinMats
      );
      deformed[i * 3] = ox; deformed[i * 3 + 1] = oy; deformed[i * 3 + 2] = oz;
    }

    let maxStretch = 1.0;
    let extremeCount = 0;
    let totalEdges = 0;
    for (let f = 0; f < numFaces; f += 2) {
      const a = indices[f * 3], b = indices[f * 3 + 1], c = indices[f * 3 + 2];
      for (const [u, v] of [[a, b], [b, c], [c, a]]) {
        const rLen = Math.hypot(
          positions[u * 3] - positions[v * 3],
          positions[u * 3 + 1] - positions[v * 3 + 1],
          positions[u * 3 + 2] - positions[v * 3 + 2]
        );
        if (rLen < 1e-6) continue;
        const dLen = Math.hypot(
          deformed[u * 3] - deformed[v * 3],
          deformed[u * 3 + 1] - deformed[v * 3 + 1],
          deformed[u * 3 + 2] - deformed[v * 3 + 2]
        );
        const ratio = dLen / rLen;
        totalEdges++;
        if (ratio > maxStretch) maxStretch = ratio;
        if (ratio > 1.85) extremeCount++;
      }
    }
    const extremePct = (extremeCount / Math.max(1, totalEdges)) * 100;
    console.log(`[VerifyDeform-Monstro10] Pose "${poseName}": maxEdgeStretch=${maxStretch.toFixed(3)}x, >1.85x=${extremePct.toFixed(4)}%`);
  }
}

function buildAnimationClips() {
  return [
    {
      name: "Idle",
      duration: 2.0,
      tracks: [
        {
          bone: "Hips", path: "translation",
          times: [0, 1.0, 2.0],
          values: [[0, -0.01, 0], [0, -0.007, 0], [0, -0.01, 0]],
        },
        {
          bone: "Neck", path: "rotation",
          times: [0, 1.0, 2.0],
          eulers: [[-0.04, 0.03, 0], [0.02, -0.03, 0], [-0.04, 0.03, 0]],
        },
        {
          bone: "LeftArm", path: "rotation",
          times: [0, 1.0, 2.0],
          eulers: [[-0.08, 0, 0.10], [-0.04, 0, 0.08], [-0.08, 0, 0.10]],
        },
        {
          bone: "RightArm", path: "rotation",
          times: [0, 1.0, 2.0],
          eulers: [[-0.08, 0, -0.10], [-0.04, 0, -0.08], [-0.08, 0, -0.10]],
        },
      ],
    },
    {
      name: "Walk",
      duration: 1.2,
      tracks: [
        {
          bone: "Hips", path: "translation",
          times: [0, 0.3, 0.6, 0.9, 1.2],
          values: [[0, -0.01, 0], [0, -0.006, 0], [0, -0.01, 0], [0, -0.006, 0], [0, -0.01, 0]],
        },
        {
          bone: "LeftUpLeg", path: "rotation",
          times: [0, 0.3, 0.6, 0.9, 1.2],
          eulers: [[0.35, 0, 0], [0, 0, 0], [-0.30, 0, 0], [0, 0, 0], [0.35, 0, 0]],
        },
        {
          bone: "RightUpLeg", path: "rotation",
          times: [0, 0.3, 0.6, 0.9, 1.2],
          eulers: [[-0.30, 0, 0], [0, 0, 0], [0.35, 0, 0], [0, 0, 0], [-0.30, 0, 0]],
        },
      ],
    },
    {
      name: "HandAttack",
      duration: 0.8,
      tracks: [
        {
          bone: "Hips", path: "translation",
          times: [0, 0.3, 0.5, 0.8],
          values: [[0, -0.01, 0], [0, -0.006, 0.005], [0, -0.008, 0.002], [0, -0.01, 0]],
        },
        {
          bone: "Spine", path: "rotation",
          times: [0, 0.3, 0.5, 0.8],
          eulers: [[0, 0, 0], [0.10, 0.05, 0], [0.05, 0.02, 0], [0, 0, 0]],
        },
        {
          bone: "LeftArm", path: "rotation",
          times: [0, 0.3, 0.5, 0.8],
          eulers: [[-0.08, 0, 0.10], [-0.35, -0.10, 0.25], [-0.15, -0.02, 0.12], [-0.08, 0, 0.10]],
        },
        {
          bone: "LeftForeArm", path: "rotation",
          times: [0, 0.3, 0.5, 0.8],
          eulers: [[-0.14, 0, 0], [-0.35, 0, 0], [-0.18, 0, 0], [-0.14, 0, 0]],
        },
      ],
    },
    {
      name: "HeadAttack",
      duration: 0.7,
      tracks: [
        {
          bone: "Hips", path: "translation",
          times: [0, 0.25, 0.45, 0.7],
          values: [[0, -0.01, 0], [0, -0.005, 0.012], [0, -0.008, 0.006], [0, -0.01, 0]],
        },
        {
          bone: "Spine", path: "rotation",
          times: [0, 0.25, 0.45, 0.7],
          eulers: [[0, 0, 0], [-0.14, 0, 0], [-0.08, 0, 0], [0, 0, 0]],
        },
        {
          bone: "Spine1", path: "rotation",
          times: [0, 0.25, 0.45, 0.7],
          eulers: [[0, 0, 0], [-0.12, 0, 0], [-0.06, 0, 0], [0, 0, 0]],
        },
        {
          bone: "Spine2", path: "rotation",
          times: [0, 0.25, 0.45, 0.7],
          eulers: [[0, 0, 0], [-0.10, 0, 0], [-0.05, 0, 0], [0, 0, 0]],
        },
        {
          bone: "Neck", path: "rotation",
          times: [0, 0.25, 0.45, 0.7],
          eulers: [[-0.04, 0.03, 0], [-0.22, 0, 0], [-0.10, 0, 0], [-0.04, 0.03, 0]],
        },
      ],
    },
  ];
}

async function main() {
  const root = process.cwd();
  const srcPath = join(root, "public/splatter-monstro10.glb");
  console.log(`[RigMonster10] Lendo ${srcPath}...`);
  const rawBuffer = await readFile(srcPath);
  const { json: origJson, bin: origBin } = readGLB(rawBuffer);

  const origImages = origJson.images.map((img) => {
    const bv = origJson.bufferViews[img.bufferView];
    const start = bv.byteOffset || 0;
    return origBin.subarray(start, start + bv.byteLength);
  });

  const origPrim = origJson.meshes[0].primitives[0];
  let meshData;
  if (origPrim.extensions?.KHR_draco_mesh_compression) {
    const ext = origPrim.extensions.KHR_draco_mesh_compression;
    const bv = origJson.bufferViews[ext.bufferView];
    const start = bv.byteOffset || 0;
    const comp = origBin.subarray(start, start + bv.byteLength);
    meshData = await decodeDracoMesh(root, comp, ext);
  } else {
    const readAccessor = (accIdx) => {
      const acc = origJson.accessors[accIdx];
      const bv = origJson.bufferViews[acc.bufferView];
      const start = (bv.byteOffset || 0) + (acc.byteOffset || 0);
      const compCount = acc.type === "VEC3" ? 3 : acc.type === "VEC2" ? 2 : acc.type === "VEC4" ? 4 : 1;
      const totalElems = acc.count * compCount;
      const byteSize = acc.componentType === 5126 || acc.componentType === 5125 ? 4 : acc.componentType === 5123 ? 2 : 1;
      const slice = origBin.subarray(start, start + totalElems * byteSize);
      const aligned = Uint8Array.from(slice).buffer;
      if (acc.componentType === 5126) return new Float32Array(aligned);
      if (acc.componentType === 5125) return new Uint32Array(aligned);
      if (acc.componentType === 5123) return new Uint16Array(aligned);
      return new Uint8Array(aligned);
    };
    const positions = readAccessor(origPrim.attributes.POSITION);
    const normals = readAccessor(origPrim.attributes.NORMAL);
    const uvs = readAccessor(origPrim.attributes.TEXCOORD_0);
    const rawIdx = readAccessor(origPrim.indices);
    const indices = rawIdx instanceof Uint32Array ? rawIdx : Uint32Array.from(rawIdx);
    const numPoints = positions.length / 3;
    const numFaces = indices.length / 3;
    meshData = { numPoints, numFaces, positions, normals, uvs, indices };
  }

  const { numPoints, numFaces, positions, normals, uvs, indices } = meshData;
  console.log(`[RigMonster10] Malha decodificada: ${numPoints} vértices, ${numFaces} faces.`);

  let minX = 1e9, minY = 1e9, minZ = 1e9, maxX = -1e9, maxY = -1e9, maxZ = -1e9;
  const numBones = BONE_DEFS.length;
  const spatialMap = new Map();
  const vertToSpatial = new Int32Array(numPoints);
  const spatialCoords = [];

  for (let i = 0; i < numPoints; i++) {
    const x = positions[i * 3 + 0];
    const y = positions[i * 3 + 1];
    const z = positions[i * 3 + 2];
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (y < minY) minY = y; if (y > maxY) maxY = y;
    if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;

    const key = `${Math.round(x * 1e5)},${Math.round(y * 1e5)},${Math.round(z * 1e5)}`;
    let sId = spatialMap.get(key);
    if (sId === undefined) {
      sId = spatialCoords.length / 3;
      spatialMap.set(key, sId);
      spatialCoords.push(x, y, z);
    }
    vertToSpatial[i] = sId;
  }

  const numUnique = spatialCoords.length / 3;
  const adj = Array.from({ length: numUnique }, () => []);
  const edgeSet = new Set();
  const edgeU = [];
  const edgeV = [];
  for (let f = 0; f < numFaces; f++) {
    const a = vertToSpatial[indices[f * 3 + 0]];
    const b = vertToSpatial[indices[f * 3 + 1]];
    const c = vertToSpatial[indices[f * 3 + 2]];
    for (const [p, q] of [[a, b], [b, c], [c, a]]) {
      if (p === q) continue;
      const lo = p < q ? p : q;
      const hi = p < q ? q : p;
      const ek = lo * 1048576 + hi;
      if (!edgeSet.has(ek)) {
        edgeSet.add(ek);
        edgeU.push(lo);
        edgeV.push(hi);
        adj[lo].push(hi);
        adj[hi].push(lo);
      }
    }
  }

  const curWeights = computeAllWeightsTopological(numUnique, spatialCoords, adj);

  const SMOOTH_ITERS = 200;
  const LAMBDA = 0.70;
  const accum = new Float32Array(numUnique * numBones);
  const weightSum = new Float32Array(numUnique);
  const edgeW = new Float32Array(edgeU.length);
  const edgeR = new Float32Array(edgeU.length);
  for (let e = 0; e < edgeU.length; e++) {
    const u = edgeU[e];
    const v = edgeV[e];
    const len = Math.hypot(
      spatialCoords[u * 3 + 0] - spatialCoords[v * 3 + 0],
      spatialCoords[u * 3 + 1] - spatialCoords[v * 3 + 1],
      spatialCoords[u * 3 + 2] - spatialCoords[v * 3 + 2]
    );
    edgeR[e] = len;
    const wgt = 1.0 / Math.max(len, 0.00005);
    edgeW[e] = wgt;
    weightSum[u] += wgt;
    weightSum[v] += wgt;
  }
  for (let iter = 0; iter < SMOOTH_ITERS; iter++) {
    accum.fill(0);
    for (let e = 0; e < edgeU.length; e++) {
      const u = edgeU[e];
      const v = edgeV[e];
      const wgt = edgeW[e];
      const uOff = u * numBones;
      const vOff = v * numBones;
      for (let b = 0; b < numBones; b++) {
        accum[uOff + b] += curWeights[vOff + b] * wgt;
        accum[vOff + b] += curWeights[uOff + b] * wgt;
      }
    }
    for (let s = 0; s < numUnique; s++) {
      const ws = weightSum[s];
      if (ws <= 0) continue;
      const off = s * numBones;
      const invW = 1.0 / ws;
      for (let b = 0; b < numBones; b++) {
        curWeights[off + b] = curWeights[off + b] * (1.0 - LAMBDA) + accum[off + b] * invW * LAMBDA;
      }
    }
  }

  const pruneTop4 = (buf) => {
    for (let s = 0; s < numUnique; s++) {
      const off = s * numBones;
      const pairs = [];
      for (let b = 0; b < numBones; b++) {
        const val = buf[off + b];
        if (val > 0.0001) pairs.push([b, val]);
        buf[off + b] = 0;
      }
      if (pairs.length === 0) {
        buf[off] = 1;
        continue;
      }
      pairs.sort((a, b) => b[1] - a[1]);
      const top = pairs.slice(0, 4);
      const total = top.reduce((sum, p) => sum + p[1], 0);
      for (const [b, v] of top) buf[off + b] = v / total;
    }
  };

  pruneTop4(curWeights);

  const { locals, invBinds } = buildRestMatrices();

  const relaxPoses = [
    {
      Hips: { t: [0, 0.002, 0], r: [0.02, 0.03, 0] },
      Spine: { r: [0.03, 0, 0] },
      Neck: { r: [-0.04, 0.04, 0] },
      LeftArm: { r: [-0.08, 0, 0.10] },
      RightArm: { r: [-0.08, 0, -0.10] },
    },
    {
      Hips: { t: [0, 0.004, 0], r: [0.06, 0.08, 0] },
      Spine: { r: [0.05, 0, 0] },
      LeftUpLeg: { r: [0.35, 0, 0] },
      LeftLeg: { r: [0.25, 0, 0] },
      RightUpLeg: { r: [-0.35, 0, 0] },
      RightLeg: { r: [0.05, 0, 0] },
    },
    {
      Hips: { t: [0, 0.003, 0], r: [0.05, 0.10, 0] },
      Spine: { r: [0.08, 0, 0] },
      LeftArm: { r: [-0.30, -0.10, 0.25] },
      LeftForeArm: { r: [-0.35, 0, 0] },
    },
    {
      Hips: { t: [0, 0.004, 0.01], r: [-0.10, 0, 0] },
      Spine: { r: [-0.12, 0, 0] },
      Spine1: { r: [-0.10, 0, 0] },
      Neck: { r: [-0.20, 0, 0] },
    },
  ];
  const relaxSkinMats = relaxPoses.map((p) => evaluatePose(p, invBinds).skinMats);
  const defBufs = relaxSkinMats.map(() => new Float32Array(numUnique * 3));
  const hotDeg = new Float32Array(numUnique);
  const hotMask = new Uint8Array(numUnique);
  const patchMask = new Uint8Array(numUnique);

  let activeEdges = Array.from({ length: edgeU.length }, (_, i) => i);
  const prevChanged = new Uint8Array(numUnique).fill(1);

  for (let round = 0; round < 70; round++) {
    hotMask.fill(0);
    let hotEdges = 0;
    for (let pi = 0; pi < relaxSkinMats.length; pi++) {
      const skinMats = relaxSkinMats[pi];
      const defBuf = defBufs[pi];
      for (let s = 0; s < numUnique; s++) {
        if (!prevChanged[s]) continue;
        const x = spatialCoords[s * 3], y = spatialCoords[s * 3 + 1], z = spatialCoords[s * 3 + 2];
        const off = s * numBones;
        let ox = 0, oy = 0, oz = 0;
        for (let b = 0; b < numBones; b++) {
          const wk = curWeights[off + b];
          if (wk <= 0) continue;
          const m = skinMats[b];
          ox += wk * (m[0] * x + m[4] * y + m[8] * z + m[12]);
          oy += wk * (m[1] * x + m[5] * y + m[9] * z + m[13]);
          oz += wk * (m[2] * x + m[6] * y + m[10] * z + m[14]);
        }
        defBuf[s * 3] = ox; defBuf[s * 3 + 1] = oy; defBuf[s * 3 + 2] = oz;
      }
      for (let ai = 0; ai < activeEdges.length; ai++) {
        const e = activeEdges[ai];
        const rLen = edgeR[e];
        if (rLen < 1e-6) continue;
        const u = edgeU[e], v = edgeV[e];
        const dLen = Math.hypot(
          defBuf[u * 3] - defBuf[v * 3],
          defBuf[u * 3 + 1] - defBuf[v * 3 + 1],
          defBuf[u * 3 + 2] - defBuf[v * 3 + 2]
        );
        if (dLen / rLen > 1.50) {
          hotMask[u] = 1;
          hotMask[v] = 1;
          hotEdges++;
        }
      }
    }
    if (hotEdges === 0) break;

    let frontier = [];
    for (let s = 0; s < numUnique; s++) {
      if (hotMask[s]) {
        patchMask[s] = 1;
        frontier.push(s);
      }
    }
    for (let ring = 0; ring < 4; ring++) {
      const nextFrontier = [];
      for (let fi = 0; fi < frontier.length; fi++) {
        const u = frontier[fi];
        for (const v of adj[u]) {
          if (!patchMask[v]) {
            patchMask[v] = 1;
            nextFrontier.push(v);
          }
        }
      }
      frontier = nextFrontier;
    }

    const patchEdges = [];
    for (let e = 0; e < edgeU.length; e++) {
      const u = edgeU[e], v = edgeV[e];
      if (patchMask[u] || patchMask[v]) patchEdges.push(e);
    }
    activeEdges = patchEdges;

    for (let sub = 0; sub < 5; sub++) {
      accum.fill(0);
      hotDeg.fill(0);
      for (let pi = 0; pi < patchEdges.length; pi++) {
        const e = patchEdges[pi];
        const u = edgeU[e], v = edgeV[e];
        const uOff = u * numBones, vOff = v * numBones;
        for (let b = 0; b < numBones; b++) {
          accum[uOff + b] += curWeights[vOff + b];
          accum[vOff + b] += curWeights[uOff + b];
        }
        hotDeg[u] += 1;
        hotDeg[v] += 1;
      }
      for (let s = 0; s < numUnique; s++) {
        if (!patchMask[s] || hotDeg[s] <= 0) continue;
        const off = s * numBones;
        const invD = 1.0 / hotDeg[s];
        for (let b = 0; b < numBones; b++) {
          curWeights[off + b] = curWeights[off + b] * 0.50 + accum[off + b] * invD * 0.50;
        }
      }
    }

    prevChanged.fill(0);
    for (let s = 0; s < numUnique; s++) {
      if (!patchMask[s]) continue;
      const off = s * numBones;
      const pairs = [];
      for (let b = 0; b < numBones; b++) {
        const val = curWeights[off + b];
        if (val > 0.0001) pairs.push([b, val]);
        curWeights[off + b] = 0;
      }
      if (pairs.length === 0) {
        curWeights[off] = 1;
      } else {
        pairs.sort((a, b) => b[1] - a[1]);
        const top = pairs.slice(0, 4);
        const total = top.reduce((sum, p) => sum + p[1], 0);
        for (const [b, v] of top) curWeights[off + b] = v / total;
      }
      prevChanged[s] = 1;
    }
  }

  const uniqueJoints = new Uint8Array(numUnique * 4);
  const uniqueWeights = new Float32Array(numUnique * 4);
  for (let s = 0; s < numUnique; s++) {
    const off = s * numBones;
    const pairs = [];
    for (let b = 0; b < numBones; b++) {
      const val = curWeights[off + b];
      if (val > 1e-5) pairs.push([b, val]);
    }
    pairs.sort((a, b) => b[1] - a[1]);
    const top = pairs.slice(0, 4);
    const total = top.reduce((sum, p) => sum + p[1], 0);
    if (total <= 1e-6) {
      uniqueJoints[s * 4 + 0] = 0;
      uniqueWeights[s * 4 + 0] = 1;
    } else {
      for (let k = 0; k < top.length; k++) {
        uniqueJoints[s * 4 + k] = top[k][0];
        uniqueWeights[s * 4 + k] = top[k][1] / total;
      }
    }
  }

  const jointsArr = new Uint8Array(numPoints * 4);
  const weightsArr = new Float32Array(numPoints * 4);
  for (let i = 0; i < numPoints; i++) {
    const s = vertToSpatial[i];
    jointsArr.set(uniqueJoints.subarray(s * 4, s * 4 + 4), i * 4);
    weightsArr.set(uniqueWeights.subarray(s * 4, s * 4 + 4), i * 4);
  }

  verifyDeformations(meshData, jointsArr, weightsArr, invBinds);

  const binParts = [];
  const bufferViews = [];
  const accessors = [];
  let binOffset = 0;

  const pushChunk = (buf, target) => {
    const padLen = Math.ceil(buf.byteLength / 4) * 4;
    const padded = Buffer.alloc(padLen, 0);
    Buffer.from(buf.buffer, buf.byteOffset, buf.byteLength).copy(padded);
    const bvIdx = bufferViews.length;
    const bv = { buffer: 0, byteOffset: binOffset, byteLength: buf.byteLength };
    if (target) bv.target = target;
    bufferViews.push(bv);
    binParts.push(padded);
    binOffset += padLen;
    return bvIdx;
  };

  const imageBufferViews = origImages.map((imgBuf) => pushChunk(imgBuf));
  const posBV = pushChunk(positions, 34962);
  const normBV = pushChunk(normals, 34962);
  const uvBV = pushChunk(uvs, 34962);
  const jointsBV = pushChunk(jointsArr, 34962);
  const weightsBV = pushChunk(weightsArr, 34962);
  const idxBV = pushChunk(indices, 34963);

  const ibmArray = new Float32Array(BONE_DEFS.length * 16);
  invBinds.forEach((m, i) => ibmArray.set(m, i * 16));
  const ibmBV = pushChunk(ibmArray);

  const accPos = accessors.length;
  accessors.push({ bufferView: posBV, componentType: 5126, count: numPoints, type: "VEC3", min: [minX, minY, minZ], max: [maxX, maxY, maxZ] });
  const accNorm = accessors.length;
  accessors.push({ bufferView: normBV, componentType: 5126, count: numPoints, type: "VEC3" });
  const accUV = accessors.length;
  accessors.push({ bufferView: uvBV, componentType: 5126, count: numPoints, type: "VEC2" });
  const accJoints = accessors.length;
  accessors.push({ bufferView: jointsBV, componentType: 5121, count: numPoints, type: "VEC4" });
  const accWeights = accessors.length;
  accessors.push({ bufferView: weightsBV, componentType: 5126, count: numPoints, type: "VEC4" });
  const accIdx = accessors.length;
  accessors.push({ bufferView: idxBV, componentType: 5125, count: indices.length, type: "SCALAR" });
  const accIBM = accessors.length;
  accessors.push({ bufferView: ibmBV, componentType: 5126, count: BONE_DEFS.length, type: "MAT4" });

  const boneNodeStart = 2;
  const nodes = [
    { name: "Monster10", children: [1, boneNodeStart] },
    { name: "Monster10Mesh", mesh: 0, skin: 0 },
  ];

  const childrenMap = BONE_DEFS.map(() => []);
  BONE_DEFS.forEach((b, i) => {
    if (b.parent >= 0) childrenMap[b.parent].push(boneNodeStart + i);
  });

  BONE_DEFS.forEach((b, i) => {
    const node = {
      name: b.name,
      translation: locals[i].rel,
    };
    if (childrenMap[i].length > 0) node.children = childrenMap[i];
    nodes.push(node);
  });

  const jointsNodeIndices = BONE_DEFS.map((_, i) => boneNodeStart + i);
  const skins = [
    {
      name: "Monster10HeadlessRig",
      inverseBindMatrices: accIBM,
      skeleton: boneNodeStart,
      joints: jointsNodeIndices,
    },
  ];

  const animSpecs = buildAnimationClips();
  const animations = animSpecs.map((spec) => {
    const samplers = [];
    const channels = [];
    for (const tr of spec.tracks) {
      const timesF32 = new Float32Array(tr.times);
      const tMin = tr.times[0];
      const tMax = tr.times[tr.times.length - 1];
      const tBV = pushChunk(timesF32);
      const accTime = accessors.length;
      accessors.push({ bufferView: tBV, componentType: 5126, count: tr.times.length, type: "SCALAR", min: [tMin], max: [tMax] });

      let accVal;
      if (tr.path === "translation") {
        const flat = new Float32Array(tr.values.length * 3);
        tr.values.forEach((v, idx) => { flat[idx * 3] = v[0]; flat[idx * 3 + 1] = v[1]; flat[idx * 3 + 2] = v[2]; });
        const vBV = pushChunk(flat);
        accVal = accessors.length;
        accessors.push({ bufferView: vBV, componentType: 5126, count: tr.values.length, type: "VEC3" });
      } else {
        const flat = new Float32Array(tr.eulers.length * 4);
        tr.eulers.forEach((e, idx) => {
          const q = eulerXYZToQuat(e[0], e[1], e[2]);
          flat[idx * 4] = q[0]; flat[idx * 4 + 1] = q[1]; flat[idx * 4 + 2] = q[2]; flat[idx * 4 + 3] = q[3];
        });
        const vBV = pushChunk(flat);
        accVal = accessors.length;
        accessors.push({ bufferView: vBV, componentType: 5126, count: tr.eulers.length, type: "VEC4" });
      }

      const samplerIdx = samplers.length;
      samplers.push({ input: accTime, interpolation: "LINEAR", output: accVal });
      channels.push({ sampler: samplerIdx, target: { node: boneNodeStart + BONE_INDEX[tr.bone], path: tr.path } });
    }
    return { name: spec.name, samplers, channels };
  });

  const finalBin = Buffer.concat(binParts);
  const outJson = {
    asset: { version: "2.0", generator: "splatterhouse-monster10-rigger" },
    scene: 0,
    scenes: [{ name: "Scene", nodes: [0] }],
    nodes,
    meshes: [
      {
        name: "Monster10Mesh",
        primitives: [
          {
            attributes: {
              POSITION: accPos,
              NORMAL: accNorm,
              TEXCOORD_0: accUV,
              JOINTS_0: accJoints,
              WEIGHTS_0: accWeights,
            },
            indices: accIdx,
            material: 0,
            mode: 4,
          },
        ],
      },
    ],
    skins,
    animations,
    materials: origJson.materials,
    textures: origJson.textures,
    samplers: origJson.samplers,
    images: origJson.images.map((img, i) => ({
      bufferView: imageBufferViews[i],
      mimeType: img.mimeType,
      name: img.name,
    })),
    buffers: [{ byteLength: finalBin.byteLength }],
    bufferViews,
    accessors,
    extensionsUsed: ["EXT_texture_webp"],
  };

  const outGlb = writeGLB(outJson, finalBin);
  const targets = [
    join(root, "public/splatter-monstro10.glb"),
    join(root, "apps/web/public/splatter-monstro10.glb"),
  ];
  for (const t of targets) {
    await mkdir(dirname(t), { recursive: true });
    await writeFile(t, outGlb);
    console.log(`[RigMonster10] Salvo ${t} (${(outGlb.byteLength / 1024 / 1024).toFixed(2)} MB)`);
  }
  console.log("[RigMonster10] Concluído com sucesso! Bones:", BONE_DEFS.length, "Animações:", animations.map((a) => a.name));
}

main().catch((err) => {
  console.error("[RigMonster10] Erro:", err);
  process.exit(1);
});
