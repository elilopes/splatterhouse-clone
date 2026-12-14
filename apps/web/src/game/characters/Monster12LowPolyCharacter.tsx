import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { ProceduralMonsterKind } from "./MonsterProceduralCharacter";

export type Monster12LowPolyProps = {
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

const BITE_DURATION = 0.72;
const SPIT_DURATION = 0.88;

function smoothPulse(value: number, start: number, peak: number, end: number): number {
  const riseT = THREE.MathUtils.clamp((value - start) / Math.max(0.0001, peak - start), 0, 1);
  const fallT = THREE.MathUtils.clamp((value - peak) / Math.max(0.0001, end - peak), 0, 1);
  const rise = riseT * riseT * (3 - 2 * riseT);
  const fall = 1 - fallT * fallT * (3 - 2 * fallT);
  return rise * fall;
}

/**
 * Gera uma malha low-poly facetada a partir de um icosaedro/dodecaedro deformado organicamente,
 * preservando baixa contagem de polígonos e normais planas (flat shading).
 */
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
        Math.sin(x * 4.7 + seed) *
        Math.cos(y * 5.3 + seed * 1.3) *
        Math.sin(z * 4.1 + seed * 0.7);
    const nx = x * rx * taper * noise;
    const ny = y * ry * noise;
    const nz = z * rz * taper * noise + hunchZ * (1 - Math.abs(y));
    pos.setXYZ(i, nx, ny, nz);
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

export default function Monster12LowPolyCharacter({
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
}: Monster12LowPolyProps) {
  const rootRef = useRef<THREE.Group>(null);
  const hipsRef = useRef<THREE.Group>(null);
  const spineRef = useRef<THREE.Group>(null);
  const chestRef = useRef<THREE.Group>(null);
  const neckRef = useRef<THREE.Group>(null);
  const headRef = useRef<THREE.Group>(null);
  const upperJawRef = useRef<THREE.Group>(null);
  const lowerJawRef = useRef<THREE.Group>(null);
  const tongueRef = useRef<THREE.Group>(null);
  const tongueTipRef = useRef<THREE.Group>(null);

  const leftArmRef = useRef<THREE.Group>(null);
  const leftForearmRef = useRef<THREE.Group>(null);
  const rightArmRef = useRef<THREE.Group>(null);
  const rightForearmRef = useRef<THREE.Group>(null);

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
  const biteAnimRef = useRef({ lastTrigger: biteTrigger, elapsed: BITE_DURATION });
  const spitAnimRef = useRef({ lastTrigger: spitTrigger, elapsed: SPIT_DURATION });

  if (biteTrigger !== biteAnimRef.current.lastTrigger) {
    biteAnimRef.current.lastTrigger = biteTrigger;
    if (biteTrigger > 0) biteAnimRef.current.elapsed = 0;
  }
  if (spitTrigger !== spitAnimRef.current.lastTrigger) {
    spitAnimRef.current.lastTrigger = spitTrigger;
    if (spitTrigger > 0) spitAnimRef.current.elapsed = 0;
  }

  const assets = useMemo(() => {
    const tintMul = kind === "brute" ? 0.92 : kind === "crawler" ? 1.04 : 1.0;

    const makeSkinMat = (hex: string, roughness: number, metalness = 0.04) => {
      const c = new THREE.Color(hex).multiplyScalar(tintMul);
      return new THREE.MeshStandardMaterial({
        color: c,
        roughness,
        metalness,
        flatShading: true,
      });
    };

    // Paleta extraída diretamente da textura WebP original de splatter-monstro12.glb
    const skinCrimsonMat = makeSkinMat("#591913", 0.78);
    const skinDarkMat = makeSkinMat("#43120d", 0.82);
    const crestRedMat = makeSkinMat("#77281f", 0.72);
    const bellyOchreMat = makeSkinMat("#a5994d", 0.74);
    const mawDarkMat = new THREE.MeshStandardMaterial({
      color: "#2b0706",
      roughness: 0.34,
      flatShading: true,
    });
    const tongueMat = new THREE.MeshStandardMaterial({
      color: "#764c26",
      roughness: 0.28,
      metalness: 0.04,
      flatShading: true,
    });
    const boneMat = new THREE.MeshStandardMaterial({
      color: "#d9ceb8",
      roughness: 0.48,
      flatShading: true,
    });
    const eyeMat = new THREE.MeshStandardMaterial({
      color: "#ff532b",
      emissive: "#b82008",
      emissiveIntensity: 1.2,
      roughness: 0.25,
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
      skinCrimsonMat,
      skinDarkMat,
      crestRedMat,
      bellyOchreMat,
      mawDarkMat,
      tongueMat,
      boneMat,
      goreMat,
    ].map((mat) => ({
      mat,
      baseEmissive: mat.emissive.clone(),
      baseEmissiveIntensity: mat.emissiveIntensity,
    }));

    // Geometrias low-poly baseadas nas seções transversais reais de splatter-monstro12.glb
    const pelvisGeo = createLowPolyHull(0.54, 0.28, 0.56, 1.2, 1, 1.08, 0.85, -0.05);
    const spineGeo = createLowPolyHull(0.56, 0.32, 0.62, 2.4, 1, 0.95, 1.05, -0.08);
    const chestGeo = createLowPolyHull(0.46, 0.34, 0.66, 3.7, 1, 0.88, 1.12, -0.14);
    const bellyLowerGeo = createLowPolyHull(0.36, 0.26, 0.18, 4.1, 0, 0.9, 1.05, 0.04);
    const bellyUpperGeo = createLowPolyHull(0.32, 0.26, 0.18, 5.2, 0, 0.82, 1.08, 0.06);
    const neckGeo = createFacetedPrism(0.28, 0.38, 0.44, 7);
    const humpRidgeGeo = createFacetedCone(0.14, 0.34, 4);

    // Cabeça / focinho serpentino e mandíbulas articuladas
    const skullGeo = createLowPolyHull(0.34, 0.24, 0.44, 6.3, 1, 0.72, 1.1, 0.05);
    const snoutCapGeo = createLowPolyHull(0.27, 0.14, 0.36, 7.1, 0, 0.68, 1.08, 0.04);
    const lowerJawGeo = createLowPolyHull(0.24, 0.11, 0.34, 8.4, 0, 0.82, 0.96, 0.02);
    const mawCavityGeo = createLowPolyHull(0.2, 0.08, 0.28, 9.0, 0, 0.9, 0.9, 0);
    const fangGeo = createFacetedCone(0.032, 0.13, 4);
    const eyeGeo = createLowPolyHull(0.055, 0.042, 0.05, 9.7, 0);
    const tongueSegGeo = createFacetedPrism(0.075, 0.105, 0.26, 5);
    const tongueTipGeo = createFacetedCone(0.072, 0.24, 5);

    // Braços / garras escapulares articulados
    const upperArmGeo = createFacetedPrism(0.09, 0.072, 0.32, 5);
    const forearmGeo = createFacetedPrism(0.068, 0.052, 0.28, 5);
    const handClawGeo = createFacetedCone(0.036, 0.18, 4);

    // Pernas flexionadas e pés com garras
    const thighGeo = createFacetedPrism(0.22, 0.17, 0.42, 6);
    const shinGeo = createFacetedPrism(0.16, 0.13, 0.4, 6);
    const footPadGeo = createLowPolyHull(0.2, 0.09, 0.28, 10.5, 0, 0.82, 1.05, 0.04);
    const toeClawGeo = createFacetedCone(0.052, 0.24, 4);

    // Gore / desmembramento e VFX de gosma
    const stumpGeo = createFacetedPrism(0.18, 0.24, 0.16, 7);
    const brainGeo = createLowPolyHull(0.22, 0.15, 0.2, 11.2, 0);
    const femurGeo = createFacetedPrism(0.05, 0.06, 0.2, 6);
    const slimeOrbGeo = new THREE.IcosahedronGeometry(0.1, 0);
    const slimeStreamGeo = createFacetedPrism(0.035, 0.075, 0.45, 6);
    slimeStreamGeo.rotateX(Math.PI / 2);
    const slimeDropGeo = new THREE.IcosahedronGeometry(0.055, 0);

    const slimeDropConfigs = [
      { delay: 0.22, speed: 1.65, arcY: 0.14, spreadX: 0.0, baseScale: 1.05 },
      { delay: 0.26, speed: 1.9, arcY: 0.19, spreadX: 0.16, baseScale: 0.86 },
      { delay: 0.28, speed: 1.75, arcY: 0.1, spreadX: -0.15, baseScale: 0.84 },
      { delay: 0.32, speed: 2.05, arcY: 0.15, spreadX: 0.09, baseScale: 0.72 },
      { delay: 0.36, speed: 1.4, arcY: -0.04, spreadX: -0.09, baseScale: 0.78 },
    ];
    const slimeDrops: SlimeDrop[] = slimeDropConfigs.map((cfg) => ({
      mesh: new THREE.Mesh(slimeDropGeo, slimeDropMat),
      ...cfg,
    }));

    const disposables: Array<{ dispose: () => void }> = [
      skinCrimsonMat,
      skinDarkMat,
      crestRedMat,
      bellyOchreMat,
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
      bellyLowerGeo,
      bellyUpperGeo,
      neckGeo,
      humpRidgeGeo,
      skullGeo,
      snoutCapGeo,
      lowerJawGeo,
      mawCavityGeo,
      fangGeo,
      eyeGeo,
      tongueSegGeo,
      tongueTipGeo,
      upperArmGeo,
      forearmGeo,
      handClawGeo,
      thighGeo,
      shinGeo,
      footPadGeo,
      toeClawGeo,
      stumpGeo,
      brainGeo,
      femurGeo,
      slimeOrbGeo,
      slimeStreamGeo,
      slimeDropGeo,
    ];

    return {
      skinCrimsonMat,
      skinDarkMat,
      crestRedMat,
      bellyOchreMat,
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
      bellyLowerGeo,
      bellyUpperGeo,
      neckGeo,
      humpRidgeGeo,
      skullGeo,
      snoutCapGeo,
      lowerJawGeo,
      mawCavityGeo,
      fangGeo,
      eyeGeo,
      tongueSegGeo,
      tongueTipGeo,
      upperArmGeo,
      forearmGeo,
      handClawGeo,
      thighGeo,
      shinGeo,
      footPadGeo,
      toeClawGeo,
      stumpGeo,
      brainGeo,
      femurGeo,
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
        ? [0.82, 0.71, 0.84]
        : [1, 1, 1];

  useFrame((_, dt) => {
    const clampedDt = Math.min(dt, 0.05);
    const strideRate = kind === "crawler" ? 6.8 : kind === "brute" ? 4.2 : 5.2;

    if (!fallen && !pinned) {
      animClockRef.current += clampedDt * (moving ? strideRate : 1.35);
    }

    if (biteAnimRef.current.elapsed < BITE_DURATION) {
      biteAnimRef.current.elapsed = Math.min(BITE_DURATION, biteAnimRef.current.elapsed + clampedDt);
    }
    if (spitAnimRef.current.elapsed < SPIT_DURATION) {
      spitAnimRef.current.elapsed = Math.min(SPIT_DURATION, spitAnimRef.current.elapsed + clampedDt);
    }

    const t = animClockRef.current;
    const p = pinned ? 0 : THREE.MathUtils.clamp(attackPulse, 0, 1);

    const biteActive = biteAnimRef.current.elapsed < BITE_DURATION;
    const spitActive = spitAnimRef.current.elapsed < SPIT_DURATION;
    const biteP = biteActive ? biteAnimRef.current.elapsed / BITE_DURATION : 0;
    const spitP = spitActive ? spitAnimRef.current.elapsed / SPIT_DURATION : 0;

    // 1. Cinemática de mordida, cuspe e respiração
    let upperJawPitch = -0.04 - Math.max(0, Math.sin(t * 0.7)) * 0.04;
    let lowerJawPitch = 0.14 + Math.sin(t * 0.7) * 0.08;
    let tongueCurl = 0.25 + Math.sin(t * 1.1) * 0.12;
    let spineAttackPitch = 0;
    let neckAttackPitch = 0;
    let armWindup = 0;
    let armSlash = 0;

    if (biteActive && !fallen && !pinned) {
      const windup = smoothPulse(biteP, 0.0, 0.28, 0.44);
      const snap = smoothPulse(biteP, 0.34, 0.52, 0.95);
      upperJawPitch = -windup * 0.24 + snap * 0.08;
      lowerJawPitch = 0.16 + windup * 0.44 - snap * 0.18;
      tongueCurl = 0.25 - windup * 0.24 + snap * 0.28;
      spineAttackPitch = -windup * 0.16 + snap * 0.24;
      neckAttackPitch = -windup * 0.14 + snap * 0.18;
      armWindup = windup;
      armSlash = snap;
    }

    if (spitActive && !fallen && !pinned) {
      const inhale = smoothPulse(spitP, 0.0, 0.28, 0.46);
      const blast = smoothPulse(spitP, 0.26, 0.48, 0.96);
      const open = Math.max(inhale * 0.85, blast);
      upperJawPitch = Math.min(upperJawPitch, -open * 0.26);
      lowerJawPitch = Math.max(lowerJawPitch, 0.18 + open * 0.48);
      tongueCurl = -open * 0.18;
      spineAttackPitch += -inhale * 0.2 + blast * 0.18;
      neckAttackPitch += -inhale * 0.16 + blast * 0.1;
    }

    // 2. Materiais (flash de dano / brilho ácido / dissolução)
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
        entry.mat.emissiveIntensity = glow * 0.32;
      } else {
        entry.mat.emissive.copy(entry.baseEmissive);
        entry.mat.emissiveIntensity = entry.baseEmissiveIntensity;
      }
    }

    // 3. VFX de gosma verde na boca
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

    // 4. Grupo Raiz e colapso / derretimento no chão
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

    // 5. Quadril / Tronco (Spine -> Chest -> Neck)
    if (hipsRef.current) {
      if (fallen) {
        hipsRef.current.position.set(0, 0.36, -0.15);
        hipsRef.current.rotation.set(Math.PI * 0.42, 0.14, -0.18);
      } else if (pinned) {
        hipsRef.current.position.set(0, 0.95, -0.24);
        hipsRef.current.rotation.set(0.14, 0, 0);
      } else if (chainedPull) {
        const braceBob = Math.abs(pullCycle) * 0.048;
        hipsRef.current.position.set(
          pullSide * 0.06,
          0.91 + braceBob,
          -0.2 + Math.max(0, pullCycle) * 0.22 - pullSnap * 0.06
        );
        hipsRef.current.rotation.set(
          0.12 + pullCycle * 0.08,
          pullSide * 0.16,
          pullSide * 0.07
        );
      } else {
        const bob = moving ? Math.abs(Math.sin(t)) * 0.055 : Math.sin(t * 0.8) * 0.014;
        hipsRef.current.position.set(0, 0.95 + bob, -0.24);
        hipsRef.current.rotation.set(
          moving ? 0.05 : 0,
          moving ? Math.sin(t) * 0.08 : 0,
          moving ? Math.sin(t) * 0.045 : 0
        );
      }
    }

    if (spineRef.current) {
      const sway = fallen || pinned ? 0 : chainedPull ? pullSide * 0.14 : moving ? Math.sin(t) * 0.1 : Math.sin(t * 0.7) * 0.035;
      spineRef.current.rotation.set(
        (pinned ? 0.14 : chainedPull ? 0.2 + Math.max(0, pullCycle) * 0.18 : moving ? 0.08 : 0.02) + spineAttackPitch * 0.55 + p * 0.22,
        sway * 0.65,
        sway
      );
    }

    if (chestRef.current) {
      const sway = fallen || pinned ? 0 : chainedPull ? pullSide * 0.16 : moving ? Math.sin(t - 0.5) * 0.09 : Math.sin(t * 0.7 - 0.5) * 0.03;
      chestRef.current.rotation.set(
        (pinned ? 0.18 : chainedPull ? 0.24 + Math.max(0, pullCycle) * 0.16 : 0.14) + spineAttackPitch * 0.65 + p * 0.18,
        -sway * 0.45,
        sway * 0.8
      );
    }

    if (neckRef.current) {
      const sway = fallen || pinned ? 0 : chainedPull ? pullSide * 0.1 : moving ? Math.sin(t - 1.0) * 0.07 : Math.sin(t * 0.7 - 1.0) * 0.025;
      neckRef.current.rotation.set(
        (pinned ? 0.2 : 0.18) + neckAttackPitch + p * 0.14 - (chainedPull ? pullCycle * 0.08 : 0),
        sway * 0.5,
        -sway * 0.4
      );
    }
    if (neckStumpRef.current) {
      neckStumpRef.current.visible = headless;
    }

    // 6. Grupo Cabeça / Focinho / Mandíbula / Língua
    if (headRef.current) {
      if (brokenHead && !headless) {
        headRef.current.visible = true;
        headRef.current.scale.set(0.88, 0.58, 0.75);
        headRef.current.rotation.set(0.28, 0.14, -0.46);
      } else {
        headRef.current.visible = !headless;
        headRef.current.scale.setScalar(headless ? 0.0001 : 1);
        headRef.current.rotation.set(
          pinned ? 0.16 : Math.sin(t * 1.1) * 0.05 - p * 0.2 - (chainedPull ? pullCycle * 0.1 : 0),
          chainedPull ? pullSide * 0.18 : moving ? Math.sin(t * 0.5) * 0.07 : 0,
          chainedPull ? pullSide * 0.08 : 0
        );
      }
    }
    if (brokenSkullRef.current) brokenSkullRef.current.visible = brokenHead && !headless;
    if (rightEyeRef.current) rightEyeRef.current.visible = !brokenHead;
    if (leftEyeRef.current) leftEyeRef.current.scale.setScalar(brokenHead ? 0.6 : 1);

    if (upperJawRef.current) {
      upperJawRef.current.rotation.x = upperJawPitch - p * 0.1 - (chainedPull && !spitActive ? Math.max(0, pullCycle) * 0.08 : 0);
    }
    if (lowerJawRef.current) {
      lowerJawRef.current.rotation.x = lowerJawPitch + p * 0.24 + (chainedPull && !spitActive ? Math.max(0, pullCycle) * 0.16 : 0);
    }
    if (tongueRef.current) {
      tongueRef.current.rotation.set(
        tongueCurl,
        Math.sin(t * 1.6) * 0.1,
        Math.cos(t * 1.3) * 0.06
      );
    }
    if (tongueTipRef.current) {
      tongueTipRef.current.rotation.x = 0.22 + Math.sin(t * 2.1) * 0.18;
    }

    // 7. Grupos Braços / Garras articuladas
    for (const side of ["left", "right"] as const) {
      const sign = side === "left" ? 1 : -1;
      const armGroup = side === "left" ? leftArmRef.current : rightArmRef.current;
      const foreGroup = side === "left" ? leftForearmRef.current : rightForearmRef.current;
      const hideArm = missingArm && side === "right";

      if (armGroup) {
        armGroup.visible = !hideArm;
        armGroup.scale.setScalar(hideArm ? 0.0001 : 1);
        const phase = side === "left" ? 0 : Math.PI;
        const swing = fallen
          ? 0.4
          : pinned
            ? 0.25
            : chainedPull
              ? -0.22 + Math.sin(pullTime + phase * 0.5) * 0.32
              : moving
                ? Math.sin(t + phase) * 0.26
                : Math.sin(t * 0.7) * 0.06;
        armGroup.rotation.set(
          -0.25 + swing - armWindup * 0.45 - armSlash * 0.52 - p * 0.35 - (chainedPull ? 0.36 : 0),
          sign * (0.14 + armSlash * 0.18 + (chainedPull ? 0.16 : 0)),
          sign * (0.22 + armWindup * 0.28 + p * 0.24 + (chainedPull ? 0.34 + Math.sin(pullTime + phase) * 0.14 : 0))
        );
      }
      if (foreGroup) {
        foreGroup.rotation.set(
          -0.55 - armWindup * 0.32 + armSlash * 0.42 - (moving ? 0.16 : 0.06) + (chainedPull ? 0.32 + Math.sin(pullTime + (side === "left" ? 0 : Math.PI)) * 0.16 : 0),
          0,
          sign * 0.1
        );
      }
    }
    if (armStumpRef.current) {
      armStumpRef.current.visible = missingArm;
    }

    // 8. Grupos Pernas flexionadas / Pés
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
          legGroup.rotation.set(0.28, 0, side === "left" ? 0.2 : -0.2);
        } else if (pinned) {
          legGroup.rotation.set(0.22, 0, 0);
        } else {
          const stride = moving ? Math.sin(t + phase) * 0.56 : 0.04;
          legGroup.rotation.set(-0.28 + stride, 0, side === "left" ? 0.06 : -0.06);
        }
      }
      if (kneeGroup) {
        if (fallen) {
          kneeGroup.rotation.x = 0.45;
        } else if (pinned) {
          kneeGroup.rotation.x = 0.35;
        } else {
          const lift = moving ? Math.max(0, -Math.cos(t + phase)) * 0.65 : 0;
          kneeGroup.rotation.x = 0.46 + lift;
        }
      }
      if (footGroup) {
        if (fallen || pinned) {
          footGroup.rotation.x = 0.15;
        } else {
          const stride = moving ? Math.sin(t + phase) * 0.22 : 0;
          footGroup.rotation.x = -0.18 - stride * 0.35;
        }
      }
    }
    if (legStumpRef.current) {
      legStumpRef.current.visible = missingLeg;
    }
  });

  return (
    <group ref={rootRef} name="Monster12LowPolyRoot" scale={baseScale}>
      {/* GRUPO QUADRIL / BASE DO TRONCO */}
      <group ref={hipsRef} name="HipsGroup" position={[0, 0.99, -0.24]}>
        <mesh geometry={assets.pelvisGeo} material={assets.skinCrimsonMat} castShadow receiveShadow />
        <mesh
          geometry={assets.bellyLowerGeo}
          material={assets.bellyOchreMat}
          position={[0, 0.04, 0.44]}
          castShadow
        />

        {/* COTO DA PERNA DIREITA AMPUTADA */}
        <group ref={legStumpRef} position={[-0.45, -0.12, 0.08]} visible={false}>
          <mesh geometry={assets.stumpGeo} material={assets.goreMat} position={[0, -0.08, 0]} />
          <mesh
            geometry={assets.femurGeo}
            material={assets.boneMat}
            position={[0, -0.2, 0.02]}
            rotation={[0, 0, -0.14]}
          />
        </group>

        {/* GRUPO PERNA ESQUERDA ARTICULADA */}
        <group ref={leftLegRef} name="LeftLegGroup" position={[0.45, -0.12, 0.08]}>
          <mesh
            geometry={assets.thighGeo}
            material={assets.skinCrimsonMat}
            position={[0.04, -0.18, -0.04]}
            rotation={[0.24, 0, -0.14]}
            castShadow
            receiveShadow
          />
          <group ref={leftKneeRef} name="LeftKneeGroup" position={[0.09, -0.35, -0.1]}>
            <mesh
              geometry={assets.shinGeo}
              material={assets.skinDarkMat}
              position={[0.02, -0.19, -0.05]}
              rotation={[-0.36, 0, -0.06]}
              castShadow
              receiveShadow
            />
            <group ref={leftFootRef} name="LeftFootGroup" position={[0.04, -0.36, -0.12]}>
              <mesh
                geometry={assets.footPadGeo}
                material={assets.skinDarkMat}
                position={[0, -0.05, 0.16]}
                castShadow
                receiveShadow
              />
              {([-0.1, 0, 0.1] as const).map((tx, idx) => (
                <mesh
                  key={`ltoe-${idx}`}
                  geometry={assets.toeClawGeo}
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
        <group ref={rightLegRef} name="RightLegGroup" position={[-0.45, -0.12, 0.08]}>
          <mesh
            geometry={assets.thighGeo}
            material={assets.skinCrimsonMat}
            position={[-0.04, -0.18, -0.04]}
            rotation={[0.24, 0, 0.14]}
            castShadow
            receiveShadow
          />
          <group ref={rightKneeRef} name="RightKneeGroup" position={[-0.09, -0.35, -0.1]}>
            <mesh
              geometry={assets.shinGeo}
              material={assets.skinDarkMat}
              position={[-0.02, -0.19, -0.05]}
              rotation={[-0.36, 0, 0.06]}
              castShadow
              receiveShadow
            />
            <group ref={rightFootRef} name="RightFootGroup" position={[-0.04, -0.36, -0.12]}>
              <mesh
                geometry={assets.footPadGeo}
                material={assets.skinDarkMat}
                position={[0, -0.05, 0.16]}
                castShadow
                receiveShadow
              />
              {([-0.1, 0, 0.1] as const).map((tx, idx) => (
                <mesh
                  key={`rtoe-${idx}`}
                  geometry={assets.toeClawGeo}
                  material={assets.boneMat}
                  position={[tx, -0.08, 0.42]}
                  rotation={[Math.PI * 0.48, 0, 0]}
                  castShadow
                />
              ))}
            </group>
          </group>
        </group>

        {/* GRUPO TRONCO ARTICULADO (SPINE -> CHEST -> NECK) */}
        <group ref={spineRef} name="TorsoGroup" position={[0, 0.28, -0.06]}>
          <mesh geometry={assets.spineGeo} material={assets.skinCrimsonMat} castShadow receiveShadow />
          <mesh
            geometry={assets.bellyLowerGeo}
            material={assets.bellyOchreMat}
            position={[0, 0.06, 0.48]}
            castShadow
          />
          <mesh
            geometry={assets.humpRidgeGeo}
            material={assets.crestRedMat}
            position={[0, 0.1, -0.62]}
            rotation={[-Math.PI * 0.46, 0, 0]}
          />

          {/* PEITO / CORCUNDA SERPENTINA */}
          <group ref={chestRef} name="ChestGroup" position={[0, 0.42, 0.06]}>
            <mesh geometry={assets.chestGeo} material={assets.skinCrimsonMat} castShadow receiveShadow />
            <mesh
              geometry={assets.bellyUpperGeo}
              material={assets.bellyOchreMat}
              position={[0, -0.02, 0.5]}
              castShadow
            />
            {/* Cristas dorsais low-poly */}
            <mesh
              geometry={assets.humpRidgeGeo}
              material={assets.crestRedMat}
              position={[0, 0.22, -0.58]}
              rotation={[-Math.PI * 0.34, 0, 0]}
            />
            <mesh
              geometry={assets.humpRidgeGeo}
              material={assets.crestRedMat}
              position={[0, 0.42, -0.34]}
              rotation={[-Math.PI * 0.2, 0, 0]}
            />

            {/* COTO DO BRAÇO DIREITO AMPUTADO */}
            <group ref={armStumpRef} position={[-0.44, 0.1, 0.14]} visible={false}>
              <mesh
                geometry={assets.stumpGeo}
                material={assets.goreMat}
                rotation={[0, 0, Math.PI * 0.42]}
                scale={[0.55, 0.7, 0.55]}
              />
            </group>

            {/* GRUPO BRAÇO ESQUERDO ARTICULADO (GARRA ESCAPULAR COMPACTA) */}
            <group ref={leftArmRef} name="LeftArmGroup" position={[0.42, 0.08, 0.14]}>
              <mesh
                geometry={assets.upperArmGeo}
                material={assets.skinCrimsonMat}
                position={[0.08, -0.14, 0.04]}
                rotation={[0.18, 0, -0.26]}
                castShadow
              />
              <group ref={leftForearmRef} name="LeftForearmGroup" position={[0.14, -0.27, 0.1]}>
                <mesh
                  geometry={assets.forearmGeo}
                  material={assets.skinDarkMat}
                  position={[0.02, -0.12, 0.08]}
                  rotation={[0.45, 0, -0.1]}
                  castShadow
                />
                <mesh
                  geometry={assets.handClawGeo}
                  material={assets.boneMat}
                  position={[0.03, -0.24, 0.16]}
                  rotation={[Math.PI * 0.62, 0, -0.12]}
                />
              </group>
            </group>

            {/* GRUPO BRAÇO DIREITO ARTICULADO (GARRA ESCAPULAR COMPACTA) */}
            <group ref={rightArmRef} name="RightArmGroup" position={[-0.42, 0.08, 0.14]}>
              <mesh
                geometry={assets.upperArmGeo}
                material={assets.skinCrimsonMat}
                position={[-0.08, -0.14, 0.04]}
                rotation={[0.18, 0, 0.26]}
                castShadow
              />
              <group ref={rightForearmRef} name="RightForearmGroup" position={[-0.14, -0.27, 0.1]}>
                <mesh
                  geometry={assets.forearmGeo}
                  material={assets.skinDarkMat}
                  position={[-0.02, -0.12, 0.08]}
                  rotation={[0.45, 0, 0.1]}
                  castShadow
                />
                <mesh
                  geometry={assets.handClawGeo}
                  material={assets.boneMat}
                  position={[-0.03, -0.24, 0.16]}
                  rotation={[Math.PI * 0.62, 0, 0.12]}
                />
              </group>
            </group>

            {/* PESCOÇO SERPENTINO */}
            <group ref={neckRef} name="NeckGroup" position={[0, 0.26, 0.26]}>
              <mesh
                geometry={assets.neckGeo}
                material={assets.skinCrimsonMat}
                position={[0, 0.1, 0.1]}
                rotation={[0.62, 0, 0]}
                castShadow
                receiveShadow
              />
              <mesh
                geometry={assets.humpRidgeGeo}
                material={assets.crestRedMat}
                position={[0, 0.26, -0.05]}
                rotation={[-0.15, 0, 0]}
              />

              {/* Coto de decapitação */}
              <mesh
                ref={neckStumpRef}
                geometry={assets.stumpGeo}
                material={assets.goreMat}
                position={[0, 0.16, 0.16]}
                rotation={[0.5, 0, 0]}
                visible={false}
              />

              {/* GRUPO CABEÇA ARTICULADO (FOCINHO, MANDÍBULA, DENTES E LÍNGUA) */}
              <group ref={headRef} name="HeadGroup" position={[0, 0.16, 0.24]}>
                {/* Mandíbula Superior / Crânio */}
                <group ref={upperJawRef} name="UpperJawGroup" position={[0, 0.04, 0.08]}>
                  <mesh
                    geometry={assets.skullGeo}
                    material={assets.skinCrimsonMat}
                    position={[0, 0.04, 0.16]}
                    castShadow
                    receiveShadow
                  />
                  <mesh
                    geometry={assets.snoutCapGeo}
                    material={assets.crestRedMat}
                    position={[0, 0.16, 0.22]}
                    rotation={[0.14, 0, 0]}
                    castShadow
                  />
                  <mesh
                    geometry={assets.mawCavityGeo}
                    material={assets.mawDarkMat}
                    position={[0, -0.08, 0.22]}
                  />

                  {/* Olhos brilhantes */}
                  <mesh
                    ref={leftEyeRef}
                    geometry={assets.eyeGeo}
                    material={assets.eyeMat}
                    position={[0.17, 0.12, 0.34]}
                    rotation={[0, 0.35, -0.15]}
                  />
                  <mesh
                    ref={rightEyeRef}
                    geometry={assets.eyeGeo}
                    material={assets.eyeMat}
                    position={[-0.17, 0.12, 0.34]}
                    rotation={[0, -0.35, 0.15]}
                  />

                  {/* Presas superiores */}
                  {([-0.14, -0.07, 0.07, 0.14] as const).map((fx, idx) => (
                    <mesh
                      key={`ufang-${idx}`}
                      geometry={assets.fangGeo}
                      material={assets.boneMat}
                      position={[fx, -0.12, 0.44 - Math.abs(fx) * 0.45]}
                      rotation={[Math.PI, 0, 0]}
                    />
                  ))}
                </group>

                {/* Mandíbula Inferior Articulada */}
                <group ref={lowerJawRef} name="LowerJawGroup" position={[0, -0.1, 0.06]}>
                  <mesh
                    geometry={assets.lowerJawGeo}
                    material={assets.skinDarkMat}
                    position={[0, -0.03, 0.22]}
                    castShadow
                  />
                  <mesh
                    geometry={assets.mawCavityGeo}
                    material={assets.mawDarkMat}
                    position={[0, 0.04, 0.2]}
                    scale={[0.82, 0.65, 0.85]}
                  />
                  {([-0.1, -0.035, 0.035, 0.1] as const).map((fx, idx) => (
                    <mesh
                      key={`lfang-${idx}`}
                      geometry={assets.fangGeo}
                      material={assets.boneMat}
                      position={[fx, 0.07, 0.42 - Math.abs(fx) * 0.4]}
                      scale={[0.82, 0.82, 0.82]}
                    />
                  ))}

                  {/* Língua pendente articulada */}
                  <group ref={tongueRef} name="TongueGroup" position={[0, 0.01, 0.28]}>
                    <mesh
                      geometry={assets.tongueSegGeo}
                      material={assets.tongueMat}
                      position={[0, -0.08, 0.1]}
                      rotation={[0.92, 0, 0]}
                    />
                    <group ref={tongueTipRef} position={[0, -0.18, 0.2]}>
                      <mesh
                        geometry={assets.tongueTipGeo}
                        material={assets.tongueMat}
                        position={[0, -0.09, 0.04]}
                        rotation={[2.75, 0, 0]}
                      />
                    </group>
                  </group>
                </group>

                {/* VFX de Gosma Verde da Boca */}
                <group ref={slimeGroupRef} position={[0, -0.02, 0.58]} visible={false}>
                  <mesh ref={slimeOrbRef} geometry={assets.slimeOrbGeo} material={assets.slimeCoreMat} />
                  <mesh
                    ref={slimeStreamRef}
                    geometry={assets.slimeStreamGeo}
                    material={assets.slimeCoreMat}
                  />
                </group>

                {/* Crânio esmagado (quando atingido na cabeça/parede) */}
                <group ref={brokenSkullRef} visible={false}>
                  <mesh
                    geometry={assets.brainGeo}
                    material={assets.goreMat}
                    position={[0.06, 0.22, 0.14]}
                  />
                  <mesh
                    geometry={assets.fangGeo}
                    material={assets.boneMat}
                    position={[0.16, 0.28, 0.16]}
                    rotation={[0.3, 0.2, -0.6]}
                    scale={[1.5, 1.5, 1.5]}
                  />
                  <mesh
                    geometry={assets.fangGeo}
                    material={assets.boneMat}
                    position={[-0.08, 0.3, 0.2]}
                    rotation={[0.5, 0.1, 0.4]}
                    scale={[1.4, 1.4, 1.4]}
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
