import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { ProceduralMonsterKind } from "./MonsterProceduralCharacter";

export type Monster08LowPolyProps = {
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

type SlimeDrop = {
  mesh: THREE.Mesh;
  delay: number;
  speed: number;
  arcY: number;
  spreadX: number;
  baseScale: number;
};

type MaterialEntry = {
  mat: THREE.MeshStandardMaterial;
  baseEmissive: THREE.Color;
  baseEmissiveIntensity: number;
};

const HAND_ATTACK_DURATION = 0.74;
const SPIT_DURATION = 0.88;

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
      0.085 *
        Math.sin(x * 4.6 + seed) *
        Math.cos(y * 5.0 + seed * 1.2) *
        Math.sin(z * 4.2 + seed * 0.8);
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

export default function Monster08LowPolyCharacter({
  kind = "spitter",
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
  chainedPull = false,
}: Monster08LowPolyProps) {
  const rootRef = useRef<THREE.Group>(null);
  const hipsRef = useRef<THREE.Group>(null);
  const spineRef = useRef<THREE.Group>(null);
  const chestRef = useRef<THREE.Group>(null);
  const neckRef = useRef<THREE.Group>(null);
  const headRef = useRef<THREE.Group>(null);
  const upperJawRef = useRef<THREE.Group>(null);
  const lowerJawRef = useRef<THREE.Group>(null);
  const tongueRef = useRef<THREE.Group>(null);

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

  const slimeGroupRef = useRef<THREE.Group>(null);
  const slimeOrbRef = useRef<THREE.Mesh>(null);
  const slimeStreamRef = useRef<THREE.Mesh>(null);

  const animClockRef = useRef(animation);
  const handAnimRef = useRef({ lastTrigger: biteTrigger, elapsed: HAND_ATTACK_DURATION });
  const spitAnimRef = useRef({ lastTrigger: spitTrigger, elapsed: SPIT_DURATION });

  if (biteTrigger !== handAnimRef.current.lastTrigger) {
    handAnimRef.current.lastTrigger = biteTrigger;
    if (biteTrigger > 0) handAnimRef.current.elapsed = 0;
  }
  if (spitTrigger !== spitAnimRef.current.lastTrigger) {
    spitAnimRef.current.lastTrigger = spitTrigger;
    if (spitTrigger > 0) spitAnimRef.current.elapsed = 0;
  }

  const assets = useMemo(() => {
    const tintMul = kind === "brute" ? 0.92 : kind === "crawler" ? 1.04 : 1.0;

    const makeMat = (hex: string, roughness: number, metalness = 0.04) =>
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(hex).multiplyScalar(tintMul),
        roughness,
        metalness,
        flatShading: true,
      });

    // Paleta real extraída da textura WebP de splatter-monstro08.glb (carne terracota e corcunda salmão-escuro)
    const fleshRedMat = makeMat("#803f2f", 0.76);
    const armTerracottaMat = makeMat("#8e4b39", 0.74);
    const humpCoralMat = makeMat("#b06453", 0.7);
    const bellyTanMat = makeMat("#744720", 0.8);
    const mawDarkMat = new THREE.MeshStandardMaterial({
      color: "#330702",
      roughness: 0.34,
      flatShading: true,
    });
    const tongueMat = new THREE.MeshStandardMaterial({
      color: "#a84f37",
      roughness: 0.26,
      flatShading: true,
    });
    const boneMat = new THREE.MeshStandardMaterial({
      color: "#ce8b73",
      roughness: 0.48,
      flatShading: true,
    });
    const eyeMat = new THREE.MeshStandardMaterial({
      color: "#ff3e1e",
      emissive: "#b81e06",
      emissiveIntensity: 1.25,
      roughness: 0.22,
      flatShading: true,
    });
    const goreMat = new THREE.MeshStandardMaterial({
      color: "#6e0c18",
      roughness: 0.3,
      flatShading: true,
    });
    const slimeCoreMat = new THREE.MeshStandardMaterial({
      color: "#7be619",
      emissive: "#388809",
      emissiveIntensity: 0.78,
      roughness: 0.16,
      transparent: true,
      opacity: 0.94,
      flatShading: true,
    });
    const slimeDropMat = new THREE.MeshStandardMaterial({
      color: "#a8f22c",
      emissive: "#4ca60e",
      emissiveIntensity: 0.65,
      roughness: 0.18,
      transparent: true,
      opacity: 0.92,
      flatShading: true,
    });

    const bodyMaterials: MaterialEntry[] = [
      fleshRedMat,
      armTerracottaMat,
      humpCoralMat,
      bellyTanMat,
      mawDarkMat,
      tongueMat,
      boneMat,
      goreMat,
    ].map((mat) => ({
      mat,
      baseEmissive: mat.emissive.clone(),
      baseEmissiveIntensity: mat.emissiveIntensity,
    }));

    // Geometrias low-poly baseadas nas proporções largas do splatter-monstro08.glb (2.47 m largura x 2.35 m altura)
    const pelvisGeo = createLowPolyHull(0.56, 0.26, 0.42, 1.3, 1, 1.1, 0.88, 0);
    const spineGeo = createLowPolyHull(0.58, 0.34, 0.46, 2.5, 1, 1.06, 0.96, -0.08);
    const chestGeo = createLowPolyHull(0.66, 0.38, 0.52, 3.6, 1, 0.92, 1.12, -0.14);
    const humpGeo = createLowPolyHull(0.5, 0.38, 0.46, 4.4, 1, 0.8, 1.06, -0.1);
    const bellyGeo = createLowPolyHull(0.4, 0.28, 0.2, 5.1, 0);
    const neckGeo = createFacetedPrism(0.28, 0.34, 0.34, 6);

    // Cabeça projetada à frente, mandíbulas articuladas e língua pendente
    const skullGeo = createLowPolyHull(0.32, 0.24, 0.36, 5.9, 1, 0.8, 1.06, 0.04);
    const upperJawGeo = createLowPolyHull(0.26, 0.12, 0.3, 6.7, 0);
    const lowerJawGeo = createLowPolyHull(0.22, 0.1, 0.28, 7.3, 0);
    const tongueGeo = createFacetedPrism(0.06, 0.09, 0.28, 5);
    const fangGeo = createFacetedCone(0.03, 0.12, 4);
    const eyeGeo = createLowPolyHull(0.055, 0.045, 0.048, 8.1, 0);

    // Braços muito largos nos ombros e projetados para frente
    const shoulderGeo = createLowPolyHull(0.26, 0.22, 0.24, 8.8, 0);
    const upperArmGeo = createFacetedPrism(0.16, 0.13, 0.4, 6);
    const forearmGeo = createFacetedPrism(0.14, 0.11, 0.44, 6);
    const handGeo = createLowPolyHull(0.12, 0.1, 0.15, 9.4, 0);
    const clawGeo = createFacetedCone(0.036, 0.2, 4);

    // Pernas em base bem aberta (X = +-0.52 até +-0.85 nos pés)
    const thighGeo = createFacetedPrism(0.21, 0.17, 0.44, 6);
    const shinGeo = createFacetedPrism(0.16, 0.13, 0.42, 6);
    const footPadGeo = createLowPolyHull(0.22, 0.09, 0.3, 10.2, 0, 0.84, 1.06, 0.04);

    // Gore & VFX
    const stumpGeo = createFacetedPrism(0.16, 0.22, 0.14, 6);
    const brainGeo = createLowPolyHull(0.2, 0.14, 0.19, 11.1, 0);
    const slimeOrbGeo = new THREE.IcosahedronGeometry(0.1, 0);
    const slimeStreamGeo = createFacetedPrism(0.035, 0.075, 0.46, 6);
    slimeStreamGeo.rotateX(Math.PI / 2);
    const slimeDropGeo = new THREE.IcosahedronGeometry(0.055, 0);

    const slimeDropConfigs = [
      { delay: 0.22, speed: 1.7, arcY: 0.14, spreadX: 0.0, baseScale: 1.05 },
      { delay: 0.26, speed: 1.95, arcY: 0.19, spreadX: 0.16, baseScale: 0.86 },
      { delay: 0.28, speed: 1.8, arcY: 0.1, spreadX: -0.15, baseScale: 0.84 },
      { delay: 0.32, speed: 2.08, arcY: 0.15, spreadX: 0.09, baseScale: 0.72 },
      { delay: 0.36, speed: 1.42, arcY: -0.04, spreadX: -0.09, baseScale: 0.78 },
    ];
    const slimeDrops: SlimeDrop[] = slimeDropConfigs.map((cfg) => ({
      mesh: new THREE.Mesh(slimeDropGeo, slimeDropMat),
      ...cfg,
    }));

    const disposables: Array<{ dispose: () => void }> = [
      fleshRedMat,
      armTerracottaMat,
      humpCoralMat,
      bellyTanMat,
      mawDarkMat,
      tongueMat,
      boneMat,
      eyeMat,
      goreMat,
      slimeCoreMat,
      slimeDropMat,
      pelvisGeo,
      spineGeo,
      chestGeo,
      humpGeo,
      bellyGeo,
      neckGeo,
      skullGeo,
      upperJawGeo,
      lowerJawGeo,
      tongueGeo,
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
      slimeOrbGeo,
      slimeStreamGeo,
      slimeDropGeo,
    ];

    return {
      fleshRedMat,
      armTerracottaMat,
      humpCoralMat,
      bellyTanMat,
      mawDarkMat,
      tongueMat,
      boneMat,
      eyeMat,
      goreMat,
      slimeCoreMat,
      bodyMaterials,
      pelvisGeo,
      spineGeo,
      chestGeo,
      humpGeo,
      bellyGeo,
      neckGeo,
      skullGeo,
      upperJawGeo,
      lowerJawGeo,
      tongueGeo,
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
      slimeOrbGeo,
      slimeStreamGeo,
      slimeDrops,
      disposables,
    };
  }, [kind]);

  useEffect(() => {
    const group = slimeGroupRef.current;
    if (group) {
      for (const drop of assets.slimeDrops) {
        group.add(drop.mesh);
      }
    }
    return () => {
      if (group) {
        for (const drop of assets.slimeDrops) {
          group.remove(drop.mesh);
        }
      }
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
    const strideRate = kind === "crawler" ? 6.8 : kind === "brute" ? 4.2 : 5.2;

    if (!fallen && !pinned) {
      animClockRef.current += clampedDt * (moving ? strideRate : 1.35);
    }
    if (handAnimRef.current.elapsed < HAND_ATTACK_DURATION) {
      handAnimRef.current.elapsed = Math.min(
        HAND_ATTACK_DURATION,
        handAnimRef.current.elapsed + clampedDt
      );
    }
    if (spitAnimRef.current.elapsed < SPIT_DURATION) {
      spitAnimRef.current.elapsed = Math.min(SPIT_DURATION, spitAnimRef.current.elapsed + clampedDt);
    }

    const t = animClockRef.current;
    const p = pinned ? 0 : THREE.MathUtils.clamp(attackPulse, 0, 1);

    const handActive = handAnimRef.current.elapsed < HAND_ATTACK_DURATION;
    const spitActive = spitAnimRef.current.elapsed < SPIT_DURATION;
    const handP = handActive ? handAnimRef.current.elapsed / HAND_ATTACK_DURATION : 0;
    const spitP = spitActive ? spitAnimRef.current.elapsed / SPIT_DURATION : 0;

    let armWindup = 0;
    let armSlash = 0;
    let upperJawPitch = -0.04 - Math.max(0, Math.sin(t * 0.7)) * 0.04;
    let lowerJawPitch = 0.14 + Math.sin(t * 0.7) * 0.07;
    let tongueCurl = 0.25 + Math.sin(t * 1.1) * 0.12;
    let spinePitch = 0;
    let neckPitch = 0;

    if (handActive && !fallen && !pinned) {
      const windup = smoothPulse(handP, 0.0, 0.25, 0.44);
      const strike = smoothPulse(handP, 0.26, 0.5, 0.96);
      armWindup = windup;
      armSlash = strike;
      upperJawPitch = -windup * 0.12 + strike * 0.05;
      lowerJawPitch = 0.14 + windup * 0.24 - strike * 0.1;
      spinePitch = -windup * 0.12 + strike * 0.2;
      neckPitch = -windup * 0.1 + strike * 0.14;
    }

    if (spitActive && !fallen && !pinned) {
      const inhale = smoothPulse(spitP, 0.0, 0.28, 0.46);
      const blast = smoothPulse(spitP, 0.26, 0.48, 0.96);
      const open = Math.max(inhale * 0.85, blast);
      upperJawPitch = Math.min(upperJawPitch, -open * 0.22);
      lowerJawPitch = Math.max(lowerJawPitch, 0.18 + open * 0.44);
      tongueCurl = -open * 0.2;
      spinePitch += -inhale * 0.18 + blast * 0.18;
      neckPitch += -inhale * 0.15 + blast * 0.1;
    }

    // Materiais (flash de dano / brilho ácido / derretimento)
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
      } else if (spitActive) {
        const glow = smoothPulse(spitP, 0.08, 0.4, 0.85);
        entry.mat.emissive.set("#4ca80c");
        entry.mat.emissiveIntensity = glow * 0.34;
      } else {
        entry.mat.emissive.copy(entry.baseEmissive);
        entry.mat.emissiveIntensity = entry.baseEmissiveIntensity;
      }
    }

    // VFX de cuspe de gosma verde
    if (slimeGroupRef.current && slimeOrbRef.current && slimeStreamRef.current) {
      if (spitActive && spitP > 0.08 && spitP < 0.92 && !fallen && !pinned) {
        slimeGroupRef.current.visible = true;
        const orbGrow = smoothPulse(spitP, 0.08, 0.34, 0.62);
        slimeOrbRef.current.visible = orbGrow > 0.02;
        slimeOrbRef.current.scale.setScalar(0.35 + orbGrow * 0.95);

        const streamPulse = smoothPulse(spitP, 0.28, 0.45, 0.72);
        slimeStreamRef.current.visible = streamPulse > 0.04;
        slimeStreamRef.current.scale.set(
          0.4 + streamPulse * 0.7,
          0.4 + streamPulse * 0.7,
          0.4 + streamPulse * 1.45
        );
        slimeStreamRef.current.position.set(0, -0.02 * streamPulse, 0.18 + streamPulse * 0.26);

        for (const drop of assets.slimeDrops) {
          const dtDrop = (spitP - drop.delay) / 0.52;
          if (dtDrop > 0 && dtDrop < 1) {
            drop.mesh.visible = true;
            drop.mesh.position.set(
              drop.spreadX * dtDrop,
              drop.arcY * dtDrop - 0.58 * dtDrop * dtDrop,
              dtDrop * drop.speed
            );
            drop.mesh.scale.setScalar(drop.baseScale * (1 - dtDrop * 0.45));
          } else {
            drop.mesh.visible = false;
          }
        }
      } else {
        slimeGroupRef.current.visible = false;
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

    const pullTime = animClockRef.current * 1.45;
    const pullCycle = chainedPull && !fallen && !pinned ? Math.sin(pullTime) : 0;
    const pullSnap = chainedPull && !fallen && !pinned ? Math.pow(Math.max(0, Math.sin(pullTime * 0.5)), 2) : 0;
    const pullSide = chainedPull && !fallen && !pinned ? Math.sin(pullTime * 0.5) : 0;

    // Quadril & Tronco largo encurvado
    if (hipsRef.current) {
      if (fallen) {
        hipsRef.current.position.set(0, 0.34, -0.2);
        hipsRef.current.rotation.set(Math.PI * 0.42, 0.14, -0.18);
      } else if (pinned) {
        hipsRef.current.position.set(0, 0.82, -0.32);
        hipsRef.current.rotation.set(0.14, 0, 0);
      } else if (chainedPull) {
        const braceBob = Math.abs(pullCycle) * 0.045;
        hipsRef.current.position.set(
          pullSide * 0.06,
          0.79 + braceBob,
          -0.28 + Math.max(0, pullCycle) * 0.22 - pullSnap * 0.06
        );
        hipsRef.current.rotation.set(
          0.14 + pullCycle * 0.08,
          pullSide * 0.16,
          pullSide * 0.07
        );
      } else {
        const bob = moving ? Math.abs(Math.sin(t)) * 0.05 : Math.sin(t * 0.8) * 0.012;
        hipsRef.current.position.set(0, 0.82 + bob, -0.32);
        hipsRef.current.rotation.set(
          moving ? 0.06 : 0.02,
          moving ? Math.sin(t) * 0.08 : 0,
          moving ? Math.sin(t) * 0.045 : 0
        );
      }
    }

    if (spineRef.current) {
      const sway = fallen || pinned ? 0 : chainedPull ? pullSide * 0.14 : moving ? Math.sin(t) * 0.09 : Math.sin(t * 0.7) * 0.03;
      spineRef.current.rotation.set(
        (pinned ? 0.14 : chainedPull ? 0.22 + Math.max(0, pullCycle) * 0.18 : 0.16) + spinePitch * 0.55 + p * 0.22,
        sway * 0.65,
        sway
      );
    }

    if (chestRef.current) {
      const sway = fallen || pinned ? 0 : chainedPull ? pullSide * 0.16 : moving ? Math.sin(t - 0.5) * 0.08 : Math.sin(t * 0.7 - 0.5) * 0.025;
      chestRef.current.rotation.set(
        (pinned ? 0.18 : chainedPull ? 0.28 + Math.max(0, pullCycle) * 0.16 : 0.24) + spinePitch * 0.6 + p * 0.18,
        -sway * 0.45,
        sway * 0.7
      );
    }

    if (neckRef.current) {
      neckRef.current.rotation.set(0.18 + neckPitch + p * 0.14 + (chainedPull ? -pullCycle * 0.08 : 0), 0, 0);
    }
    if (neckStumpRef.current) {
      neckStumpRef.current.visible = headless;
    }

    // Cabeça, Mandíbula e Língua
    if (headRef.current) {
      if (brokenHead && !headless) {
        headRef.current.visible = true;
        headRef.current.scale.set(0.88, 0.58, 0.75);
        headRef.current.rotation.set(0.28, 0.14, -0.46);
      } else {
        headRef.current.visible = !headless;
        headRef.current.scale.setScalar(headless ? 0.0001 : 1);
        headRef.current.rotation.set(
          pinned ? 0.16 : Math.sin(t * 1.1) * 0.05 + neckPitch * 0.45 - p * 0.18 - (chainedPull ? pullCycle * 0.1 : 0),
          chainedPull ? pullSide * 0.18 : moving ? Math.sin(t * 0.5) * 0.06 : 0,
          chainedPull ? pullSide * 0.08 : 0
        );
      }
    }
    if (brokenSkullRef.current) brokenSkullRef.current.visible = brokenHead && !headless;
    if (rightEyeRef.current) rightEyeRef.current.visible = !brokenHead;
    if (leftEyeRef.current) leftEyeRef.current.scale.setScalar(brokenHead ? 0.6 : 1);
    if (upperJawRef.current) upperJawRef.current.rotation.x = upperJawPitch - p * 0.08 - (chainedPull && !spitActive ? Math.max(0, pullCycle) * 0.08 : 0);
    if (lowerJawRef.current) lowerJawRef.current.rotation.x = lowerJawPitch + p * 0.22 + (chainedPull && !spitActive ? Math.max(0, pullCycle) * 0.14 : 0);
    if (tongueRef.current) {
      tongueRef.current.rotation.set(tongueCurl, Math.sin(t * 1.6) * 0.1, 0);
    }

    // Braços largos projetados à frente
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
            : chainedPull
              ? -0.25 + Math.sin(pullTime + phase * 0.5) * 0.32
              : moving
                ? Math.sin(t + phase) * 0.3
                : Math.sin(t * 0.7) * 0.07;
        armGroup.rotation.set(
          -0.2 + swing - armWindup * 0.52 - armSlash * 0.58 - p * 0.32 - (chainedPull ? 0.36 : 0),
          sign * (-armWindup * 0.1 + armSlash * 0.2 + (chainedPull ? 0.22 : 0)),
          sign * (0.28 + armWindup * 0.26 + p * 0.22 + (chainedPull ? 0.32 + Math.sin(pullTime + phase) * 0.14 : 0))
        );
      }
      if (foreGroup) {
        foreGroup.rotation.set(
          -0.75 - armWindup * 0.32 + armSlash * 0.45 - (moving ? 0.14 : 0.05) + (chainedPull ? 0.34 + Math.sin(pullTime + phase) * 0.16 : 0),
          sign * armSlash * 0.08,
          sign * 0.06
        );
      }
      if (handGroup) {
        handGroup.rotation.x = -armWindup * 0.16 + armSlash * 0.26 + (chainedPull ? 0.2 : 0);
      }
    }
    if (armStumpRef.current) {
      armStumpRef.current.visible = missingArm;
    }

    // Pernas abertas e musculosas
    for (const side of ["left", "right"] as const) {
      const sign = side === "left" ? 1 : -1;
      const phase = side === "left" ? 0 : Math.PI;
      const legGroup = side === "left" ? leftLegRef.current : rightLegRef.current;
      const kneeGroup = side === "left" ? leftKneeRef.current : rightKneeRef.current;
      const footGroup = side === "left" ? leftFootRef.current : rightFootRef.current;
      const hideLeg = missingLeg && side === "right";

      if (legGroup) {
        legGroup.visible = !hideLeg;
        legGroup.scale.setScalar(hideLeg ? 0.0001 : 1);
        if (fallen) {
          legGroup.rotation.set(0.28, 0, sign * 0.2);
        } else if (pinned) {
          legGroup.rotation.set(0.2, 0, 0);
        } else {
          const stride = moving ? Math.sin(t + phase) * 0.5 : 0.02;
          legGroup.rotation.set(-0.24 + stride, 0, sign * 0.14);
        }
      }
      if (kneeGroup) {
        if (fallen) {
          kneeGroup.rotation.x = 0.42;
        } else if (pinned) {
          kneeGroup.rotation.x = 0.34;
        } else {
          const lift = moving ? Math.max(0, -Math.cos(t + phase)) * 0.6 : 0;
          kneeGroup.rotation.x = 0.44 + lift;
        }
      }
      if (footGroup) {
        if (fallen || pinned) {
          footGroup.rotation.x = 0.15;
        } else {
          const stride = moving ? Math.sin(t + phase) * 0.2 : 0;
          footGroup.rotation.x = -0.2 - stride * 0.32;
        }
      }
    }
    if (legStumpRef.current) {
      legStumpRef.current.visible = missingLeg;
    }
  });

  return (
    <group ref={rootRef} name="Monster08LowPolyRoot" scale={baseScale}>
      {/* GRUPO QUADRIL */}
      <group ref={hipsRef} name="HipsGroup" position={[0, 0.82, -0.32]}>
        <mesh geometry={assets.pelvisGeo} material={assets.fleshRedMat} castShadow receiveShadow />

        {/* COTO DA PERNA DIREITA AMPUTADA */}
        <group ref={legStumpRef} position={[-0.5, 0.02, 0.06]} visible={false}>
          <mesh geometry={assets.stumpGeo} material={assets.goreMat} position={[0, -0.08, 0]} />
        </group>

        {/* GRUPO PERNA ESQUERDA ARTICULADA */}
        <group ref={leftLegRef} name="LeftLegGroup" position={[0.5, 0.02, 0.06]}>
          <mesh
            geometry={assets.thighGeo}
            material={assets.fleshRedMat}
            position={[0.1, -0.18, 0.04]}
            rotation={[-0.12, 0, -0.32]}
            castShadow
            receiveShadow
          />
          <group ref={leftKneeRef} name="LeftKneeGroup" position={[0.2, -0.36, 0.08]}>
            <mesh
              geometry={assets.shinGeo}
              material={assets.armTerracottaMat}
              position={[0.05, -0.18, -0.04]}
              rotation={[0.22, 0, -0.16]}
              castShadow
              receiveShadow
            />
            <group ref={leftFootRef} name="LeftFootGroup" position={[0.09, -0.35, -0.06]}>
              <mesh
                geometry={assets.footPadGeo}
                material={assets.fleshRedMat}
                position={[0, -0.05, 0.16]}
                castShadow
                receiveShadow
              />
              {([-0.11, 0, 0.11] as const).map((tx, idx) => (
                <mesh
                  key={`m8-ltoe-${idx}`}
                  geometry={assets.clawGeo}
                  material={assets.boneMat}
                  position={[tx, -0.08, 0.42]}
                  rotation={[Math.PI * 0.48, 0, 0]}
                  castShadow
                />
              ))}
            </group>
          </group>
        </group>

        {/* GRUPO PERNA DIREITA ARTICULADA */}
        <group ref={rightLegRef} name="RightLegGroup" position={[-0.5, 0.02, 0.06]}>
          <mesh
            geometry={assets.thighGeo}
            material={assets.fleshRedMat}
            position={[-0.1, -0.18, 0.04]}
            rotation={[-0.12, 0, 0.32]}
            castShadow
            receiveShadow
          />
          <group ref={rightKneeRef} name="RightKneeGroup" position={[-0.2, -0.36, 0.08]}>
            <mesh
              geometry={assets.shinGeo}
              material={assets.armTerracottaMat}
              position={[-0.05, -0.18, -0.04]}
              rotation={[0.22, 0, 0.16]}
              castShadow
              receiveShadow
            />
            <group ref={rightFootRef} name="RightFootGroup" position={[-0.09, -0.35, -0.06]}>
              <mesh
                geometry={assets.footPadGeo}
                material={assets.fleshRedMat}
                position={[0, -0.05, 0.16]}
                castShadow
                receiveShadow
              />
              {([-0.11, 0, 0.11] as const).map((tx, idx) => (
                <mesh
                  key={`m8-rtoe-${idx}`}
                  geometry={assets.clawGeo}
                  material={assets.boneMat}
                  position={[tx, -0.08, 0.42]}
                  rotation={[Math.PI * 0.48, 0, 0]}
                  castShadow
                />
              ))}
            </group>
          </group>
        </group>

        {/* GRUPO TRONCO ARTICULADO (SPINE -> CHEST + CORCUNDA -> NECK) */}
        <group ref={spineRef} name="TorsoGroup" position={[0, 0.34, -0.04]}>
          <mesh geometry={assets.spineGeo} material={assets.fleshRedMat} castShadow receiveShadow />
          <mesh
            geometry={assets.bellyGeo}
            material={assets.bellyTanMat}
            position={[0, 0.04, 0.4]}
          />

          {/* PEITORAL LARGO E CORCUNDA PROEMINENTE */}
          <group ref={chestRef} name="ChestGroup" position={[0, 0.48, 0.18]}>
            <mesh geometry={assets.chestGeo} material={assets.fleshRedMat} castShadow receiveShadow />
            <mesh
              geometry={assets.bellyGeo}
              material={assets.bellyTanMat}
              position={[0, -0.04, 0.44]}
            />
            <mesh
              geometry={assets.humpGeo}
              material={assets.humpCoralMat}
              position={[0, 0.3, -0.22]}
              castShadow
              receiveShadow
            />

            {/* COTO DO BRAÇO DIREITO AMPUTADO */}
            <group ref={armStumpRef} position={[-0.58, 0.08, 0.14]} visible={false}>
              <mesh
                geometry={assets.stumpGeo}
                material={assets.goreMat}
                rotation={[0, 0, Math.PI * 0.45]}
              />
            </group>

            {/* GRUPO BRAÇO ESQUERDO ARTICULADO */}
            <group ref={leftArmRef} name="LeftArmGroup" position={[0.58, 0.08, 0.14]}>
              <mesh geometry={assets.shoulderGeo} material={assets.humpCoralMat} castShadow />
              <mesh
                geometry={assets.upperArmGeo}
                material={assets.armTerracottaMat}
                position={[0.18, -0.1, 0.04]}
                rotation={[0.22, 0, -0.82]}
                castShadow
              />
              <group ref={leftForearmRef} name="LeftForearmGroup" position={[0.32, -0.18, 0.18]}>
                <mesh
                  geometry={assets.forearmGeo}
                  material={assets.armTerracottaMat}
                  position={[0.02, -0.04, 0.22]}
                  rotation={[1.38, 0, -0.06]}
                  castShadow
                />
                <group ref={leftHandRef} name="LeftHandGroup" position={[0.04, -0.08, 0.46]}>
                  <mesh geometry={assets.handGeo} material={assets.fleshRedMat} castShadow />
                  {([-0.08, 0, 0.08] as const).map((cx, idx) => (
                    <mesh
                      key={`m8-lclaw-${idx}`}
                      geometry={assets.clawGeo}
                      material={assets.boneMat}
                      position={[cx, -0.04, 0.18]}
                      rotation={[Math.PI * 0.56, 0, 0]}
                    />
                  ))}
                </group>
              </group>
            </group>

            {/* GRUPO BRAÇO DIREITO ARTICULADO */}
            <group ref={rightArmRef} name="RightArmGroup" position={[-0.58, 0.08, 0.14]}>
              <mesh geometry={assets.shoulderGeo} material={assets.humpCoralMat} castShadow />
              <mesh
                geometry={assets.upperArmGeo}
                material={assets.armTerracottaMat}
                position={[-0.18, -0.1, 0.04]}
                rotation={[0.22, 0, 0.82]}
                castShadow
              />
              <group ref={rightForearmRef} name="RightForearmGroup" position={[-0.32, -0.18, 0.18]}>
                <mesh
                  geometry={assets.forearmGeo}
                  material={assets.armTerracottaMat}
                  position={[-0.02, -0.04, 0.22]}
                  rotation={[1.38, 0, 0.06]}
                  castShadow
                />
                <group ref={rightHandRef} name="RightHandGroup" position={[-0.04, -0.08, 0.46]}>
                  <mesh geometry={assets.handGeo} material={assets.fleshRedMat} castShadow />
                  {([-0.08, 0, 0.08] as const).map((cx, idx) => (
                    <mesh
                      key={`m8-rclaw-${idx}`}
                      geometry={assets.clawGeo}
                      material={assets.boneMat}
                      position={[cx, -0.04, 0.18]}
                      rotation={[Math.PI * 0.56, 0, 0]}
                    />
                  ))}
                </group>
              </group>
            </group>

            {/* PESCOÇO */}
            <group ref={neckRef} name="NeckGroup" position={[0, 0.16, 0.34]}>
              <mesh
                geometry={assets.neckGeo}
                material={assets.fleshRedMat}
                position={[0, 0.02, 0.1]}
                rotation={[0.82, 0, 0]}
                castShadow
              />
              <mesh
                ref={neckStumpRef}
                geometry={assets.stumpGeo}
                material={assets.goreMat}
                position={[0, 0.04, 0.18]}
                rotation={[0.6, 0, 0]}
                visible={false}
              />

              {/* GRUPO CABEÇA ARTICULADA (FOCINHO + MANDÍBULA + LÍNGUA) */}
              <group ref={headRef} name="HeadGroup" position={[0, 0.02, 0.26]}>
                <group ref={upperJawRef} name="UpperJawGroup" position={[0, 0.02, 0.08]}>
                  <mesh
                    geometry={assets.skullGeo}
                    material={assets.fleshRedMat}
                    position={[0, 0.04, 0.14]}
                    castShadow
                    receiveShadow
                  />
                  <mesh
                    geometry={assets.upperJawGeo}
                    material={assets.humpCoralMat}
                    position={[0, 0.14, 0.2]}
                  />
                  <mesh
                    ref={leftEyeRef}
                    geometry={assets.eyeGeo}
                    material={assets.eyeMat}
                    position={[0.16, 0.09, 0.36]}
                  />
                  <mesh
                    ref={rightEyeRef}
                    geometry={assets.eyeGeo}
                    material={assets.eyeMat}
                    position={[-0.16, 0.09, 0.36]}
                  />
                  {([-0.12, -0.04, 0.04, 0.12] as const).map((fx, idx) => (
                    <mesh
                      key={`m8-ufang-${idx}`}
                      geometry={assets.fangGeo}
                      material={assets.boneMat}
                      position={[fx, -0.1, 0.38 - Math.abs(fx) * 0.3]}
                      rotation={[Math.PI, 0, 0]}
                    />
                  ))}
                </group>

                <group ref={lowerJawRef} name="LowerJawGroup" position={[0, -0.12, 0.08]}>
                  <mesh
                    geometry={assets.lowerJawGeo}
                    material={assets.mawDarkMat}
                    position={[0, -0.03, 0.2]}
                    castShadow
                  />
                  {([-0.09, 0, 0.09] as const).map((fx, idx) => (
                    <mesh
                      key={`m8-lfang-${idx}`}
                      geometry={assets.fangGeo}
                      material={assets.boneMat}
                      position={[fx, 0.06, 0.36 - Math.abs(fx) * 0.25]}
                      scale={[0.85, 0.85, 0.85]}
                    />
                  ))}

                  {/* Língua pendente articulada */}
                  <group ref={tongueRef} name="TongueGroup" position={[0, 0, 0.26]}>
                    <mesh
                      geometry={assets.tongueGeo}
                      material={assets.tongueMat}
                      position={[0, -0.1, 0.08]}
                      rotation={[0.85, 0, 0]}
                    />
                  </group>
                </group>

                {/* VFX de Gosma Ácida na Boca */}
                <group ref={slimeGroupRef} position={[0, -0.02, 0.54]} visible={false}>
                  <mesh ref={slimeOrbRef} geometry={assets.slimeOrbGeo} material={assets.slimeCoreMat} />
                  <mesh
                    ref={slimeStreamRef}
                    geometry={assets.slimeStreamGeo}
                    material={assets.slimeCoreMat}
                  />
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
