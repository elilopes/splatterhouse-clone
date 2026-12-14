import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { ProceduralMonsterKind } from "./MonsterProceduralCharacter";

export type Monster01LowPolyProps = {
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

const TENTACLE_ATTACK_DURATION = 0.72;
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

export default function Monster01LowPolyCharacter({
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
}: Monster01LowPolyProps) {
  const rootRef = useRef<THREE.Group>(null);
  const hipsRef = useRef<THREE.Group>(null);
  const spineRef = useRef<THREE.Group>(null);
  const chestRef = useRef<THREE.Group>(null);
  const neckRef = useRef<THREE.Group>(null);
  const crownRef = useRef<THREE.Group>(null);
  const brokenCrownRef = useRef<THREE.Group>(null);
  const neckStumpRef = useRef<THREE.Mesh>(null);
  const leftEyeRef = useRef<THREE.Mesh>(null);
  const rightEyeRef = useRef<THREE.Mesh>(null);

  // 4 tentáculos articulados (3 segmentos cada) fiéis ao splatter-monstro01.glb
  const tLeftBaseRef = useRef<THREE.Group>(null);
  const tLeftMidRef = useRef<THREE.Group>(null);
  const tLeftTipRef = useRef<THREE.Group>(null);
  const tCenterBaseRef = useRef<THREE.Group>(null);
  const tCenterMidRef = useRef<THREE.Group>(null);
  const tCenterTipRef = useRef<THREE.Group>(null);
  const tRightBaseRef = useRef<THREE.Group>(null);
  const tRightMidRef = useRef<THREE.Group>(null);
  const tRightTipRef = useRef<THREE.Group>(null);
  const tRightStumpRef = useRef<THREE.Mesh>(null);
  const tDropBaseRef = useRef<THREE.Group>(null);
  const tDropMidRef = useRef<THREE.Group>(null);
  const tDropTipRef = useRef<THREE.Group>(null);

  // Pernas articuladas
  const leftThighRef = useRef<THREE.Group>(null);
  const leftShinRef = useRef<THREE.Group>(null);
  const leftFootRef = useRef<THREE.Group>(null);
  const rightThighRef = useRef<THREE.Group>(null);
  const rightShinRef = useRef<THREE.Group>(null);
  const rightFootRef = useRef<THREE.Group>(null);
  const leftLegStumpRef = useRef<THREE.Group>(null);

  const animClockRef = useRef(0);
  const attackAnimRef = useRef({ lastTrigger: 0, elapsed: TENTACLE_ATTACK_DURATION + 1 });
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
    // Paleta fiel extraída da textura WebP de splatter-monstro01.glb
    const skinDarkMat = new THREE.MeshStandardMaterial({
      color: "#4f190f",
      roughness: 0.84,
      metalness: 0.05,
      flatShading: true,
    });
    const skinChestMat = new THREE.MeshStandardMaterial({
      color: "#643e1f",
      roughness: 0.82,
      metalness: 0.04,
      flatShading: true,
    });
    const tentacleFleshMat = new THREE.MeshStandardMaterial({
      color: "#6d3825",
      roughness: 0.78,
      metalness: 0.06,
      flatShading: true,
    });
    const crownOchreMat = new THREE.MeshStandardMaterial({
      color: "#88583f",
      roughness: 0.86,
      metalness: 0.04,
      flatShading: true,
    });
    const suckerBoneMat = new THREE.MeshStandardMaterial({
      color: "#b88a6e",
      roughness: 0.62,
      metalness: 0.05,
      flatShading: true,
    });
    const shadowCreviceMat = new THREE.MeshStandardMaterial({
      color: "#2b0d06",
      roughness: 0.92,
      metalness: 0.04,
      flatShading: true,
    });
    const eyeMat = new THREE.MeshStandardMaterial({
      color: "#ffc44d",
      emissive: "#d95b00",
      emissiveIntensity: 0.75,
      roughness: 0.25,
      flatShading: true,
    });
    const goreMat = new THREE.MeshStandardMaterial({
      color: "#6f0c14",
      emissive: "#240205",
      emissiveIntensity: 0.28,
      roughness: 0.42,
      flatShading: true,
    });

    const bodyMaterials: MaterialEntry[] = [
      skinDarkMat,
      skinChestMat,
      tentacleFleshMat,
      crownOchreMat,
      suckerBoneMat,
      shadowCreviceMat,
      eyeMat,
      goreMat,
    ].map((mat) => ({
      mat,
      baseEmissive: mat.emissive.clone(),
      baseEmissiveIntensity: mat.emissiveIntensity,
    }));

    // Geometrias low-poly facetadas proporcionais ao esqueleto de splatter-monstro01.glb
    const pelvisGeo = createLowPolyHull(0.4, 0.24, 0.34, 1.2, 1, 1.08, 0.86, -0.04);
    const spineGeo = createLowPolyHull(0.37, 0.3, 0.34, 2.4, 1, 1.12, 0.9, 0.08);
    const chestGeo = createLowPolyHull(0.46, 0.34, 0.44, 3.6, 1, 0.96, 1.08, 0.14);
    const backHumpGeo = createLowPolyHull(0.34, 0.26, 0.36, 4.9, 1, 0.76, 1.15, -0.06);
    const bellyGeo = createLowPolyHull(0.32, 0.26, 0.22, 5.7, 1, 0.92, 0.88);
    const neckGeo = createFacetedPrism(0.24, 0.31, 0.34, 6);
    const crownCapGeo = createLowPolyHull(0.31, 0.26, 0.34, 6.8, 1, 0.78, 1.06, 0.04);
    const browRidgeGeo = createLowPolyHull(0.28, 0.1, 0.16, 7.5, 0);
    const eyeGeo = new THREE.OctahedronGeometry(0.055, 0);

    // Tentáculos segmentados (Base -> Mid -> Tip)
    const tBaseGeo = createFacetedPrism(0.11, 0.145, 0.28, 6);
    const tMidGeo = createFacetedPrism(0.08, 0.11, 0.26, 6);
    const tTipGeo = createFacetedCone(0.08, 0.28, 5);
    const suckerGeo = new THREE.OctahedronGeometry(0.045, 0);

    // Pernas musculosas afastadas
    const thighGeo = createFacetedPrism(0.165, 0.13, 0.42, 6);
    const shinGeo = createFacetedPrism(0.125, 0.098, 0.4, 6);
    const footGeo = createLowPolyHull(0.145, 0.085, 0.25, 8.3, 0);
    const clawGeo = createFacetedCone(0.042, 0.16, 4);

    // Cotos / dano
    const stumpGeo = createFacetedPrism(0.11, 0.13, 0.14, 6);
    const femurGeo = createFacetedPrism(0.04, 0.048, 0.22, 5);
    const brainGeo = createLowPolyHull(0.15, 0.11, 0.15, 9.4, 1);

    const disposables: Array<{ dispose: () => void }> = [
      skinDarkMat,
      skinChestMat,
      tentacleFleshMat,
      crownOchreMat,
      suckerBoneMat,
      shadowCreviceMat,
      eyeMat,
      goreMat,
      pelvisGeo,
      spineGeo,
      chestGeo,
      backHumpGeo,
      bellyGeo,
      neckGeo,
      crownCapGeo,
      browRidgeGeo,
      eyeGeo,
      tBaseGeo,
      tMidGeo,
      tTipGeo,
      suckerGeo,
      thighGeo,
      shinGeo,
      footGeo,
      clawGeo,
      stumpGeo,
      femurGeo,
      brainGeo,
    ];

    return {
      skinDarkMat,
      skinChestMat,
      tentacleFleshMat,
      crownOchreMat,
      suckerBoneMat,
      shadowCreviceMat,
      eyeMat,
      goreMat,
      bodyMaterials,
      pelvisGeo,
      spineGeo,
      chestGeo,
      backHumpGeo,
      bellyGeo,
      neckGeo,
      crownCapGeo,
      browRidgeGeo,
      eyeGeo,
      tBaseGeo,
      tMidGeo,
      tTipGeo,
      suckerGeo,
      thighGeo,
      shinGeo,
      footGeo,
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
      ? [1.21, 1.21, 1.21]
      : kind === "crawler"
        ? [0.74, 0.70, 0.76]
        : [1, 1, 1];

  useFrame((_, dt) => {
    const clampedDt = Math.min(dt, 0.05);
    const strideRate = kind === "crawler" ? 6.6 : kind === "brute" ? 4.4 : 5.4;

    if (!fallen && !pinned) {
      animClockRef.current += clampedDt * (moving ? strideRate : 2.1);
    }
    if (attackAnimRef.current.elapsed < TENTACLE_ATTACK_DURATION) {
      attackAnimRef.current.elapsed = Math.min(
        TENTACLE_ATTACK_DURATION,
        attackAnimRef.current.elapsed + clampedDt
      );
    }
    if (spitAnimRef.current.elapsed < SPIT_DURATION) {
      spitAnimRef.current.elapsed = Math.min(SPIT_DURATION, spitAnimRef.current.elapsed + clampedDt);
    }

    const t = animClockRef.current;
    const p = pinned ? 0 : THREE.MathUtils.clamp(attackPulse, 0, 1);

    const atkActive = attackAnimRef.current.elapsed < TENTACLE_ATTACK_DURATION;
    const spitActive = spitAnimRef.current.elapsed < SPIT_DURATION;
    const atkP = atkActive ? attackAnimRef.current.elapsed / TENTACLE_ATTACK_DURATION : 0;
    const spitP = spitActive ? spitAnimRef.current.elapsed / SPIT_DURATION : 0;

    // TentacleAttack & TentacleWhip idênticos ao comportamento do modo Ultra
    let tentacleCoil = 0;
    let tentacleThrust = 0;
    let spineLunge = 0;

    if (atkActive && !fallen && !pinned) {
      tentacleCoil = smoothPulse(atkP, 0.0, 0.16, 0.30);
      tentacleThrust = smoothPulse(atkP, 0.16, 0.42, 0.96);
      spineLunge = -tentacleCoil * 0.12 + tentacleThrust * 0.28;
    }
    if (spitActive && !fallen && !pinned) {
      const inhale = smoothPulse(spitP, 0.0, 0.28, 0.46);
      const blast = smoothPulse(spitP, 0.26, 0.48, 0.96);
      spineLunge += -inhale * 0.14 + blast * 0.18;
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

    // Quadril e tronco inclinado para frente
    if (hipsRef.current) {
      if (fallen) {
        hipsRef.current.position.set(0, 0.34, -0.2);
        hipsRef.current.rotation.set(Math.PI * 0.42, 0.08, -0.14);
      } else if (pinned) {
        hipsRef.current.position.set(0, 0.95, -0.32);
        hipsRef.current.rotation.set(0.14, 0, 0);
      } else {
        const bob = moving ? Math.abs(Math.sin(t)) * 0.055 : Math.sin(t * 0.8) * 0.014;
        hipsRef.current.position.set(0, 0.95 + bob, -0.32);
        hipsRef.current.rotation.set(
          moving ? 0.07 : 0.02,
          moving ? Math.sin(t) * 0.09 : 0,
          moving ? Math.sin(t) * 0.05 : 0
        );
      }
    }

    if (spineRef.current) {
      const sway = fallen || pinned ? 0 : moving ? Math.sin(t) * 0.1 : Math.sin(t * 0.7) * 0.035;
      spineRef.current.rotation.set(
        (pinned ? 0.22 : 0.34) + spineLunge * 0.5 + p * 0.22,
        sway * 0.5,
        sway
      );
    }

    if (chestRef.current) {
      const sway = fallen || pinned ? 0 : moving ? Math.sin(t - 0.5) * 0.08 : Math.sin(t * 0.7 - 0.5) * 0.03;
      chestRef.current.rotation.set(
        (pinned ? 0.2 : 0.28) + spineLunge * 0.55 + p * 0.16,
        -sway * 0.45,
        sway * 0.7
      );
    }

    if (neckRef.current) {
      neckRef.current.rotation.set(-0.22 + spineLunge * 0.45 + p * 0.14, 0, 0);
    }
    if (neckStumpRef.current) {
      neckStumpRef.current.visible = headless;
    }

    if (crownRef.current) {
      if (brokenHead && !headless) {
        crownRef.current.visible = true;
        crownRef.current.scale.set(0.88, 0.58, 0.76);
        crownRef.current.rotation.set(0.25, 0.12, -0.45);
      } else {
        crownRef.current.visible = !headless;
        crownRef.current.scale.setScalar(headless ? 0.0001 : 1);
        crownRef.current.rotation.set(Math.sin(t * 0.9) * 0.06, 0, 0);
      }
    }
    if (brokenCrownRef.current) brokenCrownRef.current.visible = brokenHead && !headless;
    if (rightEyeRef.current) rightEyeRef.current.visible = !brokenHead;
    if (leftEyeRef.current) leftEyeRef.current.scale.setScalar(brokenHead ? 0.65 : 1);

    // Animação contínua de chicote + impulso frontal nos 4 tentáculos
    const tentacleTime = animation * 0.22 + t * 0.45;
    const extendPhase = THREE.MathUtils.euclideanModulo(tentacleTime + 1.4, 7.2) / 7.2;
    const whipPhase = THREE.MathUtils.euclideanModulo(tentacleTime + 3.1, 8.1) / 8.1;
    const extendPulse = smoothPulse(extendPhase, 0.05, 0.17, 0.43);
    const whipPulse = smoothPulse(whipPhase, 0.12, 0.17, 0.25);
    const idleDamp = Math.max(0.15, 1 - Math.max(tentacleCoil, tentacleThrust) * 0.85);

    const animateTentacleChain = (
      base: THREE.Group | null,
      mid: THREE.Group | null,
      tip: THREE.Group | null,
      chainIdx: number,
      baseYaw: number,
      basePitch: number,
      isDrop = false
    ) => {
      if (!base || !mid || !tip) return;
      const w0 = 0.33;
      const w1 = 0.66;
      const w2 = 1.0;

      const s0 = Math.sin(tentacleTime * 1.7 - chainIdx * 0.8) * 0.08 * idleDamp;
      const s1 = Math.sin(tentacleTime * 1.7 - chainIdx * 0.8 - 0.45) * 0.12 * idleDamp;
      const s2 = Math.sin(tentacleTime * 1.7 - chainIdx * 0.8 - 0.9) * 0.16 * idleDamp;

      const whip0 = whipPulse * Math.sin(tentacleTime * 20 - chainIdx * 0.5) * (0.12 + w0 * 0.35) * idleDamp;
      const whip1 = whipPulse * Math.sin(tentacleTime * 20 - 1.4 - chainIdx * 0.5) * (0.12 + w1 * 0.45) * idleDamp;
      const whip2 = whipPulse * Math.sin(tentacleTime * 20 - 2.8 - chainIdx * 0.5) * (0.14 + w2 * 0.55) * idleDamp;

      const reach = extendPulse * 0.22 * idleDamp;
      const coilBack = isDrop ? -tentacleCoil * 0.34 : -tentacleCoil * 0.28;
      const thrustFwd = isDrop ? -tentacleThrust * 0.62 : tentacleThrust * 0.38;

      if (fallen) {
        base.rotation.set(basePitch + 0.3, baseYaw, 0);
        mid.rotation.set(0.25, 0, 0);
        tip.rotation.set(0.25, 0, 0);
        return;
      }

      base.position.z =
        (isDrop ? 0.22 : 0.16) + tentacleThrust * (isDrop ? 0.16 : 0.22) - tentacleCoil * 0.08;
      base.rotation.set(basePitch + s0 + whip0 + coilBack + thrustFwd - reach * 0.3, baseYaw + s0 * 0.5, 0);
      mid.position.z = 0.18 + tentacleThrust * 0.08;
      mid.rotation.set(0.18 + s1 + whip1 + coilBack * 0.6 + thrustFwd * 0.35, s1 * 0.5, 0);
      tip.position.z = 0.17 + tentacleThrust * 0.08;
      tip.rotation.set(0.2 + s2 + whip2 + thrustFwd * 0.25, s2 * 0.6, 0);
    };

    animateTentacleChain(tLeftBaseRef.current, tLeftMidRef.current, tLeftTipRef.current, 0, 0.28, 0.18);
    animateTentacleChain(tCenterBaseRef.current, tCenterMidRef.current, tCenterTipRef.current, 1, 0, 0.22);

    if (tRightBaseRef.current) {
      tRightBaseRef.current.visible = !missingArm;
      if (!missingArm) {
        animateTentacleChain(tRightBaseRef.current, tRightMidRef.current, tRightTipRef.current, 2, -0.28, 0.18);
      }
    }
    if (tRightStumpRef.current) {
      tRightStumpRef.current.visible = missingArm;
    }

    animateTentacleChain(tDropBaseRef.current, tDropMidRef.current, tDropTipRef.current, 3, -0.08, 1.12, true);

    // Pernas (passada firme e pesada)
    const stride = fallen || pinned ? 0 : moving ? Math.sin(t) * 0.42 : 0;
    const lKnee = fallen ? 0.32 : moving ? Math.max(0, Math.sin(t + 0.55)) * 0.48 : 0.14;
    const rKnee = fallen ? 0.26 : moving ? Math.max(0, -Math.sin(t + 0.55)) * 0.48 : 0.14;

    if (leftThighRef.current) {
      leftThighRef.current.visible = !missingLeg;
      leftThighRef.current.rotation.set(-0.22 + stride, -0.1, 0.08);
    }
    if (leftLegStumpRef.current) {
      leftLegStumpRef.current.visible = missingLeg;
    }
    if (leftShinRef.current) {
      leftShinRef.current.rotation.set(0.38 + lKnee, 0, -0.04);
    }
    if (leftFootRef.current) {
      leftFootRef.current.rotation.set(-0.16 - stride * 0.25 - lKnee * 0.35, 0.08, 0);
    }

    if (rightThighRef.current) {
      rightThighRef.current.rotation.set(-0.22 - stride, 0.1, -0.08);
    }
    if (rightShinRef.current) {
      rightShinRef.current.rotation.set(0.38 + rKnee, 0, 0.04);
    }
    if (rightFootRef.current) {
      rightFootRef.current.rotation.set(-0.16 + stride * 0.25 - rKnee * 0.35, -0.08, 0);
    }
  });

  return (
    <group ref={rootRef} name="Monster01LowPolyRoot">
      <group ref={hipsRef} name="HipsGroup" position={[0, 0.95, -0.32]}>
        {/* Pélvis */}
        <mesh geometry={assets.pelvisGeo} material={assets.skinDarkMat} castShadow receiveShadow />

        {/* Coto de perna arrancada */}
        <group ref={leftLegStumpRef} position={[0.35, -0.08, 0.06]} visible={false}>
          <mesh geometry={assets.stumpGeo} material={assets.goreMat} rotation={[0.15, 0, -0.15]} />
          <mesh geometry={assets.femurGeo} material={assets.suckerBoneMat} position={[0, -0.14, 0.02]} />
        </group>

        {/* Perna Esquerda */}
        <group ref={leftThighRef} name="LeftLegGroup" position={[0.35, -0.08, 0.06]}>
          <mesh
            geometry={assets.thighGeo}
            material={assets.skinDarkMat}
            position={[0.05, -0.19, 0.02]}
            rotation={[0, 0, -0.14]}
            castShadow
            receiveShadow
          />
          <group ref={leftShinRef} name="LeftShinGroup" position={[0.1, -0.37, 0.06]}>
            <mesh
              geometry={assets.shinGeo}
              material={assets.skinDarkMat}
              position={[0.04, -0.18, -0.08]}
              rotation={[-0.28, 0, -0.08]}
              castShadow
              receiveShadow
            />
            <group ref={leftFootRef} name="LeftFootGroup" position={[0.07, -0.36, -0.14]}>
              <mesh
                geometry={assets.footGeo}
                material={assets.skinChestMat}
                position={[0.02, -0.06, 0.16]}
                castShadow
                receiveShadow
              />
              {([-0.06, 0, 0.06] as const).map((tx, idx) => (
                <mesh
                  key={`m1-lclaw-${idx}`}
                  geometry={assets.clawGeo}
                  material={assets.suckerBoneMat}
                  position={[0.02 + tx, -0.08, 0.42]}
                  rotation={[Math.PI * 0.5, 0, 0]}
                />
              ))}
            </group>
          </group>
        </group>

        {/* Perna Direita */}
        <group ref={rightThighRef} name="RightLegGroup" position={[-0.37, -0.08, 0.02]}>
          <mesh
            geometry={assets.thighGeo}
            material={assets.skinDarkMat}
            position={[-0.05, -0.19, 0.02]}
            rotation={[0, 0, 0.14]}
            castShadow
            receiveShadow
          />
          <group ref={rightShinRef} name="RightShinGroup" position={[-0.1, -0.37, 0.06]}>
            <mesh
              geometry={assets.shinGeo}
              material={assets.skinDarkMat}
              position={[-0.04, -0.18, -0.08]}
              rotation={[-0.28, 0, 0.08]}
              castShadow
              receiveShadow
            />
            <group ref={rightFootRef} name="RightFootGroup" position={[-0.07, -0.36, -0.14]}>
              <mesh
                geometry={assets.footGeo}
                material={assets.skinChestMat}
                position={[-0.02, -0.06, 0.16]}
                castShadow
                receiveShadow
              />
              {([-0.06, 0, 0.06] as const).map((tx, idx) => (
                <mesh
                  key={`m1-rclaw-${idx}`}
                  geometry={assets.clawGeo}
                  material={assets.suckerBoneMat}
                  position={[-0.02 + tx, -0.08, 0.42]}
                  rotation={[Math.PI * 0.5, 0, 0]}
                />
              ))}
            </group>
          </group>
        </group>

        {/* GRUPO TRONCO CORCUNDA */}
        <group ref={spineRef} name="SpineGroup" position={[0, 0.26, 0.02]}>
          <mesh geometry={assets.spineGeo} material={assets.skinDarkMat} position={[0, 0.14, 0.14]} castShadow receiveShadow />
          <mesh geometry={assets.bellyGeo} material={assets.skinChestMat} position={[0, 0.12, 0.3]} castShadow />

          <group ref={chestRef} name="ChestGroup" position={[0, 0.34, 0.32]}>
            <mesh geometry={assets.chestGeo} material={assets.skinChestMat} position={[0, 0.14, 0.08]} castShadow receiveShadow />
            <mesh geometry={assets.backHumpGeo} material={assets.skinDarkMat} position={[0, 0.2, -0.22]} castShadow />

            {/* TENTÁCULO INFERIOR PENDENTE (TentacleDrop) */}
            <group ref={tDropBaseRef} name="TentacleDropGroup" position={[-0.06, -0.02, 0.22]}>
              <mesh geometry={assets.tBaseGeo} material={assets.tentacleFleshMat} position={[0, 0, 0.14]} rotation={[Math.PI / 2, 0, 0]} castShadow />
              <mesh geometry={assets.suckerGeo} material={assets.suckerBoneMat} position={[0, -0.09, 0.15]} />
              <group ref={tDropMidRef} position={[0, 0, 0.24]}>
                <mesh geometry={assets.tMidGeo} material={assets.tentacleFleshMat} position={[0, 0, 0.12]} rotation={[Math.PI / 2, 0, 0]} castShadow />
                <mesh geometry={assets.suckerGeo} material={assets.suckerBoneMat} position={[0, -0.07, 0.13]} />
                <group ref={tDropTipRef} position={[0, 0, 0.22]}>
                  <mesh geometry={assets.tTipGeo} material={assets.crownOchreMat} position={[0, 0, 0.14]} rotation={[Math.PI / 2, 0, 0]} castShadow />
                </group>
              </group>
            </group>

            {/* PESCOÇO E COROA SENSORIAL + 3 TENTÁCULOS FRONTAIS */}
            <group ref={neckRef} name="NeckGroup" position={[0, 0.36, 0.12]}>
              <mesh geometry={assets.neckGeo} material={assets.skinChestMat} position={[0, 0.12, 0.04]} castShadow />
              <mesh
                ref={neckStumpRef}
                geometry={assets.stumpGeo}
                material={assets.goreMat}
                position={[0, 0.22, 0.04]}
                visible={false}
              />

              {/* Coroa/Cabeça ocre característica do Monstro 01 */}
              <group ref={crownRef} name="HeadCrownGroup" position={[0, 0.26, 0.06]}>
                <mesh geometry={assets.crownCapGeo} material={assets.crownOchreMat} position={[0, 0.08, 0.04]} castShadow receiveShadow />
                <mesh geometry={assets.browRidgeGeo} material={assets.suckerBoneMat} position={[0, 0.16, 0.24]} />
                <mesh ref={leftEyeRef} geometry={assets.eyeGeo} material={assets.eyeMat} position={[0.14, 0.06, 0.3]} />
                <mesh ref={rightEyeRef} geometry={assets.eyeGeo} material={assets.eyeMat} position={[-0.14, 0.06, 0.3]} />
                <group ref={brokenCrownRef} visible={false}>
                  <mesh geometry={assets.brainGeo} material={assets.goreMat} position={[0.04, 0.18, 0.06]} />
                </group>
              </group>

              {/* TENTÁCULO ESQUERDO */}
              <group ref={tLeftBaseRef} name="TentacleLeftGroup" position={[0.26, 0.04, 0.16]}>
                <mesh geometry={assets.tBaseGeo} material={assets.tentacleFleshMat} position={[0, 0, 0.14]} rotation={[Math.PI / 2, 0, 0]} castShadow />
                <mesh geometry={assets.suckerGeo} material={assets.suckerBoneMat} position={[0, -0.09, 0.15]} />
                <group ref={tLeftMidRef} position={[0, 0, 0.22]}>
                  <mesh geometry={assets.tMidGeo} material={assets.tentacleFleshMat} position={[0, 0, 0.12]} rotation={[Math.PI / 2, 0, 0]} castShadow />
                  <mesh geometry={assets.suckerGeo} material={assets.suckerBoneMat} position={[0, -0.07, 0.13]} />
                  <group ref={tLeftTipRef} position={[0, 0, 0.2]}>
                    <mesh geometry={assets.tTipGeo} material={assets.crownOchreMat} position={[0, 0, 0.14]} rotation={[Math.PI / 2, 0, 0]} castShadow />
                  </group>
                </group>
              </group>

              {/* TENTÁCULO CENTRAL */}
              <group ref={tCenterBaseRef} name="TentacleCenterGroup" position={[0, 0.0, 0.18]}>
                <mesh geometry={assets.tBaseGeo} material={assets.tentacleFleshMat} position={[0, 0, 0.14]} rotation={[Math.PI / 2, 0, 0]} castShadow />
                <mesh geometry={assets.suckerGeo} material={assets.suckerBoneMat} position={[0, -0.09, 0.15]} />
                <group ref={tCenterMidRef} position={[0, 0, 0.22]}>
                  <mesh geometry={assets.tMidGeo} material={assets.tentacleFleshMat} position={[0, 0, 0.12]} rotation={[Math.PI / 2, 0, 0]} castShadow />
                  <mesh geometry={assets.suckerGeo} material={assets.suckerBoneMat} position={[0, -0.07, 0.13]} />
                  <group ref={tCenterTipRef} position={[0, 0, 0.2]}>
                    <mesh geometry={assets.tTipGeo} material={assets.crownOchreMat} position={[0, 0, 0.14]} rotation={[Math.PI / 2, 0, 0]} castShadow />
                  </group>
                </group>
              </group>

              {/* TENTÁCULO DIREITO + COTO DE DESMEMBRAMENTO */}
              <mesh
                ref={tRightStumpRef}
                geometry={assets.stumpGeo}
                material={assets.goreMat}
                position={[-0.26, 0.04, 0.22]}
                rotation={[Math.PI / 2, 0, 0]}
                visible={false}
              />
              <group ref={tRightBaseRef} name="TentacleRightGroup" position={[-0.26, 0.04, 0.16]}>
                <mesh geometry={assets.tBaseGeo} material={assets.tentacleFleshMat} position={[0, 0, 0.14]} rotation={[Math.PI / 2, 0, 0]} castShadow />
                <mesh geometry={assets.suckerGeo} material={assets.suckerBoneMat} position={[0, -0.09, 0.15]} />
                <group ref={tRightMidRef} position={[0, 0, 0.22]}>
                  <mesh geometry={assets.tMidGeo} material={assets.tentacleFleshMat} position={[0, 0, 0.12]} rotation={[Math.PI / 2, 0, 0]} castShadow />
                  <mesh geometry={assets.suckerGeo} material={assets.suckerBoneMat} position={[0, -0.07, 0.13]} />
                  <group ref={tRightTipRef} position={[0, 0, 0.2]}>
                    <mesh geometry={assets.tTipGeo} material={assets.crownOchreMat} position={[0, 0, 0.14]} rotation={[Math.PI / 2, 0, 0]} castShadow />
                  </group>
                </group>
              </group>
            </group>
          </group>
        </group>
      </group>
    </group>
  );
}
