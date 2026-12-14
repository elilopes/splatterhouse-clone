import { useEffect, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import type { GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { loadDracoGLTF, precompileGLTFShaders } from "./DracoGLTFLoader";
import * as SkeletonUtils from "three/examples/jsm/utils/SkeletonUtils.js";
import MonsterProceduralCharacter, {
  type ProceduralMonsterKind,
} from "./MonsterProceduralCharacter";
import Monster01LowPolyCharacter from "./Monster01LowPolyCharacter";
import Monster07LowPolyCharacter from "./Monster07LowPolyCharacter";
import Monster08LowPolyCharacter from "./Monster08LowPolyCharacter";
import Monster09LowPolyCharacter from "./Monster09LowPolyCharacter";
import Monster10LowPolyCharacter from "./Monster10LowPolyCharacter";
import Monster12LowPolyCharacter from "./Monster12LowPolyCharacter";
import Boss1LowPolyCharacter from "./Boss1LowPolyCharacter";
import Boss4LowPolyCharacter from "./Boss4LowPolyCharacter";

const DEFAULT_MONSTER_GLB_URL = "/splatter-monstro12.glb";

function loadGltfWithDraco(url: string): Promise<GLTF> {
  return loadDracoGLTF(url, false).then((gltf) => {
    let meshCount = 0;
    let boneCount = 0;
    gltf.scene.traverse((node) => {
      const mesh = node as THREE.Mesh;
      if (mesh.isMesh && mesh.geometry?.attributes?.position) meshCount++;
      if ((node as THREE.Bone).isBone) boneCount++;
    });
    if (meshCount === 0) {
      throw new Error(`[MonsterCharacterUltra] O GLB ${url} não contém nenhuma malha renderizável.`);
    }
    console.info(
      `[MonsterCharacterUltra] Modelo carregado: ${url} (${meshCount} malha(s), ${boneCount} ossos, ${gltf.animations.length} animações).`
    );
    return gltf;
  });
}

function loadMonsterUltraGltf(url: string): Promise<GLTF> {
  return loadGltfWithDraco(url);
}

const MONSTER_BONE_NAMES = [
  "Hips",
  "Spine",
  "Spine1",
  "Spine2",
  "Neck",
  "Head",
  "UpperJaw",
  "Jaw",
  "Tongue",
  "MouthSpitSocket",
  "SkullCrest",
  "LeftShoulder",
  "LeftArm",
  "LeftForeArm",
  "LeftHand",
  "RightShoulder",
  "RightArm",
  "RightForeArm",
  "RightHand",
  "LeftUpLeg",
  "LeftLeg",
  "LeftFoot",
  "LeftToeBase",
  "RightUpLeg",
  "RightLeg",
  "RightFoot",
  "RightToeBase",
  "FloatingTail",
  "Tail1",
  "Tail2",
  "Tail3",
  "Tail4",
  "Tail5",
  "TailTip",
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
  restPosition: THREE.Vector3;
  restQuaternion: THREE.Quaternion;
  bendAxis: THREE.Vector3;
  isDropTentacle: boolean;
  jointIndex: number;
  tipWeight: number;
};

type TentacleChain = {
  joints: TentacleJoint[];
};

type SlimeDropRef = {
  mesh: THREE.Mesh;
  delay: number;
  speed: number;
  arcY: number;
  spreadZ: number;
  baseScale: number;
};

type SlimeVfxRig = {
  root: THREE.Group;
  orb: THREE.Mesh;
  stream: THREE.Mesh;
  drops: SlimeDropRef[];
  disposables: { dispose: () => void }[];
};

const TENTACLE_NAME_PATTERN = /(tentacle|tentaculo|tentáculo|tendril|appendage)/i;
const LIMB_NAME_PATTERN = /(arm|hand|finger|leg|foot|toe|shoulder|clavicle|wrist|elbow|jaw|tongue|mouth|tail|skull)/i;
const BODY_BONE_PATTERN = /(hips?|pelvis|spine\d*|neck|head|root|armature)/i;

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
        restPosition: bone.position.clone(),
        restQuaternion: bone.quaternion.clone(),
        bendAxis,
        isDropTentacle: /(drop|lower)/i.test(bone.name),
        jointIndex: index,
        tipWeight: (index + 1) / candidate.chain.length,
      });
    });
    chains.push({ joints });
    if (chains.length >= 8) break;
  }

  return chains;
}

function createSlimeMouthVfx(parentBone: THREE.Object3D, unitScale: number, isMobile = false): SlimeVfxRig {
  // Parent bone lives in native GLB units (rawHeight ~0.08), so convert world sizes via unitScale
  const u = unitScale;
  const root = new THREE.Group();
  root.name = "MonsterSlimeMouthVfx";
  root.visible = false;

  const orbGeo = new THREE.SphereGeometry(0.095 * u, 14, 12);
  const streamGeo = new THREE.CylinderGeometry(0.028 * u, 0.065 * u, 0.42 * u, 10);
  streamGeo.rotateZ(Math.PI / 2);
  const dropGeo = new THREE.SphereGeometry(0.055 * u, 10, 8);

  const coreMat = isMobile
    ? new THREE.MeshStandardMaterial({
        color: "#7be619",
        emissive: "#388809",
        emissiveIntensity: 0.75,
        roughness: 0.14,
        metalness: 0.02,
        transparent: true,
        opacity: 0.94,
      })
    : new THREE.MeshPhysicalMaterial({
        color: "#7be619",
        emissive: "#388809",
        emissiveIntensity: 0.75,
        roughness: 0.14,
        metalness: 0.02,
        clearcoat: 1,
        transparent: true,
        opacity: 0.94,
      });

  const dropMat = new THREE.MeshStandardMaterial({
    color: "#a8f22c",
    emissive: "#4ca60e",
    emissiveIntensity: 0.65,
    roughness: 0.16,
    transparent: true,
    opacity: 0.92,
  });

  const orb = new THREE.Mesh(orbGeo, coreMat);
  const stream = new THREE.Mesh(streamGeo, coreMat);
  root.add(orb);
  root.add(stream);

  const dropConfigs = [
    { delay: 0.24, speed: 1.55, arcY: 0.12, spreadZ: 0.0, baseScale: 1.05 },
    { delay: 0.27, speed: 1.85, arcY: 0.18, spreadZ: 0.16, baseScale: 0.85 },
    { delay: 0.29, speed: 1.72, arcY: 0.08, spreadZ: -0.15, baseScale: 0.82 },
    { delay: 0.32, speed: 2.05, arcY: 0.14, spreadZ: 0.08, baseScale: 0.72 },
    { delay: 0.35, speed: 1.42, arcY: -0.04, spreadZ: -0.09, baseScale: 0.78 },
    { delay: 0.39, speed: 1.25, arcY: -0.10, spreadZ: 0.05, baseScale: 0.64 },
  ];

  const drops: SlimeDropRef[] = dropConfigs.map((cfg) => {
    const mesh = new THREE.Mesh(dropGeo, dropMat);
    root.add(mesh);
    return { mesh, ...cfg };
  });

  parentBone.add(root);

  return {
    root,
    orb,
    stream,
    drops,
    disposables: [orbGeo, streamGeo, dropGeo, coreMat, dropMat],
  };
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
  modelUrl?: string;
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
  biteTrigger?: number;
  spitTrigger?: number;
  tailWhipTrigger?: number;
  spinning?: boolean;
  dashing?: boolean;
  chainedPull?: boolean;
  onReady?: () => void;
};

