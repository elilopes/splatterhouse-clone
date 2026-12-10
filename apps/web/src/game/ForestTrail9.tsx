import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";

export const FOREST_Z_START = 30.0;
export const FOREST_Z_END = -52.0;
export const FOREST_TRAIL_HALF_WIDTH = 3.25;

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Returns the X center of the sinuous S-shaped dirt trail for a given Z coordinate.
 * Straightens smoothly at the entry (z ~ +28) and exit clearing (z ~ -50).
 */
export function getForestTrailCenterX(z: number): number {
  const u = THREE.MathUtils.clamp((28 - z) / 78, 0, 1);
  const env = smoothstep(0, 0.14, u) * smoothstep(1, 0.86, u);
  return 4.65 * Math.sin((28 - z) * 0.165) * env;
}

/**
 * Returns the unit forward tangent (tx, tz) along the trail (heading in -Z)
 * and unit right-side vector (rx, rz) perpendicular to the trail.
 */
export function getForestTrailFrame(z: number): {
  tx: number;
  tz: number;
  rx: number;
  rz: number;
} {
  const xAhead = getForestTrailCenterX(z - 0.12);
  const xBehind = getForestTrailCenterX(z + 0.12);
  const dx = xAhead - xBehind;
  const dz = -0.24;
  const len = Math.max(0.0001, Math.hypot(dx, dz));
  const tx = dx / len;
  const tz = dz / len;
  // Clockwise 90 deg from forward in XZ so +X maps to right when heading -Z
  const rx = -tz;
  const rz = tx;
  return { tx, tz, rx, rz };
}

export type ForestFallenLogSpec = {
  id: string;
  z: number;
  x: number;
  tx: number;
  tz: number;
  rx: number;
  rz: number;
  rotY: number;
  halfWidth: number;
  halfDepth: number;
  jumpClearHeight: number;
  stumpSide: -1 | 1;
};

const FALLEN_LOG_Z_LIST: Array<{ id: string; z: number; stumpSide: -1 | 1 }> = [
  { id: "log-1", z: 16.5, stumpSide: -1 },
  { id: "log-2", z: 2.0, stumpSide: 1 },
  { id: "log-3", z: -14.5, stumpSide: -1 },
  { id: "log-4", z: -31.5, stumpSide: 1 },
];

export const FOREST_FALLEN_LOGS: ForestFallenLogSpec[] = FALLEN_LOG_Z_LIST.map((entry) => {
  const x = getForestTrailCenterX(entry.z);
  const { tx, tz, rx, rz } = getForestTrailFrame(entry.z);
  // Align local X axis of the horizontal cylinder along the across-trail vector (rx, rz)
  const rotY = Math.atan2(-rz, rx);
  return {
    id: entry.id,
    z: entry.z,
    x,
    tx,
    tz,
    rx,
    rz,
    rotY,
    halfWidth: 3.75,
    halfDepth: 0.54,
    jumpClearHeight: 0.46,
    stumpSide: entry.stumpSide,
  };
});

export function clampToForestTrail(x: number, z: number, margin = 0.35): { x: number; z: number } {
  const cz = THREE.MathUtils.clamp(z, -50.6, 29.5);
  const cx = getForestTrailCenterX(cz);
  const maxOffset = Math.max(1.2, FOREST_TRAIL_HALF_WIDTH - margin);
  return {
    x: THREE.MathUtils.clamp(x, cx - maxOffset, cx + maxOffset),
    z: cz,
  };
}

export function isBlockedByForestLog(x: number, z: number, jumpHeight: number): boolean {
  if (jumpHeight >= 0.46) return false;
  for (const log of FOREST_FALLEN_LOGS) {
    const dx = x - log.x;
    const dz = z - log.z;
    const along = dx * log.tx + dz * log.tz;
    const across = dx * log.rx + dz * log.rz;
    if (Math.abs(across) <= log.halfWidth && Math.abs(along) <= log.halfDepth) {
      return true;
    }
  }
  return false;
}

