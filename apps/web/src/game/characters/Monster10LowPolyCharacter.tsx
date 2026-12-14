import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { ProceduralMonsterKind } from "./MonsterProceduralCharacter";

export type Monster10LowPolyProps = {
  kind?: ProceduralMonsterKind;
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
};

type MaterialEntry = {
  mat: THREE.MeshStandardMaterial;
  baseEmissive: THREE.Color;
  baseEmissiveIntensity: number;
};

const ATTACK_DURATION = 0.76;
const SPIT_DURATION = 0.86;

function smoothPulse(value: number, start: number, peak: number, end: number): number {
  const riseT = THREE.MathUtils.clamp((value - start) / Math.max(0.0001, peak - start), 0, 1);
  const fallT = THREE.MathUtils.clamp((value - peak) / Math.max(0.0001, end - peak), 0, 1);
  const rise = riseT * riseT * (3 - 2 * riseT);
  const fall = 1 - fallT * fallT * (3 - 2 * fallT);
  return rise * fall;
}

function createLowPolyHull(
  rx: number,
  ry: number,
  rz: number,
  seed: number,
  detail = 1,
  taperTop = 1,
  taperBottom = 1,
  hunchZ = 0
): THREE.BufferGeometry {
  const base = new THREE.IcosahedronGeometry(1, detail);
  const geo = base.toNonIndexed();
  base.dispose();
  const pos = geo.attributes.position;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const t = THREE.MathUtils.clamp((y + 1) * 0.5, 0, 1);
    const taper = THREE.MathUtils.lerp(taperBottom, taperTop, t);
    const noise =
      1 +
      0.08 *
        Math.sin(x * 5.2 + seed) *
        Math.cos(y * 5.0 + seed * 1.4) *
        Math.sin(z * 4.6 + seed * 0.8);
    pos.setXYZ(
      i,
      x * rx * taper * noise,
      y * ry * noise,
      z * rz * taper * noise + hunchZ * (1 - Math.abs(y))
    );
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

function createFacetedPrism(
  radiusTop: number,
  radiusBottom: number,
  height: number,
  radialSegments = 6
): THREE.BufferGeometry {
  const base = new THREE.CylinderGeometry(radiusTop, radiusBottom, height, radialSegments, 1);
  const geo = base.toNonIndexed();
  base.dispose();
  geo.computeVertexNormals();
  return geo;
}

function createFacetedCone(radius: number, height: number, radialSegments = 5): THREE.BufferGeometry {
  const base = new THREE.ConeGeometry(radius, height, radialSegments, 1);
  const geo = base.toNonIndexed();
  base.dispose();
  geo.computeVertexNormals();
  return geo;
}

export default function Monster10LowPolyCharacter({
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
  biteTrigger = 0,
  spitTrigger = 0,
}: Monster10LowPolyProps) {
  const rootRef = useRef<THREE.Group>(null);
  const hipsRef = useRef<THREE.Group>(null);
  const spineRef = useRef<THREE.Group>(null);
  const chestRef = useRef<THREE.Group>(null);
  const neckRef = useRef<THREE.Group>(null);
  const brainCrownRef = useRef<THREE.Group>(null);
  const brokenCrownRef = useRef<THREE.Group>(null);
  const neckStumpRef = useRef<THREE.Mesh>(null);

  // Braços articulados longos
  const leftArmRef = useRef<THREE.Group>(null);
  const leftForearmRef = useRef<THREE.Group>(null);
  const leftHandRef = useRef<THREE.Group>(null);
  const rightArmRef = useRef<THREE.Group>(null);
  const rightForearmRef = useRef<THREE.Group>(null);
  const rightHandRef = useRef<THREE.Group>(null);
  const rightArmStumpRef = useRef<THREE.Group>(null);

  // Pernas esguias articuladas
  const leftThighRef = useRef<THREE.Group>(null);
  const leftShinRef = useRef<THREE.Group>(null);
  const leftFootRef = useRef<THREE.Group>(null);
  const rightThighRef = useRef<THREE.Group>(null);
  const rightShinRef = useRef<THREE.Group>(null);
  const rightFootRef = useRef<THREE.Group>(null);
  const leftLegStumpRef = useRef<THREE.Group>(null);

  const animClockRef = useRef(0);
  const attackAnimRef = useRef({ lastTrigger: 0, elapsed: ATTACK_DURATION + 1 });
  const spitAnimRef = useRef({ lastTrigger: 0, elapsed: SPIT_DURATION + 1 });

  if (biteTrigger !== attackAnimRef.current.lastTrigger) {
    attackAnimRef.current.lastTrigger = biteTrigger;
    if (biteTrigger > 0) attackAnimRef.current.elapsed = 0;
  }
  if (spitTrigger !== spitAnimRef.current.lastTrigger) {
    spitAnimRef.current.lastTrigger = spitTrigger;
    if (spitTrigger > 0) spitAnimRef.current.elapsed = 0;
  }

  const assets = useMemo(() => {
    // Paleta fiel extraída da textura WebP de splatter-monstro10.glb
    const skinMahoganyMat = new THREE.MeshStandardMaterial({
      color: "#5c2016",
      roughness: 0.82,
      metalness: 0.05,
      flatShading: true,
    });
    const skinCoreDarkMat = new THREE.MeshStandardMaterial({
      color: "#471911",
      roughness: 0.86,
      metalness: 0.04,
      flatShading: true,
    });
    const limbTanMat = new THREE.MeshStandardMaterial({
      color: "#6b3928",
      roughness: 0.8,
      metalness: 0.04,
      flatShading: true,
    });
    const brainExposedMat = new THREE.MeshStandardMaterial({
      color: "#995c48",
      roughness: 0.64,
      metalness: 0.06,
      flatShading: true,
    });
    const boneMat = new THREE.MeshStandardMaterial({
      color: "#cbb393",
      roughness: 0.56,
      metalness: 0.05,
      flatShading: true,
    });
    const goreMat = new THREE.MeshStandardMaterial({
      color: "#760b14",
      emissive: "#280206",
      emissiveIntensity: 0.3,
      roughness: 0.4,
      flatShading: true,
    });

    const bodyMaterials: MaterialEntry[] = [
      skinMahoganyMat,
      skinCoreDarkMat,
      limbTanMat,
      brainExposedMat,
      boneMat,
      goreMat,
    ].map((mat) => ({
      mat,
      baseEmissive: mat.emissive.clone(),
      baseEmissiveIntensity: mat.emissiveIntensity,
    }));

    // Geometria esguia fiel às medidas (W=1.42m, H=2.35m, D=1.31m)
    const pelvisGeo = createLowPolyHull(0.28, 0.18, 0.23, 1.5, 1, 1.06, 0.88);
    const spineGeo = createLowPolyHull(0.29, 0.28, 0.24, 2.8, 1, 1.14, 0.9, 0.04);
    const chestGeo = createLowPolyHull(0.36, 0.29, 0.28, 4.1, 1, 0.98, 1.04, 0.06);
    const ribPlateGeo = createLowPolyHull(0.25, 0.22, 0.14, 5.2, 0);
    const neckGeo = createFacetedPrism(0.2, 0.25, 0.34, 6);

    // Coroa cerebral exposta (Monstro 10 não tem osso Head; topo cranial em Neck)
    const brainDomeGeo = createLowPolyHull(0.3, 0.24, 0.32, 6.6, 1, 0.86, 1.02, 0.04);
    const brainLobeGeo = createLowPolyHull(0.14, 0.16, 0.22, 7.4, 1);
    const cranialMawGeo = createLowPolyHull(0.18, 0.09, 0.2, 8.1, 0);
    const fangGeo = createFacetedCone(0.03, 0.1, 4);

    // Membros longos
    const shoulderGeo = createLowPolyHull(0.16, 0.14, 0.14, 8.8, 0);
    const upperArmGeo = createFacetedPrism(0.105, 0.088, 0.42, 6);
    const forearmGeo = createFacetedPrism(0.088, 0.072, 0.4, 6);
    const handGeo = createLowPolyHull(0.09, 0.1, 0.12, 9.5, 0);
    const clawGeo = createFacetedCone(0.032, 0.16, 4);

    const thighGeo = createFacetedPrism(0.125, 0.098, 0.42, 6);
    const shinGeo = createFacetedPrism(0.095, 0.075, 0.4, 6);
    const footGeo = createLowPolyHull(0.115, 0.07, 0.22, 10.2, 0);

    // Cotos / dano
    const stumpGeo = createFacetedPrism(0.095, 0.115, 0.14, 6);
    const femurGeo = createFacetedPrism(0.036, 0.044, 0.2, 5);
    const goreChunkGeo = createLowPolyHull(0.14, 0.11, 0.14, 11.4, 1);

    const disposables: Array<{ dispose: () => void }> = [
      skinMahoganyMat,
      skinCoreDarkMat,
      limbTanMat,
      brainExposedMat,
      boneMat,
      goreMat,
      pelvisGeo,
      spineGeo,
      chestGeo,
      ribPlateGeo,
      neckGeo,
      brainDomeGeo,
      brainLobeGeo,
      cranialMawGeo,
      fangGeo,
      shoulderGeo,
      upperArmGeo,
      forearmGeo,
      handGeo,
      clawGeo,
      thighGeo,
      shinGeo,
      footGeo,
      stumpGeo,
      femurGeo,
      goreChunkGeo,
    ];

    return {
      skinMahoganyMat,
      skinCoreDarkMat,
      limbTanMat,
      brainExposedMat,
      boneMat,
      goreMat,
      bodyMaterials,
      pelvisGeo,
      spineGeo,
      chestGeo,
      ribPlateGeo,
      neckGeo,
      brainDomeGeo,
      brainLobeGeo,
      cranialMawGeo,
      fangGeo,
      shoulderGeo,
      upperArmGeo,
      forearmGeo,
      handGeo,
      clawGeo,
      thighGeo,
      shinGeo,
      footGeo,
      stumpGeo,
      femurGeo,
      goreChunkGeo,
      disposables,
    };
  }, []);

  useEffect(() => {
    return () => {
      for (const item of assets.disposables) {
        item.dispose();
      }
    };
  }, [assets]);

  const baseScale: [number, number, number] =
    kind === "brute"
      ? [1.2, 1.21, 1.2]
      : kind === "crawler"
        ? [0.76, 0.70, 0.78]
        : [1, 1, 1];

  useFrame((_, dt) => {
    const clampedDt = Math.min(dt, 0.05);
    const strideRate = kind === "crawler" ? 6.8 : kind === "brute" ? 4.4 : 5.5;

    if (!fallen && !pinned) {
      animClockRef.current += clampedDt * (moving ? strideRate : 2.2);
    }
    if (attackAnimRef.current.elapsed < ATTACK_DURATION) {
      attackAnimRef.current.elapsed = Math.min(
        ATTACK_DURATION,
        attackAnimRef.current.elapsed + clampedDt
      );
    }
    if (spitAnimRef.current.elapsed < SPIT_DURATION) {
      spitAnimRef.current.elapsed = Math.min(SPIT_DURATION, spitAnimRef.current.elapsed + clampedDt);
    }

    const t = animClockRef.current + animation * 0.2;
    const p = pinned ? 0 : THREE.MathUtils.clamp(attackPulse, 0, 1);

    const atkActive = attackAnimRef.current.elapsed < ATTACK_DURATION;
    const spitActive = spitAnimRef.current.elapsed < SPIT_DURATION;
    const atkP = atkActive ? attackAnimRef.current.elapsed / ATTACK_DURATION : 0;
    const spitP = spitActive ? spitAnimRef.current.elapsed / SPIT_DURATION : 0;

    // Monstro 10 alterna HandAttack e HeadAttack (cabeçada) igual ao modo Ultra
    let armWindup = 0;
    let armSlash = 0;
    let spinePitch = 0;
    let neckHeadbutt = 0;

    if (atkActive && !fallen && !pinned) {
      const isHeadbutt = attackAnimRef.current.lastTrigger % 2 === 1;
      const windup = smoothPulse(atkP, 0.0, 0.25, 0.43);
      const strike = smoothPulse(atkP, 0.27, 0.49, 0.96);
      if (isHeadbutt) {
        spinePitch = -windup * 0.18 + strike * 0.34;
        neckHeadbutt = -windup * 0.22 + strike * 0.44;
        armWindup = windup * 0.22;
      } else {
        spinePitch = -windup * 0.1 + strike * 0.16;
        neckHeadbutt = -windup * 0.08 + strike * 0.12;
        armWindup = windup;
        armSlash = strike;
      }
    }

    if (spitActive && !fallen && !pinned) {
      const inhale = smoothPulse(spitP, 0.0, 0.28, 0.46);
      const blast = smoothPulse(spitP, 0.26, 0.48, 0.96);
      spinePitch += -inhale * 0.16 + blast * 0.16;
      neckHeadbutt += -inhale * 0.14 + blast * 0.12;
    }

    // Materiais (flash de dano + derretimento no chão)
    const clampedDissolve = THREE.MathUtils.clamp(dissolve, 0, 1);
    for (const entry of assets.bodyMaterials) {
      if (clampedDissolve > 0) {
        entry.mat.transparent = true;
        entry.mat.opacity = 1 - clampedDissolve;
      } else {
        entry.mat.transparent = false;
        entry.mat.opacity = 1;
      }

      if (p > 0.02) {
        entry.mat.emissive.set("#ff2a1a");
        entry.mat.emissiveIntensity = p * 0.95;
      } else {
        entry.mat.emissive.copy(entry.baseEmissive);
        entry.mat.emissiveIntensity = entry.baseEmissiveIntensity;
      }
    }

    // Raiz
    if (rootRef.current) {
      const meltSpread = 1 + clampedDissolve * 0.44;
      const meltFlatten = 1 - clampedDissolve * 0.86;
      rootRef.current.position.y = 0;
      rootRef.current.scale.set(
        baseScale[0] * meltSpread,
        baseScale[1] * meltFlatten,
        baseScale[2] * meltSpread
      );
    }

    // Quadril e coluna ereta
    if (hipsRef.current) {
      if (fallen) {
        hipsRef.current.position.set(0, 0.34, -0.05);
        hipsRef.current.rotation.set(Math.PI * 0.42, 0.08, -0.14);
      } else if (pinned) {
        hipsRef.current.position.set(0, 0.88, 0);
        hipsRef.current.rotation.set(0.12, 0, 0);
      } else {
        const bob = moving ? Math.abs(Math.sin(t)) * 0.05 : Math.sin(t * 0.8) * 0.012;
        hipsRef.current.position.set(0, 0.88 + bob, 0);
        hipsRef.current.rotation.set(
          moving ? 0.05 : 0.01,
          moving ? Math.sin(t) * 0.08 : 0,
          moving ? Math.sin(t) * 0.045 : 0
        );
      }
    }

    if (spineRef.current) {
      const sway = fallen || pinned ? 0 : moving ? Math.sin(t) * 0.09 : Math.sin(t * 0.7) * 0.03;
      spineRef.current.rotation.set(
        (pinned ? 0.14 : 0.08) + spinePitch * 0.5 + p * 0.22,
        sway * 0.5,
        sway
      );
    }

    if (chestRef.current) {
      const sway = fallen || pinned ? 0 : moving ? Math.sin(t - 0.5) * 0.08 : Math.sin(t * 0.7 - 0.5) * 0.025;
      chestRef.current.rotation.set(
        (pinned ? 0.12 : 0.1) + spinePitch * 0.5 + p * 0.16,
        -sway * 0.45,
        sway * 0.7
      );
    }

    if (neckRef.current) {
      neckRef.current.rotation.set(
        0.08 + neckHeadbutt + Math.sin(t * 0.9) * 0.04 + p * 0.14,
        moving ? Math.sin(t * 0.5) * 0.06 : 0,
        0
      );
    }
    if (neckStumpRef.current) {
      neckStumpRef.current.visible = headless;
    }

    if (brainCrownRef.current) {
      if (brokenHead && !headless) {
        brainCrownRef.current.visible = true;
        brainCrownRef.current.scale.set(0.88, 0.58, 0.76);
        brainCrownRef.current.rotation.set(0.25, 0.12, -0.45);
      } else {
        brainCrownRef.current.visible = !headless;
        brainCrownRef.current.scale.setScalar(headless ? 0.0001 : 1);
        brainCrownRef.current.rotation.set(0, 0, 0);
      }
    }
    if (brokenCrownRef.current) brokenCrownRef.current.visible = brokenHead && !headless;

    // Braços balançam e golpeiam para frente
    const armSwing = fallen ? 0 : moving ? Math.sin(t) * 0.34 : Math.sin(t * 0.6) * 0.08;
    if (leftArmRef.current) {
      leftArmRef.current.rotation.set(
        fallen ? 0.4 : -armSwing - armWindup * 0.45 + armSlash * 0.62 - p * 0.3,
        armSlash * 0.2,
        fallen ? 0.42 : 0.14 + armWindup * 0.22 - armSlash * 0.14 + p * 0.24
      );
    }
    if (leftForearmRef.current) {
      leftForearmRef.current.rotation.set(
        -0.36 + (moving ? Math.cos(t) * 0.14 : 0) - armWindup * 0.3 - armSlash * 0.3,
        0,
        -0.08
      );
    }
    if (leftHandRef.current) {
      leftHandRef.current.rotation.set(-armWindup * 0.16 + armSlash * 0.22, 0, 0);
    }

    if (rightArmRef.current) {
      rightArmRef.current.visible = !missingArm;
      if (!missingArm) {
        rightArmRef.current.rotation.set(
          fallen ? 0.45 : armSwing - armWindup * 0.45 + armSlash * 0.62 - p * 0.3,
          -armSlash * 0.2,
          fallen ? -0.42 : -0.14 - armWindup * 0.22 + armSlash * 0.14 - p * 0.24
        );
      }
    }
    if (rightForearmRef.current) {
      rightForearmRef.current.rotation.set(
        -0.36 - (moving ? Math.cos(t) * 0.14 : 0) - armWindup * 0.3 - armSlash * 0.3,
        0,
        0.08
      );
    }
    if (rightHandRef.current) {
      rightHandRef.current.rotation.set(-armWindup * 0.16 + armSlash * 0.22, 0, 0);
    }
    if (rightArmStumpRef.current) {
      rightArmStumpRef.current.visible = missingArm;
    }

    // Pernas (passada firme até Z=+0.41)
    const stride = fallen || pinned ? 0 : moving ? Math.sin(t) * 0.44 : 0;
    const lKnee = fallen ? 0.3 : moving ? Math.max(0, Math.sin(t + 0.55)) * 0.52 : 0.08;
    const rKnee = fallen ? 0.25 : moving ? Math.max(0, -Math.sin(t + 0.55)) * 0.52 : 0.08;

    if (leftThighRef.current) {
      leftThighRef.current.visible = !missingLeg;
      leftThighRef.current.rotation.set(-0.14 + stride, 0, 0.04);
    }
    if (leftLegStumpRef.current) {
      leftLegStumpRef.current.visible = missingLeg;
    }
    if (leftShinRef.current) {
      leftShinRef.current.rotation.set(0.24 + lKnee, 0, 0);
    }
    if (leftFootRef.current) {
      leftFootRef.current.rotation.set(-0.1 - stride * 0.28 - lKnee * 0.38, 0, 0);
    }

    if (rightThighRef.current) {
      rightThighRef.current.rotation.set(-0.14 - stride, 0, -0.04);
    }
    if (rightShinRef.current) {
      rightShinRef.current.rotation.set(0.24 + rKnee, 0, 0);
    }
    if (rightFootRef.current) {
      rightFootRef.current.rotation.set(-0.1 + stride * 0.28 - rKnee * 0.38, 0, 0);
    }
  });

  return (
    <group ref={rootRef} name="Monster10LowPolyRoot">
      <group ref={hipsRef} name="HipsGroup" position={[0, 0.88, 0]}>
        <mesh geometry={assets.pelvisGeo} material={assets.skinCoreDarkMat} castShadow receiveShadow />

        {/* Coto de perna arrancada */}
        <group ref={leftLegStumpRef} position={[0.23, -0.1, 0]} visible={false}>
          <mesh geometry={assets.stumpGeo} material={assets.goreMat} rotation={[0.1, 0, -0.12]} />
          <mesh geometry={assets.femurGeo} material={assets.boneMat} position={[0, -0.13, 0.02]} />
        </group>

        {/* Perna Esquerda */}
        <group ref={leftThighRef} name="LeftLegGroup" position={[0.23, -0.1, 0]}>
          <mesh
            geometry={assets.thighGeo}
            material={assets.limbTanMat}
            position={[0.03, -0.18, 0.03]}
            rotation={[-0.12, 0, -0.08]}
            castShadow
            receiveShadow
          />
          <group ref={leftShinRef} name="LeftShinGroup" position={[0.06, -0.36, 0.06]}>
            <mesh
              geometry={assets.shinGeo}
              material={assets.limbTanMat}
              position={[0, -0.18, 0.08]}
              rotation={[-0.36, 0, 0]}
              castShadow
              receiveShadow
            />
            <group ref={leftFootRef} name="LeftFootGroup" position={[0, -0.35, 0.16]}>
              <mesh geometry={assets.footGeo} material={assets.limbTanMat} position={[0, -0.05, 0.14]} castShadow receiveShadow />
              {([-0.05, 0, 0.05] as const).map((tx, idx) => (
                <mesh
                  key={`m10-lclaw-${idx}`}
                  geometry={assets.clawGeo}
                  material={assets.boneMat}
                  position={[tx, -0.07, 0.34]}
                  rotation={[Math.PI * 0.5, 0, 0]}
                />
              ))}
            </group>
          </group>
        </group>

        {/* Perna Direita */}
        <group ref={rightThighRef} name="RightLegGroup" position={[-0.23, -0.1, 0]}>
          <mesh
            geometry={assets.thighGeo}
            material={assets.limbTanMat}
            position={[-0.03, -0.18, 0.03]}
            rotation={[-0.12, 0, 0.08]}
            castShadow
            receiveShadow
          />
          <group ref={rightShinRef} name="RightShinGroup" position={[-0.06, -0.36, 0.06]}>
            <mesh
              geometry={assets.shinGeo}
              material={assets.limbTanMat}
              position={[0, -0.18, 0.08]}
              rotation={[-0.36, 0, 0]}
              castShadow
              receiveShadow
            />
            <group ref={rightFootRef} name="RightFootGroup" position={[0, -0.35, 0.16]}>
              <mesh geometry={assets.footGeo} material={assets.limbTanMat} position={[0, -0.05, 0.14]} castShadow receiveShadow />
              {([-0.05, 0, 0.05] as const).map((tx, idx) => (
                <mesh
                  key={`m10-rclaw-${idx}`}
                  geometry={assets.clawGeo}
                  material={assets.boneMat}
                  position={[tx, -0.07, 0.34]}
                  rotation={[Math.PI * 0.5, 0, 0]}
                />
              ))}
            </group>
          </group>
        </group>

        {/* GRUPO TRONCO ESGUIO */}
        <group ref={spineRef} name="SpineGroup" position={[0, 0.22, 0]}>
          <mesh geometry={assets.spineGeo} material={assets.skinCoreDarkMat} position={[0, 0.18, 0]} castShadow receiveShadow />

          <group ref={chestRef} name="ChestGroup" position={[0, 0.44, 0]}>
            <mesh geometry={assets.chestGeo} material={assets.skinMahoganyMat} position={[0, 0.14, 0]} castShadow receiveShadow />
            <mesh geometry={assets.ribPlateGeo} material={assets.goreMat} position={[0, 0.12, 0.18]} />

            {/* BRAÇO ESQUERDO */}
            <group ref={leftArmRef} name="LeftArmGroup" position={[0.34, 0.24, -0.04]}>
              <mesh geometry={assets.shoulderGeo} material={assets.skinMahoganyMat} castShadow />
              <mesh
                geometry={assets.upperArmGeo}
                material={assets.limbTanMat}
                position={[0.14, -0.16, 0.03]}
                rotation={[0.12, 0, 0.52]}
                castShadow
              />
              <group ref={leftForearmRef} name="LeftForearmGroup" position={[0.26, -0.34, 0.08]}>
                <mesh
                  geometry={assets.forearmGeo}
                  material={assets.limbTanMat}
                  position={[0.04, -0.18, 0.1]}
                  rotation={[-0.48, 0, -0.12]}
                  castShadow
                />
                <group ref={leftHandRef} name="LeftHandGroup" position={[0.08, -0.34, 0.2]}>
                  <mesh geometry={assets.handGeo} material={assets.skinMahoganyMat} castShadow />
                  {([-0.05, 0, 0.05] as const).map((cx, idx) => (
                    <mesh
                      key={`m10-lclaw-${idx}`}
                      geometry={assets.clawGeo}
                      material={assets.boneMat}
                      position={[cx, -0.08, 0.1]}
                      rotation={[Math.PI * 0.65, 0, 0]}
                    />
                  ))}
                </group>
              </group>
            </group>

            {/* COTO DE BRAÇO DIREITO */}
            <group ref={rightArmStumpRef} position={[-0.34, 0.24, -0.04]} visible={false}>
              <mesh geometry={assets.stumpGeo} material={assets.goreMat} rotation={[0, 0, -Math.PI / 2]} />
              <mesh geometry={assets.femurGeo} material={assets.boneMat} position={[-0.12, -0.02, 0]} rotation={[0, 0, Math.PI / 2]} />
            </group>

            {/* BRAÇO DIREITO */}
            <group ref={rightArmRef} name="RightArmGroup" position={[-0.34, 0.24, -0.04]}>
              <mesh geometry={assets.shoulderGeo} material={assets.skinMahoganyMat} castShadow />
              <mesh
                geometry={assets.upperArmGeo}
                material={assets.limbTanMat}
                position={[-0.14, -0.16, 0.03]}
                rotation={[0.12, 0, -0.52]}
                castShadow
              />
              <group ref={rightForearmRef} name="RightForearmGroup" position={[-0.26, -0.34, 0.08]}>
                <mesh
                  geometry={assets.forearmGeo}
                  material={assets.limbTanMat}
                  position={[-0.04, -0.18, 0.1]}
                  rotation={[-0.48, 0, 0.12]}
                  castShadow
                />
                <group ref={rightHandRef} name="RightHandGroup" position={[-0.08, -0.34, 0.2]}>
                  <mesh geometry={assets.handGeo} material={assets.skinMahoganyMat} castShadow />
                  {([-0.05, 0, 0.05] as const).map((cx, idx) => (
                    <mesh
                      key={`m10-rclaw-${idx}`}
                      geometry={assets.clawGeo}
                      material={assets.boneMat}
                      position={[cx, -0.08, 0.1]}
                      rotation={[Math.PI * 0.65, 0, 0]}
                    />
                  ))}
                </group>
              </group>
            </group>

            {/* PESCOÇO E CÚPULA CEREBRAL EXPOSTA */}
            <group ref={neckRef} name="NeckGroup" position={[0, 0.34, 0]}>
              <mesh geometry={assets.neckGeo} material={assets.skinMahoganyMat} position={[0, 0.14, 0]} castShadow />
              <mesh
                ref={neckStumpRef}
                geometry={assets.stumpGeo}
                material={assets.goreMat}
                position={[0, 0.24, 0]}
                visible={false}
              />

              <group ref={brainCrownRef} name="BrainCrownGroup" position={[0, 0.34, 0.02]}>
                <mesh geometry={assets.brainDomeGeo} material={assets.brainExposedMat} position={[0, 0.1, 0.04]} castShadow receiveShadow />
                <mesh geometry={assets.brainLobeGeo} material={assets.goreMat} position={[0.14, 0.16, 0.02]} />
                <mesh geometry={assets.brainLobeGeo} material={assets.goreMat} position={[-0.14, 0.16, 0.02]} />
                <mesh geometry={assets.cranialMawGeo} material={assets.skinCoreDarkMat} position={[0, -0.04, 0.2]} />
                {([-0.09, -0.03, 0.03, 0.09] as const).map((fx, idx) => (
                  <mesh
                    key={`m10-fang-${idx}`}
                    geometry={assets.fangGeo}
                    material={assets.boneMat}
                    position={[fx, -0.07, 0.34 - Math.abs(fx) * 0.3]}
                    rotation={[Math.PI, 0, 0]}
                  />
                ))}
                <group ref={brokenCrownRef} visible={false}>
                  <mesh geometry={assets.goreChunkGeo} material={assets.goreMat} position={[0.04, 0.22, 0.05]} />
                </group>
              </group>
            </group>
          </group>
        </group>
      </group>
    </group>
  );
}
