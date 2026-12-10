import * as THREE from "three";
import { MeshStandardNodeMaterial } from "three/webgpu";
import { attribute, color, float, mix, normalMap as normalMapNode, texture, uniform, uv, vec2 } from "three/tsl";
import type { ProceduralPBRMaps } from "./proceduralSurfaceMaps";

export type WebGPUSurfaceMaterialOptions = {
  baseColorHex: string;
  maps: ProceduralPBRMaps;
  albedoMap?: THREE.Texture;
  normalScale?: number;
  aoIntensity?: number;
  roughnessMultiplier?: number;
  metalness?: number;
  useSecondaryUVForAO?: boolean;
  vertexColors?: boolean;
};

/**
 * Cria um MeshStandardNodeMaterial configurado em TSL para WebGPURenderer,
 * conectando normalMap, aoMap e roughnessMap sem usar bumpMap.
 */
export function createWebGPUSurfaceNodeMaterial(
  options: WebGPUSurfaceMaterialOptions
): MeshStandardNodeMaterial {
  const {
    baseColorHex,
    maps,
    albedoMap,
    normalScale = 0.9,
    aoIntensity = 1.15,
    roughnessMultiplier = 1.0,
    metalness = 0.0,
    useSecondaryUVForAO = true,
    vertexColors = true,
  } = options;

  const material = new MeshStandardNodeMaterial();
  const baseColor = color(baseColorHex);
  const primaryUV = uv();
  const aoUV = useSecondaryUVForAO ? attribute("uv2", "vec2") : primaryUV;
  const shine = uniform(0);

  const baseAlbedo = albedoMap
    ? texture(albedoMap, primaryUV).mul(baseColor)
    : baseColor;
  material.colorNode = mix(baseAlbedo, color("#e8f0fa"), shine.mul(0.9));

  material.normalNode = normalMapNode(
    texture(maps.normalMap, primaryUV),
    vec2(normalScale, normalScale)
  );

  material.aoNode = texture(maps.aoMap, aoUV).r.mul(float(aoIntensity));
  const baseRough = texture(maps.roughnessMap, primaryUV).r.mul(
    float(roughnessMultiplier)
  );
  material.roughnessNode = mix(baseRough, float(0.11), shine);
  material.metalnessNode = mix(float(metalness), float(0.98), shine);
  material.emissiveNode = color("#9ab4d8").mul(shine.mul(0.45));
  material.userData.metallicShineUniform = shine;

  material.metalness = metalness;
  material.vertexColors = vertexColors;
  material.needsUpdate = true;

  return material;
}
