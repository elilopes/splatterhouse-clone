import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import MonsterProceduralCharacter from "./characters/MonsterProceduralCharacter";

function Stone({position,scale,color="#29252a",rotation,castShadow=true}:{position:[number,number,number];scale:[number,number,number];color?:string;rotation?:[number,number,number];castShadow?:boolean}) {
  return <mesh position={position} scale={scale} rotation={rotation} castShadow={castShadow} receiveShadow><boxGeometry args={[1,1,1]}/><meshStandardMaterial color={color} roughness={0.94}/></mesh>;
}
function RotatingTrap({position}:{position:[number,number,number]}) {
  const rotor=useRef<THREE.Group>(null);
  useFrame((_,dt)=>{if(rotor.current)rotor.current.rotation.z+=dt*2.6;});
  return <group position={position}>
    <mesh><cylinderGeometry args={[0.58,0.58,0.18,16]}/><meshStandardMaterial color="#41464a" metalness={0.8} roughness={0.3}/></mesh>
    <group ref={rotor}>
      {Array.from({length:8},(_,i)=><mesh key={i} position={[Math.cos(i*Math.PI/4)*0.45,0,Math.sin(i*Math.PI/4)*0.45]} rotation={[0,0,-i*Math.PI/4]}><boxGeometry args={[0.48,0.11,0.16]}/><meshStandardMaterial color="#9b9da0" metalness={0.82} roughness={0.24}/></mesh>)}
    </group>
    <pointLight position={[0,0.5,0]} intensity={0.35} color="#b52c28" distance={2.5}/>
  </group>;
}

function WallTorch({position}:{position:[number,number,number]}) {
  return <group position={position}>
    <mesh position={[0,0.42,0]}><cylinderGeometry args={[0.045,0.07,0.65,8]}/><meshStandardMaterial color="#39251d"/></mesh>
    <mesh position={[0,0.83,0]}><sphereGeometry args={[0.12,10,8]}/><meshBasicMaterial color="#ff8a36"/></mesh>
    <pointLight position={[0,0.9,0]} color="#ff7137" intensity={2.1} distance={6}/>
  </group>;
}

export function MansionBasement() {
  return <group>
    <color attach="background" args={["#080709"]}/>
    <Stone position={[0,-0.35,0]} scale={[13,0.7,42]} color="#29252a"/>
    <Stone position={[0,3.35,-20.7]} scale={[13,7,0.8]} color="#252127"/>
    <Stone position={[-6.3,3.1,0]} scale={[0.7,6.4,42]} color="#211d23"/>
    <Stone position={[6.3,3.1,0]} scale={[0.7,6.4,42]} color="#211d23"/>
    {Array.from({length:7},(_,i)=><group key={i} position={[i%2?-5.25:5.25,0,-16+i*5.1]}>
      <Stone position={[0,1.55,0]} scale={[0.25,3.1,3.9]} color="#423a40"/>
      {[-1.1,-0.55,0,0.55,1.1].map(x=><mesh key={x} position={[x,1.55,0.16]}><cylinderGeometry args={[0.035,0.035,2.8,7]}/><meshStandardMaterial color="#70666b" metalness={0.7} roughness={0.42}/></mesh>)}
      <Stone position={[0,3.05,0]} scale={[2.5,0.18,0.25]} color="#66595f"/>
      <Stone position={[0,0.38,-1.38]} scale={[1.5,0.5,1.0]} color="#51474c"/>
    </group>)}
    {Array.from({length:9},(_,i)=><group key={i} position={[-5.4+i*1.35,5.15,-17+(i%3)*13]}>
      <mesh rotation={[0,0,Math.PI/2]}><cylinderGeometry args={[0.11,0.11,1.25,10]}/><meshStandardMaterial color="#4c5657" metalness={0.72} roughness={0.36}/></mesh>
      <mesh position={[0,-0.5,0]}><cylinderGeometry args={[0.035,0.035,0.8,8]}/><meshStandardMaterial color="#3d4748" metalness={0.6}/></mesh>
    </group>)}
    {[-15,-6,3,12].map(z=><WallTorch key={z} position={[-5.5,2.45,z]}/>)}
    {[-11,-1,9].map(z=><WallTorch key={z} position={[5.5,2.45,z]}/>)}
    <group position={[0,0,-17.5]}>
      <Stone position={[0,1.5,0]} scale={[4.8,3,0.55]} color="#171317"/>
      <Stone position={[0,3.1,0]} scale={[5.1,0.2,0.8]} color="#66575a"/>
      <mesh position={[0,1.5,0.31]}><planeGeometry args={[2.6,1.8]}/><meshStandardMaterial color="#4a2025" emissive="#28080c" emissiveIntensity={0.7}/></mesh>
      <Stone position={[-3.25,0.48,0]} scale={[0.4,0.96,0.65]} color="#594a4d"/>
      <Stone position={[3.25,0.48,0]} scale={[0.4,0.96,0.65]} color="#594a4d"/>
    </group>
    <Stone position={[0,2.25,5.8]} scale={[4.5,0.24,0.55]} color="#55474b"/>
    <Stone position={[-1.35,1.0,5.8]} scale={[0.18,2,0.18]} color="#8b7774"/>
    <Stone position={[1.35,1.0,5.8]} scale={[0.18,2,0.18]} color="#8b7774"/>
    <RotatingTrap position={[-2.5,0.18,2.5]}/>
    <RotatingTrap position={[2.5,0.18,-5.5]}/>
    <Stone position={[0,-0.04,2.5]} scale={[1.25,0.1,2.0]} color="#111013"/>
    <pointLight position={[0,4,-16]} intensity={2.6} color="#a52f3b" distance={13}/>
  </group>;
}

