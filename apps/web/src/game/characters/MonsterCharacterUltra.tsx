import { useEffect, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { loadDracoGLTF } from "./DracoGLTFLoader";
import * as SkeletonUtils from "three/examples/jsm/utils/SkeletonUtils.js";
import MonsterProceduralCharacter, {
  type ProceduralMonsterKind,
} from "./MonsterProceduralCharacter";

const MONSTER_GLB_URL = "/splatter-monstro12.glb";

function loadGltfWithDraco(url: string): Promise<GLTF> {
  return loadDracoGLTF(url).then((gltf) => {
    const found = new Set<string>();
    let hasSkinnedMesh = false;
    gltf.scene.traverse((node) => {
      if (node.name) found.add(node.name);
      const mesh = node as THREE.SkinnedMesh;
      if (mesh.isSkinnedMesh && mesh.skeleton?.bones?.length) hasSkinnedMesh = true;
    });
    const requiredBones = ["Hips", "Spine", "Head", "LeftUpLeg", "RightUpLeg"];
    const missingBones = requiredBones.filter((name) => !found.has(name));
    if (!hasSkinnedMesh || missingBones.length) {
      throw new Error(`[MonsterCharacterUltra] Validação do rig falhou para ${url}. SkinnedMesh válido: ${hasSkinnedMesh}. Ossos ausentes: ${missingBones.join(", ") || "nenhum"}.`);
    }
    return gltf;
  });
}

function loadMonsterUltraGltf(): Promise<GLTF> {
  return loadGltfWithDraco(MONSTER_GLB_URL);
}

const MONSTER_BONE_NAMES = [
  "Hips",
  "Spine",
  "Spine1",
  "Spine2",
  "Neck",
  "Head",
  "LeftUpLeg",
  "LeftLeg",
  "LeftFoot",
  "LeftToeBase",
  "RightUpLeg",
  "RightLeg",
  "RightFoot",
  "RightToeBase",
] as const;

type MonsterBoneName = (typeof MONSTER_BONE_NAMES)[number];

type MaterialBackup = {
  mat: THREE.MeshStandardMaterial;
  baseColor: THREE.Color;
  baseEmissive: THREE.Color;
  baseEmissiveIntensity: number;
};

type TentacleJoint = {
  bone: THREE.Bone;
  restQuaternion: THREE.Quaternion;
  bendAxis: THREE.Vector3;
  tipWeight: number;
};

type TentacleChain = {
  joints: TentacleJoint[];
};

const TENTACLE_NAME_PATTERN = /(tentacle|tentaculo|tentáculo|tendril|appendage)/i;
const LIMB_NAME_PATTERN = /(arm|hand|finger|leg|foot|toe|shoulder|clavicle|wrist|elbow)/i;
const BODY_BONE_PATTERN = /^(hips?|pelvis|spine\d*|neck|head|root|armature)$/i;

function discoverTentacleChains(root: THREE.Object3D): TentacleChain[] {
  const allBones: THREE.Bone[] = [];
  root.traverse((node) => {
    if ((node as THREE.Bone).isBone) allBones.push(node as THREE.Bone);
  });

  const isBone = (node: THREE.Object3D): node is THREE.Bone =>
    (node as THREE.Bone).isBone === true;
  const leafBones = allBones.filter(
    (bone) => !bone.children.some((child) => isBone(child))
  );
  const candidates: { chain: THREE.Bone[]; explicit: boolean }[] = [];

  for (const leaf of leafBones) {
    const chain: THREE.Bone[] = [];
    let current: THREE.Bone | null = leaf;

    while (current && !BODY_BONE_PATTERN.test(current.name) && !LIMB_NAME_PATTERN.test(current.name)) {
      chain.unshift(current);
      const parentNode: THREE.Object3D | null = current.parent;
      if (!parentNode || !isBone(parentNode)) break;
      const boneChildren = parentNode.children.filter((child) => isBone(child));
      if (boneChildren.length !== 1) break;
      current = parentNode as THREE.Bone;
    }

    if (chain.length < 3) continue;
    const explicit = chain.some((bone) => TENTACLE_NAME_PATTERN.test(bone.name));
    candidates.push({ chain, explicit });
  }

  const hasExplicitTentacles = candidates.some((candidate) => candidate.explicit);
  const eligible = candidates
    .filter((candidate) => hasExplicitTentacles ? candidate.explicit : candidate.chain.length >= 4)
    .sort((a, b) => b.chain.length - a.chain.length);

  const seenLeaves = new Set<string>();
  const forwardWorld = new THREE.Vector3(0, 0, 1);
  const chains: TentacleChain[] = [];

  for (const candidate of eligible) {
    const leaf = candidate.chain[candidate.chain.length - 1];
    if (seenLeaves.has(leaf.uuid)) continue;
    seenLeaves.add(leaf.uuid);

    const joints: TentacleJoint[] = [];
    candidate.chain.forEach((bone, index) => {
      const nextBone = candidate.chain[index + 1];
      const segmentDirection = nextBone
        ? nextBone.position.clone().normalize()
        : new THREE.Vector3(0, 1, 0);
      const worldQuaternion = bone.getWorldQuaternion(new THREE.Quaternion());
      const forwardLocal = forwardWorld.clone().applyQuaternion(worldQuaternion.invert());
      const bendAxis = new THREE.Vector3().crossVectors(segmentDirection, forwardLocal).normalize();
      if (bendAxis.lengthSq() < 0.0001) bendAxis.set(1, 0, 0);

      joints.push({
        bone,
        restQuaternion: bone.quaternion.clone(),
        bendAxis,
        tipWeight: (index + 1) / candidate.chain.length,
      });
    });
    chains.push({ joints });
    if (chains.length >= 8) break;
  }

  return chains;
}

function smoothPulse(value: number, start: number, peak: number, end: number): number {
  const riseT = THREE.MathUtils.clamp((value - start) / Math.max(0.0001, peak - start), 0, 1);
  const fallT = THREE.MathUtils.clamp((value - peak) / Math.max(0.0001, end - peak), 0, 1);
  const rise = riseT * riseT * (3 - 2 * riseT);
  const fall = 1 - fallT * fallT * (3 - 2 * fallT);
  return rise * fall;
}

type Props = {
  kind?: string;
  headless?: boolean;
  missingArm?: boolean;
  missingLeg?: boolean;
  brokenHead?: boolean;
  pinned?: boolean;
  dissolve?: number;
  animation?: number;
  moving?: boolean;
  fallen?: boolean;
  attackPulse?: number;
  onReady?: () => void;
};

const _tmpEuler = new THREE.Euler(0, 0, 0, "XYZ");
const _tmpQuat = new THREE.Quaternion();
const _box = new THREE.Box3();
const _boxSize = new THREE.Vector3();

function toProceduralKind(kind: string): ProceduralMonsterKind {
  if (kind === "brute" || kind === "spitter" || kind === "crawler") return kind;
  return "crawler";
}

export default function MonsterCharacterUltra({
  kind = "crawler",
  headless = false,
  missingArm = false,
  missingLeg = false,
  brokenHead = false,
  pinned = false,
  dissolve = 0,
  animation = 0,
  moving = false,
  fallen = false,
  attackPulse = 0,
  onReady,
}: Props) {
  const groupRef = useRef<THREE.Group>(null);
  const onReadyRef = useRef(onReady);
  onReadyRef.current = onReady;

  const [loadFailed, setLoadFailed] = useState(false);

  const rigRef = useRef<{
    scene: THREE.Object3D;
    bones: Partial<Record<MonsterBoneName, THREE.Object3D>>;
    boneRest: Partial<Record<MonsterBoneName, { pos: THREE.Vector3; quat: THREE.Quaternion }>>;
    materials: MaterialBackup[];
    tentacleChains: TentacleChain[];
    headObj: THREE.Object3D | null;
    facesPlusX: boolean;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    let mountedMaterials: MaterialBackup[] = [];

    loadMonsterUltraGltf()
      .then((gltf) => {
        if (cancelled) return;
        try {
          const clonedScene = SkeletonUtils.clone(gltf.scene);
          clonedScene.updateMatrixWorld(true);

          const bones: Partial<Record<MonsterBoneName, THREE.Object3D>> = {};
          const boneRest: Partial<Record<MonsterBoneName, { pos: THREE.Vector3; quat: THREE.Quaternion }>> = {};
          let headObj: THREE.Object3D | null = null;
          const boneNameSet = new Set<string>(MONSTER_BONE_NAMES);

          clonedScene.traverse((child) => {
            if ((child as THREE.Mesh).isMesh) {
              const m = child as THREE.Mesh;
              m.castShadow = true;
              m.receiveShadow = true;
              m.frustumCulled = false;
            }
            if (boneNameSet.has(child.name)) {
              const bName = child.name as MonsterBoneName;
              bones[bName] = child;
              boneRest[bName] = {
                pos: child.position.clone(),
                quat: child.quaternion.clone(),
              };
              if (bName === "Head") headObj = child;
            }
          });

          // Detect rig orientation: splatter-monstro12.glb separates hips along Z and faces +X;
          // rotate by -PI/2 around Y so +X forward maps to +Z (GameView's enemy forward axis).
          const lHip = bones["LeftUpLeg"];
          const rHip = bones["RightUpLeg"];
          const facesPlusX =
            Boolean(lHip && rHip) &&
            Math.abs(lHip!.position.z - rHip!.position.z) >
              Math.abs(lHip!.position.x - rHip!.position.x);

          if (facesPlusX) {
            clonedScene.rotation.y = -Math.PI / 2;
          }
          clonedScene.updateMatrixWorld(true);
          const tentacleChains = discoverTentacleChains(clonedScene);

          _box.setFromObject(clonedScene);
          _box.getSize(_boxSize);
          const rawHeight = _boxSize.y > 0.05 ? _boxSize.y : 2.0;
          const targetHeight =
            kind === "brute" ? 2.85 : kind === "crawler" ? 1.65 : 2.35;
          const scale = targetHeight / rawHeight;
          clonedScene.scale.setScalar(scale);
          clonedScene.position.y = -_box.min.y * scale;

          const materials: MaterialBackup[] = [];
          const clonedMatMap = new Map<THREE.Material, THREE.Material>();

          clonedScene.traverse((child) => {
            if (!(child as THREE.Mesh).isMesh || !(child as THREE.Mesh).material) return;
            const mesh = child as THREE.Mesh;

            const prepareMat = (src: THREE.Material) => {
              const existing = clonedMatMap.get(src);
              if (existing) return existing;
              const cloneMat = src.clone();
              clonedMatMap.set(src, cloneMat);

              if (cloneMat instanceof THREE.MeshStandardMaterial) {
                cloneMat.roughness = Math.max(cloneMat.roughness, 0.72);
                cloneMat.metalness = Math.min(cloneMat.metalness, 0.18);
                if (cloneMat.map) {
                  // Preserve original WebP albedo textures with a subtle kind tint
                  if (kind === "brute") {
                    cloneMat.color.set("#f0dfd4");
                  } else if (kind === "spitter") {
                    cloneMat.color.set("#f7e8df");
                  } else {
                    cloneMat.color.set("#ffffff");
                  }
                } else if (kind === "brute") {
                  cloneMat.color.set("#7d6048");
                } else if (kind === "spitter") {
                  cloneMat.color.set("#a05c43");
                } else {
                  cloneMat.color.set("#873b36");
                }
                materials.push({
                  mat: cloneMat,
                  baseColor: cloneMat.color.clone(),
                  baseEmissive: cloneMat.emissive.clone(),
                  baseEmissiveIntensity: cloneMat.emissiveIntensity,
                });
              }
              return cloneMat;
            };

            if (Array.isArray(mesh.material)) {
              mesh.material = mesh.material.map(prepareMat);
            } else {
              mesh.material = prepareMat(mesh.material);
            }
          });

          mountedMaterials = materials;

          if (groupRef.current) {
            groupRef.current.clear();
            groupRef.current.add(clonedScene);
          }

          rigRef.current = {
            scene: clonedScene,
            bones,
            boneRest,
            materials,
            tentacleChains,
            headObj,
            facesPlusX,
          };

          setLoadFailed(false);
          onReadyRef.current?.();
        } catch (parseErr) {
          console.warn(`[MonsterCharacterUltra] Falha na montagem do rig para ${MONSTER_GLB_URL}; usando fallback procedural. Etapa: montagem do rig. Erro original:`, parseErr);
          if (cancelled) return;
          setLoadFailed(true);
          onReadyRef.current?.();
        }
      })
      .catch((err) => {
        console.warn(`[MonsterCharacterUltra] Falha ao carregar modelo Ultra para ${MONSTER_GLB_URL}; usando fallback procedural. Etapa: carregamento/decodificação. Erro original:`, err);
        if (cancelled) return;
        setLoadFailed(true);
        onReadyRef.current?.();
      });

    return () => {
      cancelled = true;
      rigRef.current = null;
      if (groupRef.current) {
        groupRef.current.clear();
      }
      for (const mb of mountedMaterials) {
        mb.mat.dispose();
      }
    };
  }, [kind]);

  useFrame((state) => {
    const rig = rigRef.current;
    if (!rig) return;

    const { bones, boneRest, materials, tentacleChains, headObj, facesPlusX } = rig;
    const t = state.clock.elapsedTime * 5.2 + animation;

    // Procedural tentacle cycle: a controlled forward reach followed by a fast traveling whip.
    const tentacleTime = animation * 0.22;
    const extendPhase = THREE.MathUtils.euclideanModulo(tentacleTime + 1.4, 7.2) / 7.2;
    const whipPhase = THREE.MathUtils.euclideanModulo(tentacleTime + 3.1, 8.1) / 8.1;
    const extendPulse = smoothPulse(extendPhase, 0.05, 0.17, 0.43);
    const whipPulse = smoothPulse(whipPhase, 0.12, 0.17, 0.25);

    for (let chainIndex = 0; chainIndex < tentacleChains.length; chainIndex++) {
      const chain = tentacleChains[chainIndex];
      for (let jointIndex = 0; jointIndex < chain.joints.length; jointIndex++) {
        const joint = chain.joints[jointIndex];
        const weight = joint.tipWeight;
        const idleSway = Math.sin(tentacleTime * 1.7 - chainIndex * 0.8 - jointIndex * 0.42) * 0.045;
        const forwardReach = extendPulse * (0.10 + weight * 0.42);
        const travelingWhip = whipPulse *
          Math.sin(tentacleTime * 24 - jointIndex * 1.45 - chainIndex * 0.55) *
          (0.12 + weight * 0.82);
        const angle = idleSway + forwardReach + travelingWhip;
        joint.bone.quaternion.copy(joint.restQuaternion);
        _tmpQuat.setFromAxisAngle(joint.bendAxis, angle);
        joint.bone.quaternion.multiply(_tmpQuat);
      }
    }

    if (headObj) {
      const shrinkHead = headless || brokenHead;
      headObj.scale.setScalar(shrinkHead ? 0.001 : 1);
    }

    for (const mb of materials) {
      if (dissolve > 0) {
        mb.mat.transparent = true;
        mb.mat.opacity = THREE.MathUtils.clamp(1 - dissolve, 0, 1);
      } else {
        mb.mat.transparent = false;
        mb.mat.opacity = 1;
      }
      if (attackPulse > 0) {
        mb.mat.emissive.set("#ff2a1a");
        mb.mat.emissiveIntensity = attackPulse * 1.1;
      } else {
        mb.mat.emissive.copy(mb.baseEmissive);
        mb.mat.emissiveIntensity = mb.baseEmissiveIntensity;
      }
    }

    const hips = bones["Hips"];
    const restHips = boneRest["Hips"];
    const lUpLeg = bones["LeftUpLeg"];
    const restLUpLeg = boneRest["LeftUpLeg"];
    const lLeg = bones["LeftLeg"];
    const restLLeg = boneRest["LeftLeg"];
    const lFoot = bones["LeftFoot"];
    const restLFoot = boneRest["LeftFoot"];
    const rUpLeg = bones["RightUpLeg"];
    const restRUpLeg = boneRest["RightUpLeg"];
    const rLeg = bones["RightLeg"];
    const restRLeg = boneRest["RightLeg"];
    const rFoot = bones["RightFoot"];
    const restRFoot = boneRest["RightFoot"];

    if (lUpLeg) {
      lUpLeg.scale.setScalar(missingLeg ? 0.001 : 1);
    }

    if (fallen || pinned) {
      if (hips && restHips) {
        hips.position.set(restHips.pos.x, restHips.pos.y - 0.32, restHips.pos.z);
        _tmpEuler.set(facesPlusX ? 0 : Math.PI * 0.42, 0, facesPlusX ? -Math.PI * 0.42 : 0);
        _tmpQuat.setFromEuler(_tmpEuler);
        hips.quaternion.copy(restHips.quat).multiply(_tmpQuat);
      }
      return;
    }

    if (hips && restHips) {
      const bob = moving ? Math.abs(Math.sin(t * 2)) * 0.035 : Math.sin(t * 0.6) * 0.01;
      hips.position.set(restHips.pos.x, restHips.pos.y + bob, restHips.pos.z);
      const hipYaw = moving ? Math.sin(t) * 0.08 : 0;
      _tmpEuler.set(0, hipYaw, 0);
      _tmpQuat.setFromEuler(_tmpEuler);
      hips.quaternion.copy(restHips.quat).multiply(_tmpQuat);
    }

    // Serpentine torso sway & attack lunge
    const spine = bones["Spine"];
    const restSpine = boneRest["Spine"];
    if (spine && restSpine) {
      const pitchForward = (moving ? 0.08 + Math.sin(t * 2) * 0.06 : Math.sin(t * 0.6) * 0.03) + attackPulse * 0.34;
      const sway = moving ? Math.sin(t) * 0.11 : Math.sin(t * 0.6) * 0.04;
      _tmpEuler.set(
        facesPlusX ? sway : pitchForward,
        sway * 0.65,
        facesPlusX ? -pitchForward : sway
      );
      _tmpQuat.setFromEuler(_tmpEuler);
      spine.quaternion.copy(restSpine.quat).multiply(_tmpQuat);
    }

    const spine1 = bones["Spine1"];
    const restSpine1 = boneRest["Spine1"];
    if (spine1 && restSpine1) {
      const phase = t - 0.45;
      const sway = moving ? Math.sin(phase) * 0.12 : Math.sin(phase * 0.6) * 0.045;
      const lunge = attackPulse * 0.16;
      _tmpEuler.set(
        facesPlusX ? sway : lunge,
        -sway * 0.55,
        facesPlusX ? -lunge : sway
      );
      _tmpQuat.setFromEuler(_tmpEuler);
      spine1.quaternion.copy(restSpine1.quat).multiply(_tmpQuat);
    }

    const spine2 = bones["Spine2"];
    const restSpine2 = boneRest["Spine2"];
    if (spine2 && restSpine2) {
      const phase = t - 0.9;
      const sway = moving ? Math.sin(phase) * 0.1 : Math.sin(phase * 0.6) * 0.04;
      _tmpEuler.set(facesPlusX ? sway : 0, -sway * 0.5, facesPlusX ? 0 : sway);
      _tmpQuat.setFromEuler(_tmpEuler);
      spine2.quaternion.copy(restSpine2.quat).multiply(_tmpQuat);
    }

    const neck = bones["Neck"];
    const restNeck = boneRest["Neck"];
    if (neck && restNeck) {
      const phase = t - 1.25;
      const sway = moving ? Math.sin(phase) * 0.08 : Math.sin(phase * 0.6) * 0.035;
      const lunge = attackPulse * 0.14;
      _tmpEuler.set(facesPlusX ? -sway * 0.5 : lunge, sway * 0.4, facesPlusX ? -lunge : -sway * 0.5);
      _tmpQuat.setFromEuler(_tmpEuler);
      neck.quaternion.copy(restNeck.quat).multiply(_tmpQuat);
    }

    // Leg stride cycle: +Z rotation swings legs along +X in splatter-monstro12.glb
    const stride = moving && !missingLeg ? Math.sin(t) * 0.44 : 0;
    const lKneeBend = moving && !missingLeg ? Math.max(0, Math.sin(t + 0.55)) * 0.52 : 0.06;
    const rKneeBend = moving && !missingLeg ? Math.max(0, -Math.sin(t + 0.55)) * 0.52 : 0.06;

    if (lUpLeg && restLUpLeg) {
      _tmpEuler.set(facesPlusX ? 0 : stride, 0, facesPlusX ? stride : 0);
      _tmpQuat.setFromEuler(_tmpEuler);
      lUpLeg.quaternion.copy(restLUpLeg.quat).multiply(_tmpQuat);
    }
    if (lLeg && restLLeg) {
      _tmpEuler.set(facesPlusX ? 0 : lKneeBend, 0, facesPlusX ? -lKneeBend : 0);
      _tmpQuat.setFromEuler(_tmpEuler);
      lLeg.quaternion.copy(restLLeg.quat).multiply(_tmpQuat);
    }
    if (lFoot && restLFoot) {
      const lAnkle = -stride * 0.3 + lKneeBend * 0.4;
      _tmpEuler.set(facesPlusX ? 0 : lAnkle, 0, facesPlusX ? lAnkle : 0);
      _tmpQuat.setFromEuler(_tmpEuler);
      lFoot.quaternion.copy(restLFoot.quat).multiply(_tmpQuat);
    }

    if (rUpLeg && restRUpLeg) {
      _tmpEuler.set(facesPlusX ? 0 : -stride, 0, facesPlusX ? -stride : 0);
      _tmpQuat.setFromEuler(_tmpEuler);
      rUpLeg.quaternion.copy(restRUpLeg.quat).multiply(_tmpQuat);
    }
    if (rLeg && restRLeg) {
      _tmpEuler.set(facesPlusX ? 0 : rKneeBend, 0, facesPlusX ? -rKneeBend : 0);
      _tmpQuat.setFromEuler(_tmpEuler);
      rLeg.quaternion.copy(restRLeg.quat).multiply(_tmpQuat);
    }
    if (rFoot && restRFoot) {
      const rAnkle = stride * 0.3 + rKneeBend * 0.4;
      _tmpEuler.set(facesPlusX ? 0 : rAnkle, 0, facesPlusX ? rAnkle : 0);
      _tmpQuat.setFromEuler(_tmpEuler);
      rFoot.quaternion.copy(restRFoot.quat).multiply(_tmpQuat);
    }
  });

  if (loadFailed) {
    return (
      <MonsterProceduralCharacter
        kind={toProceduralKind(kind)}
        headless={headless}
        missingArm={missingArm}
        missingLeg={missingLeg}
        brokenHead={brokenHead}
        pinned={pinned}
        dissolve={dissolve}
        animation={animation}
        moving={moving}
        fallen={fallen}
        attackPulse={attackPulse}
      />
    );
  }

  return <group ref={groupRef} />;
}
