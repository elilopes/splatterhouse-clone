import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import Monster08LowPolyCharacter from "./characters/Monster08LowPolyCharacter";
import Monster12LowPolyCharacter from "./characters/Monster12LowPolyCharacter";
import MonsterCharacterUltra from "./characters/MonsterCharacterUltra";

export type PrisonCellData = {
  id: string;
  x: number;
  z: number;
  modelUrl: string;
};

export const PHASE5_PRISON_CELLS: PrisonCellData[] = [
  { id: "pcell-1", x: -22, z: -6.72, modelUrl: "/splatter-monstro08.glb" },
  { id: "pcell-2", x: -4, z: -6.72, modelUrl: "/splatter-monstro12.glb" },
  { id: "pcell-3", x: 22, z: -6.72, modelUrl: "/splatter-monstro08.glb" },
  { id: "pcell-4", x: 40, z: -6.72, modelUrl: "/splatter-monstro12.glb" },
  { id: "pcell-5", x: 56, z: -6.72, modelUrl: "/splatter-monstro08.glb" },
];

type ChainStrandProps = {
  anchorPos: [number, number, number];
  targetPos: [number, number, number];
};

function ChainStrand({ anchorPos, targetPos }: ChainStrandProps) {
  const strandRef = useRef<THREE.Group>(null);
  const linksRef = useRef<Array<THREE.Mesh | null>>([]);

  const linkCount = 10;
  const linkGeo = useMemo(() => new THREE.TorusGeometry(0.055, 0.016, 8, 12), []);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime() * 2.6;
    const a = new THREE.Vector3(...anchorPos);
    const b = new THREE.Vector3(...targetPos);
    const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
    const sag = Math.sin(t) * 0.1 + 0.18;
    mid.y -= sag;

    for (let i = 0; i < linkCount; i++) {
      const link = linksRef.current[i];
      if (!link) continue;
      const f = i / (linkCount - 1);
      const x = Math.pow(1 - f, 2) * a.x + 2 * (1 - f) * f * mid.x + Math.pow(f, 2) * b.x;
      const y = Math.pow(1 - f, 2) * a.y + 2 * (1 - f) * f * mid.y + Math.pow(f, 2) * b.y;
      const z = Math.pow(1 - f, 2) * a.z + 2 * (1 - f) * f * mid.z + Math.pow(f, 2) * b.z;
      link.position.set(x, y, z);
      link.rotation.set(f * Math.PI, f * 2, f * 0.5);
    }
  });

  return (
    <group ref={strandRef}>
      {Array.from({ length: linkCount }).map((_, i) => (
        <mesh
          key={`chain-link-${i}`}
          ref={(node) => {
            linksRef.current[i] = node;
          }}
          geometry={linkGeo}
        >
          <meshStandardMaterial color="#d4d9e2" metalness={0.95} roughness={0.18} />
        </mesh>
      ))}
    </group>
  );
}

type DungeonPrisonCellsProps = {
  characterMode: "standard" | "high" | "ultra";
  spitTriggers: Record<string, number>;
};

export default function DungeonPrisonCells({ characterMode, spitTriggers }: DungeonPrisonCellsProps) {
  const archStoneGeo = useMemo(() => new THREE.BoxGeometry(0.75, 1.4, 0.5), []);
  const ironRingGeo = useMemo(() => new THREE.TorusGeometry(0.14, 0.035, 8, 14), []);

  return (
    <group name="DungeonPrisonCellsGroup">
      {PHASE5_PRISON_CELLS.map((cell) => {
        const spitTrigger = spitTriggers[cell.id] || 0;
        const isUltra = characterMode === "ultra";

        return (
          <group key={cell.id} position={[cell.x, 0, cell.z]}>
            {/* Buraco-prisão na parede (Nicho escuro rebaixado) */}
            <mesh position={[0, 2.2, -0.15]}>
              <boxGeometry args={[3.2, 4.4, 0.9]} />
              <meshStandardMaterial color="#09080b" roughness={0.92} />
            </mesh>
            {/* Pilares/jambas de pedra bruta ao redor do buraco */}
            <mesh position={[-1.75, 2.2, 0.1]} geometry={archStoneGeo}>
              <meshStandardMaterial color="#1a1820" roughness={0.88} />
            </mesh>
            <mesh position={[1.75, 2.2, 0.1]} geometry={archStoneGeo}>
              <meshStandardMaterial color="#1a1820" roughness={0.88} />
            </mesh>
            {/* Lâmpada/tocha verde moribunda do calabouço */}
            <group position={[0, 4.0, 0.2]}>
              <mesh>
                <sphereGeometry args={[0.22, 10, 8]} />
                <meshStandardMaterial color="#428a17" emissive="#2d680a" emissiveIntensity={0.85} />
              </mesh>
              <pointLight color="#72e619" intensity={0.9} distance={6} />
            </group>
            {/* Argolas de prata chumbadas na parede */}
            <mesh position={[-1.4, 2.4, 0]} rotation={[0, Math.PI / 2, 0]} geometry={ironRingGeo}>
              <meshStandardMaterial color="#d4d9e2" metalness={0.92} roughness={0.2} />
            </mesh>
            <mesh position={[1.4, 2.4, 0]} rotation={[0, Math.PI / 2, 0]} geometry={ironRingGeo}>
              <meshStandardMaterial color="#d4d9e2" metalness={0.92} roughness={0.2} />
            </mesh>
            <mesh position={[0, 2.9, -0.05]} rotation={[Math.PI / 2, 0, 0]} geometry={ironRingGeo}>
              <meshStandardMaterial color="#d4d9e2" metalness={0.92} roughness={0.2} />
            </mesh>

            {/* Correntes de prata articuladas esquerda, direita e central */}
            <ChainStrand anchorPos={[-1.4, 2.4, 0]} targetPos={[-0.75, 1.6, 0.45]} />
            <ChainStrand anchorPos={[1.4, 2.4, 0]} targetPos={[0.75, 1.6, 0.45]} />
            <ChainStrand anchorPos={[0, 2.9, -0.05]} targetPos={[0, 1.3, 0.25]} />

            {/* Monstro acorrentado no buraco-prisão (1 monstro por buraco, anatomia completa garantida: 2 braços, cabeça, 2 pernas) */}
            <group position={[0, 0, 0.35]} scale={[0.95, 0.95, 0.95]}>
              {isUltra ? (
                <MonsterCharacterUltra
                  kind={cell.modelUrl.includes("08") ? "spitter" : "brute"}
                  modelUrl={cell.modelUrl}
                  headless={false}
                  missingArm={false}
                  missingLeg={false}
                  brokenHead={false}
                  pinned={false}
                  animation={0}
                  moving={false}
                  fallen={false}
                  chainedPull={true}
                  spitTrigger={spitTrigger}
                />
              ) : cell.modelUrl.includes("08") ? (
                <Monster08LowPolyCharacter
                  kind="spitter"
                  headless={false}
                  missingArm={false}
                  missingLeg={false}
                  brokenHead={false}
                  pinned={false}
                  animation={0}
                  moving={false}
                  fallen={false}
                  chainedPull={true}
                  spitTrigger={spitTrigger}
                />
              ) : (
                <Monster12LowPolyCharacter
                  kind="spitter"
                  headless={false}
                  missingArm={false}
                  missingLeg={false}
                  brokenHead={false}
                  pinned={false}
                  animation={0}
                  moving={false}
                  fallen={false}
                  chainedPull={true}
                  spitTrigger={spitTrigger}
                />
              )}
            </group>
          </group>
        );
      })}
    </group>
  );
}
