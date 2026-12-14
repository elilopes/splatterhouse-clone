import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { ProceduralMonsterKind } from "./MonsterProceduralCharacter";

export type Monster09LowPolyProps = {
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

const ARM_ATTACK_DURATION = 0.74;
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
        Math.sin(x * 5.0 + seed) *
        Math.cos(y * 4.8 + seed * 1.2) *
        Math.sin(z * 4.2 + seed * 0.9);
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

export default function Monster09LowPolyCharacter({
  kind = "brute",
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
}: Monster09LowPolyProps) {
  const rootRef = useRef<THREE.Group>(null);
  const hipsRef = useRef<THREE.Group>(null);
  const tailRef = useRef<THREE.Group>(null);
  const tailStumpRef = useRef<THREE.Mesh>(null);
  const spineRef = useRef<THREE.Group>(null);
  const chestRef = useRef<THREE.Group>(null);
  const neckRef = useRef<THREE.Group>(null);
  const headRef = useRef<THREE.Group>(null);
  const jawRef = useRef<THREE.Group>(null);
  const brokenSkullRef = useRef<THREE.Group>(null);
  const neckStumpRef = useRef<THREE.Mesh>(null);
  const leftEyeRef = useRef<THREE.Mesh>(null);
  const rightEyeRef = useRef<THREE.Mesh>(null);

  // Braços abertos de espectro flutuante (W ~2.79m)
  const leftArmRef = useRef<THREE.Group>(null);
  const leftForearmRef = useRef<THREE.Group>(null);
  const leftHandRef = useRef<THREE.Group>(null);
  const rightArmRef = useRef<THREE.Group>(null);
  const rightForearmRef = useRef<THREE.Group>(null);
  const rightHandRef = useRef<THREE.Group>(null);
  const rightArmStumpRef = useRef<THREE.Group>(null);

  const animClockRef = useRef(0);
  const attackAnimRef = useRef({ lastTrigger: 0, elapsed: ARM_ATTACK_DURATION + 1 });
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
    // Paleta fiel extraída da textura WebP de splatter-monstro09.glb
    const fleshDarkMat = new THREE.MeshStandardMaterial({
      color: "#4d1311",
      roughness: 0.82,
      metalness: 0.05,
      flatShading: true,
    });
    const fleshCrimsonMat = new THREE.MeshStandardMaterial({
      color: "#6b1f1c",
      roughness: 0.78,
      metalness: 0.05,
      flatShading: true,
    });
    const crestCoralMat = new THREE.MeshStandardMaterial({
      color: "#993c34",
      roughness: 0.74,
      metalness: 0.06,
      flatShading: true,
    });
    const mawDarkMat = new THREE.MeshStandardMaterial({
      color: "#220505",
      roughness: 0.9,
      metalness: 0.03,
      flatShading: true,
    });
    const boneMat = new THREE.MeshStandardMaterial({
      color: "#d9c2a3",
      roughness: 0.56,
      metalness: 0.06,
      flatShading: true,
    });
    const eyeMat = new THREE.MeshStandardMaterial({
      color: "#ff9b38",
      emissive: "#d93b00",
      emissiveIntensity: 0.85,
      roughness: 0.25,
      flatShading: true,
    });
    const goreMat = new THREE.MeshStandardMaterial({
      color: "#7c0a12",
      emissive: "#280205",
      emissiveIntensity: 0.3,
      roughness: 0.42,
      flatShading: true,
    });

    const bodyMaterials: MaterialEntry[] = [
      fleshDarkMat,
      fleshCrimsonMat,
      crestCoralMat,
      mawDarkMat,
      boneMat,
      eyeMat,
      goreMat,
    ].map((mat) => ({
      mat,
      baseEmissive: mat.emissive.clone(),
      baseEmissiveIntensity: mat.emissiveIntensity,
    }));

    // Silhueta ampla nos ombros afunilando para cauda flutuante sem pernas
    const pelvisGeo = createLowPolyHull(0.36, 0.28, 0.32, 1.3, 1, 1.24, 0.58, -0.05);
    const tailUpperGeo = createFacetedPrism(0.24, 0.13, 0.42, 6);
    const tailTipGeo = createFacetedCone(0.13, 0.38, 5);
    const spineGeo = createLowPolyHull(0.46, 0.34, 0.36, 2.7, 1, 1.2, 0.82, 0.06);
    const chestGeo = createLowPolyHull(0.68, 0.4, 0.44, 4.1, 1, 1.06, 0.92, 0.12);
    const backCrestGeo = createLowPolyHull(0.46, 0.3, 0.34, 5.2, 1, 0.82, 1.1, -0.08);
    const neckGeo = createFacetedPrism(0.24, 0.34, 0.36, 6);

    // Cabeça larga com crista alta (Y até 2.35m) e mandíbula articulada
    const skullGeo = createLowPolyHull(0.36, 0.3, 0.4, 6.4, 1, 0.84, 1.06, 0.06);
    const crestHornGeo = createFacetedCone(0.08, 0.24, 4);
    const lowerJawGeo = createLowPolyHull(0.29, 0.12, 0.33, 7.5, 1, 0.92, 0.8);
    const fangGeo = createFacetedCone(0.036, 0.13, 4);
    const eyeGeo = new THREE.OctahedronGeometry(0.056, 0);

    // Braços muito largos e garras longas
    const shoulderGeo = createLowPolyHull(0.26, 0.24, 0.24, 8.2, 0);
    const upperArmGeo = createFacetedPrism(0.17, 0.135, 0.52, 6);
    const forearmGeo = createFacetedPrism(0.135, 0.105, 0.58, 6);
    const handGeo = createLowPolyHull(0.14, 0.12, 0.18, 9.1, 0);
    const clawGeo = createFacetedCone(0.044, 0.24, 4);

    // Cotos / dano
    const stumpGeo = createFacetedPrism(0.11, 0.13, 0.14, 6);
    const femurGeo = createFacetedPrism(0.04, 0.048, 0.2, 5);
    const brainGeo = createLowPolyHull(0.16, 0.12, 0.16, 10.3, 1);

    const disposables: Array<{ dispose: () => void }> = [
      fleshDarkMat,
      fleshCrimsonMat,
      crestCoralMat,
      mawDarkMat,
      boneMat,
      eyeMat,
      goreMat,
      pelvisGeo,
      tailUpperGeo,
      tailTipGeo,
      spineGeo,
      chestGeo,
      backCrestGeo,
      neckGeo,
      skullGeo,
      crestHornGeo,
      lowerJawGeo,
      fangGeo,
      eyeGeo,
      shoulderGeo,
      upperArmGeo,
      forearmGeo,
      handGeo,
      clawGeo,
      stumpGeo,
      femurGeo,
      brainGeo,
    ];

    return {
      fleshDarkMat,
      fleshCrimsonMat,
      crestCoralMat,
      mawDarkMat,
      boneMat,
      eyeMat,
      goreMat,
      bodyMaterials,
      pelvisGeo,
      tailUpperGeo,
      tailTipGeo,
      spineGeo,
      chestGeo,
      backCrestGeo,
      neckGeo,
      skullGeo,
      crestHornGeo,
      lowerJawGeo,
      fangGeo,
      eyeGeo,
      shoulderGeo,
      upperArmGeo,
      forearmGeo,
      handGeo,
      clawGeo,
      stumpGeo,
      femurGeo,
      brainGeo,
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
      ? [1.18, 1.18, 1.18]
      : kind === "crawler"
        ? [0.72, 0.70, 0.74]
        : [1, 1, 1];

  useFrame((_, dt) => {
    const clampedDt = Math.min(dt, 0.05);
    const speedRate = kind === "crawler" ? 5.6 : 4.2;

    if (!fallen && !pinned) {
      animClockRef.current += clampedDt * (moving ? speedRate : 2.3);
    }
    if (attackAnimRef.current.elapsed < ARM_ATTACK_DURATION) {
      attackAnimRef.current.elapsed = Math.min(
        ARM_ATTACK_DURATION,
        attackAnimRef.current.elapsed + clampedDt
      );
    }
    if (spitAnimRef.current.elapsed < SPIT_DURATION) {
      spitAnimRef.current.elapsed = Math.min(SPIT_DURATION, spitAnimRef.current.elapsed + clampedDt);
    }

    const t = animClockRef.current + animation * 0.25;
    const p = pinned ? 0 : THREE.MathUtils.clamp(attackPulse, 0, 1);

    const atkActive = attackAnimRef.current.elapsed < ARM_ATTACK_DURATION;
    const spitActive = spitAnimRef.current.elapsed < SPIT_DURATION;
    const atkP = atkActive ? attackAnimRef.current.elapsed / ARM_ATTACK_DURATION : 0;
    const spitP = spitActive ? spitAnimRef.current.elapsed / SPIT_DURATION : 0;

    let armWindup = 0;
    let armSlash = 0;
    let spinePitch = 0;
    let jawOpen = 0.14 + Math.sin(t * 0.9) * 0.06;

    if (atkActive && !fallen && !pinned) {
      armWindup = smoothPulse(atkP, 0.0, 0.25, 0.44);
      armSlash = smoothPulse(atkP, 0.27, 0.5, 0.96);
      spinePitch = -armWindup * 0.14 + armSlash * 0.22;
      jawOpen = Math.max(jawOpen, armWindup * 0.3 + armSlash * 0.28);
    }

    if (spitActive && !fallen && !pinned) {
      const inhale = smoothPulse(spitP, 0.0, 0.28, 0.46);
      const blast = smoothPulse(spitP, 0.26, 0.48, 0.96);
      jawOpen = Math.max(jawOpen, Math.max(inhale * 0.8, blast) * 0.44);
      spinePitch += -inhale * 0.16 + blast * 0.18;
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
      const meltSpread = 1 + clampedDissolve * 0.46;
      const meltFlatten = 1 - clampedDissolve * 0.86;
      rootRef.current.position.y = 0;
      rootRef.current.scale.set(
        baseScale[0] * meltSpread,
        baseScale[1] * meltFlatten,
        baseScale[2] * meltSpread
      );
    }

    // Flutuação sem pernas + cauda fantasmagórica (Float / Idle)
    if (hipsRef.current) {
      if (fallen) {
        hipsRef.current.position.set(0, 0.34, -0.06);
        hipsRef.current.rotation.set(Math.PI * 0.43, 0.1, -0.14);
      } else if (pinned) {
        hipsRef.current.position.set(0, 0.72, -0.1);
        hipsRef.current.rotation.set(0.12, 0, 0);
      } else {
        const hover = 0.2 + Math.sin(t * 1.35) * 0.08 + (moving ? Math.sin(t * 2.2) * 0.04 : 0);
        hipsRef.current.position.set(0, 0.68 + hover, -0.1);
        hipsRef.current.rotation.set(
          moving ? 0.14 : 0.05,
          moving ? Math.sin(t * 0.9) * 0.1 : Math.sin(t * 0.5) * 0.05,
          Math.sin(t * 0.7) * 0.04
        );
      }
    }

    if (tailRef.current) {
      tailRef.current.visible = !missingLeg;
      tailRef.current.rotation.set(
        (moving ? 0.22 : 0.1) + Math.sin(t * 1.5) * 0.1,
        Math.sin(t * 1.1) * 0.14,
        Math.cos(t * 0.9) * 0.06
      );
    }
    if (tailStumpRef.current) {
      tailStumpRef.current.visible = missingLeg;
    }

    if (spineRef.current) {
      const sway = fallen || pinned ? 0 : Math.sin(t * 0.9) * (moving ? 0.09 : 0.04);
      spineRef.current.rotation.set(0.08 + spinePitch * 0.5 + p * 0.22, sway * 0.45, sway);
    }

    if (chestRef.current) {
      const sway = fallen || pinned ? 0 : Math.sin(t * 0.9 - 0.5) * (moving ? 0.07 : 0.035);
      chestRef.current.rotation.set(0.14 + spinePitch * 0.5 + p * 0.16, -sway * 0.4, sway * 0.7);
    }

    if (neckRef.current) {
      neckRef.current.rotation.set(0.16 + spinePitch * 0.35 + p * 0.14, 0, 0);
    }
    if (neckStumpRef.current) {
      neckStumpRef.current.visible = headless;
    }

    if (headRef.current) {
      if (brokenHead && !headless) {
        headRef.current.visible = true;
        headRef.current.scale.set(0.88, 0.58, 0.76);
        headRef.current.rotation.set(0.28, 0.12, -0.45);
      } else {
        headRef.current.visible = !headless;
        headRef.current.scale.setScalar(headless ? 0.0001 : 1);
        headRef.current.rotation.set(
          Math.sin(t * 1.1) * 0.06 + spinePitch * 0.5 - p * 0.16,
          Math.sin(t * 0.55) * 0.08,
          0
        );
      }
    }
    if (brokenSkullRef.current) brokenSkullRef.current.visible = brokenHead && !headless;
    if (rightEyeRef.current) rightEyeRef.current.visible = !brokenHead;
    if (leftEyeRef.current) leftEyeRef.current.scale.setScalar(brokenHead ? 0.65 : 1);
    if (jawRef.current) {
      jawRef.current.rotation.x = fallen ? 0.24 : jawOpen;
    }

    // Braços grandes em pose predatória flutuante + golpe amplo
    const armFloat = fallen ? 0 : Math.sin(t * 1.1) * (moving ? 0.16 : 0.08);
    if (leftArmRef.current) {
      leftArmRef.current.rotation.set(
        fallen ? 0.4 : -0.14 - armFloat - armWindup * 0.44 + armSlash * 0.64 - p * 0.32,
        0.18 + armSlash * 0.26,
        fallen ? 0.55 : 0.24 + armWindup * 0.28 - armSlash * 0.2 + p * 0.24
      );
    }
    if (leftForearmRef.current) {
      leftForearmRef.current.rotation.set(
        -0.55 + Math.cos(t * 1.1) * 0.08 - armWindup * 0.24 - armSlash * 0.34,
        0.16,
        -0.14 + armSlash * 0.18
      );
    }
    if (leftHandRef.current) {
      leftHandRef.current.rotation.set(-armWindup * 0.18 + armSlash * 0.24, 0, 0);
    }

    if (rightArmRef.current) {
      rightArmRef.current.visible = !missingArm;
      if (!missingArm) {
        rightArmRef.current.rotation.set(
          fallen ? 0.45 : -0.14 + armFloat - armWindup * 0.44 + armSlash * 0.64 - p * 0.32,
          -0.18 - armSlash * 0.26,
          fallen ? -0.55 : -0.24 - armWindup * 0.28 + armSlash * 0.2 - p * 0.24
        );
      }
    }
    if (rightForearmRef.current) {
      rightForearmRef.current.rotation.set(
        -0.55 - Math.cos(t * 1.1) * 0.08 - armWindup * 0.24 - armSlash * 0.34,
        -0.16,
        0.14 - armSlash * 0.18
      );
    }
    if (rightHandRef.current) {
      rightHandRef.current.rotation.set(-armWindup * 0.18 + armSlash * 0.24, 0, 0);
    }
    if (rightArmStumpRef.current) {
      rightArmStumpRef.current.visible = missingArm;
    }
  });

  return (
    <group ref={rootRef} name="Monster09LowPolyRoot">
      <group ref={hipsRef} name="HipsGroup" position={[0, 0.86, -0.1]}>
        <mesh geometry={assets.pelvisGeo} material={assets.fleshDarkMat} castShadow receiveShadow />

        {/* CAUDA FLUTUANTE (FloatingTail) */}
        <mesh
          ref={tailStumpRef}
          geometry={assets.stumpGeo}
          material={assets.goreMat}
          position={[0.04, -0.2, -0.06]}
          visible={false}
        />
        <group ref={tailRef} name="FloatingTailGroup" position={[0.06, -0.16, -0.06]}>
          <mesh
            geometry={assets.tailUpperGeo}
            material={assets.fleshDarkMat}
            position={[0.12, -0.16, -0.08]}
            rotation={[-0.36, 0, 0.48]}
            castShadow
          />
          <mesh
            geometry={assets.tailTipGeo}
            material={assets.crestCoralMat}
            position={[0.26, -0.4, -0.18]}
            rotation={[Math.PI + 0.36, 0, -0.35]}
          />
        </group>

        {/* GRUPO TRONCO LARGO */}
        <group ref={spineRef} name="SpineGroup" position={[0, 0.28, -0.04]}>
          <mesh geometry={assets.spineGeo} material={assets.fleshDarkMat} position={[0, 0.16, 0]} castShadow receiveShadow />

          <group ref={chestRef} name="ChestGroup" position={[0, 0.42, 0.02]}>
            <mesh geometry={assets.chestGeo} material={assets.fleshCrimsonMat} position={[0, 0.14, 0.02]} castShadow receiveShadow />
            <mesh geometry={assets.backCrestGeo} material={assets.crestCoralMat} position={[0, 0.2, -0.24]} castShadow />

            {/* BRAÇO ESQUERDO AMPLO */}
            <group ref={leftArmRef} name="LeftArmGroup" position={[0.66, 0.18, 0.02]}>
              <mesh geometry={assets.shoulderGeo} material={assets.crestCoralMat} castShadow />
              <mesh
                geometry={assets.upperArmGeo}
                material={assets.fleshCrimsonMat}
                position={[0.24, -0.16, 0.06]}
                rotation={[0.24, 0, 0.85]}
                castShadow
              />
              <group ref={leftForearmRef} name="LeftForearmGroup" position={[0.42, -0.32, 0.16]}>
                <mesh
                  geometry={assets.forearmGeo}
                  material={assets.fleshDarkMat}
                  position={[-0.02, 0.18, 0.24]}
                  rotation={[0.76, 0, 0.12]}
                  castShadow
                />
                <group ref={leftHandRef} name="LeftHandGroup" position={[-0.04, 0.38, 0.48]}>
                  <mesh geometry={assets.handGeo} material={assets.fleshCrimsonMat} castShadow />
                  {([-0.08, 0, 0.08] as const).map((cx, idx) => (
                    <mesh
                      key={`m9-lclaw-${idx}`}
                      geometry={assets.clawGeo}
                      material={assets.boneMat}
                      position={[cx, -0.02, 0.18]}
                      rotation={[Math.PI * 0.56, 0, 0]}
                    />
                  ))}
                </group>
              </group>
            </group>

            {/* COTO DE BRAÇO DIREITO */}
            <group ref={rightArmStumpRef} position={[-0.66, 0.18, 0.02]} visible={false}>
              <mesh geometry={assets.stumpGeo} material={assets.goreMat} rotation={[0, 0, -Math.PI / 2]} />
              <mesh geometry={assets.femurGeo} material={assets.boneMat} position={[-0.14, -0.02, 0]} rotation={[0, 0, Math.PI / 2]} />
            </group>

            {/* BRAÇO DIREITO AMPLO */}
            <group ref={rightArmRef} name="RightArmGroup" position={[-0.66, 0.18, 0.02]}>
              <mesh geometry={assets.shoulderGeo} material={assets.crestCoralMat} castShadow />
              <mesh
                geometry={assets.upperArmGeo}
                material={assets.fleshCrimsonMat}
                position={[-0.24, -0.16, 0.06]}
                rotation={[0.24, 0, -0.85]}
                castShadow
              />
              <group ref={rightForearmRef} name="RightForearmGroup" position={[-0.42, -0.32, 0.16]}>
                <mesh
                  geometry={assets.forearmGeo}
                  material={assets.fleshDarkMat}
                  position={[0.02, 0.18, 0.24]}
                  rotation={[0.76, 0, -0.12]}
                  castShadow
                />
                <group ref={rightHandRef} name="RightHandGroup" position={[0.04, 0.38, 0.48]}>
                  <mesh geometry={assets.handGeo} material={assets.fleshCrimsonMat} castShadow />
                  {([-0.08, 0, 0.08] as const).map((cx, idx) => (
                    <mesh
                      key={`m9-rclaw-${idx}`}
                      geometry={assets.clawGeo}
                      material={assets.boneMat}
                      position={[cx, -0.02, 0.18]}
                      rotation={[Math.PI * 0.56, 0, 0]}
                    />
                  ))}
                </group>
              </group>
            </group>

            {/* PESCOÇO E CABEÇA COM MANDÍBULA */}
            <group ref={neckRef} name="NeckGroup" position={[0, 0.32, 0.16]}>
              <mesh geometry={assets.neckGeo} material={assets.fleshCrimsonMat} position={[0, 0.04, 0.08]} rotation={[0.78, 0, 0]} castShadow />
              <mesh
                ref={neckStumpRef}
                geometry={assets.stumpGeo}
                material={assets.goreMat}
                position={[0, 0.08, 0.16]}
                rotation={[0.6, 0, 0]}
                visible={false}
              />

              <group ref={headRef} name="HeadGroup" position={[0, 0.08, 0.26]}>
                <mesh geometry={assets.skullGeo} material={assets.crestCoralMat} position={[0, 0.08, 0.14]} castShadow receiveShadow />
                {([-0.14, 0, 0.14] as const).map((hx, idx) => (
                  <mesh
                    key={`m9-crest-${idx}`}
                    geometry={assets.crestHornGeo}
                    material={assets.crestCoralMat}
                    position={[hx, 0.34 - Math.abs(hx) * 0.3, 0.02]}
                    rotation={[-0.36, 0, -hx * 0.9]}
                  />
                ))}

                <mesh ref={leftEyeRef} geometry={assets.eyeGeo} material={assets.eyeMat} position={[0.16, 0.1, 0.42]} />
                <mesh ref={rightEyeRef} geometry={assets.eyeGeo} material={assets.eyeMat} position={[-0.16, 0.1, 0.42]} />

                {([-0.14, -0.05, 0.05, 0.14] as const).map((fx, idx) => (
                  <mesh
                    key={`m9-ufang-${idx}`}
                    geometry={assets.fangGeo}
                    material={assets.boneMat}
                    position={[fx, -0.1, 0.44 - Math.abs(fx) * 0.3]}
                    rotation={[Math.PI, 0, 0]}
                  />
                ))}

                <group ref={jawRef} name="LowerJawGroup" position={[0, -0.14, 0.12]}>
                  <mesh geometry={assets.lowerJawGeo} material={assets.mawDarkMat} position={[0, -0.04, 0.22]} castShadow />
                  {([-0.1, 0, 0.1] as const).map((fx, idx) => (
                    <mesh
                      key={`m9-lfang-${idx}`}
                      geometry={assets.fangGeo}
                      material={assets.boneMat}
                      position={[fx, 0.07, 0.42 - Math.abs(fx) * 0.25]}
                      scale={[0.85, 0.85, 0.85]}
                    />
                  ))}
                </group>

                <group ref={brokenSkullRef} visible={false}>
                  <mesh geometry={assets.brainGeo} material={assets.goreMat} position={[0.04, 0.24, 0.1]} />
                </group>
              </group>
            </group>
          </group>
        </group>
      </group>
    </group>
  );
}
