import * as THREE from "three";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader.js";

const DRACO_DECODER_PATH = "/draco/";
const gltfCache = new Map<string, Promise<GLTF>>();
let dracoLoader: DRACOLoader | null = null;
let decoderAssetsPromise: Promise<void> | null = null;

type GLBJson = {
  asset?: { version?: string };
  extensionsUsed?: string[];
  extensionsRequired?: string[];
  buffers?: Array<{ byteLength?: number; uri?: string }>;
  bufferViews?: Array<{ buffer?: number; byteLength?: number; byteOffset?: number }>;
  accessors?: Array<{ bufferView?: number; count?: number; type?: string }>;
  meshes?: Array<{ primitives?: Array<{ attributes?: Record<string, number>; indices?: number; material?: number; extensions?: Record<string, unknown> }> }>;
  materials?: Array<Record<string, unknown>>;
  textures?: Array<{ source?: number; extensions?: Record<string, unknown> }>;
  images?: Array<{ uri?: string; bufferView?: number }>;
  skins?: Array<{ joints?: number[]; inverseBindMatrices?: number }>;
  animations?: Array<{ samplers?: Array<{ input?: number; output?: number }>; channels?: Array<{ sampler?: number; target?: { node?: number; path?: string } }> }>;
  nodes?: Array<Record<string, unknown>>;
};

function contextError(url: string, stage: string, error: unknown): Error {
  const original = error instanceof Error ? error.message : String(error);
  return new Error(`[DracoGLTFLoader] ${stage} falhou para "${url}". Erro original: ${original}`, { cause: error });
}

function normalizeLegacyGLB(buffer: ArrayBuffer, url: string): ArrayBuffer {
  const source = new Uint8Array(buffer);
  const isLegacyMonster11 = url.endsWith("/splatter-monstro11.glb");
  let normalized = source;
  let changed = false;

  if (isLegacyMonster11 && normalized[0] === 0x67 && normalized[1] === 0x4c &&
      normalized[2] === 0x54 && normalized[3] === 0x46) {
    normalized = source.slice();
    normalized[1] = 0x6c;
    changed = true;
    console.warn(`[DracoGLTFLoader] ${url}: corrigido em memória o byte 1 do magic GLB legado ("gLTF" → "glTF").`);
  }

  const view = new DataView(normalized.buffer, normalized.byteOffset, normalized.byteLength);
  if (normalized.byteLength < 20 || view.getUint32(0, true) !== 0x46546c67 || view.getUint32(4, true) !== 2) {
    return changed ? normalized.buffer as ArrayBuffer : buffer;
  }

  let offset = 12;
  let patchedJsonBytes: Uint8Array | null = null;
  let jsonChunkOffset = -1;
  let jsonChunkLength = 0;

  while (offset + 8 <= normalized.byteLength) {
    const length = view.getUint32(offset, true);
    const type = view.getUint32(offset + 4, true);
    offset += 8;
    if (offset + length > normalized.byteLength) {
      return changed ? normalized.buffer as ArrayBuffer : buffer;
    }
    if (type === 0x4e4f534a) {
      jsonChunkOffset = offset;
      jsonChunkLength = length;
      try {
        const jsonView = normalized.subarray(offset, offset + length);
        const json = JSON.parse(new TextDecoder().decode(jsonView).trim()) as GLBJson;
        const hasDraco = json.meshes?.some((mesh) =>
          mesh.primitives?.some((primitive) => Boolean(primitive.extensions?.KHR_draco_mesh_compression))
        );
        if (hasDraco) {
          let jsonChanged = false;
          json.extensionsUsed ??= [];
          json.extensionsRequired ??= [];
          if (!json.extensionsUsed.includes("KHR_draco_mesh_compression")) {
            json.extensionsUsed.push("KHR_draco_mesh_compression");
            jsonChanged = true;
          }
          if (!json.extensionsRequired.includes("KHR_draco_mesh_compression")) {
            json.extensionsRequired.push("KHR_draco_mesh_compression");
            jsonChanged = true;
          }
          if (jsonChanged) {
            changed = true;
            const encoded = new TextEncoder().encode(JSON.stringify(json));
            const paddedLength = Math.ceil(encoded.byteLength / 4) * 4;
            const padded = new Uint8Array(paddedLength);
            padded.fill(0x20);
            padded.set(encoded);
            patchedJsonBytes = padded;
          }
        }
      } catch {
        // Leave malformed JSON untouched
      }
      break;
    }
    offset += length;
  }

  if (!changed) return buffer;
  if (!patchedJsonBytes || jsonChunkOffset < 0) return normalized.buffer as ArrayBuffer;

  const chunks: Array<{ type: number; data: Uint8Array }> = [];
  offset = 12;
  while (offset + 8 <= normalized.byteLength) {
    const length = view.getUint32(offset, true);
    const type = view.getUint32(offset + 4, true);
    offset += 8;
    if (offset + length > normalized.byteLength) break;
    if (offset === jsonChunkOffset && length === jsonChunkLength && type === 0x4e4f534a) {
      chunks.push({ type, data: patchedJsonBytes });
    } else {
      chunks.push({ type, data: normalized.subarray(offset, offset + length) });
    }
    offset += length;
  }

  const totalLength = 12 + chunks.reduce((sum, chunk) => sum + 8 + chunk.data.byteLength, 0);
  const output = new Uint8Array(totalLength);
  const outputView = new DataView(output.buffer);
  outputView.setUint32(0, 0x46546c67, true);
  outputView.setUint32(4, 2, true);
  outputView.setUint32(8, totalLength, true);
  let cursor = 12;
  for (const chunk of chunks) {
    outputView.setUint32(cursor, chunk.data.byteLength, true);
    outputView.setUint32(cursor + 4, chunk.type, true);
    cursor += 8;
    output.set(chunk.data, cursor);
    cursor += chunk.data.byteLength;
  }
  console.info(`[DracoGLTFLoader] ${url}: normalização de compatibilidade GLB concluída.`);
  return output.buffer as ArrayBuffer;
}

