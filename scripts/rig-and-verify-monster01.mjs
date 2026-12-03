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

function lerp(a, b, t) {
  return a + (b - a) * t;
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
  const DracoDecoderModule = new Function("module", "exports", "require", "__dirname", "__filename", code + "; return DracoDecoderModule;")({ exports: {} }, {}, nodeRequire, dracoDir, dracoFile);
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

// 25-bone serpentine-bipedal rig with tentacles (armless, headless) matching splatter-monstro12 structure
// Native model space of splatter-monstro01.glb: +X = Forward, +Y = Up, -Z = Left, +Z = Right
const BONE_DEFS = [
  { name: "Hips",               parent: -1, worldPos: [-0.0123, -0.0056,  0.0009] }, // 0
  { name: "Spine",              parent:  0, worldPos: [-0.0135,  0.0045,  0.0008] }, // 1
  { name: "Spine1",             parent:  1, worldPos: [ 0.0028,  0.0136,  0.0015] }, // 2
  { name: "Spine2",             parent:  2, worldPos: [ 0.0072,  0.0230,  0.0012] }, // 3
  { name: "Neck",               parent:  3, worldPos: [ 0.0105,  0.0308,  0.0012] }, // 4
  // Upper Left tentacle chain (-Z)
  { name: "TentacleLeftBase",   parent:  4, worldPos: [ 0.0118,  0.0262, -0.0087] }, // 5
  { name: "TentacleLeftMid",    parent:  5, worldPos: [ 0.0176,  0.0225, -0.0112] }, // 6
  { name: "TentacleLeftTip",    parent:  6, worldPos: [ 0.0230,  0.0280, -0.0083] }, // 7
  // Upper Center tentacle chain (|Z| <= 0.005)
  { name: "TentacleCenterBase", parent:  4, worldPos: [ 0.0122,  0.0246,  0.0003] }, // 8
  { name: "TentacleCenterMid",  parent:  8, worldPos: [ 0.0175,  0.0244,  0.0004] }, // 9
  { name: "TentacleCenterTip",  parent:  9, worldPos: [ 0.0233,  0.0252, -0.0008] }, // 10
  // Upper Right tentacle chain (+Z)
  { name: "TentacleRightBase",  parent:  4, worldPos: [ 0.0117,  0.0243,  0.0100] }, // 11
  { name: "TentacleRightMid",   parent: 11, worldPos: [ 0.0177,  0.0264,  0.0099] }, // 12
  { name: "TentacleRightTip",   parent: 12, worldPos: [ 0.0238,  0.0224,  0.0094] }, // 13
  // Lower Dangling Front Tentacle chain (branches from Spine2/chest down in front)
  { name: "TentacleDropBase",   parent:  3, worldPos: [ 0.0137,  0.0135,  0.0023] }, // 14
  { name: "TentacleDropMid",    parent: 14, worldPos: [ 0.0144,  0.0078,  0.0054] }, // 15
  { name: "TentacleDropTip",    parent: 15, worldPos: [ 0.0132, -0.0007,  0.0088] }, // 16
  // Left leg (-Z side, since creature faces +X)
  { name: "LeftUpLeg",          parent:  0, worldPos: [-0.0090, -0.0105, -0.0120] }, // 17
  { name: "LeftLeg",            parent: 17, worldPos: [-0.0060, -0.0220, -0.0157] }, // 18
  { name: "LeftFoot",           parent: 18, worldPos: [-0.0139, -0.0335, -0.0180] }, // 19
  { name: "LeftToeBase",        parent: 19, worldPos: [-0.0024, -0.0384, -0.0206] }, // 20
  // Right leg (+Z side)
  { name: "RightUpLeg",         parent:  0, worldPos: [-0.0117, -0.0105,  0.0134] }, // 21
  { name: "RightLeg",           parent: 21, worldPos: [-0.0081, -0.0220,  0.0165] }, // 22
  { name: "RightFoot",          parent: 22, worldPos: [-0.0147, -0.0336,  0.0188] }, // 23
  { name: "RightToeBase",       parent: 23, worldPos: [-0.0006, -0.0385,  0.0206] }, // 24
];

const BONE_INDEX = Object.fromEntries(BONE_DEFS.map((b, i) => [b.name, i]));

function computeRawWeightVector(x, y, z) {
  const w = new Float32Array(BONE_DEFS.length);

  // 1. Tentacle crown & dangling front tentacle mask
  // Below y=0.0110: x > 0.0055 isolates TentacleDrop.
  // Above y=0.0145: x > 0.0065 enters Neck -> upper Tentacle crown cleanly.
  const upperMaskY = smoothstep(0.0110, 0.0148, y);
  const tentacleEnter = clamp(
    smoothstep(0.0055, 0.0135, x) * upperMaskY +
    smoothstep(0.0052, 0.0072, x) * (1.0 - upperMaskY),
    0,
    1
  );

  if (tentacleEnter > 0.0001) {
    // Strictly disjoint vertical zones via Spine2 -> Neck bridge:
    // y <= 0.0106 : TentacleDrop (+ Spine2 above y=0.0076) -> max 3 bones, zero Neck!
    // y in [0.0112, 0.0130] : Spine2 -> Neck -> max 2 bones
    // y in [0.0132, 0.0152] : Neck -> *Base -> max 3 bones
    // y > 0.0152 : Neck=0 (for x>=0.0172), xSeg activates Base->Mid->Tip -> max 4 bones everywhere!
    const dropMask = 1.0 - smoothstep(0.0076, 0.0106, y);
    const spine2ToNeck = smoothstep(0.0112, 0.0130, y);
    const upperCrownGate = smoothstep(0.0132, 0.0152, y);

    if (dropMask > 0.0001) {
      const dw = tentacleEnter * dropMask;
      const dBase = smoothstep(0.0055, 0.0095, y);
      const dTip = smoothstep(0.0032, -0.0005, y);
      const dMid = clamp(1.0 - dBase - dTip, 0, 1);
      w[BONE_INDEX.TentacleDropBase] += dw * dBase;
      w[BONE_INDEX.TentacleDropMid] += dw * dMid;
      w[BONE_INDEX.TentacleDropTip] += dw * dTip;
    }

    const neckEnterX = smoothstep(0.0110, 0.0172, x);
    const upperBranchFactor = tentacleEnter * (1.0 - dropMask) * upperCrownGate * neckEnterX;
    const bridgeWeight = tentacleEnter * (1.0 - dropMask) - upperBranchFactor;

    if (bridgeWeight > 0.0001) {
      w[BONE_INDEX.Spine2] += bridgeWeight * (1.0 - spine2ToNeck);
      w[BONE_INDEX.Neck] += bridgeWeight * spine2ToNeck;
    }

    if (upperBranchFactor > 0.0001) {
      // Strictly non-overlapping Left (-Z < -0.0035) and Right (+Z > +0.0035) so at most 2 branches overlap!
      const leftW = 1.0 - smoothstep(-0.0090, -0.0035, z);
      const rightW = smoothstep(0.0035, 0.0090, z);
      const centerW = clamp(1.0 - leftW - rightW, 0, 1);

      const xSeg = lerp(0.0180, x, smoothstep(0.0150, 0.0192, y));
      const fBase = 1.0 - smoothstep(0.0192, 0.0242, xSeg);
      const fTip = smoothstep(0.0246, 0.0274, xSeg);
      const fMid = clamp(1.0 - fBase - fTip, 0, 1);

      if (leftW > 0.0001) {
        w[BONE_INDEX.TentacleLeftBase] += upperBranchFactor * leftW * fBase;
        w[BONE_INDEX.TentacleLeftMid] += upperBranchFactor * leftW * fMid;
        w[BONE_INDEX.TentacleLeftTip] += upperBranchFactor * leftW * fTip;
      }
      if (centerW > 0.0001) {
        w[BONE_INDEX.TentacleCenterBase] += upperBranchFactor * centerW * fBase;
        w[BONE_INDEX.TentacleCenterMid] += upperBranchFactor * centerW * fMid;
        w[BONE_INDEX.TentacleCenterTip] += upperBranchFactor * centerW * fTip;
      }
      if (rightW > 0.0001) {
        w[BONE_INDEX.TentacleRightBase] += upperBranchFactor * rightW * fBase;
        w[BONE_INDEX.TentacleRightMid] += upperBranchFactor * rightW * fMid;
        w[BONE_INDEX.TentacleRightTip] += upperBranchFactor * rightW * fTip;
      }
    }
  }

  // 2. Body: Spine + Legs
  const bodyWeight = 1.0 - tentacleEnter;
  if (bodyWeight > 0.0001) {
    // Only mask out x > 0.001 above y = -0.012 (where front tentacle sits); feet/toes below y=-0.015 stay 100% leg!
    const frontMaskY = smoothstep(-0.0155, -0.0085, y);
    const frontKeep = lerp(1.0, smoothstep(0.0062, 0.0010, x), frontMaskY);
    const legFactor = smoothstep(0.0035, -0.0135, y) * frontKeep;

    if (legFactor > 0.0001) {
      // Wider side blend in the groin apron (y > -0.017) and clean split below y = -0.018
      const sideBand = lerp(0.0085, 0.0040, smoothstep(-0.0130, -0.0185, y));
      const leftSide = 1.0 - smoothstep(-sideBand, sideBand, z); // -Z is Left
      const rightSide = 1.0 - leftSide;                           // +Z is Right

      const kneeY = -0.0220;
      const ankleY = -0.0335;

      const wUp = 1.0 - smoothstep(kneeY + 0.0040, kneeY - 0.0040, y);
      const wShin = smoothstep(kneeY + 0.0040, kneeY - 0.0040, y) * (1.0 - smoothstep(ankleY + 0.0032, ankleY - 0.0030, y));
      const wFootArea = smoothstep(ankleY + 0.0032, ankleY - 0.0030, y);

      // Toes extend toward +X (x > -0.010)
      const toeBlend = smoothstep(-0.0110, -0.0045, x) * smoothstep(-0.0325, -0.0355, y);
      const wFoot = wFootArea * (1.0 - toeBlend);
      const wToe = wFootArea * toeBlend;

      const lw = bodyWeight * legFactor * leftSide;
      const rw = bodyWeight * legFactor * rightSide;
      if (lw > 0.0001) {
        w[BONE_INDEX.LeftUpLeg] += lw * wUp;
        w[BONE_INDEX.LeftLeg] += lw * wShin;
        w[BONE_INDEX.LeftFoot] += lw * wFoot;
        w[BONE_INDEX.LeftToeBase] += lw * wToe;
      }
      if (rw > 0.0001) {
        w[BONE_INDEX.RightUpLeg] += rw * wUp;
        w[BONE_INDEX.RightLeg] += rw * wShin;
        w[BONE_INDEX.RightFoot] += rw * wFoot;
        w[BONE_INDEX.RightToeBase] += rw * wToe;
      }
    }

    const torsoWeight = bodyWeight * (1.0 - legFactor);
    if (torsoWeight > 0.0001) {
      const spineKnots = [
        [BONE_INDEX.Hips,   -0.0056],
        [BONE_INDEX.Spine,   0.0045],
        [BONE_INDEX.Spine1,  0.0136],
        [BONE_INDEX.Spine2,  0.0230],
        [BONE_INDEX.Neck,    0.0308],
      ];
      if (y <= spineKnots[0][1]) {
        w[spineKnots[0][0]] += torsoWeight;
      } else if (y >= spineKnots[spineKnots.length - 1][1]) {
        w[spineKnots[spineKnots.length - 1][0]] += torsoWeight;
      } else {
        for (let s = 0; s < spineKnots.length - 1; s++) {
          const [b0, y0] = spineKnots[s];
          const [b1, y1] = spineKnots[s + 1];
          if (y >= y0 && y <= y1) {
            const t = smoothstep(y0, y1, y);
            w[b0] += torsoWeight * (1.0 - t);
            w[b1] += torsoWeight * t;
            break;
          }
        }
      }
    }
  }

  let sum = 0;
  for (let i = 0; i < w.length; i++) sum += w[i];
  if (sum <= 1e-6) {
    w[0] = 1;
  } else {
    for (let i = 0; i < w.length; i++) w[i] /= sum;
  }
  return w;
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
  console.log("\n[VerifyDeform-M01] Executando verificação de deformação, costuras, esticamento de textura e colisões...");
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
  console.log(`[VerifyDeform-M01] Costuras (seam vertices verificados=${seamPairs}): max diff de peso = ${maxSeamWeightDiff.toFixed(6)}`);
  if (maxSeamWeightDiff > 1e-5) {
    throw new Error(`Divergência de peso em vértices de costura detectada: ${maxSeamWeightDiff}`);
  }

  // Note: +X forward -> +Z rotation swings thigh forward (+X), -Z bends knee backward (-X), -Z pitches spine forward (+X)
  const testPoses = {
    "Walk_Stride": {
      Spine: { r: [0.06, 0.05, 0.05] },
      Spine1: { r: [-0.08, -0.05, -0.04] },
      Spine2: { r: [0.05, 0.04, -0.03] },
      Neck: { r: [-0.04, 0, -0.04] },
      LeftUpLeg: { r: [0, 0, 0.42] },
      LeftLeg: { r: [0, 0, -0.46] },
      LeftFoot: { r: [0, 0, 0.14] },
      RightUpLeg: { r: [0, 0, -0.40] },
      RightLeg: { r: [0, 0, -0.14] },
      RightFoot: { r: [0, 0, -0.14] },
    },
    "Tentacle_Whip": {
      Spine1: { r: [0, 0, -0.10] },
      Spine2: { r: [0, 0, -0.12] },
      Neck: { r: [0, 0, -0.08] },
      TentacleLeftBase: { r: [0, 0.10, 0.12] },
      TentacleLeftMid: { r: [0, 0.12, 0.15] },
      TentacleLeftTip: { r: [0, 0.12, 0.18] },
      TentacleCenterBase: { r: [0, 0, 0.13] },
      TentacleCenterMid: { r: [0, 0, 0.16] },
      TentacleCenterTip: { r: [0, 0, 0.20] },
      TentacleRightBase: { r: [0, -0.10, 0.12] },
      TentacleRightMid: { r: [0, -0.12, 0.15] },
      TentacleRightTip: { r: [0, -0.12, 0.18] },
      TentacleDropBase: { r: [0.08, 0, 0.18] },
      TentacleDropMid: { r: [0.12, 0, 0.24] },
      TentacleDropTip: { r: [0.16, 0, 0.28] },
    },
    "Tentacle_CurlDown": {
      Spine1: { r: [0, 0, 0.10] },
      Spine2: { r: [0, 0, 0.12] },
      TentacleLeftBase: { r: [0, -0.10, -0.14] },
      TentacleLeftMid: { r: [0, -0.12, -0.18] },
      TentacleCenterBase: { r: [0, 0, -0.16] },
      TentacleCenterMid: { r: [0, 0, -0.20] },
      TentacleRightBase: { r: [0, 0.10, -0.14] },
      TentacleRightMid: { r: [0, 0.12, -0.18] },
      TentacleDropBase: { r: [-0.08, 0, -0.15] },
      TentacleDropMid: { r: [-0.12, 0, -0.20] },
    },
    "Tentacle_ThrustAttack": {
      Spine: { r: [0, 0, -0.09] },
      Spine1: { r: [0, 0, -0.11] },
      Spine2: { r: [0, 0, -0.10] },
      Neck: { r: [0, 0, -0.06] },
      TentacleLeftBase: { t: [0.0011, 0, 0.0003], r: [0, -0.06, 0.03] },
      TentacleLeftMid: { t: [0.0014, 0, 0.0004], r: [0, -0.07, 0.03] },
      TentacleLeftTip: { t: [0.0017, 0, 0.0003], r: [0, -0.04, 0.02] },
      TentacleCenterBase: { t: [0.0011, 0, 0], r: [0, 0, 0.03] },
      TentacleCenterMid: { t: [0.0014, 0, 0], r: [0, 0, 0.03] },
      TentacleCenterTip: { t: [0.0017, 0, 0], r: [0, 0, 0.02] },
      TentacleRightBase: { t: [0.0011, 0, -0.0003], r: [0, 0.06, 0.03] },
      TentacleRightMid: { t: [0.0014, 0, -0.0004], r: [0, 0.07, 0.03] },
      TentacleRightTip: { t: [0.0017, 0, -0.0003], r: [0, 0.04, 0.02] },
      TentacleDropBase: { t: [0.0009, 0.0006, 0], r: [0, 0, 0.22] },
      TentacleDropMid: { t: [0.0012, 0.0005, 0], r: [0, 0, 0.24] },
      TentacleDropTip: { t: [0.0015, 0.0004, 0], r: [0, 0, 0.20] },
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
      deformed[i * 3] = ox;
      deformed[i * 3 + 1] = oy;
      deformed[i * 3 + 2] = oz;
    }

    let maxStretch = 1.0;
    let p999StretchCount = 0;
    let totalEdges = 0;
    let worst = [];
    for (let f = 0; f < numFaces; f += 2) {
      const a = indices[f * 3], b = indices[f * 3 + 1], c = indices[f * 3 + 2];
      for (const [u, v] of [[a, b], [b, c], [c, a]]) {
        const rx = positions[u * 3] - positions[v * 3];
        const ry = positions[u * 3 + 1] - positions[v * 3 + 1];
        const rz = positions[u * 3 + 2] - positions[v * 3 + 2];
        const rLen = Math.hypot(rx, ry, rz);
        if (rLen < 1e-6) continue;
        const dx = deformed[u * 3] - deformed[v * 3];
        const dy = deformed[u * 3 + 1] - deformed[v * 3 + 1];
        const dz = deformed[u * 3 + 2] - deformed[v * 3 + 2];
        const dLen = Math.hypot(dx, dy, dz);
        const ratio = dLen / rLen;
        totalEdges++;
        if (ratio > maxStretch) maxStretch = ratio;
        if (ratio > 1.85) {
          p999StretchCount++;
          if (worst.length < 3 || ratio > worst[worst.length - 1].ratio) {
            worst.push({
              ratio,
              rLen,
              uPos: [positions[u * 3], positions[u * 3 + 1], positions[u * 3 + 2]],
              vPos: [positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2]],
              uB: [BONE_DEFS[jointsArr[u * 4]].name, weightsArr[u * 4], BONE_DEFS[jointsArr[u * 4 + 1]].name, weightsArr[u * 4 + 1]],
              vB: [BONE_DEFS[jointsArr[v * 4]].name, weightsArr[v * 4], BONE_DEFS[jointsArr[v * 4 + 1]].name, weightsArr[v * 4 + 1]],
            });
            worst.sort((e1, e2) => e2.ratio - e1.ratio);
            if (worst.length > 3) worst.pop();
          }
        }
      }
    }
    const extremePct = (p999StretchCount / Math.max(1, totalEdges)) * 100;

    // Check left (-Z) vs right (+Z) leg separation below y = -0.018
    let maxLeftZ = -1e9, minRightZ = 1e9;
    for (let i = 0; i < numPoints; i += 4) {
      if (positions[i * 3 + 1] < -0.018 && positions[i * 3] < 0.005) {
        const dz = deformed[i * 3 + 2];
        if (positions[i * 3 + 2] < -0.006 && dz > maxLeftZ) maxLeftZ = dz;
        if (positions[i * 3 + 2] > 0.006 && dz < minRightZ) minRightZ = dz;
      }
    }
    const legGap = minRightZ - maxLeftZ;

    console.log(
      `[VerifyDeform-M01] Pose "${poseName}": maxEdgeStretch=${maxStretch.toFixed(3)}x, >1.85x=${extremePct.toFixed(4)}%, legGap=${(legGap * 1000).toFixed(2)}mm`
    );
    if (worst.length > 0 && maxStretch > 2.4) {
      for (const w of worst.slice(0, 2)) {
        console.log(
          `   edge ${w.ratio.toFixed(2)}x rLen=${(w.rLen * 1000).toFixed(3)}mm u=(${w.uPos.map(n=>n.toFixed(4)).join(",")}) [${w.uB[0]}:${w.uB[1].toFixed(2)},${w.uB[2]}:${w.uB[3].toFixed(2)}] v=(${w.vPos.map(n=>n.toFixed(4)).join(",")}) [${w.vB[0]}:${w.vB[1].toFixed(2)},${w.vB[2]}:${w.vB[3].toFixed(2)}]`
        );
      }
    }
    if (legGap <= 0) {
      throw new Error(`Atravessamento entre perna esquerda e direita na pose ${poseName}`);
    }
  }
}