export function resolveForestLogOverlap(x: number, z: number, jumpHeight: number): { x: number; z: number } {
  if (jumpHeight >= 0.46) return { x, z };
  let rxPos = x;
  let rzPos = z;
  for (const log of FOREST_FALLEN_LOGS) {
    const dx = rxPos - log.x;
    const dz = rzPos - log.z;
    const along = dx * log.tx + dz * log.tz;
    const across = dx * log.rx + dz * log.rz;
    if (Math.abs(across) <= log.halfWidth && Math.abs(along) <= log.halfDepth) {
      const pushDir = along >= 0 ? 1 : -1;
      const needed = log.halfDepth + 0.05 - Math.abs(along);
      rxPos += log.tx * pushDir * needed;
      rzPos += log.tz * pushDir * needed;
    }
  }
  return clampToForestTrail(rxPos, rzPos, 0.35);
}

export function getForestEnemyLogLift(x: number, z: number): number {
  for (const log of FOREST_FALLEN_LOGS) {
    const dx = x - log.x;
    const dz = z - log.z;
    const along = Math.abs(dx * log.tx + dz * log.tz);
    const across = Math.abs(dx * log.rx + dz * log.rz);
    if (across <= log.halfWidth && along <= log.halfDepth + 0.25) {
      const t = 1 - along / (log.halfDepth + 0.25);
      return t * 0.68;
    }
  }
  return 0;
}