function getGLBJson(buffer: ArrayBuffer, url: string): { json: GLBJson; binaryLength: number } {
  if (buffer.byteLength < 20) throw contextError(url, "validação do cabeçalho GLB", new Error("Arquivo menor que o cabeçalho mínimo"));
  const view = new DataView(buffer);
  if (view.getUint32(0, true) !== 0x46546c67) throw contextError(url, "validação do cabeçalho GLB", new Error("Magic GLB inválido"));
  if (view.getUint32(4, true) !== 2) throw contextError(url, "validação do cabeçalho GLB", new Error("Versão GLB diferente de 2"));
  if (view.getUint32(8, true) !== buffer.byteLength) throw contextError(url, "validação do cabeçalho GLB", new Error("Comprimento declarado não corresponde ao arquivo"));
  let offset = 12;
  let json: GLBJson | null = null;
  let binaryLength = 0;
  while (offset + 8 <= buffer.byteLength) {
    const length = view.getUint32(offset, true);
    const type = view.getUint32(offset + 4, true);
    offset += 8;
    if (offset + length > buffer.byteLength) throw contextError(url, "validação dos chunks GLB", new Error("Chunk ultrapassa o tamanho do arquivo"));
    if (type === 0x4e4f534a) {
      try {
        json = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, offset, length)).replace(/\\u0000+$/g, "").trim()) as GLBJson;
      } catch (error) { throw contextError(url, "leitura do JSON glTF", error); }
    } else if (type === 0x004e4942) binaryLength = length;
    offset += length;
  }
  if (!json) throw contextError(url, "validação do GLB", new Error("Chunk JSON ausente"));
  return { json, binaryLength };
}

