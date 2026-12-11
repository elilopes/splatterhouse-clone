import { readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";

const nodeRequire = createRequire(import.meta.url);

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
  const jsonRaw = Buffer.from(JSON.stringify(json), "utf8");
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
  const dracoDir = join(root, "apps/web/public/draco");
  const dracoFile = join(dracoDir, "draco_decoder.js");
  const code = await readFile(dracoFile, "utf8");
  const DracoDecoderModule = new Function(
    "module",
    "exports",
    "require",
    "__dirname",
    "__filename",
    code + "; return DracoDecoderModule;"
  )({ exports: {} }, {}, nodeRequire, dracoDir, dracoFile);
  const wasmBinary = await readFile(join(dracoDir, "draco_decoder.wasm"));
  const draco = await new Promise((r) => DracoDecoderModule({ wasmBinary, onModuleLoaded: r }));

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

class MinHeap {
  constructor() {
    this.items = [];
  }
  push(item) {
    this.items.push(item);
    let i = this.items.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.items[p].cost <= this.items[i].cost) break;
      [this.items[p], this.items[i]] = [this.items[i], this.items[p]];
      i = p;
    }
  }
  pop() {
    if (this.items.length === 0) return null;
    const top = this.items[0];
    const last = this.items.pop();
    if (this.items.length > 0) {
      this.items[0] = last;
      let i = 0;
      const n = this.items.length;
      while (true) {
        let best = i;
        const l = i * 2 + 1;
        const r = l + 1;
        if (l < n && this.items[l].cost < this.items[best].cost) best = l;
        if (r < n && this.items[r].cost < this.items[best].cost) best = r;
        if (best === i) break;
        [this.items[i], this.items[best]] = [this.items[best], this.items[i]];
        i = best;
      }
    }
    return top;
  }
  get size() {
    return this.items.length;
  }
}

// Garland-Heckbert 4x4 symmetric quadric stored as 10 floats:
// [q00, q01, q02, q03, q11, q12, q13, q22, q23, q33]
function addPlaneQuadric(Q, offset, a, b, c, d, weight) {
  Q[offset + 0] += a * a * weight;
  Q[offset + 1] += a * b * weight;
  Q[offset + 2] += a * c * weight;
  Q[offset + 3] += a * d * weight;
  Q[offset + 4] += b * b * weight;
  Q[offset + 5] += b * c * weight;
  Q[offset + 6] += b * d * weight;
  Q[offset + 7] += c * c * weight;
  Q[offset + 8] += c * d * weight;
  Q[offset + 9] += d * d * weight;
}

function evalQuadric(Q, offA, offB, x, y, z) {
  const q00 = Q[offA + 0] + Q[offB + 0];
  const q01 = Q[offA + 1] + Q[offB + 1];
  const q02 = Q[offA + 2] + Q[offB + 2];
  const q03 = Q[offA + 3] + Q[offB + 3];
  const q11 = Q[offA + 4] + Q[offB + 4];
  const q12 = Q[offA + 5] + Q[offB + 5];
  const q13 = Q[offA + 6] + Q[offB + 6];
  const q22 = Q[offA + 7] + Q[offB + 7];
  const q23 = Q[offA + 8] + Q[offB + 8];
  const q33 = Q[offA + 9] + Q[offB + 9];
  return (
    q00 * x * x +
    2 * q01 * x * y +
    2 * q02 * x * z +
    2 * q03 * x +
    q11 * y * y +
    2 * q12 * y * z +
    2 * q13 * y +
    q22 * z * z +
    2 * q23 * z +
    q33
  );
}

function computeFaceNormalAndArea(vx, vy, vz, a, b, c) {
  const abx = vx[b] - vx[a], aby = vy[b] - vy[a], abz = vz[b] - vz[a];
  const acx = vx[c] - vx[a], acy = vy[c] - vy[a], acz = vz[c] - vz[a];
  const nx = aby * acz - abz * acy;
  const ny = abz * acx - abx * acz;
  const nz = abx * acy - aby * acx;
  const len2 = Math.hypot(nx, ny, nz);
  if (len2 < 1e-12) return { nx: 0, ny: 1, nz: 0, area: 0 };
  return { nx: nx / len2, ny: ny / len2, nz: nz / len2, area: len2 * 0.5 };
}