function buildAnimationClips() {
  return [
    {
      name: "Idle",
      duration: 2.4,
      tracks: [
        {
          bone: "Hips", path: "translation",
          times: [0, 0.6, 1.2, 1.8, 2.4],
          values: [[-0.0123, -0.0056, 0.0009], [-0.0123, -0.0052, 0.0009], [-0.0123, -0.0056, 0.0009], [-0.0123, -0.0060, 0.0009], [-0.0123, -0.0056, 0.0009]],
        },
        {
          bone: "Spine", path: "rotation",
          times: [0, 0.6, 1.2, 1.8, 2.4],
          eulers: [[0.02, 0, 0.02], [0.04, 0.02, -0.02], [-0.02, 0, -0.03], [-0.04, -0.02, 0.01], [0.02, 0, 0.02]],
        },
        {
          bone: "Spine2", path: "rotation",
          times: [0, 0.6, 1.2, 1.8, 2.4],
          eulers: [[-0.02, 0, -0.02], [0.03, 0.03, 0.03], [0.02, 0, 0.02], [-0.03, -0.03, -0.03], [-0.02, 0, -0.02]],
        },
        {
          bone: "TentacleLeftMid", path: "rotation",
          times: [0, 0.8, 1.6, 2.4],
          eulers: [[0, 0, 0.04], [0, 0.08, 0.14], [0, -0.06, -0.06], [0, 0, 0.04]],
        },
        {
          bone: "TentacleCenterMid", path: "rotation",
          times: [0, 0.8, 1.6, 2.4],
          eulers: [[0, 0, -0.04], [0, -0.05, 0.12], [0, 0.05, -0.08], [0, 0, -0.04]],
        },
        {
          bone: "TentacleRightMid", path: "rotation",
          times: [0, 0.8, 1.6, 2.4],
          eulers: [[0, 0, 0.05], [0, -0.08, -0.08], [0, 0.07, 0.14], [0, 0, 0.05]],
        },
        {
          bone: "TentacleDropMid", path: "rotation",
          times: [0, 0.8, 1.6, 2.4],
          eulers: [[0.05, 0, 0.05], [-0.06, 0, 0.14], [0.04, 0, -0.08], [0.05, 0, 0.05]],
        },
      ],
    },
    {
      name: "Walk",
      duration: 0.96,
      tracks: [
        {
          bone: "Hips", path: "translation",
          times: [0, 0.24, 0.48, 0.72, 0.96],
          values: [[-0.0123, -0.0056, 0.0009], [-0.0123, -0.0049, 0.0009], [-0.0123, -0.0056, 0.0009], [-0.0123, -0.0049, 0.0009], [-0.0123, -0.0056, 0.0009]],
        },
        {
          bone: "Spine", path: "rotation",
          times: [0, 0.24, 0.48, 0.72, 0.96],
          eulers: [[0.07, 0.05, -0.04], [0, 0, -0.08], [-0.07, -0.05, -0.04], [0, 0, -0.08], [0.07, 0.05, -0.04]],
        },
        {
          bone: "Spine1", path: "rotation",
          times: [0, 0.24, 0.48, 0.72, 0.96],
          eulers: [[-0.08, -0.05, -0.03], [0, 0, -0.06], [0.08, 0.05, -0.03], [0, 0, -0.06], [-0.08, -0.05, -0.03]],
        },
        {
          bone: "Neck", path: "rotation",
          times: [0, 0.24, 0.48, 0.72, 0.96],
          eulers: [[0.06, 0.04, 0.03], [0, 0, 0.06], [-0.06, -0.04, 0.03], [0, 0, 0.06], [0.06, 0.04, 0.03]],
        },
        {
          bone: "LeftUpLeg", path: "rotation",
          times: [0, 0.24, 0.48, 0.72, 0.96],
          eulers: [[0, 0, 0.40], [0, 0, 0.0], [0, 0, -0.36], [0, 0, 0.08], [0, 0, 0.40]],
        },
        {
          bone: "LeftLeg", path: "rotation",
          times: [0, 0.24, 0.48, 0.72, 0.96],
          eulers: [[0, 0, -0.12], [0, 0, -0.18], [0, 0, -0.44], [0, 0, -0.50], [0, 0, -0.12]],
        },
        {
          bone: "LeftFoot", path: "rotation",
          times: [0, 0.24, 0.48, 0.72, 0.96],
          eulers: [[0, 0, -0.14], [0, 0, 0.05], [0, 0, 0.18], [0, 0, 0.05], [0, 0, -0.14]],
        },
        {
          bone: "RightUpLeg", path: "rotation",
          times: [0, 0.24, 0.48, 0.72, 0.96],
          eulers: [[0, 0, -0.36], [0, 0, 0.08], [0, 0, 0.40], [0, 0, 0.0], [0, 0, -0.36]],
        },
        {
          bone: "RightLeg", path: "rotation",
          times: [0, 0.24, 0.48, 0.72, 0.96],
          eulers: [[0, 0, -0.44], [0, 0, -0.50], [0, 0, -0.12], [0, 0, -0.18], [0, 0, -0.44]],
        },
        {
          bone: "RightFoot", path: "rotation",
          times: [0, 0.24, 0.48, 0.72, 0.96],
          eulers: [[0, 0, 0.18], [0, 0, 0.05], [0, 0, -0.14], [0, 0, 0.05], [0, 0, 0.18]],
        },
        {
          bone: "TentacleDropMid", path: "rotation",
          times: [0, 0.24, 0.48, 0.72, 0.96],
          eulers: [[0.08, 0, 0.08], [0, 0, 0.16], [-0.08, 0, 0.04], [0, 0, -0.06], [0.08, 0, 0.08]],
        },
      ],
    },
    {
      name: "TentacleAttack",
      duration: 0.96,
      tracks: (() => {
        const restT = (name) => {
          const b = BONE_DEFS[BONE_INDEX[name]];
          const p = b.parent >= 0 ? BONE_DEFS[b.parent].worldPos : [0, 0, 0];
          return [b.worldPos[0] - p[0], b.worldPos[1] - p[1], b.worldPos[2] - p[2]];
        };
        const shiftT = (name, dx, dy, dz) => {
          const r = restT(name);
          return [r[0] + dx, r[1] + dy, r[2] + dz];
        };
        const times = [0, 0.18, 0.42, 0.56, 0.96];
        return [
          {
            bone: "Spine", path: "rotation", times,
            eulers: [[0, 0, 0], [0, 0, 0.06], [0, 0, -0.09], [0, 0, -0.08], [0, 0, 0]],
          },
          {
            bone: "Spine1", path: "rotation", times,
            eulers: [[0, 0, 0], [0, 0, 0.08], [0, 0, -0.11], [0, 0, -0.10], [0, 0, 0]],
          },
          {
            bone: "Spine2", path: "rotation", times,
            eulers: [[0, 0, 0], [0, 0, 0.07], [0, 0, -0.10], [0, 0, -0.08], [0, 0, 0]],
          },
          {
            bone: "Neck", path: "rotation", times,
            eulers: [[0, 0, 0], [0, 0, 0.05], [0, 0, -0.06], [0, 0, -0.05], [0, 0, 0]],
          },
          {
            bone: "TentacleLeftBase", path: "translation", times,
            values: [restT("TentacleLeftBase"), shiftT("TentacleLeftBase", -0.0005, 0, -0.0002), shiftT("TentacleLeftBase", 0.0011, 0, 0.0003), shiftT("TentacleLeftBase", 0.0010, 0, 0.0002), restT("TentacleLeftBase")],
          },
          {
            bone: "TentacleLeftBase", path: "rotation", times,
            eulers: [[0, 0, 0], [0, 0.06, -0.05], [0, -0.06, 0.03], [0, -0.05, 0.02], [0, 0, 0]],
          },
          {
            bone: "TentacleLeftMid", path: "translation", times,
            values: [restT("TentacleLeftMid"), shiftT("TentacleLeftMid", -0.0005, 0, -0.0002), shiftT("TentacleLeftMid", 0.0014, 0, 0.0004), shiftT("TentacleLeftMid", 0.0012, 0, 0.0003), restT("TentacleLeftMid")],
          },
          {
            bone: "TentacleLeftMid", path: "rotation", times,
            eulers: [[0, 0, 0], [0, 0.08, -0.06], [0, -0.07, 0.03], [0, -0.06, 0.02], [0, 0, 0]],
          },
          {
            bone: "TentacleLeftTip", path: "translation", times,
            values: [restT("TentacleLeftTip"), shiftT("TentacleLeftTip", -0.0004, 0, -0.0002), shiftT("TentacleLeftTip", 0.0017, 0, 0.0003), shiftT("TentacleLeftTip", 0.0014, 0, 0.0002), restT("TentacleLeftTip")],
          },
          {
            bone: "TentacleCenterBase", path: "translation", times,
            values: [restT("TentacleCenterBase"), shiftT("TentacleCenterBase", -0.0005, 0, 0), shiftT("TentacleCenterBase", 0.0011, 0, 0), shiftT("TentacleCenterBase", 0.0010, 0, 0), restT("TentacleCenterBase")],
          },
          {
            bone: "TentacleCenterBase", path: "rotation", times,
            eulers: [[0, 0, 0], [0, 0, -0.06], [0, 0, 0.03], [0, 0, 0.02], [0, 0, 0]],
          },
          {
            bone: "TentacleCenterMid", path: "translation", times,
            values: [restT("TentacleCenterMid"), shiftT("TentacleCenterMid", -0.0005, 0, 0), shiftT("TentacleCenterMid", 0.0014, 0, 0), shiftT("TentacleCenterMid", 0.0012, 0, 0), restT("TentacleCenterMid")],
          },
          {
            bone: "TentacleCenterMid", path: "rotation", times,
            eulers: [[0, 0, 0], [0, 0, -0.08], [0, 0, 0.03], [0, 0, 0.02], [0, 0, 0]],
          },
          {
            bone: "TentacleCenterTip", path: "translation", times,
            values: [restT("TentacleCenterTip"), shiftT("TentacleCenterTip", -0.0004, 0, 0), shiftT("TentacleCenterTip", 0.0017, 0, 0), shiftT("TentacleCenterTip", 0.0014, 0, 0), restT("TentacleCenterTip")],
          },
          {
            bone: "TentacleRightBase", path: "translation", times,
            values: [restT("TentacleRightBase"), shiftT("TentacleRightBase", -0.0005, 0, 0.0002), shiftT("TentacleRightBase", 0.0011, 0, -0.0003), shiftT("TentacleRightBase", 0.0010, 0, -0.0002), restT("TentacleRightBase")],
          },
          {
            bone: "TentacleRightBase", path: "rotation", times,
            eulers: [[0, 0, 0], [0, -0.06, -0.05], [0, 0.06, 0.03], [0, 0.05, 0.02], [0, 0, 0]],
          },
          {
            bone: "TentacleRightMid", path: "translation", times,
            values: [restT("TentacleRightMid"), shiftT("TentacleRightMid", -0.0005, 0, 0.0002), shiftT("TentacleRightMid", 0.0014, 0, -0.0004), shiftT("TentacleRightMid", 0.0012, 0, -0.0003), restT("TentacleRightMid")],
          },
          {
            bone: "TentacleRightMid", path: "rotation", times,
            eulers: [[0, 0, 0], [0, -0.08, -0.06], [0, 0.07, 0.03], [0, 0.06, 0.02], [0, 0, 0]],
          },
          {
            bone: "TentacleRightTip", path: "translation", times,
            values: [restT("TentacleRightTip"), shiftT("TentacleRightTip", -0.0004, 0, 0.0002), shiftT("TentacleRightTip", 0.0017, 0, -0.0003), shiftT("TentacleRightTip", 0.0014, 0, -0.0002), restT("TentacleRightTip")],
          },
          {
            bone: "TentacleDropBase", path: "translation", times,
            values: [restT("TentacleDropBase"), shiftT("TentacleDropBase", -0.0004, 0, 0), shiftT("TentacleDropBase", 0.0009, 0.0006, 0), shiftT("TentacleDropBase", 0.0007, 0.0005, 0), restT("TentacleDropBase")],
          },
          {
            bone: "TentacleDropBase", path: "rotation", times,
            eulers: [[0, 0, 0], [0, 0, -0.12], [0, 0, 0.22], [0, 0, 0.18], [0, 0, 0]],
          },
          {
            bone: "TentacleDropMid", path: "translation", times,
            values: [restT("TentacleDropMid"), shiftT("TentacleDropMid", -0.0004, 0, 0), shiftT("TentacleDropMid", 0.0012, 0.0005, 0), shiftT("TentacleDropMid", 0.0010, 0.0004, 0), restT("TentacleDropMid")],
          },
          {
            bone: "TentacleDropMid", path: "rotation", times,
            eulers: [[0, 0, 0], [0, 0, -0.15], [0, 0, 0.24], [0, 0, 0.20], [0, 0, 0]],
          },
          {
            bone: "TentacleDropTip", path: "translation", times,
            values: [restT("TentacleDropTip"), shiftT("TentacleDropTip", -0.0003, 0, 0), shiftT("TentacleDropTip", 0.0015, 0.0004, 0), shiftT("TentacleDropTip", 0.0012, 0.0003, 0), restT("TentacleDropTip")],
          },
        ];
      })(),
    },
    {
      name: "TentacleWhip",
      duration: 0.90,
      tracks: [
        {
          bone: "Spine1", path: "rotation",
          times: [0, 0.25, 0.45, 0.68, 0.90],
          eulers: [[0, 0, 0], [0, 0, 0.12], [0, 0, -0.14], [0, 0, -0.06], [0, 0, 0]],
        },
        {
          bone: "Spine2", path: "rotation",
          times: [0, 0.25, 0.45, 0.68, 0.90],
          eulers: [[0, 0, 0], [0, 0, 0.12], [0, 0, -0.16], [0, 0, -0.08], [0, 0, 0]],
        },
        {
          bone: "TentacleLeftBase", path: "rotation",
          times: [0, 0.25, 0.45, 0.68, 0.90],
          eulers: [[0, 0, 0], [0, 0.12, 0.16], [0, -0.10, -0.16], [0, -0.04, -0.06], [0, 0, 0]],
        },
        {
          bone: "TentacleLeftMid", path: "rotation",
          times: [0, 0.25, 0.45, 0.68, 0.90],
          eulers: [[0, 0, 0], [0, 0.14, 0.20], [0, -0.12, -0.20], [0, -0.05, -0.08], [0, 0, 0]],
        },
        {
          bone: "TentacleCenterBase", path: "rotation",
          times: [0, 0.25, 0.45, 0.68, 0.90],
          eulers: [[0, 0, 0], [0, 0, 0.18], [0, 0, -0.16], [0, 0, -0.06], [0, 0, 0]],
        },
        {
          bone: "TentacleCenterMid", path: "rotation",
          times: [0, 0.25, 0.45, 0.68, 0.90],
          eulers: [[0, 0, 0], [0, 0, 0.22], [0, 0, -0.20], [0, 0, -0.08], [0, 0, 0]],
        },
        {
          bone: "TentacleRightBase", path: "rotation",
          times: [0, 0.25, 0.45, 0.68, 0.90],
          eulers: [[0, 0, 0], [0, -0.12, 0.16], [0, 0.10, -0.16], [0, 0.04, -0.06], [0, 0, 0]],
        },
        {
          bone: "TentacleRightMid", path: "rotation",
          times: [0, 0.25, 0.45, 0.68, 0.90],
          eulers: [[0, 0, 0], [0, -0.14, 0.20], [0, 0.12, -0.20], [0, 0.05, -0.08], [0, 0, 0]],
        },
        {
          bone: "TentacleDropBase", path: "rotation",
          times: [0, 0.25, 0.45, 0.68, 0.90],
          eulers: [[0, 0, 0], [-0.10, 0, -0.14], [0.10, 0, 0.22], [0.05, 0, 0.10], [0, 0, 0]],
        },
        {
          bone: "TentacleDropMid", path: "rotation",
          times: [0, 0.25, 0.45, 0.68, 0.90],
          eulers: [[0, 0, 0], [-0.12, 0, -0.18], [0.14, 0, 0.26], [0.06, 0, 0.12], [0, 0, 0]],
        },
      ],
    },
  ];
}

