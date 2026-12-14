import { Suspense, lazy, useEffect, useMemo, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import RickTaylorCharacter, { type RickMotion } from "./characters/RickTaylorCharacter";
import { CORRIDOR_COVERS, CORRIDOR_DOORS, MansionCorridor3, getCorridorRoomAt, isPhase11Walkable } from "./MansionCorridor3";
import { CEMETERY_HANGING_TREES, CaveBossArena, HauntedCemetery, MansionBasement, UndergroundDungeon, getCemeteryTreeAttachPoint } from "./AdditionalStages";
import DungeonPrisonCells, { PHASE5_PRISON_CELLS } from "./DungeonPrisonCells";
import MonsterProceduralCharacter from "./characters/MonsterProceduralCharacter";
import Monster01LowPolyCharacter from "./characters/Monster01LowPolyCharacter";
import Monster07LowPolyCharacter from "./characters/Monster07LowPolyCharacter";
import Monster08LowPolyCharacter from "./characters/Monster08LowPolyCharacter";
import Monster09LowPolyCharacter from "./characters/Monster09LowPolyCharacter";
import Monster10LowPolyCharacter from "./characters/Monster10LowPolyCharacter";
import Monster12LowPolyCharacter from "./characters/Monster12LowPolyCharacter";
import Boss1LowPolyCharacter from "./characters/Boss1LowPolyCharacter";
import Boss4LowPolyCharacter from "./characters/Boss4LowPolyCharacter";
import { loadDracoGLTF, precompileGLTFShaders } from "./characters/DracoGLTFLoader";
import * as SkeletonUtils from "three/examples/jsm/utils/SkeletonUtils.js";
import { AbandonedLaboratory, DoctorWestBoss } from "./AbandonedLaboratory";
import { FOREST_LANTERNS, FOREST_TRAIL_HALF_WIDTH, ForestTrail9, clampToForestTrail, getForestEnemyLogLift, getForestTrailCenterX, getForestTrailFrame, isBlockedByForestLog, resolveForestLogOverlap } from "./ForestTrail9";
import { DEFAULT_KEY_BINDINGS, formatKeyLabel, normalizeKey, type KeyBindings } from "./keyBindings";
import { MAZE_ROOMS, MAZE_ROOM_HALF_X, MAZE_ROOM_MAX_Z, MAZE_ROOM_MIN_Z, MAZE_TIME_LIMIT_SECONDS, MansionMaze10, MazeMinimap, type MazePortalType, type MazeRoomId } from "./MazeStage10";

const RickTaylorCharacter3DHDPlayer = lazy(() =>
  import("./characters/RickTaylorCharacter3DHD").then((m) => ({ default: m.RickTaylorCharacter3DHDPlayer }))
);
const RickTaylorCharacterUltra = lazy(() => import("./characters/RickTaylorCharacterUltra"));
const MonsterCharacterUltra = lazy(() => import("./characters/MonsterCharacterUltra"));

const ULTRA_SPITTER_MODELS = [
  "/splatter-monstro08.glb",
  "/splatter-monstro12.glb",
] as const;

const ULTRA_MONSTER_MODELS = [
  "/splatter-monstro08.glb",
  "/splatter-monstro09.glb",
  "/splatter-monstro10.glb",
  "/splatter-monstro01.glb",
  "/splatter-monstro12.glb",
  "/splatter-monstro07.glb",
] as const;

function getUltraMonsterModelUrl(enemy: Pick<EnemyState, "id" | "kind" | "boss">, currentPhase: number): string {
  if ((currentPhase === 7 || currentPhase === 8) && enemy.boss) return "/splatter-boss4.glb";
  if (enemy.kind === "spitter") {
    return ULTRA_SPITTER_MODELS[Math.abs(enemy.id) % ULTRA_SPITTER_MODELS.length];
  }
  return ULTRA_MONSTER_MODELS[(Math.abs(enemy.id) + currentPhase) % ULTRA_MONSTER_MODELS.length];
}

function StandardProceduralMonster({
  modelUrl,
  kind,
  headless,
  missingArm,
  missingLeg,
  brokenHead,
  pinned,
  animation,
  moving,
  fallen,
  dissolve,
  attackPulse,
  biteTrigger,
  spitTrigger,
}: {
  modelUrl: string;
  kind: EnemyKind;
  headless: boolean;
  missingArm: boolean;
  missingLeg: boolean;
  brokenHead: boolean;
  pinned: boolean;
  animation: number;
  moving: boolean;
  fallen: boolean;
  dissolve: number;
  attackPulse: number;
  biteTrigger: number;
  spitTrigger: number;
}) {
  if (modelUrl === "/splatter-monstro01.glb") {
    return (
      <Monster01LowPolyCharacter
        kind={kind}
        headless={headless}
        missingArm={missingArm}
        missingLeg={missingLeg}
        brokenHead={brokenHead}
        pinned={pinned}
        animation={animation}
        moving={moving}
        fallen={fallen}
        dissolve={dissolve}
        attackPulse={attackPulse}
        biteTrigger={biteTrigger}
        spitTrigger={spitTrigger}
      />
    );
  }
  if (modelUrl === "/splatter-monstro07.glb") {
    return (
      <Monster07LowPolyCharacter
        kind={kind}
        headless={headless}
        missingArm={missingArm}
        missingLeg={missingLeg}
        brokenHead={brokenHead}
        pinned={pinned}
        animation={animation}
        moving={moving}
        fallen={fallen}
        dissolve={dissolve}
        attackPulse={attackPulse}
        biteTrigger={biteTrigger}
        spitTrigger={spitTrigger}
      />
    );
  }
  if (modelUrl === "/splatter-monstro08.glb") {
    return (
      <Monster08LowPolyCharacter
        kind={kind}
        headless={headless}
        missingArm={missingArm}
        missingLeg={missingLeg}
        brokenHead={brokenHead}
        pinned={pinned}
        animation={animation}
        moving={moving}
        fallen={fallen}
        dissolve={dissolve}
        attackPulse={attackPulse}
        biteTrigger={biteTrigger}
        spitTrigger={spitTrigger}
      />
    );
  }
  if (modelUrl === "/splatter-monstro09.glb") {
    return (
      <Monster09LowPolyCharacter
        kind={kind}
        headless={headless}
        missingArm={missingArm}
        missingLeg={missingLeg}
        brokenHead={brokenHead}
        pinned={pinned}
        animation={animation}
        moving={moving}
        fallen={fallen}
        dissolve={dissolve}
        attackPulse={attackPulse}
        biteTrigger={biteTrigger}
        spitTrigger={spitTrigger}
      />
    );
  }
  if (modelUrl === "/splatter-monstro10.glb") {
    return (
      <Monster10LowPolyCharacter
        kind={kind}
        headless={headless}
        missingArm={missingArm}
        missingLeg={missingLeg}
        brokenHead={brokenHead}
        pinned={pinned}
        animation={animation}
        moving={moving}
        fallen={fallen}
        dissolve={dissolve}
        attackPulse={attackPulse}
        biteTrigger={biteTrigger}
        spitTrigger={spitTrigger}
      />
    );
  }
  if (modelUrl === "/splatter-monstro12.glb") {
    return (
      <Monster12LowPolyCharacter
        kind={kind}
        headless={headless}
        missingArm={missingArm}
        missingLeg={missingLeg}
        brokenHead={brokenHead}
        pinned={pinned}
        animation={animation}
        moving={moving}
        fallen={fallen}
        dissolve={dissolve}
        attackPulse={attackPulse}
        biteTrigger={biteTrigger}
        spitTrigger={spitTrigger}
      />
    );
  }
  return (
    <MonsterProceduralCharacter
      kind={kind}
      headless={headless}
      missingArm={missingArm}
      missingLeg={missingLeg}
      brokenHead={brokenHead}
      pinned={pinned}
      animation={animation}
      moving={moving}
      fallen={fallen}
      dissolve={dissolve}
      attackPulse={attackPulse}
    />
  );
}

export type GraphicsQuality = "auto" | "standard" | "high" | "ultra";

function isMobileMode(): boolean {
  if (typeof window === "undefined") return false;
  const mobileViewport = window.matchMedia?.("(max-width: 850px)").matches ?? window.innerWidth <= 850;
  const coarsePointer = window.matchMedia?.("(pointer: coarse)").matches ?? false;
  const mobileUa = typeof navigator !== "undefined" && /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
  const touchTabletOrPhone = typeof navigator !== "undefined" && navigator.maxTouchPoints > 0 && window.innerWidth <= 1180;
  return mobileViewport || coarsePointer || mobileUa || touchTabletOrPhone;
}

function getUltraMonsterSpawnDelay(): number {
  return isMobileMode() ? 10.0 : 5.0;
}

type Props = {
  onScore:(points:number)=>void;
  onKill:()=>void;
  paused:boolean;
  onStageChange:(stage:1|2|3|4|5|6|7|8|9|10|11)=>void;
  graphicsQuality:GraphicsQuality;
  initialStage?:1|2|3|4|5|6|7|8|9|10|11;
  onPhase3Clear?:()=>void;
  onRickDeath:(reason?:string)=>void;
  mouseSensitivity?:number;
  keyBindings?:KeyBindings;
};
type WeaponId = "sickle" | "pipe" | "machete" | "shotgun";
type EnemyKind = "crawler" | "brute" | "spitter";
type BodyState = "alive" | "treeDrop" | "wallFlying" | "wallStuck" | "falling" | "fallen" | "slimeMelting" | "macheteFalling" | "macheteMelting" | "grabLift" | "grabThrown" | "grabFallen" | "grabMelting" | "grabInvertLift" | "grabInvertSlam" | "grabInvertFallen" | "pipeSlam" | "gone";
type EnemyState = {
  id:number; x:number; y:number; z:number; health:number; alive:boolean; kind:EnemyKind;
  knocked:number; vx:number; vy:number; vz:number; fall:number; animation:number;
  activated:boolean; bodyState:BodyState; stickRot:number; targetZ:number; headless:boolean; severedArm:boolean; grabTimer:number; spitCooldown:number; biteCooldown:number; biteTrigger:number; spitTrigger:number; tailWhipTrigger:number; spinTimer:number; spinCooldown:number; dashTimer:number; dashCooldown:number; dashDirX:number; dashDirZ:number; dashSpeed:number; boss:boolean;
};
type SpitProjectile = {id:number;x:number;y:number;z:number;vx:number;vy:number;vz:number;age:number};
type SpitSplash = {id:number;x:number;z:number;age:number};
type SeveredHead = {
  id:number; kind:EnemyKind; x:number; y:number; z:number;
  vx:number; vy:number; vz:number; rotZ:number; stuck:boolean; targetZ:number;
};
type BloodPool = { id:number; x:number; z:number; radius:number };
type PickupState = { id:WeaponId; x:number; z:number; collected:boolean };
type ThrowableKind = "crate"|"stone"|"bone"|"head"|"arm";
type ThrowableItem = {id:number;kind:ThrowableKind;x:number;y:number;z:number;vx:number;vy:number;vz:number;rotation:number;held:boolean;thrown:boolean;age:number};
type CombatEffect = {
  id:number; kind:"gore"|"skull"|"arm"|"spark"; x:number; y:number; z:number;
  vx:number; vy:number; vz:number; size:number; age:number;
};
type BulletTracer = {
  id:number; x0:number; y0:number; z0:number; x1:number; y1:number; z1:number; age:number;
};
type TpsHudState = {
  ammo:number; maxAmmo:number; reloading:boolean; ads:boolean; hitMarker:"none"|"body"|"head"; lockedTarget:boolean; lockedTargetKind:EnemyKind|null; isFiring:boolean;
};
type MazeHudState = {
  roomId:MazeRoomId;
  timeRemaining:number;
  roomName:string;
  floorLabel:string;
  enemiesAlive:number;
  roomCleared:boolean;
  visitedRooms:MazeRoomId[];
  clearedRooms:MazeRoomId[];
  playerPos:{x:number;z:number};
  exits:Array<{ label:string; type:MazePortalType; isExit:boolean }>;
};

const makeEnemy = (id:number, x:number, z:number, kind:EnemyKind, animation:number, activated=false): EnemyState => ({
  id, x, y:0, z, health:kind==="crawler"?1:2, alive:true, kind, knocked:0,
  vx:0, vy:0, vz:0, fall:0, animation, activated, bodyState:"alive", stickRot:0, targetZ:-1.72, headless:false, severedArm:false, grabTimer:0, spitCooldown:1.1+Math.random()*1.4, biteCooldown:0, biteTrigger:0, spitTrigger:0, tailWhipTrigger:0, spinTimer:0, spinCooldown:3.5, dashTimer:0, dashCooldown:1.4, dashDirX:1, dashDirZ:0, dashSpeed:0, boss:false
});


const initialPickups: PickupState[] = [
  {id:"pipe",x:-15.5,z:0.15,collected:false},
  {id:"machete",x:12.0,z:0.1,collected:false},
  {id:"shotgun",x:37.5,z:0.1,collected:false},
];

type WorldActionKey = "attack"|"grab"|"jump"|"crouch"|"pickup"|"slide"|"superJump"|"escorrao"|"headKick"|"superPunch";
type WorldControls = {
  horizontal:number; depth:number; attack:boolean; grab:boolean; jump:boolean; crouch:boolean; pickup:boolean; slide:boolean; superJump:boolean; escorrao:boolean; headKick:boolean; superPunch:boolean;
};
type TpsAimInput = { yawDelta:number; pitchDelta:number; ads:boolean; reload:boolean; lockOnToggle:boolean; lockOnCycle:boolean };
type WorldProps = Omit<Props, "graphicsQuality" | "onRickDeath" | "mouseSensitivity"> & {
  controls:React.MutableRefObject<WorldControls>;
  queuedActions:React.MutableRefObject<Partial<Record<WorldActionKey,boolean>>>;
  characterMode:"standard"|"high"|"ultra";
  zoomTargetRef:React.MutableRefObject<number>;
  tpsAimRef:React.MutableRefObject<TpsAimInput>;
  onTpsHudUpdate:(hud:TpsHudState)=>void;
  onRickVisible:()=>void;
  onStageLoading:()=>void;
  spendEnergy:(amount:number)=>boolean;
  onHeldThrowableChange:(kind:ThrowableKind|null)=>void;
  onSecretCabinetHintChange:(visible:boolean)=>void;
  onRickHit:()=>void;
  onBossHealth:(health:number,maxHealth:number)=>void;
  onBossHudVisible:(visible:boolean)=>void;
  onMazeHudUpdate:(hud:MazeHudState)=>void;
  onMazeTimeUp:()=>void;
  pendingGroundClickRef:React.MutableRefObject<{ndcX:number;ndcY:number}|null>;
  mouseSensitivity:number;
  keyBindings:KeyBindings;
};
type PipeAttackStyle = "bat" | "overhead";
type PipeCombo = { steps:PipeAttackStyle[]; elapsed:number; stepIndex:number; hit:boolean };
const PIPE_STRIKE_DURATION = 0.72;
const TPS_MAG_SIZE = 8;

const PHASE1_SLOPE_RAD = 0.075;
const PHASE1_BACKDROP_Z_OFFSET = -4.15;

function FleshyWall() {
  const lobes = useMemo(()=>Array.from({length:114},(_,i)=>({
    x:-26.2+(i%38)*0.67,
    y:0.45+Math.floor(i/38)*1.55+(Math.sin(i*1.7)*0.16),
    sx:0.38+(i%4)*0.07,
    sy:0.52+(i%3)*0.09,
    sz:0.18+(i%3)*0.035
  })),[]);
  return <group>
    <mesh position={[-14.0,2.6,-2.25]} castShadow receiveShadow><boxGeometry args={[25.6,5.2,0.65]}/><meshStandardMaterial color="#18210d" roughness={0.92}/></mesh>
    {lobes.map((p,i)=><mesh key={i} position={[p.x,p.y,-1.84]} scale={[p.sx,p.sy,p.sz]} castShadow receiveShadow>
      <sphereGeometry args={[1,20,16]}/><meshStandardMaterial color={i%5===0?"#647333":i%3===0?"#3e4d20":"#283819"} roughness={0.28} metalness={0.02}/>
    </mesh>)}
    {Array.from({length:24},(_,i)=><group key={i} position={[-25.9+i*1.04,0,-1.45]}>
      <mesh position={[0,2.2,0]} rotation={[0,0,Math.sin(i*2)*0.12]}><cylinderGeometry args={[0.038,0.06,4.1,10]}/><meshStandardMaterial color="#17240f" roughness={0.65}/></mesh>
      <mesh position={[0.18,0.3,-0.08]} scale={[0.16,0.6,0.15]}><capsuleGeometry args={[0.12,0.65,6,12]}/><meshStandardMaterial color="#71803b" roughness={0.24}/></mesh>
    </group>)}
    {Array.from({length:30},(_,i)=><mesh key={i} position={[-26.2+i*0.84,4.2-(i%4)*0.14,-1.52]} rotation={[0,0,Math.PI]}><capsuleGeometry args={[0.085,0.42+(i%4)*0.1,5,10]}/><meshStandardMaterial color="#637638" roughness={0.22}/></mesh>)}
    {Array.from({length:20},(_,i)=><mesh key={i} position={[-26.0+i*1.25,0.12,-1.42]} scale={[0.78,0.12,0.44]}><sphereGeometry args={[0.5,16,10]}/><meshStandardMaterial color="#65783a" roughness={0.2}/></mesh>)}
    {/* Urubu carniceiro pousado no topo do muro da Fase 1. */}
    <group position={[-12.8,5.18,-2.18]} rotation={[0,-0.22,0]}>
      {/* Corpo e peito escuro */}
      <mesh position={[0,0.05,0]} rotation={[0,0,-0.12]} scale={[0.62,0.42,0.34]} castShadow>
        <sphereGeometry args={[1,20,14]}/>
        <meshStandardMaterial color="#171719" roughness={0.94}/>
      </mesh>
      <mesh position={[0.12,0.28,0.015]} scale={[0.43,0.29,0.31]} castShadow>
        <sphereGeometry args={[1,18,12]}/>
        <meshStandardMaterial color="#29272a" roughness={0.98}/>
      </mesh>
      {/* Pescoço nu e cabeça avermelhada */}
      <mesh position={[0.43,0.42,0]} rotation={[0,0,-0.52]} castShadow>
        <capsuleGeometry args={[0.105,0.42,6,10]}/>
        <meshStandardMaterial color="#6e2924" roughness={0.8}/>
      </mesh>
      <mesh position={[0.62,0.66,0.015]} scale={[0.19,0.22,0.17]} castShadow>
        <sphereGeometry args={[1,16,12]}/>
        <meshStandardMaterial color="#8d3930" roughness={0.76}/>
      </mesh>
      <mesh position={[0.78,0.58,0.02]} rotation={[0,0,-0.35]} castShadow>
        <coneGeometry args={[0.095,0.28,7]}/>
        <meshStandardMaterial color="#b58a43" roughness={0.58}/>
      </mesh>
      <mesh position={[0.67,0.7,0.16]}><sphereGeometry args={[0.025,8,8]}/><meshBasicMaterial color="#e3c66d"/></mesh>
      {/* Asas dobradas com penas recortadas */}
      <mesh position={[-0.08,0.22,0.28]} rotation={[0.18,0.08,-0.08]} scale={[0.48,0.12,0.24]} castShadow>
        <sphereGeometry args={[1,16,10]}/>
        <meshStandardMaterial color="#111114" roughness={1}/>
      </mesh>
      <mesh position={[-0.08,0.2,-0.28]} rotation={[-0.18,-0.08,-0.08]} scale={[0.48,0.12,0.24]} castShadow>
        <sphereGeometry args={[1,16,10]}/>
        <meshStandardMaterial color="#111114" roughness={1}/>
      </mesh>
      {[-1,0,1].map((v)=><mesh key={v} position={[-0.35+v*0.12,0.13,0.31]} rotation={[0.12,0,-0.3+v*0.13]} scale={[0.13,0.055,0.2]}><capsuleGeometry args={[0.09,0.42,4,8]}/><meshStandardMaterial color="#252329" roughness={1}/></mesh>)}
      {/* Pernas agarradas à borda */}
      {[-0.2,0.18].map((x)=><group key={x} position={[x,-0.28,0.04]}>
        <mesh position={[0,-0.12,0]}><cylinderGeometry args={[0.035,0.025,0.28,7]}/><meshStandardMaterial color="#8b5c36"/></mesh>
        {[-1,0,1].map((z)=><mesh key={z} position={[0.045,-0.25,z*0.07]} rotation={[0,0,-0.5]}><coneGeometry args={[0.035,0.18,6]}/><meshStandardMaterial color="#a47a45"/></mesh>)}
      </group>)}
    </group>
    {/* Planta retorcida e ressequida crescendo por cima da muralha. */}
    <group position={[-8.2,5.05,-1.62]}>
      <mesh position={[0,0.68,0]} rotation={[0,0,-0.16]}><cylinderGeometry args={[0.035,0.09,1.45,7]}/><meshStandardMaterial color="#30251a" roughness={1}/></mesh>
      <mesh position={[-0.24,1.25,0.02]} rotation={[0,0,0.58]}><cylinderGeometry args={[0.025,0.045,0.92,6]}/><meshStandardMaterial color="#40301e" roughness={1}/></mesh>
      <mesh position={[0.27,1.48,-0.02]} rotation={[0,0,-0.82]}><cylinderGeometry args={[0.02,0.04,1.05,6]}/><meshStandardMaterial color="#3b2b1d" roughness={1}/></mesh>
      <mesh position={[-0.46,1.67,0.02]} rotation={[0,0,0.9]}><cylinderGeometry args={[0.012,0.03,0.62,6]}/><meshStandardMaterial color="#4a3520" roughness={1}/></mesh>
      <mesh position={[0.58,1.92,-0.03]} rotation={[0,0,-0.55]}><cylinderGeometry args={[0.012,0.025,0.68,6]}/><meshStandardMaterial color="#49341f" roughness={1}/></mesh>
      <mesh position={[-0.56,1.98,0.02]} rotation={[0,0,0.65]}><coneGeometry args={[0.12,0.42,5]}/><meshStandardMaterial color="#34351d" roughness={1}/></mesh>
      <mesh position={[0.77,2.22,-0.02]} rotation={[0,0,-0.8]}><coneGeometry args={[0.11,0.38,5]}/><meshStandardMaterial color="#3b3a20" roughness={1}/></mesh>
      <mesh position={[0.04,2.05,0.02]} rotation={[0,0,0.35]}><coneGeometry args={[0.1,0.34,5]}/><meshStandardMaterial color="#34351d" roughness={1}/></mesh>
      {[-0.34,0.34].map((x)=><mesh key={x} position={[x,0.14,0.02]} rotation={[0,0,x*1.8]}><capsuleGeometry args={[0.045,0.72,5,7]}/><meshStandardMaterial color="#4a3b23" roughness={1}/></mesh>)}
    </group>
    {/* Único monstro grudado no início do muro da Fase 1: crawler sem uma perna e com cabeça quebrada */}
    <group position={[-22.0,1.38,-1.52]} rotation={[0.08,0.06,-0.26]} scale={[1.08,1.02,0.42]}>
      <MonsterProceduralCharacter kind="crawler" missingLeg brokenHead pinned moving={false} attackPulse={0}/>
      <mesh position={[0,0.65,-0.18]}><circleGeometry args={[0.92,18]}/><meshStandardMaterial color="#4a0911" roughness={0.32}/></mesh>
      <mesh position={[-0.22,0.68,0.14]} rotation={[0,0,0.42]} scale={[0.14,0.42,0.18]}><capsuleGeometry args={[0.16,0.45,5,8]}/><meshStandardMaterial color="#3e4d20" roughness={0.28}/></mesh>
      <mesh position={[0.24,0.52,0.14]} rotation={[0,0,-0.48]} scale={[0.13,0.38,0.18]}><capsuleGeometry args={[0.15,0.42,5,8]}/><meshStandardMaterial color="#283819" roughness={0.3}/></mesh>
    </group>
    <mesh position={[-22.0,0.024,-1.35]} rotation={[-Math.PI/2,0,0]}>
      <circleGeometry args={[0.68,16]}/>
      <meshStandardMaterial color="#4e060e" roughness={0.24}/>
    </mesh>
  </group>;
}


function UltraDeathSlime({x,z,y}:{x:number;z:number;y:number}) {
  const root=useRef<THREE.Group>(null);
  const elapsed=useRef(0);
  const material=useMemo(()=>new THREE.MeshPhysicalMaterial({
    color:"#67d51c",emissive:"#1f6b08",emissiveIntensity:0.16,
    roughness:0.14,metalness:0.02,clearcoat:1,clearcoatRoughness:0.08,
    transparent:true,opacity:0.96,depthWrite:false
  }),[]);
  useEffect(()=>()=>material.dispose(),[material]);
  useFrame((_,rawDt)=>{
    const node=root.current;
    if(!node)return;
    elapsed.current=Math.min(1.45,elapsed.current+Math.min(rawDt,0.05));
    const p=THREE.MathUtils.clamp(elapsed.current/1.45,0,1);
    const spread=0.45+0.95*Math.sin(Math.min(1,p*1.25)*Math.PI*0.5);
    node.scale.set(spread,Math.max(0.015,1-p)*0.12,spread*0.76);
    node.position.y=y+0.018-p*0.018;
    material.opacity=0.96*(1-p);
  });
  return <group ref={root} position={[x,y+0.018,z]}>
    <mesh material={material} scale={[1.55,1,1.08]} castShadow><sphereGeometry args={[1,24,16]}/></mesh>
    <mesh material={material} position={[-0.72,0.015,0.12]} scale={[0.72,0.82,0.7]}><sphereGeometry args={[1,18,12]}/></mesh>
    <mesh material={material} position={[0.68,0.012,-0.08]} scale={[0.64,0.72,0.62]}><sphereGeometry args={[1,18,12]}/></mesh>
  </group>;
}

function ForestZone() {
  const foregroundTrees = useMemo(()=>Array.from({length:36},(_,i)=>({
    x: -1.3 + i * 1.5 + (i % 2 === 0 ? 0.14 : -0.18),
    z: -2.35 - (i % 3) * 0.72,
    h: 6.0 + (i % 4) * 0.9,
    rBottom: 0.36 + (i % 3) * 0.06,
    rTop: 0.22 + (i % 2) * 0.04,
    lean: Math.sin(i * 1.9) * 0.06,
    canopyScale: 1.5 + (i % 3) * 0.28,
  })),[]);

  const deepTrees = useMemo(()=>Array.from({length:46},(_,i)=>({
    x: -2.0 + i * 1.22,
    z: -4.8 - (i % 3) * 1.1,
    h: 7.6 + (i % 4) * 0.95,
    rBottom: 0.44 + (i % 2) * 0.08,
    canopyScale: 1.9 + (i % 3) * 0.34,
  })),[]);

  const undergrowth = useMemo(()=>Array.from({length:38},(_,i)=>({
    x: -1.5 + i * 1.44,
    z: -1.85 - (i % 2) * 0.48,
    scale: 0.55 + (i % 3) * 0.22,
  })),[]);

  return <group>
    {foregroundTrees.map((t,i)=><group key={`fg-${i}`} position={[t.x,0,t.z]} rotation={[0,0,t.lean]}>
      <mesh position={[0,t.h*0.5,0]} castShadow><cylinderGeometry args={[t.rTop,t.rBottom,t.h,9]}/><meshStandardMaterial color="#2a1912" roughness={0.98}/></mesh>
      <mesh position={[0,0.28,0]} scale={[1.4,0.45,1.2]}><cylinderGeometry args={[t.rBottom,t.rBottom*1.55,0.75,7]}/><meshStandardMaterial color="#21140e" roughness={1}/></mesh>
      {[-1,0,1].map(b=><mesh key={b} position={[b*0.72,t.h*0.72+(b===0?0.45:0),0]} rotation={[0,0,b*-0.58]}><cylinderGeometry args={[0.08,0.14,2.35,7]}/><meshStandardMaterial color="#241610" roughness={0.95}/></mesh>)}
      <mesh position={[0,t.h*0.95,0]} scale={[t.canopyScale,t.canopyScale*0.72,t.canopyScale*0.85]}><icosahedronGeometry args={[1,1]}/><meshStandardMaterial color="#182218" flatShading roughness={0.95}/></mesh>
      <mesh position={[0.65,t.h*0.85,0.2]} scale={[t.canopyScale*0.72,t.canopyScale*0.55,t.canopyScale*0.68]}><icosahedronGeometry args={[1,1]}/><meshStandardMaterial color="#131c14" flatShading roughness={0.95}/></mesh>
      <mesh position={[-0.6,t.h*0.87,-0.15]} scale={[t.canopyScale*0.68,t.canopyScale*0.52,t.canopyScale*0.65]}><icosahedronGeometry args={[1,1]}/><meshStandardMaterial color="#1b261b" flatShading roughness={0.95}/></mesh>
    </group>)}

    {deepTrees.map((t,i)=><group key={`bg-${i}`} position={[t.x,0,t.z]}>
      <mesh position={[0,t.h*0.5,0]}><cylinderGeometry args={[t.rBottom*0.65,t.rBottom,t.h,8]}/><meshStandardMaterial color="#19110d" roughness={1}/></mesh>
      <mesh position={[0,t.h*0.92,0]} scale={[t.canopyScale,t.canopyScale*0.78,t.canopyScale*0.8]}><icosahedronGeometry args={[1,1]}/><meshStandardMaterial color="#101712" flatShading roughness={1}/></mesh>
    </group>)}

    {undergrowth.map((b,i)=><mesh key={`bush-${i}`} position={[b.x,0.38,b.z]} scale={[b.scale*1.3,b.scale*0.75,b.scale*0.85]}>
      <icosahedronGeometry args={[0.7,1]}/><meshStandardMaterial color={i%2===0?"#162015":"#1d2618"} flatShading roughness={0.95}/>
    </mesh>)}
  </group>;
}

function MansionFacade() {
  const mansionX = 63;
  return <group position={[mansionX,0,0]}>
    <mesh position={[0,4.7,-3.1]} castShadow receiveShadow><boxGeometry args={[17.5,9.4,1.6]}/><meshStandardMaterial color="#3c3432" roughness={0.9}/></mesh>
    {[-8.4,8.4].map(wx=><group key={wx} position={[wx,0,-2.85]}>
      <mesh position={[0,5.2,0]} castShadow><boxGeometry args={[4.4,10.4,2.1]}/><meshStandardMaterial color="#322b29" roughness={0.92}/></mesh>
      <mesh position={[0,10.8,0]} rotation={[0,Math.PI/4,0]}><coneGeometry args={[3.5,2.4,4]}/><meshStandardMaterial color="#181316" roughness={0.85}/></mesh>
      {[2.7,6.6].map(wy=><group key={wy} position={[0,wy,1.08]}>
        <mesh><boxGeometry args={[1.65,2.45,0.16]}/><meshStandardMaterial color="#130f12"/></mesh>
        <mesh position={[0,0,0.07]}><boxGeometry args={[1.28,2.08,0.05]}/><meshStandardMaterial color="#7e2c1c" emissive="#49130a"/></mesh>
        <mesh position={[0,0,0.1]}><boxGeometry args={[0.1,2.08,0.04]}/><meshStandardMaterial color="#130f12"/></mesh>
        <mesh position={[0,0.1,0.1]}><boxGeometry args={[1.28,0.1,0.04]}/><meshStandardMaterial color="#130f12"/></mesh>
      </group>)}
    </group>)}

    <mesh position={[0,9.65,-2.95]}><boxGeometry args={[18.8,0.6,2.2]}/><meshStandardMaterial color="#1a1518"/></mesh>
    <mesh position={[0,10.9,-3.2]}><boxGeometry args={[16.2,2.0,1.9]}/><meshStandardMaterial color="#141114" roughness={0.88}/></mesh>
    {[-4.2,4.2].map(cx=><mesh key={cx} position={[cx,12.2,-3.3]}><boxGeometry args={[0.85,1.8,0.85]}/><meshStandardMaterial color="#2a2220"/></mesh>)}

    {[-4.3,-2.3,2.3,4.3].map(wx=><group key={`up-${wx}`}>
      <group position={[wx,6.8,-2.28]}>
        <mesh><boxGeometry args={[1.55,2.45,0.15]}/><meshStandardMaterial color="#130f12"/></mesh>
        <mesh position={[0,0,0.07]}><boxGeometry args={[1.2,2.08,0.05]}/><meshStandardMaterial color="#7d2b1b" emissive="#481209"/></mesh>
        <mesh position={[0,0,0.1]}><boxGeometry args={[0.09,2.08,0.04]}/><meshStandardMaterial color="#130f12"/></mesh>
        <mesh position={[0,0.1,0.1]}><boxGeometry args={[1.2,0.09,0.04]}/><meshStandardMaterial color="#130f12"/></mesh>
      </group>
      <group position={[wx,2.85,-2.28]}>
        <mesh><boxGeometry args={[1.55,2.55,0.15]}/><meshStandardMaterial color="#130f12"/></mesh>
        <mesh position={[0,0,0.07]}><boxGeometry args={[1.2,2.15,0.05]}/><meshStandardMaterial color="#87301e" emissive="#52160b"/></mesh>
        <mesh position={[0,0,0.1]}><boxGeometry args={[0.09,2.15,0.04]}/><meshStandardMaterial color="#130f12"/></mesh>
        <mesh position={[0,0.1,0.1]}><boxGeometry args={[1.2,0.09,0.04]}/><meshStandardMaterial color="#130f12"/></mesh>
      </group>
    </group>)}

    <group position={[0,7.1,-2.15]}>
      <mesh><boxGeometry args={[2.1,2.3,0.18]}/><meshStandardMaterial color="#151013"/></mesh>
      <mesh position={[0,0,0.08]}><boxGeometry args={[1.65,1.85,0.05]}/><meshStandardMaterial color="#91321c" emissive="#581509"/></mesh>
    </group>

    <mesh position={[0,0.18,-1.85]} receiveShadow><boxGeometry args={[5.8,0.36,1.65]}/><meshStandardMaterial color="#2b2524" roughness={0.95}/></mesh>
    <mesh position={[0,0.42,-2.05]} receiveShadow><boxGeometry args={[5.1,0.28,1.3]}/><meshStandardMaterial color="#342d2b" roughness={0.95}/></mesh>
    {[-2.15,-1.1,1.1,2.15].map(px=><mesh key={px} position={[px,2.95,-1.55]} castShadow><cylinderGeometry args={[0.2,0.24,4.9,12]}/><meshStandardMaterial color="#4a403d" roughness={0.85}/></mesh>)}
    <mesh position={[0,5.55,-1.85]}><boxGeometry args={[5.4,0.45,1.45]}/><meshStandardMaterial color="#221c1d"/></mesh>
    <mesh position={[0,6.3,-1.85]} rotation={[0,Math.PI/4,0]}><coneGeometry args={[3.8,1.3,4]}/><meshStandardMaterial color="#1b1619"/></mesh>

    <mesh position={[0,2.4,-2.22]}><boxGeometry args={[3.0,4.2,0.24]}/><meshStandardMaterial color="#120b0b"/></mesh>
    <mesh position={[-0.66,2.3,-2.12]}><boxGeometry args={[1.18,3.7,0.12]}/><meshStandardMaterial color="#2b1111" roughness={0.75}/></mesh>
    <mesh position={[0.66,2.3,-2.12]}><boxGeometry args={[1.18,3.7,0.12]}/><meshStandardMaterial color="#2b1111" roughness={0.75}/></mesh>
    {[-0.18,0.18].map(kx=><mesh key={kx} position={[kx,2.2,-2.03]}><sphereGeometry args={[0.08,10,8]}/><meshStandardMaterial color="#c49d56" metalness={0.75} roughness={0.3}/></mesh>)}
    {[-1.5,1.5].map(lx=><mesh key={lx} position={[lx,3.4,-2.05]}><sphereGeometry args={[0.17,12,10]}/><meshStandardMaterial color="#d96738" emissive="#8f2911"/></mesh>)}

    {[-9.8,-7.2,7.2,9.8].map(fx=><mesh key={fx} position={[fx,1.25,-1.45]}><boxGeometry args={[0.55,2.5,0.55]}/><meshStandardMaterial color="#252020" roughness={0.95}/></mesh>)}
  </group>;
}

function Exterior() {
  return <group>
    <group rotation={[PHASE1_SLOPE_RAD,0,0]}>
      <mesh position={[23,-0.3,0]} castShadow receiveShadow><boxGeometry args={[130,0.6,18]}/><meshStandardMaterial color="#29272a" roughness={0.94}/></mesh>
      <mesh position={[23,0.02,0]} rotation={[-Math.PI/2,0,0]} receiveShadow><planeGeometry args={[130,18]}/><meshStandardMaterial color="#37302d" roughness={1}/></mesh>
      <group position={[0,0,PHASE1_BACKDROP_Z_OFFSET]}>
        <FleshyWall/>
        <ForestZone/>
        <MansionFacade/>
      </group>
    </group>
    <mesh position={[-18,8.2,-12]}><sphereGeometry args={[1.35,24,18]}/><meshBasicMaterial color="#b4ae95"/></mesh>
  </group>;
}

function GardenLeaf({position,rotation,scale,color}:{position:[number,number,number];rotation:[number,number,number];scale:[number,number,number];color:string}) {
  return <group position={position} rotation={rotation}>
    <mesh scale={scale} castShadow><sphereGeometry args={[1,14,10]}/><meshStandardMaterial color={color} roughness={0.82}/></mesh>
    <mesh position={[0,scale[1]*0.12,scale[2]*0.78]} rotation={[0,0,0]} scale={[0.012,scale[1]*0.82,0.012]}>
      <cylinderGeometry args={[1,0.72,1,5]}/><meshStandardMaterial color="#a0a66a" roughness={1}/>
    </mesh>
  </group>;
}

function MansionGardenPlant({variant=0}:{variant?:number}) {
  const leafColors=["#34552c","#456b35","#58783b","#294b2d","#6a8042"];
  const leafColor=leafColors[variant%leafColors.length];
  const stemColor=variant%2?"#40552b":"#536337";
  const height=0.82+(variant%4)*0.2;
  const leaves=Array.from({length:7},(_,i)=>{
    const angle=i*2.399+(variant%3)*0.4;
    const y=0.3+(i%4)*0.17;
    const length=0.28+(i%3)*0.09;
    return {position:[Math.cos(angle)*length*0.42,y,Math.sin(angle)*length*0.42] as [number,number,number],
      rotation:[Math.cos(angle)*0.55,angle,-Math.sin(angle)*0.55] as [number,number,number],
      scale:[0.105+(i%2)*0.025,length,0.045] as [number,number,number]};
  });
  return <group>
    <mesh position={[0,height*0.48,0]} castShadow><cylinderGeometry args={[0.025,0.055,height,7]}/><meshStandardMaterial color={stemColor} roughness={1}/></mesh>
    {leaves.map((leaf,i)=><GardenLeaf key={i} {...leaf} color={i%3===0?"#6b8246":leafColor}/>)}
    {variant%4===0&&<group position={[0,height+0.05,0]}>
      {[0,1,2,3,4].map(i=><mesh key={i} position={[Math.cos(i*Math.PI*2/5)*0.105,0,Math.sin(i*Math.PI*2/5)*0.105]} rotation={[0,0,i*Math.PI*2/5]} scale={[0.09,0.17,0.055]}>
        <sphereGeometry args={[1,10,8]}/><meshStandardMaterial color={variant%2?"#b85c76":"#d2b66c"} roughness={0.72}/>
      </mesh>)}
      <mesh><sphereGeometry args={[0.075,10,8]}/><meshStandardMaterial color="#d6a64a" roughness={0.7}/></mesh>
    </group>}
    <mesh position={[0,0.07,0]} scale={[0.28,0.12,0.25]}><sphereGeometry args={[1,12,8]}/><meshStandardMaterial color="#263b22" roughness={1}/></mesh>
  </group>;
}

function GardenFern({variant=0}:{variant?:number}) {
  const fronds=Array.from({length:7},(_,i)=>({angle:i*Math.PI*2/7+(variant%3)*0.3,length:0.72+(i%3)*0.14}));
  return <group rotation={[0,(variant%5)*0.7,0]}>
    <mesh position={[0,0.34,0]}><sphereGeometry args={[0.25,12,8]}/><meshStandardMaterial color="#263c22" roughness={1}/></mesh>
    {fronds.map((frond,i)=><group key={i} rotation={[0,frond.angle,0]}>
      <mesh position={[0,frond.length*0.48,0]} rotation={[0,0,-0.28]}><cylinderGeometry args={[0.012,0.025,frond.length,6]}/><meshStandardMaterial color="#566b35" roughness={1}/></mesh>
      {Array.from({length:5},(_,j)=><GardenLeaf key={j} position={[((j%2)?1:-1)*(.11+j*.035),.18+j*.12,0]} rotation={[0,0,(j%2?-.75:.75)]} scale={[0.075,.22,0.035]} color={j%2?"#456b35":"#5c793b"}/>)}
    </group>)}
  </group>;
}

function MansionRoom({player,secretGardenOpen,brokenHallFurniture}:{player:React.RefObject<THREE.Group|null>;secretGardenOpen:boolean;brokenHallFurniture:Set<"sofa"|"chairA"|"chairB">}) {
  const wood="#302019", darkWood="#17100e", stone="#51433a", brass="#80613b";
  const frontWallGroup=useRef<THREE.Group>(null);
  const wallOpacity=useRef(1);
  useFrame(()=>{
    const playerZ=player.current?.position.z??0;
    const fade=THREE.MathUtils.smoothstep(playerZ,16.5,23.5);
    const nextOpacity=THREE.MathUtils.lerp(1,0,fade);
    if(frontWallGroup.current)frontWallGroup.current.visible=nextOpacity>0.02;
    if(Math.abs(nextOpacity-wallOpacity.current)<0.008)return;
    wallOpacity.current=nextOpacity;
    frontWallGroup.current?.traverse(child=>{
      if(!(child as THREE.Mesh).isMesh)return;
      const mesh=child as THREE.Mesh;
      mesh.renderOrder=nextOpacity<0.999?2:0;
      const materials=Array.isArray(mesh.material)?mesh.material:[mesh.material];
      materials.forEach(material=>{
        material.transparent=nextOpacity<0.999;
        material.opacity=nextOpacity;
        material.depthWrite=nextOpacity>=0.999;
        material.needsUpdate=true;
      });
    });
  });
  return <group>
    {/* Broad stone-and-wood floor: the playable room extends well beyond the camera view. */}
    <mesh rotation={[-Math.PI/2,0,0]} position={[0,-0.08,8.5]} receiveShadow>
      <planeGeometry args={[34,53]}/><meshStandardMaterial color="#302720" roughness={0.94}/>
    </mesh>
    {Array.from({length:13},(_,i)=><mesh key={"floor-seam-"+i} rotation={[-Math.PI/2,0,0]} position={[-15.5+i*2.58,0,8.5]}>
      <planeGeometry args={[0.035,52]}/><meshStandardMaterial color="#17120f" roughness={1}/>
    </mesh>)}
    {/* Four enclosing walls and a high, dark ceiling rim; the lower hall is deeper. */}
    <mesh position={[0,7.2,-18]}><boxGeometry args={[34,14.4,0.65]}/><meshStandardMaterial color="#241b19" roughness={0.96}/></mesh>
    <group ref={frontWallGroup}>
      <mesh position={[0,7.2,35]}><boxGeometry args={[34,14.4,0.65]}/><meshStandardMaterial color="#211917" roughness={0.96}/></mesh>
      {[-13,-8,-3,3,8,13].map(x=><mesh key={"front-pilaster-"+x} position={[x,6.8,34.55]}><boxGeometry args={[0.42,13.5,0.35]}/><meshStandardMaterial color="#4a3429" roughness={0.88}/></mesh>)}
    </group>
    {!secretGardenOpen
      ? <mesh position={[-17,7.2,8.5]}><boxGeometry args={[0.65,14.4,53]}/><meshStandardMaterial color="#2b201d" roughness={0.96}/></mesh>
      : <group>
          <mesh position={[-17,7.2,-3.65]}><boxGeometry args={[0.65,14.4,28.7]}/><meshStandardMaterial color="#2b201d" roughness={0.96}/></mesh>
          <mesh position={[-17,7.2,25.15]}><boxGeometry args={[0.65,14.4,19.7]}/><meshStandardMaterial color="#2b201d" roughness={0.96}/></mesh>
          <mesh position={[-17,9.4,13.0]}><boxGeometry args={[0.65,10.0,4.6]}/><meshStandardMaterial color="#2b201d" roughness={0.96}/></mesh>
        </group>}
    <mesh position={[17,7.2,8.5]}><boxGeometry args={[0.65,14.4,53]}/><meshStandardMaterial color="#2b201d" roughness={0.96}/></mesh>
    <mesh position={[0,14.2,8.5]}><boxGeometry args={[34,0.5,53]}/><meshStandardMaterial color="#120e0e" roughness={1}/></mesh>

    {/* Jagged stone-floor fractures with branching hairline cracks. */}
    <group position={[-13.2,-0.052,-11.2]} rotation={[0,0.22,0]}>
      <mesh><boxGeometry args={[2.05,0.018,0.035]}/><meshStandardMaterial color="#110d0b" roughness={1}/></mesh>
      <mesh position={[-0.62,0,0.12]} rotation={[0,-0.38,0]}><boxGeometry args={[0.92,0.019,0.028]}/><meshStandardMaterial color="#17110e" roughness={1}/></mesh>
      <mesh position={[0.22,0,-0.12]} rotation={[0,0.55,0]}><boxGeometry args={[0.82,0.019,0.026]}/><meshStandardMaterial color="#17110e" roughness={1}/></mesh>
      <mesh position={[0.82,0,0.18]} rotation={[0,-0.72,0]}><boxGeometry args={[0.66,0.019,0.025]}/><meshStandardMaterial color="#17110e" roughness={1}/></mesh>
    </group>
    <group position={[12.5,-0.051,-11.5]} rotation={[0,-0.5,0]}>
      <mesh><boxGeometry args={[2.25,0.018,0.034]}/><meshStandardMaterial color="#120d0b" roughness={1}/></mesh>
      <mesh position={[-0.55,0,0.13]} rotation={[0,0.62,0]}><boxGeometry args={[0.88,0.019,0.026]}/><meshStandardMaterial color="#19120f" roughness={1}/></mesh>
      <mesh position={[0.48,0,-0.13]} rotation={[0,-0.42,0]}><boxGeometry args={[1.02,0.019,0.028]}/><meshStandardMaterial color="#19120f" roughness={1}/></mesh>
      <mesh position={[0.98,0,0.16]} rotation={[0,0.8,0]}><boxGeometry args={[0.62,0.019,0.024]}/><meshStandardMaterial color="#19120f" roughness={1}/></mesh>
    </group>
    <group position={[-13.1,-0.052,7.2]} rotation={[0,-0.28,0]}>
      <mesh><boxGeometry args={[2.55,0.018,0.036]}/><meshStandardMaterial color="#100c0a" roughness={1}/></mesh>
      <mesh position={[-0.72,0,-0.14]} rotation={[0,0.5,0]}><boxGeometry args={[0.92,0.019,0.028]}/><meshStandardMaterial color="#19120f" roughness={1}/></mesh>
      <mesh position={[0.28,0,0.14]} rotation={[0,-0.7,0]}><boxGeometry args={[0.98,0.019,0.026]}/><meshStandardMaterial color="#19120f" roughness={1}/></mesh>
      <mesh position={[1.05,0,-0.1]} rotation={[0,0.36,0]}><boxGeometry args={[0.68,0.019,0.025]}/><meshStandardMaterial color="#19120f" roughness={1}/></mesh>
    </group>
    <group position={[12.2,-0.052,13.8]} rotation={[0,0.32,0]}>
      <mesh><boxGeometry args={[2.6,0.018,0.035]}/><meshStandardMaterial color="#100c0a" roughness={1}/></mesh>
      <mesh position={[-0.66,0,0.14]} rotation={[0,-0.58,0]}><boxGeometry args={[0.94,0.019,0.027]}/><meshStandardMaterial color="#19120f" roughness={1}/></mesh>
      <mesh position={[0.35,0,-0.13]} rotation={[0,0.68,0]}><boxGeometry args={[1.02,0.019,0.027]}/><meshStandardMaterial color="#19120f" roughness={1}/></mesh>
      <mesh position={[1.08,0,0.12]} rotation={[0,-0.35,0]}><boxGeometry args={[0.72,0.019,0.025]}/><meshStandardMaterial color="#19120f" roughness={1}/></mesh>
    </group>
    <group position={[-4.8,-0.052,18.8]} rotation={[0,-0.18,0]}>
      <mesh><boxGeometry args={[2.05,0.018,0.032]}/><meshStandardMaterial color="#100c0a" roughness={1}/></mesh>
      <mesh position={[-0.52,0,0.13]} rotation={[0,0.62,0]}><boxGeometry args={[0.82,0.019,0.026]}/><meshStandardMaterial color="#19120f" roughness={1}/></mesh>
      <mesh position={[0.58,0,-0.12]} rotation={[0,-0.55,0]}><boxGeometry args={[0.88,0.019,0.026]}/><meshStandardMaterial color="#19120f" roughness={1}/></mesh>
    </group>
    <group position={[4.6,-0.052,21.2]} rotation={[0,0.48,0]}>
      <mesh><boxGeometry args={[1.8,0.018,0.032]}/><meshStandardMaterial color="#100c0a" roughness={1}/></mesh>
      <mesh position={[-0.48,0,0.12]} rotation={[0,-0.6,0]}><boxGeometry args={[0.75,0.019,0.026]}/><meshStandardMaterial color="#19120f" roughness={1}/></mesh>
      <mesh position={[0.52,0,-0.12]} rotation={[0,0.7,0]}><boxGeometry args={[0.7,0.019,0.025]}/><meshStandardMaterial color="#19120f" roughness={1}/></mesh>
    </group>
    {/* Wall paneling, pilasters and dim gothic sconces. */}
    {[-14,-10,-6,6,10,14].map(x=><group key={"back-panel-"+x} position={[x,4.8,-17.55]}>
      <mesh><boxGeometry args={[2.65,8.4,0.18]}/><meshStandardMaterial color="#382823" roughness={0.86}/></mesh>
      <mesh position={[0,0,0.12]}><boxGeometry args={[2.28,7.9,0.06]}/><meshStandardMaterial color="#241917" roughness={0.9}/></mesh>
      <mesh position={[0,2.1,0.2]}><sphereGeometry args={[0.2,14,10]}/><meshStandardMaterial color="#a33c22" emissive="#7d210f" emissiveIntensity={0.65}/></mesh>
    </group>)}
     {[-14,14].map(x=><group key={"side-pilasters-"+x}>
      {[-13,-5,3,11].map(z=><mesh key={z} position={[x,6.6,z]}><boxGeometry args={[0.35,13,0.42]}/><meshStandardMaterial color="#49352b" roughness={0.9}/></mesh>)}
    </group>)}
    {/* Large circular, worn carpet in the center of the hall. */}
    <group position={[0,0.015,1]}>
      <mesh rotation={[-Math.PI/2,0,0]}><circleGeometry args={[4.7,64]}/><meshStandardMaterial color="#4b2020" roughness={1}/></mesh>
      <mesh rotation={[-Math.PI/2,0,0]} position={[0,0.008,0]}><ringGeometry args={[4.1,4.48,64]}/><meshStandardMaterial color="#b18a54" roughness={0.82}/></mesh>
      <mesh rotation={[-Math.PI/2,0,0]} position={[0,0.012,0]}><ringGeometry args={[2.85,2.94,64]}/><meshStandardMaterial color="#9a7446" roughness={0.9}/></mesh>
      <mesh rotation={[-Math.PI/2,0,0]} position={[0,0.016,0]}><circleGeometry args={[1.05,48]}/><meshStandardMaterial color="#2c1114" roughness={1}/></mesh>
    </group>
    {/* Monumental central staircase, upper landing and two branching galleries. */}
    {Array.from({length:13},(_,i)=><mesh key={"stair-"+i} position={[0,0.17+i*0.26,5.1-i*0.59]} castShadow receiveShadow>
      <boxGeometry args={[5.8,0.34,0.78]}/><meshStandardMaterial color={i%2?stone:"#40332b"} roughness={0.92}/>
    </mesh>)}
    {Array.from({length:13},(_,i)=><mesh key={"stair-nosing-"+i} position={[0,0.36+i*0.26,4.72-i*0.59]} castShadow>
      <boxGeometry args={[5.86,0.075,0.12]}/><meshStandardMaterial color={brass} metalness={0.28} roughness={0.62}/>
    </mesh>)}
    {/* Upper-storey deck now runs all the way to the rear wall. */}
    <mesh position={[0,3.29,-9.65]} castShadow receiveShadow>
      <boxGeometry args={[24.4,0.42,16.0]}/><meshStandardMaterial color="#49382e" roughness={0.88}/>
    </mesh>
    {/* Framed painting, antique clock, and glowing Upper Corridor Doorway (Phase 3 entry) */}
    <group position={[0,3.5,-17.52]}>
      <mesh position={[0,1.75,0]}><boxGeometry args={[3.35,3.5,0.28]}/><meshStandardMaterial color="#170f0c" roughness={0.85}/></mesh>
      <mesh position={[0,1.65,0.06]}><boxGeometry args={[2.55,3.15,0.16]}/><meshStandardMaterial color="#8f2912" emissive="#6d1c0a" emissiveIntensity={1.1}/></mesh>
      <mesh position={[-1.08,1.6,0.18]} rotation={[0,0.42,0]}><boxGeometry args={[0.92,3.1,0.12]}/><meshStandardMaterial color="#2b1612" roughness={0.8}/></mesh>
      <mesh position={[1.08,1.6,0.18]} rotation={[0,-0.42,0]}><boxGeometry args={[0.92,3.1,0.12]}/><meshStandardMaterial color="#2b1612" roughness={0.8}/></mesh>
      <mesh rotation={[-Math.PI/2,0,0]} position={[0,0.03,0.85]}><ringGeometry args={[0.55,0.72,24]}/><meshBasicMaterial color="#c95b2b"/></mesh>
    </group>
    <group position={[-4.2,6.9,-17.48]}>
      <mesh castShadow><boxGeometry args={[2.45,1.9,0.18]}/><meshStandardMaterial color="#74502f" metalness={0.18} roughness={0.55}/></mesh>
      <mesh position={[0,0,0.105]}><boxGeometry args={[2.16,1.61,0.035]}/><meshStandardMaterial color="#211512" roughness={0.95}/></mesh>
      <mesh position={[0,0,0.13]}><planeGeometry args={[2.02,1.47]}/><meshStandardMaterial color="#713b35" roughness={0.9}/></mesh>
      <mesh position={[0,-0.18,0.15]}><circleGeometry args={[0.48,32]}/><meshStandardMaterial color="#a98a5b" roughness={0.82}/></mesh>
      <mesh position={[0,-0.18,0.17]}><circleGeometry args={[0.035,12]}/><meshStandardMaterial color="#241711"/></mesh>
      <mesh position={[0.12,-0.02,0.18]} rotation={[0,0,-0.62]}><boxGeometry args={[0.035,0.32,0.025]}/><meshStandardMaterial color="#241711"/></mesh>
      <mesh position={[-0.08,-0.02,0.18]} rotation={[0,0,0.9]}><boxGeometry args={[0.03,0.25,0.025]}/><meshStandardMaterial color="#241711"/></mesh>
    </group>
    <group position={[4.35,7.0,-17.48]}>
      <mesh castShadow><boxGeometry args={[1.42,1.72,0.2]}/><meshStandardMaterial color="#4a2c1d" roughness={0.72}/></mesh>
      <mesh position={[0,0.08,0.12]}><circleGeometry args={[0.58,40]}/><meshStandardMaterial color="#d2bd8b" roughness={0.72}/></mesh>
      <mesh position={[0,0.08,0.145]}><ringGeometry args={[0.52,0.57,40]}/><meshStandardMaterial color="#8a633b" metalness={0.45}/></mesh>
      <mesh position={[0,0.08,0.16]}><circleGeometry args={[0.035,12]}/><meshStandardMaterial color="#211710"/></mesh>
      <mesh position={[0.08,0.25,0.17]} rotation={[0,0,-0.55]}><boxGeometry args={[0.035,0.32,0.025]}/><meshStandardMaterial color="#211710"/></mesh>
      <mesh position={[-0.14,0.02,0.17]} rotation={[0,0,1.1]}><boxGeometry args={[0.035,0.43,0.025]}/><meshStandardMaterial color="#211710"/></mesh>
      <mesh position={[0,-0.78,0.12]}><boxGeometry args={[0.42,0.16,0.14]}/><meshStandardMaterial color="#8a633b" metalness={0.35}/></mesh>
    </group>
    {[-1,1].map(side=><group key={"upper-wing-"+side}>
       
      <mesh position={[side*7.25,4.2,-4.22]}><boxGeometry args={[8.8,0.12,0.12]}/><meshStandardMaterial color={brass} metalness={0.32}/></mesh>
      {[-1,1].map(edge=><mesh key={edge} position={[side*7.25+edge*4.28,3.98,-3.05]}><boxGeometry args={[0.14,0.9,2.55]}/><meshStandardMaterial color={wood}/></mesh>)}
      {Array.from({length:8},(_,i)=><mesh key={"baluster-"+i} position={[side*(3.2+i*1.16),3.98,-4.22]}><boxGeometry args={[0.09,0.72,0.09]}/><meshStandardMaterial color={wood}/></mesh>)}
      <mesh position={[side*7.25,4.36,-4.22]}><boxGeometry args={[8.8,0.14,0.2]}/><meshStandardMaterial color={wood}/></mesh>
    </group>)}
    {[-2.9,2.9].map(x=><group key={"stair-rail-"+x} position={[x,0,0]}>
      <mesh position={[0,1.85,1.1]} rotation={[-0.48,0,0]}><boxGeometry args={[0.16,0.16,7.8]}/><meshStandardMaterial color={wood}/></mesh>
      {Array.from({length:9},(_,i)=><mesh key={i} position={[0,0.35+i*0.36,4.1-i*0.62]}><boxGeometry args={[0.13,0.72,0.13]}/><meshStandardMaterial color={wood}/></mesh>)}
    </group>)}
    {/* Secret-garden cabinet and concealed passage, opened with E/G when nearby. */}
    <group position={[-16.0,0,13.0]} rotation={[0,Math.PI/2,0]}>
      {!secretGardenOpen?<group>
        {/* Wide, deep freestanding wardrobe carcass: visibly thicker than a door. */}
        <mesh position={[0,1.68,0]} castShadow receiveShadow><boxGeometry args={[3.85,3.36,0.88]}/><meshStandardMaterial color="#241711" roughness={0.94}/></mesh>
        <mesh position={[0,1.68,0.47]}><boxGeometry args={[3.58,3.12,0.13]}/><meshStandardMaterial color="#49301f" roughness={0.86}/></mesh>
        {[-0.91,0.91].map(x=><group key={x}>
          <mesh position={[x,1.68,0.56]} castShadow><boxGeometry args={[1.68,2.94,0.12]}/><meshStandardMaterial color="#60412a" roughness={0.8}/></mesh>
          <mesh position={[x,1.68,0.63]}><boxGeometry args={[1.42,2.66,0.035]}/><meshStandardMaterial color="#39251a" roughness={0.84}/></mesh>
          <mesh position={[x,1.68,0.66]}><boxGeometry args={[1.25,2.48,0.025]}/><meshStandardMaterial color="#513522" roughness={0.88}/></mesh>
        </group>)}
        <mesh position={[0,1.68,0.68]}><boxGeometry args={[0.13,3.02,0.12]}/><meshStandardMaterial color="#211710"/></mesh>
        {[-1.82,1.82].map(x=><mesh key={x} position={[x,1.68,0.5]}><boxGeometry args={[0.16,3.2,0.62]}/><meshStandardMaterial color="#765334" roughness={0.8}/></mesh>)}
        <mesh position={[0,3.38,0.02]}><boxGeometry args={[4.08,0.2,1.02]}/><meshStandardMaterial color="#795737" roughness={0.78}/></mesh>
        <mesh position={[0,0.12,0.02]}><boxGeometry args={[3.98,0.24,0.98]}/><meshStandardMaterial color="#302016" roughness={0.9}/></mesh>
        {[-1.42,1.42].map(x=><mesh key={x} position={[x,1.68,0.75]}><sphereGeometry args={[0.085,12,10]}/><meshStandardMaterial color="#c09a5c" metalness={0.62} roughness={0.3}/></mesh>)}
      </group>:<group position={[0,0,-0.15]}>
        <mesh position={[-1.45,1.65,-0.25]} rotation={[0,1.25,0]} castShadow><boxGeometry args={[0.92,3.05,0.08]}/><meshStandardMaterial color="#60412a" roughness={0.8}/></mesh>
        <mesh position={[1.45,1.65,-0.25]} rotation={[0,-1.25,0]} castShadow><boxGeometry args={[0.92,3.05,0.08]}/><meshStandardMaterial color="#60412a" roughness={0.8}/></mesh>
        <mesh position={[0,0.01,-0.55]} rotation={[-Math.PI/2,0,0]}><planeGeometry args={[4.6,1.3]}/><meshStandardMaterial color="#3b362b" roughness={0.95}/></mesh>
        <mesh position={[0,0.012,-16.6]} rotation={[-Math.PI/2,0,0]} receiveShadow><planeGeometry args={[22.2,31.5]}/><meshStandardMaterial color="#34502a" roughness={0.9}/></mesh>
        <mesh position={[0,0.018,-17.2]} rotation={[-Math.PI/2,0,0]} receiveShadow><planeGeometry args={[16.5,25.5]}/><meshStandardMaterial color="#3a5730" roughness={0.92}/></mesh>
        <mesh position={[0,0.024,-13.8]} rotation={[-Math.PI/2,0,0]}><planeGeometry args={[3.4,25.2]}/><meshStandardMaterial color="#484339" roughness={0.96}/></mesh>
        <mesh position={[0,3.2,-32.3]}><boxGeometry args={[22.4,6.4,0.3]}/><meshStandardMaterial color="#17251b" roughness={1}/></mesh>
        <mesh position={[11.1,2.4,-16.6]}><boxGeometry args={[0.3,4.8,31.6]}/><meshStandardMaterial color="#1a2c1e" roughness={1}/></mesh>
        <mesh position={[-11.1,0.36,-16.6]}><boxGeometry args={[0.32,0.72,31.6]}/><meshStandardMaterial color="#233a27" roughness={0.95}/></mesh>
        <pointLight position={[0,4.2,-7.0]} color="#88d498" intensity={1.9} distance={18}/>
        <pointLight position={[-4.5,4.2,-17.5]} color="#9be0a6" intensity={1.9} distance={20}/>
        <pointLight position={[4.5,4.2,-25.5]} color="#88d498" intensity={1.9} distance={20}/>
        {Array.from({length:56},(_,i)=>{
          const lx=-9.6+(i%8)*2.74;
          const lz=-2.8-Math.floor(i/8)*4.35;
          const onPath=Math.abs(lx)<2.15&&lz>-26.5;
          return <group key={"secret-plant-"+i} position={[onPath?(lx<0?-3.1:3.1):lx,0,lz]} rotation={[0,(i*1.73)%6.28,0]} scale={0.85+(i%4)*0.14}>
            {i%4===0?<GardenFern variant={i}/>:<MansionGardenPlant variant={i}/>}
          </group>;
        })}
        {Array.from({length:28},(_,i)=>{
          const bx=-8.8+(i%7)*2.9;
          const bz=-3.4-Math.floor(i/7)*7.2;
          return <group key={"garden-flower-"+i} position={[Math.abs(bx)<2.0?(bx<0?-2.6:2.6):bx,0,bz]} scale={0.78+(i%3)*0.16}>
            <MansionGardenPlant variant={i*3}/>
          </group>;
        })}
        {Array.from({length:30},(_,i)=>{
          const rx=-9.2+(i%6)*3.65;
          const rz=-4.0-Math.floor(i/6)*5.8;
          return <mesh key={"garden-rock-"+i} position={[Math.abs(rx)<1.95?(rx<0?-2.45:2.45):rx,0.2,rz]} scale={[0.55,0.26,0.44]}><sphereGeometry args={[1,12,10]}/><meshStandardMaterial color="#4b5540"/></mesh>;
        })}
      </group>}
    </group>
    {/* Old, sagging sofa abandoned beside the carpet. */}
    {!brokenHallFurniture.has("sofa")&&<group position={[-10.2,0,1.8]} rotation={[0,0.18,0]}>
      <mesh position={[0,0.62,0]} castShadow><boxGeometry args={[3.8,0.55,1.35]}/><meshStandardMaterial color="#49302b" roughness={1}/></mesh>
      <mesh position={[0,1.25,-0.52]} rotation={[-0.08,0,0]} castShadow><boxGeometry args={[3.7,1.25,0.32]}/><meshStandardMaterial color="#382421" roughness={1}/></mesh>
      {[-1.82,1.82].map(x=><mesh key={x} position={[x,0.95,0]}><boxGeometry args={[0.38,0.95,1.45]}/><meshStandardMaterial color="#33201d" roughness={1}/></mesh>)}
      {[-1.35,0,1.28].map(x=><mesh key={x} position={[x,0.94,0.05]} rotation={[0,0,(x===0?0.12:-0.08)]}><boxGeometry args={[1.12,0.28,1.05]}/><meshStandardMaterial color={x===0?"#5a3932":"#432b27"} roughness={1}/></mesh>)}
      {[-1.45,1.45].map(x=><mesh key={x} position={[x,0.22,0.42]}><boxGeometry args={[0.16,0.42,0.16]}/><meshStandardMaterial color={darkWood}/></mesh>)}
      <mesh position={[0,1.4,-0.33]} rotation={[0,0,-0.16]}><boxGeometry args={[0.85,0.16,0.025]}/><meshStandardMaterial color="#1d1514"/></mesh>
    </group>}
    {brokenHallFurniture.has("sofa")&&Array.from({length:14},(_,i)=><mesh key={"sofa-debris-"+i} position={[-10.2+(i%5)*0.6,0.12+(i%3)*0.14,1.8+Math.floor(i/5)*0.45]} rotation={[0.1,i*0.4,0.2]}><boxGeometry args={[0.55,0.18,0.22]}/><meshStandardMaterial color={i%2?"#49302b":"#382421"}/></mesh>)}
    {/* Two overturned chairs; the second has a visibly missing fourth leg. */}
    {!brokenHallFurniture.has("chairA")&&<group position={[8.4,0.18,4.8]} rotation={[0.18,0.15,1.02]}>
      <mesh position={[0,0,0]}><boxGeometry args={[1.15,0.18,1.05]}/><meshStandardMaterial color="#503526" roughness={0.94}/></mesh>
      <mesh position={[0,0.63,-0.43]}><boxGeometry args={[1.12,1.12,0.16]}/><meshStandardMaterial color="#3b261e" roughness={0.94}/></mesh>
      {[-1,1].map(x=><mesh key={x} position={[x*0.46,-0.58,0.38]} rotation={[0,0,-0.12]}><boxGeometry args={[0.13,1.05,0.13]}/><meshStandardMaterial color="#39251b"/></mesh>)}
      {[-1,1].map(x=><mesh key={"rear-"+x} position={[x*0.46,-0.58,-0.39]}><boxGeometry args={[0.13,1.05,0.13]}/><meshStandardMaterial color="#39251b"/></mesh>)}
    </group>}
    {brokenHallFurniture.has("chairA")&&Array.from({length:8},(_,i)=><mesh key={"chairA-debris-"+i} position={[8.4+(i%4)*0.4,0.1,4.8+Math.floor(i/4)*0.45]} rotation={[0,i*0.4,0]}><boxGeometry args={[0.36,0.16,0.14]}/><meshStandardMaterial color="#503526"/></mesh>)}
    {!brokenHallFurniture.has("chairB")&&<group position={[-7.8,0.16,-7.1]} rotation={[0.12,-0.28,-0.92]}>
      <mesh position={[0,0,0]}><boxGeometry args={[1.12,0.18,1.02]}/><meshStandardMaterial color="#60402c" roughness={0.95}/></mesh>
      <mesh position={[0,0.62,-0.42]}><boxGeometry args={[1.1,1.1,0.16]}/><meshStandardMaterial color="#493021" roughness={0.95}/></mesh>
      {[-1,1].map(x=><mesh key={x} position={[x*0.44,-0.58,0.38]}><boxGeometry args={[0.13,1.0,0.13]}/><meshStandardMaterial color="#493021"/></mesh>)}
      <mesh position={[-0.44,-0.58,-0.38]}><boxGeometry args={[0.13,1.0,0.13]}/><meshStandardMaterial color="#493021"/></mesh>
      {/* Broken stump and splintered edge where the fourth leg should be. */}
      <mesh position={[0.44,-0.28,-0.38]} rotation={[0,0,0.34]}><boxGeometry args={[0.14,0.42,0.14]}/><meshStandardMaterial color="#765037"/></mesh>
    </group>}
    {brokenHallFurniture.has("chairB")&&Array.from({length:8},(_,i)=><mesh key={"chairB-debris-"+i} position={[-7.8+(i%4)*0.4,0.1,-7.1+Math.floor(i/4)*0.45]} rotation={[0,i*0.4,0]}><boxGeometry args={[0.36,0.16,0.14]}/><meshStandardMaterial color="#60402c"/></mesh>)}
    {/* Dusty side tables, toppled debris and dim wall lamps add scale to the hall. */}
    {[-13.6,13.6].map(x=><group key={"side-lamp-"+x} position={[x,4.8,-8]}>
      <mesh><boxGeometry args={[0.32,2.4,0.32]}/><meshStandardMaterial color="#211613"/></mesh>
      <mesh position={[0,1.45,0]}><sphereGeometry args={[0.3,14,10]}/><meshStandardMaterial color="#b84a25" emissive="#7b220e" emissiveIntensity={0.9}/></mesh>
    </group>)}
    {[-12,12].map(x=><group key={"debris-"+x} position={[x,0.12,8.5]} rotation={[0.1,0.3,x*0.02]}>
      <mesh><boxGeometry args={[1.2,0.22,0.65]}/><meshStandardMaterial color="#211a17"/></mesh>
      <mesh position={[0,0.22,0.08]} rotation={[0.2,0,0.4]}><boxGeometry args={[0.75,0.18,0.25]}/><meshStandardMaterial color="#554034"/></mesh>
    </group>)}
  </group>;
}

function EnemyHeadMesh({ kind }: {kind:EnemyKind}) {
  const brute=kind==="brute", crawler=kind==="crawler";
  const flesh=brute?"#75513d":kind==="spitter"?"#a05c43":"#873b36";
  return <group>
    <mesh scale={[brute?0.48:0.38,brute?0.48:0.38,0.34]} castShadow><sphereGeometry args={[1,20,16]}/><meshStandardMaterial color={flesh}/></mesh>
    <mesh position={[0,crawler?-0.15:-0.2,0.23]} scale={[0.27,0.12,0.09]}><sphereGeometry args={[1,14,10]}/><meshStandardMaterial color="#310b10"/></mesh>
    {[-1,1].map(side=><mesh key={side} position={[side*0.19,0.08,0.28]}><sphereGeometry args={[0.075,10,8]}/><meshStandardMaterial color="#ff4c28" emissive="#a41b08"/></mesh>)}
  </group>;
}


function WeaponModel({ id }: {id:WeaponId}) {
  return <group rotation={[0,0,-0.35]}>
    {id==="pipe"?<mesh rotation={[0,0,Math.PI/2]}><cylinderGeometry args={[0.055,0.055,1.35,12]}/><meshStandardMaterial color="#858987" metalness={0.78} roughness={0.28}/></mesh>:id==="machete"?<>
      <mesh position={[0.22,0,0]}><boxGeometry args={[0.88,0.075,0.055]}/><meshStandardMaterial color="#c2c4bd" metalness={0.8} roughness={0.2}/></mesh>
      <mesh position={[-0.28,0,0]}><cylinderGeometry args={[0.06,0.06,0.34,10]}/><meshStandardMaterial color="#513020"/></mesh>
    </>:<>
      <mesh rotation={[0,0,Math.PI/2]}><cylinderGeometry args={[0.045,0.045,1.05,12]}/><meshStandardMaterial color="#777c7a" metalness={0.8}/></mesh>
      <mesh position={[-0.55,-0.05,0]}><boxGeometry args={[0.45,0.14,0.14]}/><meshStandardMaterial color="#382219"/></mesh>
    </>}
  </group>;
}

function MansionEntranceArch() {
  const [model,setModel]=useState<THREE.Object3D|null>(null);
  const { gl, scene, camera } = useThree();
  const threeRef = useRef({ gl, scene, camera });
  threeRef.current = { gl, scene, camera };
  useEffect(()=>{
    let active=true;
    const url="/arco-entrada-casa-antiga.glb";
    void loadDracoGLTF(url,false).then(async (gltf)=>{
      if(!active)return;
      const clone=SkeletonUtils.clone(gltf.scene);
      clone.updateMatrixWorld(true);
      const bounds=new THREE.Box3().setFromObject(clone);
      const size=bounds.getSize(new THREE.Vector3());
      const center=bounds.getCenter(new THREE.Vector3());
      const scale=size.y>0?8.0/size.y:1;
      clone.scale.setScalar(scale);
      clone.position.set(-center.x*scale,-bounds.min.y*scale,-center.z*scale);
      clone.traverse((node)=>{if((node as THREE.Mesh).isMesh){node.castShadow=true;node.receiveShadow=true;}});
      const { gl: rGl, scene: rScene, camera: rCamera } = threeRef.current;
      await precompileGLTFShaders(clone, rGl, rCamera, rScene);
      if(!active)return;
      setModel(clone);
    }).catch((error)=>console.error("[MansionEntranceArch] Falha ao carregar arco:",error));
    return ()=>{active=false;};
  },[]);
  return model?(
    <group rotation={[PHASE1_SLOPE_RAD,0,0]}>
      <group position={[-26.0,0.02,0]} rotation={[0,Math.PI/2+0.46,0]}>
        <primitive object={model}/>
      </group>
    </group>
  ):null;
}

function World({onScore,onKill,paused,onStageChange,initialStage=1,onPhase3Clear,controls,queuedActions,characterMode,zoomTargetRef,tpsAimRef,onTpsHudUpdate,onRickVisible,onStageLoading,spendEnergy,onHeldThrowableChange,onSecretCabinetHintChange,onRickHit,onBossHealth,onBossHudVisible,onMazeHudUpdate,onMazeTimeUp,pendingGroundClickRef,keyBindings}:WorldProps) {
  const { camera, set, size, gl, scene } = useThree();
  const threeRef=useRef({gl,scene,camera});
  threeRef.current={gl,scene,camera};
  const orthoCamRef=useRef<THREE.OrthographicCamera|null>(null);
  const perspCamRef=useMemo(()=>new THREE.PerspectiveCamera(56,16/9,0.1,140),[]);
  const player=useRef<THREE.Group>(null);
  const rickBodyRef=useRef<THREE.Group>(null);
  const rickShieldRef=useRef<THREE.Group>(null);
  const rickShieldMatRef=useRef<THREE.MeshBasicMaterial>(null);
  const rickShieldRingRef=useRef<THREE.Mesh>(null);
  const rickShieldRingMatRef=useRef<THREE.MeshBasicMaterial>(null);
  const hdZoomCurrent=useRef(1);
  const enemyGroups=useRef<Record<number, THREE.Group|null>>({});
  const throwableGroups=useRef<Record<number,THREE.Group|null>>({});
  const headGroups=useRef<Record<number, THREE.Group|null>>({});
  const effectGroups=useRef<Record<number, THREE.Group|null>>({});
  const tracerGroups=useRef<Record<number, THREE.Mesh|null>>({});
  const severedHeads=useRef<SeveredHead[]>([]);
  const bloodPools=useRef<BloodPool[]>([]);
  const effects=useRef<CombatEffect[]>([]);
  const tracers=useRef<BulletTracer[]>([]);
  const spitProjectiles=useRef<SpitProjectile[]>([]);
  const spitSplashes=useRef<SpitSplash[]>([]);
  const spitGroups=useRef<Record<number,THREE.Group|null>>({});
  const splashGroups=useRef<Record<number,THREE.Group|null>>({});
  const spitHitCooldown=useRef(0);
  const rickHitCooldown=useRef(0);
  const phase5PrisonSpitTriggers=useRef<Record<string,number>>({});
  const phase5PrisonSpitState=useRef<Record<string, { cooldown: number; spittingPair: boolean; pairTimer: number; secondFired: boolean }>>({});
  const [phase5SpitVersion,setPhase5SpitVersion]=useState(0);
  const nextEffectId=useRef(1);
  const nextEnemyId=useRef(100);
  const triggeredWaves=useRef(new Set<number>());
  const triggeredCorridorWaves=useRef(new Set<number>());
  const triggeredForestWaves=useRef(new Set<number>());
  const openedCorridorDoors=useRef(new Set<number>());
  const phase3ClearedSent=useRef(false);
  const phase3SpawnDelay=useRef(2.2);
  const phase3InitialWaveSpawned=useRef(false);
  const rickVisibleSent=useRef(false);
  const rickReadyFrames=useRef(0);
  const [phase,setPhase]=useState<1|2|3|4|5|6|7|8|9|10|11>(initialStage);
  const isTpsStage=phase===3||phase===9||phase===11;
  const [mazeRoomId,setMazeRoomId]=useState<MazeRoomId>("sala-entrada");
  const mazeRoomIdRef=useRef<MazeRoomId>("sala-entrada");
  const [mazeRoomCleared,setMazeRoomCleared]=useState(false);
  const mazeRoomClearedRef=useRef(false);
  const clearedMazeRoomsRef=useRef(new Set<MazeRoomId>());
  const visitedMazeRoomsRef=useRef(new Set<MazeRoomId>(["sala-entrada"]));
  const mazeTimeRemainingRef=useRef(MAZE_TIME_LIMIT_SECONDS);
  const mazeTimeUpSentRef=useRef(false);
  const mazeTransitionCooldownRef=useRef(0);
  const lastMazeHudRef=useRef<{sec:number;room:MazeRoomId;alive:number;cleared:boolean;visitedCount:number;clearedCount:number;px:number;pz:number}|null>(null);
  const clickMoveTargetRef=useRef<{x:number;z:number}|null>(null);
  const clickMoveMarkerRef=useRef<THREE.Mesh|null>(null);
  const clickRaycaster=useMemo(()=>new THREE.Raycaster(),[]);
  const clickVec2=useMemo(()=>new THREE.Vector2(),[]);
  const clickHitVec=useMemo(()=>new THREE.Vector3(),[]);
  const clickPlane=useMemo(()=>new THREE.Plane(new THREE.Vector3(0,1,0),0),[]);
  const bossHudShownRef=useRef(initialStage===7);
  const ultraReadyRef=useRef(characterMode!=="ultra");
  const bossUltraReadyRef=useRef(characterMode!=="ultra"||initialStage!==7);
  const ultraSpawnDelayRef=useRef(characterMode==="ultra"?getUltraMonsterSpawnDelay():0);
  const [ultraMonstersReady,setUltraMonstersReady]=useState(characterMode!=="ultra"||initialStage===7);
  useEffect(()=>{
    if(characterMode!=="ultra"){
      ultraReadyRef.current=true;
      bossUltraReadyRef.current=true;
      ultraSpawnDelayRef.current=0;
      setUltraMonstersReady(true);
    }else if(phase===7){
      ultraSpawnDelayRef.current=0;
      setUltraMonstersReady(true);
    }else{
      ultraSpawnDelayRef.current=getUltraMonsterSpawnDelay();
      setUltraMonstersReady(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[characterMode]);
  const resetUltraMonsterDelay=()=>{
    if(characterMode==="ultra"){
      ultraSpawnDelayRef.current=getUltraMonsterSpawnDelay();
      setUltraMonstersReady(false);
    }else{
      ultraSpawnDelayRef.current=0;
      setUltraMonstersReady(true);
    }
  };
  const enemies=useRef<EnemyState[]>([]);
  const pickups=useRef<PickupState[]>(initialPickups.map(p=>({...p})));
  const throwableItems=useRef<ThrowableItem[]>([]);
  const droppedEnemyParts=useRef(new Set<number>());
  const heldThrowable=useRef<number|null>(null);
  const setHeldThrowableKind=onHeldThrowableChange;
  const objectAction=useRef<{kind:"pickup"|"throw";elapsed:number;itemId:number;attached:boolean;released:boolean}|null>(null);
  const motion=useRef<RickMotion>({moving:false,attackTime:0,attackStyle:null,attackProgress:0,grabTime:0,jumpHeight:0,weapon:null,slideTime:0,specialMove:null,actionProgress:0,superJumpTuck:false,crouch:false,grabStyle:null});
  const pipeCombo=useRef<PipeCombo|null>(null);
  const superPunchCombo=useRef<{elapsed:number;hitMask:number;duration:number}|null>(null);
  const pendingShotgun=useRef<{timer:number;targetId:number|null}|null>(null);
  const macheteAttackVariant=useRef<"head"|"arm">("head");
  const grabVariant=useRef<"throw"|"piledriver">("throw");
  const [initialEnemiesVisible,setInitialEnemiesVisible]=useState(false);
  const [equipped,setEquipped]=useState<WeaponId|null>(initialStage===1?"sickle":null);
  const facing=useRef(1);
  const attackDirection=useRef({x:1,z:0});
  const upperDeckAccess=useRef(false);
  const basementKeyCollected=useRef(false);
  const destroyedGraves=useRef(new Set<number>());
  const [fallenTreeMonsters,setFallenTreeMonsters]=useState<Set<number>>(()=>new Set());
  const attackCooldown=useRef(0),grabCooldown=useRef(0),slideCooldown=useRef(0),jumpVelocity=useRef(0),grounded=useRef(true);const specialJumpActive=useRef(false),specialJumpVel=useRef({x:0,z:0}),specialJumpCooldown=useRef(0),escorraoCooldown=useRef(0),escorraoVel=useRef({x:0,z:0}),slideVel=useRef({x:0,z:0}),escorraoHitIds=useRef(new Set<number>()),jumpKickHitIds=useRef(new Set<number>());
  const [,setEnemyVersion]=useState(0);
  const secretGardenOpen=useRef(false);
  const brokenHallFurniture=useRef(new Set<"sofa"|"chairA"|"chairB">());
  const [hallPropsVersion,setHallPropsVersion]=useState(0);
  const setShowSecretCabinetHint=onSecretCabinetHintChange;
  const secretCabinetHintVisible=useRef(false);
  const lastActions=useRef({attack:false,grab:false,jump:false,crouch:false,pickup:false,slide:false,superJump:false,escorrao:false,headKick:false,superPunch:false});
  const checkHallFurnitureImpact=(x:number,z:number)=>{
    if(phase!==2)return;
    const candidates:[ "sofa"|"chairA"|"chairB",number,number,number][]=[["sofa",-10.2,1.8,2.4],["chairA",8.4,4.8,1.65],["chairB",-7.8,-7.1,1.65]];
    for(const [id,cx,cz,radius] of candidates){if(!brokenHallFurniture.current.has(id)&&Math.hypot(x-cx,z-cz)<radius){brokenHallFurniture.current.add(id);setHallPropsVersion(v=>v+1);}}
  };
  const keys=useRef(new Set<string>());

  // Phase 3 Uncharted TPS + Z-Targeting Lock-On states
  const tpsYaw=useRef(0);
  const tpsPitch=useRef(-0.02);
  const tpsRecoil=useRef(0);
  const tpsAmmo=useRef(TPS_MAG_SIZE);
  const tpsReloadTimer=useRef(0);
  const hitMarkerTimer=useRef(0);
  const hitMarkerKind=useRef<"none"|"body"|"head">("none");
  const lockedTargetIdRef=useRef<number|null>(null);
  const lockReticleRef=useRef<THREE.Group|null>(null);
  const lockReticleOuterRef=useRef<THREE.Group|null>(null);
  const lockFloorRingRef=useRef<THREE.Mesh|null>(null);
  const lockTetherRef=useRef<THREE.Mesh|null>(null);
  const tpsDodgeVelRef=useRef({x:0,z:0});
  const flashlightSpotRef=useRef<THREE.SpotLight|null>(null);
  const flashlightFillRef=useRef<THREE.PointLight|null>(null);
  const flashlightTargetObj=useMemo(()=>new THREE.Object3D(),[]);
  const flashCamDirVec=useMemo(()=>new THREE.Vector3(),[]);
  const lastTpsHud=useRef<TpsHudState>({ammo:TPS_MAG_SIZE,maxAmmo:TPS_MAG_SIZE,reloading:false,ads:false,hitMarker:"none",lockedTarget:false,lockedTargetKind:null,isFiring:false});

  const getEnemyLockMetrics=(e:EnemyState)=>{
    const scaleY=e.kind==="brute"?1.28:e.kind==="crawler"?0.56:1.0;
    const rootY=0.56*scaleY;
    const y=e.y+rootY+1.08*scaleY;
    const headY=e.y+rootY+1.82*scaleY;
    return {y,headY,radius:e.kind==="brute"?0.88:e.kind==="crawler"?0.52:0.68};
  };

  const getLockedPhase3Enemy=():EnemyState|null=>{
    if(!isTpsStage||lockedTargetIdRef.current===null)return null;
    const found=enemies.current.find(e=>e.alive&&e.id===lockedTargetIdRef.current);
    return found??null;
  };

  const findBestLockTarget=(excludeId:number|null=null):EnemyState|null=>{
    if(!isTpsStage||!player.current)return null;
    if(characterMode==="ultra"&&ultraSpawnDelayRef.current>0)return null;
    const px=player.current.position.x,pz=player.current.position.z;
    const fwdX=-Math.sin(tpsYaw.current),fwdZ=-Math.cos(tpsYaw.current);
    const candidates:Array<{enemy:EnemyState;score:number}>=[];
    for(const e of enemies.current){
      if(!e.alive)continue;
      const dx=e.x-px,dz=e.z-pz;
      const dist=Math.hypot(dx,dz);
      if(dist>24)continue;
      const dot=dist>0.05?(dx*fwdX+dz*fwdZ)/dist:1;
      candidates.push({enemy:e,score:dist-dot*3.8});
    }
    candidates.sort((a,b)=>a.score-b.score);
    if(excludeId!==null){
      const alt=candidates.find(c=>c.enemy.id!==excludeId);
      if(alt)return alt.enemy;
    }
    return candidates[0]?.enemy??null;
  };

  const togglePhase3LockOn=()=>{
    if(!isTpsStage)return;
    if(lockedTargetIdRef.current!==null){
      lockedTargetIdRef.current=null;
    }else{
      const target=findBestLockTarget();
      lockedTargetIdRef.current=target?.id??null;
    }
  };

  const cyclePhase3LockOn=()=>{
    if(!isTpsStage)return;
    const next=findBestLockTarget(lockedTargetIdRef.current);
    if(next)lockedTargetIdRef.current=next.id;
  };

  useEffect(()=>{
    if((camera as THREE.OrthographicCamera).isOrthographicCamera){
      orthoCamRef.current=camera as THREE.OrthographicCamera;
    }
  },[camera]);

  const CEMETERY_SLOPE_RAD=0.075;
  const groundYAt=(z:number,targetPhase:number=phase)=>(targetPhase===1||targetPhase===6||targetPhase===7?-z*Math.tan(CEMETERY_SLOPE_RAD)+0.02/Math.cos(CEMETERY_SLOPE_RAD):0);
  const getPhase2RickFloorState=()=>{
    const px=player.current?.position.x??0;
    const pz=player.current?.position.z??0;
    const stairX=Math.abs(px);
    const onUpperGallery=upperDeckAccess.current&&pz>=-17.25&&pz<=-1.75&&stairX<=12.0;
    const onStair=upperDeckAccess.current&&!onUpperGallery&&stairX<=2.95&&pz>=-2.45&&pz<=5.55;
    return {onUpperGallery,onStair,onGround:!onUpperGallery&&!onStair};
  };
  const canPhase2InteractWithEnemy=(e:EnemyState)=>{
    if(phase!==2)return true;
    const {onUpperGallery,onStair}=getPhase2RickFloorState();
    if(onStair)return true;
    const enemyOnUpperFloor=e.y>=2.2;
    return onUpperGallery?enemyOnUpperFloor:!enemyOnUpperFloor;
  };

  const placeThrowableProps=(positions:Array<{kind:ThrowableKind;x:number;z:number}>,targetPhase:number=phase)=>{
    throwableItems.current=positions.map((p)=>({id:nextEffectId.current++,kind:p.kind,x:p.x,y:groundYAt(p.z,targetPhase)+0.32,z:p.z,vx:0,vy:0,vz:0,rotation:Math.random()*Math.PI,held:false,thrown:false,age:0}));
    heldThrowable.current=null;setHeldThrowableKind(null);objectAction.current=null;motion.current.actionProgress=0;droppedEnemyParts.current.clear();
  };

  const enterPhase2=(resetCameraImmediate=false)=>{
    if(!player.current)return;
    rickVisibleSent.current=false;
    rickReadyFrames.current=0;
    resetUltraMonsterDelay();
    onStageLoading();
    setPhase(2);onStageChange(2);
    secretGardenOpen.current=false;
    brokenHallFurniture.current.clear();
    secretCabinetHintVisible.current=false;
    setShowSecretCabinetHint(false);
    setHallPropsVersion(v=>v+1);
    player.current.position.set(0,0,9);
    player.current.rotation.set(0,0,0);
    player.current.visible=true;
    attackDirection.current={x:0,z:-1};
    upperDeckAccess.current=false;
    pendingShotgun.current=null;
    pipeCombo.current=null;
    spitHitCooldown.current=0;
    rickHitCooldown.current=0;
    jumpVelocity.current=0;
    grounded.current=true;
    specialJumpActive.current=false;
    bossHudShownRef.current=false;onBossHudVisible(false);
    specialJumpVel.current={x:0,z:0};
    escorraoVel.current={x:0,z:0};
    slideVel.current={x:0,z:0};
    escorraoHitIds.current.clear();
    jumpKickHitIds.current.clear();
    motion.current.jumpHeight=0;
    motion.current.superJumpTuck=false;
    motion.current.crouch=false;
    motion.current.grabStyle=null;
    spitProjectiles.current=[];
    spitSplashes.current=[];
    effects.current=[];
    tracers.current=[];
    enemies.current=[];
    placeThrowableProps([{kind:"crate",x:-11,z:3},{kind:"stone",x:10,z:4},{kind:"bone",x:-7,z:-8},{kind:"crate",x:8,z:-11}]);
    const hallWave=[
      [-13.2,-12.8,"crawler"],[13.0,-12.2,"spitter"],[-14.0,5.0,"brute"],
      [14.0,8.0,"crawler"],[-5.5,15.0,"spitter"],[7.0,15.2,"brute"]
    ] as const;
    hallWave.forEach((spawn,idx)=>enemies.current.push(makeEnemy(nextEnemyId.current++,spawn[0],spawn[1],spawn[2],idx*1.4,true)));
    severedHeads.current=[];
    bloodPools.current=[];
    if(resetCameraImmediate&&orthoCamRef.current){
      orthoCamRef.current.position.set(0,8.4,15.8);
      orthoCamRef.current.lookAt(0,1.7,6.4);
    }
    setEnemyVersion(v=>v+1);
  };

  const enterPhase3=()=>{
    if(!player.current)return;
    rickVisibleSent.current=false;
    rickReadyFrames.current=0;
    resetUltraMonsterDelay();
    onStageLoading();
    setPhase(3);onStageChange(3);
    phase3ClearedSent.current=false;
    phase3SpawnDelay.current=0;
    phase3InitialWaveSpawned.current=false;
    if(characterMode==="ultra"&&!ultraReadyRef.current){
      ultraSpawnDelayRef.current=0.15;
      setUltraMonstersReady(false);
    }else{
      ultraSpawnDelayRef.current=0;
      setUltraMonstersReady(true);
    }
    player.current.position.set(0,0,26.0);
    player.current.rotation.set(0,0,0);
    player.current.visible=true;
    tpsYaw.current=0;
    tpsPitch.current=-0.02;
    tpsRecoil.current=0;
    tpsAmmo.current=TPS_MAG_SIZE;
    tpsReloadTimer.current=0;
    hitMarkerTimer.current=0;
    hitMarkerKind.current="none";
    lockedTargetIdRef.current=null;
    tpsDodgeVelRef.current={x:0,z:0};
    attackDirection.current={x:0,z:-1};
    upperDeckAccess.current=false;
    pendingShotgun.current=null;
    pipeCombo.current=null;
    spitHitCooldown.current=0;
    rickHitCooldown.current=0;
    jumpVelocity.current=0;
    grounded.current=true;
    specialJumpActive.current=false;
    bossHudShownRef.current=false;onBossHudVisible(false);
    specialJumpVel.current={x:0,z:0};
    escorraoVel.current={x:0,z:0};
    slideVel.current={x:0,z:0};
    escorraoHitIds.current.clear();
    jumpKickHitIds.current.clear();
    motion.current.jumpHeight=0;
    motion.current.superJumpTuck=false;
    motion.current.crouch=false;
    motion.current.grabStyle=null;
    motion.current.weapon="shotgun";
    setEquipped("shotgun");
    spitProjectiles.current=[];
    spitSplashes.current=[];
    effects.current=[];
    tracers.current=[];
    severedHeads.current=[];
    bloodPools.current=[];
    openedCorridorDoors.current.clear();
    triggeredCorridorWaves.current.clear();
    enemies.current=[];
    placeThrowableProps([{kind:"crate",x:-3.4,z:20},{kind:"stone",x:3.4,z:12},{kind:"bone",x:-3.0,z:-9},{kind:"crate",x:3.2,z:-27}]);
    if(size.width>0){
      perspCamRef.aspect=size.width/Math.max(1,size.height);
      perspCamRef.updateProjectionMatrix();
    }
    perspCamRef.position.set(0.72,1.88,29.1);
    perspCamRef.lookAt(0.35,1.45,10.0);
    setEnemyVersion(v=>v+1);
  };

  const enterPhase11=()=>{
    if(!player.current)return;
    rickVisibleSent.current=false;
    rickReadyFrames.current=0;
    resetUltraMonsterDelay();
    onStageLoading();
    setPhase(11);onStageChange(11);
    phase3ClearedSent.current=false;
    phase3SpawnDelay.current=0;
    phase3InitialWaveSpawned.current=false;
    if(characterMode==="ultra"&&!ultraReadyRef.current){
      ultraSpawnDelayRef.current=0.15;
      setUltraMonstersReady(false);
    }else{
      ultraSpawnDelayRef.current=0;
      setUltraMonstersReady(true);
    }
    player.current.position.set(0,0,26.0);
    player.current.rotation.set(0,0,0);
    player.current.visible=true;
    tpsYaw.current=0;
    tpsPitch.current=-0.02;
    tpsRecoil.current=0;
    tpsAmmo.current=TPS_MAG_SIZE;
    tpsReloadTimer.current=0;
    hitMarkerTimer.current=0;
    hitMarkerKind.current="none";
    lockedTargetIdRef.current=null;
    tpsDodgeVelRef.current={x:0,z:0};
    attackDirection.current={x:0,z:-1};
    upperDeckAccess.current=false;
    pendingShotgun.current=null;
    pipeCombo.current=null;
    spitHitCooldown.current=0;
    rickHitCooldown.current=0;
    jumpVelocity.current=0;
    grounded.current=true;
    specialJumpActive.current=false;
    bossHudShownRef.current=false;onBossHudVisible(false);
    specialJumpVel.current={x:0,z:0};
    escorraoVel.current={x:0,z:0};
    slideVel.current={x:0,z:0};
    escorraoHitIds.current.clear();
    jumpKickHitIds.current.clear();
    motion.current.jumpHeight=0;
    motion.current.superJumpTuck=false;
    motion.current.crouch=false;
    motion.current.grabStyle=null;
    motion.current.weapon="shotgun";
    setEquipped("shotgun");
    spitProjectiles.current=[];
    spitSplashes.current=[];
    effects.current=[];
    tracers.current=[];
    severedHeads.current=[];
    bloodPools.current=[];
    openedCorridorDoors.current.clear();
    triggeredCorridorWaves.current.clear();
    enemies.current=[];
    placeThrowableProps([{kind:"crate",x:-3.4,z:20},{kind:"stone",x:3.4,z:12},{kind:"bone",x:-3.0,z:-9},{kind:"crate",x:3.2,z:-27}],11);
    if(size.width>0){
      perspCamRef.aspect=size.width/Math.max(1,size.height);
      perspCamRef.updateProjectionMatrix();
    }
    perspCamRef.position.set(0.72,1.88,29.1);
    perspCamRef.lookAt(0.35,1.45,10.0);
    setEnemyVersion(v=>v+1);
  };

  const enterPhase9=()=>{
    if(!player.current)return;
    rickVisibleSent.current=false;
    rickReadyFrames.current=0;
    resetUltraMonsterDelay();
    onStageLoading();
    setPhase(9);onStageChange(9);
    phase3ClearedSent.current=false;
    phase3SpawnDelay.current=0;
    phase3InitialWaveSpawned.current=false;
    if(characterMode==="ultra"&&!ultraReadyRef.current){
      ultraSpawnDelayRef.current=0.15;
      setUltraMonstersReady(false);
    }else{
      ultraSpawnDelayRef.current=0;
      setUltraMonstersReady(true);
    }
    const startX=getForestTrailCenterX(28.0);
    player.current.position.set(startX,0,28.0);
    player.current.rotation.set(0,0,0);
    player.current.visible=true;
    tpsYaw.current=0;
    tpsPitch.current=-0.02;
    tpsRecoil.current=0;
    tpsAmmo.current=TPS_MAG_SIZE;
    tpsReloadTimer.current=0;
    hitMarkerTimer.current=0;
    hitMarkerKind.current="none";
    lockedTargetIdRef.current=null;
    tpsDodgeVelRef.current={x:0,z:0};
    attackDirection.current={x:0,z:-1};
    upperDeckAccess.current=false;
    pendingShotgun.current=null;
    pipeCombo.current=null;
    spitHitCooldown.current=0;
    rickHitCooldown.current=0;
    jumpVelocity.current=0;
    grounded.current=true;
    specialJumpActive.current=false;
    bossHudShownRef.current=false;onBossHudVisible(false);
    specialJumpVel.current={x:0,z:0};
    escorraoVel.current={x:0,z:0};
    slideVel.current={x:0,z:0};
    escorraoHitIds.current.clear();
    jumpKickHitIds.current.clear();
    motion.current.jumpHeight=0;
    motion.current.superJumpTuck=false;
    motion.current.crouch=false;
    motion.current.grabStyle=null;
    motion.current.weapon="shotgun";
    setEquipped("shotgun");
    spitProjectiles.current=[];
    spitSplashes.current=[];
    effects.current=[];
    tracers.current=[];
    severedHeads.current=[];
    bloodPools.current=[];
    triggeredForestWaves.current.clear();
    enemies.current=[];
    placeThrowableProps([
      {kind:"stone",x:getForestTrailCenterX(21.0)-2.0,z:21.0},
      {kind:"bone",x:getForestTrailCenterX(9.0)+2.1,z:9.0},
      {kind:"stone",x:getForestTrailCenterX(-6.0)-2.1,z:-6.0},
      {kind:"crate",x:getForestTrailCenterX(-24.0)+2.0,z:-24.0},
      {kind:"bone",x:getForestTrailCenterX(-40.0)-1.9,z:-40.0},
    ],9);
    if(size.width>0){
      perspCamRef.aspect=size.width/Math.max(1,size.height);
      perspCamRef.updateProjectionMatrix();
    }
    perspCamRef.position.set(startX+0.72,1.88,31.1);
    perspCamRef.lookAt(getForestTrailCenterX(12.0)+0.35,1.45,12.0);
    setEnemyVersion(v=>v+1);
  };

  const enterPhase4=()=>{
    if(!player.current)return;rickVisibleSent.current=false;rickReadyFrames.current=0;resetUltraMonsterDelay();onStageLoading();setPhase(4);onStageChange(4);bossHudShownRef.current=false;onBossHudVisible(false);phase3ClearedSent.current=false;basementKeyCollected.current=false;
    player.current.position.set(0,0,17);player.current.rotation.set(0,0,0);player.current.visible=true;
    attackDirection.current={x:0,z:-1};upperDeckAccess.current=false;
    enemies.current=[];severedHeads.current=[];bloodPools.current=[];effects.current=[];tracers.current=[];
    placeThrowableProps([{kind:"stone",x:-3,z:13},{kind:"crate",x:3,z:6},{kind:"bone",x:-3,z:-3},{kind:"stone",x:3,z:-12}]);
    const wave:[number,number,EnemyKind][]=[[-4,-7,"crawler"],[4,-10,"spitter"],[-3,-15,"brute"],[0,-17,"brute"]];
    wave.forEach((p,i)=>{const enemy=makeEnemy(nextEnemyId.current++,p[0],p[1],p[2],i*1.2,true);if(i===3){enemy.boss=true;enemy.health=12;}enemies.current.push(enemy);});setEnemyVersion(v=>v+1);
  };
  const enterPhase5=()=>{
    if(!player.current)return;rickVisibleSent.current=false;rickReadyFrames.current=0;resetUltraMonsterDelay();onStageLoading();setPhase(5);onStageChange(5);bossHudShownRef.current=false;onBossHudVisible(false);
    spitHitCooldown.current=0;rickHitCooldown.current=0;slideVel.current={x:0,z:0};
    player.current.position.set(-30,0,0);player.current.rotation.set(0,-Math.PI/2,0);player.current.visible=true;
    attackDirection.current={x:1,z:0};facing.current=1;
    enemies.current=[];severedHeads.current=[];bloodPools.current=[];effects.current=[];tracers.current=[];spitProjectiles.current=[];spitSplashes.current=[];
    phase5PrisonSpitTriggers.current={};
    phase5PrisonSpitState.current={};
    placeThrowableProps([{kind:"bone",x:-23,z:0.4},{kind:"stone",x:-8,z:-0.45},{kind:"crate",x:7,z:0.45},{kind:"bone",x:27,z:-0.4},{kind:"stone",x:48,z:0.35}],5);
    const wave:[number,EnemyKind][]=[[-15,"crawler"],[-4,"brute"],[10,"spitter"],[24,"crawler"],[39,"brute"]];
    wave.forEach((p,i)=>enemies.current.push(makeEnemy(nextEnemyId.current++,p[0],i%2?2.6:-2.6,p[1],i*1.1,true)));
    camera.position.set(-30,4.6,18);camera.lookAt(-30,3.2,0);
    if(orthoCamRef.current){orthoCamRef.current.position.set(-30,4.6,18);orthoCamRef.current.lookAt(-30,3.2,0);}
    setEnemyVersion(v=>v+1);
  };
  const enterPhase8=()=>{
    if(!player.current)return;rickVisibleSent.current=false;rickReadyFrames.current=0;resetUltraMonsterDelay();onStageLoading();setPhase(8);onStageChange(8);bossHudShownRef.current=false;onBossHudVisible(false);phase3ClearedSent.current=false;
    spitHitCooldown.current=0;rickHitCooldown.current=0;slideVel.current={x:0,z:0};
    player.current.position.set(-30,0,0);player.current.rotation.set(0,-Math.PI/2,0);player.current.visible=true;
    attackDirection.current={x:1,z:0};facing.current=1;setEquipped(null);motion.current.weapon=null;
    enemies.current=[];severedHeads.current=[];bloodPools.current=[];effects.current=[];tracers.current=[];spitProjectiles.current=[];spitSplashes.current=[];
    placeThrowableProps([{kind:"stone",x:-22,z:0.5},{kind:"bone",x:-8,z:-0.5},{kind:"crate",x:9,z:0.5},{kind:"stone",x:28,z:-0.5},{kind:"bone",x:47,z:0.4}],8);
    const wave:[number,EnemyKind][]=[[-21,"crawler"],[-8,"spitter"],[6,"brute"],[20,"crawler"],[34,"spitter"]];
    wave.forEach((p,i)=>enemies.current.push(makeEnemy(nextEnemyId.current++,p[0],i%2?2.6:-2.6,p[1],i*1.15,true)));
    const labBoss=makeEnemy(nextEnemyId.current++,55.5,0,"brute",0,false);labBoss.boss=true;labBoss.health=100;labBoss.y=0;labBoss.spitCooldown=2.2;labBoss.spinTimer=0;labBoss.spinCooldown=5.0;enemies.current.push(labBoss);
    camera.position.set(-30,4.6,18);camera.lookAt(-30,3.2,0);
    if(orthoCamRef.current){orthoCamRef.current.position.set(-30,4.6,18);orthoCamRef.current.lookAt(-30,3.2,0);}
    if(characterMode==="ultra"&&!ultraReadyRef.current){
      ultraSpawnDelayRef.current=0.15;
      setUltraMonstersReady(false);
    }else{
      ultraSpawnDelayRef.current=0;
      setUltraMonstersReady(true);
    }
    onBossHealth(100,100);setEnemyVersion(v=>v+1);
  };

  const enterPhase7=()=>{
    if(!player.current)return;rickVisibleSent.current=false;rickReadyFrames.current=0;resetUltraMonsterDelay();onStageLoading();setPhase(7);onStageChange(7);bossHudShownRef.current=true;onBossHudVisible(true);phase3ClearedSent.current=false;
    bossUltraReadyRef.current=characterMode!=="ultra";
    spitHitCooldown.current=0;rickHitCooldown.current=0;
    player.current.position.set(-4.0,groundYAt(0,7),0);player.current.rotation.set(0,0,0);player.current.visible=true;
    attackDirection.current={x:1,z:0};facing.current=1;setEquipped(null);motion.current.weapon=null;
    enemies.current=[];severedHeads.current=[];bloodPools.current=[];effects.current=[];tracers.current=[];spitProjectiles.current=[];spitSplashes.current=[];
    placeThrowableProps([{kind:"stone",x:-14,z:-5.8},{kind:"bone",x:-7.5,z:6.2},{kind:"stone",x:0,z:-6.4},{kind:"stone",x:9,z:6.0},{kind:"crate",x:15,z:-5.6}],7);
    const boss=makeEnemy(nextEnemyId.current++,2.6,0,"brute",0,true);boss.boss=true;boss.health=100;boss.y=groundYAt(boss.z,7);boss.spitCooldown=2.6;boss.spinTimer=0;boss.spinCooldown=1.9;boss.dashTimer=0;boss.dashCooldown=0.45;enemies.current.push(boss);
    camera.position.set(0,9.4,11.8);camera.lookAt(0,1.6,0);
    if(orthoCamRef.current){orthoCamRef.current.position.set(0,9.4,11.8);orthoCamRef.current.lookAt(0,1.6,0);}
    ultraSpawnDelayRef.current=0;
    setUltraMonstersReady(true);
    onBossHealth(100,100);setEnemyVersion(v=>v+1);
  };

  const enterPhase6=()=>{
    if(!player.current)return;rickVisibleSent.current=false;rickReadyFrames.current=0;resetUltraMonsterDelay();onStageLoading();setPhase(6);onStageChange(6);bossHudShownRef.current=false;onBossHudVisible(false);phase3ClearedSent.current=false;destroyedGraves.current.clear();setFallenTreeMonsters(new Set());
    spitHitCooldown.current=0;rickHitCooldown.current=0;
    player.current.position.set(-30,groundYAt(0,6),0);player.current.rotation.set(0,0,0);player.current.visible=true;
    attackDirection.current={x:1,z:0};facing.current=1;
    enemies.current=[];severedHeads.current=[];bloodPools.current=[];effects.current=[];tracers.current=[];
    placeThrowableProps([{kind:"stone",x:-23,z:0.45},{kind:"bone",x:-9,z:-0.4},{kind:"stone",x:7,z:0.4},{kind:"crate",x:25,z:-0.4},{kind:"bone",x:45,z:0.45}],6);
    const wave:[number,EnemyKind][]=[[-16,"crawler"],[-5,"spitter"],[9,"brute"],[23,"crawler"],[38,"brute"],[54,"spitter"]];
    wave.forEach((p,i)=>{const enemy=makeEnemy(nextEnemyId.current++,p[0],0,p[1],i*1.3,true);enemy.y=groundYAt(enemy.z,6)-1.25;if(i===5){enemy.boss=true;enemy.health=16;}enemies.current.push(enemy);});
    camera.position.set(-30,4.6,18);camera.lookAt(-30,3.2,0);
    if(orthoCamRef.current){orthoCamRef.current.position.set(-30,4.6,18);orthoCamRef.current.lookAt(-30,3.2,0);}
    setEnemyVersion(v=>v+1);
  };

  const enterMazeRoom=(roomId:MazeRoomId,spawnX=0,spawnZ=3.8,spawnFacing={x:0,z:-1,rotY:0})=>{
    if(!player.current)return;
    const room=MAZE_ROOMS[roomId];
    visitedMazeRoomsRef.current.add(roomId);
    clickMoveTargetRef.current=null;
    pendingGroundClickRef.current=null;
    mazeRoomIdRef.current=roomId;
    setMazeRoomId(roomId);
    player.current.position.set(spawnX,0,spawnZ);
    player.current.rotation.set(0,spawnFacing.rotY,0);
    player.current.visible=true;
    attackDirection.current={x:spawnFacing.x,z:spawnFacing.z};
    facing.current=spawnFacing.x!==0?Math.sign(spawnFacing.x):1;
    pendingShotgun.current=null;
    pipeCombo.current=null;
    spitHitCooldown.current=0;
    jumpVelocity.current=0;
    grounded.current=true;
    specialJumpActive.current=false;
    specialJumpVel.current={x:0,z:0};
    escorraoVel.current={x:0,z:0};
    slideVel.current={x:0,z:0};
    escorraoHitIds.current.clear();
    jumpKickHitIds.current.clear();
    motion.current.jumpHeight=0;
    motion.current.superJumpTuck=false;
    motion.current.crouch=false;
    motion.current.grabStyle=null;
    spitProjectiles.current=[];
    spitSplashes.current=[];
    effects.current=[];
    tracers.current=[];
    severedHeads.current=[];
    bloodPools.current=[];
    placeThrowableProps(room.throwables,10);
    const alreadyCleared=clearedMazeRoomsRef.current.has(roomId);
    if(alreadyCleared){
      enemies.current=[];
      mazeRoomClearedRef.current=true;
      setMazeRoomCleared(true);
    }else{
      mazeRoomClearedRef.current=false;
      setMazeRoomCleared(false);
      enemies.current=room.enemies.map((sp,idx)=>makeEnemy(nextEnemyId.current++,sp.x,sp.z,sp.kind,idx*1.15,true));
    }
    mazeTransitionCooldownRef.current=0.65;
    if(orthoCamRef.current){
      orthoCamRef.current.position.set(spawnX*0.28,11.4,spawnZ*0.22+11.4);
      orthoCamRef.current.lookAt(spawnX*0.28,0.85,spawnZ*0.22-0.85);
    }
    setEnemyVersion(v=>v+1);
  };

  const enterPhase10=()=>{
    if(!player.current)return;
    rickVisibleSent.current=false;
    rickReadyFrames.current=0;
    resetUltraMonsterDelay();
    onStageLoading();
    setPhase(10);onStageChange(10);
    bossHudShownRef.current=false;onBossHudVisible(false);
    phase3ClearedSent.current=false;
    rickHitCooldown.current=0;
    setEquipped(null);motion.current.weapon=null;
    clearedMazeRoomsRef.current.clear();
    visitedMazeRoomsRef.current=new Set<MazeRoomId>(["sala-entrada"]);
    clickMoveTargetRef.current=null;
    pendingGroundClickRef.current=null;
    mazeTimeRemainingRef.current=MAZE_TIME_LIMIT_SECONDS;
    mazeTimeUpSentRef.current=false;
    lastMazeHudRef.current=null;
    enterMazeRoom("sala-entrada",0,3.8,{x:0,z:-1,rotY:0});
    if(characterMode==="ultra"&&!ultraReadyRef.current){
      ultraSpawnDelayRef.current=0.15;
      setUltraMonstersReady(false);
    }else{
      ultraSpawnDelayRef.current=0;
      setUltraMonstersReady(true);
    }
  };

  useEffect(()=>{
    if(characterMode==="ultra")return;
    const spawnTimer=window.setTimeout(()=>setInitialEnemiesVisible(true),2000);
    return ()=>window.clearTimeout(spawnTimer);
  },[characterMode]);

  useEffect(()=>{
    if(characterMode!=="ultra"){
      if(phase!==8)return;
      let cancelled=false;
      void loadDracoGLTF("/splatter-boss1.glb",false).then(async(gltf)=>{
        if(cancelled)return;
        const {gl:rGl,scene:rScene,camera:rCamera}=threeRef.current;
        await precompileGLTFShaders(gltf.scene,rGl,rCamera,rScene);
      }).catch(()=>{});
      return ()=>{cancelled=true;};
    }
    let cancelled=false;
    const monsterUrls=phase===7
      ? ["/splatter-boss4.glb"]
      : phase===8
      ? ["/splatter-monstro08.glb","/splatter-monstro09.glb","/splatter-monstro01.glb","/splatter-monstro12.glb","/splatter-monstro10.glb","/splatter-boss1.glb"]
      : [...ULTRA_MONSTER_MODELS];
    const safetyTimer=phase===7
      ? window.setTimeout(()=>{
          if(!cancelled){
            ultraReadyRef.current=true;
            bossUltraReadyRef.current=true;
          }
        },25000)
      : undefined;
    const loadAndCompile=async(url:string)=>{
      const gltf=await loadDracoGLTF(url,false);
      if(cancelled)return;
      const {gl:rGl,scene:rScene,camera:rCamera}=threeRef.current;
      await precompileGLTFShaders(gltf.scene,rGl,rCamera,rScene);
    };
    void (async()=>{
      if(phase===7){
        await Promise.allSettled([
          loadAndCompile("/rick-taylor-3D-2.glb"),
          loadAndCompile("/splatter-boss4.glb"),
        ]);
        return;
      }
      await loadAndCompile("/rick-taylor-3D-2.glb").catch(()=>{});
      for(const url of monsterUrls){
        if(cancelled)return;
        await loadAndCompile(url).catch(()=>{});
      }
    })();
    return ()=>{
      cancelled=true;
      if(safetyTimer!==undefined)window.clearTimeout(safetyTimer);
    };
  },[characterMode,phase]);

  useEffect(()=>{
    if(isTpsStage){
      if(camera!==perspCamRef)set({camera:perspCamRef});
    }else if(orthoCamRef.current&&camera!==orthoCamRef.current){
      set({camera:orthoCamRef.current});
    }
  },[isTpsStage,perspCamRef,camera,set]);

  useEffect(()=>{
    rickVisibleSent.current=false;
    rickReadyFrames.current=0;
    onStageLoading();
    if(initialStage===11){enterPhase11();return;}
    if(initialStage===10){enterPhase10();return;}
    if(initialStage===9){enterPhase9();return;}
    if(initialStage===8){enterPhase8();return;}
    if(initialStage===7){enterPhase7();return;}
    if(initialStage===6){enterPhase6();return;}
    if(initialStage===5){enterPhase5();return;}
    if(initialStage===4){enterPhase4();return;}
    if(initialStage===3){
      enterPhase3();
      return;
    }
    if(initialStage===2){
      enterPhase2(true);
      return;
    }
    camera.position.set(-22.8,4.6,18);
    camera.lookAt(-22.8,3.2,0);
    if(player.current){
      placeThrowableProps([{kind:"crate",x:-19,z:0.5},{kind:"stone",x:-8,z:-0.4},{kind:"bone",x:8,z:0.4},{kind:"crate",x:25,z:-0.45},{kind:"stone",x:43,z:0.5}],1);
      player.current.position.set(-22.8,groundYAt(0,1),0);
      player.current.rotation.y=-Math.PI/2;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[initialStage]);

  const targetWallZ = (x:number) => {
    if(phase===2)return -2.18; // interior back wall
    if(x < -1.5)return -1.72+PHASE1_BACKDROP_Z_OFFSET; // fleshy outer wall
    if(x < 52.5){
      // Match the nearest foreground tree trunk so the monster sticks to wood,
      // rather than stopping in front of an arbitrary invisible plane.
      const treeIndex=THREE.MathUtils.clamp(Math.round((x+1.3)/1.5),0,35);
      const treeX=-1.3+treeIndex*1.5+(treeIndex%2===0?0.14:-0.18);
      const treeZ=-2.35-(treeIndex%3)*0.72+PHASE1_BACKDROP_Z_OFFSET;
      const treeRadius=0.36+(treeIndex%3)*0.06;
      return Math.abs(x-treeX)<1.05?treeZ+treeRadius+0.05:-2.28+PHASE1_BACKDROP_Z_OFFSET;
    }
    return -2.15+PHASE1_BACKDROP_Z_OFFSET; // mansion facade
  };

  const spawnGore=(x:number,y:number,z:number,count:number,spread=4.2,skullCount=0,style:"sickle"|"pipe"|"machete"|"shotgun"|"generic"="generic")=>{
    const enhancedCount=Math.ceil(count*1.55);
    for(let i=0;i<enhancedCount;i++){
      const angle=(i/count)*Math.PI*2+Math.random()*0.4;
      const styleAngle=style==="sickle"?-Math.PI/2+(Math.random()-0.5)*1.55:style==="pipe"?(i%2===0?0:Math.PI)+(Math.random()-0.5)*0.9:style==="machete"?-Math.PI/2+(Math.random()-0.5)*2.8:style==="shotgun"?Math.random()*Math.PI*2:angle;
      const finalAngle=style==="generic"?angle:styleAngle;
      const spd=style==="sickle"?2.2+Math.random()*spread:style==="pipe"?1.1+Math.random()*spread*0.7:style==="machete"?2.8+Math.random()*spread:style==="shotgun"?3.4+Math.random()*spread*1.35:1.6+Math.random()*spread;
      effects.current.push({
        id:nextEffectId.current++,kind:"gore",x,y,z,
        vx:Math.cos(finalAngle)*spd,vy:(style==="shotgun"?2.8:style==="machete"?2.2:1.6)+Math.random()*(style==="shotgun"?6:4.4),vz:Math.sin(finalAngle)*spd*(style==="pipe"?1.05:0.65),
        size:0.65+Math.random()*1.15,age:0
      });
    }
    for(let i=0;i<skullCount;i++){
      const angle=(i/skullCount)*Math.PI*2+Math.random()*0.5;
      const spd=2.2+Math.random()*4.5;
      effects.current.push({
        id:nextEffectId.current++,kind:"skull",x,y,z,
        vx:Math.cos(angle)*spd,vy:2.4+Math.random()*4.2,vz:Math.sin(angle)*spd*0.7,
        size:0.8+Math.random()*0.6,age:0
      });
    }
    setEnemyVersion(v=>v+1);
  };

  const spawnSparks=(x:number,y:number,z:number,nx=0,nz=0)=>{
    for(let i=0;i<7;i++){
      effects.current.push({
        id:nextEffectId.current++,kind:"spark",x,y,z,
        vx:nx*2.5+(Math.random()-0.5)*3.2,vy:1.0+Math.random()*2.8,vz:nz*2.5+(Math.random()-0.5)*3.2,
        size:0.55+Math.random()*0.55,age:0
      });
    }
    setEnemyVersion(v=>v+1);
  };

  const firePhase3Shotgun=()=>{
    if(!player.current||tpsReloadTimer.current>0)return;
    if(tpsAmmo.current<=0){
      tpsReloadTimer.current=1.05;
      return;
    }
    tpsAmmo.current-=1;
    if(tpsAmmo.current<=0)tpsReloadTimer.current=1.05;

    attackCooldown.current=0.38;
    motion.current.attackTime=0.36;
    motion.current.attackStyle=null;
    motion.current.attackProgress=0;
    tpsRecoil.current=0.14;
    tpsPitch.current=THREE.MathUtils.clamp(tpsPitch.current+0.022,-0.45,0.42);

    const px=player.current.position.x, pz=player.current.position.z, py=player.current.position.y;
    const fwdX=-Math.sin(tpsYaw.current), fwdZ=-Math.cos(tpsYaw.current);
    const rightX=Math.cos(tpsYaw.current), rightZ=-Math.sin(tpsYaw.current);
    const muzzleX=px+fwdX*0.82+rightX*0.28;
    const muzzleY=py+1.34+Math.sin(tpsPitch.current)*0.4;
    const muzzleZ=pz+fwdZ*0.82+rightZ*0.28;

    const lockedTarget=getLockedPhase3Enemy();
    const rayOrigin=perspCamRef.position.clone();
    const rayDir=new THREE.Vector3();
    if(lockedTarget){
      const lockMetrics=getEnemyLockMetrics(lockedTarget);
      const aimY=tpsAimRef.current.ads||Math.hypot(lockedTarget.x-px,lockedTarget.z-pz)<4.5?lockMetrics.headY:lockMetrics.y;
      rayOrigin.set(muzzleX,muzzleY,muzzleZ);
      rayDir.set(lockedTarget.x-muzzleX,aimY-muzzleY,lockedTarget.z-muzzleZ).normalize();
    }else{
      perspCamRef.getWorldDirection(rayDir).normalize();
    }

    const rayHitSphere=(oX:number,oY:number,oZ:number,dX:number,dY:number,dZ:number,cx:number,cy:number,cz:number,radius:number)=>{
      const ocX=oX-cx, ocY=oY-cy, ocZ=oZ-cz;
      const b=ocX*dX+ocY*dY+ocZ*dZ;
      const c=ocX*ocX+ocY*ocY+ocZ*ocZ-radius*radius;
      const disc=b*b-c;
      if(disc<0)return null;
      const sqrtDisc=Math.sqrt(disc);
      const t1=-b-sqrtDisc;
      const t2=-b+sqrtDisc;
      if(t2<=0.05)return null;
      return Math.max(0.15,t1);
    };

    let wallDist=44;
    if(phase===3||phase===11){
      // Wall / floor / ceiling clip distance (corridor X ±6.46, or open bedroom interior ±9.72 in Phase 11)
      if(Math.abs(rayDir.x)>1e-4){
        const roomOrigin=phase===11?getCorridorRoomAt(rayOrigin.x,rayOrigin.z):null;
        let xBound=rayDir.x>0?6.46:-6.46;
        if(phase===11){
          if(roomOrigin){
            xBound=rayDir.x>0?(roomOrigin.side>0?9.72:6.46):(roomOrigin.side<0?-9.72:-6.46);
          }else{
            const tCorridor=((rayDir.x>0?6.46:-6.46)-rayOrigin.x)/rayDir.x;
            const zAtDoor=rayOrigin.z+rayDir.z*Math.max(0,tCorridor);
            const targetDoor=CORRIDOR_DOORS.find(d=>openedCorridorDoors.current.has(d.id)&&d.side===Math.sign(rayDir.x)&&Math.abs(zAtDoor-d.z)<=0.82);
            if(targetDoor)xBound=targetDoor.side*9.72;
          }
        }
        const tWall=(xBound-rayOrigin.x)/rayDir.x;
        if(tWall>0.35&&tWall<wallDist)wallDist=tWall;
      }
      if(Math.abs(rayDir.z)>1e-4){
        const roomOrigin=phase===11?getCorridorRoomAt(rayOrigin.x,rayOrigin.z):null;
        const zBound=roomOrigin?(rayDir.z>0?roomOrigin.z+1.88:roomOrigin.z-1.88):(rayDir.z>0?30.1:-38.9);
        const tEnd=(zBound-rayOrigin.z)/rayDir.z;
        if(tEnd>0.35&&tEnd<wallDist)wallDist=tEnd;
      }
      if(Math.abs(rayDir.y)>1e-4){
        const tPlane=((rayDir.y>0?4.55:0.04)-rayOrigin.y)/rayDir.y;
        if(tPlane>0.35&&tPlane<wallDist)wallDist=tPlane;
      }
    }else{
      if(Math.abs(rayDir.z)>1e-4){
        const tEnd=((rayDir.z>0?32.5:-52.5)-rayOrigin.z)/rayDir.z;
        if(tEnd>0.5&&tEnd<wallDist)wallDist=tEnd;
      }
      if(Math.abs(rayDir.y)>1e-4){
        const tPlane=((rayDir.y>0?9.5:0.04)-rayOrigin.y)/rayDir.y;
        if(tPlane>0.5&&tPlane<wallDist)wallDist=tPlane;
      }
    }

    let bestDist=wallDist+0.35;
    let bestEnemy:EnemyState|null=null;
    let isHeadshot=false;
    let hitPointOverride:{x:number;y:number;z:number}|null=null;

    const getMonsterHitMetrics=(e:EnemyState)=>{
      const scaleY=e.kind==="brute"?1.28:e.kind==="crawler"?0.56:1.0;
      const scaleX=e.kind==="brute"?1.32:e.kind==="crawler"?0.82:1.0;
      const rootY=0.56*scaleY;
      const headY=e.y+rootY+1.85*scaleY;
      const chestY=e.y+rootY+1.12*scaleY;
      const pelvisY=e.y+rootY+0.45*scaleY;
      return {scaleX,headY,chestY,pelvisY};
    };

    const adsBonus=tpsAimRef.current.ads?0.06:0.12;
    if(characterMode!=="ultra"||ultraSpawnDelayRef.current<=0){
    for(const e of enemies.current){
      if(!e.alive)continue;
      const distToRick=Math.hypot(e.x-px,e.z-pz);
      const closeSpread=distToRick<4.5?0.16:0;
      const {scaleX,headY,chestY,pelvisY}=getMonsterHitMetrics(e);
      const tHead=rayHitSphere(rayOrigin.x,rayOrigin.y,rayOrigin.z,rayDir.x,rayDir.y,rayDir.z,e.x,headY,e.z,0.44*scaleX+adsBonus*0.5+closeSpread*0.5);
      if(tHead!==null&&tHead<bestDist){
        bestDist=tHead;
        bestEnemy=e;
        isHeadshot=true;
      }
      const tChest=rayHitSphere(rayOrigin.x,rayOrigin.y,rayOrigin.z,rayDir.x,rayDir.y,rayDir.z,e.x,chestY,e.z,0.62*scaleX+adsBonus+closeSpread);
      if(tChest!==null&&tChest<bestDist){
        bestDist=tChest;
        bestEnemy=e;
        isHeadshot=false;
      }
      const tPelvis=rayHitSphere(rayOrigin.x,rayOrigin.y,rayOrigin.z,rayDir.x,rayDir.y,rayDir.z,e.x,pelvisY,e.z,0.56*scaleX+adsBonus+closeSpread);
      if(tPelvis!==null&&tPelvis<bestDist){
        bestDist=tPelvis;
        bestEnemy=e;
        isHeadshot=false;
      }
    }

    // Over-the-shoulder parallax & point-blank buckshot cone fallback for monsters close to Rick
    if(!bestEnemy&&(characterMode!=="ultra"||ultraSpawnDelayRef.current<=0)){
      const aimLen=Math.min(wallDist,16);
      const aimX=rayOrigin.x+rayDir.x*aimLen;
      const aimY=rayOrigin.y+rayDir.y*aimLen;
      const aimZ=rayOrigin.z+rayDir.z*aimLen;
      const muzDir=new THREE.Vector3(aimX-px,aimY-(py+1.42),aimZ-pz).normalize();
      const fwdDir=new THREE.Vector3(fwdX,Math.sin(tpsPitch.current),fwdZ).normalize();

      let bestMuzzleT=6.5;
      for(const e of enemies.current){
        if(!e.alive)continue;
        const distToRick=Math.hypot(e.x-px,e.z-pz);
        if(distToRick>6.2)continue;
        const {scaleX,headY,chestY,pelvisY}=getMonsterHitMetrics(e);
        const rBody=0.68*scaleX+adsBonus+0.18;
        for(const [cy,rad,head] of [[headY,0.48*scaleX+adsBonus,true],[chestY,rBody,false],[pelvisY,rBody*0.92,false]] as const){
          const tMuz=rayHitSphere(px,py+1.42,pz,muzDir.x,muzDir.y,muzDir.z,e.x,cy,e.z,rad);
          if(tMuz!==null&&tMuz<bestMuzzleT){
            bestMuzzleT=tMuz;
            bestEnemy=e;
            isHeadshot=head;
            hitPointOverride={x:px+muzDir.x*tMuz,y:py+1.42+muzDir.y*tMuz,z:pz+muzDir.z*tMuz};
          }
          const tFwd=rayHitSphere(px,py+1.42,pz,fwdDir.x,fwdDir.y,fwdDir.z,e.x,cy,e.z,rad);
          if(tFwd!==null&&tFwd<bestMuzzleT){
            bestMuzzleT=tFwd;
            bestEnemy=e;
            isHeadshot=head;
            hitPointOverride={x:px+fwdDir.x*tFwd,y:py+1.42+fwdDir.y*tFwd,z:pz+fwdDir.z*tFwd};
          }
        }
      }

      if(!bestEnemy){
        let closestPointBlank=4.2;
        for(const e of enemies.current){
          if(!e.alive)continue;
          const dx=e.x-px, dz=e.z-pz;
          const dist=Math.hypot(dx,dz);
          if(dist>4.2)continue;
          const dot=dist<0.25?1:(dx*fwdX+dz*fwdZ)/dist;
          const inCone=(dist<=2.35&&dot>=0.35)||(dist<=4.2&&dot>=0.78);
          if(inCone&&dist<closestPointBlank){
            closestPointBlank=dist;
            bestEnemy=e;
            isHeadshot=false;
            const {chestY}=getMonsterHitMetrics(e);
            hitPointOverride={x:e.x,y:chestY,z:e.z};
          }
        }
      }
    }
    }

    const finalDist=bestEnemy?Math.min(bestDist,wallDist+0.35):wallDist;
    const hitX=hitPointOverride?hitPointOverride.x:rayOrigin.x+rayDir.x*finalDist;
    const hitY=hitPointOverride?hitPointOverride.y:rayOrigin.y+rayDir.y*finalDist;
    const hitZ=hitPointOverride?hitPointOverride.z:rayOrigin.z+rayDir.z*finalDist;

    tracers.current.push({
      id:nextEffectId.current++,
      x0:muzzleX,y0:muzzleY,z0:muzzleZ,
      x1:hitX,y1:hitY,z1:hitZ,
      age:0
    });

    if(bestEnemy){
      const e=bestEnemy;
      const distToRick=Math.hypot(e.x-px,e.z-pz);
      const {headY}=getMonsterHitMetrics(e);
      if(e.kind==="brute"&&e.health>1){
        e.health-=1;if(e.boss)onBossHealth(e.health,100);
        e.vx=rayDir.x*3.4;
        e.vz=rayDir.z*3.4;
        e.fall=rayDir.x||rayDir.z||1;
        spawnGore(hitX,hitY,hitZ,14,4.8,0);
        hitMarkerKind.current=isHeadshot?"head":"body";
        hitMarkerTimer.current=0.2;
      }else if(isHeadshot){
        if(e.boss)onBossHealth(0,100);
        e.alive=false;
        e.headless=true;
        e.bodyState="falling";
        e.knocked=0.65;
        e.fall=rayDir.x||rayDir.z||1;
        e.vx=rayDir.x*4.2;
        e.vz=rayDir.z*4.2;
        spawnGore(e.x,headY,e.z,26,6.2,10);
        addBloodPool(e.x,e.z,1.15);
        onKill();
        onScore(150);
        hitMarkerKind.current="head";
        hitMarkerTimer.current=0.24;
      }else{
        const dmg=e.kind==="crawler"?1:distToRick<4.8?3:distToRick<8.5?2:1;
        e.health-=dmg;if(e.boss)onBossHealth(e.health,100);
        e.vx=rayDir.x*3.4;
        e.vz=rayDir.z*3.4;
        e.fall=rayDir.x||rayDir.z||1;
        spawnGore(hitX,hitY,hitZ,e.health<=0?20:11,4.6,0,"shotgun");
        hitMarkerKind.current="body";
        hitMarkerTimer.current=0.18;
        if(e.health<=0){
          if(e.boss)onBossHealth(0,100);
          e.alive=false;
          e.bodyState="falling";
          e.knocked=0.65;
          addBloodPool(e.x,e.z,1.0);
          onKill();
          onScore(100);
        }
      }
      setEnemyVersion(v=>v+1);
    }else{
      spawnSparks(hitX,hitY,hitZ,-rayDir.x,-rayDir.z);
    }
  };

  const addBloodPool=(x:number,z:number,radius=0.85)=>{
    bloodPools.current.push({id:nextEffectId.current++,x,z,radius});
    if(bloodPools.current.length>28)bloodPools.current.shift();
  };

  const kill=(enemy:EnemyState)=>{
    if(!enemy.alive)return;
    if(enemy.boss)onBossHealth(0,100);
    enemy.alive=false;
    enemy.bodyState="falling";
    enemy.grabTimer=0;
    enemy.knocked=Math.max(enemy.knocked,0.65);
    addBloodPool(enemy.x,enemy.z,0.9);
    onKill();
    onScore(100);
    setEnemyVersion(v=>v+1);
  };

  const nearest=(range:number, zRange=2.0, minDot=-0.35)=>{
    if(characterMode==="ultra"&&ultraSpawnDelayRef.current>0)return null;
    let result:EnemyState|null=null;
    let bestScore=Infinity;
    const px=player.current?.position.x??0;
    const pz=player.current?.position.z??0;
    const fx=attackDirection.current.x;
    const fz=attackDirection.current.z;
    const effectiveRange=phase===2?range+0.35:range;
    for(const e of enemies.current){
      if(!e.alive)continue;
      if(phase===1&&e.id<=14&&!initialEnemiesVisible)continue;
      if(!canPhase2InteractWithEnemy(e))continue;
      const dx=e.x-px,dz=e.z-pz;
      const d=Math.hypot(dx,dz);
      const targetReach=(phase===7||phase===8)&&e.boss?effectiveRange+0.75:effectiveRange;
      if(d>targetReach)continue;
      const forward=dx*fx+dz*fz;
      if(phase===1){
        if(Math.abs(dz)>zRange)continue;
        if(forward<minDot)continue;
        if(d<bestScore){bestScore=d;result=e;}
      }else{
        const lateral=Math.abs(dx*(-fz)+dz*fx);
        const allowCloseHug=d<=1.25&&forward>=-0.6;
        if(!allowCloseHug&&(forward<minDot||lateral>Math.max(1.35,targetReach*0.72)))continue;
        const score=d-Math.max(0,forward)*0.25;
        if(score<bestScore){bestScore=score;result=e;}
      }
    }
    return result;
  };

  const findShotgunTarget=(px:number,pz:number)=>{
    if(characterMode==="ultra"&&ultraSpawnDelayRef.current>0)return null;
    const fx=attackDirection.current.x;
    const fz=attackDirection.current.z;
    let bestTarget:EnemyState|null=null;
    let bestScore=Infinity;
    const maxRange=phase===2?12.0:9.5;
    for(const e of enemies.current){
      if(!e.alive)continue;
      if(phase===1&&e.id<=14&&!initialEnemiesVisible)continue;
      const dx=e.x-px,dz=e.z-pz;
      const forward=dx*fx+dz*fz;
      const lateral=Math.abs(dx*(-fz)+dz*fx);
      const d=Math.hypot(dx,dz);
      if(d>maxRange)continue;
      if(phase===1){
        if(Math.abs(dz)>1.85)continue;
        if(forward<-0.35)continue;
      }else{
        const coneWidth=1.35+Math.max(0,forward)*0.3;
        if(lateral>coneWidth)continue;
        if(forward<-0.55||(forward<0.05&&d>1.35))continue;
      }
      const score=d+lateral*0.55;
      if(score<bestScore){bestScore=score;bestTarget=e;}
    }
    return bestTarget;
  };

  const doPickup=(pickupOnly=false)=>{
    if(!player.current||objectAction.current||motion.current.attackTime>0||motion.current.grabTime>0||motion.current.jumpHeight>0.12||(motion.current.slideTime??0)>0||motion.current.specialMove!==null)return;
    if(heldThrowable.current!==null){
      if(pickupOnly)return;
      const item=throwableItems.current.find(v=>v.id===heldThrowable.current);if(!item)return;objectAction.current={kind:"throw",elapsed:0,itemId:item.id,attached:true,released:false};motion.current.specialMove="throw";motion.current.actionProgress=0;motion.current.moving=false;return;
    }
    const px=player.current.position.x,pz=player.current.position.z;
    const nearby=throwableItems.current.filter(v=>!v.held&&!v.thrown).sort((a,b)=>Math.hypot(a.x-px,a.z-pz)-Math.hypot(b.x-px,b.z-pz))[0];
    const throwableDist=nearby?Math.hypot(nearby.x-px,nearby.z-pz):Infinity;
    const nextWeapon=phase===1?pickups.current.filter(p=>!p.collected).sort((a,b)=>Math.hypot(a.x-px,a.z-pz)-Math.hypot(b.x-px,b.z-pz))[0]:undefined;
    const weaponDist=nextWeapon?Math.hypot(nextWeapon.x-px,nextWeapon.z-pz):Infinity;
    if(nextWeapon&&weaponDist<(pickupOnly?1.85:2.65)&&(pickupOnly||weaponDist<=throwableDist)){
      nextWeapon.collected=true;motion.current.weapon=nextWeapon.id;setEquipped(nextWeapon.id);setEnemyVersion(v=>v+1);return;
    }
    if(!pickupOnly&&nearby&&throwableDist<2.35){objectAction.current={kind:"pickup",elapsed:0,itemId:nearby.id,attached:false,released:false};motion.current.specialMove="pickup";motion.current.actionProgress=0;motion.current.moving=false;return;}
  };

  const applyPipeImpact=(style:PipeAttackStyle)=>{
    if(!player.current)return;
    const e=nearest(2.8,1.8,-0.4);
    if(!e)return;
    if(e.kind==="brute"&&e.health>1){
      e.health-=1;if(e.boss)onBossHealth(e.health,100);
      e.fall=attackDirection.current.x||attackDirection.current.z||facing.current;
      e.vx=attackDirection.current.x*3.6;
      e.vz=attackDirection.current.z*3.6;
      spawnGore(e.x,groundYAt(e.z)+1.45,e.z,14,4.5,0,"pipe");
      setEnemyVersion(v=>v+1);
      return;
    }

    e.alive=false;
    e.grabTimer=0;
    e.fall=attackDirection.current.x||attackDirection.current.z||facing.current;
    e.vx=0;e.vy=0;e.vz=0;
    if(style==="bat"){
      // Baseball-bat arc: launch the creature backward into the fleshy wall or a foreground tree.
      e.bodyState="wallFlying";
      e.targetZ=targetWallZ(e.x);
      e.vx=attackDirection.current.x*2.8;
      e.vy=5.8;
      e.vz=attackDirection.current.z*2.8-(phase===1?17.5:0);
      e.stickRot=(Math.random()-0.5)*0.5;
      spawnGore(e.x,groundYAt(e.z)+1.25,e.z,18,5.4,0,"pipe");
      addBloodPool(e.x,e.z,0.82);
    }else{
      // Overhead pipe strike: the monster is driven down into the ground.
      e.bodyState="pipeSlam";
      e.y=groundYAt(e.z)+0.38;
      spawnGore(e.x,groundYAt(e.z)+1.0,e.z,20,4.8,0,"pipe");
      addBloodPool(e.x,e.z,0.95);
    }
    onKill();
    onScore(100);
    setEnemyVersion(v=>v+1);
  };

  const breakNearbyGrave=()=>{
    if(phase!==6||!player.current)return false;
    const px=player.current.position.x,pz=player.current.position.z;
    let best=-1,bestDistance=1.8;
    for(let i=0;i<27;i++){
      if(destroyedGraves.current.has(i))continue;
      const gx=-34+i*3.45,gz=(i%3-1)*1.0;
      const distance=Math.hypot(px-gx,pz-gz);
      if(distance<bestDistance){best=i;bestDistance=distance;}
    }
    if(best<0)return false;
    destroyedGraves.current.add(best);
    const gx=-34+best*3.45,gz=(best%3-1)*1.0;
    spawnSparks(gx,0.65,gz);
    for(let piece=0;piece<4;piece++)throwableItems.current.push({id:nextEffectId.current++,kind:"stone",x:gx+(Math.random()-0.5)*0.42,y:groundYAt(gz,6)+0.55,z:gz+(Math.random()-0.5)*0.3,vx:(Math.random()-0.5)*3.2,vy:2.4+Math.random()*1.8,vz:(Math.random()-0.5)*2.2,rotation:Math.random()*Math.PI,held:false,thrown:true,age:0});
    onScore(25);setEnemyVersion(v=>v+1);
    return true;
  };

  const doJumpKick=()=>{
    if(grounded.current||specialJumpActive.current||phase===3||phase===11||attackCooldown.current>0||motion.current.specialMove==="jumpKick")return;
    attackCooldown.current=0.44;
    motion.current.attackTime=0.45;
    motion.current.attackStyle=null;
    motion.current.attackProgress=0;
    motion.current.specialMove="jumpKick";
    jumpKickHitIds.current.clear();
  };

  const doSuperPunch=()=>{if(!player.current||phase===3||phase===11||!grounded.current||superPunchCombo.current!==null||motion.current.grabTime>0||objectAction.current!==null||!spendEnergy(100))return;pipeCombo.current=null;motion.current.crouch=false;superPunchCombo.current={elapsed:0,hitMask:0,duration:2.1};motion.current.specialMove="superPunch";motion.current.superPunchStep=0;motion.current.actionProgress=0;motion.current.attackTime=2.1;motion.current.attackStyle=null;motion.current.attackProgress=0;motion.current.moving=false;attackCooldown.current=2.15;};
  const doAttack=()=>{
    if(attackCooldown.current>0)return;
    if(!grounded.current&&!specialJumpActive.current&&!isTpsStage){
      doJumpKick();
      return;
    }
    if(isTpsStage&&equipped!=="sickle"){
      firePhase3Shotgun();
      return;
    }
    const px=player.current?.position.x??0;
    if(equipped==="pipe"){
      // Every press starts exactly one randomized strike. Further strikes in the
      // selected rhythm are allowed only while the player keeps the button held.
      const patterns:PipeAttackStyle[][]=[
        ["bat","bat","overhead","overhead"],
        ["bat","overhead","overhead"],
        ["bat","bat","bat","overhead","overhead"],
        ["overhead","overhead","bat","bat"],
        ["overhead","bat","bat"],
        ["overhead","overhead","overhead","bat","bat"],
      ];
      const selected=patterns[Math.floor(Math.random()*patterns.length)];
      const steps=[...selected];
      pipeCombo.current={steps,elapsed:0,stepIndex:0,hit:false};
      attackCooldown.current=PIPE_STRIKE_DURATION+0.12;
      motion.current.attackTime=PIPE_STRIKE_DURATION;
      motion.current.attackStyle=steps[0];
      motion.current.attackProgress=0;
      return;
    }
    attackCooldown.current=equipped==="shotgun"?0.62:equipped==="machete"?0.56:0.42;
    motion.current.attackTime=equipped==="shotgun"?0.42:equipped==="machete"?0.56:0.40;
    const macheteStyle=equipped==="machete"?macheteAttackVariant.current:equipped==="sickle"?"head":null;
    if(macheteStyle)macheteAttackVariant.current=macheteStyle==="head"?"arm":"head";
    motion.current.attackStyle=macheteStyle==="head"?"macheteHead":macheteStyle==="arm"?"macheteArm":null;
    motion.current.attackProgress=0;

    if(equipped==="shotgun"){
      const pz=player.current?.position.z??0;
      const py=player.current?.position.y??0;
      const target=findShotgunTarget(px,pz);
      if(target){
        const dx=target.x-px;
        const dz=target.z-pz;
        const fx=attackDirection.current.x;
        const fz=attackDirection.current.z;
        const localFwd=Math.max(0.75,dx*fx+dz*fz);
        const localX=dx*(-fz)+dz*fx;
        const headY=target.y+(target.kind==="crawler"?1.05:1.65);
        const muzzleY=py+1.34;
        motion.current.shotgunAimPitch=THREE.MathUtils.clamp(Math.atan2(headY-muzzleY,localFwd),-0.65,0.55);
        motion.current.shotgunAimYaw=THREE.MathUtils.clamp(-Math.atan2(localX,localFwd),-0.65,0.65);
      }else{
        motion.current.shotgunAimPitch=0.18;
        motion.current.shotgunAimYaw=0;
      }
      pendingShotgun.current={timer:0.085,targetId:target?.id??null};
      return;
    }

    const lockedP3=getLockedPhase3Enemy();
    if(isTpsStage&&lockedP3&&player.current){
      const ldx=lockedP3.x-px, ldz=lockedP3.z-(player.current.position.z);
      const ldist=Math.hypot(ldx,ldz);
      if(ldist>0.01){
        attackDirection.current={x:ldx/ldist,z:ldz/ldist};
        if(ldist>1.65&&ldist<=3.1){
          const lunge=Math.min(0.65,ldist-1.35);
          if(phase===9){
            const targetPos=clampToForestTrail(px+(ldx/ldist)*lunge,player.current.position.z+(ldz/ldist)*lunge);
            if(!isBlockedByForestLog(targetPos.x,targetPos.z,motion.current.jumpHeight)){
              player.current.position.x=targetPos.x;
              player.current.position.z=targetPos.z;
            }
          }else if(phase===11){
            const lx=px+(ldx/ldist)*lunge;
            const lz=player.current.position.z+(ldz/ldist)*lunge;
            if(isPhase11Walkable(lx,lz,openedCorridorDoors.current)){
              player.current.position.x=lx;
              player.current.position.z=lz;
            }
          }else{
            const lx=THREE.MathUtils.clamp(px+(ldx/ldist)*lunge,-5.95,5.95);
            const lz=THREE.MathUtils.clamp(player.current.position.z+(ldz/ldist)*lunge,-38.2,29.1);
            if(!CORRIDOR_COVERS.some(cov=>Math.abs(lx-cov.x)<cov.halfW+0.36&&Math.abs(lz-cov.z)<cov.halfD+0.36)){
              player.current.position.x=lx;
              player.current.position.z=lz;
            }
          }
        }
      }
    }

    const e=nearest(equipped==="machete"||isTpsStage?2.45:2.05,2.0,equipped==="machete"?-0.35:-0.2);
    if(!e){if(!equipped)breakNearbyGrave();return;}

    if(equipped==="machete"||equipped==="sickle"){
      if(e.kind==="brute"&&e.health>1){
        e.health-=1;if(e.boss)onBossHealth(e.health,100);
        e.fall=attackDirection.current.x||attackDirection.current.z||facing.current;
        e.vx=attackDirection.current.x*3.2;
        e.vz=attackDirection.current.z*3.2;
        spawnGore(e.x,groundYAt(e.z)+1.45,e.z,15,4.6,0,equipped==="sickle"?"sickle":"machete");
        setEnemyVersion(v=>v+1);
        return;
      }
      if(e.boss)onBossHealth(0,100);
      if(e.boss)onBossHealth(0,100);
      e.alive=false;
      e.grabTimer=0;
      e.bodyState="macheteFalling";
      e.fall=attackDirection.current.x||attackDirection.current.z||facing.current;
      e.vx=attackDirection.current.x*1.15;
      e.vz=attackDirection.current.z*1.15;
      if(macheteStyle==="head"){
        e.headless=true;
        const headStartY=groundYAt(e.z)+(e.kind==="crawler"?1.05:1.65);
        severedHeads.current.push({
          id:nextEffectId.current++,
          kind:e.kind,
          x:e.x,
          y:headStartY,
          z:e.z,
          vx:attackDirection.current.x*1.8,
          vy:4.0,
          vz:attackDirection.current.z*1.8-(phase===1?15.5:0),
          rotZ:(Math.random()-0.5)*0.6,
          stuck:false,
          targetZ:targetWallZ(e.x),
        });
        spawnGore(e.x,headStartY,e.z,22,5.2,0,equipped==="sickle"?"sickle":"machete");
      }else{
        // The alternate cut removes the creature's right arm and sends it
        // backward in a spinning ballistic arc from the shoulder to the floor.
        e.severedArm=true;
        const sideX=-attackDirection.current.z;
        const sideZ=attackDirection.current.x;
        const armStartY=groundYAt(e.z)+(e.kind==="crawler"?0.88:1.18);
        effects.current.push({
          id:nextEffectId.current++,
          kind:"arm",
          x:e.x+0.43,
          y:armStartY,
          z:e.z+0.08,
          vx:-attackDirection.current.x*2.9+sideX*1.05,
          vy:4.35,
          vz:-attackDirection.current.z*2.9+sideZ*1.05,
          size:1,
          age:0
        });
        spawnGore(e.x+0.42,armStartY,e.z,16,4.8,0,"machete");
      }
      addBloodPool(e.x,e.z,1.05);
      onKill();
      onScore(100);
      setEnemyVersion(v=>v+1);
    }else{
      // Unarmed punch — original mechanic preserved + extra blood splatter
      const punchDmg=(phase===7||phase===8)&&e.boss?3:1;
      e.health=Math.max(0,e.health-punchDmg);if(e.boss)onBossHealth(e.health,100);
      e.vx=attackDirection.current.x*3.2;
      e.vz=attackDirection.current.z*3.2;
      e.fall=attackDirection.current.x||attackDirection.current.z||facing.current;
      spawnGore(e.x,groundYAt(e.z)+1.15,e.z,e.health<=0?16:10,4.0);
      if(e.health<=0)kill(e);
    }
  };

  const doGrab=()=>{
    if(grabCooldown.current>0||!player.current)return;
    const e=nearest(1.95,1.65,-0.25);
    if(!e)return;
    if(e.boss){
      const grabDmg=phase===7||phase===8?10:1;
      e.health=Math.max(0,e.health-grabDmg);onBossHealth(e.health,100);
      e.vx=attackDirection.current.x*1.2;e.vz=attackDirection.current.z*1.2;e.knocked=0.3;
      spawnGore(e.x,groundYAt(e.z)+1.8,e.z,8,2.8);
      if(e.health<=0){e.alive=false;e.bodyState="falling";addBloodPool(e.x,e.z,1.2);onKill();onScore(100);}
      setEnemyVersion(v=>v+1);grabCooldown.current=0.55;return;
    }
    const variant=grabVariant.current;
    grabVariant.current=variant==="throw"?"piledriver":"throw";
    const dur=variant==="piledriver"?1.65:1.35;
    grabCooldown.current=dur;
    motion.current.grabTime=dur;
    motion.current.grabStyle=variant;
    // Hold the enemy in front of Rick before throw or piledriver inversion.
    e.bodyState=variant==="piledriver"?"grabInvertLift":"grabLift";
    e.alive=false;
    e.grabTimer=0;
    e.fall=-(attackDirection.current.x||attackDirection.current.z||facing.current);
    e.vx=0;e.vy=0;e.vz=0;
    e.x=player.current.position.x+attackDirection.current.x*0.82;
    e.z=player.current.position.z+attackDirection.current.z*0.82;
    e.y=groundYAt(e.z)+0.45;
    setEnemyVersion(v=>v+1);
  };
  const doPhase3Melee=()=>{
    if(!isTpsStage||attackCooldown.current>0||!player.current)return;
    const lockedP3=getLockedPhase3Enemy();
    const px=player.current.position.x, pz=player.current.position.z;
    if(lockedP3){
      const dx=lockedP3.x-px, dz=lockedP3.z-pz, dist=Math.hypot(dx,dz);
      if(dist>0.01){
        attackDirection.current={x:dx/dist,z:dz/dist};
        if(dist>1.65&&dist<=3.15){
          const lunge=Math.min(0.75,dist-1.35);
          if(phase===9){
            const targetPos=clampToForestTrail(px+(dx/dist)*lunge,pz+(dz/dist)*lunge);
            if(!isBlockedByForestLog(targetPos.x,targetPos.z,motion.current.jumpHeight)){
              player.current.position.x=targetPos.x;
              player.current.position.z=targetPos.z;
            }
          }else if(phase===11){
            const lx=px+(dx/dist)*lunge;
            const lz=pz+(dz/dist)*lunge;
            if(isPhase11Walkable(lx,lz,openedCorridorDoors.current)){
              player.current.position.x=lx;
              player.current.position.z=lz;
            }
          }else{
            const lx=THREE.MathUtils.clamp(px+(dx/dist)*lunge,-5.95,5.95);
            const lz=THREE.MathUtils.clamp(pz+(dz/dist)*lunge,-38.2,29.1);
            if(!CORRIDOR_COVERS.some(cov=>Math.abs(lx-cov.x)<cov.halfW+0.36&&Math.abs(lz-cov.z)<cov.halfD+0.36)){
              player.current.position.x=lx;
              player.current.position.z=lz;
            }
          }
        }
      }
    }
    attackCooldown.current=0.42;
    motion.current.attackTime=0.40;
    motion.current.attackStyle=null;
    motion.current.attackProgress=0;
    const target=nearest(2.55,2.0,-0.25);
    if(!target)return;
    target.health=Math.max(0,target.health-1);
    target.vx=attackDirection.current.x*3.4;
    target.vz=attackDirection.current.z*3.4;
    target.fall=attackDirection.current.x||attackDirection.current.z||1;
    spawnGore(target.x,groundYAt(target.z)+1.15,target.z,target.health<=0?16:10,4.2);
    if(target.health<=0)kill(target);
  };
  const doJump=()=>{
    if(!grounded.current)return;
    motion.current.crouch=false;
    grounded.current=false;
    jumpKickHitIds.current.clear();
    if(isTpsStage&&player.current){
      const boundKeysSet=new Set(Object.values(keyBindings).map(normalizeKey));
      const keyH=Number(keys.current.has(keyBindings.moveRight))-Number(keys.current.has(keyBindings.moveLeft));
      const keyD=Number(keys.current.has(keyBindings.moveDown)||(!boundKeysSet.has("arrowdown")&&keys.current.has("arrowdown")))-Number(keys.current.has(keyBindings.moveUp)||(!boundKeysSet.has("arrowup")&&keys.current.has("arrowup")));
      const dx=THREE.MathUtils.clamp(controls.current.horizontal+keyH,-1,1);
      const dz=THREE.MathUtils.clamp(controls.current.depth+keyD,-1,1);
      const locked=getLockedPhase3Enemy();
      if(locked&&(Math.abs(dx)>0.15||dz>0.15)){
        const fwdX=-Math.sin(tpsYaw.current), fwdZ=-Math.cos(tpsYaw.current);
        const rightX=Math.cos(tpsYaw.current), rightZ=-Math.sin(tpsYaw.current);
        const moveBack=Math.max(0,dz);
        const evX=rightX*dx-fwdX*moveBack;
        const evZ=rightZ*dx-fwdZ*moveBack;
        const len=Math.max(0.001,Math.hypot(evX,evZ));
        tpsDodgeVelRef.current={x:(evX/len)*5.3,z:(evZ/len)*5.3};
        jumpVelocity.current=5.45;
        return;
      }
      tpsDodgeVelRef.current={x:0,z:0};
    }
    jumpVelocity.current=6.2;
  };
  const doSuperJump=()=>{if(!player.current||!grounded.current||specialJumpCooldown.current>0||isTpsStage||!spendEnergy(34))return;motion.current.crouch=false;specialJumpActive.current=true;grounded.current=false;specialJumpCooldown.current=0.8;motion.current.specialMove="superJump";motion.current.superJumpTuck=false;jumpVelocity.current=Math.sqrt(2*5.2*3.5);motion.current.jumpHeight=0;const d=attackDirection.current;specialJumpVel.current={x:d.x*1.55,z:d.z*1.55};};
  const doEscorrao=()=>{if(!player.current||escorraoCooldown.current>0||isTpsStage||!spendEnergy(67))return;escorraoCooldown.current=1.05;motion.current.specialMove="escorrao";motion.current.slideTime=0.72;escorraoHitIds.current.clear();const d=attackDirection.current;escorraoVel.current={x:d.x*8.2,z:d.z*8.2};};
  const doSlide=()=>{
    if(slideCooldown.current>0||!player.current||isTpsStage)return;
    slideCooldown.current=1.05;motion.current.slideTime=0.58;motion.current.specialMove="slide";
    const dir=attackDirection.current;
    slideVel.current={x:dir.x*6.4,z:dir.z*6.4};
  };
  const doHeadKick=()=>{
    if(!grounded.current&&!specialJumpActive.current&&!isTpsStage){
      doJumpKick();
      return;
    }
    if(attackCooldown.current>0)return;
    if(isTpsStage&&player.current){
      const locked=getLockedPhase3Enemy();
      if(locked){
        const dx=locked.x-player.current.position.x, dz=locked.z-player.current.position.z;
        const dist=Math.hypot(dx,dz);
        if(dist>0.01){
          attackDirection.current={x:dx/dist,z:dz/dist};
          if(dist>1.65&&dist<=3.1){
            const lunge=Math.min(0.7,dist-1.35);
            if(phase===9){
              const targetPos=clampToForestTrail(player.current.position.x+(dx/dist)*lunge,player.current.position.z+(dz/dist)*lunge);
              if(!isBlockedByForestLog(targetPos.x,targetPos.z,motion.current.jumpHeight)){
                player.current.position.x=targetPos.x;
                player.current.position.z=targetPos.z;
              }
            }else if(phase===11){
              const lx=player.current.position.x+(dx/dist)*lunge;
              const lz=player.current.position.z+(dz/dist)*lunge;
              if(isPhase11Walkable(lx,lz,openedCorridorDoors.current)){
                player.current.position.x=lx;
                player.current.position.z=lz;
              }
            }else{
              const lx=THREE.MathUtils.clamp(player.current.position.x+(dx/dist)*lunge,-5.95,5.95);
              const lz=THREE.MathUtils.clamp(player.current.position.z+(dz/dist)*lunge,-38.2,29.1);
              if(!CORRIDOR_COVERS.some(cov=>Math.abs(lx-cov.x)<cov.halfW+0.36&&Math.abs(lz-cov.z)<cov.halfD+0.36)){
                player.current.position.x=lx;
                player.current.position.z=lz;
              }
            }
          }
        }
      }
    }
    attackCooldown.current=0.56;
    motion.current.attackTime=0.52;
    motion.current.attackStyle=null;
    motion.current.attackProgress=0;
    motion.current.specialMove="headKick";
    const target=nearest(isTpsStage?2.55:2.15,1.65,-0.25);
    if(!target){breakNearbyGrave();return;}
    const headH=groundYAt(target.z)+(target.kind==="crawler"?1.05:target.kind==="brute"?1.95:1.65);
    if(target.boss){const kickDmg=phase===7||phase===8?3:1;target.health=Math.max(0,target.health-kickDmg);onBossHealth(target.health,100);target.vx=attackDirection.current.x*1.2;target.vz=attackDirection.current.z*1.2;target.knocked=0.22;spawnGore(target.x,groundYAt(target.z)+2.0,target.z,8,2.8);if(target.health<=0){target.alive=false;target.bodyState="falling";addBloodPool(target.x,target.z,1.2);onKill();onScore(150);}setEnemyVersion(v=>v+1);return;}
    if(target.kind==="brute"&&target.health>1){
      target.health-=1;
      target.vx=attackDirection.current.x*4.4;
      target.vz=attackDirection.current.z*4.4;
      target.fall=attackDirection.current.x||attackDirection.current.z||facing.current;
      spawnGore(target.x,headH,target.z,16,5.0);
      setEnemyVersion(v=>v+1);
      return;
    }
    if(target.boss)onBossHealth(0,100);
    target.alive=false;
    target.headless=true;
    target.bodyState="falling";
    target.fall=attackDirection.current.x||attackDirection.current.z||facing.current;
    target.vx=attackDirection.current.x*3.4;
    target.vz=attackDirection.current.z*3.4;
    target.vy=1.0;
    severedHeads.current.push({
      id:nextEffectId.current++,
      kind:target.kind,
      x:target.x,
      y:headH,
      z:target.z,
      vx:attackDirection.current.x*4.8,
      vy:5.2,
      vz:attackDirection.current.z*4.8-(phase===1?13.5:0),
      rotZ:(Math.random()-0.5)*0.8,
      stuck:false,
      targetZ:targetWallZ(target.x),
    });
    spawnGore(target.x,headH,target.z,24,5.6,10);
    addBloodPool(target.x,target.z,1.05);
    onKill();
    onScore(150);
    setEnemyVersion(v=>v+1);
  };

  useEffect(()=>{
    if(paused){
      keys.current.clear();
    }
  },[paused]);

  useEffect(()=>{
    const boundKeysSet=new Set(Object.values(keyBindings).map(normalizeKey));
    const down=(e:KeyboardEvent)=>{
      if(paused)return;
      const k=normalizeKey(e.key);
      keys.current.add(k);
      if(["arrowleft","arrowright","arrowup","arrowdown"," "].includes(k)||(k==="tab"&&isTpsStage))e.preventDefault();
      if((k===keyBindings.lockOn||(k==="tab"&&!boundKeysSet.has("tab")))&&isTpsStage&&!e.repeat)togglePhase3LockOn();
      if(k===keyBindings.cycleLock&&isTpsStage&&!e.repeat)cyclePhase3LockOn();
      if(k===keyBindings.grab){if(isTpsStage)doPhase3Melee();else doGrab();}
      if(k===keyBindings.jump||(k==="l"&&!boundKeysSet.has("l")))doJump();
      if(k===keyBindings.slide)doSlide();
      if(k===keyBindings.headKick)doHeadKick();
      if(k===keyBindings.superJump)doSuperJump();
      if(k===keyBindings.escorrao)doEscorrao();
      if((k===keyBindings.moveDown||(k==="arrowdown"&&!boundKeysSet.has("arrowdown")))&&!e.repeat&&phase===1)doPickup(true);
      if(k===keyBindings.pickup){if(phase===2&&player.current&&Math.hypot(player.current.position.x+16.0,player.current.position.z-13.0)<2.6&&!secretGardenOpen.current){secretGardenOpen.current=true;secretCabinetHintVisible.current=false;setShowSecretCabinetHint(false);setHallPropsVersion(v=>v+1);}else doPickup();}
      if(k==="g"&&!boundKeysSet.has("g"))doPickup();
      if(k===keyBindings.switchWeapon&&isTpsStage){const next=equipped==="shotgun"?"sickle":"shotgun";setEquipped(next);motion.current.weapon=next;}
      if(k===keyBindings.reload&&isTpsStage&&tpsReloadTimer.current<=0&&tpsAmmo.current<TPS_MAG_SIZE){tpsReloadTimer.current=1.05;}
    };
    const up=(e:KeyboardEvent)=>keys.current.delete(normalizeKey(e.key));
    window.addEventListener("keydown",down);window.addEventListener("keyup",up);return()=>{window.removeEventListener("keydown",down);window.removeEventListener("keyup",up);};
  });

  useFrame((_,rawDt)=>{
    const dt=Math.min(rawDt,0.05);
    const nearSecretCabinet=phase===2&&!secretGardenOpen.current&&!!player.current&&Math.hypot(player.current.position.x+16.0,player.current.position.z-13.0)<3.2;
    if(secretCabinetHintVisible.current!==nearSecretCabinet){secretCabinetHintVisible.current=nearSecretCabinet;setShowSecretCabinetHint(nearSecretCabinet);}
    // Na Fase 07 Ultra, aguarda tanto Rick 3D quanto o chefe (splatter-boss4.glb) ficarem prontos antes de liberar a cena.
    const stage7AssetsReady=phase!==7||characterMode!=="ultra"||(ultraReadyRef.current&&bossUltraReadyRef.current);
    if(!rickVisibleSent.current&&player.current&&stage7AssetsReady){
      rickReadyFrames.current+=1;
      if(rickReadyFrames.current>=3){
        rickVisibleSent.current=true;
        onRickVisible();
      }
    }
    if(paused||!player.current||(phase===7&&!rickVisibleSent.current)){
      if(rickBodyRef.current)rickBodyRef.current.visible=true;
      return;
    }
    if(characterMode==="ultra"&&ultraSpawnDelayRef.current>0&&ultraReadyRef.current&&rickVisibleSent.current){
      ultraSpawnDelayRef.current=Math.max(0,ultraSpawnDelayRef.current-Math.min(dt,0.1));
      if(ultraSpawnDelayRef.current<=0){
        setUltraMonstersReady(true);
        if(phase===1)setInitialEnemiesVisible(true);
      }
    }
    const monstersReady=characterMode!=="ultra"||ultraSpawnDelayRef.current<=0;
    motion.current.weapon=equipped;
    const c=controls.current;const q=queuedActions.current;const prior=lastActions.current;
    const attackBtn=c.attack||!!q.attack;
    const grabBtn=c.grab||!!q.grab;
    const jumpBtn=c.jump||!!q.jump;
    const pickupBtn=c.pickup||!!q.pickup;
    const slideBtn=c.slide||!!q.slide;
    const headKickBtn=c.headKick||!!q.headKick;
    const superJumpBtn=c.superJump||!!q.superJump;
    const escorraoBtn=c.escorrao||!!q.escorrao;
    const superPunchBtn=c.superPunch||!!q.superPunch;
    q.attack=false;q.grab=false;q.jump=false;q.crouch=false;q.pickup=false;q.slide=false;q.superJump=false;q.escorrao=false;q.headKick=false;q.superPunch=false;
    const attackHeld=attackBtn||keys.current.has(keyBindings.attack);
    if(!objectAction.current&&!superPunchCombo.current){
      if(superPunchBtn&&!prior.superPunch)doSuperPunch();
      if(!superPunchCombo.current){if(attackHeld&&!prior.attack){if(heldThrowable.current!==null)doPickup();else doAttack();}
      if(grabBtn&&!prior.grab)doGrab();if(jumpBtn&&!prior.jump)doJump();if(pickupBtn&&!prior.pickup)doPickup();
      if(slideBtn&&!prior.slide)doSlide();if(headKickBtn&&!prior.headKick)doHeadKick();if(superJumpBtn&&!prior.superJump)doSuperJump();if(escorraoBtn&&!prior.escorrao)doEscorrao();}
    }
    lastActions.current={attack:attackHeld,grab:grabBtn,jump:jumpBtn,crouch:c.crouch,pickup:pickupBtn,slide:slideBtn,superJump:superJumpBtn,escorrao:escorraoBtn,headKick:headKickBtn,superPunch:superPunchBtn};
    attackCooldown.current=Math.max(0,attackCooldown.current-dt);grabCooldown.current=Math.max(0,grabCooldown.current-dt);slideCooldown.current=Math.max(0,slideCooldown.current-dt);
    motion.current.slideTime=Math.max(0,(motion.current.slideTime??0)-dt);specialJumpCooldown.current=Math.max(0,specialJumpCooldown.current-dt);escorraoCooldown.current=Math.max(0,escorraoCooldown.current-dt);
    if(superPunchCombo.current){const combo=superPunchCombo.current;combo.elapsed+=dt;const cycleDur=0.70;const punchIndex=Math.min(2,Math.floor(combo.elapsed/cycleDur)) as 0|1|2;motion.current.moving=false;motion.current.specialMove="superPunch";motion.current.superPunchStep=punchIndex;motion.current.actionProgress=THREE.MathUtils.clamp(combo.elapsed/combo.duration,0,1);motion.current.attackTime=Math.max(0,combo.duration-combo.elapsed);motion.current.attackProgress=THREE.MathUtils.clamp((combo.elapsed-punchIndex*cycleDur)/cycleDur,0,1);const hitTimes=[0.34,1.04,1.74];for(let i=0;i<3;i++){if(!(combo.hitMask&(1<<i))&&combo.elapsed>=hitTimes[i]){combo.hitMask|=1<<i;const target=nearest(2.45,1.65,-0.25);if(target){const spDmg=(phase===7||phase===8)&&target.boss?3:1;if((target.kind==="brute"||target.boss)&&target.health>spDmg){target.health-=spDmg;if(target.boss)onBossHealth(target.health,100);target.vx=attackDirection.current.x*5.1;target.vz=attackDirection.current.z*5.1;target.fall=attackDirection.current.x||attackDirection.current.z||facing.current;spawnGore(target.x,groundYAt(target.z)+1.1,target.z,18,5.2);setEnemyVersion(v=>v+1);}else{if(target.boss)onBossHealth(0,100);target.alive=false;target.health=0;target.bodyState="falling";target.fall=attackDirection.current.x||attackDirection.current.z||facing.current;target.vx=attackDirection.current.x*4.6;target.vz=attackDirection.current.z*4.6;target.vy=1.5;addBloodPool(target.x,target.z,1.05);spawnGore(target.x,0.8,target.z,24,5.8);onKill();onScore(150);setEnemyVersion(v=>v+1);}}}}if(combo.elapsed>=combo.duration){superPunchCombo.current=null;motion.current.specialMove=null;motion.current.superPunchStep=undefined;motion.current.actionProgress=0;motion.current.attackTime=0;motion.current.attackProgress=0;motion.current.moving=false;}}
    if(objectAction.current){const action=objectAction.current;action.elapsed+=dt;const duration=action.kind==="pickup"?0.88:0.78;motion.current.actionProgress=THREE.MathUtils.clamp(action.elapsed/duration,0,1);motion.current.moving=false;
      if(action.kind==="pickup"&&!action.attached&&action.elapsed>=0.43){const item=throwableItems.current.find(v=>v.id===action.itemId);if(item){item.held=true;heldThrowable.current=item.id;setHeldThrowableKind(item.kind);action.attached=true;setEnemyVersion(v=>v+1);}else{objectAction.current=null;motion.current.specialMove=null;motion.current.actionProgress=0;}}
      if(action.kind==="throw"&&!action.released&&action.elapsed>=0.36){const item=throwableItems.current.find(v=>v.id===action.itemId);if(item&&player.current){const dir=attackDirection.current;item.held=false;item.thrown=true;item.age=0;item.x=player.current.position.x+dir.x*0.78-dir.z*0.12;item.y=groundYAt(player.current.position.z)+1.2+motion.current.jumpHeight;item.z=player.current.position.z+dir.z*0.78+dir.x*0.12;item.vx=dir.x*10.5;item.vy=4.2;item.vz=dir.z*10.5;}heldThrowable.current=null;setHeldThrowableKind(null);action.released=true;setEnemyVersion(v=>v+1);}
      if(action.elapsed>=duration){objectAction.current=null;motion.current.specialMove=null;motion.current.actionProgress=0;}}
    if(motion.current.slideTime<=0&&(motion.current.specialMove==="slide"||motion.current.specialMove==="escorrao"||motion.current.specialMove==="impact")){if(motion.current.specialMove==="escorrao"){escorraoVel.current={x:0,z:0};escorraoHitIds.current.clear();}if(motion.current.specialMove==="slide"){slideVel.current={x:0,z:0};}motion.current.specialMove=null;}
    if(motion.current.attackTime<=0&&(motion.current.specialMove==="headKick"||motion.current.specialMove==="jumpKick"))motion.current.specialMove=null;
    spitHitCooldown.current=Math.max(0,spitHitCooldown.current-dt);
    rickHitCooldown.current=Math.max(0,rickHitCooldown.current-dt);
    const damageRick=()=>{if(rickHitCooldown.current>0)return;rickHitCooldown.current=2.0;spitHitCooldown.current=Math.max(spitHitCooldown.current,2.0);onRickHit();};
    let activeLockedEnemy:EnemyState|null=null;
    if(isTpsStage){
      if(tpsAimRef.current.reload&&tpsReloadTimer.current<=0&&tpsAmmo.current<TPS_MAG_SIZE){
        tpsReloadTimer.current=1.05;
      }
      tpsAimRef.current.reload=false;
      if(tpsAimRef.current.lockOnToggle){
        tpsAimRef.current.lockOnToggle=false;
        togglePhase3LockOn();
      }
      if(tpsAimRef.current.lockOnCycle){
        tpsAimRef.current.lockOnCycle=false;
        cyclePhase3LockOn();
      }
      if(tpsReloadTimer.current>0){
        tpsReloadTimer.current=Math.max(0,tpsReloadTimer.current-dt);
        if(tpsReloadTimer.current<=0)tpsAmmo.current=TPS_MAG_SIZE;
      }
      if(hitMarkerTimer.current>0){
        hitMarkerTimer.current=Math.max(0,hitMarkerTimer.current-dt);
        if(hitMarkerTimer.current<=0)hitMarkerKind.current="none";
      }
      tpsRecoil.current=THREE.MathUtils.damp(tpsRecoil.current,0,14,dt);

      if(lockedTargetIdRef.current!==null){
        const candidate=enemies.current.find(e=>e.alive&&e.id===lockedTargetIdRef.current)??null;
        const candDist=candidate&&player.current?Math.hypot(candidate.x-player.current.position.x,candidate.z-player.current.position.z):Infinity;
        if(!candidate||candDist>28){
          const reacquired=findBestLockTarget();
          lockedTargetIdRef.current=reacquired&&player.current&&Math.hypot(reacquired.x-player.current.position.x,reacquired.z-player.current.position.z)<=18?reacquired.id:null;
        }
      }
      activeLockedEnemy=getLockedPhase3Enemy();

      if(activeLockedEnemy&&player.current){
        const dxT=activeLockedEnemy.x-player.current.position.x;
        const dzT=activeLockedEnemy.z-player.current.position.z;
        const distT=Math.max(0.001,Math.hypot(dxT,dzT));
        const targetYaw=Math.atan2(-dxT,-dzT);
        const yawDiff=Math.atan2(Math.sin(targetYaw-tpsYaw.current),Math.cos(targetYaw-tpsYaw.current));
        tpsYaw.current+=yawDiff*(1-Math.exp(-12*dt));
        const targetY=getEnemyLockMetrics(activeLockedEnemy).y;
        const targetPitch=THREE.MathUtils.clamp(Math.atan2(targetY-(1.42+player.current.position.y),Math.max(1.4,distT))-0.03,-0.45,0.42);
        tpsPitch.current=THREE.MathUtils.damp(tpsPitch.current,targetPitch,10,dt);
        tpsAimRef.current.yawDelta=0;
        tpsAimRef.current.pitchDelta=0;
      }else{
        const boundKeysSetYaw=new Set(Object.values(keyBindings).map(normalizeKey));
        const arrowYaw=(Number(!boundKeysSetYaw.has("arrowleft")&&keys.current.has("arrowleft"))-Number(!boundKeysSetYaw.has("arrowright")&&keys.current.has("arrowright")))*1.85*dt;
        tpsYaw.current+=tpsAimRef.current.yawDelta+arrowYaw;
        tpsPitch.current=THREE.MathUtils.clamp(tpsPitch.current+tpsAimRef.current.pitchDelta,-0.45,0.42);
        tpsAimRef.current.yawDelta=0;
        tpsAimRef.current.pitchDelta=0;
      }
      motion.current.shotgunAimPitch=tpsPitch.current;
      motion.current.shotgunAimYaw=0;
    }

    if(!isTpsStage&&pendingGroundClickRef.current&&player.current){
      const pendingClick=pendingGroundClickRef.current;
      pendingGroundClickRef.current=null;
      const isSloped=phase===1||phase===6||phase===7;
      if(isSloped){
        clickPlane.normal.set(0,Math.cos(CEMETERY_SLOPE_RAD),Math.sin(CEMETERY_SLOPE_RAD));
        clickPlane.constant=0;
      }else{
        clickPlane.normal.set(0,1,0);
        clickPlane.constant=phase===2&&player.current.position.y>=2.5?-3.5:0;
      }
      clickVec2.set(pendingClick.ndcX,pendingClick.ndcY);
      clickRaycaster.setFromCamera(clickVec2,camera);
      if(clickRaycaster.ray.intersectPlane(clickPlane,clickHitVec)){
        let tx=clickHitVec.x, tz=clickHitVec.z;
        if(phase===10){
          tx=THREE.MathUtils.clamp(tx,-MAZE_ROOM_HALF_X,MAZE_ROOM_HALF_X);
          tz=THREE.MathUtils.clamp(tz,MAZE_ROOM_MIN_Z,MAZE_ROOM_MAX_Z);
        }else if(phase===1||phase===5||phase===6||phase===7||phase===8){
          const depthLimit=phase===1||phase===6?5.35:phase===7?8.2:6.8;
          tx=THREE.MathUtils.clamp(tx,phase===7?-21.5:phase===1?-23.35:-32.0,phase===7?21.5:65.0);
          tz=THREE.MathUtils.clamp(tz,-depthLimit,depthLimit);
        }else if(phase===4){
          tx=THREE.MathUtils.clamp(tx,-5.35,5.35);
          tz=THREE.MathUtils.clamp(tz,-19.0,19.0);
        }else{
          tx=THREE.MathUtils.clamp(tx,secretGardenOpen.current?-46.5:-15.1,15.1);
          tz=THREE.MathUtils.clamp(tz,-17.25,28.4);
        }
        clickMoveTargetRef.current={x:tx,z:tz};
      }
    }

    const boundKeysSetMove=new Set(Object.values(keyBindings).map(normalizeKey));
    const keyH=isTpsStage
      ? Number(keys.current.has(keyBindings.moveRight))-Number(keys.current.has(keyBindings.moveLeft))
      : Number(keys.current.has(keyBindings.moveRight)||(!boundKeysSetMove.has("arrowright")&&keys.current.has("arrowright")))-Number(keys.current.has(keyBindings.moveLeft)||(!boundKeysSetMove.has("arrowleft")&&keys.current.has("arrowleft")));
    const keyD=Number(keys.current.has(keyBindings.moveDown)||(!boundKeysSetMove.has("arrowdown")&&keys.current.has("arrowdown")))-Number(keys.current.has(keyBindings.moveUp)||(!boundKeysSetMove.has("arrowup")&&keys.current.has("arrowup")));
    let dx=THREE.MathUtils.clamp(c.horizontal+keyH,-1,1),dz=THREE.MathUtils.clamp(c.depth+keyD,-1,1);
    const manualInputActive=Math.abs(dx)>0.08||Math.abs(dz)>0.08;
    if(manualInputActive){
      clickMoveTargetRef.current=null;
    }else if(!isTpsStage&&clickMoveTargetRef.current&&player.current){
      const cdx=clickMoveTargetRef.current.x-player.current.position.x;
      const cdz=clickMoveTargetRef.current.z-player.current.position.z;
      const cdist=Math.hypot(cdx,cdz);
      if(cdist<=0.22){
        clickMoveTargetRef.current=null;
      }else{
        dx=cdx/cdist;
        dz=cdz/cdist;
      }
    }
    if(clickMoveMarkerRef.current){
      if(!isTpsStage&&clickMoveTargetRef.current){
        const mk=clickMoveTargetRef.current;
        clickMoveMarkerRef.current.visible=true;
        clickMoveMarkerRef.current.position.set(mk.x,groundYAt(mk.z)+0.038,mk.z);
        const mkScale=0.88+Math.sin(performance.now()*0.012)*0.16;
        clickMoveMarkerRef.current.scale.set(mkScale,mkScale,1);
      }else{
        clickMoveMarkerRef.current.visible=false;
      }
    }
    const objectActionActive=objectAction.current!==null||superPunchCombo.current!==null;
    const escorraoSliding=motion.current.specialMove==="escorrao"&&(motion.current.slideTime??0)>0;
    const groundSliding=motion.current.specialMove==="slide"&&(motion.current.slideTime??0)>0;
    const crouching=grounded.current&&(c.crouch||keys.current.has(keyBindings.crouch)||(!boundKeysSetMove.has("control")&&keys.current.has("control")))&&!escorraoSliding&&!groundSliding&&(motion.current.slideTime??0)<=0&&motion.current.grabTime<=0&&!objectActionActive&&motion.current.specialMove!=="headKick";
    motion.current.crouch=crouching;
    const moving=Math.abs(dx)+Math.abs(dz)>0.08&&!objectActionActive&&!groundSliding;motion.current.moving=moving;
    const airSuperLeap=specialJumpActive.current&&!grounded.current&&!objectActionActive;
    const superPunchSliding=superPunchCombo.current!==null&&grounded.current&&!isTpsStage;
    const tpsAirDodging=isTpsStage&&!grounded.current&&(Math.abs(tpsDodgeVelRef.current.x)>0.05||Math.abs(tpsDodgeVelRef.current.z)>0.05);
    if(moving||airSuperLeap||escorraoSliding||groundSliding||superPunchSliding||tpsAirDodging){
      const v=moving?new THREE.Vector3(dx,0,dz).normalize():new THREE.Vector3(0,0,0);
      if(isTpsStage){
        const px=player.current.position.x, pz=player.current.position.z;
        const speed=(tpsAimRef.current.ads?2.75:4.45)*(crouching?0.45:1);
        let nextX=px, nextZ=pz;
        if(tpsAirDodging){
          nextX=px+tpsDodgeVelRef.current.x*dt;
          nextZ=pz+tpsDodgeVelRef.current.z*dt;
        }else{
          const fwdX=-Math.sin(tpsYaw.current), fwdZ=-Math.cos(tpsYaw.current);
          const rightX=Math.cos(tpsYaw.current), rightZ=-Math.sin(tpsYaw.current);
          const moveFwd=-v.z;
          const moveRight=v.x;
          const stepX=(fwdX*moveFwd+rightX*moveRight)*speed*dt;
          const stepZ=(fwdZ*moveFwd+rightZ*moveRight)*speed*dt;
          nextX=px+stepX;
          nextZ=pz+stepZ;
        }
        if(phase===9){
          const clampedNext=clampToForestTrail(nextX,nextZ);
          const canWalkTo=(tx:number,tz:number)=>!isBlockedByForestLog(tx,tz,motion.current.jumpHeight);
          const tryX=clampToForestTrail(clampedNext.x,pz);
          if(canWalkTo(tryX.x,tryX.z))player.current.position.x=tryX.x;
          const rx=player.current.position.x;
          const tryZ=clampToForestTrail(rx,clampedNext.z);
          if(canWalkTo(tryZ.x,tryZ.z)){
            player.current.position.x=tryZ.x;
            player.current.position.z=tryZ.z;
          }
        }else if(phase===11){
          for(const door of CORRIDOR_DOORS){
            if(Math.hypot(px-door.side*6.5,pz-door.z)<2.95){
              openedCorridorDoors.current.add(door.id);
            }
          }
          if(isPhase11Walkable(nextX,pz,openedCorridorDoors.current)){
            player.current.position.x=nextX;
          }else if(Math.abs(nextX)>5.85){
            const nearDoor=CORRIDOR_DOORS.find(d=>openedCorridorDoors.current.has(d.id)&&d.side===Math.sign(nextX)&&Math.abs(pz-d.z)<1.2);
            if(nearDoor&&Math.abs(pz-nearDoor.z)>0.18){
              const nudgeZ=pz+Math.sign(nearDoor.z-pz)*Math.min(Math.abs(nearDoor.z-pz),speed*0.65*dt);
              if(isPhase11Walkable(px,nudgeZ,openedCorridorDoors.current))player.current.position.z=nudgeZ;
            }
          }
          const rx=player.current.position.x;
          if(isPhase11Walkable(rx,nextZ,openedCorridorDoors.current)){
            player.current.position.z=nextZ;
          }
        }else{
          const cx=THREE.MathUtils.clamp(nextX,-5.95,5.95);
          const cz=THREE.MathUtils.clamp(nextZ,-38.2,29.1);
          const blockedByCover=(x:number,z:number)=>CORRIDOR_COVERS.some(cov=>Math.abs(x-cov.x)<cov.halfW+0.36&&Math.abs(z-cov.z)<cov.halfD+0.36);
          if(!blockedByCover(cx,pz))player.current.position.x=cx;
          const rx=player.current.position.x;
          if(!blockedByCover(rx,cz))player.current.position.z=cz;
        }
      }else{
        const airScale=airSuperLeap?0.45:escorraoSliding?0.25:groundSliding?0:crouching?0.38:1;
        const spSlideVel=superPunchSliding?3.6+1.8*Math.sin((motion.current.attackProgress??0)*Math.PI):0;
        const stepX=(moving?v.x*4.25*airScale*dt:0)+(airSuperLeap?specialJumpVel.current.x*dt:0)+(escorraoSliding?escorraoVel.current.x*dt:0)+(groundSliding?slideVel.current.x*dt:0)+(superPunchSliding?attackDirection.current.x*spSlideVel*dt:0);
        const depthSpeed=phase===1||phase===5||phase===6||phase===7||phase===8?4.4:phase===10?4.35:phase===2?4.25:2.1;
        const stepZ=(moving?v.z*depthSpeed*airScale*dt:0)+(airSuperLeap?specialJumpVel.current.z*dt:0)+(escorraoSliding?escorraoVel.current.z*dt:0)+(groundSliding?slideVel.current.z*dt:0)+(superPunchSliding?attackDirection.current.z*spSlideVel*dt:0);
        if(phase===10){
          player.current.position.x=THREE.MathUtils.clamp(player.current.position.x+stepX,-MAZE_ROOM_HALF_X,MAZE_ROOM_HALF_X);
          player.current.position.z=THREE.MathUtils.clamp(player.current.position.z+stepZ,MAZE_ROOM_MIN_Z,MAZE_ROOM_MAX_Z);
        }else if(phase===1||phase===5||phase===6||phase===7||phase===8){
          const depthLimit=phase===1||phase===6?5.35:phase===7?8.2:phase===5||phase===8?6.8:1.35;
          const phase6HalfW=5.4*(size.width>0?size.width/Math.max(1,size.height):16/9);
          const minProgressX=phase===6?Math.max(-32.0,camera.position.x-phase6HalfW+0.75):phase===7?-21.5:phase===1?-23.35:-32.0;
          const attemptedX=player.current.position.x+stepX;
          if(phase===1&&attemptedX< -23.35){player.current.position.x=-23.05;motion.current.specialMove="impact";motion.current.slideTime=0.16;}
          else player.current.position.x=THREE.MathUtils.clamp(attemptedX,minProgressX,phase===7?21.5:65.0);
          player.current.position.z=THREE.MathUtils.clamp(player.current.position.z+stepZ,-depthLimit,depthLimit);
        }else{
          const px=player.current.position.x,pz=player.current.position.z,py=player.current.position.y;
          const canEnterGarden=secretGardenOpen.current&&(Math.abs(pz-13.0)<=1.85||px<=-17.75);
          const nextX=THREE.MathUtils.clamp(px+stepX,canEnterGarden?-46.5:-15.1,15.1);
          const nextZ=THREE.MathUtils.clamp(pz+stepZ,px<=-17.75?3.2:-17.25,px<=-17.75?22.8:28.4);
          const onDeckNow=upperDeckAccess.current&&py>=2.5&&Math.abs(px)<=12.0&&pz>=-17.25&&pz<=-1.65;
          const inStairCorridor=Math.abs(px)<=2.95&&pz>=-2.45&&pz<=5.55;
          const onStairNow=upperDeckAccess.current&&inStairCorridor;
          const entersStairFromFront=pz>=4.4&&Math.abs(px)<=2.95&&Math.abs(nextX)<=2.82&&nextZ<=5.6&&nextZ>=4.0;
          if(entersStairFromFront)upperDeckAccess.current=true;
          const canUseStairFootprint=onDeckNow||onStairNow||entersStairFromFront;
          const inStairBlock=(x:number,z:number)=>Math.abs(x)<3.22&&z>-2.55&&z<5.42&&!canUseStairFootprint;
          const blockedByStair=(x:number,z:number)=>{
            if(!inStairBlock(x,z))return false;
            if(inStairBlock(px,pz)){
              const distNow=Math.min(3.22-Math.abs(px),5.42-pz,pz+2.55);
              const distNext=Math.min(3.22-Math.abs(x),5.42-z,z+2.55);
              return distNext>distNow;
            }
            return true;
          };
          const blockedByStairRail=(x:number,z:number)=>onStairNow&&!onDeckNow&&z<5.35&&Math.abs(x)>2.85&&Math.abs(x)>=Math.abs(px);
          const blockedByDeckEdge=(x:number,z:number)=>onDeckNow&&(Math.abs(x)>11.9||(Math.abs(x)>2.82&&z>-1.75&&(Math.abs(x)>=Math.abs(px)||z>=pz)));
          const blockedByFurniture=(x:number,z:number)=>{
            const sofa=!brokenHallFurniture.current.has("sofa")&&((x+10.2)/2.45)**2+((z-1.8)/1.22)**2<1;
            const chairA=!brokenHallFurniture.current.has("chairA")&&Math.hypot(x-8.4,z-4.8)<0.92;
            const chairB=!brokenHallFurniture.current.has("chairB")&&Math.hypot(x+7.8,z+7.1)<0.88;
            const cabinet=!secretGardenOpen.current&&Math.abs(x+15.65)<0.95&&Math.abs(z-13.0)<2.1;
            const inDoorwayX=x<-15.15&&x>-17.75;
            const outsideGarden=x<-46.5||(x<=-17.75&&(z<3.2||z>22.8));
            const gardenWall=x<-15.15&&(!secretGardenOpen.current||(inDoorwayX&&Math.abs(z-13.0)>1.85)||outsideGarden);
            return py<0.55&&(sofa||chairA||chairB||cabinet||gardenWall);
          };
          const canMove=(x:number,z:number)=>!blockedByStair(x,z)&&!blockedByStairRail(x,z)&&!blockedByDeckEdge(x,z)&&!blockedByFurniture(x,z);
          if(canMove(nextX,pz))player.current.position.x=nextX;
          const resolvedX=player.current.position.x;
          if(canMove(resolvedX,nextZ))player.current.position.z=nextZ;
          if(onStairNow||entersStairFromFront)upperDeckAccess.current=true;
          if(py<0.05&&player.current.position.z>5.6&&!onDeckNow)upperDeckAccess.current=false;
          if((player.current.position.x>12.35||player.current.position.x<-12.35||player.current.position.z<-17.3)&&py<0.1){
            upperDeckAccess.current=false;
          }
        }
        if(moving){
          if(Math.abs(dx)>0.05)facing.current=dx>0?1:-1;
          if(phase===1||phase===6){
            attackDirection.current={x:facing.current,z:0};
            player.current.rotation.y=facing.current>0?-Math.PI/2:Math.PI/2;
          }else{
            attackDirection.current={x:v.x,z:v.z};
            player.current.rotation.y=Math.atan2(-v.x,-v.z);
          }
        }
      }
    }
    if(escorraoSliding&&monstersReady){
      let hits=0;
      const sx=escorraoVel.current.x, sz=escorraoVel.current.z;
      const fallDir=sx||sz||facing.current;
      for(const e of enemies.current){
        if(!e.alive||escorraoHitIds.current.has(e.id)||!canPhase2InteractWithEnemy(e))continue;
        const dist=Math.hypot(e.x-player.current.position.x,e.z-player.current.position.z);
        if(dist>2.35)continue;
        escorraoHitIds.current.add(e.id);
        hits++;
        e.vx=sx*0.72;e.vz=sz*0.72;e.vy=1.1;e.fall=fallDir;e.knocked=0.85;
        const escDmg=(phase===7||phase===8)&&e.boss?3:1;
        if((e.kind==="brute"||e.boss)&&e.health>escDmg){
          e.health-=escDmg;if(e.boss)onBossHealth(e.health,100);
          spawnGore(e.x,groundYAt(e.z)+0.75,e.z,14,4.5);
        }else{
          if(e.boss)onBossHealth(0,100);e.alive=false;e.health=0;e.bodyState="falling";e.knocked=0.65;
          addBloodPool(e.x,e.z,0.95);spawnGore(e.x,0.55,e.z,18,4.8);
          onKill();onScore(100);
        }
      }
      if(hits)setEnemyVersion(v=>v+1);
    }
    if(isTpsStage){
      const fwdX=-Math.sin(tpsYaw.current), fwdZ=-Math.cos(tpsYaw.current);
      attackDirection.current={x:fwdX,z:fwdZ};
      player.current.rotation.y=tpsYaw.current;
    }
    if(!grounded.current&&motion.current.specialMove==="jumpKick"&&motion.current.attackTime>0&&monstersReady){
      let hits=0;
      const fx=attackDirection.current.x, fz=attackDirection.current.z;
      const fallDir=fx||fz||facing.current;
      for(const e of enemies.current){
        if(!e.alive||jumpKickHitIds.current.has(e.id)||!canPhase2InteractWithEnemy(e))continue;
        const dxE=e.x-player.current.position.x, dzE=e.z-player.current.position.z;
        const dist=Math.hypot(dxE,dzE);
        const forward=dxE*fx+dzE*fz;
        const lateral=Math.abs(dxE*(-fz)+dzE*fx);
        if(dist>1.9||forward<-0.35||lateral>1.15)continue;
        jumpKickHitIds.current.add(e.id);
        hits++;
        e.vx=fx*4.6;e.vz=fz*4.6;e.vy=1.3;e.fall=fallDir;
        const jkDmg=(phase===7||phase===8)&&e.boss?3:1;
        if((e.kind==="brute"||e.boss)&&e.health>jkDmg){
          e.health-=jkDmg;if(e.boss)onBossHealth(e.health,100);
          spawnGore(e.x,groundYAt(e.z)+1.05,e.z,14,4.6);
        }else{
          if(e.boss)onBossHealth(0,100);e.alive=false;e.health=0;e.bodyState="falling";e.knocked=0.65;
          addBloodPool(e.x,e.z,0.95);spawnGore(e.x,1.0,e.z,20,5.2);
          onKill();onScore(100);
        }
      }
      if(hits)setEnemyVersion(v=>v+1);
    }
    if(!grounded.current){const jumpGravity=specialJumpActive.current?5.2:16.5;motion.current.jumpHeight=Math.max(0,motion.current.jumpHeight+jumpVelocity.current*dt);jumpVelocity.current-=jumpGravity*dt;if(specialJumpActive.current&&jumpVelocity.current<=0.65)motion.current.superJumpTuck=true;if(motion.current.jumpHeight<=0){motion.current.jumpHeight=0;jumpVelocity.current=0;grounded.current=true;tpsDodgeVelRef.current={x:0,z:0};motion.current.superJumpTuck=false;jumpKickHitIds.current.clear();if(motion.current.specialMove==="jumpKick"){motion.current.specialMove=null;motion.current.attackTime=0;}if(specialJumpActive.current){specialJumpActive.current=false;specialJumpVel.current={x:0,z:0};motion.current.specialMove="impact";motion.current.slideTime=0.25;let count=0;if(monstersReady)for(const e of enemies.current){if(!e.alive||!canPhase2InteractWithEnemy(e)||Math.hypot(e.x-player.current.position.x,e.z-player.current.position.z)>1.25)continue;count++;if(e.boss&&(phase===7||phase===8)&&e.health>10){e.health-=10;onBossHealth(e.health,100);e.knocked=0.35;spawnGore(e.x,groundYAt(e.z)+0.8,e.z,16,4.8);}else{if(e.boss)onBossHealth(0,100);e.alive=false;e.health=0;e.bodyState="falling";e.knocked=0.65;e.vx=attackDirection.current.x*1.1;e.vz=attackDirection.current.z*1.1;e.vy=0;addBloodPool(e.x,e.z,1.15);spawnGore(e.x,0.22,e.z,26,5.8);onKill();onScore(100);}}if(count)setEnemyVersion(v=>v+1);}}}
    if(pipeCombo.current){
      const combo=pipeCombo.current;
      combo.elapsed+=dt;
      const nextIndex=Math.floor(combo.elapsed/PIPE_STRIKE_DURATION);
      if(nextIndex>=combo.steps.length || (nextIndex>combo.stepIndex&&!attackHeld)){
        // Releasing the button completes the current strike but prevents the
        // remaining combo steps from starting.
        pipeCombo.current=null;
        motion.current.attackTime=0;
        motion.current.attackStyle=null;
        motion.current.attackProgress=0;
      }else{
        if(nextIndex!==combo.stepIndex){combo.stepIndex=nextIndex;combo.hit=false;}
        const localProgress=(combo.elapsed-nextIndex*PIPE_STRIKE_DURATION)/PIPE_STRIKE_DURATION;
        const style=combo.steps[nextIndex];
        motion.current.attackTime=PIPE_STRIKE_DURATION-localProgress*PIPE_STRIKE_DURATION;
        motion.current.attackStyle=style;
        motion.current.attackProgress=localProgress;
        const impactAt=style==="bat"?0.48:0.56;
        if(!combo.hit&&localProgress>=impactAt){
          combo.hit=true;
          applyPipeImpact(style);
        }
      }
    }else if(!superPunchCombo.current){
      motion.current.attackTime=Math.max(0,motion.current.attackTime-dt);
      if(motion.current.attackTime<=0){
        motion.current.attackStyle=null;
        motion.current.attackProgress=0;
      }
    }
    motion.current.grabTime=Math.max(0,motion.current.grabTime-dt);
    if(motion.current.grabTime<=0)motion.current.grabStyle=null;
    const px=player.current.position.x, pz=player.current.position.z;
    if(pendingShotgun.current){
      pendingShotgun.current.timer-=dt;
      if(pendingShotgun.current.timer<=0){
        const shot=pendingShotgun.current;
        pendingShotgun.current=null;
        const target=
          (shot.targetId!==null?enemies.current.find(en=>en.id===shot.targetId&&en.alive):undefined)??
          findShotgunTarget(px,pz);
        if(target){
          if(target.kind==="brute"&&target.health>1){
            target.health-=1;if(target.boss)onBossHealth(target.health,100);
            target.fall=attackDirection.current.x||attackDirection.current.z||facing.current;
            target.vx=attackDirection.current.x*4.0;
            target.vz=attackDirection.current.z*4.0;
            spawnGore(target.x,1.6,target.z,18,5.2);
            setEnemyVersion(v=>v+1);
          }else{
            target.alive=false;
            target.headless=true;
            target.bodyState="falling";
            target.knocked=0.65;
            target.fall=attackDirection.current.x||attackDirection.current.z||facing.current;
            target.vx=attackDirection.current.x*4.5;
            target.vz=attackDirection.current.z*4.5;
            const headHeight=target.kind==="crawler"?1.05:1.65;
            // Shot blast originates at the aimed monster head and explodes it into gore + skull shards.
            spawnGore(target.x,headHeight,target.z,28,6.2,11);
            addBloodPool(target.x,target.z,1.15);
            onKill();
            onScore(100);
            setEnemyVersion(v=>v+1);
          }
        }
      }
    }

    const phase1Aspect=size.width>0?size.width/Math.max(1,size.height):16/9;
    const phase1HalfW=5.4*phase1Aspect;
    if(phase===1){
      const camCenterX=camera.position.x;
      const offscreenX=(side:"left"|"right",stagger:number)=>{
        const resolvedSide=side==="left"&&px<-18?"right":side==="right"&&px>54?"left":side;
        if(resolvedSide==="right"){
          return Math.max(camCenterX,px)+phase1HalfW+2.2+stagger;
        }
        return Math.min(camCenterX,px)-phase1HalfW-2.2-stagger;
      };
      const spawnWave=(waveId:number,triggerX:number,list:{side:"left"|"right";z:number;kind:EnemyKind}[])=>{
        if(monstersReady&&initialEnemiesVisible&&px>=triggerX&&!triggeredWaves.current.has(waveId)){
          triggeredWaves.current.add(waveId);
          list.forEach((s,idx)=>{
            const enemy=makeEnemy(nextEnemyId.current++,offscreenX(s.side,idx*1.6),s.z,s.kind,idx*1.3,true);
            enemy.y=groundYAt(s.z,1);
            enemies.current.push(enemy);
          });
          setEnemyVersion(v=>v+1);
        }
      };
      spawnWave(0,-999,[{side:"right",z:-2.2,kind:"crawler"},{side:"right",z:2.1,kind:"crawler"}]);
      spawnWave(1,-15.5,[{side:"right",z:-2.4,kind:"spitter"},{side:"right",z:2.4,kind:"crawler"}]);
      spawnWave(2,-6.0,[{side:"right",z:2.2,kind:"crawler"},{side:"left",z:-2.0,kind:"brute"}]);
      spawnWave(3,4.0,[{side:"right",z:-2.5,kind:"crawler"},{side:"right",z:2.5,kind:"spitter"},{side:"left",z:1.4,kind:"crawler"}]);
      spawnWave(4,14.0,[{side:"right",z:-2.1,kind:"brute"},{side:"left",z:2.3,kind:"crawler"}]);
      spawnWave(5,24.0,[{side:"right",z:2.3,kind:"spitter"},{side:"right",z:-2.3,kind:"crawler"},{side:"left",z:-1.5,kind:"crawler"}]);
      spawnWave(6,34.0,[{side:"right",z:-2.0,kind:"brute"},{side:"left",z:2.4,kind:"crawler"}]);
      spawnWave(7,44.0,[{side:"right",z:-2.4,kind:"spitter"},{side:"left",z:2.2,kind:"brute"}]);
      spawnWave(8,52.0,[{side:"right",z:2.1,kind:"brute"},{side:"right",z:-2.5,kind:"spitter"},{side:"left",z:-1.9,kind:"spitter"}]);
    }else if((phase===3||phase===11)&&rickVisibleSent.current){
      if(phase3SpawnDelay.current>0){
        phase3SpawnDelay.current=Math.max(0,phase3SpawnDelay.current-Math.min(dt,0.1));
      }else if(monstersReady){
        if(!phase3InitialWaveSpawned.current){
          phase3InitialWaveSpawned.current=true;
          const z1=Math.max(-36,Math.min(pz-14.5,11.5));
          const z2=Math.max(-36,Math.min(pz-19.0,7.0));
          enemies.current.push(makeEnemy(nextEnemyId.current++,-2.2,z1,"spitter",0.4,true));
          enemies.current.push(makeEnemy(nextEnemyId.current++,2.4,z2,"crawler",1.5,true));
          setEnemyVersion(v=>v+1);
        }
        for(const door of CORRIDOR_DOORS){
          const spawnX=phase===11?door.side*8.0:door.side*7.15;
          const spawnZ=phase===11?door.z-0.35:door.z;
          const triggerReached=pz<=door.triggerZ||(phase===11&&Math.hypot(px-door.side*6.5,pz-door.z)<4.2);
          if(triggerReached&&!triggeredCorridorWaves.current.has(door.id)&&(phase===11||Math.hypot(spawnX-px,spawnZ-pz)>=4.2)){
            triggeredCorridorWaves.current.add(door.id);
            openedCorridorDoors.current.add(door.id);
            enemies.current.push(makeEnemy(nextEnemyId.current++,spawnX,spawnZ,door.spawnKind,door.id*0.8,true));
            if(door.secondaryKind){
              enemies.current.push(makeEnemy(nextEnemyId.current++,door.side*(phase===11?8.4:7.8),door.z-0.65,door.secondaryKind,door.id*1.3,true));
            }
            setEnemyVersion(v=>v+1);
          }
        }
        if(pz<=-25.5&&!triggeredCorridorWaves.current.has(99)){
          triggeredCorridorWaves.current.add(99);
          enemies.current.push(makeEnemy(nextEnemyId.current++,-2.8,-34.2,"brute",0.4,true));
          enemies.current.push(makeEnemy(nextEnemyId.current++,2.9,-34.8,"brute",1.1,true));
          enemies.current.push(makeEnemy(nextEnemyId.current++,0,-36.0,"spitter",1.8,true));
          setEnemyVersion(v=>v+1);
        }
      }
    }else if(phase===9&&rickVisibleSent.current){
      if(phase3SpawnDelay.current>0){
        phase3SpawnDelay.current=Math.max(0,phase3SpawnDelay.current-Math.min(dt,0.1));
      }else if(monstersReady){
        if(!phase3InitialWaveSpawned.current){
          phase3InitialWaveSpawned.current=true;
          const z1=18.8, z2=12.5;
          enemies.current.push(makeEnemy(nextEnemyId.current++,getForestTrailCenterX(z1)-1.2,z1,"crawler",0.4,true));
          enemies.current.push(makeEnemy(nextEnemyId.current++,getForestTrailCenterX(z2)+1.4,z2,"spitter",1.3,true));
          setEnemyVersion(v=>v+1);
        }
        const forestWaves:Array<{id:number;triggerZ:number;spawnZ:number;list:Array<{side:-1|1;kind:EnemyKind}>}>=[
          {id:1,triggerZ:22.0,spawnZ:10.5,list:[{side:-1,kind:"crawler"},{side:1,kind:"spitter"}]},
          {id:2,triggerZ:11.0,spawnZ:-1.0,list:[{side:1,kind:"brute"},{side:-1,kind:"crawler"}]},
          {id:3,triggerZ:0.0,spawnZ:-11.5,list:[{side:-1,kind:"spitter"},{side:1,kind:"crawler"}]},
          {id:4,triggerZ:-11.5,spawnZ:-22.5,list:[{side:1,kind:"brute"},{side:-1,kind:"spitter"}]},
          {id:5,triggerZ:-23.5,spawnZ:-35.5,list:[{side:-1,kind:"crawler"},{side:1,kind:"brute"}]},
          {id:6,triggerZ:-36.0,spawnZ:-46.5,list:[{side:-1,kind:"brute"},{side:1,kind:"spitter"},{side:1,kind:"crawler"}]},
        ];
        for(const wave of forestWaves){
          if(pz<=wave.triggerZ&&!triggeredForestWaves.current.has(wave.id)){
            triggeredForestWaves.current.add(wave.id);
            const cx=getForestTrailCenterX(wave.spawnZ);
            const {rx}=getForestTrailFrame(wave.spawnZ);
            wave.list.forEach((entry,idx)=>{
              const ex=cx+entry.side*rx*(5.4+idx*0.6);
              const ez=wave.spawnZ-idx*1.1;
              enemies.current.push(makeEnemy(nextEnemyId.current++,ex,ez,entry.kind,idx*0.9,true));
            });
            setEnemyVersion(v=>v+1);
          }
        }
      }
    }

    if(phase===6&&player.current&&monstersReady){
      for(const spec of CEMETERY_HANGING_TREES){
        if(fallenTreeMonsters.has(spec.treeIndex))continue;
        const {treeX,treeZ,attachX,attachY,attachZ}=getCemeteryTreeAttachPoint(spec);
        if(Math.hypot(player.current.position.x-treeX,player.current.position.z-treeZ)<2.8){
          const monster=makeEnemy(nextEnemyId.current++,attachX,attachZ,spec.kind,spec.treeIndex*1.7,true);
          monster.y=groundYAt(attachZ,6)+Math.max(0.5,attachY-1.45);
          monster.vy=-0.45;
          monster.stickRot=spec.hangMode==="feet"?Math.PI:0;
          monster.bodyState="treeDrop";
          enemies.current.push(monster);
          setFallenTreeMonsters(current=>{const next=new Set(current);next.add(spec.treeIndex);return next;});
          setEnemyVersion(v=>v+1);
        }
      }
    }

    enemies.current.forEach((e)=>{
      if(!monstersReady)return;
      const group=enemyGroups.current[e.id];
      if(!e.alive&&!droppedEnemyParts.current.has(e.id)&&e.bodyState!=="gone"){
        droppedEnemyParts.current.add(e.id);
        const kind:ThrowableKind=(e.headless||e.severedArm)?"arm":"head";
        const dropZ=e.z+(Math.random()-0.5)*0.45;
        throwableItems.current.push({id:nextEffectId.current++,kind,x:e.x+(Math.random()-0.5)*0.45,y:groundYAt(dropZ)+0.32,z:dropZ,vx:0,vy:0,vz:0,rotation:Math.random()*Math.PI,held:false,thrown:false,age:0});
        setEnemyVersion(v=>v+1);
      }
      // Keep the initial Phase 1 enemies hidden and inactive during the opening delay.
      if(phase===1 && e.id<=14 && !initialEnemiesVisible)return;
      if(e.bodyState==="grabLift"){
        e.grabTimer+=dt;
        const liftProgress=THREE.MathUtils.clamp(e.grabTimer/0.62,0,1);
        const ease=liftProgress*liftProgress*(3-2*liftProgress);
        const pX=player.current!.position.x;
        const pZ=player.current!.position.z;
        e.x=THREE.MathUtils.lerp(pX+attackDirection.current.x*0.78,pX+attackDirection.current.x*0.92,ease);
        e.z=THREE.MathUtils.lerp(pZ+attackDirection.current.z*0.78,pZ+attackDirection.current.z*0.92,ease);
        e.y=groundYAt(e.z)+0.48+ease*1.38;
        if(group){
          group.position.set(e.x,e.y,e.z);
          group.rotation.set(0,0,THREE.MathUtils.lerp(0,-facing.current*0.18,ease));
          group.scale.set(1,1,1);
        }
        if(e.grabTimer>=0.62){
          e.bodyState="grabThrown";
          e.grabTimer=0;
          // Strong impulse sends the monster behind Rick, away from the direction he faces.
          e.vx=-attackDirection.current.x*7.4;
          e.vy=5.1;
          e.vz=-attackDirection.current.z*7.4+(pZ-e.z)*1.2;
        }
        return;
      }
      if(e.bodyState==="grabThrown"){
        e.grabTimer+=dt;
        e.x+=e.vx*dt;e.y+=e.vy*dt;e.z+=e.vz*dt;
        checkHallFurnitureImpact(e.x,e.z);
        e.vy-=17.5*dt;
        e.vx*=Math.max(0,1-dt*0.32);
        e.vz*=Math.max(0,1-dt*1.8);
        const floorY=groundYAt(e.z)+0.18;
        if(group){
          group.position.set(e.x,Math.max(floorY,e.y),e.z);
          group.rotation.z=THREE.MathUtils.damp(group.rotation.z,e.fall*1.42,9,dt);
          group.rotation.x=THREE.MathUtils.damp(group.rotation.x,0.18,6,dt);
        }
        if(e.y<=floorY&&e.vy<0){
          e.y=floorY;e.vy=0;e.vx=0;e.vz=0;
          e.bodyState="grabFallen";e.grabTimer=0;
          if(group){group.position.set(e.x,floorY,e.z);group.rotation.set(0,0,e.fall*1.42);}
          // Blood burst is synchronized with the body hitting the floor.
          spawnGore(e.x,groundYAt(e.z)+0.62,e.z,24,5.2);
          addBloodPool(e.x,e.z,1.18);
          onKill();
          onScore(100);
          setEnemyVersion(v=>v+1);
        }
        return;
      }
      if(e.bodyState==="grabFallen"){
        e.grabTimer+=dt;
        if(group){
          group.position.set(e.x,groundYAt(e.z)+0.18,e.z);
          group.rotation.set(0,0,e.fall*1.42);
          group.scale.set(1,1,1);
        }
        if(e.grabTimer>=0.72){e.bodyState="grabMelting";e.grabTimer=0;setEnemyVersion(v=>v+1);}
        return;
      }
      if(e.bodyState==="grabMelting"){
        e.grabTimer+=dt;
        const melt=THREE.MathUtils.clamp(e.grabTimer/1.05,0,1);
        if(group){
          group.position.set(e.x,groundYAt(e.z)+0.035+(1-melt)*0.12,e.z);
          group.rotation.set(0,0,e.fall*1.42);
          group.scale.set(1+0.12*melt,characterMode==="ultra"?1:Math.max(0.015,1-melt),1+0.12*melt);
          group.traverse((child)=>{
            if((child as THREE.Mesh).isMesh){
              const mesh=child as THREE.Mesh;
              const mats=Array.isArray(mesh.material)?mesh.material:[mesh.material];
              mats.forEach((mat)=>{
                const material=mat as THREE.MeshStandardMaterial;
                if("opacity" in material){material.transparent=true;material.opacity=1-melt;}
              });
            }
          });
        }
        if(e.grabTimer>=1.05){
          e.bodyState="gone";
          if(group)group.visible=false;
          setEnemyVersion(v=>v+1);
        }
        return;
      }
      if(e.bodyState==="grabInvertLift"){
        e.grabTimer+=dt;
        const pX=player.current!.position.x;
        const pZ=player.current!.position.z;
        const dirX=attackDirection.current.x;
        const dirZ=attackDirection.current.z;
        if(e.grabTimer<0.46){
          const liftP=THREE.MathUtils.clamp(e.grabTimer/0.46,0,1);
          const ease=liftP*liftP*(3-2*liftP);
          e.x=THREE.MathUtils.lerp(pX+dirX*0.78,pX+dirX*0.86,ease);
          e.z=THREE.MathUtils.lerp(pZ+dirZ*0.78,pZ+dirZ*0.86,ease);
          e.y=groundYAt(e.z)+THREE.MathUtils.lerp(0.45,2.05,ease);
          if(group){
            group.position.set(e.x,e.y,e.z);
            group.rotation.set(0,0,0);
            group.scale.set(1,1,1);
          }
        }else{
          const flipP=THREE.MathUtils.clamp((e.grabTimer-0.46)/0.56,0,1);
          const ease=flipP*flipP*(3-2*flipP);
          e.x=pX+dirX*0.86;
          e.z=pZ+dirZ*0.86;
          e.y=groundYAt(e.z)+THREE.MathUtils.lerp(2.05,2.35,ease);
          if(group){
            group.position.set(e.x,e.y,e.z);
            group.rotation.set(0,0,THREE.MathUtils.lerp(0,Math.PI,ease));
            group.scale.set(1,1,1);
          }
        }
        if(e.grabTimer>=1.02){
          e.bodyState="grabInvertSlam";
          e.grabTimer=0;
        }
        return;
      }
      if(e.bodyState==="grabInvertSlam"){
        e.grabTimer+=dt;
        const pX=player.current!.position.x;
        const pZ=player.current!.position.z;
        const dirX=attackDirection.current.x;
        const dirZ=attackDirection.current.z;
        const slam=THREE.MathUtils.clamp(e.grabTimer/0.33,0,1);
        const headH=e.kind==="crawler"?1.05:e.kind==="brute"?1.95:1.6;
        e.x=pX+dirX*0.86;
        e.z=pZ+dirZ*0.86;
        const slamBaseY=groundYAt(e.z);
        e.y=slamBaseY+THREE.MathUtils.lerp(2.35,headH-0.15,slam*slam);
        if(group){
          group.position.set(e.x,e.y,e.z);
          group.rotation.set(0,0,Math.PI);
          group.scale.set(1,1,1);
        }
        if(e.grabTimer>=0.33){
          e.y=slamBaseY+headH-0.15;
          e.bodyState="grabInvertFallen";
          e.grabTimer=0;
          spawnGore(e.x,slamBaseY+0.28,e.z,28,6.0,10);
          addBloodPool(e.x,e.z,1.28);
          onKill();
          onScore(150);
          setEnemyVersion(v=>v+1);
        }
        return;
      }
      if(e.bodyState==="grabInvertFallen"){
        e.grabTimer+=dt;
        const headH=e.kind==="crawler"?1.05:e.kind==="brute"?1.95:1.6;
        if(group){
          group.position.set(e.x,groundYAt(e.z)+headH-0.15,e.z);
          group.rotation.set(0,0,Math.PI);
          group.scale.set(1,1,1);
        }
        if(e.grabTimer>=0.5){
          e.bodyState="grabMelting";
          e.grabTimer=0;
          e.fall=Math.PI/1.42;
          setEnemyVersion(v=>v+1);
        }
        return;
      }
      if(e.bodyState==="macheteFalling"){
        e.grabTimer+=dt;
        const progress=THREE.MathUtils.clamp(e.grabTimer/0.58,0,1);
        const ease=progress*progress*(3-2*progress);
        if(group){
          group.position.set(e.x,groundYAt(e.z)+Math.max(0.12,0.24+Math.sin(progress*Math.PI)*0.16),e.z);
          group.rotation.set(0,0,e.fall*1.42*ease);
          group.scale.set(1,1,1);
        }
        if(e.grabTimer>=0.58){
          e.bodyState="macheteMelting";
          e.grabTimer=0;
          addBloodPool(e.x,e.z,1.12);
          setEnemyVersion(v=>v+1);
        }
        return;
      }
      if(e.bodyState==="macheteMelting"){
        e.grabTimer+=dt;
        const melt=THREE.MathUtils.clamp(e.grabTimer/0.92,0,1);
        if(group){
          group.position.set(e.x,groundYAt(e.z)+0.035+(1-melt)*0.1,e.z);
          group.rotation.set(0,0,e.fall*1.42);
          group.scale.set(1+0.1*melt,characterMode==="ultra"?1:Math.max(0.018,1-melt),1+0.1*melt);
          group.traverse(child=>{
            if(!(child as THREE.Mesh).isMesh)return;
            const mesh=child as THREE.Mesh;
            const materials=Array.isArray(mesh.material)?mesh.material:[mesh.material];
            materials.forEach(material=>{
              const mat=material as THREE.MeshStandardMaterial;
              if("opacity" in mat){mat.transparent=true;mat.opacity=1-melt;}
            });
          });
        }
        if(e.grabTimer>=0.92){
          e.bodyState="gone";
          if(group)group.visible=false;
          setEnemyVersion(v=>v+1);
        }
        return;
      }
      if(e.bodyState==="pipeSlam"){
        e.grabTimer+=dt;
        const sink=THREE.MathUtils.clamp(e.grabTimer/0.62,0,1);
        const ease=sink*sink*(3-2*sink);
        if(group){
          if(characterMode==="ultra"){
            group.position.set(e.x,groundYAt(e.z)+THREE.MathUtils.lerp(0.34,0.08,ease),e.z);
            group.rotation.set(0.12*ease,0,e.fall*0.12*ease);
            group.scale.set(1+0.06*ease,1-0.35*ease,1+0.06*ease);
          }else{
            group.position.set(e.x,groundYAt(e.z)+THREE.MathUtils.lerp(0.34,-0.42,ease),e.z);
            group.rotation.set(0.12*ease,0,e.fall*0.12*ease);
            group.scale.set(1+0.12*ease,Math.max(0.025,1-0.94*ease),1+0.12*ease);
          }
        }
        if(e.grabTimer>=0.62){
          if(characterMode==="ultra"){
            e.bodyState="slimeMelting";
            e.grabTimer=0;
            setEnemyVersion(v=>v+1);
          }else{
            e.bodyState="gone";
            if(group)group.visible=false;
            setEnemyVersion(v=>v+1);
          }
        }
        return;
      }
      if(e.bodyState==="gone")return;
      if(e.bodyState==="treeDrop"){
        e.vy-=9.8*dt;
        e.y+=e.vy*dt;
        if(group){group.position.set(e.x,e.y,e.z);group.rotation.z=THREE.MathUtils.damp(group.rotation.z,0,5,dt);}
        const landingY=groundYAt(e.z);
        if(e.y<=landingY){e.y=landingY;e.vy=0;e.bodyState="alive";e.activated=true;if(group){group.position.set(e.x,landingY,e.z);group.rotation.set(0,0,0);}setEnemyVersion(v=>v+1);}
        return;
      }
      if(e.bodyState==="wallFlying"){
        e.x+=e.vx*dt; e.y+=e.vy*dt; e.z+=e.vz*dt; checkHallFurnitureImpact(e.x,e.z); e.vy-=9.8*dt;
        if(group){
          group.position.set(e.x,e.y,e.z);
          group.rotation.x=THREE.MathUtils.damp(group.rotation.x,-0.48,10,dt);
          group.rotation.z=THREE.MathUtils.damp(group.rotation.z,e.stickRot,10,dt);
        }
        if(e.z<=e.targetZ){
          e.z=e.targetZ; e.y=THREE.MathUtils.clamp(e.y,groundYAt(e.targetZ)+0.85,groundYAt(e.targetZ)+2.2);
          e.vx=0; e.vy=0; e.vz=0; e.bodyState="wallStuck";
          spawnGore(e.x,e.y,e.targetZ+0.08,18,5.0);
          setEnemyVersion(v=>v+1);
        }else if(phase===2&&e.vy<0&&e.y<=0.18){
          e.y=0.18; e.vy=0; e.vx=0; e.vz=0; e.bodyState="fallen";
          addBloodPool(e.x,e.z,1.0);
          setEnemyVersion(v=>v+1);
        }
        return;
      }
      if(e.bodyState==="wallStuck"){
        if(group){
          group.position.set(e.x,e.y,e.z);
          group.rotation.set(0,0,e.stickRot);
          group.scale.set(1.26,1.14,0.22);
        }
        return;
      }
      if(e.bodyState==="falling"){
        e.knocked=Math.max(0,e.knocked-dt);
        e.x+=e.vx*dt;
        e.z+=e.vz*dt;
        checkHallFurnitureImpact(e.x,e.z);
        e.vx*=Math.max(0,1-dt*4.5);
        e.vz*=Math.max(0,1-dt*4.5);
        const progress=1-e.knocked/0.65;
        const fallenFloorY=phase===2?e.y:groundYAt(e.z);
        if(group){
          group.position.set(e.x,fallenFloorY+Math.max(0.16,Math.sin(progress*Math.PI)*0.22),e.z);
          group.rotation.z=e.fall*Math.min(1,progress*1.35)*1.5;
        }
        if(e.knocked<=0){
          e.bodyState="fallen";
          e.grabTimer=0;
          e.vx=0;e.vz=0;
          addBloodPool(e.x,e.z,1.15);
          setEnemyVersion(v=>v+1);
        }
        return;
      }
      if(e.bodyState==="fallen"){
        const fallenFloorY=phase===2?e.y:groundYAt(e.z);
        if(characterMode==="ultra"){
          e.grabTimer+=dt;
          if(group){
            group.position.set(e.x,fallenFloorY+0.16,e.z);
            group.rotation.set(0,0,e.fall*1.5);
            group.scale.set(1,1,1);
          }
          if(e.grabTimer>=0.62){
            e.bodyState="slimeMelting";
            e.grabTimer=0;
            setEnemyVersion(v=>v+1);
          }
        }else if(group){
          group.position.set(e.x,fallenFloorY+0.16,e.z);
          group.rotation.set(0,0,e.fall*1.5);
        }
        return;
      }
      if(e.bodyState==="slimeMelting"){
        e.grabTimer+=dt;
        const melt=THREE.MathUtils.clamp(e.grabTimer/1.35,0,1);
        const meltFloorY=phase===2?e.y:groundYAt(e.z);
        if(group){
          group.position.set(e.x,meltFloorY+0.025+(1-melt)*0.075,e.z);
          group.rotation.set(0,0,e.fall*1.5);
          group.scale.set(1.08+0.18*melt,1,1.08+0.18*melt);
          group.traverse(child=>{
            if(!(child as THREE.Mesh).isMesh)return;
            const mesh=child as THREE.Mesh;
            const materials=Array.isArray(mesh.material)?mesh.material:[mesh.material];
            materials.forEach(material=>{
              const mat=material as THREE.MeshStandardMaterial;
              if("opacity" in mat){mat.transparent=true;mat.opacity=1-melt;}
            });
          });
        }
        if(e.grabTimer>=1.35){
          e.bodyState="gone";
          if(group)group.visible=false;
          setEnemyVersion(v=>v+1);
        }
        return;
      }
      if(!e.alive||!group)return;
      const baseGroundY=groundYAt(e.z);
      if(e.y<baseGroundY){
        e.y=Math.min(baseGroundY,e.y+dt*1.7);
        group.position.set(e.x,e.y,e.z);
        group.rotation.z=THREE.MathUtils.damp(group.rotation.z,0,5,dt);
        return;
      }
      e.animation+=dt*(e.kind==="crawler"?8:e.boss&&(phase===7||phase===8)?2.2:e.kind==="brute"?3.2:5);
      e.spitCooldown=Math.max(0,e.spitCooldown-dt);
      e.biteCooldown=Math.max(0,e.biteCooldown-dt);
      e.spinCooldown=Math.max(0,e.spinCooldown-dt);
      e.dashCooldown=Math.max(0,e.dashCooldown-dt);
      if(e.knocked>0){
        e.knocked=Math.max(0,e.knocked-dt);e.x+=e.vx*dt;e.z+=e.vz*dt;
        e.vx*=Math.max(0,1-dt*3.8);e.vz*=Math.max(0,1-dt*3.8);
        const progress=1-e.knocked/1.25;
        const knockedFloorY=phase===2?e.y:groundYAt(e.z);
        if(e.boss){
          group.rotation.z=e.fall*Math.sin(progress*Math.PI)*0.22;
          group.position.y=knockedFloorY;
        }else{
          group.rotation.z=e.fall*Math.min(1,progress*1.8)*1.48;
          group.position.y=knockedFloorY+Math.max(0.035,Math.sin(progress*Math.PI)*0.16);
        }
        if(e.knocked<=0&&e.health<=0)kill(e);
      }else{
        group.rotation.z=THREE.MathUtils.damp(group.rotation.z,0,8,dt);
        if(Math.abs(e.vx)>0.08||Math.abs(e.vz)>0.08){
          e.x+=e.vx*dt;e.z+=e.vz*dt;e.vx*=Math.max(0,1-dt*2.8);e.vz*=Math.max(0,1-dt*2.8);
        }else if(phase===1){
          if(!e.activated&&Math.hypot(px-e.x,pz-e.z)<11.5)e.activated=true;
          if(e.activated){
            const outsideCamera=Math.abs(e.x-camera.position.x)>phase1HalfW-0.35;
            const walkSpeed=outsideCamera?2.35:1.25;
            if(Math.abs(px-e.x)>0.85)e.x+=Math.sign(px-e.x)*walkSpeed*dt;
            e.z+=Math.sign(pz-e.z)*Math.min(Math.abs(pz-e.z),1.65*dt);
            group.rotation.y=THREE.MathUtils.damp(group.rotation.y,px>=e.x?0.82:-0.82,6,dt);
          }
        }else if(phase===3||phase===9||phase===11){
          const dxPlayer=px-e.x,dzPlayer=pz-e.z;
          const distPlayer=Math.hypot(dxPlayer,dzPlayer);
          if(!e.activated&&distPlayer<28)e.activated=true;
          if(e.activated){
            if(phase===11){
              const enemyRoom=getCorridorRoomAt(e.x,e.z);
              const playerRoom=getCorridorRoomAt(px,pz);
              let navX=dxPlayer, navZ=dzPlayer;
              if(enemyRoom&&(!playerRoom||playerRoom.id!==enemyRoom.id)){
                const wpX=enemyRoom.side*5.5, wpZ=enemyRoom.z;
                if(Math.abs(e.z-wpZ)>0.38&&Math.abs(e.x)>6.25){
                  navX=enemyRoom.side*7.35-e.x;
                  navZ=wpZ-e.z;
                }else{
                  navX=wpX-e.x;
                  navZ=wpZ-e.z;
                }
              }else if(!enemyRoom&&playerRoom&&openedCorridorDoors.current.has(playerRoom.id)){
                const wpX=playerRoom.side*7.35, wpZ=playerRoom.z;
                if(Math.abs(e.z-wpZ)>0.42&&Math.abs(e.x)<6.25){
                  navX=playerRoom.side*5.5-e.x;
                  navZ=wpZ-e.z;
                }else{
                  navX=wpX-e.x;
                  navZ=wpZ-e.z;
                }
              }
              const navDist=Math.hypot(navX,navZ);
              if(distPlayer>1.55&&navDist>0.05){
                const spd=e.kind==="crawler"?2.15:e.kind==="brute"?1.45:1.65;
                const step=Math.min(distPlayer-1.55,spd*dt);
                e.x+=(navX/navDist)*step;
                e.z+=(navZ/navDist)*step;
              }
              group.rotation.y=THREE.MathUtils.damp(group.rotation.y,Math.atan2(dxPlayer,dzPlayer),6,dt);
            }else{
              const centerOffset=phase===9?e.x-getForestTrailCenterX(e.z):e.x;
              const edgeThreshold=phase===9?FOREST_TRAIL_HALF_WIDTH-0.35:5.85;
              if(Math.abs(centerOffset)>edgeThreshold){
                e.x-=Math.sign(centerOffset)*2.1*dt;
              }else if(distPlayer>1.55){
                const spd=e.kind==="crawler"?2.15:e.kind==="brute"?1.45:1.65;
                const step=Math.min(distPlayer-1.55,spd*dt);
                e.x+=(dxPlayer/distPlayer)*step;
                e.z+=(dzPlayer/distPlayer)*step;
              }
              group.rotation.y=THREE.MathUtils.damp(group.rotation.y,Math.atan2(dxPlayer,dzPlayer),6,dt);
            }
          }
        }else if((phase===7||phase===8)&&e.boss){
          const dxPlayer=px-e.x,dzPlayer=pz-e.z;
          const distPlayer=Math.hypot(dxPlayer,dzPlayer);
          const aggroDist=phase===8?13.5:24;
          if(!e.activated&&distPlayer<aggroDist)e.activated=true;
          if(phase===8&&!bossHudShownRef.current&&distPlayer<=13.0){
            bossHudShownRef.current=true;
            onBossHudVisible(true);
          }
          if(e.activated){
            if(phase===7&&e.dashTimer>0){
              e.dashTimer=Math.max(0,e.dashTimer-dt);
              if(distPlayer>1.45){
                const step=Math.min(distPlayer-1.45,e.dashSpeed*dt);
                e.x+=e.dashDirX*step;
                e.z+=e.dashDirZ*step;
              }
              group.rotation.y=THREE.MathUtils.damp(group.rotation.y,Math.atan2(e.dashDirX,e.dashDirZ),14,dt);
              if(e.dashTimer<=0){
                e.tailWhipTrigger+=1;
                e.biteCooldown=Math.max(e.biteCooldown,1.15);
                const postDist=Math.hypot(px-e.x,pz-e.z);
                if(player.current&&postDist<3.1&&rickHitCooldown.current<=0){
                  damageRick();
                  spawnGore(player.current.position.x,groundYAt(player.current.position.z)+1.0,player.current.position.z,12,3.6);
                }
                setEnemyVersion(v=>v+1);
              }
            }else if(e.spinTimer>0){
              const prevSpin=e.spinTimer;
              e.spinTimer=Math.max(0,e.spinTimer-dt);
              const spinStep=prevSpin-e.spinTimer;
              if(distPlayer>1.1){
                const step=Math.min(distPlayer-1.1,2.4*dt);
                e.x+=(dxPlayer/distPlayer)*step;
                e.z+=(dzPlayer/distPlayer)*step;
              }
              group.rotation.y+=phase===7?spinStep*((3*Math.PI*2)/1.35):dt*16.5;
              if(e.spinTimer<=0){
                e.spinCooldown=4.2;
                setEnemyVersion(v=>v+1);
              }
            }else if(phase===7&&e.dashCooldown<=0&&distPlayer>=4.2&&distPlayer<=24.0){
              const invDist=1/Math.max(0.001,distPlayer);
              e.dashDirX=dxPlayer*invDist;
              e.dashDirZ=dzPlayer*invDist;
              e.dashSpeed=THREE.MathUtils.clamp(distPlayer*1.05,6.2,9.6);
              e.dashTimer=0.42;
              e.dashCooldown=3.2;
              e.spitCooldown=Math.max(e.spitCooldown,1.35);
              setEnemyVersion(v=>v+1);
            }else{
              if(e.spinCooldown<=0&&distPlayer<(phase===7?6.8:7.5)){
                e.spinTimer=phase===7?1.35:1.9;
                e.spitCooldown=Math.max(e.spitCooldown,1.4);
                setEnemyVersion(v=>v+1);
              }else if(distPlayer>1.45){
                const walkSpd=phase===7?THREE.MathUtils.clamp(1.55+Math.max(0,distPlayer-2.2)*0.28,1.55,3.45):1.65;
                const step=Math.min(distPlayer-1.45,walkSpd*dt);
                e.x+=(dxPlayer/distPlayer)*step;
                e.z+=(dzPlayer/distPlayer)*step;
              }
              group.rotation.y=THREE.MathUtils.damp(group.rotation.y,Math.atan2(dxPlayer,dzPlayer),6,dt);
            }
          }
        }else{
          const dxPlayer=px-e.x,dzPlayer=pz-e.z;
          const distPlayer=Math.hypot(dxPlayer,dzPlayer);
          if(!e.activated&&distPlayer<20)e.activated=true;
          if(e.activated){
            if(distPlayer>0.95){
              const step=Math.min(distPlayer-0.95,1.35*dt);
              e.x+=(dxPlayer/distPlayer)*step;
              e.z+=(dzPlayer/distPlayer)*step;
            }
            group.rotation.y=THREE.MathUtils.damp(group.rotation.y,Math.atan2(dxPlayer,dzPlayer),6,dt);
          }
        }
        const logLift=phase===9?getForestEnemyLogLift(e.x,e.z):0;
        const enemyBaseY=phase===2?e.y:groundYAt(e.z);
        group.position.y=enemyBaseY+logLift+(e.dashTimer>0?0:e.kind==="crawler"?Math.abs(Math.sin(e.animation))*0.035:Math.sin(e.animation*2)*0.025);
      }
      // Spitters guard the mansion entrance in Phase 1, fire down the hallway/trail in Phases 3, 9 and 11, and the Bosses spit slime balls in Phases 7 and 8.
      if(((phase===1&&e.kind==="spitter"&&e.x>=52.5)||((phase===3||phase===11)&&e.kind==="spitter"&&(Math.abs(e.x)<6.1||phase===11))||(phase===9&&e.kind==="spitter"&&Math.abs(e.x-getForestTrailCenterX(e.z))<FOREST_TRAIL_HALF_WIDTH+1.2)||(phase===10&&e.kind==="spitter")||((phase===7||phase===8)&&e.boss&&e.spinTimer<=0&&e.dashTimer<=0))&&e.activated&&e.spitCooldown<=0){
        const dx=px-e.x,dz=pz-e.z,distance=Math.hypot(dx,dz);
        const minDist=phase===7||phase===8?2.4:3.2;
        const maxDist=phase===7?36:phase===8?18:14.5;
        if(distance>minDist&&distance<maxDist){
          const flight=0.82;
          const dirX=dx/Math.max(0.001,distance);
          const dirZ=dz/Math.max(0.001,distance);
          const mouthHeightOffset=e.kind==="crawler"?1.27:e.kind==="brute"?2.19:1.81;
          const isGiantBoss=(phase===7||phase===8)&&e.boss;
          const startX=e.x+(isGiantBoss?dirX*1.1:dirX*0.42);
          const startY=isGiantBoss?groundYAt(e.z)+(phase===8?3.2:4.16):groundYAt(e.z)+mouthHeightOffset;
          const startZ=e.z+(isGiantBoss?dirZ*1.1:dirZ*0.42);
          const targetY=groundYAt(pz)+0.08;
          spitProjectiles.current.push({
            id:nextEffectId.current++,x:startX,y:startY,z:startZ,
            vx:(px-startX)/flight,vy:(targetY-startY+4.9*flight*flight)/flight,
            vz:(pz-startZ)/flight,age:0
          });
          e.spitCooldown=isTpsStage?2.95:phase===7||phase===8?2.8:2.65;
          e.spitTrigger+=1;
          setEnemyVersion(v=>v+1);
        }
      }
      if(phase===5&&player.current){
        let prisonSpitTriggered=false;
        for(const cell of PHASE5_PRISON_CELLS){
          let st=phase5PrisonSpitState.current[cell.id];
          if(!st){
            st={cooldown:0,spittingPair:false,pairTimer:0,secondFired:false};
            phase5PrisonSpitState.current[cell.id]=st;
          }
          st.cooldown=Math.max(0,st.cooldown-dt);
          if(st.spittingPair){
            st.pairTimer-=dt;
            if(!st.secondFired&&st.pairTimer<=0){
              st.secondFired=true;
              st.spittingPair=false;
              st.cooldown=15.0;
              phase5PrisonSpitTriggers.current[cell.id]=(phase5PrisonSpitTriggers.current[cell.id]||0)+1;
              prisonSpitTriggered=true;
              const flight=0.76;
              const startX=cell.x;
              const startY=1.52;
              const startZ=-6.1;
              const targetX=THREE.MathUtils.clamp(px,cell.x-4.2,cell.x+4.2);
              const targetZ=THREE.MathUtils.clamp(pz,-5.8,5.2);
              const targetY=groundYAt(targetZ)+0.08;
              spitProjectiles.current.push({
                id:nextEffectId.current++,x:startX,y:startY,z:startZ,
                vx:(targetX-startX)/flight,vy:(targetY-startY+4.9*flight*flight)/flight,
                vz:(targetZ-startZ)/flight,age:0
              });
            }
          }else if(st.cooldown<=0&&Math.abs(px-cell.x)<=11.5&&Math.abs(pz-cell.z)<=10.0){
            st.secondFired=false;
            st.spittingPair=true;
            st.pairTimer=0.52;
            phase5PrisonSpitTriggers.current[cell.id]=(phase5PrisonSpitTriggers.current[cell.id]||0)+1;
            prisonSpitTriggered=true;
            const flight=0.76;
            const startX=cell.x;
            const startY=1.52;
            const startZ=-6.1;
            const targetX=THREE.MathUtils.clamp(px,cell.x-4.2,cell.x+4.2);
            const targetZ=THREE.MathUtils.clamp(pz,-5.8,5.2);
            const targetY=groundYAt(targetZ)+0.08;
            spitProjectiles.current.push({
              id:nextEffectId.current++,x:startX,y:startY,z:startZ,
              vx:(targetX-startX)/flight,vy:(targetY-startY+4.9*flight*flight)/flight,
              vz:(targetZ-startZ)/flight,age:0
            });
          }
        }
        if(prisonSpitTriggered)setPhase5SpitVersion(v=>v+1);
      }
      if(phase===10){
        e.x=THREE.MathUtils.clamp(e.x,-MAZE_ROOM_HALF_X+0.3,MAZE_ROOM_HALF_X-0.3);
        e.z=THREE.MathUtils.clamp(e.z,MAZE_ROOM_MIN_Z+0.3,MAZE_ROOM_MAX_Z-0.2);
      }else if(phase===11){
        const eRoom=getCorridorRoomAt(e.x,e.z);
        if(eRoom&&openedCorridorDoors.current.has(eRoom.id)){
          e.x=eRoom.side>0?THREE.MathUtils.clamp(e.x,5.5,9.2):THREE.MathUtils.clamp(e.x,-9.2,-5.5);
          if(Math.abs(e.x)<=7.05&&Math.abs(e.x)>=5.95){
            e.z=THREE.MathUtils.clamp(e.z,eRoom.z-0.5,eRoom.z+0.5);
          }else{
            e.z=THREE.MathUtils.clamp(e.z,eRoom.z-1.45,eRoom.z+1.45);
          }
        }else{
          e.x=THREE.MathUtils.clamp(e.x,-5.95,5.95);
          e.z=THREE.MathUtils.clamp(e.z,-38.0,28.5);
        }
      }else if(phase===3){
        // Allow enemies inside open bedrooms (|x| up to 8.1) to step through doorways into the doubled corridor
        if(Math.abs(e.x)>6.05){
          e.x=THREE.MathUtils.clamp(e.x,-8.1,8.1);
        }else{
          e.x=THREE.MathUtils.clamp(e.x,-6.05,6.05);
        }
        e.z=THREE.MathUtils.clamp(e.z,-38.0,28.5);
      }else if(phase===9){
        e.z=THREE.MathUtils.clamp(e.z,-50.2,29.0);
        const trailCx=getForestTrailCenterX(e.z);
        e.x=THREE.MathUtils.clamp(e.x,trailCx-7.5,trailCx+7.5);
      }else if(phase===1||phase===5||phase===6||phase===7||phase===8){
        const enemyDepthLimit=phase===1||phase===6?5.35:phase===7?8.2:phase===5||phase===8?6.8:1.35;
        const minEnemyX=phase===7?-21.5:phase===1?-45.0:-32.0;
        const maxEnemyX=phase===7?21.5:phase===1?82.0:65.0;
        e.x=THREE.MathUtils.clamp(e.x,minEnemyX,maxEnemyX);e.z=THREE.MathUtils.clamp(e.z,-enemyDepthLimit,enemyDepthLimit);
      }else{
        e.x=THREE.MathUtils.clamp(e.x,-15.5,15.5);e.z=THREE.MathUtils.clamp(e.z,-19.5,25.5);
      }
      group.position.x=e.x;group.position.z=e.z;
      const canReachPlayerVertically=canPhase2InteractWithEnemy(e);
      const contactDistance=player.current&&canReachPlayerVertically?Math.hypot(player.current.position.x-e.x,player.current.position.z-e.z):Infinity;
      const contactReach=(phase===7||phase===8)&&e.boss?(e.spinTimer>0?2.65:1.75):1.12;
      const attackTriggerReach=(phase===7||phase===8)&&e.boss?3.1:1.95;
      if(e.alive&&e.activated&&e.bodyState==="alive"&&e.knocked<=0&&e.dashTimer<=0&&e.biteCooldown<=0&&contactDistance<attackTriggerReach){
        e.biteTrigger+=1;
        e.biteCooldown=1.35;
        setEnemyVersion(v=>v+1);
      }
      if(rickHitCooldown.current<=0&&e.alive&&e.activated&&e.bodyState==="alive"&&contactDistance<contactReach){
        damageRick();
        if(player.current){
          const pushX=player.current.position.x-e.x,pushZ=player.current.position.z-e.z;
          const pushLength=Math.max(0.001,Math.hypot(pushX,pushZ));
          if(phase===9){
            const pushed=clampToForestTrail(player.current.position.x+pushX/pushLength*0.48,player.current.position.z+pushZ/pushLength*0.48);
            if(!isBlockedByForestLog(pushed.x,pushed.z,motion.current.jumpHeight)){
              player.current.position.x=pushed.x;
              player.current.position.z=pushed.z;
            }
          }else if(phase===11){
            const pnx=player.current.position.x+pushX/pushLength*0.48;
            const pnz=player.current.position.z+pushZ/pushLength*0.48;
            if(isPhase11Walkable(pnx,player.current.position.z,openedCorridorDoors.current))player.current.position.x=pnx;
            if(isPhase11Walkable(player.current.position.x,pnz,openedCorridorDoors.current))player.current.position.z=pnz;
          }else if(phase===2){
            const {onUpperGallery:pushOnUpper,onStair:pushOnStair}=getPhase2RickFloorState();
            const minX=pushOnStair?-2.85:pushOnUpper?-11.9:-15.1;
            const maxX=pushOnStair?2.85:pushOnUpper?11.9:15.1;
            const minZ=-17.25;
            const maxZ=pushOnUpper?-1.75:pushOnStair?5.55:28.4;
            player.current.position.x=THREE.MathUtils.clamp(player.current.position.x+pushX/pushLength*0.48,minX,maxX);
            player.current.position.z=THREE.MathUtils.clamp(player.current.position.z+pushZ/pushLength*0.48,minZ,maxZ);
          }else{
            const minX=phase===10?-MAZE_ROOM_HALF_X:phase===3?-5.95:phase===1||phase===5||phase===6||phase===8?-32.0:phase===7?-21.5:-15.5;
            const maxX=phase===10?MAZE_ROOM_HALF_X:phase===3?5.95:phase===1||phase===5||phase===6||phase===8?65.0:phase===7?21.5:15.5;
            const minZ=phase===10?MAZE_ROOM_MIN_Z:phase===3?-38.2:phase===4?-19.5:phase===7?-8.2:phase===5||phase===8?-6.8:-5.35;
            const maxZ=phase===10?MAZE_ROOM_MAX_Z:phase===3?29.1:phase===4?25.5:phase===7?8.2:phase===5||phase===8?6.8:5.35;
            player.current.position.x=THREE.MathUtils.clamp(player.current.position.x+pushX/pushLength*0.48,minX,maxX);
            player.current.position.z=THREE.MathUtils.clamp(player.current.position.z+pushZ/pushLength*0.48,minZ,maxZ);
          }
        }
      }
    });

    severedHeads.current.forEach((h)=>{
      const group=headGroups.current[h.id];
      if(!h.stuck){
        h.x+=h.vx*dt; h.y+=h.vy*dt; h.z+=h.vz*dt; h.vy-=9.8*dt;
        if(group){
          group.position.set(h.x,h.y,h.z);
          group.rotation.z+=dt*8;
        }
        if(h.z<=h.targetZ){
          h.z=h.targetZ;
          h.y=THREE.MathUtils.clamp(h.y,groundYAt(h.targetZ)+1.0,groundYAt(h.targetZ)+2.5);
          h.stuck=true;
          spawnGore(h.x,h.y,h.targetZ+0.08,14,4.0);
          setEnemyVersion(v=>v+1);
        }
      }else if(group){
        group.position.set(h.x,h.y,h.z);
        group.rotation.set(0,0,h.rotZ);
      }
    });

    effects.current.forEach((fx)=>{
      const group=effectGroups.current[fx.id];
      fx.age+=dt;fx.x+=fx.vx*dt;fx.y+=fx.vy*dt;fx.z+=fx.vz*dt;fx.vy-=9.8*dt;
      const fxFloor=groundYAt(fx.z)+0.06;
      if(fx.y<fxFloor){fx.y=fxFloor;fx.vy=0;fx.vx*=0.45;fx.vz*=0.45;}
      if(fx.x<=-25.0||fx.x>=61.5){fx.vx=0;fx.vy=0;fx.vz=0;}
      if(group){group.position.set(fx.x,fx.y,fx.z);if(fx.kind==="arm"){group.rotation.x+=dt*9;group.rotation.y+=dt*11;group.rotation.z+=dt*13;}else group.rotation.z+=dt*5;}
    });
    const beforeEffects=effects.current.length;
    effects.current=effects.current.filter(fx=>fx.age<2.8);
    if(effects.current.length!==beforeEffects)setEnemyVersion(v=>v+1);

    tracers.current.forEach((tr)=>{
      tr.age+=dt;
      const m=tracerGroups.current[tr.id];
      if(m){
        const mat=m.material as THREE.MeshBasicMaterial;
        mat.opacity=Math.max(0,1-tr.age/0.11);
      }
    });
    const beforeTracers=tracers.current.length;
    tracers.current=tracers.current.filter(tr=>tr.age<0.11);
    if(tracers.current.length!==beforeTracers)setEnemyVersion(v=>v+1);

    // Integrate the green glob with gravity to create a visible mouth-to-ground arc.
    let landedSpit=false;
    spitProjectiles.current.forEach(projectile=>{
      projectile.age+=dt;
      projectile.x+=projectile.vx*dt;
      projectile.y+=projectile.vy*dt;
      projectile.z+=projectile.vz*dt;
      projectile.vy-=9.8*dt;
      const projFloor=groundYAt(projectile.z)+0.08;
      const playerFloor=player.current?(phase===2?player.current.position.y:groundYAt(player.current.position.z)):0;
      if(spitHitCooldown.current<=0&&rickHitCooldown.current<=0&&player.current&&projectile.y<playerFloor+(motion.current.crouch?0.72:1.35)+motion.current.jumpHeight&&projectile.y>=playerFloor+motion.current.jumpHeight&&Math.hypot(projectile.x-player.current.position.x,projectile.z-player.current.position.z)<0.68){
        const hitX=player.current.position.x-projectile.x;
        const hitZ=player.current.position.z-projectile.z;
        const hitLength=Math.max(0.001,Math.hypot(hitX,hitZ));
        if(phase===3){
          player.current.position.x=THREE.MathUtils.clamp(player.current.position.x+hitX/hitLength*0.6,-5.95,5.95);
          player.current.position.z=THREE.MathUtils.clamp(player.current.position.z+hitZ/hitLength*0.6,-38.2,29.1);
        }else if(phase===11){
          const snx=player.current.position.x+hitX/hitLength*0.6;
          const snz=player.current.position.z+hitZ/hitLength*0.6;
          if(isPhase11Walkable(snx,player.current.position.z,openedCorridorDoors.current))player.current.position.x=snx;
          if(isPhase11Walkable(player.current.position.x,snz,openedCorridorDoors.current))player.current.position.z=snz;
        }else if(phase===9){
          const pushed=clampToForestTrail(player.current.position.x+hitX/hitLength*0.6,player.current.position.z+hitZ/hitLength*0.6);
          if(!isBlockedByForestLog(pushed.x,pushed.z,motion.current.jumpHeight)){
            player.current.position.x=pushed.x;
            player.current.position.z=pushed.z;
          }
        }else if(phase===7){
          player.current.position.x=THREE.MathUtils.clamp(player.current.position.x+hitX/hitLength*0.85,-21.5,21.5);
          player.current.position.z=THREE.MathUtils.clamp(player.current.position.z+hitZ/hitLength*0.85,-8.2,8.2);
        }else if(phase===10){
          player.current.position.x=THREE.MathUtils.clamp(player.current.position.x+hitX/hitLength*0.7,-MAZE_ROOM_HALF_X,MAZE_ROOM_HALF_X);
          player.current.position.z=THREE.MathUtils.clamp(player.current.position.z+hitZ/hitLength*0.7,MAZE_ROOM_MIN_Z,MAZE_ROOM_MAX_Z);
        }else if(phase===5||phase===8){
          player.current.position.x=THREE.MathUtils.clamp(player.current.position.x+hitX/hitLength*0.9,-32.0,65.0);
          player.current.position.z=THREE.MathUtils.clamp(player.current.position.z+hitZ/hitLength*0.9,-6.8,6.8);
        }else{
          const zLimit=phase===1||phase===6?5.35:phase===2?25.5:1.35;
          player.current.position.x=THREE.MathUtils.clamp(player.current.position.x+hitX/hitLength*0.9,-25.5,63.8);
          player.current.position.z=THREE.MathUtils.clamp(player.current.position.z+hitZ/hitLength*0.9,-zLimit,zLimit);
        }
        spitHitCooldown.current=2.0;
        damageRick();
        projectile.y=projFloor;
      }
      const mesh=spitGroups.current[projectile.id];
      if(mesh)mesh.position.set(projectile.x,Math.max(projFloor,projectile.y),projectile.z);
      if(projectile.y<=projFloor){
        spitSplashes.current.push({id:projectile.id,x:projectile.x,z:projectile.z,age:0});
        landedSpit=true;
      }
    });
    const activeSpits=spitProjectiles.current.filter(p=>p.y>groundYAt(p.z)+0.08&&p.age<2.2);
    if(activeSpits.length!==spitProjectiles.current.length)landedSpit=true;
    spitProjectiles.current=activeSpits;
    spitSplashes.current.forEach(splash=>{
      splash.age+=dt;
      const mesh=splashGroups.current[splash.id];
      if(mesh){
        mesh.position.set(splash.x,groundYAt(splash.z)+0.045,splash.z);
        const fadeScale=splash.age>3.65?THREE.MathUtils.clamp((4.0-splash.age)/0.35,0.05,1):1;
        const spread=(1+Math.min(1,splash.age*3)*0.55)*fadeScale;
        mesh.scale.set(spread,0.22*fadeScale,spread);
      }
      if(rickHitCooldown.current<=0&&player.current&&(phase!==2||!getPhase2RickFloorState().onUpperGallery&&player.current.position.y<0.45)&&motion.current.jumpHeight<0.35&&Math.hypot(splash.x-player.current.position.x,splash.z-player.current.position.z)<0.72){
        damageRick();
      }
    });
    // Atualiza objetos arremessáveis e partes de monstros.
    let throwableChanged=false;
    for(const item of throwableItems.current){
      if(item.held&&heldThrowable.current===item.id){
        const dir=attackDirection.current;const action=objectAction.current;
        const pickupLift=action?.kind==="pickup"?THREE.MathUtils.clamp(((motion.current.actionProgress??0)-0.48)/0.52,0,1):1;
        const handReach=action?.kind==="throw"?THREE.MathUtils.lerp(0.52,0.86,THREE.MathUtils.clamp((motion.current.actionProgress??0)/0.46,0,1)):0.52;
        item.x=player.current.position.x+dir.x*handReach-dir.z*0.12;
        item.y=groundYAt(player.current.position.z)+0.38+0.84*pickupLift+motion.current.jumpHeight;
        item.z=player.current.position.z+dir.z*handReach+dir.x*0.12;
      }else if(item.thrown){
        item.age+=dt;item.x+=item.vx*dt;item.y+=item.vy*dt;item.z+=item.vz*dt;
        item.vy-=10.5*dt;item.vx*=Math.max(0,1-dt*0.12);item.vz*=Math.max(0,1-dt*0.12);
        const hit=monstersReady?enemies.current.find(e=>{
          if(!e.alive)return false;
          const eFloor=phase===2?e.y:groundYAt(e.z);
          return Math.hypot(e.x-item.x,e.z-item.z)<((phase===7||phase===8)&&e.boss?1.85:e.boss?1.45:0.82)&&item.y>=eFloor-0.35&&item.y<eFloor+((phase===7||phase===8)&&e.boss?5.1:e.boss?3.8:2.15);
        }):undefined;
        if(hit){
          if(hit.boss){hit.health=Math.max(0,hit.health-(phase===7||phase===8?10:1));onBossHealth(hit.health,100);}
          else hit.health-=hit.kind==="brute"?1:2;
          hit.vx=item.vx*0.38;hit.vz=item.vz*0.38;hit.vy=2.1;hit.knocked=hit.boss?0.35:0.75;
          spawnGore(hit.x,(phase===2?hit.y:groundYAt(hit.z))+0.9,hit.z,10,3.8);
          if(hit.health<=0){if(hit.boss)onBossHealth(0,100);hit.alive=false;hit.bodyState="falling";addBloodPool(hit.x,hit.z,hit.boss?1.2:0.9);onKill();onScore(100);}
          item.thrown=false;item.age=99;throwableChanged=true;setEnemyVersion(v=>v+1);
        }else{const itemFloor=groundYAt(item.z)+0.18;if(item.y<=itemFloor){item.y=itemFloor;item.vy=0;item.vx*=0.25;item.vz*=0.25;if(item.age>0.8){item.thrown=false;item.age=99;}}}
        if(item.age>3.2){item.thrown=false;item.age=99;}
      }
      const itemGroup=throwableGroups.current[item.id];
      if(itemGroup){itemGroup.position.set(item.x,item.y,item.z);itemGroup.rotation.set(0,item.rotation+item.age*5,item.thrown?item.age*7:0);}
    }
    const throwableCount=throwableItems.current.length;
    throwableItems.current=throwableItems.current.filter(v=>v.age<99);
    if(throwableChanged||throwableCount!==throwableItems.current.length)setEnemyVersion(v=>v+1);
    const beforeSplashes=spitSplashes.current.length;
    spitSplashes.current=spitSplashes.current.filter(s=>s.age<4.0);
    if(landedSpit||beforeSplashes!==spitSplashes.current.length)setEnemyVersion(v=>v+1);

    if(phase===4&&!basementKeyCollected.current&&Math.hypot(player.current.position.x-4,player.current.position.z-11)<1.15){
      basementKeyCollected.current=true;spawnSparks(4,0.9,11);setEnemyVersion(v=>v+1);
    }
    if(phase===1){
      player.current.position.x=THREE.MathUtils.clamp(player.current.position.x,-23.35,63.8);
      player.current.position.z=THREE.MathUtils.clamp(player.current.position.z,-5.35,5.35);
      player.current.position.y=groundYAt(player.current.position.z,1);
      player.current.visible=true;
      if(player.current.position.x>=62.5){
        enterPhase2(false);
      }
    }else if(phase===2){
      const pxNow=player.current.position.x, pzNow=player.current.position.z;
      if(secretGardenOpen.current&&pxNow<=-17.75){
        player.current.position.x=THREE.MathUtils.clamp(pxNow,-46.5,15.1);
        player.current.position.z=THREE.MathUtils.clamp(pzNow,3.2,22.8);
      }else if(secretGardenOpen.current&&pxNow<-15.15){
        player.current.position.z=THREE.MathUtils.clamp(pzNow,11.15,14.85);
        player.current.position.x=THREE.MathUtils.clamp(pxNow,-46.5,15.1);
      }else{
        player.current.position.x=THREE.MathUtils.clamp(pxNow,-15.1,15.1);
        player.current.position.z=THREE.MathUtils.clamp(pzNow,-17.25,28.4);
      }
      const stairX=Math.abs(player.current.position.x);
      const stairZ=player.current.position.z;
      const onStair=upperDeckAccess.current&&stairX<=2.95&&stairZ>=-2.45&&stairZ<=5.55;
      const onUpperGallery=upperDeckAccess.current&&stairZ>=-17.25&&stairZ<=-1.75&&stairX<=12.0;
      if(onUpperGallery)player.current.position.y=3.5;
      else if(onStair)player.current.position.y=THREE.MathUtils.clamp((5.45-stairZ)/7.2,0,1)*3.5;
      else player.current.position.y=0;
      if(!onUpperGallery&&!onStair&&(stairZ>5.6||stairX>2.95))upperDeckAccess.current=false;
      const underUpperDeck=player.current.position.y<2.5&&stairX<=12.25&&stairZ>=-17.25&&stairZ<=-2.55;
      player.current.visible=!underUpperDeck;
      if(onUpperGallery&&stairX<=1.85&&stairZ<=-16.3){
        enterPhase3();
      }
    }else if(phase===3){
      player.current.position.x=THREE.MathUtils.clamp(player.current.position.x,-5.95,5.95);
      player.current.position.z=THREE.MathUtils.clamp(player.current.position.z,-38.2,29.1);
      player.current.position.y=0;
      player.current.visible=true;
      if(!phase3ClearedSent.current&&player.current.position.z<=-37.1&&Math.abs(player.current.position.x)<=2.2){
        phase3ClearedSent.current=true;enterPhase4();
      }
    }else if(phase===11){
      if(Math.abs(player.current.position.x)<=5.95){
        player.current.position.x=THREE.MathUtils.clamp(player.current.position.x,-5.95,5.95);
        player.current.position.z=THREE.MathUtils.clamp(player.current.position.z,-38.2,29.1);
      }
      player.current.position.y=0;
      player.current.visible=true;
      if(!phase3ClearedSent.current&&player.current.position.z<=-37.1&&Math.abs(player.current.position.x)<=2.2){
        phase3ClearedSent.current=true;
        onPhase3Clear?.();
      }
    }else if(phase===9){
      const resolved=resolveForestLogOverlap(player.current.position.x,player.current.position.z,motion.current.jumpHeight);
      player.current.position.x=resolved.x;
      player.current.position.z=resolved.z;
      player.current.position.y=0;
      player.current.visible=true;
      if(!phase3ClearedSent.current&&player.current.position.z<=-49.2){
        phase3ClearedSent.current=true;
        onPhase3Clear?.();
      }
    }else if(phase===10){
      player.current.position.x=THREE.MathUtils.clamp(player.current.position.x,-MAZE_ROOM_HALF_X,MAZE_ROOM_HALF_X);
      player.current.position.z=THREE.MathUtils.clamp(player.current.position.z,MAZE_ROOM_MIN_Z,MAZE_ROOM_MAX_Z);
      player.current.position.y=0;
      player.current.visible=true;

      mazeTransitionCooldownRef.current=Math.max(0,mazeTransitionCooldownRef.current-dt);
      if(!mazeTimeUpSentRef.current&&!phase3ClearedSent.current){
        mazeTimeRemainingRef.current=Math.max(0,mazeTimeRemainingRef.current-dt);
        if(mazeTimeRemainingRef.current<=0){
          mazeTimeUpSentRef.current=true;
          onMazeTimeUp();
        }
      }

      const currentRoom=MAZE_ROOMS[mazeRoomIdRef.current];
      const aliveCount=enemies.current.filter(e=>e.alive).length;
      if(!mazeRoomClearedRef.current&&monstersReady&&aliveCount===0){
        clearedMazeRoomsRef.current.add(mazeRoomIdRef.current);
        mazeRoomClearedRef.current=true;
        setMazeRoomCleared(true);
      }

      const secLeft=Math.ceil(mazeTimeRemainingRef.current);
      const rpxNow=player.current.position.x, rpzNow=player.current.position.z;
      const visitedCount=visitedMazeRoomsRef.current.size;
      const clearedCount=clearedMazeRoomsRef.current.size;
      const prevHud=lastMazeHudRef.current;
      const movedForMap=!prevHud||Math.hypot(rpxNow-prevHud.px,rpzNow-prevHud.pz)>0.28;
      if(!prevHud||prevHud.sec!==secLeft||prevHud.room!==mazeRoomIdRef.current||prevHud.alive!==aliveCount||prevHud.cleared!==mazeRoomClearedRef.current||prevHud.visitedCount!==visitedCount||prevHud.clearedCount!==clearedCount||movedForMap){
        lastMazeHudRef.current={sec:secLeft,room:mazeRoomIdRef.current,alive:aliveCount,cleared:mazeRoomClearedRef.current,visitedCount,clearedCount,px:rpxNow,pz:rpzNow};
        onMazeHudUpdate({
          roomId:mazeRoomIdRef.current,
          timeRemaining:secLeft,
          roomName:currentRoom.name,
          floorLabel:currentRoom.floorLabel,
          enemiesAlive:aliveCount,
          roomCleared:mazeRoomClearedRef.current,
          visitedRooms:Array.from(visitedMazeRoomsRef.current),
          clearedRooms:Array.from(clearedMazeRoomsRef.current),
          playerPos:{x:rpxNow,z:rpzNow},
          exits:currentRoom.portals.map(p=>({label:p.label,type:p.type,isExit:p.targetRoom==="EXIT"})),
        });
      }

      if(mazeRoomClearedRef.current&&mazeTransitionCooldownRef.current<=0&&!phase3ClearedSent.current&&!mazeTimeUpSentRef.current){
        const rpx=player.current.position.x, rpz=player.current.position.z;
        for(const portal of currentRoom.portals){
          let hitPortal=false;
          if(portal.type==="door-left")hitPortal=rpx<=-7.45&&Math.abs(rpz-portal.z)<=1.55;
          else if(portal.type==="door-right")hitPortal=rpx>=7.45&&Math.abs(rpz-portal.z)<=1.55;
          else if(portal.type==="door-back")hitPortal=rpz<=-5.25&&Math.abs(rpx-portal.x)<=1.55;
          else if(portal.type==="ladder-up")hitPortal=Math.hypot(rpx-portal.x,rpz-(-5.15))<=1.28;
          else if(portal.type==="hole-down")hitPortal=Math.hypot(rpx-portal.x,rpz-portal.z)<=1.05;
          if(hitPortal){
            if(portal.targetRoom==="EXIT"){
              phase3ClearedSent.current=true;
              onPhase3Clear?.();
            }else{
              enterMazeRoom(portal.targetRoom,portal.spawnX,portal.spawnZ,portal.spawnFacing);
            }
            break;
          }
        }
      }
    }else if(phase===4){
      player.current.position.x=THREE.MathUtils.clamp(player.current.position.x,-5.35,5.35);
      player.current.position.z=THREE.MathUtils.clamp(player.current.position.z,-19.0,19.0);
      player.current.position.y=0;player.current.visible=true;
      if(monstersReady&&player.current.position.z<=-18.3&&Math.abs(player.current.position.x)<2.4&&basementKeyCollected.current&&!enemies.current.some(e=>e.boss&&e.alive))enterPhase5();
    }else{
      const depthLimit=phase===6?5.35:phase===5||phase===8?6.8:8.2;
      const phase6HalfW=5.4*(size.width>0?size.width/Math.max(1,size.height):16/9);
      const minProgressX=phase===6?Math.max(-32.0,camera.position.x-phase6HalfW+0.75):phase===7?-21.5:-32.0;
      player.current.position.x=THREE.MathUtils.clamp(player.current.position.x,minProgressX,phase===7?21.5:65.0);
      player.current.position.z=THREE.MathUtils.clamp(player.current.position.z,-depthLimit,depthLimit);
      player.current.position.y=phase===6||phase===7?groundYAt(player.current.position.z):0;player.current.visible=true;
      if(phase===5&&player.current.position.x>=63.5)enterPhase6();
      if(monstersReady&&phase===7&&!enemies.current.some(e=>e.boss&&e.alive)){enterPhase8();}
      if(monstersReady&&phase===6&&player.current.position.x>=63.5&&!phase3ClearedSent.current){phase3ClearedSent.current=true;onPhase3Clear?.();}
      if(monstersReady&&phase===8&&player.current.position.x>=63.5&&!enemies.current.some(e=>e.boss&&e.alive)&&!phase3ClearedSent.current){phase3ClearedSent.current=true;onPhase3Clear?.();}
    }

    const shielded=rickHitCooldown.current>0;
    if(rickBodyRef.current){
      rickBodyRef.current.visible=!shielded||Math.floor(rickHitCooldown.current*14)%2===0;
    }
    if(rickShieldRef.current){
      rickShieldRef.current.visible=shielded;
      if(shielded){
        const fadeOut=THREE.MathUtils.clamp(rickHitCooldown.current/0.35,0,1);
        const pulse=1+Math.sin(rickHitCooldown.current*18)*0.045;
        rickShieldRef.current.scale.setScalar(pulse);
        if(rickShieldMatRef.current)rickShieldMatRef.current.opacity=0.22*fadeOut;
        if(rickShieldRingMatRef.current)rickShieldRingMatRef.current.opacity=0.72*fadeOut;
        if(rickShieldRingRef.current)rickShieldRingRef.current.rotation.z+=dt*4.5;
      }
    }

    const targetX=player.current.position.x;
    const targetZ=player.current.position.z;
    const playerHeight=player.current.position.y;
    const zoomActive=phase===2||phase===7;
    const hdPhase2ZoomActive=phase===2;
    if(zoomActive){
      hdZoomCurrent.current=THREE.MathUtils.damp(hdZoomCurrent.current,zoomTargetRef.current,10,dt);
    }else{
      hdZoomCurrent.current=1;
    }

    if(isTpsStage){
      const ads=tpsAimRef.current.ads;
      const fwdX=-Math.sin(tpsYaw.current), fwdZ=-Math.cos(tpsYaw.current);
      const rightX=Math.cos(tpsYaw.current), rightZ=-Math.sin(tpsYaw.current);
      const isLocked=!!activeLockedEnemy;
      const playerRoom11=phase===11?getCorridorRoomAt(targetX,targetZ):null;
      const inBedroom11=!!playerRoom11&&Math.abs(targetX)>6.05;
      const camDist=inBedroom11?(ads?1.45:2.0):(isLocked?(ads?2.1:3.55):(ads?1.88:3.18));
      const shoulderOffset=inBedroom11?(ads?0.36:0.44):(isLocked?(ads?0.56:0.92):(ads?0.54:0.72));
      const camHeight=(ads?1.66:isLocked?2.05:1.88)+playerHeight+motion.current.jumpHeight*0.65;

      const rawCamX=targetX-fwdX*camDist+rightX*shoulderOffset;
      const rawCamZ=targetZ-fwdZ*camDist+rightZ*shoulderOffset;
      let desiredCamZ=phase===9?THREE.MathUtils.clamp(rawCamZ,-51.2,32.0):THREE.MathUtils.clamp(rawCamZ,-38.6,29.4);
      const trailCamCenter=phase===9?getForestTrailCenterX(desiredCamZ):0;
      let desiredCamX=rawCamX;
      if(phase===11){
        const activeRoom=playerRoom11??getCorridorRoomAt(rawCamX,desiredCamZ);
        if(activeRoom&&openedCorridorDoors.current.has(activeRoom.id)){
          const minCamX=activeRoom.side<0?-9.45:-6.15;
          const maxCamX=activeRoom.side>0?9.45:6.15;
          desiredCamX=THREE.MathUtils.clamp(rawCamX,minCamX,maxCamX);
          if(Math.abs(desiredCamX)>6.05){
            desiredCamZ=THREE.MathUtils.clamp(desiredCamZ,activeRoom.z-1.62,activeRoom.z+1.62);
          }
        }else{
          desiredCamX=THREE.MathUtils.clamp(rawCamX,-6.18,6.18);
        }
      }else{
        const camHalfX=phase===9?FOREST_TRAIL_HALF_WIDTH+0.65:6.18;
        desiredCamX=THREE.MathUtils.clamp(rawCamX,trailCamCenter-camHalfX,trailCamCenter+camHalfX);
      }
      const desiredCamY=THREE.MathUtils.clamp(camHeight-Math.sin(tpsPitch.current)*(ads?0.55:0.9),0.72,4.15);

      perspCamRef.position.x=THREE.MathUtils.damp(perspCamRef.position.x,desiredCamX,16,dt);
      perspCamRef.position.y=THREE.MathUtils.damp(perspCamRef.position.y,desiredCamY,16,dt);
      perspCamRef.position.z=THREE.MathUtils.damp(perspCamRef.position.z,desiredCamZ,16,dt);
      perspCamRef.fov=THREE.MathUtils.damp(perspCamRef.fov,ads?42:isLocked?54:56,14,dt);
      if(size.width>0){
        perspCamRef.aspect=size.width/Math.max(1,size.height);
      }
      perspCamRef.updateProjectionMatrix();

      let lookX=targetX+fwdX*18+rightX*(ads?0.24:0.35);
      let lookZ=targetZ+fwdZ*18+rightZ*(ads?0.24:0.35);
      let lookY=(ads?1.42:1.46)+playerHeight+Math.sin(tpsPitch.current)*18+tpsRecoil.current*1.4;
      if(activeLockedEnemy){
        const lm=getEnemyLockMetrics(activeLockedEnemy);
        const distT=Math.hypot(activeLockedEnemy.x-targetX,activeLockedEnemy.z-targetZ);
        const blend=THREE.MathUtils.clamp((distT-0.8)/2.2,0.35,1);
        lookX=THREE.MathUtils.lerp(lookX,activeLockedEnemy.x,blend);
        lookZ=THREE.MathUtils.lerp(lookZ,activeLockedEnemy.z,blend);
        lookY=THREE.MathUtils.lerp(lookY,lm.y+tpsRecoil.current*0.5,blend);

        if(lockReticleRef.current){
          lockReticleRef.current.visible=true;
          lockReticleRef.current.position.set(activeLockedEnemy.x,lm.y,activeLockedEnemy.z);
          lockReticleRef.current.lookAt(perspCamRef.position);
          const pulse=1+Math.sin(performance.now()*0.008)*0.08;
          lockReticleRef.current.scale.setScalar(pulse*(activeLockedEnemy.kind==="brute"?1.28:1.0));
          if(lockReticleOuterRef.current)lockReticleOuterRef.current.rotation.z+=dt*2.4;
        }
        if(lockFloorRingRef.current){
          lockFloorRingRef.current.visible=true;
          lockFloorRingRef.current.position.set(activeLockedEnemy.x,0.032,activeLockedEnemy.z);
          const floorPulse=1+Math.sin(performance.now()*0.006)*0.07;
          lockFloorRingRef.current.scale.setScalar(floorPulse*(activeLockedEnemy.kind==="brute"?1.35:1.0));
        }
        if(lockTetherRef.current){
          const startPos=new THREE.Vector3(targetX,1.12+playerHeight+motion.current.jumpHeight*0.5,targetZ);
          const endPos=new THREE.Vector3(activeLockedEnemy.x,lm.y,activeLockedEnemy.z);
          const segLen=startPos.distanceTo(endPos);
          if(segLen>0.35){
            lockTetherRef.current.visible=true;
            lockTetherRef.current.position.copy(startPos).lerp(endPos,0.5);
            const dir=endPos.clone().sub(startPos).normalize();
            lockTetherRef.current.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),dir);
            lockTetherRef.current.scale.set(1,segLen,1);
          }else{
            lockTetherRef.current.visible=false;
          }
        }
      }else{
        if(lockReticleRef.current)lockReticleRef.current.visible=false;
        if(lockFloorRingRef.current)lockFloorRingRef.current.visible=false;
        if(lockTetherRef.current)lockTetherRef.current.visible=false;
      }
      perspCamRef.up.set(0,1,0);
      perspCamRef.lookAt(lookX,lookY,lookZ);

      if(phase===11&&flashlightSpotRef.current){
        perspCamRef.getWorldDirection(flashCamDirVec).normalize();
        const aimDist=14;
        const aimX=perspCamRef.position.x+flashCamDirVec.x*aimDist;
        const aimY=perspCamRef.position.y+flashCamDirVec.y*aimDist+tpsRecoil.current*0.55;
        const aimZ=perspCamRef.position.z+flashCamDirVec.z*aimDist;
        const flashX=targetX+fwdX*0.36+rightX*0.26;
        const flashY=playerHeight+motion.current.jumpHeight+1.30+Math.sin(tpsPitch.current)*0.24;
        const flashZ=targetZ+fwdZ*0.36+rightZ*0.26;

        flashlightSpotRef.current.position.set(flashX,flashY,flashZ);
        flashlightTargetObj.position.set(aimX,aimY,aimZ);
        flashlightTargetObj.updateMatrixWorld();
        flashlightSpotRef.current.target=flashlightTargetObj;
        flashlightSpotRef.current.angle=THREE.MathUtils.damp(flashlightSpotRef.current.angle,ads?0.25:0.35,12,dt);
        flashlightSpotRef.current.intensity=THREE.MathUtils.damp(flashlightSpotRef.current.intensity,ads?145:110,12,dt);
        if(flashlightFillRef.current){
          flashlightFillRef.current.position.set(flashX+fwdX*0.25,flashY,flashZ+fwdZ*0.25);
        }
        const horizAim=Math.atan2(-(aimX-flashX),-(aimZ-flashZ));
        const aimYawDiff=Math.atan2(Math.sin(horizAim-tpsYaw.current),Math.cos(horizAim-tpsYaw.current));
        motion.current.shotgunAimYaw=THREE.MathUtils.clamp(aimYawDiff,-0.45,0.45);
        motion.current.shotgunAimPitch=THREE.MathUtils.clamp(tpsPitch.current+tpsRecoil.current*0.8,-0.55,0.55);
      }

      const isPhase3=phase===3||phase===9||phase===11;
      const nextHud:TpsHudState={
        ammo:tpsAmmo.current,
        maxAmmo:TPS_MAG_SIZE,
        reloading:tpsReloadTimer.current>0,
        ads,
        hitMarker:hitMarkerKind.current,
        lockedTarget:!!activeLockedEnemy,
        lockedTargetKind:activeLockedEnemy?.kind??null,
        isFiring:isPhase3&&motion.current.attackTime>0,
      };
      if(
        nextHud.ammo!==lastTpsHud.current.ammo||
        nextHud.reloading!==lastTpsHud.current.reloading||
        nextHud.ads!==lastTpsHud.current.ads||
        nextHud.hitMarker!==lastTpsHud.current.hitMarker||
        nextHud.lockedTarget!==lastTpsHud.current.lockedTarget||
        nextHud.lockedTargetKind!==lastTpsHud.current.lockedTargetKind||
        nextHud.isFiring!==lastTpsHud.current.isFiring
      ){
        lastTpsHud.current=nextHud;
        onTpsHudUpdate(nextHud);
      }
    }else if(phase===10){
      const aspect10=size.width>0?size.width/Math.max(1,size.height):16/9;
      const followX10=aspect10<1.35?0.62:0.28;
      const camX10=targetX*followX10;
      const camZ10=targetZ*0.22+11.4;
      camera.position.set(camX10,11.4+playerHeight,camZ10);
      camera.up.set(0,1,0);
      camera.lookAt(camX10,0.85+playerHeight,targetZ*0.22-0.85);
    }else if(phase===1||phase===5||phase===6||phase===7||phase===8){
      const aspect=size.width>0?size.width/Math.max(1,size.height):16/9;
      const zoomedHalfH=8.6/THREE.MathUtils.clamp(hdZoomCurrent.current,0.55,2.4);
      const phase7MaxCamX=Math.max(0,22.8-zoomedHalfH*aspect);
      const cameraTargetX=phase===6?Math.max(camera.position.x,targetX):phase===7?THREE.MathUtils.clamp(targetX,-phase7MaxCamX,phase7MaxCamX):targetX;
      camera.position.x=THREE.MathUtils.damp(camera.position.x,cameraTargetX,phase===7?6:3.8,dt);
      camera.position.z=phase===7?11.8:18;
      camera.position.y=phase===7?9.4:4.6;
      camera.lookAt(camera.position.x,phase===7?1.6:3.2,phase===7?THREE.MathUtils.clamp(targetZ*0.2,-1.4,1.4):0);
    }else if(hdPhase2ZoomActive){
      const zoomLevel=THREE.MathUtils.clamp(hdZoomCurrent.current,0.55,2.4);
      const focus=THREE.MathUtils.clamp((zoomLevel-1)/1.4,0,1);
      const camY=THREE.MathUtils.lerp(8.4,5.6,focus)+playerHeight;
      const camZ=targetZ+THREE.MathUtils.lerp(6.8,5.0,focus);
      const lookY=THREE.MathUtils.lerp(1.7,1.28,focus)+playerHeight;
      const lookZ=targetZ-THREE.MathUtils.lerp(2.6,0.35,focus);
      camera.position.set(targetX,camY,camZ);
      camera.up.set(0,1,0);
      camera.lookAt(targetX,lookY,lookZ);
    }else{
      camera.position.set(targetX,8.4+playerHeight,targetZ+6.8);
      camera.up.set(0,1,0);
      camera.lookAt(targetX,1.7+playerHeight,targetZ-2.6);
    }
    if(!isTpsStage&&size.width>0){const aspect=size.width>0?size.width/Math.max(1,size.height):16/9;const baseHalfH=(phase===1||phase===5||phase===6||phase===8)?5.4:phase===7?8.6:phase===10?7.2:7.4;const halfH=zoomActive?baseHalfH/THREE.MathUtils.clamp(hdZoomCurrent.current,0.55,2.4):baseHalfH;const ortho=camera as THREE.OrthographicCamera;ortho.zoom=1;ortho.left=-halfH*aspect;ortho.right=halfH*aspect;ortho.top=halfH;ortho.bottom=-halfH;ortho.updateProjectionMatrix();}
  });

  return <group>
    <color attach="background" args={[phase===11?"#020203":phase===9?"#090d0a":"#08070a"]}/>
    {phase===11&&<fogExp2 attach="fog" args={["#020203",0.045]}/>}
    <ambientLight intensity={phase===11?0.02:phase===9?0.74:0.78}/>
    <directionalLight position={[-6,12,10]} intensity={phase===11?0:phase===9?0.85:phase===3?0.65:1.55} castShadow={!isTpsStage&&!isMobileMode()} shadow-mapSize={isMobileMode()?[1024,1024]:[2048,2048]}/>
    <pointLight position={[10,5,3]} intensity={phase===11?0:0.45} color="#8d3330"/>
    {isTpsStage&&<>
      <hemisphereLight args={phase===11?["#181822","#040406",0.035]:phase===9?["#8eb49a","#182016",0.82]:["#f2cbb8","#241412",0.78]}/>
      {phase===3&&[20,6,-8,-22,-35].map(lz=>(
        <pointLight key={`corridor-light-${lz}`} position={[0,3.65,lz]} intensity={18} distance={24} decay={1.55} color="#ffb37e"/>
      ))}
      {phase===11&&<>
        <primitive object={flashlightTargetObj}/>
        <spotLight
          ref={flashlightSpotRef}
          position={[0.26,1.3,25.6]}
          color="#fff2d6"
          intensity={110}
          distance={38}
          angle={0.35}
          penumbra={0.38}
          decay={1.25}
          castShadow={!isMobileMode()}
          shadow-mapSize={[1024,1024]}
          shadow-bias={-0.0005}
        />
        <pointLight ref={flashlightFillRef} position={[0.26,1.3,25.4]} color="#ffe7c2" intensity={1.6} distance={2.8} decay={1.6}/>
      </>}
      {phase===9&&FOREST_LANTERNS.filter((_,idx)=>idx%2===0).map(lan=>{
        const cx=getForestTrailCenterX(lan.z);
        const {rx}=getForestTrailFrame(lan.z);
        return <pointLight key={`forest-light-${lan.z}`} position={[cx+lan.side*rx*2.9,2.45,lan.z]} intensity={16} distance={26} decay={1.45} color="#ffaa6e"/>;
      })}
      <group ref={lockReticleRef} visible={false}>
        <group ref={lockReticleOuterRef}>
          <mesh>
            <ringGeometry args={[0.42,0.49,4]}/>
            <meshBasicMaterial color="#ffd166" transparent opacity={0.95} side={THREE.DoubleSide} depthTest={false}/>
          </mesh>
          <mesh rotation={[0,0,Math.PI/4]}>
            <ringGeometry args={[0.56,0.61,4]}/>
            <meshBasicMaterial color="#ff4b54" transparent opacity={0.9} side={THREE.DoubleSide} depthTest={false}/>
          </mesh>
        </group>
        <mesh>
          <circleGeometry args={[0.08,12]}/>
          <meshBasicMaterial color="#ff4b54" transparent opacity={0.92} side={THREE.DoubleSide} depthTest={false}/>
        </mesh>
      </group>
      <mesh ref={lockFloorRingRef} rotation={[-Math.PI/2,0,0]} visible={false}>
        <ringGeometry args={[0.68,0.82,32]}/>
        <meshBasicMaterial color="#ffd166" transparent opacity={0.78} side={THREE.DoubleSide} depthWrite={false}/>
      </mesh>
      <mesh ref={lockTetherRef} visible={false}>
        <cylinderGeometry args={[0.014,0.014,1,6]}/>
        <meshBasicMaterial color="#ffd166" transparent opacity={0.42} depthWrite={false}/>
      </mesh>
    </>}
    {phase===1?<><Exterior/><MansionEntranceArch/></>:phase===2?<MansionRoom player={player} secretGardenOpen={secretGardenOpen.current} brokenHallFurniture={brokenHallFurniture.current}/>:phase===3||phase===11?<MansionCorridor3 openedDoorsRef={openedCorridorDoors} darkMode={phase===11}/>:phase===4?<MansionBasement/>:phase===5?<><UndergroundDungeon/><DungeonPrisonCells characterMode={characterMode} spitTriggers={phase5PrisonSpitTriggers.current}/></>:phase===6?<HauntedCemetery destroyedGraves={destroyedGraves.current} fallenMonsters={fallenTreeMonsters}/>:phase===7?<CaveBossArena/>:phase===9?<ForestTrail9/>:phase===10?<MansionMaze10 roomId={mazeRoomId} portalsVisible={mazeRoomCleared}/>:<AbandonedLaboratory/>}
    <mesh ref={clickMoveMarkerRef} rotation={[-Math.PI/2,0,0]} visible={false}>
      <ringGeometry args={[0.24,0.4,24]}/>
      <meshBasicMaterial color="#ffd166" transparent opacity={0.85} side={THREE.DoubleSide}/>
    </mesh>
    {phase===4&&!basementKeyCollected.current&&<group position={[4,0.7,11]}><mesh rotation={[Math.PI/2,0,0]}><torusGeometry args={[0.28,0.055,8,18]}/><meshStandardMaterial color="#d9b44e" metalness={0.72} roughness={0.25} emissive="#6d4a12" emissiveIntensity={0.55}/></mesh><mesh position={[0,-0.22,0]} rotation={[0,0,Math.PI/2]}><cylinderGeometry args={[0.035,0.035,0.55,8]}/><meshStandardMaterial color="#c8a044" metalness={0.72}/></mesh><pointLight intensity={0.8} distance={3} color="#e4b84d"/></group>}
    {phase===1&&<group position={[-24,groundYAt(0,1),0]}><mesh position={[0,0.008,0]} rotation={[-Math.PI/2+CEMETERY_SLOPE_RAD,0,0]}><ringGeometry args={[0.48,0.56,32]}/><meshBasicMaterial color="#7d342d"/></mesh></group>}
    <group ref={player}>
      <group ref={rickBodyRef}>{characterMode==="ultra"
        ? <Suspense fallback={<RickTaylorCharacter motion={motion.current} equippedWeapon={equipped} phase={phase}/>}><RickTaylorCharacterUltra motion={motion.current} equippedWeapon={equipped} phase={phase} onReady={()=>{ultraReadyRef.current=true;}}/></Suspense>
        : characterMode==="high"
        ? <Suspense fallback={<RickTaylorCharacter motion={motion.current} equippedWeapon={equipped} phase={phase}/>}><RickTaylorCharacter3DHDPlayer motion={motion.current} equippedWeapon={equipped} phase={phase}/></Suspense>
        : <RickTaylorCharacter motion={motion.current} equippedWeapon={equipped} phase={phase}/>}</group>
      <group ref={rickShieldRef} position={[0,1.08,0]} visible={false}>
        <mesh>
          <sphereGeometry args={[0.96,24,18]}/>
          <meshBasicMaterial ref={rickShieldMatRef} color="#4ce6ff" transparent opacity={0.22} depthWrite={false} side={THREE.DoubleSide}/>
        </mesh>
        <mesh ref={rickShieldRingRef} rotation={[Math.PI/2,0,0]}>
          <torusGeometry args={[0.98,0.032,8,32]}/>
          <meshBasicMaterial ref={rickShieldRingMatRef} color="#a4f5ff" transparent opacity={0.72} depthWrite={false}/>
        </mesh>
      </group>
    </group>

    {bloodPools.current.map(pool=>(
      <mesh key={`pool-${pool.id}`} position={[pool.x,phase===1||phase===6||phase===7?groundYAt(pool.z)+0.006:0.022,pool.z]} rotation={[phase===1||phase===6||phase===7?-Math.PI/2+CEMETERY_SLOPE_RAD:-Math.PI/2,0,0]}>
        <circleGeometry args={[pool.radius,18]}/>
        <meshStandardMaterial color="#4e060e" roughness={0.25}/>
      </mesh>
    ))}

    {(characterMode!=="ultra"||phase===7||ultraMonstersReady)&&enemies.current.map((e)=>(e.alive||e.bodyState!=="alive")&&(phase!==1||e.id>14||initialEnemiesVisible)&&<group key={e.id} ref={node=>{enemyGroups.current[e.id]=node;}} position={[e.x,e.y,e.z]} rotation={e.bodyState==="treeDrop"?[0,0,e.stickRot]:undefined} scale={e.boss?(phase===7?1.794:phase===8?1.38:2.15):1}>
      {phase===8&&e.boss?(characterMode==="ultra"?<Suspense fallback={<DoctorWestBoss animation={e.animation} fallen={e.bodyState==="fallen"||e.bodyState==="grabFallen"||e.bodyState==="macheteFalling"||e.bodyState==="grabMelting"||e.bodyState==="macheteMelting"||e.bodyState==="slimeMelting"}/>}><MonsterCharacterUltra kind="brute" modelUrl="/splatter-boss1.glb" headless={e.headless} missingArm={e.severedArm} missingLeg={e.bodyState==="wallStuck"} brokenHead={e.bodyState==="wallStuck"} pinned={e.bodyState==="wallStuck"} animation={e.animation} moving={e.alive&&(e.activated||Math.abs(e.vx)>0.08||Math.abs(e.vz)>0.08)} fallen={e.bodyState==="fallen"||e.bodyState==="grabFallen"||e.bodyState==="grabInvertFallen"||e.bodyState==="macheteFalling"||e.bodyState==="grabMelting"||e.bodyState==="macheteMelting"||e.bodyState==="slimeMelting"} dissolve={e.bodyState==="grabMelting"?THREE.MathUtils.clamp(e.grabTimer/1.05,0,1):e.bodyState==="macheteMelting"?THREE.MathUtils.clamp(e.grabTimer/0.92,0,1):e.bodyState==="slimeMelting"?THREE.MathUtils.clamp(e.grabTimer/1.35,0,1):0} attackPulse={e.knocked>0?THREE.MathUtils.clamp(e.knocked/0.65,0,1):e.bodyState==="grabLift"||e.bodyState==="grabThrown"||e.bodyState==="grabInvertLift"||e.bodyState==="grabInvertSlam"||e.bodyState==="wallFlying"?1:0} biteTrigger={e.biteTrigger} spitTrigger={e.spitTrigger} spinning={e.spinTimer>0}/></Suspense>:<Boss1LowPolyCharacter hurt={e.health<60} headless={e.headless} missingArm={e.severedArm} missingLeg={e.bodyState==="wallStuck"} brokenHead={e.bodyState==="wallStuck"} pinned={e.bodyState==="wallStuck"} animation={e.animation} moving={e.alive&&(e.activated||Math.abs(e.vx)>0.08||Math.abs(e.vz)>0.08)} fallen={e.bodyState==="fallen"||e.bodyState==="grabFallen"||e.bodyState==="grabInvertFallen"||e.bodyState==="macheteFalling"||e.bodyState==="grabMelting"||e.bodyState==="macheteMelting"||e.bodyState==="slimeMelting"} dissolve={e.bodyState==="grabMelting"?THREE.MathUtils.clamp(e.grabTimer/1.05,0,1):e.bodyState==="macheteMelting"?THREE.MathUtils.clamp(e.grabTimer/0.92,0,1):e.bodyState==="slimeMelting"?THREE.MathUtils.clamp(e.grabTimer/1.35,0,1):0} attackPulse={e.knocked>0?THREE.MathUtils.clamp(e.knocked/0.65,0,1):e.bodyState==="grabLift"||e.bodyState==="grabThrown"||e.bodyState==="grabInvertLift"||e.bodyState==="grabInvertSlam"||e.bodyState==="wallFlying"?1:0} biteTrigger={e.biteTrigger} spitTrigger={e.spitTrigger} spinning={e.spinTimer>0}/>):phase===8?(characterMode==="ultra"?<Suspense fallback={null}><MonsterCharacterUltra kind={e.kind} headless={e.headless} missingArm={e.severedArm} missingLeg={e.bodyState==="wallStuck"} brokenHead={e.bodyState==="wallStuck"} pinned={e.bodyState==="wallStuck"} animation={e.animation} moving={e.alive&&(e.activated||Math.abs(e.vx)>0.08||Math.abs(e.vz)>0.08)} fallen={e.bodyState==="fallen"||e.bodyState==="grabFallen"||e.bodyState==="grabInvertFallen"||e.bodyState==="macheteFalling"||e.bodyState==="grabMelting"||e.bodyState==="macheteMelting"||e.bodyState==="slimeMelting"} dissolve={e.bodyState==="grabMelting"?THREE.MathUtils.clamp(e.grabTimer/1.05,0,1):e.bodyState==="macheteMelting"?THREE.MathUtils.clamp(e.grabTimer/0.92,0,1):e.bodyState==="slimeMelting"?THREE.MathUtils.clamp(e.grabTimer/1.35,0,1):0} attackPulse={e.knocked>0?THREE.MathUtils.clamp(e.knocked/0.65,0,1):e.bodyState==="grabLift"||e.bodyState==="grabThrown"||e.bodyState==="grabInvertLift"||e.bodyState==="grabInvertSlam"||e.bodyState==="wallFlying"?1:0} modelUrl={getUltraMonsterModelUrl(e,phase)} biteTrigger={e.biteTrigger} spitTrigger={e.spitTrigger}/></Suspense>:<StandardProceduralMonster modelUrl={getUltraMonsterModelUrl(e,phase)} kind={e.kind} headless={e.headless} missingArm={e.severedArm} missingLeg={e.bodyState==="wallStuck"} brokenHead={e.bodyState==="wallStuck"} pinned={e.bodyState==="wallStuck"} animation={e.animation} moving={e.alive&&(e.activated||Math.abs(e.vx)>0.08||Math.abs(e.vz)>0.08)} fallen={e.bodyState==="fallen"||e.bodyState==="grabFallen"||e.bodyState==="grabInvertFallen"||e.bodyState==="macheteFalling"||e.bodyState==="grabMelting"||e.bodyState==="macheteMelting"||e.bodyState==="slimeMelting"} dissolve={e.bodyState==="grabMelting"?THREE.MathUtils.clamp(e.grabTimer/1.05,0,1):e.bodyState==="macheteMelting"?THREE.MathUtils.clamp(e.grabTimer/0.92,0,1):e.bodyState==="slimeMelting"?THREE.MathUtils.clamp(e.grabTimer/1.35,0,1):0} attackPulse={e.knocked>0?THREE.MathUtils.clamp(e.knocked/0.65,0,1):e.bodyState==="grabLift"||e.bodyState==="grabThrown"||e.bodyState==="grabInvertLift"||e.bodyState==="grabInvertSlam"||e.bodyState==="wallFlying"?1:0} biteTrigger={e.biteTrigger} spitTrigger={e.spitTrigger}/>):phase===7&&e.boss?(characterMode==="ultra"?<Suspense fallback={null}><MonsterCharacterUltra kind="brute" modelUrl="/splatter-boss4.glb" headless={e.headless} missingArm={e.severedArm} missingLeg={e.bodyState==="wallStuck"} brokenHead={e.bodyState==="wallStuck"} pinned={e.bodyState==="wallStuck"} animation={e.animation} moving={e.alive&&(e.activated||Math.abs(e.vx)>0.08||Math.abs(e.vz)>0.08)} fallen={e.bodyState==="fallen"||e.bodyState==="grabFallen"||e.bodyState==="grabInvertFallen"||e.bodyState==="macheteFalling"||e.bodyState==="grabMelting"||e.bodyState==="macheteMelting"||e.bodyState==="slimeMelting"} dissolve={e.bodyState==="grabMelting" ? THREE.MathUtils.clamp(e.grabTimer/1.05,0,1) : e.bodyState==="macheteMelting" ? THREE.MathUtils.clamp(e.grabTimer/0.92,0,1) : e.bodyState==="slimeMelting" ? THREE.MathUtils.clamp(e.grabTimer/1.35,0,1) : 0} attackPulse={e.knocked>0?THREE.MathUtils.clamp(e.knocked/0.65,0,1):e.bodyState==="grabLift"||e.bodyState==="grabThrown"||e.bodyState==="grabInvertLift"||e.bodyState==="grabInvertSlam"||e.bodyState==="wallFlying"?1:0} biteTrigger={e.biteTrigger} spitTrigger={e.spitTrigger} tailWhipTrigger={e.tailWhipTrigger} spinning={e.spinTimer>0} dashing={e.dashTimer>0} onReady={()=>{bossUltraReadyRef.current=true;}}/></Suspense>:<Boss4LowPolyCharacter hurt={e.health<60} headless={e.headless} missingArm={e.severedArm} missingLeg={e.bodyState==="wallStuck"} brokenHead={e.bodyState==="wallStuck"} pinned={e.bodyState==="wallStuck"} animation={e.animation} moving={e.alive&&(e.activated||Math.abs(e.vx)>0.08||Math.abs(e.vz)>0.08)} fallen={e.bodyState==="fallen"||e.bodyState==="grabFallen"||e.bodyState==="grabInvertFallen"||e.bodyState==="macheteFalling"||e.bodyState==="grabMelting"||e.bodyState==="macheteMelting"||e.bodyState==="slimeMelting"} dissolve={e.bodyState==="grabMelting" ? THREE.MathUtils.clamp(e.grabTimer/1.05,0,1) : e.bodyState==="macheteMelting" ? THREE.MathUtils.clamp(e.grabTimer/0.92,0,1) : e.bodyState==="slimeMelting" ? THREE.MathUtils.clamp(e.grabTimer/1.35,0,1) : 0} attackPulse={e.knocked>0?THREE.MathUtils.clamp(e.knocked/0.65,0,1):e.bodyState==="grabLift"||e.bodyState==="grabThrown"||e.bodyState==="grabInvertLift"||e.bodyState==="grabInvertSlam"||e.bodyState==="wallFlying"?1:0} biteTrigger={e.biteTrigger} spitTrigger={e.spitTrigger} tailWhipTrigger={e.tailWhipTrigger} spinning={e.spinTimer>0} dashing={e.dashTimer>0}/>):characterMode==="ultra"?<Suspense fallback={null}><MonsterCharacterUltra kind={e.kind} modelUrl={getUltraMonsterModelUrl(e,phase)} headless={e.headless} missingArm={e.severedArm} missingLeg={e.bodyState==="wallStuck"} brokenHead={e.bodyState==="wallStuck"} pinned={e.bodyState==="wallStuck"} animation={e.animation} moving={e.alive&&(e.activated||Math.abs(e.vx)>0.08||Math.abs(e.vz)>0.08)} fallen={e.bodyState==="fallen"||e.bodyState==="grabFallen"||e.bodyState==="grabInvertFallen"||e.bodyState==="macheteFalling"||e.bodyState==="grabMelting"||e.bodyState==="macheteMelting"||e.bodyState==="slimeMelting"} dissolve={e.bodyState==="grabMelting" ? THREE.MathUtils.clamp(e.grabTimer/1.05,0,1) : e.bodyState==="macheteMelting" ? THREE.MathUtils.clamp(e.grabTimer/0.92,0,1) : e.bodyState==="slimeMelting" ? THREE.MathUtils.clamp(e.grabTimer/1.35,0,1) : 0} attackPulse={e.knocked>0?THREE.MathUtils.clamp(e.knocked/0.65,0,1):e.bodyState==="grabLift"||e.bodyState==="grabThrown"||e.bodyState==="grabInvertLift"||e.bodyState==="grabInvertSlam"||e.bodyState==="wallFlying"?1:0} biteTrigger={e.biteTrigger} spitTrigger={e.spitTrigger}/></Suspense>:<StandardProceduralMonster modelUrl={getUltraMonsterModelUrl(e,phase)} kind={e.kind} headless={e.headless} missingArm={e.severedArm} missingLeg={e.bodyState==="wallStuck"} brokenHead={e.bodyState==="wallStuck"} pinned={e.bodyState==="wallStuck"} animation={e.animation} moving={e.alive&&(e.activated||Math.abs(e.vx)>0.08||Math.abs(e.vz)>0.08)} fallen={e.bodyState==="fallen"||e.bodyState==="grabFallen"||e.bodyState==="grabInvertFallen"||e.bodyState==="macheteFalling"||e.bodyState==="grabMelting"||e.bodyState==="macheteMelting"||e.bodyState==="slimeMelting"} dissolve={e.bodyState==="grabMelting" ? THREE.MathUtils.clamp(e.grabTimer/1.05,0,1) : e.bodyState==="macheteMelting" ? THREE.MathUtils.clamp(e.grabTimer/0.92,0,1) : e.bodyState==="slimeMelting" ? THREE.MathUtils.clamp(e.grabTimer/1.35,0,1) : 0} attackPulse={e.knocked>0?THREE.MathUtils.clamp(e.knocked/0.65,0,1):e.bodyState==="grabLift"||e.bodyState==="grabThrown"||e.bodyState==="grabInvertLift"||e.bodyState==="grabInvertSlam"||e.bodyState==="wallFlying"?1:0} biteTrigger={e.biteTrigger} spitTrigger={e.spitTrigger}/>}
      {e.boss&&phase!==7&&phase!==8&&<group>
        <mesh position={[-0.42,0.52,0.2]} rotation={[0.2,0.3,0.4]}><boxGeometry args={[0.34,0.42,0.3]}/><meshStandardMaterial color="#6b4842" roughness={0.9}/></mesh>
        <mesh position={[0.46,0.78,-0.08]} rotation={[0.4,0.1,-0.3]}><boxGeometry args={[0.28,0.5,0.26]}/><meshStandardMaterial color="#8a6251" roughness={0.9}/></mesh>
        <mesh position={[0,1.35,0.18]}><sphereGeometry args={[0.22,10,8]}/><meshStandardMaterial color="#b5a38b" roughness={0.9}/></mesh>
      </group>}
      {e.bodyState==="wallStuck"&&<mesh position={[0,0.95,-0.25]}><circleGeometry args={[1.05,16]}/><meshStandardMaterial color="#4a0911" roughness={0.35}/></mesh>}
    </group>)}


    {characterMode==="ultra"&&enemies.current.filter(e=>e.bodyState==="slimeMelting"||e.bodyState==="grabMelting"||e.bodyState==="macheteMelting").map(e=>(
      <UltraDeathSlime key={`ultra-slime-${e.id}`} x={e.x} z={e.z} y={groundYAt(e.z)}/>
    ))}

    {severedHeads.current.map((h)=><group key={`head-${h.id}`} ref={node=>{headGroups.current[h.id]=node;}} position={[h.x,h.y,h.z]}>
      <EnemyHeadMesh kind={h.kind}/>
      {h.stuck&&<mesh position={[0,0,-0.25]}><circleGeometry args={[0.62,14]}/><meshStandardMaterial color="#590811" roughness={0.32}/></mesh>}
    </group>)}

    {effects.current.map((fx)=><group key={fx.id} ref={node=>{effectGroups.current[fx.id]=node;}} position={[fx.x,fx.y,fx.z]}>
      {fx.kind==="skull"?<mesh scale={fx.size}><boxGeometry args={[0.14,0.1,0.12]}/><meshStandardMaterial color="#d4cdbc" roughness={0.65}/></mesh>:fx.kind==="arm"?<group scale={fx.size}>
        <mesh position={[0,0.16,0]} rotation={[0,0,0.08]} castShadow><capsuleGeometry args={[0.125,0.48,7,12]}/><meshStandardMaterial color="#8e5141" roughness={0.72}/></mesh>
        <mesh position={[0,0.37,0]} scale={[0.16,0.13,0.15]}><sphereGeometry args={[1,14,10]}/><meshStandardMaterial color="#64212a" roughness={0.55}/></mesh>
        <mesh position={[0,-0.18,0]} scale={[0.14,0.13,0.13]}><sphereGeometry args={[1,14,10]}/><meshStandardMaterial color="#a05c43" roughness={0.72}/></mesh>
        <mesh position={[0,-0.29,0]} rotation={[0,0,-0.12]}><capsuleGeometry args={[0.075,0.16,5,8]}/><meshStandardMaterial color="#a05c43" roughness={0.72}/></mesh>
      </group>:fx.kind==="spark"?<mesh scale={fx.size*0.8}><boxGeometry args={[0.08,0.08,0.08]}/><meshBasicMaterial color="#ffcf6b"/></mesh>:<mesh scale={fx.size} rotation={[fx.age*3.1,fx.age*2.4,fx.age*1.8]}><sphereGeometry args={[0.12,14,10]}/><meshStandardMaterial color={fx.id%3===0?"#9e101c":fx.id%3===1?"#68030c":"#b71e28"} roughness={0.12} metalness={0.03}/></mesh>}
    </group>)}

    {tracers.current.map((tr)=>{
      const mx=(tr.x0+tr.x1)*0.5, my=(tr.y0+tr.y1)*0.5, mz=(tr.z0+tr.z1)*0.5;
      const len=Math.max(0.05,Math.hypot(tr.x1-tr.x0,tr.y1-tr.y0,tr.z1-tr.z0));
      const dir=new THREE.Vector3(tr.x1-tr.x0,tr.y1-tr.y0,tr.z1-tr.z0).normalize();
      const quat=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),dir);
      return (
        <mesh
          key={`tracer-${tr.id}`}
          ref={node=>{tracerGroups.current[tr.id]=node;}}
          position={[mx,my,mz]}
          quaternion={quat}
        >
          <cylinderGeometry args={[0.014,0.022,len,6]}/>
          <meshBasicMaterial color="#ffe08a" transparent opacity={0.95}/>
        </mesh>
      );
    })}

    {spitProjectiles.current.map(p=><group key={p.id} ref={node=>{spitGroups.current[p.id]=node;}} position={[p.x,p.y,p.z]}>
      <mesh scale={[0.16,0.19,0.16]} castShadow={!isMobileMode()}><sphereGeometry args={[1,16,12]}/>{isMobileMode()?<meshStandardMaterial color="#78d51d" emissive="#2e6508" emissiveIntensity={0.42} roughness={0.16}/>:<meshPhysicalMaterial color="#78d51d" emissive="#2e6508" emissiveIntensity={0.42} roughness={0.16} clearcoat={1}/>}</mesh>
      <mesh position={[0,-0.12,0]} scale={[0.11,0.16,0.11]}><sphereGeometry args={[1,12,10]}/><meshStandardMaterial color="#b4ed38" roughness={0.12}/></mesh>
    </group>)}
    {spitSplashes.current.map(s=><group key={s.id} ref={node=>{splashGroups.current[s.id]=node;}} position={[s.x,groundYAt(s.z)+0.045,s.z]}>
      <mesh rotation={[phase===1||phase===6||phase===7?-Math.PI/2+CEMETERY_SLOPE_RAD:-Math.PI/2,0,0]}><circleGeometry args={[0.42,20]}/>{isMobileMode()?<meshStandardMaterial color="#6fbd19" emissive="#254d08" emissiveIntensity={0.25} roughness={0.2} transparent opacity={0.88}/>:<meshPhysicalMaterial color="#6fbd19" emissive="#254d08" emissiveIntensity={0.25} roughness={0.2} transparent opacity={0.88}/>}</mesh>
      <mesh position={[0,0.035,0]} scale={[0.7,0.18,0.7]}><sphereGeometry args={[0.38,16,10]}/><meshStandardMaterial color="#9bd72b" roughness={0.2}/></mesh>
    </group>)}

    {throwableItems.current.map(item=><group key={`throwable-${item.id}`} ref={node=>{throwableGroups.current[item.id]=node;}} position={[item.x,item.y,item.z]} rotation={[0,item.rotation+item.age*5,item.thrown?item.age*7:0]}>
      {item.kind==="head"?<mesh castShadow={!isMobileMode()}><sphereGeometry args={[0.22,14,12]}/><meshStandardMaterial color="#9a5d50" roughness={0.78}/></mesh>:item.kind==="arm"?<group rotation={[0,0,Math.PI/2]}><mesh castShadow={!isMobileMode()}><capsuleGeometry args={[0.12,0.48,6,10]}/><meshStandardMaterial color="#8e5141" roughness={0.8}/></mesh><mesh position={[0.32,0,0]}><sphereGeometry args={[0.13,10,8]}/><meshStandardMaterial color="#67252a"/></mesh></group>:item.kind==="bone"?<mesh rotation={[0,0,Math.PI/2]} castShadow={!isMobileMode()}><capsuleGeometry args={[0.1,0.48,5,9]}/><meshStandardMaterial color="#c7b99c" roughness={0.9}/></mesh>:item.kind==="stone"?<mesh castShadow={!isMobileMode()}><dodecahedronGeometry args={[0.3,0]}/><meshStandardMaterial color="#77716a" roughness={1}/></mesh>:<mesh castShadow={!isMobileMode()}><boxGeometry args={[0.58,0.58,0.58]}/><meshStandardMaterial color="#684b36" roughness={0.95}/></mesh>}
    </group>)}
    {phase===1&&pickups.current.map((p)=>!p.collected&&<group key={p.id} position={[p.x,groundYAt(p.z,1)+0.14,p.z]} rotation={[CEMETERY_SLOPE_RAD,0,0]}>
      <mesh rotation={[-Math.PI/2,0,0]}><torusGeometry args={[0.58,0.035,8,24]}/><meshStandardMaterial color="#db6b42" emissive="#612012"/></mesh>
      <group position={[0,0.18,0]}><WeaponModel id={p.id}/></group>
    </group>)}
    {phase!==1&&!isMobileMode()&&<mesh rotation={[-Math.PI/2,0,0]} position={[23,-0.035,0]} receiveShadow><planeGeometry args={[140,100]}/><shadowMaterial opacity={0.24}/></mesh>}
  </group>;
}

export default function GameView({onScore,onKill,paused,onStageChange,graphicsQuality,initialStage=1,onPhase3Clear,onRickDeath,mouseSensitivity=1.0,keyBindings=DEFAULT_KEY_BINDINGS}:Props) {
  const [rendererMode,setRendererMode]=useState<"webgpu"|"webgl"|null>(null);
  const [worldPhase,setWorldPhase]=useState<1|2|3|4|5|6|7|8|9|10|11>(initialStage);
  const [phaseLoading,setPhaseLoading]=useState(true);
  const viewportRef=useRef<HTMLDivElement>(null);
  const zoomTargetRef=useRef(1);
  const [zoomDisplay,setZoomDisplay]=useState(1);
  const pinchDistRef=useRef<number|null>(null);
  // Ultra usa o modelo 3D GLB (rick-taylor-3D-2.glb); Alta força o Rick HD;
  // Automática usa o HD quando WebGPU está disponível; Standard mantém o Rick convencional.
  const characterMode:"standard"|"high"|"ultra"=graphicsQuality==="ultra"
    ? "ultra"
    : graphicsQuality==="high"||(graphicsQuality==="auto"&&rendererMode==="webgpu")
    ? "high"
    : "standard";
  const hasZoomControls=worldPhase===2||worldPhase===7;
  const isPhase3=worldPhase===3||worldPhase===9||worldPhase===11;

  const tpsAimRef=useRef<TpsAimInput>({yawDelta:0,pitchDelta:0,ads:false,reload:false,lockOnToggle:false,lockOnCycle:false});
  const pendingGroundClickRef=useRef<{ndcX:number;ndcY:number}|null>(null);
  const lastMouseRef=useRef<{x:number;y:number}|null>(null);
  const lookTouchRef=useRef<{id:number;x:number;y:number}|null>(null);
  const [tpsHud,setTpsHud]=useState<TpsHudState>({ammo:TPS_MAG_SIZE,maxAmmo:TPS_MAG_SIZE,reloading:false,ads:false,hitMarker:"none",lockedTarget:false,lockedTargetKind:null,isFiring:false});
  const [mazeHud,setMazeHud]=useState<MazeHudState>({roomId:"sala-entrada",timeRemaining:MAZE_TIME_LIMIT_SECONDS,roomName:"Sala de Entrada",floorLabel:"Térreo",enemiesAlive:3,roomCleared:false,visitedRooms:["sala-entrada"],clearedRooms:[],playerPos:{x:0,z:3.8},exits:[]});
  const [heldThrowableKind,setHeldThrowableKind]=useState<ThrowableKind|null>(null);
  const [showSecretCabinetHint,setShowSecretCabinetHint]=useState(false);
  const [energy,setEnergy]=useState(0);const energyRef=useRef(0);
  const [hearts,setHearts]=useState(5);const hitsTakenRef=useRef(0);const rickDeadRef=useRef(false);
  const [bossHealth,setBossHealth]=useState({health:100,max:100});
  const [bossHudVisible,setBossHudVisible]=useState(initialStage===7);
  const handleRickHit=()=>{if(rickDeadRef.current)return;hitsTakenRef.current=Math.min(5,hitsTakenRef.current+1);setHearts(5-hitsTakenRef.current);if(hitsTakenRef.current>=5){rickDeadRef.current=true;onRickDeath("Rick sofreu cinco impactos dos monstros.");}};
  const handleMazeTimeUp=()=>{if(rickDeadRef.current)return;rickDeadRef.current=true;onRickDeath("O tempo do cronômetro acabou antes de Rick encontrar a saída do labirinto.");};
  const handleKill=()=>{energyRef.current=Math.min(100,energyRef.current+12);setEnergy(energyRef.current);onKill();};
  const spendEnergy=(amount:number)=>{if(energyRef.current<amount)return false;energyRef.current-=amount;setEnergy(energyRef.current);return true;};

  const setHDZoom=(next:number)=>{
    const clamped=Math.round(THREE.MathUtils.clamp(next,0.55,2.4)*100)/100;
    zoomTargetRef.current=clamped;
    setZoomDisplay(clamped);
  };

  const mobileMode=isMobileMode();
  const webgpuCtorRef=useRef<typeof import("three/webgpu").WebGPURenderer|null>(null);

  useEffect(()=>{
    let cancelled=false;
    setRendererMode(null);
    setPhaseLoading(true);
    const resolveRenderer=async()=>{
      if(graphicsQuality==="standard"||(graphicsQuality==="ultra"&&isMobileMode())){if(!cancelled)setRendererMode("webgl");return;}
      try{
        const gpu=(typeof navigator!=="undefined"?(navigator as Navigator&{gpu?:{requestAdapter?:()=>Promise<unknown>}}).gpu:undefined);
        if(!gpu||typeof gpu.requestAdapter!=="function")throw new Error("WebGPU indisponível");
        const adapter=await gpu.requestAdapter();
        if(!adapter)throw new Error("WebGPU adapter indisponível");
        const {WebGPURenderer}=await import("three/webgpu");
        const probe=new WebGPURenderer({antialias:true,powerPreference:"high-performance"});
        await probe.init();
        probe.dispose();
        webgpuCtorRef.current=WebGPURenderer;
        if(!cancelled)setRendererMode("webgpu");
      }catch{
        if(!cancelled)setRendererMode("webgl");
      }
    };
    void resolveRenderer();
    return ()=>{cancelled=true;};
  },[graphicsQuality]);

  useEffect(()=>{
    if(!hasZoomControls)return;
    const onKeyDown=(e:KeyboardEvent)=>{
      if(e.key==="+"||e.key==="="){setHDZoom(zoomTargetRef.current+0.15);}
      else if(e.key==="-"||e.key==="_"){setHDZoom(zoomTargetRef.current-0.15);}
      else if(e.key==="0"){setHDZoom(1);}
    };
    const el=viewportRef.current;
    const onWheel=(e:WheelEvent)=>{
      e.preventDefault();
      setHDZoom(zoomTargetRef.current+(e.deltaY<0?0.14:-0.14));
    };
    window.addEventListener("keydown",onKeyDown);
    el?.addEventListener("wheel",onWheel,{passive:false});
    return ()=>{
      window.removeEventListener("keydown",onKeyDown);
      el?.removeEventListener("wheel",onWheel);
    };
  },[hasZoomControls]);

  useEffect(()=>{
    if(!isPhase3||paused)return;
    const onKeyDown=(e:KeyboardEvent)=>{
      if(normalizeKey(e.key)===keyBindings.ads)tpsAimRef.current.ads=true;
    };
    const onKeyUp=(e:KeyboardEvent)=>{
      if(normalizeKey(e.key)===keyBindings.ads)tpsAimRef.current.ads=false;
    };
    window.addEventListener("keydown",onKeyDown);
    window.addEventListener("keyup",onKeyUp);
    return ()=>{
      window.removeEventListener("keydown",onKeyDown);
      window.removeEventListener("keyup",onKeyUp);
      tpsAimRef.current.ads=false;
      lastMouseRef.current=null;
    };
  },[isPhase3,paused,keyBindings.ads]);

  const joystickRef=useRef<HTMLDivElement>(null);
  const joystickInput=useRef({x:0,y:0,pointerId:-1});
  const [knob,setKnob]=useState({x:0,y:0});
  const controls=useRef<WorldControls>({horizontal:0,depth:0,attack:false,grab:false,jump:false,crouch:false,pickup:false,slide:false,superJump:false,escorrao:false,headKick:false,superPunch:false});
  const queuedActions=useRef<Partial<Record<WorldActionKey,boolean>>>({});

  useEffect(()=>{
    if(!paused)return;
    joystickInput.current={x:0,y:0,pointerId:-1};
    setKnob({x:0,y:0});
    controls.current={horizontal:0,depth:0,attack:false,grab:false,jump:false,crouch:false,pickup:false,slide:false,superJump:false,escorrao:false,headKick:false,superPunch:false};
    queuedActions.current={};
    tpsAimRef.current.ads=false;
    lastMouseRef.current=null;
    lookTouchRef.current=null;
  },[paused]);
  const updateJoystick=(event:ReactPointerEvent<HTMLDivElement>)=>{const el=joystickRef.current;if(!el)return;const r=el.getBoundingClientRect();const dx=event.clientX-(r.left+r.width/2),dy=event.clientY-(r.top+r.height/2),radius=r.width*0.34,d=Math.hypot(dx,dy),scale=d>radius?radius/d:1;const x=dx*scale,y=dy*scale;joystickInput.current.x=x/radius;joystickInput.current.y=y/radius;controls.current.horizontal=x/radius;controls.current.depth=y/radius;setKnob({x,y});};
  const releaseJoystick=(event:ReactPointerEvent<HTMLDivElement>)=>{if(joystickInput.current.pointerId!==event.pointerId)return;joystickInput.current={x:0,y:0,pointerId:-1};controls.current.horizontal=0;controls.current.depth=0;setKnob({x:0,y:0});if(joystickRef.current?.hasPointerCapture(event.pointerId))joystickRef.current.releasePointerCapture(event.pointerId);};
  const setAction=(key:WorldActionKey,value:boolean)=>{controls.current[key]=value;if(value)queuedActions.current[key]=true;};
  const press=(key:WorldActionKey)=>(e:ReactPointerEvent<HTMLButtonElement>)=>{e.preventDefault();setAction(key,true);};
  const release=(key:WorldActionKey)=>(e:ReactPointerEvent<HTMLButtonElement>)=>{e.preventDefault();setAction(key,false);};
  const handleStageChange=(stage:1|2|3|4|5|6|7|8|9|10|11)=>{
    setWorldPhase(stage);
    if(stage===2||stage===7)setHDZoom(1);
    onStageChange(stage);
  };
  return <div ref={viewportRef} className={`game-viewport${isPhase3?" tps-mode":""}${worldPhase===7?" cave-boss-mode":""}${worldPhase===8&&bossHudVisible?" lab-boss-mode":""}`}
    onContextMenu={e=>{if(isPhase3)e.preventDefault();}}
    onPointerDown={e=>{
      if(paused)return;
      const target=e.target as HTMLElement;
      if(target.closest("button,.virtual-joystick,.maze-minimap,.maze-timer-hud,.maze-room-hud,.hud,.rick-energy-hud,.hd-zoom-controls"))return;
      if(!isPhase3){
        if(e.pointerType==="mouse"&&e.button===0){
          const canvasEl=viewportRef.current?.querySelector("canvas")??viewportRef.current;
          if(canvasEl){
            const rect=canvasEl.getBoundingClientRect();
            if(rect.width>0&&rect.height>0){
              const ndcX=((e.clientX-rect.left)/rect.width)*2-1;
              const ndcY=-((e.clientY-rect.top)/rect.height)*2+1;
              pendingGroundClickRef.current={ndcX,ndcY};
            }
          }
        }
        return;
      }
      if(e.pointerType==="mouse"){
        lastMouseRef.current={x:e.clientX,y:e.clientY};
        if(e.button===2){
          tpsAimRef.current.ads=true;
        }else if(e.button===0){
          controls.current.attack=true;
        }
      }else{
        lookTouchRef.current={id:e.pointerId,x:e.clientX,y:e.clientY};
      }
    }}
    onPointerMove={e=>{
      if(!isPhase3||paused)return;
      if(e.pointerType==="mouse"){
        const sens=(tpsAimRef.current.ads?0.0016:0.0024)*mouseSensitivity;
        if(document.pointerLockElement===viewportRef.current){
          tpsAimRef.current.yawDelta-=e.movementX*sens;
          tpsAimRef.current.pitchDelta-=e.movementY*sens*0.68;
        }else{
          if(lastMouseRef.current){
            const dx=e.clientX-lastMouseRef.current.x;
            const dy=e.clientY-lastMouseRef.current.y;
            tpsAimRef.current.yawDelta-=dx*sens;
            tpsAimRef.current.pitchDelta-=dy*sens*0.68;
          }
          lastMouseRef.current={x:e.clientX,y:e.clientY};
        }
      }else if(lookTouchRef.current&&lookTouchRef.current.id===e.pointerId){
        const dx=e.clientX-lookTouchRef.current.x;
        const dy=e.clientY-lookTouchRef.current.y;
        lookTouchRef.current={id:e.pointerId,x:e.clientX,y:e.clientY};
        tpsAimRef.current.yawDelta-=dx*0.0052*mouseSensitivity;
        tpsAimRef.current.pitchDelta-=dy*0.0042*mouseSensitivity;
      }
    }}
    onPointerUp={e=>{
      if(!isPhase3)return;
      if(e.pointerType==="mouse"){
        if(e.button===2)tpsAimRef.current.ads=false;
        if(e.button===0)controls.current.attack=false;
      }else if(lookTouchRef.current&&lookTouchRef.current.id===e.pointerId){
        lookTouchRef.current=null;
      }
    }}
    onPointerLeave={()=>{
      lastMouseRef.current=null;
      if(isPhase3){controls.current.attack=false;tpsAimRef.current.ads=false;}
    }}
    onTouchStart={e=>{
      if(!hasZoomControls||e.touches.length!==2)return;
      const a=e.touches[0],b=e.touches[1];
      pinchDistRef.current=Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY);
    }}
    onTouchMove={e=>{
      if(!hasZoomControls||e.touches.length!==2||pinchDistRef.current===null)return;
      const a=e.touches[0],b=e.touches[1];
      const nextDist=Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY);
      const delta=nextDist-pinchDistRef.current;
      pinchDistRef.current=nextDist;
      setHDZoom(zoomTargetRef.current+delta*0.0045);
    }}
    onTouchEnd={e=>{if(e.touches.length<2)pinchDistRef.current=null;}}>
    {rendererMode!==null && (
      <Canvas key={rendererMode} className="game-canvas" shadows={!mobileMode} dpr={mobileMode?1:[1,1.7]} orthographic camera={{position:[-24,4.6,18],zoom:1,near:0.1,far:100}}
        gl={async (defaultProps)=>{
          const canvas=defaultProps.canvas as HTMLCanvasElement;
          if(rendererMode==="webgpu"&&webgpuCtorRef.current){
            const renderer=new webgpuCtorRef.current({canvas,antialias:true,powerPreference:"high-performance"});
            try{
              await renderer.init();
              renderer.shadowMap.enabled=!mobileMode;
              return renderer as unknown as THREE.WebGLRenderer;
            }catch{
              setRendererMode("webgl");
              const fallback=new THREE.WebGLRenderer({canvas,antialias:!mobileMode,powerPreference:"high-performance"});
              fallback.shadowMap.enabled=!mobileMode;
              fallback.shadowMap.type=THREE.PCFSoftShadowMap;
              return fallback;
            }
          }
          const renderer=new THREE.WebGLRenderer({canvas,antialias:!mobileMode,powerPreference:"high-performance"});
          renderer.shadowMap.enabled=!mobileMode;
          renderer.shadowMap.type=THREE.PCFSoftShadowMap;
          return renderer;
        }}>
        <World onScore={onScore} onKill={handleKill} paused={paused} onStageChange={handleStageChange} initialStage={initialStage} onPhase3Clear={onPhase3Clear} controls={controls} queuedActions={queuedActions} characterMode={characterMode} zoomTargetRef={zoomTargetRef} tpsAimRef={tpsAimRef} onTpsHudUpdate={setTpsHud} spendEnergy={spendEnergy} onHeldThrowableChange={setHeldThrowableKind} onSecretCabinetHintChange={setShowSecretCabinetHint} onRickHit={handleRickHit} onBossHealth={(health,max)=>setBossHealth({health,max})} onBossHudVisible={setBossHudVisible} onMazeHudUpdate={setMazeHud} onMazeTimeUp={handleMazeTimeUp} pendingGroundClickRef={pendingGroundClickRef} onRickVisible={()=>setPhaseLoading(false)} onStageLoading={()=>setPhaseLoading(true)} mouseSensitivity={mouseSensitivity} keyBindings={keyBindings}/>
      </Canvas>
    )}
    {(rendererMode===null||phaseLoading)&&(
      <div className="phase-loading-overlay" role="status" aria-live="polite">
        <span className="phase-loading-text">Carregando fase...</span>
      </div>
    )}
    {worldPhase===10&&!paused&&(
      <>
        <MazeMinimap
          currentRoomId={mazeHud.roomId}
          visitedRooms={mazeHud.visitedRooms}
          clearedRooms={mazeHud.clearedRooms}
          playerPos={mazeHud.playerPos}
        />
        <div className={`maze-timer-hud${mazeHud.timeRemaining<=30?" is-urgent":""}`} role="timer" aria-label={`Tempo restante: ${Math.floor(mazeHud.timeRemaining/60)}:${String(mazeHud.timeRemaining%60).padStart(2,"0")}`}>
          <small>CRONÔMETRO</small>
          <strong>{String(Math.floor(mazeHud.timeRemaining/60)).padStart(2,"0")}:{String(mazeHud.timeRemaining%60).padStart(2,"0")}</strong>
        </div>
        <div className={`maze-room-hud${mazeHud.roomCleared?" is-cleared":""}`}>
          <div className="maze-room-title">
            <small>{mazeHud.floorLabel.toUpperCase()}</small>
            <strong>{mazeHud.roomName.toUpperCase()}</strong>
          </div>
          <div className="maze-room-status">
            {mazeHud.roomCleared
              ? "PORTAS LIBERADAS"
              : `DESTRUA OS MONSTROS: ${mazeHud.enemiesAlive}`}
          </div>
          {mazeHud.roomCleared&&mazeHud.exits.length>0&&(
            <div className="maze-exits-list">
              {mazeHud.exits.map((ex,idx)=>(
                <span key={idx} className={`maze-exit-tag${ex.isExit?" is-exit":""}`}>{ex.label}</span>
              ))}
            </div>
          )}
        </div>
      </>
    )}
    {isPhase3&&<>
      {!paused&&<div className={`tps-crosshair${tpsHud.ads?" ads":""}${tpsHud.isFiring?" is-firing":""}${tpsHud.hitMarker!=="none"?` hit-${tpsHud.hitMarker}`:""}${tpsHud.lockedTarget?" is-locked":""}`} aria-hidden="true">
        <span className="tps-pip tps-top"/><span className="tps-pip tps-bottom"/><span className="tps-pip tps-left"/><span className="tps-pip tps-right"/><span className="tps-dot"/>
      </div>}
      <div className="tps-weapon-hud">
        <small>ESCOPETA</small>
        <strong>{tpsHud.reloading?"RECARREGANDO…":`${tpsHud.ammo} / ${tpsHud.maxAmmo}`}</strong>
        <span className={`tps-lock-badge${tpsHud.lockedTarget?" is-locked":""}`}>
          {tpsHud.lockedTarget
            ? `Z-TARGET: ${tpsHud.lockedTargetKind==="brute"?"BRUTAMONTES":tpsHud.lockedTargetKind==="crawler"?"RASTEJANTE":"CUSPIDOR"}`
            : `TRAVAR MIRA: ${formatKeyLabel(keyBindings.lockOn)} / TAB`}
        </span>
      </div>
    </>}
    {hasZoomControls&&!paused&&<div className="hd-zoom-controls" aria-label="Zoom da câmera">
      <button type="button" className="hd-zoom-btn" aria-label="Afastar câmera" disabled={zoomDisplay<=0.56} onClick={()=>setHDZoom(zoomTargetRef.current-0.2)}>−</button>
      <button type="button" className="hd-zoom-readout" aria-label="Redefinir zoom" onClick={()=>setHDZoom(1)}>{Math.round(zoomDisplay*100)}%</button>
      <button type="button" className="hd-zoom-btn" aria-label="Aproximar câmera" disabled={zoomDisplay>=2.39} onClick={()=>setHDZoom(zoomTargetRef.current+0.2)}>+</button>
    </div>}
    {showSecretCabinetHint&&!paused&&<div className="secret-cabinet-hint" role="status"><strong>ARMÁRIO SECRETO</strong><span>Pressione <b>{formatKeyLabel(keyBindings.pickup)}</b> para abrir</span></div>}
    {(worldPhase===7||(worldPhase===8&&bossHudVisible))&&<div className="boss-health-hud" role="progressbar" aria-label="Energia do chefe" aria-valuemin={0} aria-valuemax={bossHealth.max} aria-valuenow={bossHealth.health}><span>{worldPhase===7?"GUARDIÃO DA CAVERNA":"GUARDIÃO DO LABORATÓRIO · EXPERIMENTO FINAL"}</span><div><i style={{width:`${Math.max(0,bossHealth.health)/bossHealth.max*100}%`}}/></div></div>}
    <div className="rick-energy-hud" aria-label={`Vidas de Rick: ${hearts} de 5; energia especial: ${energy}%`}>
      <span className="rick-lives-label">VIDAS</span>
      <div className="rick-hearts" aria-label={`${hearts} corações restantes`}>{Array.from({length:5},(_,i)=><span key={i} className={i<hearts?"rick-heart is-full":"rick-heart"}>♥</span>)}</div>
      <span className="rick-energy-label">ENERGIA</span>
      <div className="rick-energy-track">
        <span className="rick-energy-segment energy-green" style={{width:`${Math.min(energy,34)/34*33.333}%`}}/>
        <span className="rick-energy-segment energy-yellow" style={{width:`${Math.max(0,Math.min(energy-34,33))/33*33.333}%`}}/>
        <span className="rick-energy-segment energy-red" style={{width:`${Math.max(0,energy-67)/33*33.334}%`}}/>
      </div>
      <span className="rick-energy-value">{energy}%</span>
    </div>
    {!paused&&<>
      <div className="action-buttons" aria-label="Ações de Rick">
        <button type="button" className="action-button action-punch" aria-label={isPhase3?"Atirar com escopeta":"Soco ou ataque"} onPointerDown={press("attack")} onPointerUp={release("attack")} onPointerCancel={release("attack")} onPointerLeave={release("attack")}>{isPhase3?"ATIRAR":"SOCO"}</button>
        <div className="action-grab-column">
          {isPhase3 ? (
            <button type="button" className={`action-button action-grab${tpsHud.ads?" is-active":""}`} aria-label="Mirar sobre o ombro" onPointerDown={e=>{e.preventDefault();tpsAimRef.current.ads=true;}} onPointerUp={e=>{e.preventDefault();tpsAimRef.current.ads=false;}} onPointerCancel={()=>{tpsAimRef.current.ads=false;}} onPointerLeave={()=>{tpsAimRef.current.ads=false;}}>MIRAR</button>
          ) : (
            <button type="button" className="action-button action-grab" aria-label="Agarrar e arremessar" onPointerDown={press("grab")} onPointerUp={release("grab")} onPointerCancel={release("grab")} onPointerLeave={release("grab")}>AGARRÃO</button>
          )}
          {isPhase3 ? (
            <button type="button" className="action-button action-pickup" aria-label={heldThrowableKind?"Arremessar objeto":"Pegar objeto ou parte de monstro"} onPointerDown={press("pickup")} onPointerUp={release("pickup")} onPointerCancel={release("pickup")} onPointerLeave={release("pickup")}>{heldThrowableKind?"ARREM.":"PEGAR"}</button>
          ) : (
            <button type="button" className="action-button action-pickup" aria-label={heldThrowableKind?"Arremessar objeto":"Pegar objeto ou parte de monstro"} onPointerDown={press("pickup")} onPointerUp={release("pickup")} onPointerCancel={release("pickup")} onPointerLeave={release("pickup")}>{heldThrowableKind?"ARREM.":"PEGAR"}</button>
          )}
        </div>
        <button type="button" className="action-button action-jump" aria-label="Pular" onPointerDown={press("jump")} onPointerUp={release("jump")} onPointerCancel={release("jump")} onPointerLeave={release("jump")}>PULO</button>
        <button type="button" className="action-button action-crouch" aria-label="Abaixar" onPointerDown={press("crouch")} onPointerUp={release("crouch")} onPointerCancel={release("crouch")} onPointerLeave={release("crouch")}>ABAIXAR</button>
        {isPhase3&&<>
          <button type="button" className={`action-button action-lockon${tpsHud.lockedTarget?" is-active":""}`} aria-label={tpsHud.lockedTarget?"Destravar mira Z-Targeting":"Travar mira no alvo Z-Targeting"} onPointerDown={e=>{e.preventDefault();tpsAimRef.current.lockOnToggle=true;}}>{tpsHud.lockedTarget?"DESTRAVAR":"TRAVAR"}</button>
          {tpsHud.lockedTarget&&<button type="button" className="action-button action-pickup" aria-label="Trocar alvo travado" onPointerDown={e=>{e.preventDefault();tpsAimRef.current.lockOnCycle=true;}}>TROCAR</button>}
          <button type="button" className="action-button action-headkick" aria-label="Chute direcionado" onPointerDown={press("headKick")} onPointerUp={release("headKick")} onPointerCancel={release("headKick")} onPointerLeave={release("headKick")}>CHUTE</button>
        </>}
        {!isPhase3&&<>
          {energy>=34&&<button type="button" className="action-button action-special" aria-label="Super pulo" onPointerDown={press("superJump")} onPointerUp={release("superJump")} onPointerCancel={release("superJump")} onPointerLeave={release("superJump")}>SUPER PULO</button>}
          {energy>=100&&<button type="button" className="action-button action-super-punch" aria-label="Super sequência de três socos" onPointerDown={press("superPunch")} onPointerUp={release("superPunch")} onPointerCancel={release("superPunch")} onPointerLeave={release("superPunch")}>SUPER SOCO</button>}
          {energy>=67&&<button type="button" className="action-button action-special" aria-label="Escorão" onPointerDown={press("escorrao")} onPointerUp={release("escorrao")} onPointerCancel={release("escorrao")} onPointerLeave={release("escorrao")}>ESCORÃO</button>}
          <button type="button" className="action-button action-headkick" aria-label="Chute" onPointerDown={press("headKick")} onPointerUp={release("headKick")} onPointerCancel={release("headKick")} onPointerLeave={release("headKick")}>CHUTE</button>
          <button type="button" className="action-button action-slide" aria-label="Deslizar" onPointerDown={press("slide")} onPointerUp={release("slide")} onPointerCancel={release("slide")} onPointerLeave={release("slide")}>DESLIZAR</button>
        </>}
      </div>
      <div ref={joystickRef} className="virtual-joystick" role="application" aria-label="Joystick virtual para movimentar Rick"
        onPointerDown={e=>{e.preventDefault();joystickInput.current.pointerId=e.pointerId;e.currentTarget.setPointerCapture(e.pointerId);updateJoystick(e);}}
        onPointerMove={e=>{if(joystickInput.current.pointerId===e.pointerId)updateJoystick(e);}}
        onPointerUp={releaseJoystick} onPointerCancel={releaseJoystick}
        onLostPointerCapture={()=>{joystickInput.current={x:0,y:0,pointerId:-1};controls.current.horizontal=0;controls.current.depth=0;setKnob({x:0,y:0});}}>
        <span className="virtual-joystick-ring"/><span className="virtual-joystick-knob" style={{transform:"translate(calc(-50% + "+knob.x+"px), calc(-50% + "+knob.y+"px))"}}/><span className="virtual-joystick-label">MOVE</span>
      </div>
    </>}
  </div>;
}