function simplifyMeshWithUVs(positions, indices, uvs, targetFaces) {
  // 1. Weld spatial vertices
  const posKeyToVid = new Map();
  const vxList = [];
  const vyList = [];
  const vzList = [];
  const origToSpatial = new Int32Array(positions.length / 3);
  for (let i = 0; i < positions.length / 3; i++) {
    const x = positions[i * 3];
    const y = positions[i * 3 + 1];
    const z = positions[i * 3 + 2];
    const key = `${Math.round(x * 1e5)},${Math.round(y * 1e5)},${Math.round(z * 1e5)}`;
    let vid = posKeyToVid.get(key);
    if (vid === undefined) {
      vid = vxList.length;
      posKeyToVid.set(key, vid);
      vxList.push(x);
      vyList.push(y);
      vzList.push(z);
    }
    origToSpatial[i] = vid;
  }

  const V = vxList.length;
  const vx = new Float64Array(vxList);
  const vy = new Float64Array(vyList);
  const vz = new Float64Array(vzList);
  const vAlive = new Uint8Array(V).fill(1);
  const vStamp = new Int32Array(V);

  const rawF = indices.length / 3;
  const fVerts = [];
  const fUVs = [];
  const fAlive = [];
  const vFaces = Array.from({ length: V }, () => new Set());

  for (let f = 0; f < rawF; f++) {
    const i0 = indices[f * 3 + 0];
    const i1 = indices[f * 3 + 1];
    const i2 = indices[f * 3 + 2];
    const a = origToSpatial[i0];
    const b = origToSpatial[i1];
    const c = origToSpatial[i2];
    if (a === b || b === c || a === c) continue;
    const { area } = computeFaceNormalAndArea(vx, vy, vz, a, b, c);
    if (area <= 1e-14) continue;
    const fi = fAlive.length;
    fVerts.push(a, b, c);
    fUVs.push(uvs[i0 * 2], uvs[i0 * 2 + 1], uvs[i1 * 2], uvs[i1 * 2 + 1], uvs[i2 * 2], uvs[i2 * 2 + 1]);
    fAlive.push(1);
    vFaces[a].add(fi);
    vFaces[b].add(fi);
    vFaces[c].add(fi);
  }

  let activeFaces = fAlive.length;
  console.log(`Malha espacial soldada: ${V} vértices únicos, ${activeFaces} triângulos válidos`);

  // 2. Build Quadrics (plane + boundary preservation)
  const Q = new Float64Array(V * 10);
  const edgeFaceCount = new Map();
  const edgePairKey = (u, v) => (u < v ? `${u},${v}` : `${v},${u}`);

  for (let fi = 0; fi < fAlive.length; fi++) {
    const a = fVerts[fi * 3 + 0];
    const b = fVerts[fi * 3 + 1];
    const c = fVerts[fi * 3 + 2];
    const { nx, ny, nz, area } = computeFaceNormalAndArea(vx, vy, vz, a, b, c);
    const d = -(nx * vx[a] + ny * vy[a] + nz * vz[a]);
    const w = Math.max(area, 1e-9);
    addPlaneQuadric(Q, a * 10, nx, ny, nz, d, w);
    addPlaneQuadric(Q, b * 10, nx, ny, nz, d, w);
    addPlaneQuadric(Q, c * 10, nx, ny, nz, d, w);

    for (const [u, v] of [[a, b], [b, c], [c, a]]) {
      const k = edgePairKey(u, v);
      edgeFaceCount.set(k, (edgeFaceCount.get(k) || 0) + 1);
    }
  }

  // Boundary edges get a strong perpendicular quadric plane to preserve silhouettes & open edges
  const vBoundary = new Uint8Array(V);
  for (let fi = 0; fi < fAlive.length; fi++) {
    const a = fVerts[fi * 3 + 0];
    const b = fVerts[fi * 3 + 1];
    const c = fVerts[fi * 3 + 2];
    const { nx, ny, nz } = computeFaceNormalAndArea(vx, vy, vz, a, b, c);
    for (const [u, v] of [[a, b], [b, c], [c, a]]) {
      if (edgeFaceCount.get(edgePairKey(u, v)) === 1) {
        vBoundary[u] = 1;
        vBoundary[v] = 1;
        const ex = vx[v] - vx[u], ey = vy[v] - vy[u], ez = vz[v] - vz[u];
        const elen = Math.hypot(ex, ey, ez);
        if (elen > 1e-9) {
          // Cross product of edge and face normal gives perpendicular boundary plane normal
          const pnx = ey * nz - ez * ny;
          const pny = ez * nx - ex * nz;
          const pnz = ex * ny - ey * nx;
          const plen = Math.hypot(pnx, pny, pnz);
          if (plen > 1e-9) {
            const bnx = pnx / plen, bny = pny / plen, bnz = pnz / plen;
            const bd = -(bnx * vx[u] + bny * vy[u] + bnz * vz[u]);
            const bw = elen * elen * 10.0;
            addPlaneQuadric(Q, u * 10, bnx, bny, bnz, bd, bw);
            addPlaneQuadric(Q, v * 10, bnx, bny, bnz, bd, bw);
          }
        }
      }
    }
  }

  // Helper to evaluate half-edge collapse u -> v (u moves onto v)
  const evalEdge = (u, v) => {
    const edgeLen = Math.hypot(vx[v] - vx[u], vy[v] - vy[u], vz[v] - vz[u]);
    const qErr = Math.max(0, evalQuadric(Q, u * 10, v * 10, vx[v], vy[v], vz[v]));
    // Strongly prefer collapsing non-boundary into boundary, avoid boundary-to-non-boundary
    const boundaryPenalty = vBoundary[u] && !vBoundary[v] ? 1e6 : 0;
    // Slight length bias prevents spiky sliver triangles
    const cost = qErr + edgeLen * edgeLen * 1e-4 + boundaryPenalty;
    return cost;
  };

  const heap = new MinHeap();
  const seenEdges = new Set();
  for (let fi = 0; fi < fAlive.length; fi++) {
    const a = fVerts[fi * 3 + 0];
    const b = fVerts[fi * 3 + 1];
    const c = fVerts[fi * 3 + 2];
    for (const [u, v] of [[a, b], [b, a], [b, c], [c, b], [c, a], [a, c]]) {
      const ek = `${u}->${v}`;
      if (!seenEdges.has(ek)) {
        seenEdges.add(ek);
        heap.push({ u, v, su: 0, sv: 0, cost: evalEdge(u, v) });
      }
    }
  }

  let collapsedCount = 0;
  while (activeFaces > targetFaces && heap.size > 0) {
    const item = heap.pop();
    const { u, v, su, sv } = item;
    if (!vAlive[u] || !vAlive[v] || u === v) continue;
    if (vStamp[u] !== su || vStamp[v] !== sv) continue;

    // Check shared & surviving faces of u
    const shared = [];
    const uOnly = [];
    for (const fi of vFaces[u]) {
      if (!fAlive[fi]) continue;
      const a = fVerts[fi * 3 + 0];
      const b = fVerts[fi * 3 + 1];
      const c = fVerts[fi * 3 + 2];
      if (a === v || b === v || c === v) shared.push(fi);
      else uOnly.push(fi);
    }
    if (shared.length === 0) continue;

    // Topology link condition guard: prevent non-manifold pinch
    const uNbrs = new Set();
    for (const fi of vFaces[u]) {
      if (!fAlive[fi]) continue;
      for (let k = 0; k < 3; k++) {
        const w = fVerts[fi * 3 + k];
        if (w !== u) uNbrs.add(w);
      }
    }
    const vNbrs = new Set();
    for (const fi of vFaces[v]) {
      if (!fAlive[fi]) continue;
      for (let k = 0; k < 3; k++) {
        const w = fVerts[fi * 3 + k];
        if (w !== v) vNbrs.add(w);
      }
    }
    let commonNbrs = 0;
    for (const w of uNbrs) {
      if (vNbrs.has(w)) commonNbrs++;
    }
    if (commonNbrs !== shared.length && shared.length <= 2) continue;

    // Check normal flip & zero-area guard on uOnly faces if u moves to v
    let valid = true;
    for (const fi of uOnly) {
      const a = fVerts[fi * 3 + 0];
      const b = fVerts[fi * 3 + 1];
      const c = fVerts[fi * 3 + 2];
      const oldN = computeFaceNormalAndArea(vx, vy, vz, a, b, c);
      const na = a === u ? v : a;
      const nb = b === u ? v : b;
      const nc = c === u ? v : c;
      const newN = computeFaceNormalAndArea(vx, vy, vz, na, nb, nc);
      if (newN.area <= 1e-14) {
        valid = false;
        break;
      }
      const dot = oldN.nx * newN.nx + oldN.ny * newN.ny + oldN.nz * newN.nz;
      if (dot < 0.25) {
        valid = false;
        break;
      }
    }
    if (!valid) continue;

    // Gather chart UV mappings from shared faces: if a shared face has u_uv near u's uv in uOnly, remap to v_uv!
    const sharedUvPairs = [];
    for (const sfi of shared) {
      let suUv = null;
      let svUv = null;
      for (let k = 0; k < 3; k++) {
        const w = fVerts[sfi * 3 + k];
        if (w === u) suUv = [fUVs[sfi * 6 + k * 2], fUVs[sfi * 6 + k * 2 + 1]];
        if (w === v) svUv = [fUVs[sfi * 6 + k * 2], fUVs[sfi * 6 + k * 2 + 1]];
      }
      if (suUv && svUv) sharedUvPairs.push({ suUv, svUv });
    }

    // Perform collapse u -> v
    vAlive[u] = 0;
    vBoundary[v] = vBoundary[v] || vBoundary[u];
    for (let k = 0; k < 10; k++) Q[v * 10 + k] += Q[u * 10 + k];

    for (const sfi of shared) {
      fAlive[sfi] = 0;
      activeFaces--;
      for (let k = 0; k < 3; k++) {
        vFaces[fVerts[sfi * 3 + k]].delete(sfi);
      }
    }

    for (const fi of uOnly) {
      for (let k = 0; k < 3; k++) {
        if (fVerts[fi * 3 + k] === u) {
          fVerts[fi * 3 + k] = v;
          const oldU = fUVs[fi * 6 + k * 2];
          const oldV = fUVs[fi * 6 + k * 2 + 1];
          // Remap UV onto v along the same UV chart if present; otherwise preserve chart corner UV
          let bestPair = null;
          let bestDist = 0.02;
          for (const pair of sharedUvPairs) {
            const d = Math.hypot(pair.suUv[0] - oldU, pair.suUv[1] - oldV);
            if (d < bestDist) {
              bestDist = d;
              bestPair = pair;
            }
          }
          if (bestPair) {
            fUVs[fi * 6 + k * 2] = bestPair.svUv[0];
            fUVs[fi * 6 + k * 2 + 1] = bestPair.svUv[1];
          }
        }
      }
      vFaces[v].add(fi);
    }
    vFaces[u].clear();
    vStamp[v]++;
    collapsedCount++;

    // Push updated edges incident to v
    const nbrSet = new Set();
    for (const fi of vFaces[v]) {
      if (!fAlive[fi]) continue;
      for (let k = 0; k < 3; k++) {
        const w = fVerts[fi * 3 + k];
        if (w !== v && vAlive[w]) nbrSet.add(w);
      }
    }
    for (const w of nbrSet) {
      heap.push({ u: v, v: w, su: vStamp[v], sv: vStamp[w], cost: evalEdge(v, w) });
      heap.push({ u: w, v: v, su: vStamp[w], sv: vStamp[v], cost: evalEdge(w, v) });
    }
  }

  console.log(`Colapsos aplicados: ${collapsedCount}, triângulos finais: ${activeFaces}`);

  // 3. Compute crease-aware smooth normals (split normal if angle > 45 deg, else smooth)
  const finalFaces = [];
  const faceNormals = [];
  const faceAreas = [];
  const spatialFaceMap = new Map();

  for (let fi = 0; fi < fAlive.length; fi++) {
    if (!fAlive[fi]) continue;
    const a = fVerts[fi * 3 + 0];
    const b = fVerts[fi * 3 + 1];
    const c = fVerts[fi * 3 + 2];
    const { nx, ny, nz, area } = computeFaceNormalAndArea(vx, vy, vz, a, b, c);
    if (area <= 1e-14) continue;
    const idxOut = finalFaces.length;
    finalFaces.push(fi);
    faceNormals.push([nx, ny, nz]);
    faceAreas.push(area);
    for (const w of [a, b, c]) {
      let arr = spatialFaceMap.get(w);
      if (!arr) {
        arr = [];
        spatialFaceMap.set(w, arr);
      }
      arr.push(idxOut);
    }
  }

  // Deduplicate output vertices by (spatialId, quantized normal, quantized uv)
  const outVertKey = new Map();
  const outPositions = [];
  const outNormals = [];
  const outUVs = [];
  const outIndices = [];

  for (let outIdx = 0; outIdx < finalFaces.length; outIdx++) {
    const fi = finalFaces[outIdx];
    const fn = faceNormals[outIdx];
    for (let k = 0; k < 3; k++) {
      const sv = fVerts[fi * 3 + k];
      const uvU = fUVs[fi * 6 + k * 2];
      const uvV = fUVs[fi * 6 + k * 2 + 1];

      // Smooth normal across incident faces whose angle <= 45 deg (cos >= 0.707)
      let snx = 0, sny = 0, snz = 0;
      for (const adjIdx of spatialFaceMap.get(sv)) {
        const an = faceNormals[adjIdx];
        const dot = fn[0] * an[0] + fn[1] * an[1] + fn[2] * an[2];
        if (dot >= 0.65) {
          const w = faceAreas[adjIdx];
          snx += an[0] * w;
          sny += an[1] * w;
          snz += an[2] * w;
        }
      }
      const slen = Math.hypot(snx, sny, snz) || 1;
      snx /= slen;
      sny /= slen;
      snz /= slen;

      const vKey = `${sv}|${Math.round(snx * 1e3)},${Math.round(sny * 1e3)},${Math.round(snz * 1e3)}|${Math.round(uvU * 1e4)},${Math.round(uvV * 1e4)}`;
      let ov = outVertKey.get(vKey);
      if (ov === undefined) {
        ov = outPositions.length / 3;
        outVertKey.set(vKey, ov);
        outPositions.push(vx[sv], vy[sv], vz[sv]);
        outNormals.push(snx, sny, snz);
        outUVs.push(uvU, uvV);
      }
      outIndices.push(ov);
    }
  }

  return {
    positions: new Float32Array(outPositions),
    normals: new Float32Array(outNormals),
    uvs: new Float32Array(outUVs),
    indices: outPositions.length / 3 <= 65535 ? new Uint16Array(outIndices) : new Uint32Array(outIndices),
    vertexCount: outPositions.length / 3,
    faceCount: outIndices.length / 3,
  };
}

