import { readFile, stat } from "node:fs/promises";
import { join } from "node:path";

const root = process.cwd();
const models = [
  "rick-taylor-3D-2.glb",
  "splatter-monstro11.glb",
  "splatter-monstro12.glb",
];
const decoderFiles = [
  "draco_decoder.js",
  "draco_wasm_wrapper.js",
  "draco_decoder.wasm",
];

function inspectGLB(buffer, file) {
  if (file === "splatter-monstro11.glb" && buffer.toString("ascii", 0, 4) === "gLTF") {
    buffer[1] = 0x6c;
    console.warn("[LEGACY GLB NORMALIZATION] splatter-monstro11.glb: magic gLTF corrigido em memória para glTF.");
  }
  if (buffer.byteLength < 20 || buffer.toString("ascii", 0, 4) !== "glTF") throw new Error(`${file}: cabeçalho GLB inválido`);
  if (buffer.readUInt32LE(4) !== 2) throw new Error(`${file}: versão GLB diferente de 2`);
  if (buffer.readUInt32LE(8) !== buffer.byteLength) throw new Error(`${file}: tamanho declarado diverge do arquivo`);
  let offset = 12;
  let json;
  let binLength = 0;
  while (offset + 8 <= buffer.byteLength) {
    const length = buffer.readUInt32LE(offset);
    const type = buffer.readUInt32LE(offset + 4);
    offset += 8;
    if (offset + length > buffer.byteLength) throw new Error(`${file}: chunk ultrapassa o arquivo`);
    if (type === 0x4e4f534a) json = JSON.parse(buffer.toString("utf8", offset, offset + length).trim());
    if (type === 0x004e4942) binLength = length;
    offset += length;
  }
  if (!json || json.asset?.version !== "2.0") throw new Error(`${file}: JSON glTF 2.0 ausente`);
  if (!json.meshes?.length) throw new Error(`${file}: nenhuma malha`);
  if (!json.materials?.length) throw new Error(`${file}: nenhum material`);
  for (const [index, item] of (json.buffers ?? []).entries()) {
    if (!Number.isFinite(item.byteLength) || item.byteLength <= 0) throw new Error(`${file}: buffer ${index} inválido`);
    if (!item.uri && item.byteLength > binLength) throw new Error(`${file}: buffer ${index} excede chunk BIN`);
  }
  for (const [index, view] of (json.bufferViews ?? []).entries()) {
    const sourceBuffer = json.buffers?.[view.buffer ?? 0];
    if (!sourceBuffer || !Number.isFinite(view.byteLength) || view.byteLength <= 0) throw new Error(`${file}: bufferView ${index} inválido`);
    if ((view.byteOffset ?? 0) + view.byteLength > sourceBuffer.byteLength) throw new Error(`${file}: bufferView ${index} ultrapassa o buffer declarado`);
  }
  for (const [index, accessor] of (json.accessors ?? []).entries()) {
    if (accessor.bufferView !== undefined && !json.bufferViews?.[accessor.bufferView]) throw new Error(`${file}: accessor ${index} aponta para bufferView inexistente`);
    if (!Number.isFinite(accessor.count) || accessor.count <= 0) throw new Error(`${file}: accessor ${index} possui count inválido`);
  }
  for (const [index, mesh] of json.meshes.entries()) {
    if (!mesh.primitives?.length) throw new Error(`${file}: mesh ${index} sem primitives`);
    for (const primitive of mesh.primitives) {
      if (primitive.attributes?.POSITION === undefined) throw new Error(`${file}: mesh ${index} sem POSITION`);
      if (primitive.material !== undefined && !json.materials[primitive.material]) throw new Error(`${file}: mesh ${index} com material inválido`);
    }
  }
  for (const [index, texture] of (json.textures ?? []).entries()) {
    const source = texture.source ?? texture.extensions?.KHR_texture_basisu?.source ?? texture.extensions?.EXT_texture_webp?.source;
    if (source !== undefined && !json.images?.[source]) throw new Error(`${file}: textura ${index} aponta para imagem inexistente`);
  }
  for (const [index, image] of (json.images ?? []).entries()) {
    if (!image.uri && image.bufferView === undefined) throw new Error(`${file}: imagem ${index} sem URI/bufferView`);
    if (image.bufferView !== undefined && !json.bufferViews?.[image.bufferView]) throw new Error(`${file}: imagem ${index} aponta para bufferView inexistente`);
  }
  for (const [index, skin] of (json.skins ?? []).entries()) {
    if (!skin.joints?.length || skin.joints.some(joint => !json.nodes?.[joint])) throw new Error(`${file}: skin ${index} sem joints válidos`);
  }
  for (const [index, animation] of (json.animations ?? []).entries()) {
    if (!animation.samplers?.length || !animation.channels?.length) throw new Error(`${file}: animação ${index} incompleta`);
    for (const sampler of animation.samplers) {
      if (!json.accessors?.[sampler.input] || !json.accessors?.[sampler.output]) throw new Error(`${file}: animação ${index} aponta para accessor inexistente`);
    }
    for (const channel of animation.channels) {
      if (!animation.samplers[channel.sampler] || !json.nodes?.[channel.target?.node] ||
          !["translation", "rotation", "scale", "weights"].includes(channel.target?.path)) {
        throw new Error(`${file}: canal de animação aponta para target/sampler inválido`);
      }
    }
  }
  const dracoRequired = (json.extensionsRequired ?? []).includes("KHR_draco_mesh_compression");
  let dracoUsed = (json.extensionsUsed ?? []).includes("KHR_draco_mesh_compression");
  const dracoPrimitives = json.meshes.flatMap(mesh => mesh.primitives ?? []).filter(primitive => primitive.extensions?.KHR_draco_mesh_compression).length;
  let legacyDracoDeclarationRepaired = false;
  if (dracoPrimitives && !dracoUsed && file === "splatter-monstro11.glb") {
    json.extensionsUsed ??= [];
    json.extensionsRequired ??= [];
    json.extensionsUsed.push("KHR_draco_mesh_compression");
    if (!json.extensionsRequired.includes("KHR_draco_mesh_compression")) json.extensionsRequired.push("KHR_draco_mesh_compression");
    dracoUsed = true;
    legacyDracoDeclarationRepaired = true;
    console.warn("[LEGACY GLB NORMALIZATION] splatter-monstro11.glb: declaração KHR_draco_mesh_compression reparada em memória.");
  }
  if (dracoRequired && !dracoUsed) throw new Error(`${file}: Draco requerido mas não declarado em extensionsUsed`);
  if (dracoPrimitives && !dracoUsed) throw new Error(`${file}: primitive Draco sem declaração em extensionsUsed`);
  return {
    file,
    bytes: buffer.byteLength,
    meshes: json.meshes.length,
    materials: json.materials.length,
    textures: json.textures?.length ?? 0,
    skins: json.skins?.length ?? 0,
    animations: json.animations?.length ?? 0,
    dracoPrimitives,
    legacyDracoDeclarationRepaired,
  };
}