function validateGLB(json: GLBJson, binaryLength: number, url: string, strictSkeleton = true): string[] {
  const fail = (step: string, message: string): never => { throw contextError(url, step, new Error(message)); };
  if (json.asset?.version !== "2.0") fail("validação glTF", "asset.version deve ser 2.0");
  if (!json.meshes?.length) fail("validação de malhas", "Nenhuma malha encontrada");
  if (!json.materials?.length) fail("validação de materiais", "Nenhum material encontrado");
  if (strictSkeleton && !json.skins?.length) fail("validação de esqueleto", "Os modelos Ultra exigem ao menos uma skin com joints.");
  const warnings: string[] = [];
  for (const [i, b] of (json.buffers ?? []).entries()) {
    if (!Number.isFinite(b.byteLength) || (b.byteLength ?? 0) <= 0) fail("validação de buffers", `Buffer ${i} possui byteLength inválido`);
    if (!b.uri && (b.byteLength ?? 0) > binaryLength) fail("validação de buffers", `Buffer ${i} excede o chunk BIN (${binaryLength} bytes)`);
  }
  for (const [i, view] of (json.bufferViews ?? []).entries()) {
    const buffer = json.buffers?.[view.buffer ?? 0];
    if (!buffer) fail("validação de bufferViews", `bufferView ${i} aponta para buffer inexistente`);
    if (!Number.isFinite(view.byteLength) || (view.byteLength ?? 0) <= 0) fail("validação de bufferViews", `bufferView ${i} possui byteLength inválido`);
    if ((view.byteOffset ?? 0) + (view.byteLength ?? 0) > (buffer?.byteLength ?? 0)) fail("validação de bufferViews", `bufferView ${i} ultrapassa o buffer declarado`);
  }
  for (const [i, accessor] of (json.accessors ?? []).entries()) {
    if (accessor.bufferView !== undefined && !json.bufferViews?.[accessor.bufferView]) fail("validação de accessors", `Accessor ${i} aponta para bufferView inexistente`);
    if (!Number.isFinite(accessor.count) || (accessor.count ?? 0) <= 0) fail("validação de accessors", `Accessor ${i} possui count inválido`);
  }
  for (const [i, mesh] of (json.meshes ?? []).entries()) {
    if (!mesh.primitives?.length) fail("validação de malhas", `Malha ${i} não possui primitives`);
    for (const [p, primitive] of (mesh.primitives ?? []).entries()) {
      if (primitive.attributes?.POSITION === undefined) fail("validação de atributos", `Malha ${i}, primitive ${p}: POSITION ausente`);
      if (primitive.material !== undefined && !json.materials?.[primitive.material]) fail("validação de materiais", `Índice de material inválido na malha ${i}`);
      if (primitive.indices !== undefined && !json.accessors?.[primitive.indices]) fail("validação de índices", `Accessor de índices inválido na malha ${i}`);
    }
  }
  for (const [i, texture] of (json.textures ?? []).entries()) {
    const textureExtensions = texture.extensions as { KHR_texture_basisu?: { source?: number }; EXT_texture_webp?: { source?: number } } | undefined;
    const source = texture.source ?? textureExtensions?.KHR_texture_basisu?.source ?? textureExtensions?.EXT_texture_webp?.source;
    if (source === undefined || !json.images?.[source]) fail("validação de texturas", `Textura ${i} aponta para imagem inexistente`);
  }
  for (const [i, image] of (json.images ?? []).entries()) {
    if (!image.uri && image.bufferView === undefined) fail("validação de imagens", `Imagem ${i} não possui URI nem bufferView`);
    if (image.bufferView !== undefined && !json.bufferViews?.[image.bufferView]) fail("validação de imagens", `Imagem ${i} aponta para bufferView inexistente`);
  }
  for (const [i, skin] of (json.skins ?? []).entries()) {
    if (!skin.joints?.length) fail("validação de esqueleto", `Skin ${i} não possui joints`);
    for (const joint of (skin.joints ?? [])) if (!json.nodes?.[joint]) fail("validação de esqueleto", `Skin ${i} aponta para node inexistente (${joint})`);
    if (skin.inverseBindMatrices !== undefined && !json.accessors?.[skin.inverseBindMatrices]) fail("validação de esqueleto", `Skin ${i} possui inverseBindMatrices inválido`);
  }
  for (const [i, animation] of (json.animations ?? []).entries()) {
    if (!animation.samplers?.length || !animation.channels?.length) fail("validação de animações", `Animação ${i} sem samplers ou channels`);
    for (const sampler of (animation.samplers ?? [])) {
      if (sampler.input === undefined || !json.accessors?.[sampler.input] || sampler.output === undefined || !json.accessors?.[sampler.output]) fail("validação de animações", `Animação ${i} possui sampler com accessor inexistente`);
    }
    for (const channel of (animation.channels ?? [])) {
      if (channel.sampler === undefined || !(animation.samplers ?? [])[channel.sampler]) fail("validação de animações", `Canal da animação ${i} aponta para sampler inexistente`);
      if (channel.target?.node === undefined || !json.nodes?.[channel.target.node]) fail("validação de animações", `Canal da animação ${i} aponta para node inexistente`);
      if (!["translation", "rotation", "scale", "weights"].includes(channel.target?.path ?? "")) fail("validação de animações", `Canal da animação ${i} possui target.path inválido`);
    }
  }
  if (!json.skins?.length) warnings.push("GLB não declara skins/esqueleto; confirmar se o rig é montado proceduralmente.");
  if (!json.animations?.length) warnings.push("GLB não contém clips de animação; movimentos deverão ser conduzidos proceduralmente.");
  return warnings;
}

