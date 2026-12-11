import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";

export type MazeRoomId =
  | "sala-entrada"
  | "cozinha"
  | "sala-estar"
  | "sala-jantar"
  | "copa-fria"
  | "quarto-hospedes"
  | "quarto-criados"
  | "sala-biblioteca"
  | "quarto-principal"
  | "quarto-banheiro"
  | "quarto-sotao"
  | "quarto-arquivo"
  | "despensa-subsolo"
  | "adega-subsolo"
  | "porao-saida";

export type MazePortalType = "door-left" | "door-right" | "door-back" | "ladder-up" | "hole-down";

export type MazeEnemyKind = "crawler" | "brute" | "spitter";

export type MazePortalDef = {
  id: string;
  type: MazePortalType;
  x: number;
  z: number;
  targetRoom: MazeRoomId | "EXIT";
  label: string;
  spawnX: number;
  spawnZ: number;
  spawnFacing: { x: number; z: number; rotY: number };
};

export type MazeRoomTheme =
  | "foyer"
  | "kitchen"
  | "parlor"
  | "dining"
  | "bedroom"
  | "master-bedroom"
  | "attic-bedroom"
  | "study"
  | "cellar-kitchen"
  | "exit-hall";

export type MazeRoomDef = {
  id: MazeRoomId;
  name: string;
  shortName: string;
  floorLabel: string;
  floor: 0 | 1 | 2;
  gridPos: { gx: number; gy: number };
  isDeadEnd?: boolean;
  theme: MazeRoomTheme;
  portals: MazePortalDef[];
  enemies: Array<{ x: number; z: number; kind: MazeEnemyKind }>;
  throwables: Array<{ kind: "crate" | "stone" | "bone"; x: number; z: number }>;
};

export const MAZE_TIME_LIMIT_SECONDS = 300;
export const MAZE_ROOM_HALF_X = 8.4;
export const MAZE_ROOM_MIN_Z = -6.1;
export const MAZE_ROOM_MAX_Z = 5.6;