async function main() {
  const root = resolve(".");
  const targetPath = join(root, "apps/web/public/arco-entrada-casa-antiga.glb");
  const raw = await readFile(targetPath);
  const { json, bin } = readGLB(raw);

  const prim = json.meshes[0].primitives[0];
  const dracoExt = prim.extensions?.KHR_draco_mesh_compression;
  if (!dracoExt) {
    throw new Error("Modelo já não possui extensão Draco ou já foi processado.");
  }

  const dracoBV = json.bufferViews[dracoExt.bufferView];
  const dracoBuf = bin.subarray(dracoBV.byteOffset || 0, (dracoBV.byteOffset || 0) + dracoBV.byteLength);
  const decoded = await decodeDracoMesh(root, dracoBuf, dracoExt);
  console.log(`Original: ${decoded.numPoints} vértices, ${decoded.numFaces} triângulos, ${(raw.byteLength / 1024).toFixed(1)} KB`);

  // Target ~5200 triangles (~89% reduction from 49,110 triangles)
  const simplified = simplifyMeshWithUVs(decoded.positions, decoded.indices, decoded.uvs, 5200);
  console.log(`Simplificado: ${simplified.vertexCount} vértices, ${simplified.faceCount} triângulos`);

  // Preserve original WebP images intact
  const img0BV = json.bufferViews[json.images[0].bufferView];
  const img1BV = json.bufferViews[json.images[1].bufferView];
  const img0Buf = bin.subarray(img0BV.byteOffset || 0, (img0BV.byteOffset || 0) + img0BV.byteLength);
  const img1Buf = bin.subarray(img1BV.byteOffset || 0, (img1BV.byteOffset || 0) + img1BV.byteLength);

  // Compute min/max bounds for POSITION accessor (required by glTF 2.0 spec)
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (let i = 0; i < simplified.vertexCount; i++) {
    const x = simplified.positions[i * 3];
    const y = simplified.positions[i * 3 + 1];
    const z = simplified.positions[i * 3 + 2];
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (z < minZ) minZ = z;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
    if (z > maxZ) maxZ = z;
  }

  const posBuf = Buffer.from(simplified.positions.buffer, simplified.positions.byteOffset, simplified.positions.byteLength);
  const normBuf = Buffer.from(simplified.normals.buffer, simplified.normals.byteOffset, simplified.normals.byteLength);
  const uvBuf = Buffer.from(simplified.uvs.buffer, simplified.uvs.byteOffset, simplified.uvs.byteLength);
  const idxRawBuf = Buffer.from(simplified.indices.buffer, simplified.indices.byteOffset, simplified.indices.byteLength);

  const align4 = (n) => Math.ceil(n / 4) * 4;
  const chunks = [img0Buf, img1Buf, posBuf, normBuf, uvBuf, idxRawBuf];
  const offsets = [];
  let totalBinLen = 0;
  for (const c of chunks) {
    offsets.push(totalBinLen);
    totalBinLen += align4(c.length);
  }
  const newBin = Buffer.alloc(totalBinLen);
  chunks.forEach((c, i) => c.copy(newBin, offsets[i]));

  const isU16 = simplified.indices instanceof Uint16Array;
  const newJson = {
    asset: { version: "2.0", generator: "splatterhouse-arch-simplifier" },
    extensionsUsed: ["EXT_texture_webp"],
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ name: "geometry_0", mesh: 0 }],
    materials: json.materials,
    textures: json.textures,
    samplers: json.samplers || [{ magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 }],
    images: [
      { bufferView: 0, mimeType: json.images[0].mimeType, name: json.images[0].name || "albedo" },
      { bufferView: 1, mimeType: json.images[1].mimeType, name: json.images[1].name || "metallic_roughness" },
    ],
    buffers: [{ byteLength: totalBinLen }],
    bufferViews: [
      { buffer: 0, byteOffset: offsets[0], byteLength: img0Buf.length },
      { buffer: 0, byteOffset: offsets[1], byteLength: img1Buf.length },
      { buffer: 0, byteOffset: offsets[2], byteLength: posBuf.length, target: 34962 },
      { buffer: 0, byteOffset: offsets[3], byteLength: normBuf.length, target: 34962 },
      { buffer: 0, byteOffset: offsets[4], byteLength: uvBuf.length, target: 34962 },
      { buffer: 0, byteOffset: offsets[5], byteLength: idxRawBuf.length, target: 34963 },
    ],
    accessors: [
      {
        bufferView: 2,
        byteOffset: 0,
        componentType: 5126,
        count: simplified.vertexCount,
        type: "VEC3",
        min: [minX, minY, minZ],
        max: [maxX, maxY, maxZ],
      },
      {
        bufferView: 3,
        byteOffset: 0,
        componentType: 5126,
        count: simplified.vertexCount,
        type: "VEC3",
      },
      {
        bufferView: 4,
        byteOffset: 0,
        componentType: 5126,
        count: simplified.vertexCount,
        type: "VEC2",
      },
      {
        bufferView: 5,
        byteOffset: 0,
        componentType: isU16 ? 5123 : 5125,
        count: simplified.indices.length,
        type: "SCALAR",
      },
    ],
    meshes: [
      {
        name: "geometry_0",
        primitives: [
          {
            attributes: { POSITION: 0, NORMAL: 1, TEXCOORD_0: 2 },
            indices: 3,
            material: 0,
            mode: 4,
          },
        ],
      },
    ],
  };

  const outGlb = writeGLB(newJson, newBin);
  await writeFile(targetPath, outGlb);
  console.log(`Salvo ${targetPath}: ${(outGlb.byteLength / 1024).toFixed(1)} KB (BBox min=[${minX.toFixed(4)}, ${minY.toFixed(4)}, ${minZ.toFixed(4)}] max=[${maxX.toFixed(4)}, ${maxY.toFixed(4)}, ${maxZ.toFixed(4)}])`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