async function verifyDecoderAssets(url: string): Promise<void> {
  if (!decoderAssetsPromise) {
    const files = ["draco_wasm_wrapper.js", "draco_decoder.wasm", "draco_decoder.js"];
    decoderAssetsPromise = Promise.all(files.map(async (file) => {
      const response = await fetch(`${DRACO_DECODER_PATH}${file}`, { method: "GET", cache: "no-cache" });
      if (!response.ok) throw new Error(`Decoder ausente em ${DRACO_DECODER_PATH}${file} (HTTP ${response.status})`);
      return file;
    })).then((results) => {
      if (results.length !== files.length) throw new Error("Nem todos os arquivos do decoder foram publicados");
    }).catch((error) => {
      decoderAssetsPromise = null;
      throw error;
    });
  }
  try { await decoderAssetsPromise; }
  catch (error) { throw contextError(url, "verificação/publicação dos arquivos do decoder Draco", error); }
}

function getDracoLoader(): DRACOLoader {
  if (!dracoLoader) {
    dracoLoader = new DRACOLoader();
    dracoLoader.setDecoderPath(DRACO_DECODER_PATH);
    dracoLoader.preload();
  }
  return dracoLoader;
}

function validateParsedScene(gltf: GLTF, url: string, strictSkeleton = true): void {
  let meshes = 0;
  let skinnedMeshes = 0;
  let materials = 0;
  let textures = 0;
  gltf.scene.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (!mesh.isMesh) return;
    meshes++;
    if ((mesh as THREE.SkinnedMesh).isSkinnedMesh) {
      const skinned = mesh as THREE.SkinnedMesh;
      if (strictSkeleton && !skinned.skeleton?.bones?.length) throw contextError(url, "validação do esqueleto montado", new Error(`SkinnedMesh "${node.name}" sem bones`));
      skinnedMeshes++;
    }
    const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const material of list) {
      if (!material) throw contextError(url, "validação de materiais montados", new Error(`Mesh "${node.name}" sem material`));
      materials++;
      for (const value of Object.values(material)) {
        if (value && typeof value === "object" && (value as THREE.Texture).isTexture) textures++;
      }
    }
  });
  if (!meshes || !materials) throw contextError(url, "validação da cena montada", new Error("Cena sem malhas ou materiais utilizáveis"));
  if (gltf.scene.children.length === 0) throw contextError(url, "montagem da cena", new Error("Cena glTF vazia"));
  if (gltf.animations.some((clip) => !clip.tracks.length)) throw contextError(url, "validação dos clips", new Error("Foi encontrado clip sem tracks"));
  console.info(`[DracoGLTFLoader] Validado ${url}: ${meshes} malhas, ${skinnedMeshes} skinned meshes, ${materials} materiais, ${textures} referências de textura e ${gltf.animations.length} animações.`);
}

