import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { ProceduralMonsterKind } from "./MonsterProceduralCharacter";

export type Monster07LowPolyProps = {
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
  chainedPull?: boolean;
};

type MaterialEntry = {
  mat: THREE.MeshStandardMaterial;
  baseEmissive: THREE.Color;
  baseEmissiveIntensity: number;
};

const ATTACK_DURATION = 0.78;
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
        Math.sin(x * 4.8 + seed) *
        Math.cos(y * 5.2 + seed * 1.3) *
        Math.sin(z * 4.4 + seed * 0.7);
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

export default function Monster07LowPolyCharacter({
  kind = "crawler",
  headless = false,
  missingArm = false,
  missingLeg = false,
  brokenHead = false,
  pinned = false,
  dissolve = 0,
  animation = 0,
  moving = true,
  fallen = false,
  attackPulse = 0,
  biteTrigger = 0,
  spitTrigger = 0,
}: Monster07LowPolyProps) {
  const rootRef = useRef<THREE.Group>(null);
  const hipsRef = useRef<THREE.Group>(null);
  const spineRef = useRef<THREE.Group>(null);
  const chestRef = useRef<THREE.Group>(null);
  const neckRef = useRef<THREE.Group>(null);
  const headRef = useRef<THREE.Group>(null);
  const jawRef = useRef<THREE.Group>(null);

  const leftArmRef = useRef<THREE.Group>(null);
  const leftForearmRef = useRef<THREE.Group>(null);
  const leftHandRef = useRef<THREE.Group>(null);
  const rightArmRef = useRef<THREE.Group>(null);
  const rightForearmRef = useRef<THREE.Group>(null);
  const rightHandRef = useRef<THREE.Group>(null);

  const leftLegRef = useRef<THREE.Group>(null);
  const leftKneeRef = useRef<THREE.Group>(null);
  const leftFootRef = useRef<THREE.Group>(null);
  const rightLegRef = useRef<THREE.Group>(null);
  const rightKneeRef = useRef<THREE.Group>(null);
  const rightFootRef = useRef<THREE.Group>(null);

  const neckStumpRef = useRef<THREE.Mesh>(null);
  const brokenSkullRef = useRef<THREE.Group>(null);
  const armStumpRef = useRef<THREE.Group>(null);
  const legStumpRef = useRef<THREE.Group>(null);
  const leftEyeRef = useRef<THREE.Mesh>(null);
  const rightEyeRef = useRef<THREE.Mesh>(null);

  const animClockRef = useRef(animation);
  const attackAnimRef = useRef({ lastTrigger: biteTrigger, elapsed: ATTACK_DURATION });
  const spitAnimRef = useRef({ lastTrigger: spitTrigger, elapsed: SPIT_DURATION });

  if (biteTrigger !== attackAnimRef.current.lastTrigger) {
    attackAnimRef.current.lastTrigger = biteTrigger;
    if (biteTrigger > 0) attackAnimRef.current.elapsed = 0;
  }
  if (spitTrigger !== spitAnimRef.current.lastTrigger) {
    spitAnimRef.current.lastTrigger = spitTrigger;
    if (spitTrigger > 0) spitAnimRef.current.elapsed = 0;
  }

  const assets = useMemo(() => {
    const tintMul = kind === "brute" ? 0.94 : kind === "spitter" ? 1.04 : 1.0;

    const makeMat = (hex: string, roughness: number, metalness = 0.04) =>
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(hex).multiplyScalar(tintMul),
        roughness,
        metalness,
        flatShading: true,
      });

    // Paleta real extraída do splatter-monstro07.glb (couro terroso, corcunda ocre-osso e peito escuro)
    const skinEarthyMat = makeMat("#5e4729", 0.8);
    const headHideMat = makeMat("#6c5131", 0.76);
    const humpOchreMat = makeMat("#846b46", 0.74);
    const chestDarkMat = makeMat("#4a2b19", 0.84);
    const shadowCreviceMat = makeMat("#2a1505", 0.86);
    const boneClawMat = new THREE.MeshStandardMaterial({
      color: "#ceac71",
      roughness: 0.5,
      flatShading: true,
    });
    const eyeMat = new THREE.MeshStandardMaterial({
      color: "#ff6e24",
      emissive: "#b82e06",
      emissiveIntensity: 1.25,
      roughness: 0.22,
      flatShading: true,
    });
    const goreMat = new THREE.MeshStandardMaterial({
      color: "#6e0c18",
      roughness: 0.3,
      flatShading: true,
    });

    const bodyMaterials: MaterialEntry[] = [
      skinEarthyMat,
      headHideMat,
      humpOchreMat,
      chestDarkMat,
      shadowCreviceMat,
      boneClawMat,
      goreMat,
    ].map((mat) => ({
      mat,
      baseEmissive: mat.emissive.clone(),
      baseEmissiveIntensity: mat.emissiveIntensity,
    }));

    // Geometrias low-poly fiéis às proporções do splatter-monstro07.glb (corcunda proeminente e pernas flexionadas)
    const pelvisGeo = createLowPolyHull(0.46, 0.25, 0.36, 1.4, 1, 1.08, 0.86, 0);
    const spineGeo = createLowPolyHull(0.48, 0.32, 0.4, 2.3, 1, 1.06, 0.96, -0.06);
    const chestGeo = createLowPolyHull(0.5, 0.36, 0.44, 3.1, 1, 0.94, 1.06, -0.08);
    const humpGeo = createLowPolyHull(0.44, 0.42, 0.42, 4.2, 1, 0.78, 1.08, -0.14);
    const humpRidgeGeo = createFacetedCone(0.14, 0.34, 4);
    const neckGeo = createFacetedPrism(0.24, 0.3, 0.24, 6);

    // Cabeça baixa / crânio largo
    const skullGeo = createLowPolyHull(0.32, 0.27, 0.34, 5.1, 1, 0.85, 1.04, 0.04);
    const browGeo = createLowPolyHull(0.28, 0.1, 0.2, 5.8, 0);
    const jawGeo = createLowPolyHull(0.24, 0.12, 0.28, 6.4, 0);
    const fangGeo = createFacetedCone(0.03, 0.11, 4);
    const eyeGeo = createLowPolyHull(0.055, 0.045, 0.048, 7.2, 0);

    // Braços musculosos com antebraços projetados para arranhar
    const shoulderGeo = createLowPolyHull(0.22, 0.2, 0.22, 7.9, 0);
    const upperArmGeo = createFacetedPrism(0.14, 0.12, 0.36, 6);
    const forearmGeo = createFacetedPrism(0.13, 0.1, 0.46, 6);
    const handGeo = createLowPolyHull(0.11, 0.09, 0.14, 8.5, 0);
    const clawGeo = createFacetedCone(0.035, 0.2, 4);

    // Pernas permanentemente flexionadas e pés largos
    const thighGeo = createFacetedPrism(0.19, 0.16, 0.42, 6);
    const shinGeo = createFacetedPrism(0.15, 0.12, 0.44, 6);
    const footPadGeo = createLowPolyHull(0.2, 0.09, 0.28, 9.3, 0, 0.84, 1.06, 0.04);

    // Gore
    const stumpGeo = createFacetedPrism(0.16, 0.22, 0.14, 6);
    const brainGeo = createLowPolyHull(0.2, 0.14, 0.19, 10.1, 0);

    const disposables: Array<{ dispose: () => void }> = [
      skinEarthyMat,
      headHideMat,
      humpOchreMat,
      chestDarkMat,
      shadowCreviceMat,
      boneClawMat,
      eyeMat,
      goreMat,
      pelvisGeo,
      spineGeo,
      chestGeo,
      humpGeo,
      humpRidgeGeo,
      neckGeo,
      skullGeo,
      browGeo,
      jawGeo,
      fangGeo,
      eyeGeo,
      shoulderGeo,
      upperArmGeo,
      forearmGeo,
      handGeo,
      clawGeo,
      thighGeo,
      shinGeo,
      footPadGeo,
      stumpGeo,
      brainGeo,
    ];

    return {
      skinEarthyMat,
      headHideMat,
      humpOchreMat,
      chestDarkMat,
      shadowCreviceMat,
      boneClawMat,
      eyeMat,
      goreMat,
      bodyMaterials,
      pelvisGeo,
      spineGeo,
      chestGeo,
      humpGeo,
      humpRidgeGeo,
      neckGeo,
      skullGeo,
      browGeo,
      jawGeo,
      fangGeo,
      eyeGeo,
      shoulderGeo,
      upperArmGeo,
      forearmGeo,
      handGeo,
      clawGeo,
      thighGeo,
      shinGeo,
      footPadGeo,
      stumpGeo,
      brainGeo,
      disposables,
    };
  }, [kind]);

  useEffect(() => {
    return () => {
      for (const item of assets.disposables) {
        item.dispose();
      }
    };
  }, [assets]);

  const baseScale: [number, number, number] =
    kind === "brute"
      ? [1.22, 1.21, 1.22]
      : kind === "crawler"
        ? [0.78, 0.7, 0.82]
        : [1, 1, 1];

  useFrame((_, dt) => {
    const clampedDt = Math.min(dt, 0.05);
    const strideRate = kind === "crawler" ? 6.6 : kind === "brute" ? 4.2 : 5.2;

    if (!fallen && !pinned) {
      animClockRef.current += clampedDt * (moving ? strideRate : 1.35);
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

    const t = animClockRef.current;
    const p = pinned ? 0 : THREE.MathUtils.clamp(attackPulse, 0, 1);

    const atkActive = attackAnimRef.current.elapsed < ATTACK_DURATION;
    const spitActive = spitAnimRef.current.elapsed < SPIT_DURATION;
    const atkP = atkActive ? attackAnimRef.current.elapsed / ATTACK_DURATION : 0;
    const spitP = spitActive ? spitAnimRef.current.elapsed / SPIT_DURATION : 0;

    // Monstro 07 alterna arranhão com a mão (HandAttack) e cabeçada (HeadAttack)
    let armWindup = 0;
    let armSlash = 0;
    let headbuttPitch = 0;
    let spinePitch = 0;
    let jawOpen = 0.08 + Math.sin(t * 0.75) * 0.05;

    if (atkActive && !fallen && !pinned) {
      const isHeadbutt = attackAnimRef.current.lastTrigger % 2 === 1;
      const windup = smoothPulse(atkP, 0.0, 0.26, 0.44);
      const strike = smoothPulse(atkP, 0.28, 0.5, 0.96);
      if (isHeadbutt) {
        spinePitch = -windup * 0.2 + strike * 0.34;
        headbuttPitch = -windup * 0.24 + strike * 0.46;
        armWindup = windup * 0.22;
      } else {
        armWindup = windup;
        armSlash = strike;
        spinePitch = -windup * 0.1 + strike * 0.16;
        headbuttPitch = -windup * 0.08 + strike * 0.12;
        jawOpen = Math.max(jawOpen, windup * 0.24 + strike * 0.26);
      }
    }

    if (spitActive && !fallen && !pinned) {
      const inhale = smoothPulse(spitP, 0.0, 0.28, 0.46);
      const blast = smoothPulse(spitP, 0.26, 0.48, 0.96);
      jawOpen = Math.max(jawOpen, Math.max(inhale * 0.8, blast) * 0.38);
      spinePitch += -inhale * 0.15 + blast * 0.14;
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
      const meltSpread = 1 + clampedDissolve * 0.48;
      const meltFlatten = 1 - clampedDissolve * 0.86;
      rootRef.current.position.y = 0;
      rootRef.current.scale.set(
        baseScale[0] * meltSpread,
        baseScale[1] * meltFlatten,
        baseScale[2] * meltSpread
      );
    }

    // Quadril e Tronco corcunda
    if (hipsRef.current) {
      if (fallen) {
        hipsRef.current.position.set(0, 0.34, -0.14);
        hipsRef.current.rotation.set(Math.PI * 0.43, 0.12, -0.16);
      } else if (pinned) {
        hipsRef.current.position.set(0, 0.89, -0.2);
        hipsRef.current.rotation.set(0.14, 0, 0);
      } else {
        const bob = moving ? Math.abs(Math.sin(t)) * 0.05 : Math.sin(t * 0.8) * 0.012;
        hipsRef.current.position.set(0, 0.89 + bob, -0.2);
        hipsRef.current.rotation.set(
          moving ? 0.06 : 0.02,
          moving ? Math.sin(t) * 0.08 : 0,
          moving ? Math.sin(t) * 0.045 : 0
        );
      }
    }

    if (spineRef.current) {
      const sway = fallen || pinned ? 0 : moving ? Math.sin(t) * 0.09 : Math.sin(t * 0.7) * 0.03;
      spineRef.current.rotation.set(
        (pinned ? 0.16 : 0.12) + spinePitch * 0.5 + p * 0.2,
        sway * 0.5,
        sway
      );
    }

    if (chestRef.current) {
      const sway = fallen || pinned ? 0 : moving ? Math.sin(t - 0.5) * 0.08 : Math.sin(t * 0.7 - 0.5) * 0.025;
      chestRef.current.rotation.set(
        (pinned ? 0.18 : 0.22) + spinePitch * 0.55 + p * 0.16,
        -sway * 0.45,
        sway * 0.7
      );
    }

    if (neckRef.current) {
      neckRef.current.rotation.set(0.16 + headbuttPitch * 0.45 + p * 0.14, 0, 0);
    }
    if (neckStumpRef.current) {
      neckStumpRef.current.visible = headless;
    }

    // Cabeça
    if (headRef.current) {
      if (brokenHead && !headless) {
        headRef.current.visible = true;
        headRef.current.scale.set(0.88, 0.58, 0.75);
        headRef.current.rotation.set(0.28, 0.14, -0.46);
      } else {
        headRef.current.visible = !headless;
        headRef.current.scale.setScalar(headless ? 0.0001 : 1);
        headRef.current.rotation.set(
          pinned ? 0.16 : Math.sin(t * 1.1) * 0.05 + headbuttPitch * 0.75 - p * 0.18,
          moving ? Math.sin(t * 0.5) * 0.06 : 0,
          0
        );
      }
    }
    if (brokenSkullRef.current) brokenSkullRef.current.visible = brokenHead && !headless;
    if (rightEyeRef.current) rightEyeRef.current.visible = !brokenHead;
    if (leftEyeRef.current) leftEyeRef.current.scale.setScalar(brokenHead ? 0.6 : 1);
    if (jawRef.current) {
      jawRef.current.rotation.x = jawOpen + p * 0.22;
    }

    // Braços articulados (arranhão amplo)
    for (const side of ["left", "right"] as const) {
      const sign = side === "left" ? 1 : -1;
      const phase = side === "left" ? 0 : Math.PI;
      const armGroup = side === "left" ? leftArmRef.current : rightArmRef.current;
      const foreGroup = side === "left" ? leftForearmRef.current : rightForearmRef.current;
      const handGroup = side === "left" ? leftHandRef.current : rightHandRef.current;
      const hideArm = missingArm && side === "right";

      if (armGroup) {
        armGroup.visible = !hideArm;
        armGroup.scale.setScalar(hideArm ? 0.0001 : 1);
        const swing = fallen
          ? 0.35
          : pinned
            ? 0.22
            : moving
              ? Math.sin(t + phase) * 0.32
              : Math.sin(t * 0.7) * 0.08;
        armGroup.rotation.set(
          -0.18 + swing - armWindup * 0.55 - armSlash * 0.62 - p * 0.32,
          sign * (-armWindup * 0.1 + armSlash * 0.22),
          sign * (0.22 + armWindup * 0.28 + p * 0.24)
        );
      }
      if (foreGroup) {
        foreGroup.rotation.set(
          -0.78 - armWindup * 0.35 + armSlash * 0.48 - (moving ? 0.14 : 0.05),
          sign * armSlash * 0.1,
          sign * 0.08
        );
      }
      if (handGroup) {
        handGroup.rotation.x = -armWindup * 0.18 + armSlash * 0.28;
      }
    }
    if (armStumpRef.current) {
      armStumpRef.current.visible = missingArm;
    }

    // Pernas permanentemente flexionadas
    for (const side of ["left", "right"] as const) {
      const phase = side === "left" ? 0 : Math.PI;
      const legGroup = side === "left" ? leftLegRef.current : rightLegRef.current;
      const kneeGroup = side === "left" ? leftKneeRef.current : rightKneeRef.current;
      const footGroup = side === "left" ? leftFootRef.current : rightFootRef.current;
      const hideLeg = missingLeg && side === "right";

      if (legGroup) {
        legGroup.visible = !hideLeg;
        legGroup.scale.setScalar(hideLeg ? 0.0001 : 1);
        if (fallen) {
          legGroup.rotation.set(0.28, 0, side === "left" ? 0.18 : -0.18);
        } else if (pinned) {
          legGroup.rotation.set(0.2, 0, 0);
        } else {
          const stride = moving ? Math.sin(t + phase) * 0.52 : 0.02;
          legGroup.rotation.set(-0.34 + stride, 0, side === "left" ? 0.06 : -0.06);
        }
      }
      if (kneeGroup) {
        if (fallen) {
          kneeGroup.rotation.x = 0.45;
        } else if (pinned) {
          kneeGroup.rotation.x = 0.35;
        } else {
          const lift = moving ? Math.max(0, -Math.cos(t + phase)) * 0.62 : 0;
          kneeGroup.rotation.x = 0.66 + lift;
        }
      }
      if (footGroup) {
        if (fallen || pinned) {
          footGroup.rotation.x = 0.15;
        } else {
          const stride = moving ? Math.sin(t + phase) * 0.2 : 0;
          footGroup.rotation.x = -0.32 - stride * 0.35;
        }
      }
    }
    if (legStumpRef.current) {
      legStumpRef.current.visible = missingLeg;
    }
  });

  return (
    <group ref={rootRef} name="Monster07LowPolyRoot" scale={baseScale}>
      {/* GRUPO QUADRIL */}
      <group ref={hipsRef} name="HipsGroup" position={[0, 0.89, -0.2]}>
        <mesh geometry={assets.pelvisGeo} material={assets.skinEarthyMat} castShadow receiveShadow />

        {/* COTO DA PERNA DIREITA AMPUTADA */}
        <group ref={legStumpRef} position={[-0.37, -0.04, 0.04]} visible={false}>
          <mesh geometry={assets.stumpGeo} material={assets.goreMat} position={[0, -0.08, 0]} />
        </group>

        {/* GRUPO PERNA ESQUERDA ARTICULADA */}
        <group ref={leftLegRef} name="LeftLegGroup" position={[0.37, -0.04, 0.04]}>
          <mesh
            geometry={assets.thighGeo}
            material={assets.skinEarthyMat}
            position={[0.02, -0.19, 0.05]}
            rotation={[-0.2, 0, -0.1]}
            castShadow
            receiveShadow
          />
          <group ref={leftKneeRef} name="LeftKneeGroup" position={[0.04, -0.36, 0.1]}>
            <mesh
              geometry={assets.shinGeo}
              material={assets.shadowCreviceMat}
              position={[0.01, -0.2, -0.06]}
              rotation={[0.34, 0, -0.04]}
              castShadow
              receiveShadow
            />
            <group ref={leftFootRef} name="LeftFootGroup" position={[0.02, -0.38, -0.14]}>
              <mesh
                geometry={assets.footPadGeo}
                material={assets.skinEarthyMat}
                position={[0, -0.05, 0.16]}
                castShadow
                receiveShadow
              />
              {([-0.1, 0, 0.1] as const).map((tx, idx) => (
                <mesh
                  key={`m7-ltoe-${idx}`}
                  geometry={assets.clawGeo}
                  material={assets.boneClawMat}
                  position={[tx, -0.08, 0.42]}
                  rotation={[Math.PI * 0.48, 0, 0]}
                  castShadow
                />
              ))}
            </group>
          </group>
        </group>

        {/* GRUPO PERNA DIREITA ARTICULADA */}
        <group ref={rightLegRef} name="RightLegGroup" position={[-0.37, -0.04, 0.04]}>
          <mesh
            geometry={assets.thighGeo}
            material={assets.skinEarthyMat}
            position={[-0.02, -0.19, 0.05]}
            rotation={[-0.2, 0, 0.1]}
            castShadow
            receiveShadow
          />
          <group ref={rightKneeRef} name="RightKneeGroup" position={[-0.04, -0.36, 0.1]}>
            <mesh
              geometry={assets.shinGeo}
              material={assets.shadowCreviceMat}
              position={[-0.01, -0.2, -0.06]}
              rotation={[0.34, 0, 0.04]}
              castShadow
              receiveShadow
            />
            <group ref={rightFootRef} name="RightFootGroup" position={[-0.02, -0.38, -0.14]}>
              <mesh
                geometry={assets.footPadGeo}
                material={assets.skinEarthyMat}
                position={[0, -0.05, 0.16]}
                castShadow
                receiveShadow
              />
              {([-0.1, 0, 0.1] as const).map((tx, idx) => (
                <mesh
                  key={`m7-rtoe-${idx}`}
                  geometry={assets.clawGeo}
                  material={assets.boneClawMat}
                  position={[tx, -0.08, 0.42]}
                  rotation={[Math.PI * 0.48, 0, 0]}
                  castShadow
                />
              ))}
            </group>
          </group>
        </group>

        {/* GRUPO TRONCO ARTICULADO (SPINE -> CHEST + CORCUNDA -> NECK) */}
        <group ref={spineRef} name="TorsoGroup" position={[0, 0.28, -0.02]}>
          <mesh geometry={assets.spineGeo} material={assets.skinEarthyMat} castShadow receiveShadow />

          {/* PEITORAL + GRANDE CORCUNDA DORSAL */}
          <group ref={chestRef} name="ChestGroup" position={[0, 0.42, 0.04]}>
            <mesh geometry={assets.chestGeo} material={assets.chestDarkMat} castShadow receiveShadow />

            {/* Corcunda permanente nas costas */}
            <mesh
              geometry={assets.humpGeo}
              material={assets.humpOchreMat}
              position={[0, 0.28, -0.24]}
              castShadow
              receiveShadow
            />
            <mesh
              geometry={assets.humpRidgeGeo}
              material={assets.boneClawMat}
              position={[0, 0.62, -0.36]}
              rotation={[-0.45, 0, 0]}
            />
            <mesh
              geometry={assets.humpRidgeGeo}
              material={assets.boneClawMat}
              position={[0, 0.42, -0.56]}
              rotation={[-0.85, 0, 0]}
            />

            {/* COTO DO BRAÇO DIREITO AMPUTADO */}
            <group ref={armStumpRef} position={[-0.48, 0.08, 0.12]} visible={false}>
              <mesh
                geometry={assets.stumpGeo}
                material={assets.goreMat}
                rotation={[0, 0, Math.PI * 0.45]}
              />
            </group>

            {/* GRUPO BRAÇO ESQUERDO ARTICULADO */}
            <group ref={leftArmRef} name="LeftArmGroup" position={[0.48, 0.08, 0.12]}>
              <mesh geometry={assets.shoulderGeo} material={assets.humpOchreMat} castShadow />
              <mesh
                geometry={assets.upperArmGeo}
                material={assets.skinEarthyMat}
                position={[0.14, -0.16, -0.02]}
                rotation={[-0.22, 0, -0.32]}
                castShadow
              />
              <group ref={leftForearmRef} name="LeftForearmGroup" position={[0.24, -0.32, -0.08]}>
                <mesh
                  geometry={assets.forearmGeo}
                  material={assets.skinEarthyMat}
                  position={[0, -0.06, 0.22]}
                  rotation={[1.32, 0, -0.04]}
                  castShadow
                />
                <group ref={leftHandRef} name="LeftHandGroup" position={[0, -0.1, 0.46]}>
                  <mesh geometry={assets.handGeo} material={assets.shadowCreviceMat} castShadow />
                  {([-0.07, 0, 0.07] as const).map((cx, idx) => (
                    <mesh
                      key={`m7-lclaw-${idx}`}
                      geometry={assets.clawGeo}
                      material={assets.boneClawMat}
                      position={[cx, -0.04, 0.18]}
                      rotation={[Math.PI * 0.56, 0, 0]}
                    />
                  ))}
                </group>
              </group>
            </group>

            {/* GRUPO BRAÇO DIREITO ARTICULADO */}
            <group ref={rightArmRef} name="RightArmGroup" position={[-0.48, 0.08, 0.12]}>
              <mesh geometry={assets.shoulderGeo} material={assets.humpOchreMat} castShadow />
              <mesh
                geometry={assets.upperArmGeo}
                material={assets.skinEarthyMat}
                position={[-0.14, -0.16, -0.02]}
                rotation={[-0.22, 0, 0.32]}
                castShadow
              />
              <group ref={rightForearmRef} name="RightForearmGroup" position={[-0.24, -0.32, -0.08]}>
                <mesh
                  geometry={assets.forearmGeo}
                  material={assets.skinEarthyMat}
                  position={[0, -0.06, 0.22]}
                  rotation={[1.32, 0, 0.04]}
                  castShadow
                />
                <group ref={rightHandRef} name="RightHandGroup" position={[0, -0.1, 0.46]}>
                  <mesh geometry={assets.handGeo} material={assets.shadowCreviceMat} castShadow />
                  {([-0.07, 0, 0.07] as const).map((cx, idx) => (
                    <mesh
                      key={`m7-rclaw-${idx}`}
                      geometry={assets.clawGeo}
                      material={assets.boneClawMat}
                      position={[cx, -0.04, 0.18]}
                      rotation={[Math.PI * 0.56, 0, 0]}
                    />
                  ))}
                </group>
              </group>
            </group>

            {/* PESCOÇO CURTO */}
            <group ref={neckRef} name="NeckGroup" position={[0, 0.18, 0.24]}>
              <mesh
                geometry={assets.neckGeo}
                material={assets.skinEarthyMat}
                position={[0, 0.02, 0.08]}
                rotation={[0.82, 0, 0]}
                castShadow
              />
              <mesh
                ref={neckStumpRef}
                geometry={assets.stumpGeo}
                material={assets.goreMat}
                position={[0, 0.06, 0.16]}
                rotation={[0.6, 0, 0]}
                visible={false}
              />

              {/* GRUPO CABEÇA ARTICULADA */}
              <group ref={headRef} name="HeadGroup" position={[0, 0.04, 0.26]}>
                <mesh
                  geometry={assets.skullGeo}
                  material={assets.headHideMat}
                  position={[0, 0.05, 0.12]}
                  castShadow
                  receiveShadow
                />
                <mesh
                  geometry={assets.browGeo}
                  material={assets.humpOchreMat}
                  position={[0, 0.18, 0.28]}
                />

                <mesh
                  ref={leftEyeRef}
                  geometry={assets.eyeGeo}
                  material={assets.eyeMat}
                  position={[0.14, 0.08, 0.36]}
                />
                <mesh
                  ref={rightEyeRef}
                  geometry={assets.eyeGeo}
                  material={assets.eyeMat}
                  position={[-0.14, 0.08, 0.36]}
                />

                {([-0.12, -0.04, 0.04, 0.12] as const).map((fx, idx) => (
                  <mesh
                    key={`m7-ufang-${idx}`}
                    geometry={assets.fangGeo}
                    material={assets.boneClawMat}
                    position={[fx, -0.1, 0.36 - Math.abs(fx) * 0.3]}
                    rotation={[Math.PI, 0, 0]}
                  />
                ))}

                <group ref={jawRef} name="LowerJawGroup" position={[0, -0.12, 0.08]}>
                  <mesh
                    geometry={assets.jawGeo}
                    material={assets.shadowCreviceMat}
                    position={[0, -0.03, 0.18]}
                    castShadow
                  />
                  {([-0.09, 0, 0.09] as const).map((fx, idx) => (
                    <mesh
                      key={`m7-lfang-${idx}`}
                      geometry={assets.fangGeo}
                      material={assets.boneClawMat}
                      position={[fx, 0.06, 0.34 - Math.abs(fx) * 0.25]}
                      scale={[0.85, 0.85, 0.85]}
                    />
                  ))}
                </group>

                <group ref={brokenSkullRef} visible={false}>
                  <mesh
                    geometry={assets.brainGeo}
                    material={assets.goreMat}
                    position={[0.04, 0.22, 0.1]}
                  />
                </group>
              </group>
            </group>
          </group>
        </group>
      </group>
    </group>
  );
}