export function UndergroundDungeon() {
  return <group>
    <color attach="background" args={["#08090c"]}/>
    <fog attach="fog" args={["#08090c",26,94]}/>
    {/* Piso amplo com mesma profundidade e formato aberto da Fase 08 e Fase 01 para permitir subir, descer e avançar lateralmente */}
    <Stone position={[18,-0.38,0]} scale={[114,0.76,16]} color="#252227"/>
    <mesh position={[18,0.018,0]} rotation={[-Math.PI/2,0,0]} receiveShadow>
      <planeGeometry args={[113,15.4]}/>
      <meshStandardMaterial color="#343038" roughness={0.96} metalness={0.08}/>
    </mesh>
    {Array.from({length:18},(_,i)=><mesh key={`dungeon-seam-x-${i}`} position={[-34+i*6.1,0.027,0]} rotation={[-Math.PI/2,0,0]}><planeGeometry args={[0.055,15.2]}/><meshStandardMaterial color="#18151a" roughness={1}/></mesh>)}
    {[-3.4,0,3.4].map(z=><mesh key={`dungeon-seam-z-${z}`} position={[18,0.026,z]} rotation={[-Math.PI/2,0,0]}><planeGeometry args={[113,0.05]}/><meshStandardMaterial color="#1c181f" roughness={1}/></mesh>)}
    {[-5.9,5.9].map(z=><mesh key={`dungeon-edge-${z}`} position={[18,0.03,z]} rotation={[-Math.PI/2,0,0]}><planeGeometry args={[113,0.14]}/><meshStandardMaterial color="#6e3633" emissive="#3b1414" emissiveIntensity={0.32}/></mesh>)}

    {/* Parede traseira alta e teto elevado como na Fase 08 para nunca obstruir a câmera frontal (+Z) */}
    <Stone position={[18,6.2,-7.75]} scale={[114,12.4,0.7]} color="#1c191f"/>
    <Stone position={[18,9.3,0]} scale={[114,0.4,15.2]} color="#121116"/>

    {/* Pilastras e colunas recuadas ao fundo (-Z) mantendo todo o corredor caminhável livre */}
    {[-32,-16,0,16,32,48,64].map(x=><group key={`back-pillar-${x}`} position={[x,0,-6.55]}>
      <mesh position={[0,3.0,0]} castShadow><cylinderGeometry args={[0.55,0.74,6.0,8]}/><meshStandardMaterial color="#494248" roughness={0.96}/></mesh>
      <mesh position={[0,6.1,0]}><cylinderGeometry args={[0.88,0.88,0.28,8]}/><meshStandardMaterial color="#695c61" roughness={0.9}/></mesh>
      <Stone position={[0,0.22,0]} scale={[1.65,0.44,1.65]} color="#3a3339"/>
    </group>)}

    {/* Estalactites altas na parte superior/traseira */}
    {Array.from({length:24},(_,i)=><mesh key={i} position={[-34+i*4.4,8.25-(0.9+(i%4)*0.32)/2,-6.4+(i%3)*1.7]}><coneGeometry args={[0.24+(i%3)*0.07,0.9+(i%4)*0.32,6]}/><meshStandardMaterial color="#38333a" roughness={0.95}/></mesh>)}

    {/* Tochas na parede de fundo */}
    {[-30,-10,10,30,50,66].map(x=><WallTorch key={x} position={[x,2.35,-6.7]}/>)}

    {/* Armadilhas de espinhos em profundidades alternadas para incentivar subida e descida pelo chão */}
    {[{x:-18,z:-2.9},{x:10,z:2.8},{x:38,z:-2.6}].map((trap)=><group key={trap.x} position={[trap.x,0,trap.z]}>
      <Stone position={[0,0.09,0]} scale={[3.4,0.18,1.5]} color="#494146"/>
      {Array.from({length:5},(_,i)=><mesh key={i} position={[-1.2+i*0.6,0.38,0]}><coneGeometry args={[0.18,0.52,4]}/><meshStandardMaterial color="#8b7779" metalness={0.25}/></mesh>)}
    </group>)}

    {/* Portal de saída para o cemitério no fim da masmorra */}
    <group position={[65,0,0]}>
      <Stone position={[0,2.2,-1.5]} scale={[4.4,4.4,4.8]} color="#1d181e"/>
      <Stone position={[0,4.55,-1.5]} scale={[4.8,0.32,5.2]} color="#68595c"/>
      <mesh position={[0,2.2,1.02]}><circleGeometry args={[1.45,18]}/><meshStandardMaterial color="#5b1b28" emissive="#8f1e2e" emissiveIntensity={1.15}/></mesh>
      <mesh position={[0,2.2,1.08]}><torusGeometry args={[1.75,0.13,8,18]}/><meshStandardMaterial color="#92745c" metalness={0.35}/></mesh>
    </group>
    <pointLight position={[-22,5.5,2]} intensity={3.4} distance={34} color="#c26e44"/>
    <pointLight position={[2,6.2,2]} intensity={3.2} distance={34} color="#b84a42"/>
    <pointLight position={[26,6.2,2]} intensity={3.2} distance={34} color="#9e6248"/>
    <pointLight position={[52,5.5,2]} intensity={3.6} distance={34} color="#c94348"/>
  </group>;
}