async function loadUncached(url: string, strictSkeleton = true): Promise<GLTF> {
  let buffer: ArrayBuffer;
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`HTTP ${response.status} ${response.statusText}`);
    const contentType = response.headers.get("content-type") ?? "";
    if (contentType.includes("text/html")) {
      throw new Error(`Arquivo GLB não encontrado no servidor (${url})`);
    }
    buffer = normalizeLegacyGLB(await response.arrayBuffer(), url);
  } catch (error) { throw contextError(url, "download do GLB", error); }

  let json: GLBJson;
  let binaryLength: number;
  try {
    const parsed = getGLBJson(buffer, url);
    json = parsed.json;
    binaryLength = parsed.binaryLength;
    const warnings = validateGLB(json, binaryLength, url, strictSkeleton);
    warnings.forEach((warning) => console.warn(`[DracoGLTFLoader] ${url}: ${warning}`));
  } catch (error) { throw error instanceof Error && error.message.includes(url) ? error : contextError(url, "pré-validação do GLB", error); }

  const hasDracoPrimitives = Boolean(json.meshes?.some((mesh) => mesh.primitives?.some((primitive) => Boolean(primitive.extensions?.KHR_draco_mesh_compression))));
  if (hasDracoPrimitives && !json.extensionsUsed?.includes("KHR_draco_mesh_compression")) {
    throw contextError(url, "validação da extensão Draco", new Error("Primitive usa KHR_draco_mesh_compression sem declarar extensionsUsed"));
  }
  const usesDraco = Boolean(json.extensionsUsed?.includes("KHR_draco_mesh_compression") ||
    json.meshes?.some((mesh) => mesh.primitives?.some((primitive) => Boolean(primitive.extensions?.KHR_draco_mesh_compression))));
  if (usesDraco) {
    try { await verifyDecoderAssets(url); }
    catch (error) { throw contextError(url, "verificação/publicação do decoder Draco", error); }
  }

  try {
    const loader = new GLTFLoader();
    loader.setDRACOLoader(getDracoLoader());
    const basePath = new URL(".", new URL(url, window.location.href)).href;
    const gltf = await loader.parseAsync(buffer, basePath);
    validateParsedScene(gltf, url, strictSkeleton);
    return gltf;
  } catch (error) { throw contextError(url, "decodificação Draco/parse GLTFLoader/montagem da cena", error); }
}

const compiledByRenderer = new WeakMap<object, WeakSet<THREE.Object3D>>();

export async function precompileGLTFShaders(
  object: THREE.Object3D | null | undefined,
  renderer: unknown,
  camera: THREE.Camera | null | undefined,
  targetScene?: THREE.Scene | null
): Promise<void> {
  if (!object || !renderer || !camera || typeof renderer !== "object") return;
  let compiledSet = compiledByRenderer.get(renderer);
  if (!compiledSet) {
    compiledSet = new WeakSet<THREE.Object3D>();
    compiledByRenderer.set(renderer, compiledSet);
  }
  if (compiledSet.has(object)) return;
  compiledSet.add(object);

  const rendererLike = renderer as {
    compileAsync?: (
      obj: THREE.Object3D,
      cam: THREE.Camera,
      scene?: THREE.Scene | null
    ) => Promise<unknown>;
    compile?: (
      obj: THREE.Object3D,
      cam: THREE.Camera,
      scene?: THREE.Scene | null
    ) => unknown;
  };

  try {
    if (typeof rendererLike.compileAsync === "function") {
      await rendererLike.compileAsync(object, camera, targetScene ?? undefined);
    } else if (typeof rendererLike.compile === "function") {
      rendererLike.compile(object, camera, targetScene ?? undefined);
    }
  } catch (err) {
    compiledSet.delete(object);
    console.warn("[DracoGLTFLoader] Falha não fatal na pré-compilação de shaders do GLB:", err);
  }
}

export function loadDracoGLTF(url: string, strictSkeleton = true): Promise<GLTF> {
  const cacheKey = `${url}_${strictSkeleton}`;
  const existing = gltfCache.get(cacheKey);
  if (existing) return existing;
  const pending = loadUncached(url, strictSkeleton).catch((error) => {
    gltfCache.delete(cacheKey);
    throw error;
  });
  gltfCache.set(cacheKey, pending);
  return pending;
}