export const MAZE_ROOMS: Record<MazeRoomId, MazeRoomDef> = {
  "sala-entrada": {
    id: "sala-entrada",
    name: "Sala de Entrada",
    shortName: "ENTRADA",
    floorLabel: "Térreo",
    floor: 1,
    gridPos: { gx: 0, gy: 0 },
    theme: "foyer",
    enemies: [
      { x: -4.2, z: -2.4, kind: "crawler" },
      { x: 4.1, z: -2.1, kind: "crawler" },
      { x: 0.2, z: -3.8, kind: "spitter" },
    ],
    throwables: [
      { kind: "crate", x: -5.4, z: 3.4 },
      { kind: "stone", x: 5.2, z: 3.1 },
    ],
    portals: [
      {
        id: "entrada-to-cozinha",
        type: "door-left",
        x: -8.35,
        z: 0,
        targetRoom: "cozinha",
        label: "Porta ← Cozinha",
        spawnX: 5.6,
        spawnZ: 0,
        spawnFacing: { x: -1, z: 0, rotY: Math.PI / 2 },
      },
      {
        id: "entrada-to-estar",
        type: "door-back",
        x: 0,
        z: -6.15,
        targetRoom: "sala-estar",
        label: "Porta ↑ Sala de Estar",
        spawnX: 0,
        spawnZ: 3.9,
        spawnFacing: { x: 0, z: -1, rotY: 0 },
      },
      {
        id: "entrada-up-quarto",
        type: "ladder-up",
        x: 5.8,
        z: -5.85,
        targetRoom: "quarto-principal",
        label: "Escada ↑ Quarto Principal",
        spawnX: 0,
        spawnZ: 3.6,
        spawnFacing: { x: 0, z: -1, rotY: 0 },
      },
    ],
  },
  cozinha: {
    id: "cozinha",
    name: "Cozinha da Mansão",
    shortName: "COZINHA",
    floorLabel: "Térreo",
    floor: 1,
    gridPos: { gx: -1, gy: 0 },
    theme: "kitchen",
    enemies: [
      { x: -3.6, z: -2.8, kind: "spitter" },
      { x: -1.8, z: 1.5, kind: "crawler" },
      { x: 3.4, z: -2.6, kind: "brute" },
    ],
    throwables: [
      { kind: "bone", x: -5.2, z: 3.2 },
      { kind: "crate", x: 5.4, z: 3.0 },
    ],
    portals: [
      {
        id: "cozinha-to-entrada",
        type: "door-right",
        x: 8.35,
        z: 0,
        targetRoom: "sala-entrada",
        label: "Porta → Sala de Entrada",
        spawnX: -5.6,
        spawnZ: 0,
        spawnFacing: { x: 1, z: 0, rotY: -Math.PI / 2 },
      },
      {
        id: "cozinha-to-jantar",
        type: "door-back",
        x: 0,
        z: -6.15,
        targetRoom: "sala-jantar",
        label: "Porta ↑ Sala de Jantar",
        spawnX: 0,
        spawnZ: 3.9,
        spawnFacing: { x: 0, z: -1, rotY: 0 },
      },
      {
        id: "cozinha-down-despensa",
        type: "hole-down",
        x: -4.4,
        z: 2.1,
        targetRoom: "despensa-subsolo",
        label: "Buraco ↓ Cozinha do Subsolo",
        spawnX: 0,
        spawnZ: 3.6,
        spawnFacing: { x: 0, z: -1, rotY: 0 },
      },
    ],
  },
  "sala-jantar": {
    id: "sala-jantar",
    name: "Sala de Jantar",
    shortName: "JANTAR",
    floorLabel: "Térreo",
    floor: 1,
    gridPos: { gx: -1, gy: -1 },
    theme: "dining",
    enemies: [
      { x: -3.8, z: -2.3, kind: "crawler" },
      { x: 3.8, z: -2.3, kind: "crawler" },
      { x: 0.4, z: -4.1, kind: "spitter" },
    ],
    throwables: [
      { kind: "crate", x: -5.1, z: 3.4 },
      { kind: "bone", x: 5.2, z: 3.3 },
    ],
    portals: [
      {
        id: "jantar-to-copa",
        type: "door-left",
        x: -8.35,
        z: 0,
        targetRoom: "copa-fria",
        label: "Porta ← Copa Escura",
        spawnX: 5.6,
        spawnZ: 0,
        spawnFacing: { x: -1, z: 0, rotY: Math.PI / 2 },
      },
      {
        id: "jantar-to-estar",
        type: "door-right",
        x: 8.35,
        z: 0,
        targetRoom: "sala-estar",
        label: "Porta → Sala de Estar",
        spawnX: -5.6,
        spawnZ: 0,
        spawnFacing: { x: 1, z: 0, rotY: -Math.PI / 2 },
      },
    ],
  },
  "copa-fria": {
    id: "copa-fria",
    name: "Copa Escura (Beco sem saída)",
    shortName: "COPA",
    floorLabel: "Térreo",
    floor: 1,
    gridPos: { gx: -2, gy: -1 },
    isDeadEnd: true,
    theme: "kitchen",
    enemies: [
      { x: -3.6, z: -2.2, kind: "brute" },
      { x: -0.6, z: -3.2, kind: "crawler" },
    ],
    throwables: [
      { kind: "crate", x: -4.8, z: 3.1 },
      { kind: "stone", x: 3.2, z: 3.0 },
    ],
    portals: [
      {
        id: "copa-back-jantar",
        type: "door-right",
        x: 8.35,
        z: 0,
        targetRoom: "sala-jantar",
        label: "Porta → Sala de Jantar",
        spawnX: -5.6,
        spawnZ: 0,
        spawnFacing: { x: 1, z: 0, rotY: -Math.PI / 2 },
      },
    ],
  },
  "sala-estar": {
    id: "sala-estar",
    name: "Sala de Estar",
    shortName: "ESTAR",
    floorLabel: "Térreo",
    floor: 1,
    gridPos: { gx: 0, gy: -1 },
    theme: "parlor",
    enemies: [
      { x: -4.4, z: -2.2, kind: "brute" },
      { x: 4.4, z: -1.9, kind: "spitter" },
      { x: 0, z: -3.6, kind: "crawler" },
    ],
    throwables: [
      { kind: "stone", x: -5.6, z: 3.0 },
      { kind: "bone", x: 5.5, z: 3.2 },
    ],
    portals: [
      {
        id: "estar-to-jantar",
        type: "door-left",
        x: -8.35,
        z: 0,
        targetRoom: "sala-jantar",
        label: "Porta ← Sala de Jantar",
        spawnX: 5.6,
        spawnZ: 0,
        spawnFacing: { x: -1, z: 0, rotY: Math.PI / 2 },
      },
      {
        id: "estar-to-hospedes",
        type: "door-right",
        x: 8.35,
        z: 0,
        targetRoom: "quarto-hospedes",
        label: "Porta → Quarto de Hóspedes",
        spawnX: -5.6,
        spawnZ: 0,
        spawnFacing: { x: 1, z: 0, rotY: -Math.PI / 2 },
      },
      {
        id: "estar-to-biblioteca",
        type: "door-back",
        x: 0,
        z: -6.15,
        targetRoom: "sala-biblioteca",
        label: "Porta ↑ Sala de Estudos",
        spawnX: 0,
        spawnZ: 3.9,
        spawnFacing: { x: 0, z: -1, rotY: 0 },
      },
    ],
  },
  "quarto-hospedes": {
    id: "quarto-hospedes",
    name: "Quarto de Hóspedes",
    shortName: "HÓSPEDES",
    floorLabel: "Térreo",
    floor: 1,
    gridPos: { gx: 1, gy: -1 },
    theme: "bedroom",
    enemies: [
      { x: -3.4, z: -2.4, kind: "crawler" },
      { x: 3.2, z: -1.8, kind: "brute" },
      { x: 0, z: -3.9, kind: "spitter" },
    ],
    throwables: [
      { kind: "stone", x: -4.8, z: 3.5 },
      { kind: "crate", x: 4.9, z: 3.1 },
    ],
    portals: [
      {
        id: "hospedes-to-estar",
        type: "door-left",
        x: -8.35,
        z: 0,
        targetRoom: "sala-estar",
        label: "Porta ← Sala de Estar",
        spawnX: 5.6,
        spawnZ: 0,
        spawnFacing: { x: -1, z: 0, rotY: Math.PI / 2 },
      },
      {
        id: "hospedes-to-criados",
        type: "door-right",
        x: 8.35,
        z: 0,
        targetRoom: "quarto-criados",
        label: "Porta → Quarto dos Criados",
        spawnX: -5.6,
        spawnZ: 0,
        spawnFacing: { x: 1, z: 0, rotY: -Math.PI / 2 },
      },
      {
        id: "hospedes-up-sotao",
        type: "ladder-up",
        x: 5.6,
        z: -5.85,
        targetRoom: "quarto-sotao",
        label: "Escada ↑ Quarto do Sótão",
        spawnX: 0,
        spawnZ: 3.6,
        spawnFacing: { x: 0, z: -1, rotY: 0 },
      },
    ],
  },
  "quarto-criados": {
    id: "quarto-criados",
    name: "Quarto dos Criados (Beco sem saída)",
    shortName: "CRIADOS",
    floorLabel: "Térreo",
    floor: 1,
    gridPos: { gx: 2, gy: -1 },
    isDeadEnd: true,
    theme: "bedroom",
    enemies: [
      { x: 2.5, z: -2.4, kind: "spitter" },
      { x: 0.4, z: 1.0, kind: "crawler" },
    ],
    throwables: [
      { kind: "bone", x: -3.2, z: 3.2 },
      { kind: "crate", x: 4.6, z: 2.9 },
    ],
    portals: [
      {
        id: "criados-back-hospedes",
        type: "door-left",
        x: -8.35,
        z: 0,
        targetRoom: "quarto-hospedes",
        label: "Porta ← Quarto de Hóspedes",
        spawnX: 5.6,
        spawnZ: 0,
        spawnFacing: { x: -1, z: 0, rotY: Math.PI / 2 },
      },
    ],
  },
  "sala-biblioteca": {
    id: "sala-biblioteca",
    name: "Sala de Estudos",
    shortName: "ESTUDOS",
    floorLabel: "Térreo",
    floor: 1,
    gridPos: { gx: 0, gy: -2 },
    theme: "study",
    enemies: [
      { x: -4.1, z: -2.4, kind: "brute" },
      { x: 4.1, z: -2.4, kind: "spitter" },
      { x: 0, z: 0.4, kind: "crawler" },
    ],
    throwables: [
      { kind: "bone", x: -5.2, z: 3.3 },
      { kind: "stone", x: 5.3, z: 3.3 },
    ],
    portals: [
      {
        id: "biblioteca-to-jantar",
        type: "door-left",
        x: -8.35,
        z: 0,
        targetRoom: "sala-jantar",
        label: "Porta ← Sala de Jantar",
        spawnX: 5.6,
        spawnZ: 0,
        spawnFacing: { x: -1, z: 0, rotY: Math.PI / 2 },
      },
      {
        id: "biblioteca-to-hospedes",
        type: "door-right",
        x: 8.35,
        z: 0,
        targetRoom: "quarto-hospedes",
        label: "Porta → Quarto de Hóspedes",
        spawnX: -5.6,
        spawnZ: 0,
        spawnFacing: { x: 1, z: 0, rotY: -Math.PI / 2 },
      },
      {
        id: "biblioteca-down-saida",
        type: "hole-down",
        x: 0,
        z: -2.2,
        targetRoom: "porao-saida",
        label: "Buraco ↓ Salão de Saída",
        spawnX: 0,
        spawnZ: 3.7,
        spawnFacing: { x: 0, z: -1, rotY: 0 },
      },
    ],
  },
  "quarto-principal": {
    id: "quarto-principal",
    name: "Quarto Principal",
    shortName: "Q. PRINC.",
    floorLabel: "Andar Superior",
    floor: 2,
    gridPos: { gx: 0, gy: 0 },
    theme: "master-bedroom",
    enemies: [
      { x: -3.9, z: -2.1, kind: "brute" },
      { x: 3.6, z: -2.7, kind: "spitter" },
      { x: 0.2, z: 0.6, kind: "crawler" },
    ],
    throwables: [
      { kind: "crate", x: -5.4, z: 3.4 },
      { kind: "bone", x: 5.2, z: 3.2 },
    ],
    portals: [
      {
        id: "principal-to-banheiro",
        type: "door-left",
        x: -8.35,
        z: 0,
        targetRoom: "quarto-banheiro",
        label: "Porta ← Quarto de Vestir",
        spawnX: 5.6,
        spawnZ: 0,
        spawnFacing: { x: -1, z: 0, rotY: Math.PI / 2 },
      },
      {
        id: "principal-to-sotao",
        type: "door-right",
        x: 8.35,
        z: 0,
        targetRoom: "quarto-sotao",
        label: "Porta → Quarto do Sótão",
        spawnX: -5.6,
        spawnZ: 0,
        spawnFacing: { x: 1, z: 0, rotY: -Math.PI / 2 },
      },
      {
        id: "principal-down-entrada",
        type: "hole-down",
        x: -4.4,
        z: 2.0,
        targetRoom: "sala-entrada",
        label: "Buraco ↓ Sala de Entrada",
        spawnX: 0,
        spawnZ: 3.6,
        spawnFacing: { x: 0, z: -1, rotY: 0 },
      },
    ],
  },
  "quarto-banheiro": {
    id: "quarto-banheiro",
    name: "Quarto de Vestir (Beco sem saída)",
    shortName: "VESTIR",
    floorLabel: "Andar Superior",
    floor: 2,
    gridPos: { gx: -1, gy: 0 },
    isDeadEnd: true,
    theme: "bedroom",
    enemies: [
      { x: -3.2, z: -2.1, kind: "crawler" },
      { x: -1.2, z: 1.4, kind: "brute" },
    ],
    throwables: [
      { kind: "crate", x: -4.5, z: 3.0 },
      { kind: "stone", x: 2.6, z: 3.2 },
    ],
    portals: [
      {
        id: "banheiro-back-principal",
        type: "door-right",
        x: 8.35,
        z: 0,
        targetRoom: "quarto-principal",
        label: "Porta → Quarto Principal",
        spawnX: -5.6,
        spawnZ: 0,
        spawnFacing: { x: 1, z: 0, rotY: -Math.PI / 2 },
      },
    ],
  },
  "quarto-sotao": {
    id: "quarto-sotao",
    name: "Quarto do Sótão",
    shortName: "SÓTÃO",
    floorLabel: "Andar Superior",
    floor: 2,
    gridPos: { gx: 1, gy: 0 },
    theme: "attic-bedroom",
    enemies: [
      { x: -3.5, z: -2.4, kind: "spitter" },
      { x: 2.9, z: -2.1, kind: "crawler" },
      { x: -0.6, z: 1.1, kind: "crawler" },
    ],
    throwables: [
      { kind: "crate", x: -5.3, z: 3.1 },
      { kind: "stone", x: 5.0, z: 3.4 },
    ],
    portals: [
      {
        id: "sotao-to-principal",
        type: "door-left",
        x: -8.35,
        z: 0,
        targetRoom: "quarto-principal",
        label: "Porta ← Quarto Principal",
        spawnX: 5.6,
        spawnZ: 0,
        spawnFacing: { x: -1, z: 0, rotY: Math.PI / 2 },
      },
      {
        id: "sotao-to-arquivo",
        type: "door-right",
        x: 8.35,
        z: 0,
        targetRoom: "quarto-arquivo",
        label: "Porta → Quarto Lacrado",
        spawnX: -5.6,
        spawnZ: 0,
        spawnFacing: { x: 1, z: 0, rotY: -Math.PI / 2 },
      },
      {
        id: "sotao-down-hospedes",
        type: "hole-down",
        x: 4.5,
        z: 2.1,
        targetRoom: "quarto-hospedes",
        label: "Buraco ↓ Quarto de Hóspedes",
        spawnX: 0,
        spawnZ: 3.6,
        spawnFacing: { x: 0, z: -1, rotY: 0 },
      },
    ],
  },
  "quarto-arquivo": {
    id: "quarto-arquivo",
    name: "Quarto Lacrado (Beco sem saída)",
    shortName: "LACRADO",
    floorLabel: "Andar Superior",
    floor: 2,
    gridPos: { gx: 2, gy: 0 },
    isDeadEnd: true,
    theme: "attic-bedroom",
    enemies: [
      { x: 2.6, z: -2.2, kind: "brute" },
      { x: 3.4, z: 1.2, kind: "spitter" },
    ],
    throwables: [
      { kind: "crate", x: -3.4, z: 3.1 },
      { kind: "bone", x: 4.8, z: 3.2 },
    ],
    portals: [
      {
        id: "arquivo-back-sotao",
        type: "door-left",
        x: -8.35,
        z: 0,
        targetRoom: "quarto-sotao",
        label: "Porta ← Quarto do Sótão",
        spawnX: 5.6,
        spawnZ: 0,
        spawnFacing: { x: -1, z: 0, rotY: Math.PI / 2 },
      },
    ],
  },
  "despensa-subsolo": {
    id: "despensa-subsolo",
    name: "Cozinha do Subsolo",
    shortName: "SUBSOLO",
    floorLabel: "Subsolo",
    floor: 0,
    gridPos: { gx: -1, gy: 0 },
    theme: "cellar-kitchen",
    enemies: [
      { x: -3.6, z: -2.4, kind: "crawler" },
      { x: 3.6, z: -2.0, kind: "brute" },
      { x: 0.5, z: -3.5, kind: "spitter" },
    ],
    throwables: [
      { kind: "crate", x: -5.0, z: 3.2 },
      { kind: "bone", x: 5.0, z: 3.2 },
    ],
    portals: [
      {
        id: "despensa-to-adega",
        type: "door-left",
        x: -8.35,
        z: 0,
        targetRoom: "adega-subsolo",
        label: "Porta ← Adega Lacrada",
        spawnX: 5.6,
        spawnZ: 0,
        spawnFacing: { x: -1, z: 0, rotY: Math.PI / 2 },
      },
      {
        id: "despensa-up-cozinha",
        type: "ladder-up",
        x: -5.4,
        z: -5.85,
        targetRoom: "cozinha",
        label: "Escada ↑ Cozinha",
        spawnX: 0,
        spawnZ: 3.6,
        spawnFacing: { x: 0, z: -1, rotY: 0 },
      },
      {
        id: "despensa-to-saida",
        type: "door-right",
        x: 8.35,
        z: 0,
        targetRoom: "porao-saida",
        label: "Porta → Salão de Saída",
        spawnX: -5.6,
        spawnZ: 0,
        spawnFacing: { x: 1, z: 0, rotY: -Math.PI / 2 },
      },
    ],
  },
  "adega-subsolo": {
    id: "adega-subsolo",
    name: "Adega Lacrada (Beco sem saída)",
    shortName: "ADEGA",
    floorLabel: "Subsolo",
    floor: 0,
    gridPos: { gx: -2, gy: 0 },
    isDeadEnd: true,
    theme: "cellar-kitchen",
    enemies: [
      { x: -3.4, z: -2.2, kind: "spitter" },
      { x: -1.4, z: 1.1, kind: "crawler" },
    ],
    throwables: [
      { kind: "crate", x: -4.6, z: 3.1 },
      { kind: "stone", x: 2.8, z: 3.0 },
    ],
    portals: [
      {
        id: "adega-back-despensa",
        type: "door-right",
        x: 8.35,
        z: 0,
        targetRoom: "despensa-subsolo",
        label: "Porta → Cozinha do Subsolo",
        spawnX: -5.6,
        spawnZ: 0,
        spawnFacing: { x: 1, z: 0, rotY: -Math.PI / 2 },
      },
    ],
  },
  "porao-saida": {
    id: "porao-saida",
    name: "Salão Secreto da Saída",
    shortName: "SAÍDA",
    floorLabel: "Subsolo",
    floor: 0,
    gridPos: { gx: 0, gy: 0 },
    theme: "exit-hall",
    enemies: [
      { x: -3.8, z: -2.5, kind: "brute" },
      { x: 3.8, z: -2.5, kind: "brute" },
      { x: 0, z: -3.7, kind: "spitter" },
      { x: -1.4, z: 0.2, kind: "crawler" },
    ],
    throwables: [
      { kind: "stone", x: -5.4, z: 3.4 },
      { kind: "crate", x: 5.4, z: 3.4 },
    ],
    portals: [
      {
        id: "saida-to-despensa",
        type: "door-left",
        x: -8.35,
        z: 0,
        targetRoom: "despensa-subsolo",
        label: "Porta ← Cozinha do Subsolo",
        spawnX: 5.6,
        spawnZ: 0,
        spawnFacing: { x: -1, z: 0, rotY: Math.PI / 2 },
      },
      {
        id: "saida-up-biblioteca",
        type: "ladder-up",
        x: 5.6,
        z: -5.85,
        targetRoom: "sala-biblioteca",
        label: "Escada ↑ Sala de Estudos",
        spawnX: 0,
        spawnZ: 3.6,
        spawnFacing: { x: 0, z: -1, rotY: 0 },
      },
      {
        id: "saida-exit-mansao",
        type: "door-back",
        x: 0,
        z: -6.15,
        targetRoom: "EXIT",
        label: "SAÍDA DA MANSÃO",
        spawnX: 0,
        spawnZ: 0,
        spawnFacing: { x: 0, z: -1, rotY: 0 },
      },
    ],
  },
};

