import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal, useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import * as SkeletonUtils from "three/examples/jsm/utils/SkeletonUtils.js";
import type { RickMotion, RickWeaponId } from "./RickTaylorCharacter";
import RickTaylorCharacter from "./RickTaylorCharacter";

const ULTRA_GLB_URL = "/rick-tailor-3D.glb";
const ULTRA_SCALE = 2.45;

let cachedGltfPromise: Promise<GLTF> | null = null;

function loadRickUltraGltf(): Promise<GLTF> {
  if (!cachedGltfPromise) {
    const loader = new GLTFLoader();
    cachedGltfPromise = loader.loadAsync(ULTRA_GLB_URL).catch((err) => {
      cachedGltfPromise = null;
      throw err;
    });
  }
  return cachedGltfPromise;
}

const BONE_NAMES = [
  "Hips",
  "Spine",
  "Spine1",
  "Spine2",
  "Neck",
  "Head",
  "LeftShoulder",
  "LeftArm",
  "LeftArmTwist",
  "LeftForeArm",
  "LeftForeArmTwist",
  "LeftHand",
  "RightShoulder",
  "RightArm",
  "RightArmTwist",
  "RightForeArm",
  "RightForeArmTwist",
  "RightHand",
  "LeftUpLeg",
  "LeftLeg",
  "LeftFoot",
  "LeftToeBase",
  "RightUpLeg",
  "RightLeg",
  "RightFoot",
  "RightToeBase",
] as const;

type BoneName = (typeof BONE_NAMES)[number];

type MaterialBackup = {
  mat: THREE.MeshStandardMaterial;
  baseColor: THREE.Color;
  baseEmissive: THREE.Color;
  baseEmissiveIntensity: number;
  baseMetalness: number;
  baseRoughness: number;
  baseEnvMapIntensity: number;
};

type RigInstance = {
  scene: THREE.Object3D;
  bones: Partial<Record<BoneName, THREE.Object3D>>;
  boneRest: Partial<Record<BoneName, { pos: THREE.Vector3; quat: THREE.Quaternion }>>;
  weaponSocketRight: THREE.Object3D | null;
  materials: MaterialBackup[];
  mixer: THREE.AnimationMixer;
  walkAction: THREE.AnimationAction | null;
  jumpAction: THREE.AnimationAction | null;
  punchAction: THREE.AnimationAction | null;
};

const _tmpEuler = new THREE.Euler(0, 0, 0, "XYZ");
const _tmpQuat = new THREE.Quaternion();
const _qIdentity = new THREE.Quaternion();
const _punchRArmQuat = new THREE.Quaternion();
const _punchRForeQuat = new THREE.Quaternion();
const _punchLArmQuat = new THREE.Quaternion();
const _punchLForeQuat = new THREE.Quaternion();
const _chromeColor = new THREE.Color("#dce8fa");
const _chromeEmissive = new THREE.Color("#88addb");

// Verified kinematic quaternions for rick-tailor-3D.glb (+Z forward, -X right, +X left)
const Q_PUNCH_WIND_R_ARM = new THREE.Quaternion(0.0002, 0.0049, -0.0206, 0.9998).normalize();
const Q_PUNCH_WIND_R_FORE = new THREE.Quaternion(-0.5439, 0.6719, -0.0849, 0.4954).normalize();
const Q_PUNCH_MID_R_ARM = new THREE.Quaternion(-0.5471, 0.3428, -0.1691, 0.7447).normalize();
const Q_PUNCH_MID_R_FORE = new THREE.Quaternion(0.0810, -0.0317, 0.0620, 0.9943).normalize();
const Q_PUNCH_EXT_R_ARM = new THREE.Quaternion(-0.3079, 0.3260, -0.6404, 0.6236).normalize();
const Q_PUNCH_EXT_R_FORE = new THREE.Quaternion(0.3528, -0.2420, 0.1948, 0.8826).normalize();
const Q_IDLE_R_ARM = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.18, 0, -0.08, "XYZ"));
const Q_IDLE_R_FORE = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.52, 0, 0, "XYZ"));
const Q_IDLE_L_ARM = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.22, 0, 0.08, "XYZ"));
const Q_IDLE_L_FORE = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.58, 0, 0, "XYZ"));
const Q_GUARD_L_ARM = new THREE.Quaternion().setFromEuler(new THREE.Euler(-1.12, 0.25, -0.95, "XYZ"));
const Q_GUARD_L_FORE = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.75, -0.35, -1.10, "XYZ"));
const Q_COUNTER_L_ARM = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.35, 0.15, -0.35, "XYZ"));
const Q_COUNTER_L_FORE = new THREE.Quaternion().setFromEuler(new THREE.Euler(-1.15, 0, -0.20, "XYZ"));

function smoothstep(edge0: number, edge1: number, x: number) {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0 || 1e-5), 0, 1);
  return t * t * (3 - 2 * t);
}

function UltraSuperPunchFlame({ active }: { active: boolean }) {
  const flameRef = useRef<THREE.Group>(null);
  useFrame(() => {
    if (!flameRef.current || !active) return;
    const t = performance.now() * 0.001;
    flameRef.current.scale.set(
      0.82 + Math.sin(t * 17) * 0.12,
      0.92 + Math.sin(t * 23) * 0.18,
      0.82 + Math.sin(t * 19) * 0.1
    );
    flameRef.current.rotation.z = Math.sin(t * 11) * 0.13;
  });
  return (
    <group ref={flameRef} visible={active} scale={1 / ULTRA_SCALE}>
      <mesh position={[0, 0.02, 0]} rotation={[0, 0, -0.12]}>
        <sphereGeometry args={[0.19, 12, 10]} />
        <meshBasicMaterial color="#ff3b08" />
      </mesh>
      <mesh position={[0.02, 0.13, 0]} rotation={[0, 0, 0.08]}>
        <coneGeometry args={[0.17, 0.42, 10]} />
        <meshBasicMaterial color="#ff7900" />
      </mesh>
      <mesh position={[0.01, 0.15, 0.015]} rotation={[0, 0, -0.08]}>
        <coneGeometry args={[0.105, 0.31, 10]} />
        <meshBasicMaterial color="#ffe23b" />
      </mesh>
      <mesh position={[0, 0.04, 0.025]}>
        <sphereGeometry args={[0.105, 12, 10]} />
        <meshBasicMaterial color="#fff2b0" />
      </mesh>
      <pointLight color="#ff5a0a" intensity={active ? 2.1 : 0} distance={1.7} />
    </group>
  );
}

function UltraHeldWeaponMesh({
  id,
  muzzleRef,
}: {
  id: RickWeaponId;
  muzzleRef: React.RefObject<THREE.Group | null>;
}) {
  // Inside WeaponSocket_RightHand: local [0, 0, -1] rotated by [PI/2, 0, PI] points forward (+Z in character space)
  // and local [0, +1, 0] points up (+Y in character space).
  return (
    <group scale={1 / ULTRA_SCALE} rotation={[Math.PI / 2, 0, Math.PI]}>
      {id === "sickle" && (
        <group position={[0, 0, -0.28]} rotation={[0, 0, -0.12]}>
          <mesh position={[0, 0, 0.22]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.035, 0.035, 0.52, 10]} />
            <meshStandardMaterial color="#513020" roughness={0.86} />
          </mesh>
          <mesh position={[0, 0.02, -0.18]} rotation={[0, 0, -0.42]} castShadow>
            <torusGeometry args={[0.34, 0.035, 10, 28, Math.PI * 0.82]} />
            <meshStandardMaterial color="#c7ccd0" metalness={0.92} roughness={0.2} />
          </mesh>
          <mesh position={[-0.13, 0.13, -0.18]} rotation={[0, 0, -0.42]} castShadow>
            <coneGeometry args={[0.055, 0.22, 10]} />
            <meshStandardMaterial color="#dce0df" metalness={0.9} roughness={0.18} />
          </mesh>
        </group>
      )}
      {id === "pipe" && (
        <group position={[0, 0, -0.35]}>
          <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.055, 0.055, 1.35, 12]} />
            <meshStandardMaterial color="#8d9290" metalness={0.82} roughness={0.26} />
          </mesh>
          <mesh position={[0, 0, 0.38]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.068, 0.068, 0.34, 10]} />
            <meshStandardMaterial color="#42261a" roughness={0.85} />
          </mesh>
        </group>
      )}
      {id === "machete" && (
        <group position={[0, 0, -0.28]}>
          <mesh position={[0, 0.02, -0.26]} castShadow>
            <boxGeometry args={[0.045, 0.12, 0.92]} />
            <meshStandardMaterial color="#caccc4" metalness={0.85} roughness={0.18} />
          </mesh>
          <mesh position={[0, 0, 0.28]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.055, 0.055, 0.34, 10]} />
            <meshStandardMaterial color="#513020" roughness={0.85} />
          </mesh>
        </group>
      )}
      {id === "shotgun" && (
        <group position={[0, 0.02, -0.24]}>
          <mesh position={[0, 0, -0.18]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.045, 0.045, 1.05, 12]} />
            <meshStandardMaterial color="#777c7a" metalness={0.82} roughness={0.25} />
          </mesh>
          <mesh position={[0, -0.045, -0.22]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.042, 0.042, 0.32, 10]} />
            <meshStandardMaterial color="#3c2319" roughness={0.82} />
          </mesh>
          <mesh position={[0, -0.05, 0.42]}>
            <boxGeometry args={[0.12, 0.16, 0.45]} />
            <meshStandardMaterial color="#382219" roughness={0.85} />
          </mesh>
          <group ref={muzzleRef} position={[0, 0, -0.82]} visible={false}>
            <mesh>
              <sphereGeometry args={[0.28, 12, 10]} />
              <meshBasicMaterial color="#ffd266" />
            </mesh>
            <mesh position={[0, 0, -0.22]} rotation={[-Math.PI / 2, 0, 0]}>
              <coneGeometry args={[0.28, 0.65, 10]} />
              <meshBasicMaterial color="#ff5a1f" />
            </mesh>
          </group>
        </group>
      )}
    </group>
  );
}

