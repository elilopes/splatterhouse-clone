export type KeyActionId =
  | "moveUp"
  | "moveDown"
  | "moveLeft"
  | "moveRight"
  | "attack"
  | "grab"
  | "jump"
  | "crouch"
  | "pickup"
  | "headKick"
  | "slide"
  | "superJump"
  | "escorrao"
  | "ads"
  | "lockOn"
  | "cycleLock"
  | "switchWeapon"
  | "reload";

export type KeyBindings = Record<KeyActionId, string>;

export const DEFAULT_KEY_BINDINGS: KeyBindings = {
  moveUp: "w",
  moveDown: "s",
  moveLeft: "a",
  moveRight: "d",
  attack: "j",
  grab: "k",
  jump: " ",
  crouch: "x",
  pickup: "e",
  headKick: "f",
  slide: "c",
  superJump: "b",
  escorrao: "n",
  ads: "shift",
  lockOn: "z",
  cycleLock: "q",
  switchWeapon: "v",
  reload: "r",
};

export type KeyBindingCategory = "Movimentação" | "Ações e Combate" | "Combate TPS (Fases 03, 09 e 11)";

export const KEY_BINDING_META: {
  id: KeyActionId;
  label: string;
  category: KeyBindingCategory;
}[] = [
  { id: "moveUp", label: "Mover para cima / frente", category: "Movimentação" },
  { id: "moveDown", label: "Mover para baixo / trás", category: "Movimentação" },
  { id: "moveLeft", label: "Mover para esquerda", category: "Movimentação" },
  { id: "moveRight", label: "Mover para direita", category: "Movimentação" },
  { id: "attack", label: "Soco / Atacar / Atirar", category: "Ações e Combate" },
  { id: "grab", label: "Agarrar / Corpo a corpo (TPS)", category: "Ações e Combate" },
  { id: "jump", label: "Pular / Salto lateral (TPS)", category: "Ações e Combate" },
  { id: "crouch", label: "Abaixar", category: "Ações e Combate" },
  { id: "pickup", label: "Pegar / Arremessar / Abrir", category: "Ações e Combate" },
  { id: "headKick", label: "Chute / Chute direcionado", category: "Ações e Combate" },
  { id: "slide", label: "Deslizar", category: "Ações e Combate" },
  { id: "superJump", label: "Super pulo", category: "Ações e Combate" },
  { id: "escorrao", label: "Escorrão", category: "Ações e Combate" },
  { id: "ads", label: "Zoom sobre o ombro (Mirar)", category: "Combate TPS (Fases 03, 09 e 11)" },
  { id: "lockOn", label: "Travar mira (Z-Targeting)", category: "Combate TPS (Fases 03, 09 e 11)" },
  { id: "cycleLock", label: "Trocar alvo travado", category: "Combate TPS (Fases 03, 09 e 11)" },
  { id: "switchWeapon", label: "Trocar arma (Escopeta/Foice)", category: "Combate TPS (Fases 03, 09 e 11)" },
  { id: "reload", label: "Recarregar escopeta", category: "Combate TPS (Fases 03, 09 e 11)" },
];

const STORAGE_KEY = "splatterhouse-key-bindings";

export function normalizeKey(key: string): string {
  if (key === " ") return " ";
  return key.toLowerCase();
}

export function formatKeyLabel(key: string): string {
  const k = normalizeKey(key);
  switch (k) {
    case " ":
      return "ESPAÇO";
    case "shift":
      return "SHIFT";
    case "control":
      return "CTRL";
    case "alt":
      return "ALT";
    case "tab":
      return "TAB";
    case "enter":
      return "ENTER";
    case "arrowup":
      return "SETA CIMA";
    case "arrowdown":
      return "SETA BAIXO";
    case "arrowleft":
      return "SETA ESQ.";
    case "arrowright":
      return "SETA DIR.";
    default:
      return k.toUpperCase();
  }
}

export function loadKeyBindings(): KeyBindings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_KEY_BINDINGS };
    const parsed = JSON.parse(raw) as Partial<KeyBindings>;
    const merged: KeyBindings = { ...DEFAULT_KEY_BINDINGS };
    for (const key of Object.keys(DEFAULT_KEY_BINDINGS) as KeyActionId[]) {
      const value = parsed[key];
      if (typeof value === "string" && value.length > 0) {
        merged[key] = normalizeKey(value);
      }
    }
    return merged;
  } catch {
    return { ...DEFAULT_KEY_BINDINGS };
  }
}

export function saveKeyBindings(bindings: KeyBindings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(bindings));
  } catch {
    /* armazenamento opcional */
  }
}