type TreeLimbProps = { start:[number,number,number]; end:[number,number,number]; radius:number; color:string };
function TreeLimb({start,end,radius,color}:TreeLimbProps) {
  const dx=end[0]-start[0],dy=end[1]-start[1],dz=end[2]-start[2];
  const length=Math.hypot(dx,dy,dz);
  return <mesh position={[(start[0]+end[0])/2,(start[1]+end[1])/2,(start[2]+end[2])/2]} rotation={[Math.atan2(dz,dy),0,-Math.atan2(dx,Math.hypot(dy,dz))]} castShadow receiveShadow>
    <cylinderGeometry args={[radius*0.72,radius,length,7]}/>
    <meshStandardMaterial color={color} roughness={1}/>
  </mesh>;
}

export type CemeteryHangMode = "feet" | "neck";
export type CemeteryHangingTreeSpec = {
  treeIndex: number;
  hangMode: CemeteryHangMode;
  kind: "crawler" | "brute" | "spitter";
  branchSide: -1 | 1;
};

export const CEMETERY_HANGING_TREES: CemeteryHangingTreeSpec[] = [
  { treeIndex: 1, hangMode: "feet", kind: "crawler", branchSide: 1 },
  { treeIndex: 2, hangMode: "neck", kind: "spitter", branchSide: -1 },
  { treeIndex: 4, hangMode: "neck", kind: "crawler", branchSide: 1 },
  { treeIndex: 7, hangMode: "feet", kind: "brute", branchSide: -1 },
  { treeIndex: 10, hangMode: "neck", kind: "spitter", branchSide: 1 },
  { treeIndex: 13, hangMode: "feet", kind: "crawler", branchSide: -1 },
];

const CEMETERY_HANGING_BY_INDEX = new Map<number, CemeteryHangingTreeSpec>(
  CEMETERY_HANGING_TREES.map((spec) => [spec.treeIndex, spec])
);

export function getCemeteryTreeMetrics(treeIndex: number) {
  const x = -39 + treeIndex * 7.35 + ((treeIndex % 3) - 1) * 1.15;
  const z = -3.15 - (treeIndex % 4) * 0.42;
  const variant = (treeIndex * 7 + 3) % 11;
  const hangingSpec = CEMETERY_HANGING_BY_INDEX.get(treeIndex) ?? null;
  const scale = hangingSpec ? 1.48 + (treeIndex % 3) * 0.14 : 0.85 + (treeIndex % 4) * 0.11;
  const baseHeight = 5.3 + (variant % 4) * 0.58;
  return { x, z, variant, scale, baseHeight, hangingSpec };
}

export function getCemeteryTreeAttachPoint(spec: CemeteryHangingTreeSpec) {
  const { x, z, variant, scale, baseHeight } = getCemeteryTreeMetrics(spec.treeIndex);
  const lean = ((variant % 5) - 2) * 0.075;
  const branchLocalY = baseHeight * 0.56;
  const attachX = x + (lean * 0.56 * 1.9 + spec.branchSide * 1.48) * scale;
  const attachY = branchLocalY * scale;
  const attachZ = z + 0.58 * scale;
  return { treeX: x, treeZ: z, attachX, attachY, attachZ, scale };
}

