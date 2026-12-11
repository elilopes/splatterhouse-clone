import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";

export type CorridorDoorSpec = {
  id: number;
  side: -1 | 1;
  z: number;
  roomLabel: string;
  triggerZ: number;
  spawnKind: "crawler" | "brute" | "spitter";
  secondaryKind?: "crawler" | "brute" | "spitter";
};

export const CORRIDOR_DOORS: CorridorDoorSpec[] = [
  { id: 1, side: -1, z: 18, roomLabel: "Quarto 01", triggerZ: 22.5, spawnKind: "crawler" },
  { id: 2, side: 1, z: 12, roomLabel: "Quarto 02", triggerZ: 17.0, spawnKind: "spitter" },
  { id: 3, side: -1, z: 6, roomLabel: "Quarto 03", triggerZ: 11.2, spawnKind: "brute", secondaryKind: "crawler" },
  { id: 4, side: 1, z: 0, roomLabel: "Quarto 04", triggerZ: 5.4, spawnKind: "crawler", secondaryKind: "spitter" },
  { id: 5, side: -1, z: -6, roomLabel: "Quarto 05", triggerZ: -0.6, spawnKind: "spitter", secondaryKind: "crawler" },
  { id: 6, side: 1, z: -12, roomLabel: "Quarto 06", triggerZ: -6.4, spawnKind: "brute" },
  { id: 7, side: -1, z: -18, roomLabel: "Quarto 07", triggerZ: -12.6, spawnKind: "spitter", secondaryKind: "brute" },
  { id: 8, side: 1, z: -24, roomLabel: "Quarto 08", triggerZ: -18.5, spawnKind: "brute", secondaryKind: "spitter" },
];

export type CorridorCoverSpec = {
  id: string;
  x: number;
  z: number;
  halfW: number;
  halfD: number;
  kind: "table" | "chest" | "console";
};

export const CORRIDOR_COVERS: CorridorCoverSpec[] = [
  { id: "c1", x: -3.3, z: 15.0, halfW: 0.92, halfD: 0.5, kind: "chest" },
  { id: "c2", x: 3.3, z: 9.2, halfW: 0.96, halfD: 0.54, kind: "table" },
  { id: "c3", x: -3.1, z: 2.5, halfW: 0.96, halfD: 0.54, kind: "table" },
  { id: "c4", x: 3.3, z: -3.2, halfW: 0.92, halfD: 0.5, kind: "chest" },
  { id: "c5", x: -3.25, z: -9.5, halfW: 0.95, halfD: 0.52, kind: "console" },
  { id: "c6", x: 3.25, z: -15.4, halfW: 0.96, halfD: 0.54, kind: "table" },
  { id: "c7", x: -3.15, z: -21.2, halfW: 0.92, halfD: 0.5, kind: "chest" },
  { id: "c8", x: 3.15, z: -27.5, halfW: 0.95, halfD: 0.52, kind: "console" },
];

const DOOR_SLOTS_Z = [18, 12, 6, 0, -6, -12, -18, -24];
const SCONCE_Z = [22, 14, 6, -2, -10, -18, -26, -34];

const WALL_SEGMENTS: Array<{ zCenter: number; len: number }> = [
  { zCenter: 24.75, len: 11.75 },
  { zCenter: 15.0, len: 4.25 },
  { zCenter: 9.0, len: 4.25 },
  { zCenter: 3.0, len: 4.25 },
  { zCenter: -3.0, len: 4.25 },
  { zCenter: -9.0, len: 4.25 },
  { zCenter: -15.0, len: 4.25 },
  { zCenter: -21.0, len: 4.25 },
  { zCenter: -32.125, len: 14.5 },
];

const DARK_FLICKER_BEAM_INDICES = new Set([2, 6, 10, 12]);

export function getCorridorRoomAt(x: number, z: number): CorridorDoorSpec | null {
  if (Math.abs(x) <= 6.25) return null;
  for (const door of CORRIDOR_DOORS) {
    if (Math.sign(x) === door.side && Math.abs(z - door.z) <= 3.9) {
      return door;
    }
  }
  return null;
}