async function main() {
  const root = process.cwd();
  const srcPath = join(root, "public/splatter-monstro01.glb");
  console.log(`[RigMonster01] Lendo ${srcPath}...`);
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
  console.log(`[RigMonster01] Malha decodificada: ${numPoints} vértices, ${numFaces} faces.`);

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
  let curWeights = new Float32Array(numUnique * numBones);
  for (let s = 0; s < numUnique; s++) {
    const wVec = computeRawWeightVector(
      spatialCoords[s * 3 + 0],
      spatialCoords[s * 3 + 1],
      spatialCoords[s * 3 + 2]
    );
    curWeights.set(wVec, s * numBones);
  }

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
      }
    }
  }

  // Topology-aware inverse-edge-length Laplacian smoothing (never bridges empty gaps!)
  const SMOOTH_ITERS = 36;
  const LAMBDA = 0.6;
  const accum = new Float32Array(numUnique * numBones);
  const weightSum = new Float32Array(numUnique);
  const edgeW = new Float32Array(edgeU.length);
  for (let e = 0; e < edgeU.length; e++) {
    const u = edgeU[e];
    const v = edgeV[e];
    const len = Math.hypot(
      spatialCoords[u * 3 + 0] - spatialCoords[v * 3 + 0],
      spatialCoords[u * 3 + 1] - spatialCoords[v * 3 + 1],
      spatialCoords[u * 3 + 2] - spatialCoords[v * 3 + 2]
    );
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

  const { locals, invBinds } = buildRestMatrices();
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
    { name: "Monster01", children: [1, boneNodeStart] },
    { name: "Monster01Mesh", mesh: 0, skin: 0 },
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
      name: "Monster01SerpentineTentacleRig",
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
    asset: { version: "2.0", generator: "splatterhouse-monster01-rigger" },
    scene: 0,
    scenes: [{ name: "Scene", nodes: [0] }],
    nodes,
    meshes: [
      {
        name: "Monster01Mesh",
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
    join(root, "public/splatter-monstro01.glb"),
    join(root, "apps/web/public/splatter-monstro01.glb"),
  ];
  for (const t of targets) {
    await mkdir(dirname(t), { recursive: true });
    await writeFile(t, outGlb);
    console.log(`[RigMonster01] Salvo ${t} (${(outGlb.byteLength / 1024 / 1024).toFixed(2)} MB)`);
  }
  console.log("[RigMonster01] Concluído com sucesso! Bones:", BONE_DEFS.length, "Animações:", animations.map((a) => a.name));
}

main().catch((err) => {
  console.error("[RigMonster01] Erro:", err);
  process.exit(1);
});