const _tmpEuler = new THREE.Euler(0, 0, 0, "XYZ");
const _tmpQuat = new THREE.Quaternion();
const _attackQuat = new THREE.Quaternion();
const _box = new THREE.Box3();
const _boxSize = new THREE.Vector3();

const BITE_DURATION = 0.72;
const TENTACLE_ATTACK_DURATION = 0.96;
const SPIT_DURATION = 0.88;
const TAIL_WHIP_DURATION = 0.78;

function toProceduralKind(kind: string): ProceduralMonsterKind {
  if (kind === "brute" || kind === "spitter" || kind === "crawler") return kind;
  return "crawler";
}

export default function MonsterCharacterUltra({
  kind = "crawler",
  modelUrl = DEFAULT_MONSTER_GLB_URL,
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
  biteTrigger = 0,
  spitTrigger = 0,
  tailWhipTrigger = 0,
  spinning = false,
  dashing = false,
  chainedPull = false,
  onReady,
}: Props) {
  const resolvedUrl = modelUrl || DEFAULT_MONSTER_GLB_URL;
  const groupRef = useRef<THREE.Group>(null);
  const { gl, scene, camera } = useThree();
  const threeRef = useRef({ gl, scene, camera });
  threeRef.current = { gl, scene, camera };
  const onReadyRef = useRef(onReady);
  onReadyRef.current = onReady;

  const biteAnimRef = useRef({ lastTrigger: biteTrigger, elapsed: TENTACLE_ATTACK_DURATION });
  const spitAnimRef = useRef({ lastTrigger: spitTrigger, elapsed: SPIT_DURATION });
  const tailWhipAnimRef = useRef({ lastTrigger: tailWhipTrigger, elapsed: TAIL_WHIP_DURATION });
  const bossMotionRef = useRef({
    initialized: false,
    prevX: 0,
    prevZ: 0,
    walkClock: 0,
    smoothedSpeed: 0,
  });

  if (biteTrigger !== biteAnimRef.current.lastTrigger) {
    biteAnimRef.current.lastTrigger = biteTrigger;
    if (biteTrigger > 0) biteAnimRef.current.elapsed = 0;
  }
  if (spitTrigger !== spitAnimRef.current.lastTrigger) {
    spitAnimRef.current.lastTrigger = spitTrigger;
    if (spitTrigger > 0) spitAnimRef.current.elapsed = 0;
  }
  if (tailWhipTrigger !== tailWhipAnimRef.current.lastTrigger) {
    tailWhipAnimRef.current.lastTrigger = tailWhipTrigger;
    if (tailWhipTrigger > 0) tailWhipAnimRef.current.elapsed = 0;
  }

  const [loadFailed, setLoadFailed] = useState(false);

  const rigRef = useRef<{
    scene: THREE.Object3D;
    bones: Partial<Record<MonsterBoneName, THREE.Object3D>>;
    boneRest: Partial<Record<MonsterBoneName, { pos: THREE.Vector3; quat: THREE.Quaternion }>>;
    materials: MaterialBackup[];
    tentacleChains: TentacleChain[];
    headObj: THREE.Object3D | null;
    slimeVfx: SlimeVfxRig | null;
    facesMinusX: boolean;
    facesPlusX: boolean;
    unitScale: number;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    let mountedMaterials: MaterialBackup[] = [];
    let mountedSlimeVfx: SlimeVfxRig | null = null;

    loadMonsterUltraGltf(resolvedUrl)
      .then(async (gltf) => {
        if (cancelled) return;
        try {
          const clonedScene = SkeletonUtils.clone(gltf.scene);
          clonedScene.updateMatrixWorld(true);

          const bones: Partial<Record<MonsterBoneName, THREE.Object3D>> = {};
          const boneRest: Partial<Record<MonsterBoneName, { pos: THREE.Vector3; quat: THREE.Quaternion }>> = {};
          let headObj: THREE.Object3D | null = null;
          const boneNameSet = new Set<string>(MONSTER_BONE_NAMES);

          const isMobile =
            typeof window !== "undefined" &&
            ((window.matchMedia?.("(max-width: 850px)").matches ?? window.innerWidth <= 850) ||
              (window.matchMedia?.("(pointer: coarse)").matches ?? false) ||
              /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent) ||
              (navigator.maxTouchPoints > 0 && window.innerWidth <= 1180));

          clonedScene.traverse((child) => {
            if ((child as THREE.Mesh).isMesh) {
              const m = child as THREE.Mesh;
              m.castShadow = !isMobile;
              m.receiveShadow = !isMobile;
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

          // Detect rig orientation:
          // splatter-monstro12.glb separates hips along Z and faces -X (toes/jaw point toward -X).
          // Rotating by +PI/2 around Y maps -X forward -> +Z (GameView enemy forward axis).
          const lHip = bones["LeftUpLeg"];
          const rHip = bones["RightUpLeg"];
          const lToe = bones["LeftToeBase"];
          const jawBone = bones["Jaw"];
          const hipSeparatedZ =
            Boolean(lHip && rHip) &&
            Math.abs(lHip!.position.z - rHip!.position.z) >
              Math.abs(lHip!.position.x - rHip!.position.x);
          const forwardPointsMinusX = lToe
            ? lToe.position.x < 0
            : jawBone
              ? jawBone.position.x < 0
              : true;

          const facesMinusX = hipSeparatedZ && forwardPointsMinusX;
          const facesPlusX = hipSeparatedZ && !forwardPointsMinusX;

          if (facesMinusX) {
            clonedScene.rotation.y = Math.PI / 2;
          } else if (facesPlusX) {
            clonedScene.rotation.y = -Math.PI / 2;
          }
          clonedScene.updateMatrixWorld(true);
          const tentacleChains = discoverTentacleChains(clonedScene);

          let cachedBounds = gltf.userData.__monsterYBounds as
            | { minY: number; height: number }
            | undefined;
          if (!cachedBounds) {
            _box.setFromObject(clonedScene);
            _box.getSize(_boxSize);
            cachedBounds = {
              minY: _box.min.y,
              height: _boxSize.y > 0.01 ? _boxSize.y : 2.0,
            };
            gltf.userData.__monsterYBounds = cachedBounds;
          }
          const targetHeight =
            kind === "brute" ? 2.85 : kind === "crawler" ? 1.65 : 2.35;
          const scale = targetHeight / cachedBounds.height;
          const unitScale = 1 / scale;
          clonedScene.scale.setScalar(scale);
          clonedScene.position.y = -cachedBounds.minY * scale;

          const spitAnchor = bones["MouthSpitSocket"] ?? (bones["Jaw"] ? bones["Neck"] : null) ?? null;
          const slimeVfx = spitAnchor ? createSlimeMouthVfx(spitAnchor, unitScale, isMobile) : null;
          mountedSlimeVfx = slimeVfx;

          const materials: MaterialBackup[] = [];
          const clonedMatMap = new Map<THREE.Material, THREE.Material>();

          clonedScene.traverse((child) => {
            if (!(child as THREE.Mesh).isMesh || !(child as THREE.Mesh).material) return;
            const mesh = child as THREE.Mesh;
            if (mesh.name && /MonsterSlime/i.test(mesh.name)) return;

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
            slimeVfx,
            facesMinusX,
            facesPlusX,
            unitScale,
          };

          const { gl: rGl, scene: rScene, camera: rCamera } = threeRef.current;
          await precompileGLTFShaders(clonedScene, rGl, rCamera, rScene);
          if (cancelled) return;

          setLoadFailed(false);
          onReadyRef.current?.();
        } catch (parseErr) {
          console.warn(`[MonsterCharacterUltra] Falha na montagem do rig para ${resolvedUrl}; usando fallback procedural. Etapa: montagem do rig. Erro original:`, parseErr);
          if (cancelled) return;
          setLoadFailed(true);
          onReadyRef.current?.();
        }
      })
      .catch((err) => {
        console.warn(`[MonsterCharacterUltra] Falha ao carregar modelo Ultra para ${resolvedUrl}; usando fallback procedural. Etapa: carregamento/decodificação. Erro original:`, err);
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
      if (mountedSlimeVfx) {
        for (const item of mountedSlimeVfx.disposables) {
          item.dispose();
        }
      }
    };
  }, [kind, resolvedUrl]);

  useFrame((state, dt) => {
    const rig = rigRef.current;
    if (!rig) return;

    const { bones, boneRest, materials, tentacleChains, headObj, slimeVfx, facesMinusX, facesPlusX, unitScale } = rig;
    const pitchSign = facesMinusX ? 1 : facesPlusX ? -1 : 1;
    const sideYawRig = facesMinusX || facesPlusX;

    const hasMouthJaw = Boolean(bones["Jaw"]);
    const hasArticulatedTail = Boolean(bones["Tail1"]);
    const clampedDt = Math.min(dt, 0.05);
    const parentObj = groupRef.current?.parent;
    let isActuallyMoving = moving;
    let walkT = state.clock.elapsedTime * 5.2 + animation;
    const t = hasArticulatedTail ? state.clock.elapsedTime * 2.1 : walkT;

    if (hasArticulatedTail && parentObj) {
      const bm = bossMotionRef.current;
      const curX = parentObj.position.x;
      const curZ = parentObj.position.z;
      if (!bm.initialized) {
        bm.initialized = true;
        bm.prevX = curX;
        bm.prevZ = curZ;
        bm.walkClock = animation;
      } else {
        const stepDist = Math.hypot(curX - bm.prevX, curZ - bm.prevZ);
        bm.prevX = curX;
        bm.prevZ = curZ;
        const instSpeed = clampedDt > 0.0005 ? stepDist / clampedDt : 0;
        bm.smoothedSpeed = THREE.MathUtils.damp(bm.smoothedSpeed, instSpeed, 14, clampedDt);
        if (dashing) {
          // Keeps prevX/prevZ synced without stepping legs during rapid slide lunge
          bm.smoothedSpeed = 0;
        } else if (spinning) {
          bm.walkClock += clampedDt * 4.2;
        } else {
          // One full 2-step stride cycle (2*PI rad) per ~3.47m of real world displacement
          bm.walkClock += stepDist * 1.81;
        }
      }
      walkT = bm.walkClock;
      isActuallyMoving = !dashing && moving && (spinning || bm.smoothedSpeed > 0.08);
    }
    const attackDuration = hasMouthJaw ? BITE_DURATION : TENTACLE_ATTACK_DURATION;

    // Advance bite/tentacle-attack, spit & dash-end tail-whip clocks
    if (biteAnimRef.current.elapsed < attackDuration) {
      biteAnimRef.current.elapsed = Math.min(attackDuration, biteAnimRef.current.elapsed + dt);
    }
    if (spitAnimRef.current.elapsed < SPIT_DURATION) {
      spitAnimRef.current.elapsed = Math.min(SPIT_DURATION, spitAnimRef.current.elapsed + dt);
    }
    if (tailWhipAnimRef.current.elapsed < TAIL_WHIP_DURATION) {
      tailWhipAnimRef.current.elapsed = Math.min(TAIL_WHIP_DURATION, tailWhipAnimRef.current.elapsed + dt);
    }

    const biteActive = biteAnimRef.current.elapsed < attackDuration;
    const spitActive = spitAnimRef.current.elapsed < SPIT_DURATION;
    const tailWhipActive = tailWhipAnimRef.current.elapsed < TAIL_WHIP_DURATION;
    const biteP = biteActive ? biteAnimRef.current.elapsed / attackDuration : 0;
    const spitP = spitActive ? spitAnimRef.current.elapsed / SPIT_DURATION : 0;
    const tailWhipP = tailWhipActive ? tailWhipAnimRef.current.elapsed / TAIL_WHIP_DURATION : 0;

    // Mouth bite & spit kinematics (or tentacle thrust torso lunge for jawless tentacle rigs)
    let jawOpenAngle = 0.08 + Math.sin(t * 0.7) * 0.07; // subtle breathing snarl
    let upperJawAngle = -0.02 - Math.max(0, Math.sin(t * 0.7)) * 0.03;
    let tongueCurl = Math.sin(t * 0.9) * 0.05;
    let mouthSpinePitch = 0;
    let mouthNeckPitch = 0;

    let tentacleCoil = 0;
    let tentacleThrust = 0;
    let handWindup = 0;
    let handSlash = 0;
    let tailWhipYaw = 0;
    let tailWhipPitch = 0;

    if (biteActive) {
      if (hasMouthJaw) {
        const windup = smoothPulse(biteP, 0.0, 0.28, 0.44);
        const snap = smoothPulse(biteP, 0.34, 0.50, 0.96);
        jawOpenAngle = windup * 0.24 - snap * 0.05;
        upperJawAngle = -windup * 0.10 + snap * 0.02;
        tongueCurl = -windup * 0.10 + snap * 0.07;
        mouthSpinePitch = -windup * 0.10 + snap * 0.12;
        mouthNeckPitch = -windup * 0.10 + snap * 0.10;
        handWindup = smoothPulse(biteP, 0.0, 0.24, 0.44);
        handSlash = smoothPulse(biteP, 0.26, 0.50, 0.96);
      } else if (tentacleChains.length > 0 && !fallen && !pinned) {
        tentacleCoil = smoothPulse(biteP, 0.0, 0.16, 0.30);
        tentacleThrust = smoothPulse(biteP, 0.16, 0.42, 0.96);
        mouthSpinePitch = -tentacleCoil * 0.08 + tentacleThrust * 0.22;
        mouthNeckPitch = -tentacleCoil * 0.05 + tentacleThrust * 0.12;
      } else if (hasArticulatedTail && !fallen && !pinned) {
        // Cave Guardian Boss (splatter-boss4.glb): alternates ClawAttack (mãos) & TailWhip (rabo)
        const isTailWhip = biteAnimRef.current.lastTrigger % 2 === 1;
        const windup = smoothPulse(biteP, 0.0, 0.24, 0.44);
        const strike = smoothPulse(biteP, 0.26, 0.50, 0.96);
        if (isTailWhip) {
          tailWhipYaw = -windup * 0.24 + strike * 0.36;
          tailWhipPitch = windup * 0.08 + strike * 0.14;
          mouthSpinePitch = -windup * 0.06 + strike * 0.10;
        } else {
          handWindup = windup;
          handSlash = strike;
          mouthSpinePitch = -windup * 0.14 + strike * 0.20;
          mouthNeckPitch = -windup * 0.14 + strike * 0.16;
        }
      } else if (!fallen && !pinned) {
        // Headless brain monster (splatter-monstro10.glb): alternates HandAttack & HeadAttack (cabeçada)
        const isHeadbutt = biteAnimRef.current.lastTrigger % 2 === 1;
        if (isHeadbutt) {
          const windup = smoothPulse(biteP, 0.0, 0.26, 0.42);
          const headbutt = smoothPulse(biteP, 0.28, 0.48, 0.96);
          mouthSpinePitch = -windup * 0.15 + headbutt * 0.26;
          mouthNeckPitch = -windup * 0.18 + headbutt * 0.34;
          handWindup = windup * 0.18;
        } else {
          const windup = smoothPulse(biteP, 0.0, 0.24, 0.44);
          const strike = smoothPulse(biteP, 0.26, 0.50, 0.96);
          mouthSpinePitch = -windup * 0.08 + strike * 0.12;
          mouthNeckPitch = -windup * 0.06 + strike * 0.08;
          handWindup = windup;
          handSlash = strike;
        }
      }
    }

    if (spitActive) {
      const inhale = smoothPulse(spitP, 0.0, 0.28, 0.46);
      const blast = smoothPulse(spitP, 0.26, 0.48, 0.96);
      if (hasMouthJaw) {
        const spitMouth = Math.max(inhale * 0.85, blast);
        jawOpenAngle = Math.max(jawOpenAngle, spitMouth * 0.40);
        upperJawAngle = Math.min(upperJawAngle, -spitMouth * 0.16);
        tongueCurl = -spitMouth * 0.16;
      }
      mouthSpinePitch += -inhale * 0.16 + blast * 0.14;
      mouthNeckPitch += -inhale * 0.14 + blast * 0.06;
    }

    if (tailWhipActive && hasArticulatedTail && !fallen && !pinned) {
      const windup = smoothPulse(tailWhipP, 0.0, 0.18, 0.34);
      const whipSweep = smoothPulse(tailWhipP, 0.20, 0.44, 0.92);
      tailWhipYaw += -windup * 0.46 + whipSweep * 0.68;
      tailWhipPitch += windup * 0.14 + whipSweep * 0.24;
      mouthSpinePitch += -windup * 0.08 + whipSweep * 0.14;
    }

    // Update green slime ("gosma verde") VFX inside & firing out of MouthSpitSocket
    if (slimeVfx) {
      if (spitActive && spitP > 0.08 && spitP < 0.92 && !fallen && !pinned) {
        slimeVfx.root.visible = true;
        const orbGrow = smoothPulse(spitP, 0.08, 0.34, 0.62);
        const fwdAxis = facesPlusX ? 1 : -1;
        slimeVfx.orb.visible = orbGrow > 0.02;
        slimeVfx.orb.scale.setScalar(0.35 + orbGrow * 0.95);

        const streamPulse = smoothPulse(spitP, 0.28, 0.45, 0.72);
        slimeVfx.stream.visible = streamPulse > 0.04;
        slimeVfx.stream.scale.set(0.4 + streamPulse * 1.45, 0.4 + streamPulse * 0.7, 0.4 + streamPulse * 0.7);

        if (sideYawRig) {
          slimeVfx.orb.position.set(-fwdAxis * 0.06 * unitScale, 0, 0);
          slimeVfx.stream.rotation.y = 0;
          slimeVfx.stream.position.set(fwdAxis * (0.16 + streamPulse * 0.26) * unitScale, -0.02 * streamPulse * unitScale, 0);
        } else {
          slimeVfx.orb.position.set(0, 0, -0.06 * unitScale);
          slimeVfx.stream.rotation.y = -Math.PI / 2;
          slimeVfx.stream.position.set(0, -0.02 * streamPulse * unitScale, (0.16 + streamPulse * 0.26) * unitScale);
        }

        for (const drop of slimeVfx.drops) {
          const dtDrop = (spitP - drop.delay) / 0.52;
          if (dtDrop > 0 && dtDrop < 1) {
            drop.mesh.visible = true;
            const travel = dtDrop * drop.speed * unitScale;
            const dropY = (drop.arcY * dtDrop - 0.58 * dtDrop * dtDrop) * unitScale;
            const dropSpread = drop.spreadZ * dtDrop * unitScale;
            if (sideYawRig) {
              drop.mesh.position.set(fwdAxis * travel, dropY, dropSpread);
            } else {
              drop.mesh.position.set(dropSpread, dropY, travel);
            }
            drop.mesh.scale.setScalar(drop.baseScale * (1 - dtDrop * 0.45));
          } else {
            drop.mesh.visible = false;
          }
        }
      } else {
        slimeVfx.root.visible = false;
      }
    }

    // Tentacle idle whip + forward stretch/retract attack (splatter-monstro01.glb)
    const tentacleTime = animation * 0.22;
    const extendPhase = THREE.MathUtils.euclideanModulo(tentacleTime + 1.4, 7.2) / 7.2;
    const whipPhase = THREE.MathUtils.euclideanModulo(tentacleTime + 3.1, 8.1) / 8.1;
    const extendPulse = smoothPulse(extendPhase, 0.05, 0.17, 0.43);
    const whipPulse = smoothPulse(whipPhase, 0.12, 0.17, 0.25);
    const fwdAxis = facesPlusX ? 1 : -1;

    for (let chainIndex = 0; chainIndex < tentacleChains.length; chainIndex++) {
      const chain = tentacleChains[chainIndex];
      for (let jointIndex = 0; jointIndex < chain.joints.length; jointIndex++) {
        const joint = chain.joints[jointIndex];
        const weight = joint.tipWeight;
        const idleDamp = Math.max(0.15, 1 - Math.max(tentacleCoil, tentacleThrust) * 0.85);
        const idleSway = Math.sin(tentacleTime * 1.7 - chainIndex * 0.8 - jointIndex * 0.42) * 0.055 * idleDamp;
        const forwardReach = extendPulse * (0.08 + weight * 0.26) * idleDamp;
        const travelingWhip = whipPulse *
          Math.sin(tentacleTime * 24 - jointIndex * 1.45 - chainIndex * 0.55) *
          (0.10 + weight * 0.48) * idleDamp;
        const angle = idleSway + forwardReach + travelingWhip;
        joint.bone.quaternion.copy(joint.restQuaternion);
        _tmpQuat.setFromAxisAngle(joint.bendAxis, angle);
        joint.bone.quaternion.multiply(_tmpQuat);

        if (tentacleThrust > 0.001 || tentacleCoil > 0.001) {
          if (joint.isDropTentacle) {
            const fwdStep = joint.jointIndex === 0 ? 0.0009 : joint.jointIndex === 1 ? 0.0012 : 0.0015;
            const upStep = joint.jointIndex === 0 ? 0.0006 : joint.jointIndex === 1 ? 0.0005 : 0.0004;
            joint.bone.position.set(
              joint.restPosition.x + fwdAxis * (fwdStep * tentacleThrust - 0.00035 * tentacleCoil),
              joint.restPosition.y + upStep * tentacleThrust,
              joint.restPosition.z
            );
            _tmpEuler.set(0, 0, (-pitchSign) * (0.24 * tentacleThrust - 0.14 * tentacleCoil));
            _attackQuat.setFromEuler(_tmpEuler);
            joint.bone.quaternion.multiply(_attackQuat);
          } else {
            const fwdStep = joint.jointIndex === 0 ? 0.0011 : joint.jointIndex === 1 ? 0.0014 : 0.0017;
            const backStep = joint.jointIndex === 0 ? 0.00045 : joint.jointIndex === 1 ? 0.0005 : 0.00035;
            joint.bone.position.set(
              joint.restPosition.x + fwdAxis * (fwdStep * tentacleThrust - backStep * tentacleCoil),
              joint.restPosition.y,
              joint.restPosition.z
            );
            _tmpEuler.set(0, 0, (-pitchSign) * (0.03 * tentacleThrust - 0.06 * tentacleCoil));
            _attackQuat.setFromEuler(_tmpEuler);
            joint.bone.quaternion.multiply(_attackQuat);
          }
        } else {
          joint.bone.position.copy(joint.restPosition);
        }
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
      } else if (spitActive) {
        const glow = smoothPulse(spitP, 0.08, 0.40, 0.85);
        mb.mat.emissive.set("#4ca80c");
        mb.mat.emissiveIntensity = glow * 0.35;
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

    const isLeglessFloater = !lUpLeg && !rUpLeg;

    if (fallen || pinned) {
      if (hips && restHips) {
        hips.position.set(restHips.pos.x, restHips.pos.y - 0.32 * unitScale, restHips.pos.z);
        _tmpEuler.set(sideYawRig ? 0 : Math.PI * 0.42, 0, sideYawRig ? -Math.PI * 0.42 * pitchSign : 0);
        _tmpQuat.setFromEuler(_tmpEuler);
        hips.quaternion.copy(restHips.quat).multiply(_tmpQuat);
      }
      return;
    }

    const isSlideDash = dashing && hasArticulatedTail;

    const pullTime = t * 1.45;
    const pullCycle = chainedPull ? Math.sin(pullTime) : 0;
    const pullSide = chainedPull ? Math.sin(pullTime * 0.5) : 0;

    if (hips && restHips) {
      const bob = isLeglessFloater
        ? (0.22 + Math.sin(t * 1.6) * 0.08 + (isActuallyMoving ? Math.sin(walkT * 2.4) * 0.04 : 0)) * unitScale
        : isSlideDash
        ? -0.14 * unitScale
        : chainedPull
        ? (Math.abs(pullCycle) * 0.045) * unitScale
        : (isActuallyMoving ? Math.abs(Math.sin(walkT * 2)) * 0.045 : Math.sin(t * 0.6) * 0.012) * unitScale;
      const pullFwd = chainedPull ? Math.max(0, pullCycle) * 0.18 * unitScale : 0;
      hips.position.set(
        restHips.pos.x + (chainedPull ? pullSide * 0.04 * unitScale : 0),
        restHips.pos.y + bob,
        restHips.pos.z + (sideYawRig ? 0 : pullFwd)
      );
      const hipPitch = isLeglessFloater ? (isActuallyMoving ? 0.12 : 0.04) : isSlideDash ? 0.12 : chainedPull ? 0.1 + pullCycle * 0.06 : 0;
      const hipYaw = (isSlideDash ? -0.22 : chainedPull ? pullSide * 0.16 : isActuallyMoving ? Math.sin(walkT) * 0.08 : 0) + tailWhipYaw * 0.72;
      _tmpEuler.set(hipPitch, hipYaw, chainedPull ? pullSide * 0.06 : 0);
      _tmpQuat.setFromEuler(_tmpEuler);
      hips.quaternion.copy(restHips.quat).multiply(_tmpQuat);
    }

    // Serpentine torso sway, attack lunge, slide dash, bite & spit arch
    const spine = bones["Spine"];
    const restSpine = boneRest["Spine"];
    if (spine && restSpine) {
      const pitchForward = (isSlideDash ? 0.26 : chainedPull ? 0.18 + Math.max(0, pullCycle) * 0.16 : isActuallyMoving ? 0.08 + Math.sin(walkT * 2) * 0.06 : Math.sin(t * 0.6) * 0.03) + attackPulse * 0.34;
      const sway = isSlideDash ? 0.06 : chainedPull ? pullSide * 0.14 : isActuallyMoving ? Math.sin(walkT) * 0.11 : Math.sin(t * 0.6) * 0.04;
      _tmpEuler.set(
        sideYawRig ? sway : pitchForward,
        sway * 0.65 + tailWhipYaw * 0.24,
        sideYawRig ? pitchForward * pitchSign : sway
      );
      _tmpQuat.setFromEuler(_tmpEuler);
      spine.quaternion.copy(restSpine.quat).multiply(_tmpQuat);
    }

    const spine1 = bones["Spine1"];
    const restSpine1 = boneRest["Spine1"];
    if (spine1 && restSpine1) {
      const phase = t - 0.45;
      const sway = chainedPull ? pullSide * 0.14 : moving ? Math.sin(phase) * 0.12 : Math.sin(phase * 0.6) * 0.045;
      const lunge = attackPulse * 0.16 + mouthSpinePitch + (chainedPull ? Math.max(0, pullCycle) * 0.12 : 0);
      _tmpEuler.set(
        sideYawRig ? sway : lunge,
        -sway * 0.55,
        sideYawRig ? lunge * pitchSign : sway
      );
      _tmpQuat.setFromEuler(_tmpEuler);
      spine1.quaternion.copy(restSpine1.quat).multiply(_tmpQuat);
    }

    const spine2 = bones["Spine2"];
    const restSpine2 = boneRest["Spine2"];
    if (spine2 && restSpine2) {
      const phase = t - 0.9;
      const sway = moving ? Math.sin(phase) * 0.1 : Math.sin(phase * 0.6) * 0.04;
      const lunge = mouthSpinePitch * 0.85;
      _tmpEuler.set(sideYawRig ? sway : lunge, -sway * 0.5, sideYawRig ? lunge * pitchSign : sway);
      _tmpQuat.setFromEuler(_tmpEuler);
      spine2.quaternion.copy(restSpine2.quat).multiply(_tmpQuat);
    }

    const neck = bones["Neck"];
    const restNeck = boneRest["Neck"];
    if (neck && restNeck) {
      const phase = t - 1.25;
      const sway = moving ? Math.sin(phase) * 0.08 : Math.sin(phase * 0.6) * 0.035;
      const lunge = attackPulse * 0.14 + mouthNeckPitch;
      _tmpEuler.set(sideYawRig ? -sway * 0.5 : lunge, sway * 0.4, sideYawRig ? lunge * pitchSign : -sway * 0.5);
      _tmpQuat.setFromEuler(_tmpEuler);
      neck.quaternion.copy(restNeck.quat).multiply(_tmpQuat);
    }

    // Articulated Jaw, UpperJaw & Tongue
    const upperJaw = bones["UpperJaw"];
    const restUpperJaw = boneRest["UpperJaw"];
    if (upperJaw && restUpperJaw) {
      _tmpEuler.set(sideYawRig ? 0 : upperJawAngle, 0, sideYawRig ? upperJawAngle * pitchSign : 0);
      _tmpQuat.setFromEuler(_tmpEuler);
      upperJaw.quaternion.copy(restUpperJaw.quat).multiply(_tmpQuat);
    }

    const jaw = bones["Jaw"];
    const restJaw = boneRest["Jaw"];
    if (jaw && restJaw) {
      _tmpEuler.set(sideYawRig ? 0 : jawOpenAngle, 0, sideYawRig ? jawOpenAngle * pitchSign : 0);
      _tmpQuat.setFromEuler(_tmpEuler);
      jaw.quaternion.copy(restJaw.quat).multiply(_tmpQuat);
    }

    const tongue = bones["Tongue"];
    const restTongue = boneRest["Tongue"];
    if (tongue && restTongue) {
      _tmpEuler.set(sideYawRig ? Math.sin(t * 1.4) * 0.04 : tongueCurl, 0, sideYawRig ? tongueCurl * pitchSign : Math.sin(t * 1.4) * 0.04);
      _tmpQuat.setFromEuler(_tmpEuler);
      tongue.quaternion.copy(restTongue.quat).multiply(_tmpQuat);
    }

    // Humanoid head, flexed arms, hand attack & tail animation support
    const head = bones["Head"];
    const restHead = boneRest["Head"];
    const lShoulder = bones["LeftShoulder"];
    const restLShoulder = boneRest["LeftShoulder"];
    const lArm = bones["LeftArm"];
    const restLArm = boneRest["LeftArm"];
    const lForeArm = bones["LeftForeArm"];
    const restLForeArm = boneRest["LeftForeArm"];
    const lHand = bones["LeftHand"];
    const restLHand = boneRest["LeftHand"];
    const rShoulder = bones["RightShoulder"];
    const restRShoulder = boneRest["RightShoulder"];
    const rArm = bones["RightArm"];
    const restRArm = boneRest["RightArm"];
    const rForeArm = bones["RightForeArm"];
    const restRForeArm = boneRest["RightForeArm"];
    const rHand = bones["RightHand"];
    const restRHand = boneRest["RightHand"];
    const skullCrest = bones["SkullCrest"];
    const restSkullCrest = boneRest["SkullCrest"];

    if (head && restHead && !headless && !brokenHead && !sideYawRig) {
      const headPitch = Math.sin(t * 0.7) * 0.05 + mouthNeckPitch * 0.8 + attackPulse * 0.12;
      const headYaw = (isActuallyMoving ? Math.sin(walkT * 0.5) * 0.08 : Math.sin(t * 0.35) * 0.04) + handWindup * 0.06 - handSlash * 0.08;
      _tmpEuler.set(headPitch, headYaw, 0);
      _tmpQuat.setFromEuler(_tmpEuler);
      head.quaternion.copy(restHead.quat).multiply(_tmpQuat);
    }

    const armSwing = spinning || isSlideDash ? 0 : chainedPull ? Math.sin(pullTime) * 0.34 : isActuallyMoving ? Math.sin(walkT) * 0.30 : Math.sin(t * 0.6) * 0.10;
    const spinSpread = spinning ? 0.55 : isSlideDash ? 0.32 : chainedPull ? 0.34 : 0;
    const dashArmBack = isSlideDash ? 0.42 : chainedPull ? -0.35 : 0;
    if (lShoulder && restLShoulder) {
      _tmpEuler.set(-armSwing * 0.4 - handWindup * 0.18 - handSlash * 0.22 + dashArmBack * 0.35, handSlash * 0.06, 0.10 + attackPulse * 0.18 + handWindup * 0.14 + spinSpread * 0.65);
      _tmpQuat.setFromEuler(_tmpEuler);
      lShoulder.quaternion.copy(restLShoulder.quat).multiply(_tmpQuat);
    }
    if (lArm && restLArm) {
      _tmpEuler.set(-armSwing - attackPulse * 0.28 - handWindup * 0.36 - handSlash * 0.46 + dashArmBack, -handWindup * 0.08 + handSlash * 0.12, 0.14 + attackPulse * 0.24 + handWindup * 0.22 + spinSpread);
      _tmpQuat.setFromEuler(_tmpEuler);
      lArm.quaternion.copy(restLArm.quat).multiply(_tmpQuat);
    }
    if (lForeArm && restLForeArm) {
      const lElbow = spinning ? -0.15 : isSlideDash ? -0.35 : chainedPull ? 0.16 + Math.sin(pullTime) * 0.18 : -0.18 + (isActuallyMoving ? Math.cos(walkT) * 0.12 : Math.sin(t * 0.6) * 0.04) - attackPulse * 0.24 - handWindup * 0.32 - handSlash * 0.22;
      _tmpEuler.set(lElbow, 0, -handSlash * 0.10);
      _tmpQuat.setFromEuler(_tmpEuler);
      lForeArm.quaternion.copy(restLForeArm.quat).multiply(_tmpQuat);
    }
    if (lHand && restLHand) {
      _tmpEuler.set(-handWindup * 0.14 + handSlash * 0.18, 0, 0);
      _tmpQuat.setFromEuler(_tmpEuler);
      lHand.quaternion.copy(restLHand.quat).multiply(_tmpQuat);
    }
    if (rShoulder && restRShoulder) {
      _tmpEuler.set(armSwing * 0.4 - handWindup * 0.18 - handSlash * 0.22 + dashArmBack * 0.35, -handWindup * 0.06 - handSlash * 0.06, -0.10 - attackPulse * 0.18 - handWindup * 0.14 - spinSpread * 0.65);
      _tmpQuat.setFromEuler(_tmpEuler);
      rShoulder.quaternion.copy(restRShoulder.quat).multiply(_tmpQuat);
    }
    if (rArm && restRArm) {
      _tmpEuler.set(armSwing - attackPulse * 0.28 - handWindup * 0.36 - handSlash * 0.46 + dashArmBack, handWindup * 0.08 - handSlash * 0.12, -0.14 - attackPulse * 0.24 - spinSpread - handWindup * 0.22);
      _tmpQuat.setFromEuler(_tmpEuler);
      rArm.quaternion.copy(restRArm.quat).multiply(_tmpQuat);
    }
    if (rForeArm && restRForeArm) {
      const rElbow = spinning ? -0.15 : isSlideDash ? -0.35 : chainedPull ? 0.16 - Math.sin(pullTime) * 0.18 : -0.18 - (isActuallyMoving ? Math.cos(walkT) * 0.12 : Math.sin(t * 0.6) * 0.04) - attackPulse * 0.24 - handWindup * 0.32 - handSlash * 0.22;
      _tmpEuler.set(rElbow, handSlash * 0.08, -handWindup * 0.06 + handSlash * 0.10);
      _tmpQuat.setFromEuler(_tmpEuler);
      rForeArm.quaternion.copy(restRForeArm.quat).multiply(_tmpQuat);
    }
    if (rHand && restRHand) {
      _tmpEuler.set(-handWindup * 0.16 + handSlash * 0.18, 0, 0);
      _tmpQuat.setFromEuler(_tmpEuler);
      rHand.quaternion.copy(restRHand.quat).multiply(_tmpQuat);
    }
    if (skullCrest && restSkullCrest) {
      _tmpEuler.set(Math.sin(t * 0.8) * 0.06 - attackPulse * 0.15, 0, 0);
      _tmpQuat.setFromEuler(_tmpEuler);
      skullCrest.quaternion.copy(restSkullCrest.quat).multiply(_tmpQuat);
    }

    const floatingTail = bones["FloatingTail"];
    const restFloatingTail = boneRest["FloatingTail"];
    if (floatingTail && restFloatingTail) {
      _tmpEuler.set(
        (moving ? 0.16 : 0.08) + Math.sin(t * 1.7) * 0.08,
        Math.sin(t * 1.3) * 0.11,
        Math.cos(t * 1.1) * 0.04
      );
      _tmpQuat.setFromEuler(_tmpEuler);
      floatingTail.quaternion.copy(restFloatingTail.quat).multiply(_tmpQuat);
    }

    // Articulated Tail S-wave + TailWhip attack + Spin whip + Slide coil
    for (let i = 1; i <= 5; i++) {
      const tailBone = bones[`Tail${i}` as MonsterBoneName];
      const restTailBone = boneRest[`Tail${i}` as MonsterBoneName];
      if (tailBone && restTailBone) {
        const tailWave = isSlideDash ? 0 : Math.sin(t * 1.8 - i * 0.65) * (0.08 + i * 0.03);
        const spinTail = spinning ? -0.22 + Math.sin(t * 2.5 - i * 0.4) * 0.14 : 0;
        const dashCoilYaw = isSlideDash ? -0.24 - i * 0.04 : 0;
        const dashCoilPitch = isSlideDash ? 0.10 : 0;
        const whipGain = 1.0 - (i - 1) * 0.08;
        _tmpEuler.set((tailWhipPitch + dashCoilPitch) * whipGain, tailWave + tailWhipYaw * whipGain + spinTail + dashCoilYaw, tailWhipPitch * 0.35 * whipGain);
        _tmpQuat.setFromEuler(_tmpEuler);
        tailBone.quaternion.copy(restTailBone.quat).multiply(_tmpQuat);
      }
    }

    // Leg stride cycle or braced forward slide stance:
    // In -X forward native space: -Z swings thigh forward (-X), +Z bends shin backward (+X).
    const strideAmp = hasArticulatedTail ? 0.34 : 0.42;
    const kneeAmp = hasArticulatedTail ? 0.40 : 0.48;
    const lStride = isSlideDash && !missingLeg
      ? 0.54
      : isActuallyMoving && !missingLeg
      ? Math.sin(walkT) * strideAmp
      : 0;
    const rStride = isSlideDash && !missingLeg
      ? 0.48
      : isActuallyMoving && !missingLeg
      ? Math.sin(walkT) * strideAmp
      : 0;
    const lKneeBend = isSlideDash && !missingLeg
      ? 0.58
      : isActuallyMoving && !missingLeg
      ? Math.max(0, Math.sin(walkT + 0.55)) * kneeAmp
      : 0.06;
    const rKneeBend = isSlideDash && !missingLeg
      ? 0.16
      : isActuallyMoving && !missingLeg
      ? Math.max(0, -Math.sin(walkT + 0.55)) * kneeAmp
      : 0.06;

    if (lUpLeg && restLUpLeg) {
      _tmpEuler.set(sideYawRig ? 0 : lStride, 0, sideYawRig ? -lStride * pitchSign : 0);
      _tmpQuat.setFromEuler(_tmpEuler);
      lUpLeg.quaternion.copy(restLUpLeg.quat).multiply(_tmpQuat);
    }
    if (lLeg && restLLeg) {
      _tmpEuler.set(sideYawRig ? 0 : lKneeBend, 0, sideYawRig ? lKneeBend * pitchSign : 0);
      _tmpQuat.setFromEuler(_tmpEuler);
      lLeg.quaternion.copy(restLLeg.quat).multiply(_tmpQuat);
    }
    if (lFoot && restLFoot) {
      const lAnkle = -lStride * 0.3 + lKneeBend * 0.4;
      _tmpEuler.set(sideYawRig ? 0 : lAnkle, 0, sideYawRig ? -lAnkle * pitchSign : 0);
      _tmpQuat.setFromEuler(_tmpEuler);
      lFoot.quaternion.copy(restLFoot.quat).multiply(_tmpQuat);
    }

    if (rUpLeg && restRUpLeg) {
      _tmpEuler.set(sideYawRig ? 0 : -rStride, 0, sideYawRig ? rStride * pitchSign : 0);
      _tmpQuat.setFromEuler(_tmpEuler);
      rUpLeg.quaternion.copy(restRUpLeg.quat).multiply(_tmpQuat);
    }
    if (rLeg && restRLeg) {
      _tmpEuler.set(sideYawRig ? 0 : rKneeBend, 0, sideYawRig ? rKneeBend * pitchSign : 0);
      _tmpQuat.setFromEuler(_tmpEuler);
      rLeg.quaternion.copy(restRLeg.quat).multiply(_tmpQuat);
    }
    if (rFoot && restRFoot) {
      const rAnkle = rStride * 0.3 + rKneeBend * 0.4;
      _tmpEuler.set(sideYawRig ? 0 : rAnkle, 0, sideYawRig ? -rAnkle * pitchSign : 0);
      _tmpQuat.setFromEuler(_tmpEuler);
      rFoot.quaternion.copy(restRFoot.quat).multiply(_tmpQuat);
    }
  });

  if (loadFailed) {
    if (resolvedUrl === "/splatter-monstro01.glb") {
      return (
        <Monster01LowPolyCharacter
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
          biteTrigger={biteTrigger}
          spitTrigger={spitTrigger}
          chainedPull={chainedPull}
        />
      );
    }
    if (resolvedUrl === "/splatter-monstro07.glb") {
      return (
        <Monster07LowPolyCharacter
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
          biteTrigger={biteTrigger}
          spitTrigger={spitTrigger}
          chainedPull={chainedPull}
        />
      );
    }
    if (resolvedUrl === "/splatter-monstro08.glb") {
      return (
        <Monster08LowPolyCharacter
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
          biteTrigger={biteTrigger}
          spitTrigger={spitTrigger}
        />
      );
    }
    if (resolvedUrl === "/splatter-monstro09.glb") {
      return (
        <Monster09LowPolyCharacter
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
          biteTrigger={biteTrigger}
          spitTrigger={spitTrigger}
        />
      );
    }
    if (resolvedUrl === "/splatter-monstro10.glb") {
      return (
        <Monster10LowPolyCharacter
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
          biteTrigger={biteTrigger}
          spitTrigger={spitTrigger}
        />
      );
    }
    if (resolvedUrl === DEFAULT_MONSTER_GLB_URL) {
      return (
        <Monster12LowPolyCharacter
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
          biteTrigger={biteTrigger}
          spitTrigger={spitTrigger}
        />
      );
    }
    if (resolvedUrl === "/splatter-boss1.glb") {
      return (
        <Boss1LowPolyCharacter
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
          biteTrigger={biteTrigger}
          spitTrigger={spitTrigger}
          spinning={spinning}
        />
      );
    }
    if (resolvedUrl === "/splatter-boss4.glb") {
      return (
        <Boss4LowPolyCharacter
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
          biteTrigger={biteTrigger}
          spitTrigger={spitTrigger}
          tailWhipTrigger={tailWhipTrigger}
          spinning={spinning}
          dashing={dashing}
        />
      );
    }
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