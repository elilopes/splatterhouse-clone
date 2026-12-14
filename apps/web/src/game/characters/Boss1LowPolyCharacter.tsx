import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";

export type Boss1LowPolyProps = {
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
  spinning?: boolean;
};

type MaterialEntry = {
  mat: THREE.MeshStandardMaterial;
  baseEmissive: THREE.Color;
  baseEmissiveIntensity: number;
};

const SMASH_DURATION = 0.78;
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
      0.08 *
        Math.sin(x * 4.7 + seed) *
        Math.cos(y * 5.0 + seed * 1.3) *
        Math.sin(z * 4.3 + seed * 0.7);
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

export default function Boss1LowPolyCharacter({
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
  spinning = false,
}: Boss1LowPolyProps) {
  const rootRef = useRef<THREE.Group>(null);
  const hipsRef = useRef<THREE.Group>(null);
  const spineRef = useRef<THREE.Group>(null);
  const chestRef = useRef<THREE.Group>(null);
  const neckRef = useRef<THREE.Group>(null);
  const headRef = useRef<THREE.Group>(null);
  const brokenSkullRef = useRef<THREE.Group>(null);
  const neckStumpRef = useRef<THREE.Mesh>(null);
  const leftEyeRef = useRef<THREE.Mesh>(null);
  const rightEyeRef = useRef<THREE.Mesh>(null);

  // Braços pesados de esmagamento
  const leftArmRef = useRef<THREE.Group>(null);
  const leftForearmRef = useRef<THREE.Group>(null);
  const leftHandRef = useRef<THREE.Group>(null);
  const rightArmRef = useRef<THREE.Group>(null);
  const rightForearmRef = useRef<THREE.Group>(null);
  const rightHandRef = useRef<THREE.Group>(null);
  const rightArmStumpRef = useRef<THREE.Group>(null);

  // Pernas colossais em pilares
  const leftThighRef = useRef<THREE.Group>(null);
  const leftShinRef = useRef<THREE.Group>(null);
  const leftFootRef = useRef<THREE.Group>(null);
  const rightThighRef = useRef<THREE.Group>(null);
  const rightShinRef = useRef<THREE.Group>(null);
  const rightFootRef = useRef<THREE.Group>(null);
  const leftLegStumpRef = useRef<THREE.Group>(null);

  const animClockRef = useRef(0);
  const smashAnimRef = useRef({ lastTrigger: 0, elapsed: SMASH_DURATION + 1 });
  const spitAnimRef = useRef({ lastTrigger: 0, elapsed: SPIT_DURATION + 1 });

  if (biteTrigger !== smashAnimRef.current.lastTrigger) {
    smashAnimRef.current.lastTrigger = biteTrigger;
    if (biteTrigger > 0) smashAnimRef.current.elapsed = 0;
  }
  if (spitTrigger !== spitAnimRef.current.lastTrigger) {
    spitAnimRef.current.lastTrigger = spitTrigger;
    if (spitTrigger > 0) spitAnimRef.current.elapsed = 0;
  }

  const assets = useMemo(() => {
    // Paleta fiel extraída da textura WebP de splatter-boss1.glb (2.85m)
    const burntChestnutMat = new THREE.MeshStandardMaterial({
      color: "#6c3914",
      roughness: 0.84,
      metalness: 0.06,
      flatShading: true,
    });
    const darkLeatherMat = new THREE.MeshStandardMaterial({
      color: "#2b1608",
      roughness: 0.9,
      metalness: 0.08,
      flatShading: true,
    });
    const rustCrimsonMat = new THREE.MeshStandardMaterial({
      color: "#963414",
      roughness: 0.74,
      metalness: 0.06,
      flatShading: true,
    });
    const goldenBoneMat = new THREE.MeshStandardMaterial({
      color: "#d9b45c",
      roughness: 0.66,
      metalness: 0.08,
      flatShading: true,
    });
    const dorsalOchreMat = new THREE.MeshStandardMaterial({
      color: "#b3873b",
      roughness: 0.78,
      metalness: 0.06,
      flatShading: true,
    });
    const eyeMat = new THREE.MeshStandardMaterial({
      color: "#ff5c24",
      emissive: "#d92400",
      emissiveIntensity: 0.9,
      roughness: 0.25,
      flatShading: true,
    });
    const goreMat = new THREE.MeshStandardMaterial({
      color: "#7a0c12",
      emissive: "#280205",
      emissiveIntensity: 0.3,
      roughness: 0.4,
      flatShading: true,
    });

    const bodyMaterials: MaterialEntry[] = [
      burntChestnutMat,
      darkLeatherMat,
      rustCrimsonMat,
      goldenBoneMat,
      dorsalOchreMat,
      eyeMat,
      goreMat,
    ].map((mat) => ({
      mat,
      baseEmissive: mat.emissive.clone(),
      baseEmissiveIntensity: mat.emissiveIntensity,
    }));

    // Geometria massiva fiel (W=2.00m, H=2.85m, D=1.30m)
    const pelvisGeo = createLowPolyHull(0.56, 0.28, 0.42, 1.4, 1, 1.1, 0.9);
    const spineGeo = createLowPolyHull(0.58, 0.34, 0.44, 2.5, 1, 1.15, 0.9, 0.06);
    const chestGeo = createLowPolyHull(0.68, 0.42, 0.48, 3.8, 1, 0.96, 1.06, 0.1);
    const dorsalHumpGeo = createLowPolyHull(0.52, 0.34, 0.38, 4.9, 1, 0.82, 1.12, -0.08);
    const chestLacerationGeo = createLowPolyHull(0.42, 0.32, 0.16, 5.7, 0);
    const beltStrapGeo = createFacetedPrism(0.58, 0.56, 0.16, 8);
    const neckGeo = createFacetedPrism(0.28, 0.38, 0.32, 6);

    // Cabeça/Máscara pálida dourada icônica do Chefe 01 (Y até 2.85m)
    const skullHoodGeo = createLowPolyHull(0.36, 0.34, 0.38, 6.6, 1, 0.86, 1.04, 0.06);
    const maskFrontGeo = createLowPolyHull(0.28, 0.26, 0.18, 7.2, 0);
    const eyeSocketGeo = createLowPolyHull(0.09, 0.06, 0.06, 7.8, 0);
    const eyeGeo = new THREE.OctahedronGeometry(0.052, 0);

    // Braços espessos e punhos enormes
    const shoulderGeo = createLowPolyHull(0.3, 0.28, 0.28, 8.4, 1);
    const upperArmGeo = createFacetedPrism(0.21, 0.175, 0.54, 6);
    const forearmGeo = createFacetedPrism(0.185, 0.155, 0.52, 6);
    const fistGeo = createLowPolyHull(0.18, 0.19, 0.2, 9.2, 0);
    const knuckleSpikeGeo = createFacetedCone(0.044, 0.16, 4);

    // Pernas em pilares fortes
    const thighGeo = createFacetedPrism(0.23, 0.185, 0.48, 6);
    const shinGeo = createFacetedPrism(0.19, 0.165, 0.48, 6);
    const bootGeo = createLowPolyHull(0.2, 0.13, 0.34, 10.1, 0);

    // Cotos / dano
    const stumpGeo = createFacetedPrism(0.14, 0.16, 0.18, 6);
    const femurGeo = createFacetedPrism(0.05, 0.06, 0.26, 5);
    const brainGeo = createLowPolyHull(0.18, 0.13, 0.18, 11.2, 1);

    const disposables: Array<{ dispose: () => void }> = [
      burntChestnutMat,
      darkLeatherMat,
      rustCrimsonMat,
      goldenBoneMat,
      dorsalOchreMat,
      eyeMat,
      goreMat,
      pelvisGeo,
      spineGeo,
      chestGeo,
      dorsalHumpGeo,
      chestLacerationGeo,
      beltStrapGeo,
      neckGeo,
      skullHoodGeo,
      maskFrontGeo,
      eyeSocketGeo,
      eyeGeo,
      shoulderGeo,
      upperArmGeo,
      forearmGeo,
      fistGeo,
      knuckleSpikeGeo,
      thighGeo,
      shinGeo,
      bootGeo,
      stumpGeo,
      femurGeo,
      brainGeo,
    ];

    return {
      burntChestnutMat,
      darkLeatherMat,
      rustCrimsonMat,
      goldenBoneMat,
      dorsalOchreMat,
      eyeMat,
      goreMat,
      bodyMaterials,
      pelvisGeo,
      spineGeo,
      chestGeo,
      dorsalHumpGeo,
      chestLacerationGeo,
      beltStrapGeo,
      neckGeo,
      skullHoodGeo,
      maskFrontGeo,
      eyeSocketGeo,
      eyeGeo,
      shoulderGeo,
      upperArmGeo,
      forearmGeo,
      fistGeo,
      knuckleSpikeGeo,
      thighGeo,
      shinGeo,
      bootGeo,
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

  useFrame((_, dt) => {
    const clampedDt = Math.min(dt, 0.05);
    if (!fallen && !pinned) {
      animClockRef.current += clampedDt * (spinning ? 8.2 : moving ? 4.4 : 1.9);
    }
    if (smashAnimRef.current.elapsed < SMASH_DURATION) {
      smashAnimRef.current.elapsed = Math.min(
        SMASH_DURATION,
        smashAnimRef.current.elapsed + clampedDt
      );
    }
    if (spitAnimRef.current.elapsed < SPIT_DURATION) {
      spitAnimRef.current.elapsed = Math.min(SPIT_DURATION, spitAnimRef.current.elapsed + clampedDt);
    }

    const t = animClockRef.current + animation * 0.2;
    const p = pinned ? 0 : THREE.MathUtils.clamp(attackPulse, 0, 1);

    const smashActive = smashAnimRef.current.elapsed < SMASH_DURATION;
    const spitActive = spitAnimRef.current.elapsed < SPIT_DURATION;
    const smashP = smashActive ? smashAnimRef.current.elapsed / SMASH_DURATION : 0;
    const spitP = spitActive ? spitAnimRef.current.elapsed / SPIT_DURATION : 0;

    let smashWindup = 0;
    let smashSlam = 0;
    let spinePitch = 0;

    if (smashActive && !fallen && !pinned) {
      smashWindup = smoothPulse(smashP, 0.0, 0.26, 0.44);
      smashSlam = smoothPulse(smashP, 0.28, 0.52, 0.96);
      spinePitch = -smashWindup * 0.18 + smashSlam * 0.3;
    }
    if (spitActive && !fallen && !pinned) {
      const inhale = smoothPulse(spitP, 0.0, 0.28, 0.46);
      const blast = smoothPulse(spitP, 0.26, 0.48, 0.96);
      spinePitch += -inhale * 0.16 + blast * 0.18;
    }

    // Materiais (flash de dano / hurt / derretimento no chão)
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
      } else if (hurt) {
        entry.mat.emissive.set("#6b0a0a");
        entry.mat.emissiveIntensity = 0.24;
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
      rootRef.current.scale.set(meltSpread, meltFlatten, meltSpread);
    }

    // Quadril e tronco massivo
    if (hipsRef.current) {
      if (fallen) {
        hipsRef.current.position.set(0, 0.42, -0.1);
        hipsRef.current.rotation.set(Math.PI * 0.43, 0.1, -0.14);
      } else if (pinned) {
        hipsRef.current.position.set(0, 1.1, -0.1);
        hipsRef.current.rotation.set(0.14, 0, 0);
      } else {
        const bob = moving ? Math.abs(Math.sin(t)) * 0.055 : Math.sin(t * 0.7) * 0.014;
        hipsRef.current.position.set(0, 1.1 + bob, -0.1);
        hipsRef.current.rotation.set(
          moving ? 0.06 : 0.02,
          moving ? Math.sin(t) * 0.09 : 0,
          moving ? Math.sin(t) * 0.045 : 0
        );
      }
    }

    if (spineRef.current) {
      const sway = fallen || pinned ? 0 : moving ? Math.sin(t) * 0.09 : Math.sin(t * 0.6) * 0.03;
      spineRef.current.rotation.set(
        (pinned ? 0.16 : 0.1) + spinePitch * 0.5 + p * 0.22,
        sway * 0.5,
        sway
      );
    }

    if (chestRef.current) {
      const sway = fallen || pinned ? 0 : moving ? Math.sin(t - 0.5) * 0.08 : Math.sin(t * 0.6 - 0.5) * 0.025;
      chestRef.current.rotation.set(
        (pinned ? 0.14 : 0.12) + spinePitch * 0.5 + p * 0.16,
        -sway * 0.45,
        sway * 0.7
      );
    }

    if (neckRef.current) {
      neckRef.current.rotation.set(0.1 + spinePitch * 0.35 + p * 0.14, 0, 0);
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
          Math.sin(t * 0.8) * 0.05 + spinePitch * 0.45 - p * 0.16,
          moving ? Math.sin(t * 0.5) * 0.08 : 0,
          0
        );
      }
    }
    if (brokenSkullRef.current) brokenSkullRef.current.visible = brokenHead && !headless;
    if (rightEyeRef.current) rightEyeRef.current.visible = !brokenHead;
    if (leftEyeRef.current) leftEyeRef.current.scale.setScalar(brokenHead ? 0.65 : 1);

    // Braços pesados + SmashAttack + Giro Berserker (spinning)
    const armSwing = spinning || fallen ? 0 : moving ? Math.sin(t) * 0.34 : Math.sin(t * 0.6) * 0.08;
    const spinSpread = spinning ? 0.65 : 0;
    if (leftArmRef.current) {
      leftArmRef.current.rotation.set(
        fallen ? 0.4 : -armSwing - smashWindup * 0.85 + smashSlam * 0.92 - p * 0.32,
        smashSlam * 0.16,
        fallen ? 0.5 : 0.16 + smashWindup * 0.2 + spinSpread + p * 0.24
      );
    }
    if (leftForearmRef.current) {
      leftForearmRef.current.rotation.set(
        spinning ? -0.18 : -0.44 + (moving ? Math.cos(t) * 0.12 : 0) - smashWindup * 0.22 - smashSlam * 0.25,
        0,
        -0.1
      );
    }
    if (leftHandRef.current) {
      leftHandRef.current.rotation.set(-smashWindup * 0.15 + smashSlam * 0.25, 0, 0);
    }

    if (rightArmRef.current) {
      rightArmRef.current.visible = !missingArm;
      if (!missingArm) {
        rightArmRef.current.rotation.set(
          fallen ? 0.45 : armSwing - smashWindup * 0.85 + smashSlam * 0.92 - p * 0.32,
          -smashSlam * 0.16,
          fallen ? -0.5 : -0.16 - smashWindup * 0.2 - spinSpread - p * 0.24
        );
      }
    }
    if (rightForearmRef.current) {
      rightForearmRef.current.rotation.set(
        spinning ? -0.18 : -0.44 - (moving ? Math.cos(t) * 0.12 : 0) - smashWindup * 0.22 - smashSlam * 0.25,
        0,
        0.1
      );
    }
    if (rightHandRef.current) {
      rightHandRef.current.rotation.set(-smashWindup * 0.15 + smashSlam * 0.25, 0, 0);
    }
    if (rightArmStumpRef.current) {
      rightArmStumpRef.current.visible = missingArm;
    }

    // Pernas colossais
    const stride = fallen || pinned ? 0 : moving ? Math.sin(t) * 0.38 : 0;
    const lKnee = fallen ? 0.28 : moving ? Math.max(0, Math.sin(t + 0.55)) * 0.42 : 0.08;
    const rKnee = fallen ? 0.24 : moving ? Math.max(0, -Math.sin(t + 0.55)) * 0.42 : 0.08;

    if (leftThighRef.current) {
      leftThighRef.current.visible = !missingLeg;
      leftThighRef.current.rotation.set(-0.08 + stride, 0, 0.04);
    }
    if (leftLegStumpRef.current) {
      leftLegStumpRef.current.visible = missingLeg;
    }
    if (leftShinRef.current) {
      leftShinRef.current.rotation.set(0.16 + lKnee, 0, 0);
    }
    if (leftFootRef.current) {
      leftFootRef.current.rotation.set(-0.08 - stride * 0.24 - lKnee * 0.35, 0, 0);
    }

    if (rightThighRef.current) {
      rightThighRef.current.rotation.set(-0.08 - stride, 0, -0.04);
    }
    if (rightShinRef.current) {
      rightShinRef.current.rotation.set(0.16 + rKnee, 0, 0);
    }
    if (rightFootRef.current) {
      rightFootRef.current.rotation.set(-0.08 + stride * 0.24 - rKnee * 0.35, 0, 0);
    }
  });

  return (
    <group ref={rootRef} name="Boss1LowPolyRoot">
      <group ref={hipsRef} name="HipsGroup" position={[0, 1.1, -0.1]}>
        <mesh geometry={assets.pelvisGeo} material={assets.darkLeatherMat} castShadow receiveShadow />
        <mesh geometry={assets.beltStrapGeo} material={assets.burntChestnutMat} position={[0, 0.14, 0]} castShadow />

        {/* Coto de perna arrancada */}
        <group ref={leftLegStumpRef} position={[0.38, -0.1, 0.06]} visible={false}>
          <mesh geometry={assets.stumpGeo} material={assets.goreMat} rotation={[0.1, 0, -0.12]} />
          <mesh geometry={assets.femurGeo} material={assets.goldenBoneMat} position={[0, -0.16, 0.02]} />
        </group>

        {/* Perna Esquerda */}
        <group ref={leftThighRef} name="LeftLegGroup" position={[0.38, -0.1, 0.06]}>
          <mesh
            geometry={assets.thighGeo}
            material={assets.burntChestnutMat}
            position={[0.06, -0.2, 0]}
            rotation={[0, 0, -0.12]}
            castShadow
            receiveShadow
          />
          <group ref={leftShinRef} name="LeftShinGroup" position={[0.12, -0.42, -0.04]}>
            <mesh
              geometry={assets.shinGeo}
              material={assets.darkLeatherMat}
              position={[0.04, -0.22, 0]}
              castShadow
              receiveShadow
            />
            <group ref={leftFootRef} name="LeftFootGroup" position={[0.06, -0.44, 0]}>
              <mesh geometry={assets.bootGeo} material={assets.burntChestnutMat} position={[0.02, -0.08, 0.18]} castShadow receiveShadow />
            </group>
          </group>
        </group>

        {/* Perna Direita */}
        <group ref={rightThighRef} name="RightLegGroup" position={[-0.36, -0.1, 0.0]}>
          <mesh
            geometry={assets.thighGeo}
            material={assets.burntChestnutMat}
            position={[-0.04, -0.2, 0]}
            rotation={[0, 0, 0.1]}
            castShadow
            receiveShadow
          />
          <group ref={rightShinRef} name="RightShinGroup" position={[-0.08, -0.42, -0.06]}>
            <mesh
              geometry={assets.shinGeo}
              material={assets.darkLeatherMat}
              position={[-0.02, -0.22, 0]}
              castShadow
              receiveShadow
            />
            <group ref={rightFootRef} name="RightFootGroup" position={[-0.04, -0.44, 0]}>
              <mesh geometry={assets.bootGeo} material={assets.burntChestnutMat} position={[-0.02, -0.08, 0.18]} castShadow receiveShadow />
            </group>
          </group>
        </group>

        {/* GRUPO TRONCO HERCÚLEO */}
        <group ref={spineRef} name="SpineGroup" position={[0, 0.24, 0.04]}>
          <mesh geometry={assets.spineGeo} material={assets.burntChestnutMat} position={[0, 0.18, 0]} castShadow receiveShadow />
          <mesh geometry={assets.chestLacerationGeo} material={assets.rustCrimsonMat} position={[0, 0.2, 0.34]} />

          <group ref={chestRef} name="ChestGroup" position={[0, 0.54, 0.02]}>
            <mesh geometry={assets.chestGeo} material={assets.burntChestnutMat} position={[0, 0.16, 0.02]} castShadow receiveShadow />
            <mesh geometry={assets.dorsalHumpGeo} material={assets.dorsalOchreMat} position={[0, 0.22, -0.28]} castShadow />
            <mesh geometry={assets.chestLacerationGeo} material={assets.rustCrimsonMat} position={[0, 0.12, 0.38]} />

            {/* BRAÇO ESQUERDO */}
            <group ref={leftArmRef} name="LeftArmGroup" position={[0.58, 0.24, 0.06]}>
              <mesh geometry={assets.shoulderGeo} material={assets.dorsalOchreMat} castShadow />
              <mesh
                geometry={assets.upperArmGeo}
                material={assets.burntChestnutMat}
                position={[0.18, -0.22, 0.08]}
                rotation={[0.24, 0, 0.42]}
                castShadow
              />
              <group ref={leftForearmRef} name="LeftForearmGroup" position={[0.26, -0.46, 0.24]}>
                <mesh
                  geometry={assets.forearmGeo}
                  material={assets.rustCrimsonMat}
                  position={[-0.04, -0.18, 0.1]}
                  rotation={[-0.45, 0, -0.12]}
                  castShadow
                />
                <group ref={leftHandRef} name="LeftHandGroup" position={[-0.08, -0.34, 0.18]}>
                  <mesh geometry={assets.fistGeo} material={assets.darkLeatherMat} castShadow />
                  {([-0.08, 0, 0.08] as const).map((kx, idx) => (
                    <mesh
                      key={`b1-lknuckle-${idx}`}
                      geometry={assets.knuckleSpikeGeo}
                      material={assets.goldenBoneMat}
                      position={[kx, -0.12, 0.16]}
                      rotation={[Math.PI * 0.6, 0, 0]}
                    />
                  ))}
                </group>
              </group>
            </group>

            {/* COTO DE BRAÇO DIREITO */}
            <group ref={rightArmStumpRef} position={[-0.58, 0.24, -0.06]} visible={false}>
              <mesh geometry={assets.stumpGeo} material={assets.goreMat} rotation={[0, 0, -Math.PI / 2]} />
              <mesh geometry={assets.femurGeo} material={assets.goldenBoneMat} position={[-0.18, -0.02, 0]} rotation={[0, 0, Math.PI / 2]} />
            </group>

            {/* BRAÇO DIREITO */}
            <group ref={rightArmRef} name="RightArmGroup" position={[-0.58, 0.24, -0.06]}>
              <mesh geometry={assets.shoulderGeo} material={assets.dorsalOchreMat} castShadow />
              <mesh
                geometry={assets.upperArmGeo}
                material={assets.burntChestnutMat}
                position={[-0.18, -0.22, 0.08]}
                rotation={[0.24, 0, -0.42]}
                castShadow
              />
              <group ref={rightForearmRef} name="RightForearmGroup" position={[-0.26, -0.46, 0.24]}>
                <mesh
                  geometry={assets.forearmGeo}
                  material={assets.rustCrimsonMat}
                  position={[0.04, -0.18, 0.1]}
                  rotation={[-0.45, 0, 0.12]}
                  castShadow
                />
                <group ref={rightHandRef} name="RightHandGroup" position={[0.08, -0.34, 0.18]}>
                  <mesh geometry={assets.fistGeo} material={assets.darkLeatherMat} castShadow />
                  {([-0.08, 0, 0.08] as const).map((kx, idx) => (
                    <mesh
                      key={`b1-rknuckle-${idx}`}
                      geometry={assets.knuckleSpikeGeo}
                      material={assets.goldenBoneMat}
                      position={[kx, -0.12, 0.16]}
                      rotation={[Math.PI * 0.6, 0, 0]}
                    />
                  ))}
                </group>
              </group>
            </group>

            {/* PESCOÇO E CABEÇA DOURADA / MÁSCARA DO CHEFE 01 */}
            <group ref={neckRef} name="NeckGroup" position={[0, 0.42, 0.08]}>
              <mesh geometry={assets.neckGeo} material={assets.burntChestnutMat} position={[0, 0.12, 0.06]} rotation={[0.35, 0, 0]} castShadow />
              <mesh
                ref={neckStumpRef}
                geometry={assets.stumpGeo}
                material={assets.goreMat}
                position={[0, 0.22, 0.12]}
                visible={false}
              />

              <group ref={headRef} name="HeadGroup" position={[0, 0.26, 0.2]}>
                <mesh geometry={assets.skullHoodGeo} material={assets.goldenBoneMat} position={[0, 0.12, 0.02]} castShadow receiveShadow />
                <mesh geometry={assets.maskFrontGeo} material={assets.rustCrimsonMat} position={[0, 0.06, 0.24]} castShadow />
                <mesh geometry={assets.eyeSocketGeo} material={assets.darkLeatherMat} position={[0.12, 0.12, 0.34]} />
                <mesh geometry={assets.eyeSocketGeo} material={assets.darkLeatherMat} position={[-0.12, 0.12, 0.34]} />
                <mesh ref={leftEyeRef} geometry={assets.eyeGeo} material={assets.eyeMat} position={[0.12, 0.12, 0.38]} />
                <mesh ref={rightEyeRef} geometry={assets.eyeGeo} material={assets.eyeMat} position={[-0.12, 0.12, 0.38]} />
                <group ref={brokenSkullRef} visible={false}>
                  <mesh geometry={assets.brainGeo} material={assets.goreMat} position={[0.04, 0.26, 0.06]} />
                </group>
              </group>
            </group>
          </group>
        </group>
      </group>
    </group>
  );
}