export function isPhase11Walkable(
  x: number,
  z: number,
  openedDoors: Set<number>,
  margin = 0.34
): boolean {
  for (const cov of CORRIDOR_COVERS) {
    if (Math.abs(x - cov.x) < cov.halfW + margin && Math.abs(z - cov.z) < cov.halfD + margin) {
      return false;
    }
  }
  if (x >= -5.95 && x <= 5.95 && z >= -38.2 && z <= 29.1) {
    return true;
  }
  for (const door of CORRIDOR_DOORS) {
    if (!openedDoors.has(door.id) || Math.sign(x) !== door.side) continue;
    const absX = Math.abs(x);
    if (absX >= 5.95 && absX <= 7.05 && Math.abs(z - door.z) <= 0.56) {
      return true;
    }
    if (absX >= 6.95 && absX <= 13.05 && Math.abs(z - door.z) <= 3.72) {
      const hitsBed =
        Math.abs(x - door.side * 10.9) < 1.48 + margin * 0.6 &&
        Math.abs(z - (door.z + 1.0)) < 0.98 + margin * 0.6;
      const hitsNightstand =
        Math.abs(x - door.side * 12.35) < 0.28 + margin * 0.6 &&
        Math.abs(z - (door.z - 1.95)) < 0.28 + margin * 0.6;
      const blockedByWallBeforeDoor = absX <= 7.05 && Math.abs(z - door.z) > 0.56;
      return !blockedByWallBeforeDoor && !hitsBed && !hitsNightstand;
    }
  }
  return false;
}

function FlickeringCeilingLamp({
  seed,
  lampMetal,
  darkOak,
}: {
  seed: number;
  lampMetal: THREE.Material;
  darkOak: THREE.Material;
}) {
  const lightRef = useRef<THREE.PointLight>(null);
  const bulbMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#2a2018",
        emissive: "#ffd591",
        emissiveIntensity: 0,
        roughness: 0.35,
      }),
    []
  );
  const stateRef = useRef({
    timer: 1.4 + seed * 1.15,
    burstRemaining: 0,
    burstDuration: 0.9,
  });

  useEffect(() => {
    return () => {
      bulbMat.dispose();
    };
  }, [bulbMat]);

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const st = stateRef.current;
    let power = 0;

    if (st.burstRemaining > 0) {
      st.burstRemaining = Math.max(0, st.burstRemaining - dt);
      const elapsed = st.burstDuration - st.burstRemaining;
      const u = elapsed / Math.max(0.01, st.burstDuration);
      if (u < 0.14) {
        // Ascende rapidamente
        power = 1.0;
      } else if (u < 0.24) {
        power = 0.08;
      } else if (u < 0.42) {
        power = 0.88;
      } else if (u < 0.54) {
        power = 0.0;
      } else if (u < 0.76) {
        const fastPulse = Math.sin(elapsed * 44 + seed * 9);
        power = fastPulse > -0.15 ? 0.72 : 0.05;
      } else if (u < 0.88) {
        power = 0.32;
      } else {
        // Apaga
        power = 0;
      }
      if (st.burstRemaining <= 0) {
        st.timer = 3.4 + ((seed * 1.7 + elapsed) % 3.8);
      }
    } else {
      st.timer -= dt;
      if (st.timer <= 0) {
        st.burstDuration = 0.68 + ((seed * 0.37) % 0.55);
        st.burstRemaining = st.burstDuration;
        power = 1.0;
      }
    }

    bulbMat.emissiveIntensity = power * 3.4;
    if (lightRef.current) {
      lightRef.current.intensity = power * 14.5;
    }
  });

  return (
    <group position={[0, -0.45, 0]}>
      <mesh position={[0, 0.2, 0]} material={darkOak}>
        <cylinderGeometry args={[0.025, 0.025, 0.45, 8]} />
      </mesh>
      <mesh material={lampMetal}>
        <torusGeometry args={[0.26, 0.03, 6, 16]} />
      </mesh>
      <mesh position={[0, -0.05, 0]} material={bulbMat}>
        <sphereGeometry args={[0.14, 12, 10]} />
      </mesh>
      <pointLight
        ref={lightRef}
        position={[0, -0.22, 0]}
        color="#ffd79a"
        intensity={0}
        distance={14}
        decay={1.7}
      />
    </group>
  );
}