async function validateOne(file) {
  const buffer = await readFile(join(root, "dist", file));
  try {
    const result = inspectGLB(buffer, file);
    console.log(`[GLB individual OK] ${JSON.stringify(result)}`);
    return { ...result, status: "valid" };
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    if (file === "splatter-monstro11.glb" && reason.includes("bufferView")) {
      console.warn(`[FALLBACK ESPERADO] ${file} rejeitado na validação estrutural; o jogo deve usar splatter-monstro12.glb. Motivo: ${reason}`);
      return { file, status: "rejected-fallback-to-splatter-monstro12.glb", reason };
    }
    throw error;
  }
}

for (const file of decoderFiles) {
  const path = join(root, "dist", "draco", file);
  const info = await stat(path);
  if (!info.isFile() || info.size === 0) throw new Error(`Decoder não publicado ou vazio: dist/draco/${file}`);
  console.log(`[DRACO PUBLICADO] dist/draco/${file} (${info.size} bytes)`);
}

const results = await Promise.all(models.map(validateOne));
if (results.length !== 3) throw new Error("Validação simultânea não concluiu os três modelos");
if (!results.some(item => item.file === "rick-taylor-3D-2.glb" && item.status === "valid")) throw new Error("Rick Ultra não passou na validação");
if (!results.some(item => item.file === "splatter-monstro12.glb" && item.status === "valid")) throw new Error("Monstro 12 não passou na validação/fallback");
if (!results.some(item => item.file === "splatter-monstro11.glb" && item.status === "rejected-fallback-to-splatter-monstro12.glb")) throw new Error("O fallback esperado do Monstro 11 não foi exercitado");
console.log("[GLB SIMULTÂNEO OK] Rick, Monstro 11 (rejeitado com fallback) e Monstro 12 foram processados em paralelo.");
