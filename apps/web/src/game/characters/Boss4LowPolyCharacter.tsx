import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";

export type Boss4LowPolyProps = {
  hurt?: boolean;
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

const CLAW_ATTACK_DURATION = 0.78;
const SPIT_DURATION = 0.88;
const TAIL_WHIP_DURATION = 0.78;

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
        Math.sin(x * 4.9 + seed) *
        Math.cos(y * 5.1 + seed * 1.3) *
        Math.sin(z * 4.3 + seed * 0.8);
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

export default function Boss4LowPolyCharacter({
  hurt = false,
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
}: Boss4LowPolyProps) {
  const rootRef = useRef<THREE.Group>(null);
  const hipsRef = useRef<THREE.Group>(null);
  const spineRef = useRef<THREE.Group>(null);
  const chestRef = useRef<THREE.Group>(null);
  const neckRef = useRef<THREE.Group>(null);
  const headRef = useRef<THREE.Group>(null);
  const jawRef = useRef<THREE.Group>(null);
  const skullCrestRef = useRef<THREE.Group>(null);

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

  const tail1Ref = useRef<THREE.Group>(null);
  const tail2Ref = useRef<THREE.Group>(null);
  const tail3Ref = useRef<THREE.Group>(null);
  const tail4Ref = useRef<THREE.Group>(null);
  const tail5Ref = useRef<THREE.Group>(null);

  const neckStumpRef = useRef<THREE.Mesh>(null);
  const brokenSkullRef = useRef<THREE.Group>(null);
  const armStumpRef = useRef<THREE.Group>(null);
  const legStumpRef = useRef<THREE.Group>(null);
  const spinRingRef = useRef<THREE.Mesh>(null);

  const slimeGroupRef = useRef<THREE.Group>(null);
  const slimeOrbRef = useRef<THREE.Mesh>(null);
  const slimeStreamRef = useRef<THREE.Mesh>(null);

  const motionRef = useRef({
    initialized: false,
    prevX: 0,
    prevZ: 0,
    walkClock: animation,
    smoothedSpeed: 0,
    idleClock: animation,
  });

  const clawAnimRef = useRef({ lastTrigger: biteTrigger, elapsed: CLAW_ATTACK_DURATION });
  const spitAnimRef = useRef({ lastTrigger: spitTrigger, elapsed: SPIT_DURATION });
  const tailAnimRef = useRef({ lastTrigger: tailWhipTrigger, elapsed: TAIL_WHIP_DURATION });

  if (biteTrigger !== clawAnimRef.current.lastTrigger) {
    clawAnimRef.current.lastTrigger = biteTrigger;
    if (biteTrigger > 0) clawAnimRef.current.elapsed = 0;
  }
  if (spitTrigger !== spitAnimRef.current.lastTrigger) {
    spitAnimRef.current.lastTrigger = spitTrigger;
    if (spitTrigger > 0) spitAnimRef.current.elapsed = 0;
  }
  if (tailWhipTrigger !== tailAnimRef.current.lastTrigger) {
    tailAnimRef.current.lastTrigger = tailWhipTrigger;
    if (tailWhipTrigger > 0) tailAnimRef.current.elapsed = 0;
  }

  const assets = useMemo(() => {
    const makeMat = (
      hex: string,
      roughness: number,
      metalness = 0.12,
      emissiveHex?: string,
      emissiveIntensity = 0
    ) =>
      new THREE.MeshStandardMaterial({
        color: hex,
        roughness,
        metalness,
        emissive: emissiveHex ?? "#000000",
        emissiveIntensity,
        flatShading: true,
      });

    // Paleta real extraída da textura WebP do splatter-boss4.glb (obsidiana-ameixa, magenta e osso)
    const darkObsidianMat = makeMat("#26153a", 0.72, 0.16);
    const hidePlumMat = makeMat("#37173c", 0.68, 0.14);
    const armorBurgundyMat = makeMat("#511548", 0.5, 0.28);
    const crestMagentaMat = makeMat("#742f67", 0.44, 0.24, "#3b0d30", 0.22);
    const mawDarkMat = makeMat("#270615", 0.34, 0.04);
    const boneMat = makeMat("#dcd0de", 0.46, 0.1);
    const eyeMat = makeMat("#ff2e36", 0.2, 0.05, "#cc1420", 1.35);
    const goreMat = makeMat("#6e0c18", 0.3, 0.04);

    const spinRingMat = new THREE.MeshBasicMaterial({
      color: "#c92a76",
      transparent: true,
      opacity: 0.68,
      side: THREE.DoubleSide,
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
      darkObsidianMat,
      hidePlumMat,
      armorBurgundyMat,
      crestMagentaMat,
      mawDarkMat,
      boneMat,
      goreMat,
    ].map((mat) => ({
      mat,
      baseEmissive: mat.emissive.clone(),
      baseEmissiveIntensity: mat.emissiveIntensity,
    }));

    // Geometrias low-poly fiéis às proporções do splatter-boss4.glb (2.85 m)
    const pelvisGeo = createLowPolyHull(0.42, 0.24, 0.36, 1.1, 1, 1.08, 0.88, 0.02);
    const spineGeo = createLowPolyHull(0.38, 0.26, 0.34, 2.2, 1, 1.06, 0.96, 0.04);
    const chestGeo = createLowPolyHull(0.56, 0.36, 0.44, 3.3, 1, 1.12, 0.82, 0.06);
    const pecPlateGeo = createLowPolyHull(0.24, 0.2, 0.16, 4.1, 0, 0.92, 1.08, 0.04);
    const dorsalSpikeGeo = createFacetedCone(0.11, 0.42, 4);
    const neckGeo = createFacetedPrism(0.22, 0.28, 0.34, 6);

    // Cabeça + crista alongada traseira (SkullCrest)
    const skullGeo = createLowPolyHull(0.28, 0.24, 0.36, 5.2, 1, 0.82, 1.04, 0.08);
    const crestMainGeo = createFacetedCone(0.24, 0.96, 5);
    const crestFinGeo = createFacetedCone(0.12, 0.62, 4);
    const jawGeo = createLowPolyHull(0.22, 0.11, 0.3, 6.1, 0, 0.85, 0.95, 0.04);
    const fangGeo = createFacetedCone(0.032, 0.14, 4);
    const eyeGeo = createLowPolyHull(0.055, 0.045, 0.05, 7.0, 0);

    // Braços robustos com ombros encouraçados e garras
    const shoulderPadGeo = createLowPolyHull(0.24, 0.22, 0.25, 7.5, 0, 1.1, 0.9, 0);
    const upperArmGeo = createFacetedPrism(0.16, 0.14, 0.4, 6);
    const forearmGeo = createFacetedPrism(0.15, 0.12, 0.42, 6);
    const handGeo = createLowPolyHull(0.13, 0.1, 0.16, 8.2, 0);
    const clawGeo = createFacetedCone(0.04, 0.26, 4);

    // Pernas musculosas e pés com 3 garras
    const thighGeo = createFacetedPrism(0.22, 0.18, 0.56, 6);
    const shinGeo = createFacetedPrism(0.17, 0.14, 0.58, 6);
    const kneeGuardGeo = createFacetedCone(0.11, 0.22, 4);
    const footPadGeo = createLowPolyHull(0.21, 0.09, 0.3, 9.1, 0, 0.84, 1.06, 0.04);

    // Cauda articulada (6 segmentos)
    const tailBaseGeo = createFacetedPrism(0.14, 0.18, 0.46, 6);
    tailBaseGeo.rotateX(Math.PI / 2);
    const tailMidGeo = createFacetedPrism(0.1, 0.14, 0.46, 6);
    tailMidGeo.rotateX(Math.PI / 2);
    const tailTipGeo = createFacetedCone(0.13, 0.48, 4);
    tailTipGeo.rotateX(-Math.PI / 2);

    // Gore & VFX
    const stumpGeo = createFacetedPrism(0.16, 0.22, 0.16, 6);
    const brainGeo = createLowPolyHull(0.2, 0.15, 0.2, 10.4, 0);
    const spinRingGeo = new THREE.TorusGeometry(1.45, 0.055, 6, 20);
    const slimeOrbGeo = new THREE.IcosahedronGeometry(0.11, 0);
    const slimeStreamGeo = createFacetedPrism(0.04, 0.08, 0.52, 6);
    slimeStreamGeo.rotateX(Math.PI / 2);
    const slimeDropGeo = new THREE.IcosahedronGeometry(0.06, 0);

    const slimeDropConfigs = [
      { delay: 0.22, speed: 1.75, arcY: 0.14, spreadX: 0.0, baseScale: 1.1 },
      { delay: 0.26, speed: 2.0, arcY: 0.2, spreadX: 0.18, baseScale: 0.88 },
      { delay: 0.28, speed: 1.85, arcY: 0.1, spreadX: -0.17, baseScale: 0.85 },
      { delay: 0.32, speed: 2.15, arcY: 0.16, spreadX: 0.1, baseScale: 0.74 },
      { delay: 0.36, speed: 1.48, arcY: -0.05, spreadX: -0.1, baseScale: 0.8 },
    ];
    const slimeDrops: SlimeDrop[] = slimeDropConfigs.map((cfg) => ({
      mesh: new THREE.Mesh(slimeDropGeo, slimeDropMat),
      ...cfg,
    }));

    const disposables: Array<{ dispose: () => void }> = [
      darkObsidianMat,
      hidePlumMat,
      armorBurgundyMat,
      crestMagentaMat,
      mawDarkMat,
      boneMat,
      eyeMat,
      goreMat,
      spinRingMat,
      slimeCoreMat,
      slimeDropMat,
      pelvisGeo,
      spineGeo,
      chestGeo,
      pecPlateGeo,
      dorsalSpikeGeo,
      neckGeo,
      skullGeo,
      crestMainGeo,
      crestFinGeo,
      jawGeo,
      fangGeo,
      eyeGeo,
      shoulderPadGeo,
      upperArmGeo,
      forearmGeo,
      handGeo,
      clawGeo,
      thighGeo,
      shinGeo,
      kneeGuardGeo,
      footPadGeo,
      tailBaseGeo,
      tailMidGeo,
      tailTipGeo,
      stumpGeo,
      brainGeo,
      spinRingGeo,
      slimeOrbGeo,
      slimeStreamGeo,
      slimeDropGeo,
    ];

    return {
      darkObsidianMat,
      hidePlumMat,
      armorBurgundyMat,
      crestMagentaMat,
      mawDarkMat,
      boneMat,
      eyeMat,
      goreMat,
      spinRingMat,
      slimeCoreMat,
      bodyMaterials,
      pelvisGeo,
      spineGeo,
      chestGeo,
      pecPlateGeo,
      dorsalSpikeGeo,
      neckGeo,
      skullGeo,
      crestMainGeo,
      crestFinGeo,
      jawGeo,
      fangGeo,
      eyeGeo,
      shoulderPadGeo,
      upperArmGeo,
      forearmGeo,
      handGeo,
      clawGeo,
      thighGeo,
      shinGeo,
      kneeGuardGeo,
      footPadGeo,
      tailBaseGeo,
      tailMidGeo,
      tailTipGeo,
      stumpGeo,
      brainGeo,
      spinRingGeo,
      slimeOrbGeo,
      slimeStreamGeo,
      slimeDrops,
      disposables,
    };
  }, []);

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

  useFrame((_, dt) => {
    const clampedDt = Math.min(dt, 0.05);
    const parentObj = rootRef.current?.parent;
    const bm = motionRef.current;

    if (parentObj) {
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
        if (!fallen && !pinned) {
          if (dashing) {
            bm.smoothedSpeed = 0;
          } else if (spinning) {
            bm.walkClock += clampedDt * 4.4;
          } else {
            bm.walkClock += stepDist * 1.81;
          }
        }
      }
    } else if (!fallen && !pinned) {
      bm.walkClock += clampedDt * (moving ? 4.4 : 1.4);
    }

    if (!fallen && !pinned) {
      bm.idleClock += clampedDt * 2.1;
    }

    if (clawAnimRef.current.elapsed < CLAW_ATTACK_DURATION) {
      clawAnimRef.current.elapsed = Math.min(
        CLAW_ATTACK_DURATION,
        clawAnimRef.current.elapsed + clampedDt
      );
    }
    if (spitAnimRef.current.elapsed < SPIT_DURATION) {
      spitAnimRef.current.elapsed = Math.min(SPIT_DURATION, spitAnimRef.current.elapsed + clampedDt);
    }
    if (tailAnimRef.current.elapsed < TAIL_WHIP_DURATION) {
      tailAnimRef.current.elapsed = Math.min(
        TAIL_WHIP_DURATION,
        tailAnimRef.current.elapsed + clampedDt
      );
    }

    const t = bm.idleClock;
    const walkT = bm.walkClock;
    const isActuallyMoving = !dashing && moving && (spinning || bm.smoothedSpeed > 0.06 || !parentObj);
    const isSlideDash = dashing && !fallen && !pinned;
    const p = pinned ? 0 : THREE.MathUtils.clamp(attackPulse, 0, 1);

    const clawActive = clawAnimRef.current.elapsed < CLAW_ATTACK_DURATION;
    const spitActive = spitAnimRef.current.elapsed < SPIT_DURATION;
    const tailWhipActive = tailAnimRef.current.elapsed < TAIL_WHIP_DURATION;
    const clawP = clawActive ? clawAnimRef.current.elapsed / CLAW_ATTACK_DURATION : 0;
    const spitP = spitActive ? spitAnimRef.current.elapsed / SPIT_DURATION : 0;
    const tailWhipP = tailWhipActive ? tailAnimRef.current.elapsed / TAIL_WHIP_DURATION : 0;

    // 1. Ataques combinados (ClawAttack alternando com TailWhip, além de Spit e Dash)
    let armWindup = 0;
    let armSlash = 0;
    let tailWhipYaw = 0;
    let tailWhipPitch = 0;
    let spinePitch = 0;
    let neckPitch = 0;
    let jawOpen = 0.08 + Math.sin(t * 0.8) * 0.06;

    if (clawActive && !fallen && !pinned) {
      const isAltTailWhip = clawAnimRef.current.lastTrigger % 2 === 1;
      const windup = smoothPulse(clawP, 0.0, 0.24, 0.44);
      const strike = smoothPulse(clawP, 0.26, 0.5, 0.96);
      if (isAltTailWhip) {
        tailWhipYaw += -windup * 0.28 + strike * 0.42;
        tailWhipPitch += windup * 0.1 + strike * 0.16;
        spinePitch += -windup * 0.06 + strike * 0.12;
      } else {
        armWindup = windup;
        armSlash = strike;
        spinePitch += -windup * 0.14 + strike * 0.22;
        neckPitch += -windup * 0.12 + strike * 0.16;
        jawOpen = Math.max(jawOpen, windup * 0.22 + strike * 0.34);
      }
    }

    if (tailWhipActive && !fallen && !pinned) {
      const windup = smoothPulse(tailWhipP, 0.0, 0.18, 0.34);
      const sweep = smoothPulse(tailWhipP, 0.2, 0.44, 0.92);
      tailWhipYaw += -windup * 0.46 + sweep * 0.68;
      tailWhipPitch += windup * 0.14 + sweep * 0.24;
      spinePitch += -windup * 0.08 + sweep * 0.14;
    }

    if (spitActive && !fallen && !pinned) {
      const inhale = smoothPulse(spitP, 0.0, 0.28, 0.46);
      const blast = smoothPulse(spitP, 0.26, 0.48, 0.96);
      const mouth = Math.max(inhale * 0.85, blast);
      jawOpen = Math.max(jawOpen, mouth * 0.48);
      spinePitch += -inhale * 0.16 + blast * 0.15;
      neckPitch += -inhale * 0.14 + blast * 0.08;
    }

    // 2. Materiais (fúria quando hurt=true, flash de dano, brilho ácido e derretimento)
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
        entry.mat.emissiveIntensity = p * 1.05;
      } else if (spitActive) {
        const glow = smoothPulse(spitP, 0.08, 0.4, 0.85);
        entry.mat.emissive.set("#4ca80c");
        entry.mat.emissiveIntensity = glow * 0.34;
      } else if (hurt && entry.mat === assets.crestMagentaMat) {
        entry.mat.emissive.set("#b81d48");
        entry.mat.emissiveIntensity = 0.55;
      } else {
        entry.mat.emissive.copy(entry.baseEmissive);
        entry.mat.emissiveIntensity = entry.baseEmissiveIntensity;
      }
    }

    if (spinRingRef.current) {
      spinRingRef.current.visible = spinning && !fallen && !pinned;
      if (spinRingRef.current.visible) {
        spinRingRef.current.rotation.z += clampedDt * 8;
      }
    }

    // 3. VFX de cuspe ácido na boca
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
        slimeStreamRef.current.position.set(0, -0.02 * streamPulse, 0.18 + streamPulse * 0.28);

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

    // 4. Raiz (derretimento no chão ao morrer)
    if (rootRef.current) {
      const meltSpread = 1 + clampedDissolve * 0.48;
      const meltFlatten = 1 - clampedDissolve * 0.86;
      rootRef.current.position.y = 0;
      rootRef.current.scale.set(meltSpread, meltFlatten, meltSpread);
    }

    // 5. Grupo Quadril e Tronco (Spine -> Chest -> Neck)
    if (hipsRef.current) {
      if (fallen) {
        hipsRef.current.position.set(0, 0.42, -0.2);
        hipsRef.current.rotation.set(Math.PI * 0.43, 0.12, -0.15);
      } else if (pinned) {
        hipsRef.current.position.set(0, 1.35, 0);
        hipsRef.current.rotation.set(0.14, 0, 0);
      } else {
        const bob = isSlideDash
          ? -0.16
          : isActuallyMoving
            ? Math.abs(Math.sin(walkT * 2)) * 0.055
            : Math.sin(t * 0.6) * 0.015;
        const hipYaw =
          (isSlideDash ? -0.2 : isActuallyMoving ? Math.sin(walkT) * 0.08 : 0) +
          tailWhipYaw * 0.72;
        hipsRef.current.position.set(0, 1.35 + bob, 0);
        hipsRef.current.rotation.set(isSlideDash ? 0.12 : 0, hipYaw, 0);
      }
    }

    if (spineRef.current) {
      const sway =
        fallen || pinned
          ? 0
          : isSlideDash
            ? 0.06
            : isActuallyMoving
              ? Math.sin(walkT) * 0.09
              : Math.sin(t * 0.6) * 0.035;
      const pitchForward =
        (isSlideDash ? 0.24 : isActuallyMoving ? 0.08 + Math.sin(walkT * 2) * 0.05 : 0.03) +
        spinePitch * 0.55 +
        p * 0.28;
      spineRef.current.rotation.set(pitchForward, sway * 0.6 + tailWhipYaw * 0.24, sway);
    }

    if (chestRef.current) {
      const sway =
        fallen || pinned ? 0 : isActuallyMoving ? Math.sin(walkT - 0.5) * 0.08 : Math.sin(t * 0.6 - 0.5) * 0.03;
      chestRef.current.rotation.set(0.14 + spinePitch * 0.65 + p * 0.16, -sway * 0.5, sway * 0.7);
    }

    if (neckRef.current) {
      const sway = fallen || pinned ? 0 : isActuallyMoving ? Math.sin(walkT - 1.0) * 0.06 : 0;
      neckRef.current.rotation.set(0.16 + neckPitch + p * 0.14, sway * 0.4, -sway * 0.4);
    }
    if (neckStumpRef.current) {
      neckStumpRef.current.visible = headless;
    }

    // 6. Grupo Cabeça, Mandíbula e Crista (SkullCrest)
    if (headRef.current) {
      if (brokenHead && !headless) {
        headRef.current.visible = true;
        headRef.current.scale.set(0.88, 0.58, 0.75);
        headRef.current.rotation.set(0.28, 0.14, -0.46);
      } else {
        headRef.current.visible = !headless;
        headRef.current.scale.setScalar(headless ? 0.0001 : 1);
        headRef.current.rotation.set(
          Math.sin(t * 0.7) * 0.05 + neckPitch * 0.6 + p * 0.12,
          (isActuallyMoving ? Math.sin(walkT * 0.5) * 0.08 : Math.sin(t * 0.35) * 0.04) +
            armWindup * 0.06 -
            armSlash * 0.08,
          0
        );
      }
    }
    if (brokenSkullRef.current) brokenSkullRef.current.visible = brokenHead && !headless;
    if (jawRef.current) {
      jawRef.current.rotation.x = jawOpen + p * 0.2;
    }
    if (skullCrestRef.current) {
      skullCrestRef.current.rotation.x = -0.58 + Math.sin(t * 0.8) * 0.05 - p * 0.14;
    }

    // 7. Grupos Braços e Garras (ClawAttack, Spin e Dash)
    const armSwing =
      spinning || isSlideDash
        ? 0
        : isActuallyMoving
          ? Math.sin(walkT) * 0.32
          : Math.sin(t * 0.6) * 0.09;
    const spinSpread = spinning ? 0.65 : isSlideDash ? 0.32 : 0;
    const dashArmBack = isSlideDash ? 0.42 : 0;

    for (const side of ["left", "right"] as const) {
      const sign = side === "left" ? 1 : -1;
      const armGroup = side === "left" ? leftArmRef.current : rightArmRef.current;
      const foreGroup = side === "left" ? leftForearmRef.current : rightForearmRef.current;
      const handGroup = side === "left" ? leftHandRef.current : rightHandRef.current;
      const hideArm = missingArm && side === "right";
      const swingDir = side === "left" ? -armSwing : armSwing;

      if (armGroup) {
        armGroup.visible = !hideArm;
        armGroup.scale.setScalar(hideArm ? 0.0001 : 1);
        armGroup.rotation.set(
          fallen
            ? 0.25
            : swingDir - p * 0.28 - armWindup * 0.45 - armSlash * 0.52 + dashArmBack,
          sign * (-armWindup * 0.08 + armSlash * 0.16),
          sign * (0.18 + p * 0.22 + armWindup * 0.24 + spinSpread)
        );
      }
      if (foreGroup) {
        foreGroup.rotation.set(
          spinning
            ? -0.15
            : isSlideDash
              ? -0.35
              : -0.38 +
                (isActuallyMoving ? Math.cos(walkT) * 0.12 * sign : Math.sin(t * 0.6) * 0.04) -
                p * 0.24 -
                armWindup * 0.32 -
                armSlash * 0.22,
          sign * armSlash * 0.08,
          sign * (-armWindup * 0.06 + armSlash * 0.1)
        );
      }
      if (handGroup) {
        handGroup.rotation.x = -armWindup * 0.16 + armSlash * 0.22;
      }
    }
    if (armStumpRef.current) {
      armStumpRef.current.visible = missingArm;
    }

    // 8. Grupos Pernas e Pés com Garras
    const lStride = isSlideDash && !missingLeg
      ? 0.52
      : isActuallyMoving && !missingLeg
        ? Math.sin(walkT) * 0.38
        : 0;
    const rStride = isSlideDash && !missingLeg
      ? -0.44
      : isActuallyMoving && !missingLeg
        ? -Math.sin(walkT) * 0.38
        : 0;
    const lKneeBend = isSlideDash && !missingLeg
      ? 0.54
      : isActuallyMoving && !missingLeg
        ? Math.max(0, Math.sin(walkT + 0.55)) * 0.44
        : 0.08;
    const rKneeBend = isSlideDash && !missingLeg
      ? 0.16
      : isActuallyMoving && !missingLeg
        ? Math.max(0, -Math.sin(walkT + 0.55)) * 0.44
        : 0.08;

    if (leftLegRef.current) {
      leftLegRef.current.rotation.set(
        fallen ? 0.25 : pinned ? 0.18 : -0.1 + lStride,
        0,
        fallen ? 0.18 : 0.12
      );
    }
    if (leftKneeRef.current) {
      leftKneeRef.current.rotation.x = fallen ? 0.4 : pinned ? 0.3 : 0.2 + lKneeBend;
    }
    if (leftFootRef.current) {
      leftFootRef.current.rotation.x = fallen || pinned ? 0.15 : -0.1 - lStride * 0.3;
    }

    if (rightLegRef.current) {
      rightLegRef.current.visible = !missingLeg;
      rightLegRef.current.scale.setScalar(missingLeg ? 0.0001 : 1);
      rightLegRef.current.rotation.set(
        fallen ? 0.25 : pinned ? 0.18 : -0.1 + rStride,
        0,
        fallen ? -0.18 : -0.12
      );
    }
    if (rightKneeRef.current) {
      rightKneeRef.current.rotation.x = fallen ? 0.4 : pinned ? 0.3 : 0.2 + rKneeBend;
    }
    if (rightFootRef.current) {
      rightFootRef.current.rotation.x = fallen || pinned ? 0.15 : -0.1 - rStride * 0.3;
    }
    if (legStumpRef.current) {
      legStumpRef.current.visible = missingLeg;
    }

    // 9. Cauda Articulada (Tail1..Tail5)
    const tailRefs = [tail1Ref, tail2Ref, tail3Ref, tail4Ref, tail5Ref];
    tailRefs.forEach((ref, idx) => {
      const bone = ref.current;
      if (!bone) return;
      const i = idx + 1;
      const wave = isSlideDash ? 0 : Math.sin(t * 1.8 - i * 0.65) * (0.08 + i * 0.03);
      const spinTail = spinning ? -0.22 + Math.sin(t * 2.5 - i * 0.4) * 0.14 : 0;
      const dashCoilYaw = isSlideDash ? -0.22 - i * 0.04 : 0;
      const dashCoilPitch = isSlideDash ? 0.1 : 0;
      const whipGain = 1 - (i - 1) * 0.08;
      const basePitch = idx === 0 ? -0.25 : idx === 1 ? 0.12 : idx >= 2 ? 0.26 : 0.15;
      bone.rotation.set(
        basePitch + (tailWhipPitch + dashCoilPitch) * whipGain,
        wave + tailWhipYaw * whipGain + spinTail + dashCoilYaw,
        tailWhipPitch * 0.35 * whipGain
      );
    });
  });

  return (
    <group ref={rootRef} name="Boss4LowPolyRoot">
      {/* GRUPO QUADRIL */}
      <group ref={hipsRef} name="HipsGroup" position={[0, 1.35, 0]}>
        <mesh geometry={assets.pelvisGeo} material={assets.darkObsidianMat} castShadow receiveShadow />
        <mesh
          geometry={assets.pecPlateGeo}
          material={assets.armorBurgundyMat}
          position={[0, 0.02, 0.28]}
          scale={[1.15, 0.85, 0.85]}
        />

        {/* COTO DA PERNA DIREITA AMPUTADA */}
        <group ref={legStumpRef} position={[-0.34, -0.14, 0.06]} visible={false}>
          <mesh geometry={assets.stumpGeo} material={assets.goreMat} position={[0, -0.1, 0]} />
        </group>

        {/* GRUPO PERNA ESQUERDA ARTICULADA */}
        <group ref={leftLegRef} name="LeftLegGroup" position={[0.34, -0.14, 0.06]}>
          <mesh
            geometry={assets.thighGeo}
            material={assets.hidePlumMat}
            position={[0.09, -0.25, 0.02]}
            rotation={[0.06, 0, -0.28]}
            castShadow
            receiveShadow
          />
          <group ref={leftKneeRef} name="LeftKneeGroup" position={[0.2, -0.49, 0.03]}>
            <mesh
              geometry={assets.kneeGuardGeo}
              material={assets.crestMagentaMat}
              position={[0.04, 0.02, 0.18]}
              rotation={[Math.PI * 0.42, 0, 0]}
            />
            <mesh
              geometry={assets.shinGeo}
              material={assets.darkObsidianMat}
              position={[0.08, -0.27, -0.02]}
              rotation={[-0.1, 0, -0.16]}
              castShadow
              receiveShadow
            />
            <group ref={leftFootRef} name="LeftFootGroup" position={[0.12, -0.54, 0.02]}>
              <mesh
                geometry={assets.footPadGeo}
                material={assets.hidePlumMat}
                position={[0, -0.09, 0.12]}
                castShadow
                receiveShadow
              />
              {([-0.11, 0, 0.11] as const).map((tx, idx) => (
                <mesh
                  key={`b4-ltoe-${idx}`}
                  geometry={assets.clawGeo}
                  material={assets.boneMat}
                  position={[tx, -0.11, 0.4]}
                  rotation={[Math.PI * 0.48, 0, 0]}
                  castShadow
                />
              ))}
            </group>
          </group>
        </group>

        {/* GRUPO PERNA DIREITA ARTICULADA */}
        <group ref={rightLegRef} name="RightLegGroup" position={[-0.34, -0.14, 0.06]}>
          <mesh
            geometry={assets.thighGeo}
            material={assets.hidePlumMat}
            position={[-0.09, -0.25, 0.02]}
            rotation={[0.06, 0, 0.28]}
            castShadow
            receiveShadow
          />
          <group ref={rightKneeRef} name="RightKneeGroup" position={[-0.2, -0.49, 0.03]}>
            <mesh
              geometry={assets.kneeGuardGeo}
              material={assets.crestMagentaMat}
              position={[-0.04, 0.02, 0.18]}
              rotation={[Math.PI * 0.42, 0, 0]}
            />
            <mesh
              geometry={assets.shinGeo}
              material={assets.darkObsidianMat}
              position={[-0.08, -0.27, -0.02]}
              rotation={[-0.1, 0, 0.16]}
              castShadow
              receiveShadow
            />
            <group ref={rightFootRef} name="RightFootGroup" position={[-0.12, -0.54, 0.02]}>
              <mesh
                geometry={assets.footPadGeo}
                material={assets.hidePlumMat}
                position={[0, -0.09, 0.12]}
                castShadow
                receiveShadow
              />
              {([-0.11, 0, 0.11] as const).map((tx, idx) => (
                <mesh
                  key={`b4-rtoe-${idx}`}
                  geometry={assets.clawGeo}
                  material={assets.boneMat}
                  position={[tx, -0.11, 0.4]}
                  rotation={[Math.PI * 0.48, 0, 0]}
                  castShadow
                />
              ))}
            </group>
          </group>
        </group>

        {/* GRUPO CAUDA ARTICULADA (5 SEGMENTOS + PONTA EM LANÇA) */}
        <group ref={tail1Ref} name="TailGroup" position={[0, 0.04, -0.32]}>
          <mesh
            geometry={assets.tailBaseGeo}
            material={assets.hidePlumMat}
            position={[0, 0, -0.2]}
            castShadow
          />
          <group ref={tail2Ref} position={[0, 0, -0.4]}>
            <mesh
              geometry={assets.tailBaseGeo}
              material={assets.darkObsidianMat}
              position={[0, 0, -0.2]}
              scale={[0.88, 0.88, 1]}
              castShadow
            />
            <group ref={tail3Ref} position={[0, 0, -0.4]}>
              <mesh
                geometry={assets.tailMidGeo}
                material={assets.hidePlumMat}
                position={[0, 0, -0.2]}
                castShadow
              />
              <mesh
                geometry={assets.dorsalSpikeGeo}
                material={assets.crestMagentaMat}
                position={[0, 0.14, -0.2]}
                rotation={[-0.4, 0, 0]}
                scale={[0.7, 0.7, 0.7]}
              />
              <group ref={tail4Ref} position={[0, 0, -0.38]}>
                <mesh
                  geometry={assets.tailMidGeo}
                  material={assets.armorBurgundyMat}
                  position={[0, 0, -0.18]}
                  scale={[0.8, 0.8, 0.9]}
                />
                <group ref={tail5Ref} position={[0, 0, -0.36]}>
                  <mesh
                    geometry={assets.tailTipGeo}
                    material={assets.crestMagentaMat}
                    position={[0, 0, -0.22]}
                    castShadow
                  />
                </group>
              </group>
            </group>
          </group>
        </group>

        {/* GRUPO TRONCO ARTICULADO (SPINE -> CHEST -> NECK) */}
        <group ref={spineRef} name="TorsoGroup" position={[0, 0.21, 0.04]}>
          <mesh geometry={assets.spineGeo} material={assets.darkObsidianMat} castShadow receiveShadow />
          <mesh
            geometry={assets.dorsalSpikeGeo}
            material={assets.crestMagentaMat}
            position={[0, 0.12, -0.36]}
            rotation={[-Math.PI * 0.42, 0, 0]}
          />

          {/* PEITORAL / OMBROS */}
          <group ref={chestRef} name="ChestGroup" position={[0, 0.39, 0.14]}>
            <mesh geometry={assets.chestGeo} material={assets.hidePlumMat} castShadow receiveShadow />

            {/* Placas peitorais e dorsais */}
            {([-1, 1] as const).map((side) => (
              <mesh
                key={`b4-pec-${side}`}
                geometry={assets.pecPlateGeo}
                material={assets.armorBurgundyMat}
                position={[side * 0.24, 0.06, 0.36]}
                rotation={[0, side * 0.18, -side * 0.12]}
                castShadow
              />
            ))}
            {([-0.18, 0.18] as const).map((dx, i) => (
              <mesh
                key={`b4-backspike-${i}`}
                geometry={assets.dorsalSpikeGeo}
                material={assets.crestMagentaMat}
                position={[dx, 0.24, -0.4]}
                rotation={[-0.78, 0, -dx * 0.6]}
                scale={[1.15, 1.25, 1.15]}
              />
            ))}

            {/* Anel de giro (Spin attack) */}
            <mesh
              ref={spinRingRef}
              geometry={assets.spinRingGeo}
              material={assets.spinRingMat}
              position={[0, 0.1, 0]}
              rotation={[Math.PI / 2, 0, 0]}
              visible={false}
            />

            {/* COTO DO BRAÇO DIREITO AMPUTADO */}
            <group ref={armStumpRef} position={[-0.5, 0.08, 0.02]} visible={false}>
              <mesh
                geometry={assets.stumpGeo}
                material={assets.goreMat}
                rotation={[0, 0, Math.PI * 0.45]}
              />
            </group>

            {/* GRUPO BRAÇO ESQUERDO ARTICULADO */}
            <group ref={leftArmRef} name="LeftArmGroup" position={[0.5, 0.08, 0.02]}>
              <mesh
                geometry={assets.shoulderPadGeo}
                material={assets.armorBurgundyMat}
                position={[0.04, 0.06, 0]}
                castShadow
              />
              <mesh
                geometry={assets.dorsalSpikeGeo}
                material={assets.crestMagentaMat}
                position={[0.18, 0.24, -0.04]}
                rotation={[-0.2, 0, -0.55]}
                scale={[0.85, 0.85, 0.85]}
              />
              <mesh
                geometry={assets.upperArmGeo}
                material={assets.hidePlumMat}
                position={[0.14, -0.2, 0.02]}
                rotation={[0.08, 0, -0.24]}
                castShadow
              />
              <group ref={leftForearmRef} name="LeftForearmGroup" position={[0.2, -0.4, 0.06]}>
                <mesh
                  geometry={assets.forearmGeo}
                  material={assets.darkObsidianMat}
                  position={[0.04, -0.2, 0.1]}
                  rotation={[0.45, 0, -0.08]}
                  castShadow
                />
                <group ref={leftHandRef} name="LeftHandGroup" position={[0.07, -0.4, 0.2]}>
                  <mesh
                    geometry={assets.handGeo}
                    material={assets.armorBurgundyMat}
                    castShadow
                  />
                  {([-0.08, 0, 0.08] as const).map((cx, idx) => (
                    <mesh
                      key={`b4-lclaw-${idx}`}
                      geometry={assets.clawGeo}
                      material={assets.boneMat}
                      position={[cx, -0.14, 0.14]}
                      rotation={[Math.PI * 0.72, 0, 0]}
                      castShadow
                    />
                  ))}
                </group>
              </group>
            </group>

            {/* GRUPO BRAÇO DIREITO ARTICULADO */}
            <group ref={rightArmRef} name="RightArmGroup" position={[-0.5, 0.08, 0.02]}>
              <mesh
                geometry={assets.shoulderPadGeo}
                material={assets.armorBurgundyMat}
                position={[-0.04, 0.06, 0]}
                castShadow
              />
              <mesh
                geometry={assets.dorsalSpikeGeo}
                material={assets.crestMagentaMat}
                position={[-0.18, 0.24, -0.04]}
                rotation={[-0.2, 0, 0.55]}
                scale={[0.85, 0.85, 0.85]}
              />
              <mesh
                geometry={assets.upperArmGeo}
                material={assets.hidePlumMat}
                position={[-0.14, -0.2, 0.02]}
                rotation={[0.08, 0, 0.24]}
                castShadow
              />
              <group ref={rightForearmRef} name="RightForearmGroup" position={[-0.2, -0.4, 0.06]}>
                <mesh
                  geometry={assets.forearmGeo}
                  material={assets.darkObsidianMat}
                  position={[-0.04, -0.2, 0.1]}
                  rotation={[0.45, 0, 0.08]}
                  castShadow
                />
                <group ref={rightHandRef} name="RightHandGroup" position={[-0.07, -0.4, 0.2]}>
                  <mesh
                    geometry={assets.handGeo}
                    material={assets.armorBurgundyMat}
                    castShadow
                  />
                  {([-0.08, 0, 0.08] as const).map((cx, idx) => (
                    <mesh
                      key={`b4-rclaw-${idx}`}
                      geometry={assets.clawGeo}
                      material={assets.boneMat}
                      position={[cx, -0.14, 0.14]}
                      rotation={[Math.PI * 0.72, 0, 0]}
                      castShadow
                    />
                  ))}
                </group>
              </group>
            </group>

            {/* PESCOÇO */}
            <group ref={neckRef} name="NeckGroup" position={[0, 0.22, 0.14]}>
              <mesh
                geometry={assets.neckGeo}
                material={assets.darkObsidianMat}
                position={[0, 0.08, 0.06]}
                rotation={[0.42, 0, 0]}
                castShadow
              />
              <mesh
                ref={neckStumpRef}
                geometry={assets.stumpGeo}
                material={assets.goreMat}
                position={[0, 0.14, 0.1]}
                visible={false}
              />

              {/* GRUPO CABEÇA ARTICULADA (CRÂNIO + CRISTA ALONGADA + MANDÍBULA) */}
              <group ref={headRef} name="HeadGroup" position={[0, 0.18, 0.18]}>
                <mesh
                  geometry={assets.skullGeo}
                  material={assets.hidePlumMat}
                  position={[0, 0.04, 0.14]}
                  castShadow
                  receiveShadow
                />
                <mesh
                  geometry={assets.jawGeo}
                  material={assets.mawDarkMat}
                  position={[0, -0.07, 0.22]}
                  scale={[0.85, 0.7, 0.78]}
                />

                {/* Crista alongada para trás (silhueta icônica do Boss 04) */}
                <group ref={skullCrestRef} name="SkullCrestGroup" position={[0, 0.18, 0.04]}>
                  <mesh
                    geometry={assets.crestMainGeo}
                    material={assets.darkObsidianMat}
                    position={[0, 0.24, -0.16]}
                    rotation={[-0.25, 0, 0]}
                    castShadow
                  />
                  <mesh
                    geometry={assets.crestFinGeo}
                    material={assets.crestMagentaMat}
                    position={[0, 0.36, -0.32]}
                    rotation={[-0.45, 0, 0]}
                  />
                  {([-0.18, 0.18] as const).map((hx, idx) => (
                    <mesh
                      key={`b4-horn-${idx}`}
                      geometry={assets.crestFinGeo}
                      material={assets.armorBurgundyMat}
                      position={[hx, 0.16, -0.18]}
                      rotation={[-0.3, 0, -hx * 1.4]}
                      scale={[0.75, 0.85, 0.75]}
                    />
                  ))}
                </group>

                {/* Olhos vermelhos brilhantes */}
                <mesh
                  geometry={assets.eyeGeo}
                  material={assets.eyeMat}
                  position={[0.14, 0.09, 0.42]}
                  rotation={[0, 0.28, -0.14]}
                />
                <mesh
                  geometry={assets.eyeGeo}
                  material={assets.eyeMat}
                  position={[-0.14, 0.09, 0.42]}
                  rotation={[0, -0.28, 0.14]}
                />

                {/* Presas superiores */}
                {([-0.12, -0.05, 0.05, 0.12] as const).map((fx, idx) => (
                  <mesh
                    key={`b4-ufang-${idx}`}
                    geometry={assets.fangGeo}
                    material={assets.boneMat}
                    position={[fx, -0.11, 0.44 - Math.abs(fx) * 0.4]}
                    rotation={[Math.PI, 0, 0]}
                  />
                ))}

                {/* Mandíbula inferior articulada */}
                <group ref={jawRef} name="LowerJawGroup" position={[0, -0.12, 0.1]}>
                  <mesh
                    geometry={assets.jawGeo}
                    material={assets.darkObsidianMat}
                    position={[0, -0.02, 0.2]}
                    castShadow
                  />
                  {([-0.09, -0.03, 0.03, 0.09] as const).map((fx, idx) => (
                    <mesh
                      key={`b4-lfang-${idx}`}
                      geometry={assets.fangGeo}
                      material={assets.boneMat}
                      position={[fx, 0.07, 0.4 - Math.abs(fx) * 0.35]}
                      scale={[0.82, 0.82, 0.82]}
                    />
                  ))}
                </group>

                {/* VFX de Gosma Ácida na Boca */}
                <group ref={slimeGroupRef} position={[0, -0.08, 0.44]} visible={false}>
                  <mesh ref={slimeOrbRef} geometry={assets.slimeOrbGeo} material={assets.slimeCoreMat} />
                  <mesh
                    ref={slimeStreamRef}
                    geometry={assets.slimeStreamGeo}
                    material={assets.slimeCoreMat}
                  />
                </group>

                {/* Crânio esmagado */}
                <group ref={brokenSkullRef} visible={false}>
                  <mesh
                    geometry={assets.brainGeo}
                    material={assets.goreMat}
                    position={[0.04, 0.2, 0.1]}
                  />
                </group>

                <pointLight
                  position={[0, 0.1, 0.65]}
                  color={hurt ? "#ff252b" : "#b82470"}
                  intensity={spinning ? 2.2 : 1.1}
                  distance={spinning ? 6.5 : 4.2}
                />
              </group>
            </group>
          </group>
        </group>
      </group>
    </group>
  );
}