function CemeteryDeadTree({
  position,
  variant = 0,
  scale = 1,
  hangingBranchSide,
}: {
  position: [number, number, number];
  variant?: number;
  scale?: number;
  hangingBranchSide?: -1 | 1;
}) {
  const lean = ((variant % 5) - 2) * 0.075;
  const height = 5.3 + (variant % 4) * 0.58;
  const trunk: [number, number, number][] = [
    [0, 0, 0],
    [lean * 0.35, height * 0.24, 0.035],
    [lean * 0.8, height * 0.49, -0.035],
    [lean * 1.45, height * 0.73, 0.045],
    [lean * 1.9, height, 0],
  ];
  const bark = ["#211a18", "#29201c", "#30231e", "#241c1b"][variant % 4];
  const barkLight = ["#49352a", "#514034", "#463329", "#594333"][variant % 4];
  const limbs: { start: [number, number, number]; end: [number, number, number]; radius: number; color: string }[] = [];
  for (let s = 0; s < trunk.length - 1; s++) limbs.push({ start: trunk[s], end: trunk[s + 1], radius: 0.36 - s * 0.065, color: bark });
  const branchSpecs = [
    { h: 0.34, side: -1, len: 1.8, up: 0.92, z: 0.22 },
    { h: 0.48, side: 1, len: 2.05, up: 1.12, z: -0.18 },
    { h: 0.61, side: -1, len: 1.45, up: 0.84, z: -0.24 },
    { h: 0.72, side: 1, len: 1.55, up: 0.78, z: 0.2 },
    { h: 0.83, side: -1, len: 1.05, up: 0.72, z: 0.12 },
    { h: 0.9, side: 1, len: 1.0, up: 0.52, z: -0.16 },
  ];
  branchSpecs.forEach((b, i) => {
    const base: [number, number, number] = [lean * b.h * 1.9, height * b.h, b.z];
    const end: [number, number, number] = [base[0] + b.side * b.len, base[1] + b.up, base[2] + (i % 2 ? -0.16 : 0.16)];
    const fork: [number, number, number] = [
      end[0] + b.side * (0.48 + (i % 3) * 0.12),
      end[1] + (0.52 + (i % 2) * 0.16),
      end[2] + (i % 2 ? 0.18 : -0.18),
    ];
    limbs.push({ start: base, end, radius: 0.145, color: bark });
    limbs.push({ start: end, end: fork, radius: 0.082, color: barkLight });
    const brokenEnd: [number, number, number] = [fork[0] + b.side * 0.22, fork[1] + 0.3, fork[2]];
    limbs.push({ start: fork, end: brokenEnd, radius: 0.038, color: bark });
    if (i % 2 === 0) {
      const twig: [number, number, number] = [end[0] - b.side * 0.42, end[1] + 0.38, end[2] + 0.12];
      limbs.push({ start: end, end: twig, radius: 0.048, color: barkLight });
    }
  });
  if (hangingBranchSide) {
    const bStart: [number, number, number] = [lean * 0.56 * 1.9, height * 0.56, 0.04];
    const bMid: [number, number, number] = [bStart[0] + hangingBranchSide * 1.48, bStart[1], 0.58];
    const bTip: [number, number, number] = [bMid[0] + hangingBranchSide * 0.48, bMid[1] + 0.24, 0.64];
    limbs.push({ start: bStart, end: bMid, radius: 0.18, color: bark });
    limbs.push({ start: bMid, end: bTip, radius: 0.1, color: barkLight });
  }
  return (
    <group position={position} rotation={[0, hangingBranchSide ? 0 : ((variant % 7) - 3) * 0.12, 0]} scale={scale}>
      {limbs.map((limb, i) => (
        <TreeLimb key={i} {...limb} />
      ))}
      {trunk.slice(0, 3).map((point, i) => (
        <mesh key={i} position={[point[0], point[1] + 0.08, point[2]]} rotation={[0, 0, i % 2 ? -0.32 : 0.24]} castShadow>
          <sphereGeometry args={[0.31 - i * 0.055, 9, 7]} />
          <meshStandardMaterial color={i % 2 ? barkLight : bark} roughness={1} />
        </mesh>
      ))}
      {[-1, 1].map((side) => (
        <TreeLimb
          key={side}
          start={[0, 0.22, 0]}
          end={[side * (0.72 + (variant % 3) * 0.13), 0.035, side * 0.18]}
          radius={0.21}
          color={bark}
        />
      ))}
      <TreeLimb start={[0, 0.18, 0]} end={[0.12, 0.025, 0.78]} radius={0.17} color={barkLight} />
      <TreeLimb start={[0, 0.16, 0]} end={[-0.18, 0.02, -0.66]} radius={0.16} color={bark} />
      <mesh position={[lean * 1.9, height + 0.01, 0]} rotation={[0, 0, 0.2]}>
        <coneGeometry args={[0.08, 0.44, 5]} />
        <meshStandardMaterial color={barkLight} roughness={1} />
      </mesh>
    </group>
  );
}