const FLOOR_MAP_Y_OFFSET: Record<0 | 1 | 2, number> = {
  2: -3.45,
  1: 0,
  0: 1.55,
};

function getRoomCroquiCoords(room: MazeRoomDef) {
  const CELL_W = 62;
  const CELL_H = 48;
  return {
    cx: room.gridPos.gx * CELL_W,
    cy: (room.gridPos.gy + FLOOR_MAP_Y_OFFSET[room.floor]) * CELL_H,
  };
}

export function MazeMinimap({
  currentRoomId,
  visitedRooms,
  clearedRooms,
  playerPos,
}: {
  currentRoomId: MazeRoomId;
  visitedRooms: MazeRoomId[];
  clearedRooms: MazeRoomId[];
  playerPos: { x: number; z: number };
}) {
  const visitedSet = new Set<MazeRoomId>(visitedRooms);
  const clearedSet = new Set<MazeRoomId>(clearedRooms);
  const currentRoom = MAZE_ROOMS[currentRoomId];
  const center = getRoomCroquiCoords(currentRoom);

  const ROOM_W = 46;
  const ROOM_H = 30;
  const rickOffsetX = THREE.MathUtils.clamp(playerPos.x / MAZE_ROOM_HALF_X, -1, 1) * (ROOM_W * 0.36);
  const rickOffsetY =
    THREE.MathUtils.clamp(
      (playerPos.z - (MAZE_ROOM_MIN_Z + MAZE_ROOM_MAX_Z) * 0.5) /
        ((MAZE_ROOM_MAX_Z - MAZE_ROOM_MIN_Z) * 0.5),
      -1,
      1
    ) *
    (ROOM_H * 0.34);

  return (
    <div
      className="maze-minimap"
      aria-label={`Minimapa planta baixa: ${visitedRooms.length} de 15 cômodos visitados`}
    >
      <svg viewBox="-108 -108 216 216" className="maze-minimap-svg" role="img" aria-hidden="true">
        <defs>
          <pattern id="maze-croqui-grid" width="16" height="16" patternUnits="userSpaceOnUse">
            <path d="M 16 0 L 0 0 0 16" fill="none" stroke="#1b3448" strokeWidth="0.7" />
          </pattern>
          <radialGradient id="maze-croqui-bg" cx="50%" cy="50%" r="55%">
            <stop offset="0%" stopColor="#102130" />
            <stop offset="100%" stopColor="#071019" />
          </radialGradient>
        </defs>

        <circle cx="0" cy="0" r="106" fill="url(#maze-croqui-bg)" />
        <circle cx="0" cy="0" r="105" fill="url(#maze-croqui-grid)" />

        {/* Anéis discretos de croqui */}
        <circle cx="0" cy="0" r="56" fill="none" stroke="#22425a" strokeWidth="0.65" strokeDasharray="3 3" />
        <circle cx="0" cy="0" r="98" fill="none" stroke="#2b526e" strokeWidth="0.8" />

        <g transform={`translate(${-center.cx - rickOffsetX * 0.25}, ${-center.cy - rickOffsetY * 0.25})`}>
          {/* Conexões (vias/passagens) apenas entre cômodos já visitados */}
          {visitedRooms.map((rId) => {
            const roomA = MAZE_ROOMS[rId];
            const posA = getRoomCroquiCoords(roomA);
            return roomA.portals.map((portal) => {
              if (portal.targetRoom === "EXIT" || !visitedSet.has(portal.targetRoom)) return null;
              const roomB = MAZE_ROOMS[portal.targetRoom];
              const posB = getRoomCroquiCoords(roomB);
              const isVertical = portal.type === "ladder-up" || portal.type === "hole-down";
              return (
                <line
                  key={`link-${roomA.id}-${portal.id}`}
                  x1={posA.cx}
                  y1={posA.cy}
                  x2={posB.cx}
                  y2={posB.cy}
                  stroke={isVertical ? "#5fd49d" : "#5e9bc2"}
                  strokeWidth={isVertical ? "1.35" : "2.4"}
                  strokeDasharray={isVertical ? "3 3" : undefined}
                  opacity={roomA.floor === currentRoom.floor || roomB.floor === currentRoom.floor ? 0.85 : 0.4}
                />
              );
            });
          })}

          {/* Plantas baixas dos cômodos visitados */}
          {visitedRooms.map((rId) => {
            const room = MAZE_ROOMS[rId];
            const { cx, cy } = getRoomCroquiCoords(room);
            const isCurrent = rId === currentRoomId;
            const isCleared = clearedSet.has(rId);
            const sameFloor = room.floor === currentRoom.floor;

            const doorPortals = room.portals.filter(
              (p) => p.type === "door-left" || p.type === "door-right" || p.type === "door-back"
            );
            const ladderCount = room.portals.filter((p) => p.type === "ladder-up").length;
            const holeCount = room.portals.filter((p) => p.type === "hole-down").length;

            const fillColor = isCurrent
              ? "rgba(28, 62, 88, 0.96)"
              : room.isDeadEnd
              ? "rgba(42, 22, 30, 0.88)"
              : isCleared
              ? "rgba(17, 39, 58, 0.9)"
              : "rgba(32, 26, 36, 0.88)";

            const strokeColor = isCurrent
              ? isCleared
                ? "#ffd166"
                : "#ff5c66"
              : room.isDeadEnd
              ? "#c76878"
              : isCleared
              ? "#63a9d4"
              : "#8593a6";

            const x0 = cx - ROOM_W / 2;
            const y0 = cy - ROOM_H / 2;

            return (
              <g key={`room-${rId}`} opacity={sameFloor || isCurrent ? 1 : 0.65}>
                {/* Retângulo croqui do cômodo */}
                <rect
                  x={x0}
                  y={y0}
                  width={ROOM_W}
                  height={ROOM_H}
                  rx="2.5"
                  fill={fillColor}
                  stroke={strokeColor}
                  strokeWidth={isCurrent ? "1.9" : "1.15"}
                />
                {/* Linhas internas de croqui */}
                <rect
                  x={x0 + 2.5}
                  y={y0 + 2.5}
                  width={ROOM_W - 5}
                  height={ROOM_H - 5}
                  rx="1"
                  fill="none"
                  stroke={strokeColor}
                  strokeOpacity="0.24"
                  strokeWidth="0.6"
                />

                {/* Marcas genéricas das portas na parede do croqui */}
                {doorPortals.map((dp) => {
                  const doorFill = dp.targetRoom === "EXIT" ? "#ffd166" : "#ff9b42";
                  if (dp.type === "door-left") {
                    return (
                      <rect
                        key={dp.id}
                        x={x0 - 1.5}
                        y={cy - 4}
                        width="3"
                        height="8"
                        rx="0.8"
                        fill={doorFill}
                      />
                    );
                  }
                  if (dp.type === "door-right") {
                    return (
                      <rect
                        key={dp.id}
                        x={x0 + ROOM_W - 1.5}
                        y={cy - 4}
                        width="3"
                        height="8"
                        rx="0.8"
                        fill={doorFill}
                      />
                    );
                  }
                  return (
                    <rect
                      key={dp.id}
                      x={cx - 4.5}
                      y={y0 - 1.5}
                      width="9"
                      height="3"
                      rx="0.8"
                      fill={doorFill}
                    />
                  );
                })}

                {/* Nome curto do cômodo */}
                <text
                  x={cx}
                  y={cy - 2.5}
                  textAnchor="middle"
                  fill="#eef6fc"
                  fontSize="6.1"
                  fontWeight="800"
                  letterSpacing="0.4"
                >
                  {room.shortName}
                </text>

                {/* Quantidade genérica de passagens no cômodo (P=Porta, E=Escada, B=Buraco) */}
                <text
                  x={cx}
                  y={cy + 8.5}
                  textAnchor="middle"
                  fill={room.isDeadEnd ? "#ffb3bd" : "#9bd4f5"}
                  fontSize="5.4"
                  fontWeight="700"
                >
                  {[
                    doorPortals.length > 0 ? `${doorPortals.length}P` : "",
                    ladderCount > 0 ? `${ladderCount}E` : "",
                    holeCount > 0 ? `${holeCount}B` : "",
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </text>

                {/* Marcadores genéricos de escada (▲) e buraco (●) */}
                {ladderCount > 0 && (
                  <polygon
                    points={`${x0 + ROOM_W - 7},${y0 + 3.5} ${x0 + ROOM_W - 4},${y0 + 8} ${x0 + ROOM_W - 10},${y0 + 8}`}
                    fill="#7be082"
                  />
                )}
                {holeCount > 0 && (
                  <circle
                    cx={x0 + 6.5}
                    cy={y0 + ROOM_H - 6.5}
                    r="2.4"
                    fill="#071019"
                    stroke="#4cc9f0"
                    strokeWidth="1.2"
                  />
                )}

                {/* Posição de Rick dentro do cômodo atual */}
                {isCurrent && (
                  <g transform={`translate(${cx + rickOffsetX}, ${cy + rickOffsetY})`}>
                    <circle r="4.5" fill="rgba(255, 75, 84, 0.3)" />
                    <circle r="2.7" fill="#ff3b46" stroke="#ffffff" strokeWidth="1" />
                  </g>
                )}
              </g>
            );
          })}
        </g>

        {/* Bússola / aro externo */}
        <text x="0" y="-92" textAnchor="middle" fill="#89bddb" fontSize="6.8" fontWeight="900">
          N
        </text>
      </svg>
      <div className="maze-minimap-caption">
        <span>{visitedRooms.length}/15</span>
        {currentRoom.isDeadEnd && <em className="maze-deadend-pill">BECO</em>}
      </div>
    </div>
  );
}

function PortalVisuals({
  portals,
  visible,
}: {
  portals: MazePortalDef[];
  visible: boolean;
}) {
  const pulseRef = useRef<THREE.Group>(null);
  useFrame((state) => {
    if (!pulseRef.current || !visible) return;
    const t = state.clock.elapsedTime;
    pulseRef.current.children.forEach((child, idx) => {
      const s = 1 + Math.sin(t * 4.5 + idx * 1.1) * 0.06;
      child.scale.set(s, 1, s);
    });
  });

  if (!visible) return null;

  return (
    <group ref={pulseRef}>
      {portals.map((portal) => {
        const isExit = portal.targetRoom === "EXIT";
        if (portal.type === "door-left" || portal.type === "door-right" || portal.type === "door-back") {
          const rotY =
            portal.type === "door-left"
              ? Math.PI / 2
              : portal.type === "door-right"
              ? -Math.PI / 2
              : 0;
          const posX =
            portal.type === "door-left" ? -8.92 : portal.type === "door-right" ? 8.92 : portal.x;
          const posZ = portal.type === "door-back" ? -6.62 : portal.z;
          const ringOffsetX =
            portal.type === "door-left" ? 1.1 : portal.type === "door-right" ? -1.1 : 0;
          const ringOffsetZ = portal.type === "door-back" ? 1.1 : 0;
          const doorGlow = isExit ? "#ffd166" : "#d96b27";
          const emissiveHex = isExit ? "#ffae2b" : "#9c3214";

          return (
            <group key={portal.id} position={[posX, 0, posZ]}>
              <group rotation={[0, rotY, 0]}>
                {/* Moldura da porta */}
                <mesh position={[0, 1.85, 0.06]}>
                  <boxGeometry args={[2.55, 3.7, 0.24]} />
                  <meshStandardMaterial color="#1d110c" roughness={0.85} />
                </mesh>
                {/* Vão iluminado */}
                <mesh position={[0, 1.75, 0.14]}>
                  <boxGeometry args={[2.0, 3.35, 0.12]} />
                  <meshStandardMaterial
                    color={doorGlow}
                    emissive={emissiveHex}
                    emissiveIntensity={isExit ? 1.45 : 0.95}
                  />
                </mesh>
                {/* Folhas entreabertas */}
                <mesh position={[-0.88, 1.72, 0.24]} rotation={[0, 0.45, 0]}>
                  <boxGeometry args={[0.76, 3.25, 0.09]} />
                  <meshStandardMaterial color="#3c2218" roughness={0.82} />
                </mesh>
                <mesh position={[0.88, 1.72, 0.24]} rotation={[0, -0.45, 0]}>
                  <boxGeometry args={[0.76, 3.25, 0.09]} />
                  <meshStandardMaterial color="#3c2218" roughness={0.82} />
                </mesh>
                <pointLight
                  position={[0, 2.2, 0.9]}
                  color={isExit ? "#ffd978" : "#ff9b54"}
                  intensity={isExit ? 3.4 : 2.1}
                  distance={6.5}
                />
              </group>
              {/* Marcador luminoso no piso */}
              <mesh
                position={[ringOffsetX, 0.03, ringOffsetZ]}
                rotation={[-Math.PI / 2, 0, 0]}
              >
                <ringGeometry args={[0.58, 0.78, 28]} />
                <meshBasicMaterial color={isExit ? "#ffd166" : "#ff8b3d"} side={THREE.DoubleSide} />
              </mesh>
            </group>
          );
        }

        if (portal.type === "ladder-up") {
          return (
            <group key={portal.id} position={[portal.x, 0, -6.58]}>
              {/* Escada fixada na parede para subir ao andar superior */}
              <mesh position={[-0.52, 2.55, 0.18]}>
                <boxGeometry args={[0.14, 5.1, 0.14]} />
                <meshStandardMaterial color="#6e4a2b" roughness={0.85} />
              </mesh>
              <mesh position={[0.52, 2.55, 0.18]}>
                <boxGeometry args={[0.14, 5.1, 0.14]} />
                <meshStandardMaterial color="#6e4a2b" roughness={0.85} />
              </mesh>
              {Array.from({ length: 10 }, (_, idx) => (
                <mesh key={`rung-${idx}`} position={[0, 0.42 + idx * 0.47, 0.2]}>
                  <boxGeometry args={[0.98, 0.09, 0.09]} />
                  <meshStandardMaterial
                    color="#c79e54"
                    emissive="#5c3e12"
                    emissiveIntensity={0.45}
                    roughness={0.55}
                  />
                </mesh>
              ))}
              {/* Alçapão iluminado no alto da parede */}
              <mesh position={[0, 4.95, 0.08]}>
                <boxGeometry args={[1.6, 0.9, 0.14]} />
                <meshStandardMaterial color="#83c97f" emissive="#2f8540" emissiveIntensity={1.1} />
              </mesh>
              <pointLight position={[0, 2.5, 0.95]} color="#7be082" intensity={2.2} distance={6.5} />
              <mesh position={[0, 0.032, 0.85]} rotation={[-Math.PI / 2, 0, 0]}>
                <ringGeometry args={[0.56, 0.76, 28]} />
                <meshBasicMaterial color="#7be082" side={THREE.DoubleSide} />
              </mesh>
            </group>
          );
        }

        // Buraco no chão para descer
        return (
          <group key={portal.id} position={[portal.x, 0.02, portal.z]}>
            {/* Borda quebrada de madeira/pedra */}
            <mesh rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[0.88, 1.24, 16]} />
              <meshStandardMaterial color="#4c3322" roughness={0.95} />
            </mesh>
            {/* Abertura escura */}
            <mesh position={[0, 0.008, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <circleGeometry args={[0.88, 24]} />
              <meshBasicMaterial color="#030205" />
            </mesh>
            {/* Anel brilhante azulado indicando descida */}
            <mesh position={[0, 0.015, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[0.92, 1.08, 28]} />
              <meshBasicMaterial color="#4cc9f0" side={THREE.DoubleSide} />
            </mesh>
            <pointLight position={[0, 0.75, 0]} color="#4cc9f0" intensity={1.8} distance={5.2} />
          </group>
        );
      })}
    </group>
  );
}

function RoomFurnishings({ theme }: { theme: MazeRoomTheme }) {
  if (theme === "kitchen" || theme === "cellar-kitchen") {
    const isCellar = theme === "cellar-kitchen";
    return (
      <group>
        {!isCellar &&
          Array.from({ length: 40 }, (_, i) => {
            const col = i % 8;
            const row = Math.floor(i / 8);
            const light = (col + row) % 2 === 0;
            return (
              <mesh
                key={`tile-${i}`}
                position={[-7.35 + col * 2.1, 0.006, -4.8 + row * 2.4]}
                rotation={[-Math.PI / 2, 0, 0]}
              >
                <planeGeometry args={[2.05, 2.35]} />
                <meshStandardMaterial color={light ? "#524d47" : "#221e1d"} roughness={0.86} />
              </mesh>
            );
          })}
        <group position={[-4.8, 0, -5.8]}>
          <mesh position={[0, 0.68, 0]} castShadow>
            <boxGeometry args={[3.4, 1.36, 1.1]} />
            <meshStandardMaterial color={isCellar ? "#3a2d24" : "#5e4637"} roughness={0.88} />
          </mesh>
          <mesh position={[0, 1.39, 0]}>
            <boxGeometry args={[3.5, 0.08, 1.18]} />
            <meshStandardMaterial color="#7b7168" roughness={0.65} />
          </mesh>
          <mesh position={[2.45, 0.7, 0]} castShadow>
            <boxGeometry args={[1.45, 1.4, 1.1]} />
            <meshStandardMaterial color="#25272b" metalness={0.4} roughness={0.75} />
          </mesh>
          {[-0.35, 0.35].map((bx) => (
            <mesh key={`burner-${bx}`} position={[2.45 + bx, 1.42, 0.15]} rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[0.14, 0.22, 16]} />
              <meshStandardMaterial color="#8f291d" emissive="#5c140c" emissiveIntensity={0.7} />
            </mesh>
          ))}
        </group>
        {isCellar ? (
          <group position={[5.6, 0, -5.2]}>
            {[-0.9, 0.9].map((ox) => (
              <mesh key={`barrel-${ox}`} position={[ox, 0.65, 0]} castShadow>
                <cylinderGeometry args={[0.56, 0.56, 1.3, 14]} />
                <meshStandardMaterial color="#4e3322" roughness={0.9} />
              </mesh>
            ))}
          </group>
        ) : (
          <group position={[5.6, 0, -5.7]}>
            <mesh position={[0, 1.45, 0]} castShadow>
              <boxGeometry args={[1.5, 2.9, 1.1]} />
              <meshStandardMaterial color="#7d7c74" roughness={0.65} />
            </mesh>
            <mesh position={[-0.55, 1.55, 0.58]}>
              <boxGeometry args={[0.08, 0.72, 0.08]} />
              <meshStandardMaterial color="#343436" metalness={0.6} />
            </mesh>
          </group>
        )}
        <mesh position={[-4.5, 2.55, -6.5]}>
          <boxGeometry args={[3.2, 0.12, 0.45]} />
          <meshStandardMaterial color="#3b261a" />
        </mesh>
        {[-5.5, -4.6, -3.7].map((px) => (
          <mesh key={`jar-${px}`} position={[px, 2.8, -6.45]}>
            <cylinderGeometry args={[0.14, 0.14, 0.36, 10]} />
            <meshStandardMaterial color="#8d242c" roughness={0.4} />
          </mesh>
        ))}
      </group>
    );
  }

  if (theme === "bedroom" || theme === "master-bedroom" || theme === "attic-bedroom") {
    const isMaster = theme === "master-bedroom";
    const isAttic = theme === "attic-bedroom";
    return (
      <group>
        <mesh position={[0, 0.012, -0.4]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[7.4, 5.2]} />
          <meshStandardMaterial color={isMaster ? "#5a1d24" : isAttic ? "#3b3532" : "#44282b"} roughness={0.98} />
        </mesh>
        <group position={[-4.8, 0, -4.5]}>
          <mesh position={[0, 0.38, 0]} castShadow>
            <boxGeometry args={[2.9, 0.56, 3.3]} />
            <meshStandardMaterial color="#3e251a" roughness={0.9} />
          </mesh>
          <mesh position={[0, 1.15, -1.55]} castShadow>
            <boxGeometry args={[2.95, 1.55, 0.2]} />
            <meshStandardMaterial color="#2a1811" roughness={0.86} />
          </mesh>
          <mesh position={[0, 0.72, 0.1]}>
            <boxGeometry args={[2.65, 0.28, 2.95]} />
            <meshStandardMaterial color="#b9ae9b" roughness={0.92} />
          </mesh>
          <mesh position={[0, 0.8, 0.48]}>
            <boxGeometry args={[2.7, 0.22, 2.1]} />
            <meshStandardMaterial color={isMaster ? "#6d1720" : "#3a454d"} roughness={0.95} />
          </mesh>
          {[-0.65, 0.65].map((px) => (
            <mesh key={`pillow-${px}`} position={[px, 0.94, -1.05]}>
              <boxGeometry args={[0.92, 0.22, 0.58]} />
              <meshStandardMaterial color="#cfc5b4" roughness={0.9} />
            </mesh>
          ))}
          {isMaster &&
            [-1.35, 1.35].map((px) =>
              [-1.45, 1.45].map((pz) => (
                <mesh key={`post-${px}-${pz}`} position={[px, 1.5, pz]}>
                  <boxGeometry args={[0.14, 2.9, 0.14]} />
                  <meshStandardMaterial color="#291710" />
                </mesh>
              ))
            )}
        </group>
        <group position={[-2.4, 0, -5.6]}>
          <mesh position={[0, 0.48, 0]}>
            <boxGeometry args={[0.92, 0.96, 0.82]} />
            <meshStandardMaterial color="#42291d" roughness={0.88} />
          </mesh>
          <mesh position={[0, 1.2, 0]}>
            <coneGeometry args={[0.32, 0.42, 12]} />
            <meshStandardMaterial color="#8c4e32" emissive="#572410" emissiveIntensity={0.65} />
          </mesh>
        </group>
        <mesh position={[3.2, isAttic ? 0.55 : 1.55, -5.85]} castShadow>
          <boxGeometry args={[isAttic ? 2.2 : 1.9, isAttic ? 1.1 : 3.1, 1.0]} />
          <meshStandardMaterial color="#352118" roughness={0.9} />
        </mesh>
      </group>
    );
  }

  if (theme === "dining") {
    return (
      <group>
        <mesh position={[0, 0.012, -0.8]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[8.4, 5.4]} />
          <meshStandardMaterial color="#4b1a1f" roughness={0.98} />
        </mesh>
        <group position={[-4.2, 0, -4.6]}>
          <mesh position={[0, 0.95, 0]} castShadow>
            <boxGeometry args={[4.4, 0.16, 1.8]} />
            <meshStandardMaterial color="#462b1c" roughness={0.82} />
          </mesh>
          <mesh position={[0, 1.05, 0]}>
            <boxGeometry args={[2.8, 0.04, 1.85]} />
            <meshStandardMaterial color="#8f7d6e" roughness={0.95} />
          </mesh>
          {[-1.8, 1.8].map((lx) =>
            [-0.7, 0.7].map((lz) => (
              <mesh key={`tleg-${lx}-${lz}`} position={[lx, 0.46, lz]}>
                <boxGeometry args={[0.16, 0.92, 0.16]} />
                <meshStandardMaterial color="#2c1911" />
              </mesh>
            ))
          )}
          <mesh position={[0, 1.32, 0]}>
            <cylinderGeometry args={[0.06, 0.18, 0.5, 10]} />
            <meshStandardMaterial color="#b38d46" metalness={0.55} />
          </mesh>
          <pointLight position={[0, 1.8, 0]} color="#ff9d54" intensity={1.4} distance={7} />
        </group>
        <mesh position={[5.1, 0.72, -5.6]} castShadow>
          <boxGeometry args={[3.2, 1.44, 1.0]} />
          <meshStandardMaterial color="#3c2519" roughness={0.86} />
        </mesh>
      </group>
    );
  }

  if (theme === "study") {
    return (
      <group>
        <mesh position={[0, 0.014, 0.2]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[3.2, 36]} />
          <meshStandardMaterial color="#46141a" roughness={1} />
        </mesh>
        <mesh position={[0, 0.018, 0.2]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[2.5, 2.75, 36]} />
          <meshStandardMaterial color="#a67c3c" roughness={0.85} />
        </mesh>
        {[-4.5, 4.5].map((bx) => (
          <group key={`shelf-${bx}`} position={[bx, 0, -5.9]}>
            <mesh position={[0, 1.75, 0]} castShadow>
              <boxGeometry args={[3.1, 3.5, 0.85]} />
              <meshStandardMaterial color="#2f1c14" roughness={0.9} />
            </mesh>
            {[0.8, 1.6, 2.4].map((ry) => (
              <mesh key={`books-${ry}`} position={[0, ry, 0.18]}>
                <boxGeometry args={[2.65, 0.42, 0.48]} />
                <meshStandardMaterial color={ry > 2 ? "#592222" : "#3a4534"} roughness={0.9} />
              </mesh>
            ))}
          </group>
        ))}
        <mesh position={[-4.8, 0.55, -4.4]} castShadow>
          <boxGeometry args={[2.6, 1.1, 1.3]} />
          <meshStandardMaterial color="#422618" roughness={0.84} />
        </mesh>
      </group>
    );
  }

  if (theme === "exit-hall") {
    return (
      <group>
        <mesh position={[0, 0.014, -0.4]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[3.6, 11.2]} />
          <meshStandardMaterial color="#59121a" roughness={0.96} />
        </mesh>
        {[-4.2, 4.2].map((px) => (
          <group key={`pillar-${px}`} position={[px, 0, -4.6]}>
            <mesh position={[0, 2.5, 0]}>
              <boxGeometry args={[0.9, 5.0, 0.9]} />
              <meshStandardMaterial color="#2e282c" roughness={0.95} />
            </mesh>
            <mesh position={[0, 2.4, 0.55]}>
              <sphereGeometry args={[0.18, 10, 8]} />
              <meshStandardMaterial color="#d44d2a" emissive="#a32812" emissiveIntensity={1.2} />
            </mesh>
          </group>
        ))}
      </group>
    );
  }

  const isFoyer = theme === "foyer";
  return (
    <group>
      <mesh position={[0, 0.012, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[3.6, 40]} />
        <meshStandardMaterial color={isFoyer ? "#521d20" : "#3b232a"} roughness={1} />
      </mesh>
      <mesh position={[0, 0.016, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[3.15, 3.45, 40]} />
        <meshStandardMaterial color="#a68049" roughness={0.84} />
      </mesh>
      <group position={[-4.6, 0, -5.1]}>
        <mesh position={[0, 0.48, 0]} castShadow>
          <boxGeometry args={[3.2, 0.52, 1.2]} />
          <meshStandardMaterial color="#4b2c27" roughness={0.95} />
        </mesh>
        <mesh position={[0, 1.05, -0.45]}>
          <boxGeometry args={[3.15, 1.05, 0.3]} />
          <meshStandardMaterial color="#38201c" roughness={0.95} />
        </mesh>
      </group>
      <group position={[isFoyer ? -4.5 : 4.2, 0, -6.1]}>
        <mesh position={[0, 1.35, 0]}>
          <boxGeometry args={[1.9, 2.7, 0.7]} />
          <meshStandardMaterial color="#2f2321" roughness={0.92} />
        </mesh>
        <mesh position={[0, 0.55, 0.36]}>
          <boxGeometry args={[1.1, 0.9, 0.12]} />
          <meshStandardMaterial color="#7d220f" emissive="#a83214" emissiveIntensity={0.85} />
        </mesh>
      </group>
    </group>
  );
}

export function MansionMaze10({
  roomId,
  portalsVisible,
}: {
  roomId: MazeRoomId;
  portalsVisible: boolean;
}) {
  const room = MAZE_ROOMS[roomId];
  const isCellar = room.theme === "cellar-kitchen" || room.theme === "exit-hall";
  const isAttic = room.theme === "attic-bedroom";
  const floorColor = isCellar ? "#242226" : isAttic ? "#352922" : "#2f231c";
  const wallColor = isCellar ? "#201e23" : isAttic ? "#2a201b" : "#291d1a";
  const trimColor = isCellar ? "#3d373d" : "#4b3326";

  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.04, -0.25]} receiveShadow>
        <planeGeometry args={[19.5, 14.5]} />
        <meshStandardMaterial color={floorColor} roughness={0.94} />
      </mesh>
      {Array.from({ length: 8 }, (_, i) => (
        <mesh key={`seam-${i}`} rotation={[-Math.PI / 2, 0, 0]} position={[-7.8 + i * 2.2, 0, -0.25]}>
          <planeGeometry args={[0.04, 14.2]} />
          <meshStandardMaterial color="#140f0e" roughness={1} />
        </mesh>
      ))}

      <mesh position={[0, 3.4, -6.9]}>
        <boxGeometry args={[19.4, 6.9, 0.55]} />
        <meshStandardMaterial color={wallColor} roughness={0.95} />
      </mesh>
      <mesh position={[0, 0.25, -6.58]}>
        <boxGeometry args={[19.2, 0.5, 0.14]} />
        <meshStandardMaterial color={trimColor} roughness={0.85} />
      </mesh>

      <mesh position={[-9.25, 3.4, -0.25]}>
        <boxGeometry args={[0.55, 6.9, 13.9]} />
        <meshStandardMaterial color={wallColor} roughness={0.95} />
      </mesh>
      <mesh position={[9.25, 3.4, -0.25]}>
        <boxGeometry args={[0.55, 6.9, 13.9]} />
        <meshStandardMaterial color={wallColor} roughness={0.95} />
      </mesh>

      {[-5.6, 5.6].map((wx) => (
        <group key={`sconce-${wx}`} position={[wx, 2.9, -6.52]}>
          <mesh>
            <boxGeometry args={[0.24, 0.65, 0.18]} />
            <meshStandardMaterial color="#3c2b22" />
          </mesh>
          <mesh position={[0, 0.35, 0.12]}>
            <sphereGeometry args={[0.16, 10, 8]} />
            <meshStandardMaterial color="#cf6732" emissive="#a13514" emissiveIntensity={1.05} />
          </mesh>
          <pointLight position={[0, 0.35, 0.8]} color="#ff9d62" intensity={1.75} distance={13} />
        </group>
      ))}

      {(!portalsVisible || !room.portals.some((p) => p.type === "door-back")) && (
        <group position={[0, 3.3, -6.55]}>
          <mesh>
            <boxGeometry args={[2.2, 1.55, 0.14]} />
            <meshStandardMaterial color="#4e3422" roughness={0.75} />
          </mesh>
          <mesh position={[0, 0, 0.08]}>
            <planeGeometry args={[1.85, 1.2]} />
            <meshStandardMaterial color="#2a1618" roughness={0.95} />
          </mesh>
        </group>
      )}

      <RoomFurnishings theme={room.theme} />
      <PortalVisuals portals={room.portals} visible={portalsVisible} />
    </group>
  );
}