function buildRigInstance(gltf: GLTF): RigInstance {
  const scene = SkeletonUtils.clone(gltf.scene);
  const bones: Partial<Record<BoneName, THREE.Object3D>> = {};
  const boneRest: Partial<Record<BoneName, { pos: THREE.Vector3; quat: THREE.Quaternion }>> = {};
  const materials: MaterialBackup[] = [];
  const clonedMaterialMap = new Map<THREE.Material, THREE.Material>();

  const boneNameSet = new Set<string>(BONE_NAMES);

  scene.traverse((obj) => {
    if (boneNameSet.has(obj.name)) {
      const name = obj.name as BoneName;
      bones[name] = obj;
      boneRest[name] = {
        pos: obj.position.clone(),
        quat: obj.quaternion.clone(),
      };
    }

    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;

      const cloneMat = (src: THREE.Material) => {
        const cached = clonedMaterialMap.get(src);
        if (cached) return cached;
        const next = src.clone();
        clonedMaterialMap.set(src, next);
        if (next instanceof THREE.MeshStandardMaterial) {
          materials.push({
            mat: next,
            baseColor: next.color.clone(),
            baseEmissive: next.emissive.clone(),
            baseEmissiveIntensity: next.emissiveIntensity,
            baseMetalness: next.metalness,
            baseRoughness: next.roughness,
            baseEnvMapIntensity: next.envMapIntensity,
          });
        }
        return next;
      };

      if (Array.isArray(mesh.material)) {
        mesh.material = mesh.material.map(cloneMat);
      } else if (mesh.material) {
        mesh.material = cloneMat(mesh.material);
      }
    }
  });

  const weaponSocketRight = scene.getObjectByName("WeaponSocket_RightHand") ?? bones.RightHand ?? null;
  const mixer = new THREE.AnimationMixer(scene);

  const walkClip = THREE.AnimationClip.findByName(gltf.animations, "Walk");
  const jumpClip = THREE.AnimationClip.findByName(gltf.animations, "Jump");
  const punchClip = THREE.AnimationClip.findByName(gltf.animations, "Punch");

  const walkAction = walkClip ? mixer.clipAction(walkClip) : null;
  if (walkAction) {
    walkAction.setLoop(THREE.LoopRepeat, Infinity);
    walkAction.setEffectiveWeight(0);
    walkAction.play();
  }

  const jumpAction = jumpClip ? mixer.clipAction(jumpClip) : null;
  if (jumpAction) {
    jumpAction.setLoop(THREE.LoopOnce, 1);
    jumpAction.clampWhenFinished = true;
    jumpAction.setEffectiveWeight(0);
  }

  const punchAction = punchClip ? mixer.clipAction(punchClip) : null;
  if (punchAction) {
    punchAction.setLoop(THREE.LoopOnce, 1);
    punchAction.clampWhenFinished = false;
    punchAction.setEffectiveWeight(0);
  }

  return {
    scene,
    bones,
    boneRest,
    weaponSocketRight,
    materials,
    mixer,
    walkAction,
    jumpAction,
    punchAction,
  };
}

type Props = {
  motion: RickMotion;
  equippedWeapon?: RickWeaponId | null;
  onReady?: () => void;
};

