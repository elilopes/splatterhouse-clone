import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import * as SkeletonUtils from "three/examples/jsm/utils/SkeletonUtils.js";

const MONSTER_GLB_URL = "/splatter-monstro11.glb";
const MONSTER_SCALE = 2.2;

let cachedMonsterGltfPromise: Promise<GLTF> | null = null;

function loadMonsterUltraGltf(): Promise<GLTF> {
  if (!cachedMonsterGltfPromise) {
    const loader = new GLTFLoader();
    cachedMonsterGltfPromise = loader.loadAsync(MONSTER_GLB_URL).catch((err) => {
      cachedMonsterGltfPromise = null;
      throw err;
    });
  }
  return cachedMonsterGltfPromise;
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
  "RightUpLeg",
  "RightLeg",
  "RightFoot",
] as const;

type MonsterBoneName = (typeof MONSTER_BONE_NAMES)[number];

type MaterialBackup = {
  mat: THREE.MeshStandardMaterial;
  baseColor: THREE.Color;
  baseEmissive: THREE.Color;
  baseEmissiveIntensity: number;
};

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

const _tmpQuat = new THREE.Quaternion();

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
  const rigRef = useRef<{
    scene: THREE.Object3D;
    bones: Partial<Record<MonsterBoneName, THREE.Object3D>>;
    boneRest: Partial<Record<MonsterBoneName, { pos: THREE.Vector3; quat: THREE.Quaternion }>>;
    materials: MaterialBackup[];
    headObj: THREE.Object3D | null;
  } | null>(null);

  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    loadMonsterUltraGltf()
      .then((gltf) => {
        if (cancelled) return;
        const clonedScene = SkeletonUtils.clone(gltf.scene);
        clonedScene.scale.set(MONSTER_SCALE, MONSTER_SCALE, MONSTER_SCALE);

        const bones: Partial<Record<MonsterBoneName, THREE.Object3D>> = {};
        const boneRest: Partial<Record<MonsterBoneName, { pos: THREE.Vector3; quat: THREE.Quaternion }>> = {};
        let headObj: THREE.Object3D | null = null;

        clonedScene.traverse((child) => {
          if ((child as THREE.Mesh).isMesh) {
            const m = child as THREE.Mesh;
            m.castShadow = true;
            m.receiveShadow = true;
          }
          if (MONSTER_BONE_NAMES.includes(child.name as MonsterBoneName)) {
            const bName = child.name as MonsterBoneName;
            bones[bName] = child;
            boneRest[bName] = {
              pos: child.position.clone(),
              quat: child.quaternion.clone(),
            };
            if (bName === "Head") headObj = child;
          }
        });

        const materials: MaterialBackup[] = [];
        clonedScene.traverse((child) => {
          if ((child as THREE.Mesh).isMesh && (child as THREE.Mesh).material) {
            const mat = (child as THREE.Mesh).material as THREE.MeshStandardMaterial;
            if (mat && mat.isMeshStandardMaterial) {
              const cloneMat = mat.clone();
              cloneMat.roughness = 0.75;
              cloneMat.metalness = 0.15;
              if (kind === "brute") {
                cloneMat.color.set("#7d6048");
              } else if (kind === "spitter") {
                cloneMat.color.set("#a05c43");
              } else {
                cloneMat.color.set("#873b36");
              }
              (child as THREE.Mesh).material = cloneMat;
              materials.push({
                mat: cloneMat,
                baseColor: cloneMat.color.clone(),
                baseEmissive: cloneMat.emissive.clone(),
                baseEmissiveIntensity: cloneMat.emissiveIntensity,
              });
            }
          }
        });

        if (groupRef.current) {
          groupRef.current.clear();
          groupRef.current.add(clonedScene);
        }

        rigRef.current = {
          scene: clonedScene,
          bones,
          boneRest,
          materials,
          headObj,
        };

        setLoaded(true);
        onReady?.();
      })
      .catch((err) => {
        console.error("Failed to load splatter-monstro11.glb:", err);
      });

    return () => {
      cancelled = true;
    };
  }, [kind]);

  useFrame((state) => {
    const rig = rigRef.current;
    if (!rig) return;
    const t = state.clock.elapsedTime * 6.5 + animation;

    // Headless / broken head check
    if (rig.headObj) {
      rig.headObj.visible = !headless && !brokenHead;
    }

    // Materials dissolve & attack flash
    for (const mb of rig.materials) {
      if (dissolve > 0) {
        mb.mat.transparent = true;
        mb.mat.opacity = THREE.MathUtils.clamp(1 - dissolve, 0, 1);
      } else {
        mb.mat.transparent = false;
        mb.mat.opacity = 1;
      }
      if (attackPulse > 0) {
        mb.mat.emissive.set("#ff2a1a");
        mb.mat.emissiveIntensity = attackPulse * 1.2;
      } else {
        mb.mat.emissive.copy(mb.baseEmissive);
        mb.mat.emissiveIntensity = mb.baseEmissiveIntensity;
      }
    }

    // Bone animations
    const bones = rig.bones;
    const boneRest = rig.boneRest;

    // Fall / pinned pose
    if (fallen || pinned) {
      const hips = bones["Hips"];
      const restHips = boneRest["Hips"];
      if (hips && restHips) {
        hips.position.y = restHips.pos.y - 0.45;
        hips.quaternion.multiplyQuaternions(restHips.quat, _tmpQuat.setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI * 0.45));
      }
      return;
    }

    // Walking / Crawling / Idle animation
    const spine = bones["Spine"];
    const restSpine = boneRest["Spine"];
    if (spine && restSpine) {
      const walkCycle = moving ? Math.sin(t * 3.2) : 0;
      spine.quaternion.copy(restSpine.quat);
      if (moving) {
        spine.rotation.x += walkCycle * 0.12;
        spine.rotation.z += Math.cos(t * 1.6) * 0.08;
      }
      if (attackPulse > 0) {
        spine.rotation.x -= attackPulse * 0.35;
      }
    }

    const lUpLeg = bones["LeftUpLeg"];
    const restLUpLeg = boneRest["LeftUpLeg"];
    const rUpLeg = bones["RightUpLeg"];
    const restRUpLeg = boneRest["RightUpLeg"];

    if (lUpLeg && restLUpLeg && rUpLeg && restRUpLeg) {
      if (moving && !missingLeg) {
        const legCycle = Math.sin(t * 3.2);
        lUpLeg.quaternion.copy(restLUpLeg.quat);
        lUpLeg.rotation.x += legCycle * 0.38;
        rUpLeg.quaternion.copy(restRUpLeg.quat);
        rUpLeg.rotation.x -= legCycle * 0.38;
      } else {
        lUpLeg.quaternion.copy(restLUpLeg.quat);
        rUpLeg.quaternion.copy(restRUpLeg.quat);
      }
    }

    if (missingLeg) {
      if (lUpLeg) lUpLeg.scale.set(0.01, 0.01, 0.01);
    }
  });

  return <group ref={groupRef} />;
}