function buildTrailRibbonGeometry(halfWidth: number, yOffset: number, zStart = 33, zEnd = -54, steps = 110): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const z = THREE.MathUtils.lerp(zStart, zEnd, t);
    const cx = getForestTrailCenterX(z);
    const { rx, rz } = getForestTrailFrame(z);
    const lx = cx - rx * halfWidth;
    const lz = z - rz * halfWidth;
    const rxPos = cx + rx * halfWidth;
    const rzPos = z + rz * halfWidth;

    positions.push(lx, yOffset, lz);
    positions.push(rxPos, yOffset, rzPos);
    uvs.push(0, t * 14);
    uvs.push(1, t * 14);

    if (i < steps) {
      const base = i * 2;
      indices.push(base, base + 2, base + 1);
      indices.push(base + 1, base + 2, base + 3);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

type TreePlacement = {
  x: number;
  z: number;
  scale: number;
  height: number;
  leanX: number;
  leanZ: number;
  rotY: number;
};

type RockPlacement = {
  x: number;
  z: number;
  sx: number;
  sy: number;
  sz: number;
  rotY: number;
};

export const FOREST_LANTERNS = [
  { z: 22.0, side: -1 as const },
  { z: 6.5, side: 1 as const },
  { z: -9.5, side: -1 as const },
  { z: -26.0, side: 1 as const },
  { z: -42.5, side: -1 as const },
];

export function ForestTrail9() {
  const trunkInstRef = useRef<THREE.InstancedMesh>(null);
  const lowCanopyInstRef = useRef<THREE.InstancedMesh>(null);
  const highCanopyInstRef = useRef<THREE.InstancedMesh>(null);
  const rockInstRef = useRef<THREE.InstancedMesh>(null);

  const {
    dirtGeo,
    shoulderGeo,
    trunkGeo,
    canopyGeo,
    rockGeo,
    mats,
    trees,
    rocks,
  } = useMemo(() => {
    const dirtGeo = buildTrailRibbonGeometry(2.65, 0.015);
    const shoulderGeo = buildTrailRibbonGeometry(3.65, 0.006);
    const trunkGeo = new THREE.CylinderGeometry(0.16, 0.34, 1.0, 7);
    const canopyGeo = new THREE.ConeGeometry(1.45, 2.75, 7);
    const rockGeo = new THREE.DodecahedronGeometry(0.45, 0);

    const mats = {
      forestFloor: new THREE.MeshStandardMaterial({ color: "#131812", roughness: 0.98 }),
      trailShoulder: new THREE.MeshStandardMaterial({ color: "#2d2219", roughness: 0.96 }),
      dirtTrail: new THREE.MeshStandardMaterial({ color: "#4d3623", roughness: 0.94 }),
      trunk: new THREE.MeshStandardMaterial({ color: "#2f2119", roughness: 0.96 }),
      canopyDark: new THREE.MeshStandardMaterial({ color: "#172719", roughness: 0.94 }),
      canopyUpper: new THREE.MeshStandardMaterial({ color: "#1f3421", roughness: 0.92 }),
      fallenLogBark: new THREE.MeshStandardMaterial({ color: "#4a3020", roughness: 0.93 }),
      fallenLogCore: new THREE.MeshStandardMaterial({ color: "#80593c", roughness: 0.88 }),
      fallenLogMoss: new THREE.MeshStandardMaterial({ color: "#324923", roughness: 0.92 }),
      rock: new THREE.MeshStandardMaterial({ color: "#333436", roughness: 0.95 }),
      lanternPost: new THREE.MeshStandardMaterial({ color: "#271b15", roughness: 0.9 }),
      lanternGlow: new THREE.MeshStandardMaterial({
        color: "#ff9e58",
        emissive: "#d95f18",
        emissiveIntensity: 1.35,
      }),
      gateBeam: new THREE.MeshStandardMaterial({ color: "#2a1b16", roughness: 0.88 }),
      gateBanner: new THREE.MeshStandardMaterial({
        color: "#6b1f20",
        emissive: "#3b0b0c",
        emissiveIntensity: 0.6,
      }),
    };

    const treeList: TreePlacement[] = [];
    const rockList: RockPlacement[] = [];

    // Populate dense trees along left and right sides following the S-shaped trail
    for (let i = 0; i < 48; i++) {
      const z = 32 - i * 1.82;
      const cx = getForestTrailCenterX(z);
      const { rx } = getForestTrailFrame(z);
      for (const side of [-1, 1] as const) {
        // Inner border tree row flanking the dirt trail
        const jitter1 = Math.sin(i * 3.7 + side * 1.9) * 0.65;
        const dist1 = 4.35 + ((i * 5 + (side > 0 ? 2 : 0)) % 4) * 0.42 + Math.abs(jitter1) * 0.4;
        treeList.push({
          x: cx + side * rx * dist1,
          z: z + Math.cos(i * 2.3 + side) * 0.45,
          scale: 0.92 + ((i * 7 + (side > 0 ? 3 : 1)) % 5) * 0.12,
          height: 5.4 + ((i * 3 + side) % 4) * 0.65,
          leanX: Math.sin(i * 2.1 + side) * 0.07,
          leanZ: Math.cos(i * 1.7 - side) * 0.06,
          rotY: (i * 1.13 + side * 0.7) % (Math.PI * 2),
        });

        // Deeper outer woods row for silhouette depth
        if (i % 2 === 0 || i % 3 === 0) {
          const dist2 = 7.4 + ((i * 11 + (side > 0 ? 1 : 4)) % 5) * 1.15;
          treeList.push({
            x: cx + side * rx * dist2,
            z: z + Math.sin(i * 4.1) * 0.7,
            scale: 1.08 + ((i * 5) % 4) * 0.16,
            height: 6.4 + ((i * 7) % 4) * 0.75,
            leanX: Math.cos(i * 1.9) * 0.06,
            leanZ: Math.sin(i * 2.5) * 0.06,
            rotY: (i * 2.31) % (Math.PI * 2),
          });
        }

        // Edge trail rocks
        if (i % 3 === (side > 0 ? 0 : 1)) {
          const rDist = 3.5 + ((i * 3) % 3) * 0.35;
          rockList.push({
            x: cx + side * rx * rDist,
            z: z + 0.3 * side,
            sx: 0.65 + (i % 3) * 0.28,
            sy: 0.42 + (i % 2) * 0.22,
            sz: 0.62 + ((i + 1) % 3) * 0.26,
            rotY: i * 0.85,
          });
        }
      }
    }

    return {
      dirtGeo,
      shoulderGeo,
      trunkGeo,
      canopyGeo,
      rockGeo,
      mats,
      trees: treeList,
      rocks: rockList,
    };
  }, []);

  useEffect(() => {
    const dummy = new THREE.Object3D();

    if (trunkInstRef.current && lowCanopyInstRef.current && highCanopyInstRef.current) {
      trees.forEach((tree, idx) => {
        // Trunk
        dummy.position.set(tree.x, tree.height * 0.48, tree.z);
        dummy.rotation.set(tree.leanZ, tree.rotY, tree.leanX);
        dummy.scale.set(tree.scale, tree.height, tree.scale);
        dummy.updateMatrix();
        trunkInstRef.current!.setMatrixAt(idx, dummy.matrix);

        // Lower pine canopy
        dummy.position.set(tree.x, tree.height * 0.68, tree.z);
        dummy.rotation.set(tree.leanZ * 0.4, tree.rotY, tree.leanX * 0.4);
        dummy.scale.set(tree.scale * 1.18, tree.scale * 1.05, tree.scale * 1.18);
        dummy.updateMatrix();
        lowCanopyInstRef.current!.setMatrixAt(idx, dummy.matrix);

        // Upper pine canopy
        dummy.position.set(tree.x, tree.height * 0.92, tree.z);
        dummy.rotation.set(tree.leanZ * 0.3, tree.rotY + 0.6, tree.leanX * 0.3);
        dummy.scale.set(tree.scale * 0.85, tree.scale * 0.95, tree.scale * 0.85);
        dummy.updateMatrix();
        highCanopyInstRef.current!.setMatrixAt(idx, dummy.matrix);
      });
      trunkInstRef.current.instanceMatrix.needsUpdate = true;
      lowCanopyInstRef.current.instanceMatrix.needsUpdate = true;
      highCanopyInstRef.current.instanceMatrix.needsUpdate = true;
    }

    if (rockInstRef.current) {
      rocks.forEach((rock, idx) => {
        dummy.position.set(rock.x, rock.sy * 0.32, rock.z);
        dummy.rotation.set(0.12, rock.rotY, 0.08);
        dummy.scale.set(rock.sx, rock.sy, rock.sz);
        dummy.updateMatrix();
        rockInstRef.current!.setMatrixAt(idx, dummy.matrix);
      });
      rockInstRef.current.instanceMatrix.needsUpdate = true;
    }
  }, [trees, rocks]);

  useEffect(() => {
    return () => {
      dirtGeo.dispose();
      shoulderGeo.dispose();
      trunkGeo.dispose();
      canopyGeo.dispose();
      rockGeo.dispose();
      Object.values(mats).forEach((m) => m.dispose());
    };
  }, [dirtGeo, shoulderGeo, trunkGeo, canopyGeo, rockGeo, mats]);

  const endCenterX = getForestTrailCenterX(-50.6);

  return (
    <group>
      <fog attach="fog" args={["#090d0a", 12, 48]} />

      {/* Mossy forest floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, -10]} material={mats.forestFloor}>
        <planeGeometry args={[86, 110]} />
      </mesh>

      {/* Sinuous S-shaped trail shoulder & packed dirt surface */}
      <mesh geometry={shoulderGeo} material={mats.trailShoulder} />
      <mesh geometry={dirtGeo} material={mats.dirtTrail} />

      {/* Instanced trees on both sides of the winding trail */}
      <instancedMesh ref={trunkInstRef} args={[trunkGeo, mats.trunk, trees.length]} />
      <instancedMesh ref={lowCanopyInstRef} args={[canopyGeo, mats.canopyDark, trees.length]} />
      <instancedMesh ref={highCanopyInstRef} args={[canopyGeo, mats.canopyUpper, trees.length]} />
      <instancedMesh ref={rockInstRef} args={[rockGeo, mats.rock, rocks.length]} />

      {/* Fallen trees across the trail that Rick must jump over */}
      {FOREST_FALLEN_LOGS.map((log) => (
        <group key={log.id} position={[log.x, 0, log.z]} rotation={[0, log.rotY, 0]}>
          {/* Main fallen trunk lying horizontally across the dirt trail */}
          <mesh position={[0, 0.34, 0]} rotation={[0, 0, Math.PI / 2]} material={mats.fallenLogBark}>
            <cylinderGeometry args={[0.31, 0.36, 7.6, 10]} />
          </mesh>
          {/* Exposed lighter wood rings at cut/splintered ends */}
          {[-3.81, 3.81].map((endX) => (
            <mesh key={endX} position={[endX, 0.34, 0]} rotation={[0, 0, Math.PI / 2]} material={mats.fallenLogCore}>
              <cylinderGeometry args={[0.27, 0.27, 0.04, 10]} />
            </mesh>
          ))}
          {/* Moss patches & broken bark limb for clear visual silhouette */}
          <mesh position={[-0.95, 0.62, 0.08]} scale={[1.45, 0.14, 0.44]} material={mats.fallenLogMoss}>
            <boxGeometry args={[1, 1, 1]} />
          </mesh>
          <mesh position={[1.15, 0.61, -0.06]} scale={[1.15, 0.12, 0.4]} material={mats.fallenLogMoss}>
            <boxGeometry args={[1, 1, 1]} />
          </mesh>
          <mesh position={[log.stumpSide * 2.2, 0.54, 0.24]} rotation={[0.48, 0.2, -log.stumpSide * 0.42]} material={mats.fallenLogBark}>
            <cylinderGeometry args={[0.07, 0.12, 0.95, 7]} />
          </mesh>
          {/* Splintered base stump beside the trail */}
          <mesh position={[log.stumpSide * 4.35, 0.45, 0.25]} material={mats.fallenLogBark}>
            <cylinderGeometry args={[0.34, 0.44, 0.95, 8]} />
          </mesh>
          <mesh position={[log.stumpSide * 4.35, 0.93, 0.25]} material={mats.fallenLogCore}>
            <cylinderGeometry args={[0.31, 0.31, 0.04, 8]} />
          </mesh>
        </group>
      ))}

      {/* Trail lantern markers along the S-curves */}
      {FOREST_LANTERNS.map((lan) => {
        const cx = getForestTrailCenterX(lan.z);
        const { rx } = getForestTrailFrame(lan.z);
        const lx = cx + lan.side * rx * 3.55;
        return (
          <group key={`lan-${lan.z}`} position={[lx, 0, lan.z]}>
            <mesh position={[0, 1.35, 0]} material={mats.lanternPost}>
              <cylinderGeometry args={[0.07, 0.095, 2.7, 7]} />
            </mesh>
            <mesh position={[-lan.side * 0.22, 2.55, 0]} rotation={[0, 0, Math.PI / 2]} material={mats.lanternPost}>
              <cylinderGeometry args={[0.04, 0.04, 0.5, 6]} />
            </mesh>
            <mesh position={[-lan.side * 0.4, 2.38, 0]} material={mats.lanternGlow}>
              <sphereGeometry args={[0.16, 10, 8]} />
            </mesh>
          </group>
        );
      })}

      {/* End-of-trail wooden forest gate / shrine (z = -50.8) */}
      <group position={[endCenterX, 0, -50.8]}>
        {[-2.35, 2.35].map((gx) => (
          <group key={gx} position={[gx, 0, 0]}>
            <mesh position={[0, 2.1, 0]} material={mats.gateBeam}>
              <cylinderGeometry args={[0.22, 0.28, 4.2, 8]} />
            </mesh>
            <mesh position={[0, 2.35, 0.32]} material={mats.lanternGlow}>
              <sphereGeometry args={[0.18, 10, 8]} />
            </mesh>
          </group>
        ))}
        <mesh position={[0, 3.85, 0]} material={mats.gateBeam}>
          <boxGeometry args={[5.9, 0.36, 0.36]} />
        </mesh>
        <mesh position={[0, 3.3, 0]} material={mats.gateBeam}>
          <boxGeometry args={[5.1, 0.22, 0.26]} />
        </mesh>
        <mesh position={[0, 3.55, 0.16]} material={mats.gateBanner}>
          <boxGeometry args={[1.6, 0.55, 0.08]} />
        </mesh>
      </group>
    </group>
  );
}