export default function RickTaylorCharacterUltra({
  motion,
  equippedWeapon = null,
  onReady,
}: Props) {
  const root = useRef<THREE.Group>(null);
  const muzzleRef = useRef<THREE.Group>(null);
  const [rig, setRig] = useState<RigInstance | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);

  const onReadyRef = useRef(onReady);
  onReadyRef.current = onReady;

  const animWeights = useRef({ walk: 0, jump: 0, punch: 0 });
  const prevAirRef = useRef(false);
  const crouchRef = useRef(0);
  const metalShineRef = useRef(0);
  const poseOverlayRef = useRef<Partial<Record<BoneName, [number, number, number, number]>>>({});
  const boneQuatOverlayRef = useRef<Partial<Record<BoneName, THREE.Quaternion>>>({});

  useEffect(() => {
    let cancelled = false;
    let createdRig: RigInstance | null = null;

    loadRickUltraGltf()
      .then((gltf) => {
        if (cancelled) return;
        createdRig = buildRigInstance(gltf);
        setRig(createdRig);
        setLoadFailed(false);
        onReadyRef.current?.();
      })
      .catch((err) => {
        console.warn("Falha ao carregar rick-tailor-3D.glb, usando fallback procedural:", err);
        if (cancelled) return;
        setLoadFailed(true);
        onReadyRef.current?.();
      });

    return () => {
      cancelled = true;
      if (createdRig) {
        createdRig.mixer.stopAllAction();
        createdRig.mixer.uncacheRoot(createdRig.scene);
        createdRig.materials.forEach((entry) => entry.mat.dispose());
      }
    };
  }, []);

  const poseBones = useMemo(
    () => [
      "Spine",
      "Spine1",
      "Spine2",
      "Neck",
      "Head",
      "LeftShoulder",
      "LeftArm",
      "LeftArmTwist",
      "LeftForeArm",
      "LeftForeArmTwist",
      "RightShoulder",
      "RightArm",
      "RightArmTwist",
      "RightForeArm",
      "RightForeArmTwist",
      "LeftUpLeg",
      "LeftLeg",
      "LeftFoot",
      "RightUpLeg",
      "RightLeg",
      "RightFoot",
    ] as BoneName[],
    []
  );

  useFrame((_, rawDt) => {
    if (!root.current || !rig) return;
    const dt = Math.min(rawDt, 0.05);
    const t = performance.now() * 0.001;
    const activeWeapon = equippedWeapon ?? motion.weapon;

    // 1. Metallic surge effect for "escorrao"
    const targetMetal = motion.specialMove === "escorrao" ? 1 : 0;
    metalShineRef.current = THREE.MathUtils.damp(
      metalShineRef.current,
      targetMetal,
      targetMetal > 0 ? 28 : 16,
      dt
    );
    if (metalShineRef.current < 0.004 && targetMetal === 0) metalShineRef.current = 0;
    const metalS = metalShineRef.current;
    for (const entry of rig.materials) {
      entry.mat.color.copy(entry.baseColor).lerp(_chromeColor, metalS * 0.72);
      entry.mat.metalness = THREE.MathUtils.lerp(entry.baseMetalness, 0.92, metalS);
      entry.mat.roughness = THREE.MathUtils.lerp(entry.baseRoughness, 0.14, metalS);
      entry.mat.envMapIntensity = THREE.MathUtils.lerp(entry.baseEnvMapIntensity || 1, 2.4, metalS);
      entry.mat.emissive.copy(entry.baseEmissive).lerp(_chromeEmissive, metalS);
      entry.mat.emissiveIntensity = THREE.MathUtils.lerp(entry.baseEmissiveIntensity, 0.35, metalS);
    }

    // 2. Determine which GLTF animation clip should drive the base pose
    const crouchingNow = Boolean(motion.crouch);
    crouchRef.current = THREE.MathUtils.damp(crouchRef.current, crouchingNow ? 1 : 0, 16, dt);
    const crouchAmt = crouchRef.current > 0.005 ? crouchRef.current : 0;

    const superJumpAir = motion.specialMove === "superJump" && motion.jumpHeight > 0.05;
    const superJumpTucked = motion.specialMove === "superJump" && Boolean(motion.superJumpTuck);
    const jumpKickActive = motion.specialMove === "jumpKick" && motion.jumpHeight > 0.04;
    const headKickActive = motion.specialMove === "headKick" && motion.attackTime > 0;
    const sweepActive = motion.specialMove === "sweep";
    const escorraoActive = motion.specialMove === "escorrao";
    const sliding = motion.specialMove === "slide" ? THREE.MathUtils.clamp((motion.slideTime ?? 0) / 0.58, 0, 1) : 0;
    const superPunchActive = motion.specialMove === "superPunch" && motion.attackTime > 0;
    const objectActionActive = motion.specialMove === "pickup" || motion.specialMove === "throw";

    const inAir = motion.jumpHeight > 0.04 && !jumpKickActive;
    const unarmedPunching =
      motion.attackTime > 0 &&
      !activeWeapon &&
      !headKickActive &&
      !jumpKickActive &&
      !sweepActive &&
      !superPunchActive;

    const walking =
      motion.moving &&
      !inAir &&
      !crouchingNow &&
      !sliding &&
      !sweepActive &&
      !escorraoActive &&
      !headKickActive &&
      !jumpKickActive &&
      !objectActionActive &&
      motion.grabTime <= 0;

    // Trigger one-shot GLTF clips on edge transitions
    if (inAir && !prevAirRef.current && rig.jumpAction) {
      rig.jumpAction.reset();
      rig.jumpAction.setEffectiveTimeScale(superJumpAir ? 0.72 : 1.05);
      rig.jumpAction.play();
    }
    prevAirRef.current = inAir;

    // Smoothly blend GLTF clip weights; keep Walk running when moving+punching so legs stay synced
    // (unarmed punch uses full kinematic upper-body quaternions instead of the shallow GLTF Punch clip)
    const wTargetWalk = walking ? 1 : 0;
    const wTargetJump = inAir ? 1 : 0;
    const wTargetPunch = 0;

    animWeights.current.walk = THREE.MathUtils.damp(animWeights.current.walk, wTargetWalk, 24, dt);
    animWeights.current.jump = THREE.MathUtils.damp(animWeights.current.jump, wTargetJump, 18, dt);
    animWeights.current.punch = THREE.MathUtils.damp(animWeights.current.punch, wTargetPunch, 24, dt);

    if (rig.walkAction) {
      rig.walkAction.setEffectiveWeight(animWeights.current.walk);
      rig.walkAction.setEffectiveTimeScale(activeWeapon === "shotgun" ? 2.35 : 2.68);
    }
    if (rig.jumpAction) {
      rig.jumpAction.setEffectiveWeight(animWeights.current.jump);
    }
    if (rig.punchAction) {
      rig.punchAction.setEffectiveWeight(animWeights.current.punch);
    }

    // Reset bones to exact rest pose before AnimationMixer so partial weights blend cleanly with zero drift
    for (const name of BONE_NAMES) {
      const b = rig.bones[name];
      const rest = rig.boneRest[name];
      if (b && rest) {
        b.position.copy(rest.pos);
        b.quaternion.copy(rest.quat);
      }
    }
    rig.mixer.update(dt);

    // 3. Compute procedural bone overrides in GLB local space (+Z forward, -X right, +X left)
    // Sign convention verified from GLB Walk/Punch tracks:
    // - Arm forward swing: -X, Elbow bend: -X, Leg lift forward: -X, Knee bend back: +X, Torso bow forward: +X
    const desired: Partial<
      Record<BoneName, { x?: number; y?: number; z?: number; q?: THREE.Quaternion; w: number }>
    > = {};
    const setBone = (name: BoneName, x: number, y: number, z: number, w = 1) => {
      desired[name] = { x, y, z, w };
    };
    const setBoneQuat = (name: BoneName, q: THREE.Quaternion, w = 1) => {
      desired[name] = { q, w };
    };

    const attackDur =
      motion.specialMove === "headKick"
        ? 0.52
        : motion.specialMove === "jumpKick"
          ? 0.45
          : activeWeapon === "shotgun"
            ? 0.42
            : activeWeapon === "pipe"
              ? 0.68
              : activeWeapon === "machete" || activeWeapon === "sickle"
                ? 0.56
                : 0.36;
    const p =
      motion.attackTime > 0
        ? activeWeapon === "pipe" && !headKickActive && !jumpKickActive
          ? THREE.MathUtils.clamp(motion.attackProgress, 0, 1)
          : THREE.MathUtils.clamp(1 - motion.attackTime / attackDur, 0, 1)
        : 0;

    // Idle guard & breathing when standing still
    const idleW = THREE.MathUtils.clamp(
      1 - Math.max(animWeights.current.walk, animWeights.current.jump, animWeights.current.punch),
      0,
      1
    );
    if (idleW > 0.02 && !crouchingNow && !sliding && !sweepActive && !escorraoActive && !headKickActive && !jumpKickActive && !objectActionActive && motion.grabTime <= 0 && !superPunchActive) {
      const breath = Math.sin(t * 2.2);
      setBone("Spine1", 0.03 + breath * 0.02, 0, 0, idleW * 0.8);
      setBone("Spine2", 0.04 + breath * 0.025, -0.08, 0, idleW * 0.8);
      setBone("Head", -0.04 - breath * 0.015, 0.08, 0, idleW * 0.8);
      setBone("LeftArm", -0.22, 0, 0.08, idleW * 0.9);
      setBone("LeftForeArm", -0.58 + breath * 0.03, 0, 0, idleW * 0.9);
      setBone("RightArm", -0.18, 0, -0.08, idleW * 0.9);
      setBone("RightForeArm", -0.52 + breath * 0.03, 0, 0, idleW * 0.9);
      setBone("LeftUpLeg", -0.06, 0, 0.03, idleW * 0.7);
      setBone("LeftLeg", 0.12, 0, 0, idleW * 0.7);
      setBone("RightUpLeg", 0.04, 0, -0.03, idleW * 0.7);
      setBone("RightLeg", 0.08, 0, 0, idleW * 0.7);
    }

    // Weapon holding & combat strikes
    if (activeWeapon === "shotgun") {
      let torsoX = 0.06;
      let torsoY = -0.14;
      let rArmX = -0.52;
      let rArmZ = -0.18;
      let rForeX = -0.78;
      let lArmX = -0.68;
      let lArmZ = -0.22;
      let lForeX = -0.75;

      if (motion.attackTime > 0) {
        const aimPitch = motion.shotgunAimPitch ?? 0.14;
        const aimYaw = motion.shotgunAimYaw ?? 0;
        if (p < 0.24) {
          const aimEase = smoothstep(0, 0.2, p);
          torsoY = THREE.MathUtils.lerp(-0.14, aimYaw * 0.5, aimEase);
          rArmX = THREE.MathUtils.lerp(-0.52, -0.85 - aimPitch * 0.55, aimEase);
          rForeX = THREE.MathUtils.lerp(-0.78, -0.52, aimEase);
          lArmX = THREE.MathUtils.lerp(-0.68, -0.92 - aimPitch * 0.45, aimEase);
        } else {
          const kick = p < 0.42 ? smoothstep(0.24, 0.32, p) : 1 - smoothstep(0.42, 0.94, p);
          const settle = 1 - smoothstep(0.52, 1.0, p);
          torsoX = 0.06 - kick * 0.12;
          torsoY = THREE.MathUtils.lerp(-0.14, aimYaw * 0.5, settle) + kick * 0.08;
          rArmX = THREE.MathUtils.lerp(-0.52, -0.85 - aimPitch * 0.55, settle) - kick * 0.18;
          rForeX = THREE.MathUtils.lerp(-0.78, -0.52, settle) - kick * 0.12;
          lArmX = THREE.MathUtils.lerp(-0.68, -0.92 - aimPitch * 0.45, settle) - kick * 0.16;
        }
      }
      setBone("Spine2", torsoX, torsoY, 0, 0.95);
      setBone("RightArm", rArmX, 0, rArmZ, 1);
      setBone("RightForeArm", rForeX, 0, 0, 1);
      setBone("LeftArm", lArmX, 0, lArmZ, 0.95);
      setBone("LeftForeArm", lForeX, 0, 0, 0.95);
    } else if (activeWeapon === "pipe") {
      let torsoX = 0.06;
      let torsoY = -0.1;
      let rArmX = -0.34;
      let rArmZ = -0.12;
      let rForeX = -0.58;
      let lArmX = -0.3;
      let lArmZ = 0.1;
      let lForeX = -0.65;

      if (motion.attackTime > 0) {
        if (motion.attackStyle === "bat") {
          if (p < 0.3) {
            const wind = smoothstep(0, 0.3, p);
            torsoY = THREE.MathUtils.lerp(-0.1, -0.68, wind);
            torsoX = THREE.MathUtils.lerp(0.06, -0.16, wind);
            rArmX = THREE.MathUtils.lerp(-0.34, -1.45, wind);
            rArmZ = THREE.MathUtils.lerp(-0.12, -0.68, wind);
            rForeX = THREE.MathUtils.lerp(-0.58, -0.82, wind);
            lArmX = THREE.MathUtils.lerp(-0.3, -0.88, wind);
            lArmZ = 0.25;
            lForeX = -0.98;
          } else if (p < 0.72) {
            const swing = smoothstep(0.3, 0.72, p);
            const snap = 1 - Math.pow(1 - swing, 2.6);
            torsoY = THREE.MathUtils.lerp(-0.68, 0.78, snap);
            torsoX = THREE.MathUtils.lerp(-0.16, 0.28, snap);
            rArmX = THREE.MathUtils.lerp(-1.45, 0.48, snap);
            rArmZ = THREE.MathUtils.lerp(-0.68, 0.65, snap);
            rForeX = THREE.MathUtils.lerp(-0.82, -0.12, snap);
            lArmX = THREE.MathUtils.lerp(-0.88, 0.15, snap);
            lArmZ = THREE.MathUtils.lerp(0.25, -0.18, snap);
            lForeX = THREE.MathUtils.lerp(-0.98, -0.65, snap);
          } else {
            const rec = smoothstep(0.72, 1, p);
            torsoY = THREE.MathUtils.lerp(0.78, -0.1, rec);
            torsoX = THREE.MathUtils.lerp(0.28, 0.06, rec);
            rArmX = THREE.MathUtils.lerp(0.48, -0.34, rec);
            rArmZ = THREE.MathUtils.lerp(0.65, -0.12, rec);
            rForeX = THREE.MathUtils.lerp(-0.12, -0.58, rec);
            lArmX = THREE.MathUtils.lerp(0.15, -0.3, rec);
            lArmZ = THREE.MathUtils.lerp(-0.18, 0.1, rec);
            lForeX = -0.65;
          }
        } else {
          // Overhead smash
          if (p < 0.38) {
            const lift = smoothstep(0, 0.38, p);
            torsoX = THREE.MathUtils.lerp(0.06, -0.28, lift);
            torsoY = THREE.MathUtils.lerp(-0.1, -0.16, lift);
            rArmX = THREE.MathUtils.lerp(-0.34, -2.45, lift);
            rArmZ = THREE.MathUtils.lerp(-0.12, -0.2, lift);
            rForeX = THREE.MathUtils.lerp(-0.58, -0.36, lift);
            lArmX = THREE.MathUtils.lerp(-0.3, -2.35, lift);
            lArmZ = THREE.MathUtils.lerp(0.1, 0.22, lift);
            lForeX = THREE.MathUtils.lerp(-0.65, -0.4, lift);
          } else if (p < 0.66) {
            const down = smoothstep(0.38, 0.66, p);
            const impact = 1 - Math.pow(1 - down, 3);
            torsoX = THREE.MathUtils.lerp(-0.28, 0.45, impact);
            torsoY = THREE.MathUtils.lerp(-0.16, 0.18, impact);
            rArmX = THREE.MathUtils.lerp(-2.45, 0.55, impact);
            rArmZ = THREE.MathUtils.lerp(-0.2, 0.24, impact);
            rForeX = THREE.MathUtils.lerp(-0.36, -0.1, impact);
            lArmX = THREE.MathUtils.lerp(-2.35, 0.45, impact);
            lArmZ = THREE.MathUtils.lerp(0.22, -0.2, impact);
            lForeX = THREE.MathUtils.lerp(-0.4, -0.15, impact);
          } else {
            const rec = smoothstep(0.66, 1, p);
            torsoX = THREE.MathUtils.lerp(0.45, 0.06, rec);
            torsoY = THREE.MathUtils.lerp(0.18, -0.1, rec);
            rArmX = THREE.MathUtils.lerp(0.55, -0.34, rec);
            rArmZ = THREE.MathUtils.lerp(0.24, -0.12, rec);
            rForeX = THREE.MathUtils.lerp(-0.1, -0.58, rec);
            lArmX = THREE.MathUtils.lerp(0.45, -0.3, rec);
            lArmZ = THREE.MathUtils.lerp(-0.2, 0.1, rec);
            lForeX = THREE.MathUtils.lerp(-0.15, -0.65, rec);
          }
        }
      }
      setBone("Spine2", torsoX, torsoY, 0, motion.attackTime > 0 ? 1 : 0.75);
      setBone("RightArm", rArmX, 0, rArmZ, 1);
      setBone("RightForeArm", rForeX, 0, 0, 1);
      setBone("LeftArm", lArmX, 0, lArmZ, motion.attackTime > 0 ? 1 : 0.6);
      setBone("LeftForeArm", lForeX, 0, 0, motion.attackTime > 0 ? 1 : 0.6);
    } else if (activeWeapon === "machete" || activeWeapon === "sickle") {
      let torsoX = 0.05;
      let torsoY = -0.08;
      let rArmX = -0.32;
      let rArmZ = -0.14;
      let rForeX = -0.52;
      let lArmX = -0.25;
      let lForeX = -0.55;

      if (motion.attackTime > 0) {
        if (motion.attackStyle === "macheteArm") {
          if (p < 0.28) {
            const wind = smoothstep(0, 0.28, p);
            torsoY = THREE.MathUtils.lerp(-0.08, 0.35, wind);
            torsoX = THREE.MathUtils.lerp(0.05, -0.08, wind);
            rArmX = THREE.MathUtils.lerp(-0.32, -0.9, wind);
            rArmZ = THREE.MathUtils.lerp(-0.14, -0.7, wind);
            rForeX = THREE.MathUtils.lerp(-0.52, -0.95, wind);
            lArmX = -0.75;
            lForeX = -0.95;
          } else if (p < 0.62) {
            const cut = smoothstep(0.28, 0.62, p);
            const snap = 1 - Math.pow(1 - cut, 2.5);
            torsoY = THREE.MathUtils.lerp(0.35, -0.65, snap);
            torsoX = THREE.MathUtils.lerp(-0.08, 0.22, snap);
            rArmX = THREE.MathUtils.lerp(-0.9, 0.55, snap);
            rArmZ = THREE.MathUtils.lerp(-0.7, 0.45, snap);
            rForeX = THREE.MathUtils.lerp(-0.95, -0.12, snap);
            lArmX = THREE.MathUtils.lerp(-0.75, 0.1, snap);
            lForeX = -0.75;
          } else {
            const rec = smoothstep(0.62, 1, p);
            torsoY = THREE.MathUtils.lerp(-0.65, -0.08, rec);
            torsoX = THREE.MathUtils.lerp(0.22, 0.05, rec);
            rArmX = THREE.MathUtils.lerp(0.55, -0.32, rec);
            rArmZ = THREE.MathUtils.lerp(0.45, -0.14, rec);
            rForeX = THREE.MathUtils.lerp(-0.12, -0.52, rec);
            lArmX = THREE.MathUtils.lerp(0.1, -0.25, rec);
            lForeX = THREE.MathUtils.lerp(-0.75, -0.55, rec);
          }
        } else {
          if (p < 0.34) {
            const ease = smoothstep(0, 0.34, p);
            torsoY = THREE.MathUtils.lerp(-0.08, -0.45, ease);
            torsoX = THREE.MathUtils.lerp(0.05, -0.12, ease);
            rArmX = THREE.MathUtils.lerp(-0.32, -2.05, ease);
            rArmZ = THREE.MathUtils.lerp(-0.14, -0.35, ease);
            rForeX = THREE.MathUtils.lerp(-0.52, -0.72, ease);
            lArmX = -0.55;
            lForeX = -0.9;
          } else if (p < 0.62) {
            const s = (p - 0.34) / 0.28;
            const snap = 1 - Math.pow(1 - s, 2.2);
            torsoY = THREE.MathUtils.lerp(-0.45, 0.52, snap);
            torsoX = THREE.MathUtils.lerp(-0.12, 0.24, snap);
            rArmX = THREE.MathUtils.lerp(-2.05, 0.25, snap);
            rArmZ = THREE.MathUtils.lerp(-0.35, 0.28, snap);
            rForeX = THREE.MathUtils.lerp(-0.72, -0.16, snap);
            lArmX = 0.15;
            lForeX = -0.8;
          } else {
            const r = (p - 0.62) / 0.38;
            torsoY = THREE.MathUtils.lerp(0.52, -0.08, r);
            torsoX = THREE.MathUtils.lerp(0.24, 0.05, r);
            rArmX = THREE.MathUtils.lerp(0.25, -0.32, r);
            rArmZ = THREE.MathUtils.lerp(0.28, -0.14, r);
            rForeX = THREE.MathUtils.lerp(-0.16, -0.52, r);
          }
        }
      }
      setBone("Spine2", torsoX, torsoY, 0, motion.attackTime > 0 ? 1 : 0.65);
      setBone("RightArm", rArmX, 0, rArmZ, 1);
      setBone("RightForeArm", rForeX, 0, 0, 1);
      if (motion.attackTime > 0) {
        setBone("LeftArm", lArmX, 0, 0.12, 0.95);
        setBone("LeftForeArm", lForeX, 0, 0, 0.95);
      }
    }

    // Super Punch 3-hit blazing combo: full shoulder-height straight snap per hit
    if (superPunchActive) {
      const q = THREE.MathUtils.clamp(motion.attackProgress ?? 0, 0, 1);
      let spSpineX = 0.04;
      let spSpineY = 0;
      let spSpine1X = 0.04;
      let spSpine1Y = 0;
      let spSpine2X = 0.06;
      let spSpine2Y = 0;
      let spHeadX = -0.06;
      let spHeadY = 0;
      let spShY = 0;
      let spShZ = 0;

      if (q < 0.24) {
        const w = smoothstep(0, 0.24, q);
        spSpineY = THREE.MathUtils.lerp(0, -0.14, w);
        spSpine1Y = THREE.MathUtils.lerp(0, -0.19, w);
        spSpine2Y = THREE.MathUtils.lerp(0, -0.22, w);
        spHeadY = THREE.MathUtils.lerp(0, 0.34, w);
        spShY = THREE.MathUtils.lerp(0, -0.22, w);
        spShZ = THREE.MathUtils.lerp(0, -0.04, w);
        _punchRArmQuat.copy(Q_IDLE_R_ARM).slerp(Q_PUNCH_WIND_R_ARM, w);
        _punchRForeQuat.copy(Q_IDLE_R_FORE).slerp(Q_PUNCH_WIND_R_FORE, w);
        _punchLArmQuat.copy(Q_GUARD_L_ARM);
        _punchLForeQuat.copy(Q_GUARD_L_FORE);
      } else if (q < 0.54) {
        const s = (q - 0.24) / 0.30;
        const snap = 1 - Math.pow(1 - s, 3);
        spSpineY = THREE.MathUtils.lerp(-0.14, 0.17, snap);
        spSpine1X = THREE.MathUtils.lerp(0.04, 0.06, snap);
        spSpine1Y = THREE.MathUtils.lerp(-0.19, 0.24, snap);
        spSpine2X = THREE.MathUtils.lerp(0.06, 0.08, snap);
        spSpine2Y = THREE.MathUtils.lerp(-0.22, 0.27, snap);
        spHeadX = THREE.MathUtils.lerp(-0.06, -0.12, snap);
        spHeadY = THREE.MathUtils.lerp(0.34, -0.45, snap);
        spShY = THREE.MathUtils.lerp(-0.22, 0.34, snap);
        spShZ = THREE.MathUtils.lerp(-0.04, 0.22, snap);
        if (snap < 0.45) {
          const k = snap / 0.45;
          _punchRArmQuat.copy(Q_PUNCH_WIND_R_ARM).slerp(Q_PUNCH_MID_R_ARM, k);
          _punchRForeQuat.copy(Q_PUNCH_WIND_R_FORE).slerp(Q_PUNCH_MID_R_FORE, k);
        } else {
          const k = (snap - 0.45) / 0.55;
          _punchRArmQuat.copy(Q_PUNCH_MID_R_ARM).slerp(Q_PUNCH_EXT_R_ARM, k);
          _punchRForeQuat.copy(Q_PUNCH_MID_R_FORE).slerp(Q_PUNCH_EXT_R_FORE, k);
        }
        const cw = smoothstep(0.2, 0.9, snap);
        _punchLArmQuat.copy(Q_GUARD_L_ARM).slerp(Q_COUNTER_L_ARM, cw);
        _punchLForeQuat.copy(Q_GUARD_L_FORE).slerp(Q_COUNTER_L_FORE, cw);
      } else if (q < 0.68) {
        spSpineY = 0.17;
        spSpine1X = 0.06;
        spSpine1Y = 0.24;
        spSpine2X = 0.08;
        spSpine2Y = 0.27;
        spHeadX = -0.12;
        spHeadY = -0.45;
        spShY = 0.34;
        spShZ = 0.22;
        _punchRArmQuat.copy(Q_PUNCH_EXT_R_ARM);
        _punchRForeQuat.copy(Q_PUNCH_EXT_R_FORE);
        _punchLArmQuat.copy(Q_COUNTER_L_ARM);
        _punchLForeQuat.copy(Q_COUNTER_L_FORE);
      } else {
        const r = smoothstep(0.68, 1.0, q);
        spSpineY = THREE.MathUtils.lerp(0.17, -0.10, r);
        spSpine1X = THREE.MathUtils.lerp(0.06, 0.04, r);
        spSpine1Y = THREE.MathUtils.lerp(0.24, -0.14, r);
        spSpine2X = THREE.MathUtils.lerp(0.08, 0.06, r);
        spSpine2Y = THREE.MathUtils.lerp(0.27, -0.18, r);
        spHeadX = THREE.MathUtils.lerp(-0.12, -0.06, r);
        spHeadY = THREE.MathUtils.lerp(-0.45, 0.26, r);
        spShY = THREE.MathUtils.lerp(0.34, -0.18, r);
        spShZ = THREE.MathUtils.lerp(0.22, -0.02, r);
        if (r < 0.45) {
          const k = r / 0.45;
          _punchRArmQuat.copy(Q_PUNCH_EXT_R_ARM).slerp(Q_PUNCH_MID_R_ARM, k);
          _punchRForeQuat.copy(Q_PUNCH_EXT_R_FORE).slerp(Q_PUNCH_MID_R_FORE, k);
        } else {
          const k = (r - 0.45) / 0.55;
          _punchRArmQuat.copy(Q_PUNCH_MID_R_ARM).slerp(Q_PUNCH_WIND_R_ARM, k);
          _punchRForeQuat.copy(Q_PUNCH_MID_R_FORE).slerp(Q_PUNCH_WIND_R_FORE, k);
        }
        _punchLArmQuat.copy(Q_COUNTER_L_ARM).slerp(Q_GUARD_L_ARM, r);
        _punchLForeQuat.copy(Q_COUNTER_L_FORE).slerp(Q_GUARD_L_FORE, r);
      }

      setBone("Spine", spSpineX, spSpineY, 0, 1);
      setBone("Spine1", spSpine1X, spSpine1Y, 0, 1);
      setBone("Spine2", spSpine2X, spSpine2Y, 0, 1);
      setBone("Head", spHeadX, spHeadY, 0, 1);
      setBone("RightShoulder", 0, spShY, spShZ, 1);
      setBone("RightArmTwist", 0, 0, 0, 1);
      setBone("RightForeArmTwist", 0, 0, 0, 1);
      setBoneQuat("RightArm", _punchRArmQuat, 1);
      setBoneQuat("RightForeArm", _punchRForeQuat, 1);
      setBone("LeftShoulder", 0, 0, 0, 1);
      setBone("LeftArmTwist", 0, 0, 0, 1);
      setBone("LeftForeArmTwist", 0, 0, 0, 1);
      setBoneQuat("LeftArm", _punchLArmQuat, 1);
      setBoneQuat("LeftForeArm", _punchLForeQuat, 1);
    }

    // Unarmed Punch: 3-phase straight punch matching RickTaylorCharacter.tsx (windup -> snap extension -> recovery)
    // Only overrides upper body so Walk legs stay striding at full speed when punching on the move.
    if (unarmedPunching) {
      let pSpineX = 0.04;
      let pSpineY = 0;
      let pSpine1X = 0.04;
      let pSpine1Y = 0;
      let pSpine2X = 0.06;
      let pSpine2Y = 0;
      let pHeadX = -0.06;
      let pHeadY = 0;
      let pShY = 0;
      let pShZ = 0;
      let punchWeight = 1;

      if (p < 0.22) {
        const w = smoothstep(0, 0.22, p);
        pSpineY = THREE.MathUtils.lerp(0, -0.14, w);
        pSpine1Y = THREE.MathUtils.lerp(0, -0.19, w);
        pSpine2Y = THREE.MathUtils.lerp(0, -0.22, w);
        pHeadY = THREE.MathUtils.lerp(0, 0.34, w);
        pShY = THREE.MathUtils.lerp(0, -0.22, w);
        pShZ = THREE.MathUtils.lerp(0, -0.04, w);
        _punchRArmQuat.copy(walking ? _qIdentity : Q_IDLE_R_ARM).slerp(Q_PUNCH_WIND_R_ARM, w);
        _punchRForeQuat.copy(walking ? _qIdentity : Q_IDLE_R_FORE).slerp(Q_PUNCH_WIND_R_FORE, w);
        _punchLArmQuat.copy(walking ? _qIdentity : Q_IDLE_L_ARM).slerp(Q_GUARD_L_ARM, w);
        _punchLForeQuat.copy(walking ? _qIdentity : Q_IDLE_L_FORE).slerp(Q_GUARD_L_FORE, w);
      } else if (p < 0.50) {
        const s = (p - 0.22) / 0.28;
        const snap = 1 - Math.pow(1 - s, 3);
        pSpineY = THREE.MathUtils.lerp(-0.14, 0.17, snap);
        pSpine1X = THREE.MathUtils.lerp(0.04, 0.06, snap);
        pSpine1Y = THREE.MathUtils.lerp(-0.19, 0.24, snap);
        pSpine2X = THREE.MathUtils.lerp(0.06, 0.08, snap);
        pSpine2Y = THREE.MathUtils.lerp(-0.22, 0.27, snap);
        pHeadX = THREE.MathUtils.lerp(-0.06, -0.12, snap);
        pHeadY = THREE.MathUtils.lerp(0.34, -0.45, snap);
        pShY = THREE.MathUtils.lerp(-0.22, 0.34, snap);
        pShZ = THREE.MathUtils.lerp(-0.04, 0.22, snap);
        if (snap < 0.45) {
          const k = snap / 0.45;
          _punchRArmQuat.copy(Q_PUNCH_WIND_R_ARM).slerp(Q_PUNCH_MID_R_ARM, k);
          _punchRForeQuat.copy(Q_PUNCH_WIND_R_FORE).slerp(Q_PUNCH_MID_R_FORE, k);
        } else {
          const k = (snap - 0.45) / 0.55;
          _punchRArmQuat.copy(Q_PUNCH_MID_R_ARM).slerp(Q_PUNCH_EXT_R_ARM, k);
          _punchRForeQuat.copy(Q_PUNCH_MID_R_FORE).slerp(Q_PUNCH_EXT_R_FORE, k);
        }
        const cw = smoothstep(0.2, 0.9, snap);
        _punchLArmQuat.copy(Q_GUARD_L_ARM).slerp(Q_COUNTER_L_ARM, cw);
        _punchLForeQuat.copy(Q_GUARD_L_FORE).slerp(Q_COUNTER_L_FORE, cw);
      } else if (p < 0.56) {
        pSpineY = 0.17;
        pSpine1X = 0.06;
        pSpine1Y = 0.24;
        pSpine2X = 0.08;
        pSpine2Y = 0.27;
        pHeadX = -0.12;
        pHeadY = -0.45;
        pShY = 0.34;
        pShZ = 0.22;
        _punchRArmQuat.copy(Q_PUNCH_EXT_R_ARM);
        _punchRForeQuat.copy(Q_PUNCH_EXT_R_FORE);
        _punchLArmQuat.copy(Q_COUNTER_L_ARM);
        _punchLForeQuat.copy(Q_COUNTER_L_FORE);
      } else {
        const r = (p - 0.56) / 0.44;
        const rEase = smoothstep(0, 1, r);
        pSpineX = THREE.MathUtils.lerp(0.04, 0.02, rEase);
        pSpineY = THREE.MathUtils.lerp(0.17, 0, rEase);
        pSpine1X = THREE.MathUtils.lerp(0.06, 0.03, rEase);
        pSpine1Y = THREE.MathUtils.lerp(0.24, 0, rEase);
        pSpine2X = THREE.MathUtils.lerp(0.08, 0.04, rEase);
        pSpine2Y = THREE.MathUtils.lerp(0.27, walking ? 0 : -0.08, rEase);
        pHeadX = THREE.MathUtils.lerp(-0.12, -0.04, rEase);
        pHeadY = THREE.MathUtils.lerp(-0.45, walking ? 0 : 0.08, rEase);
        pShY = THREE.MathUtils.lerp(0.34, 0, rEase);
        pShZ = THREE.MathUtils.lerp(0.22, 0, rEase);
        if (rEase < 0.42) {
          const k = rEase / 0.42;
          _punchRArmQuat.copy(Q_PUNCH_EXT_R_ARM).slerp(Q_PUNCH_MID_R_ARM, k);
          _punchRForeQuat.copy(Q_PUNCH_EXT_R_FORE).slerp(Q_PUNCH_MID_R_FORE, k);
        } else {
          const k = (rEase - 0.42) / 0.58;
          _punchRArmQuat.copy(Q_PUNCH_MID_R_ARM).slerp(walking ? _qIdentity : Q_IDLE_R_ARM, k);
          _punchRForeQuat.copy(Q_PUNCH_MID_R_FORE).slerp(walking ? _qIdentity : Q_IDLE_R_FORE, k);
        }
        _punchLArmQuat.copy(Q_COUNTER_L_ARM).slerp(walking ? _qIdentity : Q_IDLE_L_ARM, rEase);
        _punchLForeQuat.copy(Q_COUNTER_L_FORE).slerp(walking ? _qIdentity : Q_IDLE_L_FORE, rEase);
        if (walking) {
          punchWeight = 1 - smoothstep(0.76, 1.0, p);
        }
      }

      setBone("Spine", pSpineX, pSpineY, 0, punchWeight);
      setBone("Spine1", pSpine1X, pSpine1Y, 0, punchWeight);
      setBone("Spine2", pSpine2X, pSpine2Y, 0, punchWeight);
      setBone("Head", pHeadX, pHeadY, 0, punchWeight);
      setBone("RightShoulder", 0, pShY, pShZ, punchWeight);
      setBone("RightArmTwist", 0, 0, 0, punchWeight);
      setBone("RightForeArmTwist", 0, 0, 0, punchWeight);
      setBoneQuat("RightArm", _punchRArmQuat, punchWeight);
      setBoneQuat("RightForeArm", _punchRForeQuat, punchWeight);
      setBone("LeftShoulder", 0, 0, 0, punchWeight);
      setBone("LeftArmTwist", 0, 0, 0, punchWeight);
      setBone("LeftForeArmTwist", 0, 0, 0, punchWeight);
      setBoneQuat("LeftArm", _punchLArmQuat, punchWeight);
      setBoneQuat("LeftForeArm", _punchLForeQuat, punchWeight);
    }

    // Grab / Throw / Piledriver
    let piledriverCrouch = 0;
    if (motion.grabTime > 0) {
      const grabDur = motion.grabStyle === "piledriver" ? 1.65 : 1.35;
      const gp = THREE.MathUtils.clamp(1 - motion.grabTime / grabDur, 0, 1);
      if (motion.grabStyle === "piledriver") {
        if (gp < 0.28) {
          const reach = gp / 0.28;
          setBone("Spine2", THREE.MathUtils.lerp(0.02, 0.22, reach), 0, 0, 1);
          setBone("LeftArm", THREE.MathUtils.lerp(-0.3, -1.05, reach), 0, 0.2, 1);
          setBone("RightArm", THREE.MathUtils.lerp(-0.3, -1.05, reach), 0, -0.2, 1);
          setBone("LeftForeArm", -1.1, 0, 0, 1);
          setBone("RightForeArm", -1.1, 0, 0, 1);
        } else if (gp < 0.62) {
          const lift = smoothstep(0.28, 0.62, gp);
          setBone("Spine2", THREE.MathUtils.lerp(0.22, -0.16, lift), 0, 0, 1);
          setBone("LeftArm", THREE.MathUtils.lerp(-1.05, -2.35, lift), 0, 0.28, 1);
          setBone("RightArm", THREE.MathUtils.lerp(-1.05, -2.35, lift), 0, -0.28, 1);
          setBone("LeftForeArm", THREE.MathUtils.lerp(-1.1, -0.58, lift), 0, 0, 1);
          setBone("RightForeArm", THREE.MathUtils.lerp(-1.1, -0.58, lift), 0, 0, 1);
        } else if (gp < 0.82) {
          const slam = ((gp - 0.62) / 0.2) ** 2;
          piledriverCrouch = slam;
          setBone("Spine2", THREE.MathUtils.lerp(-0.16, 0.44, slam), 0, 0, 1);
          setBone("LeftArm", THREE.MathUtils.lerp(-2.35, -0.45, slam), 0, 0.22, 1);
          setBone("RightArm", THREE.MathUtils.lerp(-2.35, -0.45, slam), 0, -0.22, 1);
          setBone("LeftForeArm", -1.3, 0, 0, 1);
          setBone("RightForeArm", -1.3, 0, 0, 1);
          setBone("LeftUpLeg", -slam * 0.78, 0, 0, 1);
          setBone("RightUpLeg", -slam * 0.78, 0, 0, 1);
          setBone("LeftLeg", slam * 1.25, 0, 0, 1);
          setBone("RightLeg", slam * 1.25, 0, 0, 1);
        } else {
          const rec = (gp - 0.82) / 0.18;
          piledriverCrouch = 1 - rec;
          setBone("Spine2", THREE.MathUtils.lerp(0.44, 0.04, rec), 0, 0, 1);
          setBone("LeftArm", THREE.MathUtils.lerp(-0.45, -0.25, rec), 0, 0.1, 1);
          setBone("RightArm", THREE.MathUtils.lerp(-0.45, -0.25, rec), 0, -0.1, 1);
        }
      } else {
        if (gp < 0.24) {
          const reach = gp / 0.24;
          setBone("Spine2", THREE.MathUtils.lerp(0.02, 0.24, reach), 0, 0, 1);
          setBone("LeftArm", THREE.MathUtils.lerp(-0.3, -1.0, reach), 0, 0.18, 1);
          setBone("RightArm", THREE.MathUtils.lerp(-0.3, -1.0, reach), 0, -0.18, 1);
          setBone("LeftForeArm", -1.15, 0, 0, 1);
          setBone("RightForeArm", -1.15, 0, 0, 1);
        } else if (gp < 0.68) {
          const lift = smoothstep(0.24, 0.68, gp);
          setBone("Spine2", THREE.MathUtils.lerp(0.24, -0.18, lift), 0, 0, 1);
          setBone("LeftArm", THREE.MathUtils.lerp(-1.0, -2.25, lift), 0, 0.26, 1);
          setBone("RightArm", THREE.MathUtils.lerp(-1.0, -2.25, lift), 0, -0.26, 1);
          setBone("LeftForeArm", THREE.MathUtils.lerp(-1.15, -0.58, lift), 0, 0, 1);
          setBone("RightForeArm", THREE.MathUtils.lerp(-1.15, -0.58, lift), 0, 0, 1);
        } else {
          const snap = Math.sin(((gp - 0.68) / 0.32) * Math.PI * 0.5);
          setBone("Spine2", THREE.MathUtils.lerp(-0.18, 0.22, snap), -0.3 * snap, 0, 1);
          setBone("LeftArm", THREE.MathUtils.lerp(-2.25, -0.62, snap), 0, 0.35, 1);
          setBone("RightArm", THREE.MathUtils.lerp(-2.25, -0.62, snap), 0, -0.35, 1);
          setBone("LeftForeArm", THREE.MathUtils.lerp(-0.58, -0.95, snap), 0, 0, 1);
          setBone("RightForeArm", THREE.MathUtils.lerp(-0.58, -0.95, snap), 0, 0, 1);
        }
      }
    }

    // Object pickup / throw
    let objectCrouch = 0;
    const objP = THREE.MathUtils.clamp(motion.actionProgress ?? 0, 0, 1);
    if (motion.specialMove === "pickup") {
      if (objP < 0.52) {
        const ease = smoothstep(0, 0.52, objP);
        objectCrouch = ease;
        setBone("Spine2", 0.45 * ease, 0.08 * ease, 0, 1);
        setBone("RightArm", THREE.MathUtils.lerp(-0.2, -1.2, ease), 0, -0.12, 1);
        setBone("RightForeArm", -1.25 * ease, 0, 0, 1);
        setBone("LeftArm", THREE.MathUtils.lerp(-0.2, -0.8, ease), 0, 0.14, 1);
        setBone("LeftUpLeg", -0.74 * ease, 0, 0, 1);
        setBone("RightUpLeg", -0.74 * ease, 0, 0, 1);
        setBone("LeftLeg", 1.15 * ease, 0, 0, 1);
        setBone("RightLeg", 1.15 * ease, 0, 0, 1);
      } else {
        const ease = smoothstep(0.52, 1, objP);
        objectCrouch = 1 - ease;
        setBone("Spine2", 0.45 * (1 - ease), 0, 0, 1);
        setBone("RightArm", THREE.MathUtils.lerp(-1.2, -0.25, ease), 0, -0.1, 1);
        setBone("LeftUpLeg", -0.74 * (1 - ease), 0, 0, 1);
        setBone("RightUpLeg", -0.74 * (1 - ease), 0, 0, 1);
        setBone("LeftLeg", 1.15 * (1 - ease), 0, 0, 1);
        setBone("RightLeg", 1.15 * (1 - ease), 0, 0, 1);
      }
    } else if (motion.specialMove === "throw") {
      if (objP < 0.36) {
        const ease = smoothstep(0, 0.36, objP);
        setBone("Spine2", -0.16 * ease, -0.45 * ease, 0, 1);
        setBone("RightArm", THREE.MathUtils.lerp(-0.2, 0.75, ease), 0, -0.32, 1);
        setBone("RightForeArm", THREE.MathUtils.lerp(-0.5, -1.4, ease), 0, 0, 1);
      } else if (objP < 0.72) {
        const rel = (objP - 0.36) / 0.36;
        const ease = 1 - Math.pow(1 - rel, 3);
        setBone("Spine2", THREE.MathUtils.lerp(-0.16, 0.18, ease), THREE.MathUtils.lerp(-0.45, 0.58, ease), 0, 1);
        setBone("RightArm", THREE.MathUtils.lerp(0.75, -1.45, ease), 0, 0.22, 1);
        setBone("RightForeArm", THREE.MathUtils.lerp(-1.4, -0.15, ease), 0, 0, 1);
      } else {
        const ease = smoothstep(0.72, 1, objP);
        setBone("Spine2", THREE.MathUtils.lerp(0.18, 0.04, ease), THREE.MathUtils.lerp(0.58, 0, ease), 0, 1);
        setBone("RightArm", THREE.MathUtils.lerp(-1.45, -0.2, ease), 0, 0, 1);
      }
    }

    // Special strikes & stances
    if (jumpKickActive) {
      const ext = smoothstep(0, 0.24, p);
      setBone("Spine2", -0.26 * ext, -0.32 * ext, 0, 1);
      setBone("LeftArm", -0.82, 0, 0.3, 1);
      setBone("LeftForeArm", -1.15, 0, 0, 1);
      setBone("RightArm", 0.42, 0, -0.25, 1);
      setBone("RightForeArm", -1.05, 0, 0, 1);
      setBone("LeftUpLeg", -1.45 * ext, 0, 0, 1);
      setBone("LeftLeg", 0.1 * ext, 0, 0, 1);
      setBone("RightUpLeg", -0.88 * ext, 0, 0, 1);
      setBone("RightLeg", 1.65 * ext, 0, 0, 1);
    } else if (headKickActive) {
      let thigh = 0;
      let knee = 0;
      let lean = 0;
      let twist = 0;
      if (p < 0.25) {
        const k = p / 0.25;
        thigh = THREE.MathUtils.lerp(0, -0.88, k);
        knee = THREE.MathUtils.lerp(0, 1.38, k);
        lean = THREE.MathUtils.lerp(0, -0.1, k);
        twist = THREE.MathUtils.lerp(0, -0.2, k);
      } else if (p < 0.65) {
        const snap = Math.sin(((p - 0.25) / 0.4) * Math.PI * 0.5);
        thigh = THREE.MathUtils.lerp(-0.88, -1.68, snap);
        knee = THREE.MathUtils.lerp(1.38, 0.12, snap);
        lean = THREE.MathUtils.lerp(-0.1, -0.24, snap);
        twist = THREE.MathUtils.lerp(-0.2, -0.4, snap);
      } else {
        const k = (p - 0.65) / 0.35;
        thigh = THREE.MathUtils.lerp(-1.68, 0, k);
        knee = THREE.MathUtils.lerp(0.12, 0, k);
        lean = THREE.MathUtils.lerp(-0.24, 0, k);
        twist = THREE.MathUtils.lerp(-0.4, 0, k);
      }
      setBone("Spine2", lean, twist, 0, 1);
      setBone("LeftArm", -0.85, 0, 0.18, 1);
      setBone("RightArm", -0.72, 0, -0.18, 1);
      setBone("LeftForeArm", -1.25, 0, 0, 1);
      setBone("RightForeArm", -1.25, 0, 0, 1);
      setBone("LeftUpLeg", thigh, 0, 0, 1);
      setBone("LeftLeg", knee, 0, 0, 1);
      setBone("RightUpLeg", 0.16, 0, 0, 1);
      setBone("RightLeg", 0.18, 0, 0, 1);
    } else if (sweepActive) {
      setBone("Spine2", 0.28, -0.28, 0, 1);
      setBone("LeftArm", -0.68, 0, 0.22, 1);
      setBone("RightArm", -0.72, 0, -0.22, 1);
      setBone("LeftForeArm", -0.95, 0, 0, 1);
      setBone("RightForeArm", -0.95, 0, 0, 1);
      setBone("LeftUpLeg", -1.18, 0.25, 0, 1);
      setBone("LeftLeg", 0.32, 0, 0, 1);
      setBone("RightUpLeg", 0.7, 0, 0, 1);
      setBone("RightLeg", 0.95, 0, 0, 1);
    } else if (escorraoActive) {
      setBone("Spine2", 0.36, 0.58, -0.18, 1);
      setBone("RightArm", -0.88, 0, 0.35, 1);
      setBone("RightForeArm", -1.55, 0, 0, 1);
      setBone("LeftArm", 0.35, 0, 0.24, 1);
      setBone("LeftForeArm", -1.1, 0, 0, 1);
      setBone("LeftUpLeg", -0.48, 0, 0, 1);
      setBone("LeftLeg", 0.68, 0, 0, 1);
      setBone("RightUpLeg", 0.62, 0, 0, 1);
      setBone("RightLeg", 0.38, 0, 0, 1);
    } else if (sliding > 0) {
      setBone("Spine2", 0.34, 0, 0, 1);
      setBone("LeftArm", -0.95, 0, 0.25, 1);
      setBone("RightArm", -0.95, 0, -0.25, 1);
      setBone("LeftForeArm", -1.05, 0, 0, 1);
      setBone("RightForeArm", -1.05, 0, 0, 1);
      setBone("LeftUpLeg", -0.78, 0, 0, 1);
      setBone("LeftLeg", 0.18, 0, 0, 1);
      setBone("RightUpLeg", -0.55, 0, 0, 1);
      setBone("RightLeg", 0.18, 0, 0, 1);
    } else if (superJumpAir && superJumpTucked) {
      setBone("Spine2", 0.28, 0, 0, 1);
      setBone("LeftArm", -0.92, 0, 0.2, 1);
      setBone("RightArm", -0.92, 0, -0.2, 1);
      setBone("LeftForeArm", -1.32, 0, 0, 1);
      setBone("RightForeArm", -1.32, 0, 0, 1);
      setBone("LeftUpLeg", -1.35, 0, 0, 1);
      setBone("LeftLeg", 1.72, 0, 0, 1);
      setBone("RightUpLeg", -1.35, 0, 0, 1);
      setBone("RightLeg", 1.72, 0, 0, 1);
    } else if (crouchAmt > 0.01) {
      const walkSwing = motion.moving ? Math.sin(t * 14.5) * 0.34 : 0;
      setBone("Spine1", crouchAmt * 0.18, 0, 0, crouchAmt);
      setBone("Spine2", crouchAmt * 0.26, 0, 0, crouchAmt);
      if (motion.attackTime <= 0 && activeWeapon !== "shotgun") {
        setBone("LeftArm", -0.72 * crouchAmt, 0, 0.15, crouchAmt);
        setBone("RightArm", -0.62 * crouchAmt, 0, -0.15, crouchAmt);
        setBone("LeftForeArm", -1.25 * crouchAmt, 0, 0, crouchAmt);
        setBone("RightForeArm", -1.18 * crouchAmt, 0, 0, crouchAmt);
      }
      setBone("LeftUpLeg", -crouchAmt * (1.05 + walkSwing), 0, 0, crouchAmt);
      setBone("RightUpLeg", -crouchAmt * (0.95 - walkSwing), 0, 0, crouchAmt);
      setBone("LeftLeg", crouchAmt * 1.65, 0, 0, crouchAmt);
      setBone("RightLeg", crouchAmt * 1.52, 0, 0, crouchAmt);
    }

    // Smoothly damp and slerp procedural overlays onto the mixed skeleton
    const overlays = poseOverlayRef.current;
    const quatOverlays = boneQuatOverlayRef.current;
    const dampRate =
      unarmedPunching || superPunchActive
        ? 48
        : activeWeapon === "shotgun" && motion.attackTime > 0
          ? 34
          : 18;
    const quatStep = 1 - Math.exp(-dampRate * dt);

    for (const boneName of poseBones) {
      const bone = rig.bones[boneName];
      if (!bone) continue;
      const target = desired[boneName];
      const prev = overlays[boneName] ?? [0, 0, 0, 0];
      const tw = target ? target.w : 0;
      const nextW = THREE.MathUtils.damp(prev[3], tw, dampRate, dt);

      let qOverlay = quatOverlays[boneName];
      if (!qOverlay) {
        qOverlay = new THREE.Quaternion().copy(bone.quaternion);
        quatOverlays[boneName] = qOverlay;
      }

      if (target?.q) {
        if (prev[3] <= 0.005) {
          qOverlay.copy(bone.quaternion);
        }
        qOverlay.slerp(target.q, quatStep);
        _tmpEuler.setFromQuaternion(qOverlay, "XYZ");
        overlays[boneName] = [_tmpEuler.x, _tmpEuler.y, _tmpEuler.z, nextW];
      } else if (target) {
        const nextX = THREE.MathUtils.damp(prev[0], target.x ?? 0, dampRate, dt);
        const nextY = THREE.MathUtils.damp(prev[1], target.y ?? 0, dampRate, dt);
        const nextZ = THREE.MathUtils.damp(prev[2], target.z ?? 0, dampRate, dt);
        overlays[boneName] = [nextX, nextY, nextZ, nextW];
        _tmpEuler.set(nextX, nextY, nextZ, "XYZ");
        _tmpQuat.setFromEuler(_tmpEuler);
        qOverlay.copy(_tmpQuat);
      } else {
        const nextX = THREE.MathUtils.damp(prev[0], 0, dampRate, dt);
        const nextY = THREE.MathUtils.damp(prev[1], 0, dampRate, dt);
        const nextZ = THREE.MathUtils.damp(prev[2], 0, dampRate, dt);
        overlays[boneName] = [nextX, nextY, nextZ, nextW];
      }

      if (nextW > 0.005) {
        bone.quaternion.slerp(qOverlay, THREE.MathUtils.clamp(nextW, 0, 1));
      }
    }

    if (muzzleRef.current) {
      muzzleRef.current.visible =
        activeWeapon === "shotgun" && motion.attackTime > 0 && p >= 0.18 && p <= 0.4;
    }

    // Ground & tilt sync matching RickTaylorCharacter hitboxes across all 7 stages
    root.current.position.y =
      motion.jumpHeight -
      sliding * 0.45 -
      (sweepActive ? 0.08 : 0) -
      (escorraoActive ? 0.14 : 0) -
      piledriverCrouch * 0.22 -
      objectCrouch * 0.16 -
      crouchAmt * 0.3;
    root.current.rotation.x = THREE.MathUtils.damp(
      root.current.rotation.x,
      sliding * 0.18 +
        (sweepActive ? 0.06 : 0) +
        (escorraoActive ? 0.16 : 0) +
        (headKickActive ? -0.12 : 0) +
        (jumpKickActive ? -0.14 : 0),
      18,
      dt
    );
  });

  if (loadFailed) {
    return <RickTaylorCharacter motion={motion} equippedWeapon={equippedWeapon} />;
  }

  const activeWeapon = equippedWeapon ?? motion.weapon;
  const superPunchFlameActive =
    motion.specialMove === "superPunch" &&
    motion.attackTime > 0 &&
    ((motion.attackProgress ?? 0) < 0.46 ||
      ((motion.attackProgress ?? 0) > 0.52 && (motion.attackProgress ?? 0) < 0.86) ||
      (motion.attackProgress ?? 0) > 0.91);

  return (
    <group ref={root} dispose={null}>
      {rig && (
        <>
          {/* GLB character faces +Z; rotate PI around Y so forward aligns with -Z game convention */}
          <group rotation={[0, Math.PI, 0]} scale={ULTRA_SCALE}>
            <primitive object={rig.scene} />
          </group>
          {rig.weaponSocketRight &&
            createPortal(
              <>
                <UltraSuperPunchFlame active={superPunchFlameActive} />
                {activeWeapon && (
                  <UltraHeldWeaponMesh id={activeWeapon} muzzleRef={muzzleRef} />
                )}
              </>,
              rig.weaponSocketRight
            )}
        </>
      )}
    </group>
  );
}