export function MansionCorridor3({
  openedDoorsRef,
  darkMode = false,
}: {
  openedDoorsRef: React.MutableRefObject<Set<number>>;
  darkMode?: boolean;
}) {
  const doorLeafRefs = useRef<Record<number, THREE.Group | null>>({});
  const doorCurrentAngles = useRef<Record<number, number>>({});

  const mats = useMemo(() => {
    const woodWall = new THREE.MeshStandardMaterial({ color: "#2d1f1b", roughness: 0.92 });
    const darkOak = new THREE.MeshStandardMaterial({ color: "#19110f", roughness: 0.85 });
    const wainscoting = new THREE.MeshStandardMaterial({ color: "#3b2821", roughness: 0.85 });
    const trimGold = new THREE.MeshStandardMaterial({ color: "#947043", metalness: 0.72, roughness: 0.32 });
    const carpetRed = new THREE.MeshStandardMaterial({ color: "#4e191c", roughness: 0.96 });
    const floorPlank = new THREE.MeshStandardMaterial({ color: "#2a201a", roughness: 0.86 });
    const plankSeam = new THREE.MeshStandardMaterial({ color: "#140f0c", roughness: 1 });
    const carpetTrim = new THREE.MeshStandardMaterial({ color: "#9e7a48", roughness: 0.78 });
    const ceiling = new THREE.MeshStandardMaterial({ color: "#120d0d", roughness: 0.96 });
    const lampMetal = new THREE.MeshStandardMaterial({ color: "#3b2c1d", metalness: 0.55, roughness: 0.45 });
    const lampGlow = new THREE.MeshStandardMaterial({
      color: darkMode ? "#1b1412" : "#e0743a",
      emissive: darkMode ? "#000000" : "#a83412",
      emissiveIntensity: darkMode ? 0 : 1.1,
    });
    const endWall = new THREE.MeshStandardMaterial({ color: "#1f1614", roughness: 0.95 });
    const doorWood = new THREE.MeshStandardMaterial({ color: "#3c221b", roughness: 0.78 });
    const doorPanel = new THREE.MeshStandardMaterial({ color: "#2a1612", roughness: 0.82 });
    const endDoor = new THREE.MeshStandardMaterial({ color: "#381817", roughness: 0.76 });
    const transomGlow = new THREE.MeshStandardMaterial({
      color: darkMode ? "#2c0d09" : "#c43822",
      emissive: "#8f1e10",
      emissiveIntensity: darkMode ? 0.14 : 1.25,
    });
    const roomFloor = new THREE.MeshStandardMaterial({ color: "#231915", roughness: 0.95 });
    const roomWall = new THREE.MeshStandardMaterial({ color: "#1d1413", roughness: 0.96 });
    const windowGlow = new THREE.MeshStandardMaterial({
      color: darkMode ? "#160d0c" : "#6e2e24",
      emissive: "#42140d",
      emissiveIntensity: darkMode ? 0.08 : 0.65,
    });
    const bedSpread = new THREE.MeshStandardMaterial({ color: "#581b1e", roughness: 0.95 });
    const portrait = new THREE.MeshStandardMaterial({ color: "#5c3e24", roughness: 0.65 });
    const coverTableTop = new THREE.MeshStandardMaterial({ color: "#281812", roughness: 0.85 });
    const coverConsole = new THREE.MeshStandardMaterial({ color: "#442423", roughness: 0.92 });
    return {
      woodWall,
      darkOak,
      wainscoting,
      trimGold,
      carpetRed,
      floorPlank,
      plankSeam,
      carpetTrim,
      ceiling,
      lampMetal,
      lampGlow,
      endWall,
      doorWood,
      doorPanel,
      endDoor,
      transomGlow,
      roomFloor,
      roomWall,
      windowGlow,
      bedSpread,
      portrait,
      coverTableTop,
      coverConsole,
    };
  }, [darkMode]);

  useEffect(() => {
    return () => {
      Object.values(mats).forEach((m) => m.dispose());
    };
  }, [mats]);

  useFrame((_, dt) => {
    for (const door of CORRIDOR_DOORS) {
      const group = doorLeafRefs.current[door.id];
      if (!group) continue;
      const isOpen = openedDoorsRef.current.has(door.id);
      // Doors swing inward into their respective bedroom alcoves (-side * angle)
      const targetAngle = isOpen ? door.side * 1.42 : door.id % 3 === 0 ? door.side * 0.1 : 0;
      const cur = doorCurrentAngles.current[door.id] ?? 0;
      const next = THREE.MathUtils.damp(cur, targetAngle, 7.5, Math.min(dt, 0.05));
      doorCurrentAngles.current[door.id] = next;
      group.rotation.y = next;
    }
  });

  return (
    <group>
      {/* Corridor floor: worn dark oak planks extending z = -40..+31 (doubled width) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, -4.5]} material={mats.floorPlank} receiveShadow>
        <planeGeometry args={[13.8, 71]} />
      </mesh>
      {/* Floor plank seams */}
      {[-5.6, -4.4, -3.2, -2.0, -0.8, 0.8, 2.0, 3.2, 4.4, 5.6].map((x) => (
        <mesh key={`plank-${x}`} rotation={[-Math.PI / 2, 0, 0]} position={[x, -0.01, -4.5]} material={mats.plankSeam} receiveShadow>
          <planeGeometry args={[0.03, 70]} />
        </mesh>
      ))}
      {/* Long crimson corridor runner carpet with brass border */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.004, -4.5]} material={mats.carpetRed} receiveShadow>
        <planeGeometry args={[3.6, 67.5]} />
      </mesh>
      {[-1.72, 1.72].map((x) => (
        <mesh key={`carpet-trim-${x}`} rotation={[-Math.PI / 2, 0, 0]} position={[x, 0.007, -4.5]} material={mats.carpetTrim} receiveShadow>
          <planeGeometry args={[0.09, 67.2]} />
        </mesh>
      ))}

      {/* Ceiling and dark coffered beams */}
      <mesh position={[0, 4.75, -4.5]} material={mats.ceiling}>
        <boxGeometry args={[14.0, 0.35, 71.5]} />
      </mesh>
      {Array.from({ length: 15 }, (_, i) => {
        const z = 27 - i * 4.7;
        const isFlickerBulb = darkMode && DARK_FLICKER_BEAM_INDICES.has(i);
        return (
          <group key={`beam-${i}`} position={[0, 4.46, z]}>
            <mesh material={mats.darkOak}>
              <boxGeometry args={[13.6, 0.28, 0.34]} />
            </mesh>
            {isFlickerBulb ? (
              <FlickeringCeilingLamp seed={i + 1} lampMetal={mats.lampMetal} darkOak={mats.darkOak} />
            ) : (
              i % 2 === 0 && (
                <group position={[0, -0.45, 0]}>
                  <mesh position={[0, 0.2, 0]} material={mats.darkOak}>
                    <cylinderGeometry args={[0.025, 0.025, 0.45, 8]} />
                  </mesh>
                  <mesh material={mats.lampMetal}>
                    <torusGeometry args={[0.26, 0.03, 6, 16]} />
                  </mesh>
                  <mesh position={[0, -0.05, 0]} material={mats.lampGlow}>
                    <sphereGeometry args={[0.14, 12, 10]} />
                  </mesh>
                </group>
              )
            )}
          </group>
        );
      })}

      {/* Rear entry wall behind Rick (z = +30.5) */}
      <mesh position={[0, 2.35, 30.6]} material={mats.woodWall} receiveShadow>
        <boxGeometry args={[13.8, 4.7, 0.45]} />
      </mesh>

      {/* End-of-corridor Master Suite Double Door & Gothic Transom (z = -39.2) */}
      <group position={[0, 0, -39.2]}>
        <mesh position={[0, 2.35, -0.25]} material={mats.endWall} receiveShadow>
          <boxGeometry args={[13.8, 4.7, 0.5]} />
        </mesh>
        {/* Tall doorway arch frame */}
        <mesh position={[0, 3.65, 0.1]} material={mats.darkOak} castShadow receiveShadow>
          <boxGeometry args={[3.1, 0.35, 0.28]} />
        </mesh>
        {[-1.42, 1.42].map((dx) => (
          <mesh key={`end-jamb-${dx}`} position={[dx, 1.8, 0.1]} material={mats.darkOak} castShadow receiveShadow>
            <boxGeometry args={[0.26, 3.6, 0.28]} />
          </mesh>
        ))}
        {/* Double oak doors */}
        {[-0.64, 0.64].map((dx, i) => (
          <group key={`end-door-${i}`} position={[dx, 1.75, 0.08]}>
            <mesh material={mats.endDoor} receiveShadow>
              <boxGeometry args={[1.22, 3.45, 0.12]} />
            </mesh>
            <mesh position={[dx > 0 ? -0.45 : 0.45, -0.1, 0.09]} material={mats.trimGold}>
              <sphereGeometry args={[0.075, 10, 8]} />
            </mesh>
          </group>
        ))}
        {/* Glowing crimson gothic transom above exit doors */}
        <mesh position={[0, 4.08, 0.08]} material={mats.transomGlow}>
          <boxGeometry args={[2.5, 0.62, 0.1]} />
        </mesh>
      </group>

      {/* Left and right corridor walls segmented around the 8 bedroom door openings */}
      {[-1, 1].map((side) => (
        <group key={`wall-side-${side}`}>
          {WALL_SEGMENTS.map((seg, idx) => (
            <group key={`wseg-${side}-${idx}`} position={[side * 6.65, 0, seg.zCenter]}>
              {/* Upper painted/wallpapered corridor wall */}
              <mesh position={[0, 2.95, 0]} material={mats.woodWall} castShadow receiveShadow>
                <boxGeometry args={[0.38, 3.3, seg.len]} />
              </mesh>
              {/* Lower oak wainscoting */}
              <mesh position={[-side * 0.03, 0.65, 0]} material={mats.wainscoting} castShadow receiveShadow>
                <boxGeometry args={[0.42, 1.3, seg.len]} />
              </mesh>
              {/* Chair-rail molding */}
              <mesh position={[-side * 0.06, 1.32, 0]} material={mats.darkOak} receiveShadow>
                <boxGeometry args={[0.44, 0.1, seg.len]} />
              </mesh>
            </group>
          ))}

          {/* Upper lintels above every doorway slot so wall is continuous overhead */}
          {DOOR_SLOTS_Z.map((dz) => (
            <mesh key={`lintel-${side}-${dz}`} position={[side * 6.65, 3.65, dz]} material={mats.woodWall} castShadow receiveShadow>
              <boxGeometry args={[0.4, 2.0, 1.8]} />
            </mesh>
          ))}
        </group>
      ))}

      {/* 8 Bedroom Doors (4 left, 4 right) + interior furnished bedroom alcoves */}
      {CORRIDOR_DOORS.map((door) => {
        const doorX = door.side * 6.51;
        const roomX = door.side * 9.9;
        return (
          <group key={`bedroom-door-${door.id}`}>
            {/* Door frame architrave */}
            <group position={[doorX, 0, door.z]}>
              {[-0.88, 0.88].map((jz) => (
                <mesh key={`jamb-${jz}`} position={[0, 1.32, jz]} material={mats.darkOak} castShadow receiveShadow>
                  <boxGeometry args={[0.32, 2.65, 0.14]} />
                </mesh>
              ))}
              <mesh position={[0, 2.68, 0]} material={mats.darkOak} castShadow receiveShadow>
                <boxGeometry args={[0.34, 0.18, 1.92]} />
              </mesh>
              {/* Brass room number plaque */}
              <mesh position={[-door.side * 0.18, 2.28, 0]} material={mats.trimGold}>
                <boxGeometry args={[0.04, 0.14, 0.32]} />
              </mesh>

              {/* Hinged animated bedroom door leaf */}
              <group
                ref={(node) => {
                  doorLeafRefs.current[door.id] = node;
                }}
                position={[0, 0, -0.79]}
              >
                <mesh position={[0, 1.3, 0.79]} material={mats.doorWood} castShadow receiveShadow>
                  <boxGeometry args={[0.11, 2.58, 1.58]} />
                </mesh>
                {/* Raised door panels */}
                {[0.68, 1.82].map((py) => (
                  <mesh key={`panel-${py}`} position={[-door.side * 0.055, py, 0.79]} material={mats.doorPanel} receiveShadow>
                    <boxGeometry args={[0.04, 0.76, 1.12]} />
                  </mesh>
                ))}
                {/* Brass doorknob */}
                <mesh position={[-door.side * 0.08, 1.12, 1.38]} material={mats.trimGold}>
                  <sphereGeometry args={[0.06, 10, 8]} />
                </mesh>
              </group>
            </group>

            {/* Furnished Bedroom Alcove visible behind each opened door */}
            <group position={[roomX, 0, door.z]}>
              {/* Bedroom floor */}
              <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.015, 0]} material={mats.roomFloor} receiveShadow>
                <planeGeometry args={[7.0, 8.2]} />
              </mesh>
              {/* Bedroom ceiling */}
              <mesh position={[0, 4.28, 0]} material={mats.ceiling}>
                <boxGeometry args={[7.1, 0.2, 8.3]} />
              </mesh>
              {/* Bedroom rear wall & side walls */}
              <mesh position={[door.side * 3.35, 2.1, 0]} material={mats.roomWall} receiveShadow>
                <boxGeometry args={[0.25, 4.2, 8.2]} />
              </mesh>
              {[-4.0, 4.0].map((sz) => (
                <mesh key={`rside-${sz}`} position={[0, 2.1, sz]} material={mats.roomWall} receiveShadow>
                  <boxGeometry args={[6.9, 4.2, 0.22]} />
                </mesh>
              ))}
              {/* Eerie moonlight bedroom window */}
              <mesh position={[door.side * 3.18, 2.15, 0]} material={mats.windowGlow}>
                <boxGeometry args={[0.08, 1.55, 1.15]} />
              </mesh>
              {/* Wooden bed silhouette + crimson bedspread */}
              <group position={[door.side * 1.0, 0, 1.0]}>
                <mesh position={[0, 0.34, 0]} material={mats.floorPlank} castShadow receiveShadow>
                  <boxGeometry args={[2.7, 0.36, 1.8]} />
                </mesh>
                <mesh position={[0, 0.56, 0]} material={mats.bedSpread} castShadow receiveShadow>
                  <boxGeometry args={[2.56, 0.16, 1.68]} />
                </mesh>
                <mesh position={[door.side * 1.08, 0.72, 0]} material={mats.endWall} castShadow receiveShadow>
                  <boxGeometry args={[0.14, 0.95, 1.82]} />
                </mesh>
              </group>
              {/* Nightstand */}
              <mesh position={[door.side * 2.45, 0.35, -1.95]} material={mats.floorPlank} castShadow receiveShadow>
                <boxGeometry args={[0.56, 0.7, 0.56]} />
              </mesh>
            </group>
          </group>
        );
      })}

      {/* Gothic Corridor Wall Sconces & Framed Portraits */}
      {SCONCE_Z.map((sz, idx) => (
        <group key={`sconce-row-${sz}`}>
          {[-1, 1].map((side) => (
            <group key={`sconce-${side}`} position={[side * 6.41, 2.38, sz]}>
              <mesh material={mats.lampMetal}>
                <boxGeometry args={[0.1, 0.42, 0.16]} />
              </mesh>
              <mesh position={[-side * 0.12, 0.14, 0]} material={mats.lampGlow}>
                <sphereGeometry args={[0.11, 10, 8]} />
              </mesh>
            </group>
          ))}
          {idx % 2 === 0 && (
            <mesh position={[idx % 4 === 0 ? -6.43 : 6.43, 2.45, sz - 2.6]} material={mats.portrait}>
              <boxGeometry args={[0.06, 1.05, 0.8]} />
            </mesh>
          )}
        </group>
      ))}

      {/* Waist-high tactical Uncharted cover props staggered down the corridor */}
      {CORRIDOR_COVERS.map((cov) => (
        <group key={cov.id} position={[cov.x, 0, cov.z]}>
          {cov.kind === "table" ? (
            <>
              <mesh position={[0, 0.48, 0]} material={mats.doorWood} castShadow receiveShadow>
                <boxGeometry args={[cov.halfW * 2, 0.92, cov.halfD * 2]} />
              </mesh>
              <mesh position={[0, 0.95, 0]} material={mats.coverTableTop} castShadow receiveShadow>
                <boxGeometry args={[cov.halfW * 2 + 0.08, 0.08, cov.halfD * 2 + 0.08]} />
              </mesh>
            </>
          ) : cov.kind === "chest" ? (
            <>
              <mesh position={[0, 0.45, 0]} material={mats.floorPlank} castShadow receiveShadow>
                <boxGeometry args={[cov.halfW * 2, 0.9, cov.halfD * 2]} />
              </mesh>
              <mesh position={[0, 0.72, 0]} material={mats.trimGold} castShadow receiveShadow>
                <boxGeometry args={[cov.halfW * 2 + 0.04, 0.08, cov.halfD * 2 + 0.04]} />
              </mesh>
            </>
          ) : (
            <>
              <mesh position={[0, 0.46, 0]} material={mats.coverConsole} castShadow receiveShadow>
                <boxGeometry args={[cov.halfW * 2, 0.92, cov.halfD * 2]} />
              </mesh>
              <mesh position={[0, 0.93, 0]} material={mats.coverTableTop} castShadow receiveShadow>
                <boxGeometry args={[cov.halfW * 2 + 0.06, 0.07, cov.halfD * 2 + 0.06]} />
              </mesh>
            </>
          )}
        </group>
      ))}
    </group>
  );
}
