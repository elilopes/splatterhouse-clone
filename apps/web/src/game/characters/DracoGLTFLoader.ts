import * as THREE from "three";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader.js";

const DRACO_DECODER_PATH = "/draco/";
const gltfCache = new Map<string, Promise<GLTF>>();
let dracoLoader: DRACOLoader | null = null;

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

function validateGLB(json: GLBJson, binaryLength: number, url: string): string[] {
  const fail = (step: string, message: string): never => { throw contextError(url, step, new Error(message)); };
  if (json.asset?.version !== "2.0") fail("validação glTF", "asset.version deve ser 2.0");
  if (!json.meshes?.length) fail("validação de malhas", "Nenhuma malha encontrada");
  if (!json.materials?.length) fail("validação de materiais", "Nenhum material encontrado");
  const warnings: string[] = [];
  for (const [i, b] of (json.buffers ?? []).entries()) {
    if (!Number.isFinite(b.byteLength) || (b.byteLength ?? 0) <= 0) fail("validação de buffers", `Buffer ${i} possui byteLength inválido`);
    if (!b.uri && (b.byteLength ?? 0) > binaryLength) fail("validação de buffers", `Buffer ${i} excede o chunk BIN (${binaryLength} bytes)`);
  }
  for (const [i, mesh] of json.meshes.entries()) {
    if (!mesh.primitives?.length) fail("validação de malhas", `Malha ${i} não possui primitives`);
    for (const [p, primitive] of mesh.primitives.entries()) {
      if (primitive.attributes?.POSITION === undefined) fail("validação de atributos", `Malha ${i}, primitive ${p}: POSITION ausente`);
      if (primitive.material !== undefined && !json.materials?.[primitive.material]) fail("validação de materiais", `Índice de material inválido na malha ${i}`);
      if (primitive.indices !== undefined && !json.accessors?.[primitive.indices]) fail("validação de índices", `Accessor de índices inválido na malha ${i}`);
    }
  }
  for (const [i, texture] of (json.textures ?? []).entries()) {
    if (texture.source !== undefined && !json.images?.[texture.source]) fail("validação de texturas", `Textura ${i} aponta para imagem inexistente`);
  }
  for (const [i, image] of (json.images ?? []).entries()) {
    if (!image.uri && image.bufferView === undefined) fail("validação de imagens", `Imagem ${i} não possui URI nem bufferView`);
  }
  for (const [i, skin] of (json.skins ?? []).entries()) {
    if (!skin.joints?.length) fail("validação de esqueleto", `Skin ${i} não possui joints`);
    if (skin.inverseBindMatrices !== undefined && !json.accessors?.[skin.inverseBindMatrices]) fail("validação de esqueleto", `Skin ${i} possui inverseBindMatrices inválido`);
  }
  for (const [i, animation] of (json.animations ?? []).entries()) {
    if (!animation.samplers?.length || !animation.channels?.length) fail("validação de animações", `Animação ${i} sem samplers ou channels`);
    for (const channel of animation.channels) {
      if (channel.sampler === undefined || !animation.samplers[channel.sampler]) fail("validação de animações", `Canal da animação ${i} aponta para sampler inexistente`);
      if (channel.target?.node !== undefined && !json.nodes?.[channel.target.node]) fail("validação de animações", `Canal da animação ${i} aponta para node inexistente`);
    }
  }
  if (!json.skins?.length) warnings.push("GLB não declara skins/esqueleto; confirmar se o rig é montado proceduralmente.");
  if (!json.animations?.length) warnings.push("GLB não contém clips de animação; movimentos deverão ser conduzidos proceduralmente.");
  return warnings;
}

async function verifyDecoderAssets(url: string): Promise<void> {
  const files = ["draco_wasm_wrapper.js", "draco_decoder.wasm", "draco_decoder.js"];
  const results = await Promise.all(files.map(async (file) => {
    const response = await fetch(`${DRACO_DECODER_PATH}${file}`, { method: "GET", cache: "no-cache" });
    if (!response.ok) throw new Error(`Decoder ausente em ${DRACO_DECODER_PATH}${file} (HTTP ${response.status})`);
    return file;
  }));
  if (results.length !== files.length) throw contextError(url, "verificação dos arquivos do decoder Draco", new Error("Nem todos os arquivos do decoder foram publicados"));
}

function getDracoLoader(): DRACOLoader {
  if (!dracoLoader) {
    dracoLoader = new DRACOLoader();
    dracoLoader.setDecoderPath(DRACO_DECODER_PATH);
    dracoLoader.preload();
  }
  return dracoLoader;
}

function validateParsedScene(gltf: GLTF, url: string): void {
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
      if (!skinned.skeleton?.bones?.length) throw contextError(url, "validação do esqueleto montado", new Error(`SkinnedMesh "${node.name}" sem bones`));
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

async function loadUncached(url: string): Promise<GLTF> {
  let buffer: ArrayBuffer;
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`HTTP ${response.status} ${response.statusText}`);
    buffer = await response.arrayBuffer();
  } catch (error) { throw contextError(url, "download do GLB", error); }

  let json: GLBJson;
  let binaryLength: number;
  try {
    const parsed = getGLBJson(buffer, url);
    json = parsed.json;
    binaryLength = parsed.binaryLength;
    const warnings = validateGLB(json, binaryLength, url);
    warnings.forEach((warning) => console.warn(`[DracoGLTFLoader] ${url}: ${warning}`));
  } catch (error) { throw error instanceof Error && error.message.includes(url) ? error : contextError(url, "pré-validação do GLB", error); }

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
    validateParsedScene(gltf, url);
    return gltf;
  } catch (error) { throw contextError(url, "decodificação Draco/parse GLTFLoader/montagem da cena", error); }
}

export function loadDracoGLTF(url: string): Promise<GLTF> {
  const existing = gltfCache.get(url);
  if (existing) return existing;
  const pending = loadUncached(url).catch((error) => {
    gltfCache.delete(url);
    throw error;
  });
  gltfCache.set(url, pending);
  return pending;
}