function CemeteryHangingMonster({
  position,
  kind,
  hangMode,
  phaseOffset = 0,
}: {
  position: [number, number, number];
  kind: "crawler" | "brute" | "spitter";
  hangMode: CemeteryHangMode;
  phaseOffset?: number;
}) {
  const swayRef = useRef<THREE.Group>(null);
  const ropeLen = 1.45;
  const charScale = kind === "brute" ? 0.68 : 0.76;
  const kindHeightFactor = kind === "brute" ? 1.28 : kind === "crawler" ? 0.56 : 1.0;
  const neckLocalY = 2.03 * kindHeightFactor * charScale;

  useFrame(({ clock }) => {
    if (!swayRef.current) return;
    const t = clock.elapsedTime * 1.35 + phaseOffset;
    swayRef.current.rotation.z = Math.sin(t) * 0.065;
    swayRef.current.rotation.x = Math.cos(t * 0.8) * 0.035;
  });

  return (
    <group position={position}>
      <group ref={swayRef}>
        {/* Branch wrap knot */}
        <mesh position={[0, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
          <torusGeometry args={[0.18, 0.045, 7, 12]} />
          <meshStandardMaterial color="#7d613e" roughness={0.96} />
        </mesh>
        {/* Main vertical hemp rope down from the branch */}
        <mesh position={[hangMode === "neck" ? 0.06 : 0, -ropeLen * 0.5, hangMode === "neck" ? -0.06 : 0]} castShadow>
          <cylinderGeometry args={[0.038, 0.046, ropeLen, 8]} />
          <meshStandardMaterial color="#8c6e47" roughness={0.95} />
        </mesh>
        {hangMode === "feet" ? (
          <group position={[0, -ropeLen, 0]}>
            {/* Rope loop tied around both ankles */}
            <mesh position={[0, 0.04, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[0.17, 0.042, 7, 14]} />
              <meshStandardMaterial color="#7b5e3b" roughness={0.96} />
            </mesh>
            <group position={[0, -0.02, 0]} rotation={[0, 0, Math.PI]} scale={[charScale, charScale, charScale]}>
              <MonsterProceduralCharacter kind={kind} moving={false} attackPulse={0} />
            </group>
          </group>
        ) : (
          <group position={[0, -ropeLen, 0]}>
            {/* Hangman noose + knot around the monster's neck */}
            <mesh position={[0, 0, 0]} rotation={[Math.PI / 2, 0.1, 0]}>
              <torusGeometry args={[0.19, 0.048, 8, 16]} />
              <meshStandardMaterial color="#8d6f48" roughness={0.94} />
            </mesh>
            <mesh position={[0.14, 0.06, -0.06]}>
              <cylinderGeometry args={[0.065, 0.065, 0.16, 8]} />
              <meshStandardMaterial color="#6e5334" roughness={0.98} />
            </mesh>
            {/* Slumped upright hanged monster */}
            <group position={[0, -neckLocalY + 0.08, 0]} rotation={[0.18, 0.14, 0.15]} scale={[charScale, charScale, charScale]}>
              <MonsterProceduralCharacter kind={kind} moving={false} attackPulse={0} />
            </group>
          </group>
        )}
      </group>
    </group>
  );
}

export function HauntedCemetery({destroyedGraves,fallenMonsters}:{destroyedGraves:Set<number>;fallenMonsters:Set<number>}) {
  return <>
    <color attach="background" args={["#090b12"]}/>
    <group rotation={[0.075,0,0]}>
    <Stone position={[0,-0.3,0]} scale={[130,0.6,18]} color="#29272a"/>
    <mesh position={[0,0.02,0]} rotation={[-Math.PI/2,0,0]}><planeGeometry args={[130,18]}/><meshStandardMaterial color="#37302d" roughness={1}/></mesh>
    {Array.from({length:27},(_,i)=>{
      const x=-34+i*3.45,z=(i%3-1)*1.0,broken=i%6===0;
      if(destroyedGraves.has(i))return null;
      return <group key={i} position={[x,0,z]} rotation={[0,(i%5-2)*0.07,0]}>
        <mesh position={[0,0.65,0]} rotation={[broken?0.18:0,0,0]} castShadow><boxGeometry args={[0.82,1.3,0.24]}/><meshStandardMaterial color={broken?"#4b4548":"#777174"} roughness={1}/></mesh>
        <mesh position={[0,1.34,0]}><boxGeometry args={[0.98,0.14,0.32]}/><meshStandardMaterial color="#5c5559"/></mesh>
        {broken&&<mesh position={[0.28,0.36,0.2]} rotation={[0.2,0.2,0.5]}><boxGeometry args={[0.4,0.12,0.13]}/><meshStandardMaterial color="#70666a"/></mesh>}
      </group>;
    })}
    {Array.from({length:15},(_,i)=>{
      const {x,z,variant,scale,hangingSpec}=getCemeteryTreeMetrics(i);
      return <CemeteryDeadTree key={i} position={[x,0,z]} variant={variant} scale={scale} hangingBranchSide={hangingSpec?.branchSide}/>;
    })}
    {CEMETERY_HANGING_TREES.filter(spec=>!fallenMonsters.has(spec.treeIndex)).map(spec=>{
      const {attachX,attachY,attachZ}=getCemeteryTreeAttachPoint(spec);
      return <CemeteryHangingMonster key={`hanging-${spec.treeIndex}`} position={[attachX,attachY,attachZ]} kind={spec.kind} hangMode={spec.hangMode} phaseOffset={spec.treeIndex*1.1}/>;
    })}
    <group position={[54,0,-0.7]}>
      <mesh position={[0,1.7,0]}><boxGeometry args={[7,3.4,2.8]}/><meshStandardMaterial color="#39333a" roughness={1}/></mesh>
      <mesh position={[0,3.55,0]}><coneGeometry args={[4.2,1.2,4]}/><meshStandardMaterial color="#28222a"/></mesh>
      <mesh position={[0,1.7,1.45]}><planeGeometry args={[2.1,2.5]}/><meshStandardMaterial color="#120f14" emissive="#321017" emissiveIntensity={0.6}/></mesh>
    </group>
    {[-30,-10,10,30,50,65].map(x=><pointLight key={x} position={[x,3.7,-3]} color="#95617f" intensity={0.9} distance={11}/>)}
    </group>
  </>;
}


const CAVE_WALL_ROCK_TRANSFORMS = Array.from({ length: 84 }, (_, i) => {
  const x = -22.8 + (i % 21) * 2.28;
  const y = 0.65 + Math.floor(i / 21) * 2.75 + ((i * 7) % 5) * 0.24;
  const z = -13.05 - ((i * 11) % 4) * 0.13;
  const size = 0.45 + ((i * 13) % 7) * 0.13;
  return {
    pos: [x, y, z] as const,
    rot: [((i * 3) % 7) * 0.08, ((i * 5) % 9) * 0.1, ((i * 7) % 11) * 0.07] as const,
    scale: [size * 1.45, size, size * 0.62] as const,
    color: i % 3 === 0 ? "#51434a" : i % 3 === 1 ? "#392f37" : "#62515a",
  };
});

const CAVE_FLOOR_ROCK_TRANSFORMS = Array.from({ length: 23 }, (_, i) => ({
  pos: [-22.0 + i * 2.0, 0.25 + (i % 3) * 0.12, 9.2 + (i % 2) * 0.55] as const,
  scale: [0.75 + (i % 3) * 0.25, 0.65 + (i % 4) * 0.22, 0.7] as const,
}));

const CAVE_ROCK_GEO = new THREE.DodecahedronGeometry(1, 0);
const CAVE_WALL_ROCK_MAT = new THREE.MeshStandardMaterial({ roughness: 0.98 });
const CAVE_FLOOR_ROCK_MAT = new THREE.MeshStandardMaterial({ color: "#302630", roughness: 1 });
const CAVE_TORCH_HANDLE_GEO = new THREE.CylinderGeometry(0.08, 0.12, 0.8, 8);
const CAVE_TORCH_HANDLE_MAT = new THREE.MeshStandardMaterial({ color: "#34231d" });
const CAVE_TORCH_FLAME_GEO = new THREE.IcosahedronGeometry(0.2, 1);
const CAVE_TORCH_FLAME_MAT_A = new THREE.MeshBasicMaterial({ color: "#ff6a25" });
const CAVE_TORCH_FLAME_MAT_B = new THREE.MeshBasicMaterial({ color: "#ff9b4a" });
const CAVE_TORCH_HALO_GEO = new THREE.SphereGeometry(0.42, 10, 8);
const CAVE_TORCH_HALO_MAT = new THREE.MeshBasicMaterial({ color: "#ff5d22", transparent: true, opacity: 0.22, depthWrite: false });
const CAVE_CRYSTAL_MAT = new THREE.MeshStandardMaterial({ color: "#632b3b", emissive: "#8a1d39", emissiveIntensity: 0.95, roughness: 0.28, metalness: 0.25 });
const CAVE_CRYSTAL_GEOS = [0, 1, 2].map((variant) => new THREE.OctahedronGeometry(0.68 + variant * 0.18, 0));

function CaveRocksInstanced() {
  const wallRef = useRef<THREE.InstancedMesh>(null);
  const floorRef = useRef<THREE.InstancedMesh>(null);

  useEffect(() => {
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    if (wallRef.current) {
      CAVE_WALL_ROCK_TRANSFORMS.forEach((item, i) => {
        dummy.position.set(item.pos[0], item.pos[1], item.pos[2]);
        dummy.rotation.set(item.rot[0], item.rot[1], item.rot[2]);
        dummy.scale.set(item.scale[0], item.scale[1], item.scale[2]);
        dummy.updateMatrix();
        wallRef.current!.setMatrixAt(i, dummy.matrix);
        wallRef.current!.setColorAt(i, color.set(item.color));
      });
      wallRef.current.instanceMatrix.needsUpdate = true;
      if (wallRef.current.instanceColor) wallRef.current.instanceColor.needsUpdate = true;
    }
    if (floorRef.current) {
      CAVE_FLOOR_ROCK_TRANSFORMS.forEach((item, i) => {
        dummy.position.set(item.pos[0], item.pos[1], item.pos[2]);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(item.scale[0], item.scale[1], item.scale[2]);
        dummy.updateMatrix();
        floorRef.current!.setMatrixAt(i, dummy.matrix);
      });
      floorRef.current.instanceMatrix.needsUpdate = true;
    }
  }, []);

  return (
    <>
      <instancedMesh ref={wallRef} args={[CAVE_ROCK_GEO, CAVE_WALL_ROCK_MAT, CAVE_WALL_ROCK_TRANSFORMS.length]} />
      <instancedMesh ref={floorRef} args={[CAVE_ROCK_GEO, CAVE_FLOOR_ROCK_MAT, CAVE_FLOOR_ROCK_TRANSFORMS.length]} />
    </>
  );
}

export function CaveBossArena() {
  return <group>
    <color attach="background" args={["#090609"]}/>
    <fog attach="fog" args={["#090609",24,72]}/>
    <hemisphereLight args={["#5c3c48","#201720",0.65]}/>
    <group rotation={[0.075,0,0]}>
    <Stone position={[0,-0.42,0]} scale={[48,0.8,28]} color="#352c36" castShadow={false}/>
    <Stone position={[0,6.2,-13.6]} scale={[48,12.4,0.8]} color="#261e29" castShadow={false}/>
    <Stone position={[-23.7,5.4,0]} scale={[0.8,10.8,28]} color="#201a24" castShadow={false}/>
    <Stone position={[23.7,5.4,0]} scale={[0.8,10.8,28]} color="#201a24" castShadow={false}/>
    <CaveRocksInstanced/>
    {[-20,-15,-10,-5,0,5,10,15,20].map((x,i)=><group key={`torch-${i}`} position={[x,3.6,-12.8]}>
      <mesh position={[0,0.45,0]} geometry={CAVE_TORCH_HANDLE_GEO} material={CAVE_TORCH_HANDLE_MAT}/>
      <mesh position={[0,0.98,0]} geometry={CAVE_TORCH_FLAME_GEO} material={i%2?CAVE_TORCH_FLAME_MAT_A:CAVE_TORCH_FLAME_MAT_B}/>
      <mesh position={[0,1.0,0]} geometry={CAVE_TORCH_HALO_GEO} material={CAVE_TORCH_HALO_MAT}/>
    </group>)}
    <pointLight position={[-11,4.8,-10.5]} color="#ff6a34" intensity={4.2} decay={1.2} distance={28}/>
    <pointLight position={[11,4.8,-10.5]} color="#e68b42" intensity={4.2} decay={1.2} distance={28}/>
    {[-18,-12,-6,0,6,12,18].map((x,i)=><group key={`crystal-${i}`} position={[x,0.1,8.0]}>
      <mesh position={[0,0.75,0]} rotation={[0,0,(i%2?-.16:.16)]} geometry={CAVE_CRYSTAL_GEOS[i%3]} material={CAVE_CRYSTAL_MAT}/>
    </group>)}
    <pointLight position={[0,2.4,7.4]} color="#9b263f" intensity={2.6} decay={1.2} distance={28}/>
    <mesh position={[0,0.025,0]} rotation={[-Math.PI/2,0,0]} receiveShadow><circleGeometry args={[4.4,48]}/><meshStandardMaterial color="#1f151e" roughness={0.9}/></mesh>
    <mesh position={[0,0.04,0]} rotation={[-Math.PI/2,0,0]}><ringGeometry args={[4.2,4.38,48]}/><meshBasicMaterial color="#873143"/></mesh>
    <pointLight position={[0,9,0]} color="#a12c43" intensity={3.5} decay={1.2} distance={38}/>
    </group>
  </group>;
}

export function CaveSkullBoss({hurt=false,spinning=false}:{hurt?:boolean;spinning?:boolean}) {
  const armor=hurt?"#d13b36":"#861b24";
  const bone="#e6e0d0";
  const dark="#170d12";
  const leftShoulderRef=useRef<THREE.Group>(null);
  const rightShoulderRef=useRef<THREE.Group>(null);
  useFrame((_,dt)=>{
    const clamped=Math.min(dt,0.05);
    const leftTarget=spinning?-Math.PI/2:0.15;
    const rightTarget=spinning?Math.PI/2:-0.15;
    if(leftShoulderRef.current)leftShoulderRef.current.rotation.z=THREE.MathUtils.damp(leftShoulderRef.current.rotation.z,leftTarget,14,clamped);
    if(rightShoulderRef.current)rightShoulderRef.current.rotation.z=THREE.MathUtils.damp(rightShoulderRef.current.rotation.z,rightTarget,14,clamped);
  });
  return <group>
    {/* Broad, muscular demon torso: tapered waist, massive chest and abdominal plates */}
    <mesh position={[0,2.05,0]} scale={[0.9,0.92,0.52]} castShadow><capsuleGeometry args={[0.52,0.82,10,20]}/><meshStandardMaterial color={armor} metalness={0.48} roughness={0.27}/></mesh>
    <mesh position={[0,1.53,0.035]} scale={[0.66,0.54,0.48]} castShadow><dodecahedronGeometry args={[1,1]}/><meshStandardMaterial color="#59141d" metalness={0.38} roughness={0.34}/></mesh>
    {[-1,1].map(side=><group key={`pec-${side}`} position={[side*0.39,2.27,0.36]} rotation={[0,0,-side*0.08]}><mesh scale={[0.55,0.39,0.24]} castShadow><sphereGeometry args={[1,20,14]}/><meshStandardMaterial color={armor} metalness={0.42} roughness={0.28}/></mesh><mesh position={[0,-0.45,0.02]} scale={[0.29,0.25,0.22]}><sphereGeometry args={[1,16,12]}/><meshStandardMaterial color="#701820" metalness={0.35}/></mesh></group>)}
    {[-1,1].map(side=><group key={`shoulder-${side}`} ref={side===-1?leftShoulderRef:rightShoulderRef} position={[side*0.98,2.48,0.02]} rotation={[0,0,-side*0.15]}>
      <mesh scale={[0.62,0.5,0.57]} castShadow><icosahedronGeometry args={[1,2]}/><meshStandardMaterial color="#a5222c" metalness={0.58} roughness={0.24}/></mesh>
      <mesh position={[side*0.12,-0.48,0.02]} rotation={[0,0,side*0.1]}><capsuleGeometry args={[0.27,0.88,8,14]}/><meshStandardMaterial color="#64151d" metalness={0.42} roughness={0.3}/></mesh>
      <mesh position={[side*0.15,-0.96,0.12]} scale={[0.3,0.28,0.29]}><sphereGeometry args={[1,16,12]}/><meshStandardMaterial color="#9c252c" metalness={0.48}/></mesh>
      <mesh position={[side*0.15,-1.17,0.23]}><coneGeometry args={[0.17,0.36,6]}/><meshStandardMaterial color="#d4b7a3" metalness={0.2}/></mesh>
    </group>)}
    {spinning&&<mesh position={[0,2.35,0]} rotation={[Math.PI/2,0,0]}>
      <torusGeometry args={[2.15,0.075,8,32]}/>
      <meshBasicMaterial color="#ff3a36" transparent opacity={0.65}/>
    </mesh>}
    {/* Oversized skull dominates the silhouette, with a pronounced brow and jaw */}
    <group position={[0,3.52,0.12]}>
      <mesh scale={[0.86,0.91,0.67]} castShadow><sphereGeometry args={[1,32,24]}/><meshStandardMaterial color={bone} roughness={0.78}/></mesh>
      <mesh position={[0,0.57,0.015]} scale={[0.91,0.24,0.68]} castShadow><sphereGeometry args={[1,24,16]}/><meshStandardMaterial color="#f0eadb" roughness={0.72}/></mesh>
      <mesh position={[0,-0.52,0.18]} scale={[0.62,0.37,0.51]} castShadow><boxGeometry args={[1,1,1]}/><meshStandardMaterial color="#d2cabb" roughness={0.8}/></mesh>
      {[-1,1].map(side=><group key={`socket-${side}`} position={[side*0.34,0.08,0.57]} rotation={[0,0,-side*0.12]}>
        <mesh scale={[0.27,0.31,0.12]}><sphereGeometry args={[1,20,16]}/><meshStandardMaterial color={dark} roughness={0.35}/></mesh>
        <mesh position={[0,0,0.105]} scale={[0.105,0.12,0.055]}><sphereGeometry args={[1,16,12]}/><meshBasicMaterial color="#ff2026"/></mesh>
        <mesh position={[0.02,0.02,0.15]} scale={[0.035,0.095,0.02]}><sphereGeometry args={[1,10,8]}/><meshBasicMaterial color="#fff0d6"/></mesh>
        <mesh position={[0,0.34,0.015]} rotation={[0,0,side*0.12]} scale={[0.35,0.12,0.16]}><sphereGeometry args={[1,16,12]}/><meshStandardMaterial color="#c9c1b4" roughness={0.75}/></mesh>
      </group>)}
      <mesh position={[0,-0.18,0.65]} scale={[0.13,0.19,0.1]}><coneGeometry args={[1,1,5]}/><meshStandardMaterial color="#a49b8e"/></mesh>
      <mesh position={[0,-0.48,0.61]} scale={[0.43,0.16,0.12]}><boxGeometry args={[1,1,1]}/><meshStandardMaterial color="#25151a"/></mesh>
      {Array.from({length:8},(_,i)=><mesh key={`fang-${i}`} position={[-0.34+i*0.097,-0.5,0.72]}><coneGeometry args={[0.045,0.2,5]}/><meshStandardMaterial color="#fff4df" roughness={0.6}/></mesh>)}
      {[-1,1].map(side=><group key={`horn-${side}`} position={[side*0.61,0.73,0.02]} rotation={[0,0,-side*0.48]}>
        <mesh position={[0,0.27,0]}><coneGeometry args={[0.16,0.72,7]}/><meshStandardMaterial color="#b51e2a" metalness={0.45} roughness={0.25}/></mesh>
        <mesh position={[0,-0.04,0.04]}><sphereGeometry args={[0.17,14,10]}/><meshStandardMaterial color="#e52c31" emissive="#8c1018" emissiveIntensity={0.7}/></mesh>
      </group>)}
        <mesh position={[-0.83,-0.26,0.02]} rotation={[0,0,0.5]}><coneGeometry args={[0.12,0.34,6]}/><meshStandardMaterial color="#bcb4a6"/></mesh>
        <mesh position={[0.83,-0.26,0.02]} rotation={[0,0,-0.5]}><coneGeometry args={[0.12,0.34,6]}/><meshStandardMaterial color="#bcb4a6"/></mesh>
    </group>
    {/* Heavy armored thighs, shins and broad clawed feet */}
    {[-1,1].map(side=><group key={`leg-${side}`} position={[side*0.43,0.92,0]}>
      <mesh position={[0,0.02,0]} scale={[0.36,0.62,0.4]} castShadow><capsuleGeometry args={[0.27,0.58,8,14]}/><meshStandardMaterial color="#65151e" metalness={0.38} roughness={0.32}/></mesh>
      <mesh position={[0,-0.48,0.04]} scale={[0.31,0.38,0.35]}><dodecahedronGeometry args={[1,1]}/><meshStandardMaterial color="#a3232b" metalness={0.5}/></mesh>
      <mesh position={[0,-0.83,0.19]} scale={[0.43,0.2,0.62]}><boxGeometry args={[1,1,1]}/><meshStandardMaterial color="#8e1d27" metalness={0.48}/></mesh>
      {[-0.22,0,0.22].map((x,i)=><mesh key={i} position={[x,-0.9,0.62]} rotation={[0.2,0,0]}><coneGeometry args={[0.09,0.26,5]}/><meshStandardMaterial color="#d8c9b4" metalness={0.2}/></mesh>)}
    </group>)}
    {/* Spiked crimson back plates */}
    {[-0.42,-0.14,0.14,0.42].map((x,i)=><mesh key={i} position={[x,2.08,-0.49]} rotation={[0.2,0,(i-1.5)*0.1]}><coneGeometry args={[0.17,0.54,6]}/><meshStandardMaterial color="#d43a35" metalness={0.52}/></mesh>)}
    <pointLight position={[0,3.55,0.9]} color="#ff252b" intensity={spinning?2.1:1.1} distance={spinning?6:4}/>
  </group>;
}
