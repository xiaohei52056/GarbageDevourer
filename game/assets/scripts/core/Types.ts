/**
 * 纯类型与常量。这个文件被 core 与 view 共用，**不得 import 'cc'**，
 * 保证逻辑层可以在 Node 里直接跑单测。
 */

export type MatKind = 'metal' | 'plastic' | 'paper' | 'glass';
export type ModKey = 'ram' | 'shield' | 'wing' | 'prism';
export type GameState = 'title' | 'play' | 'over';

export interface Rect { x: number; y: number; w: number; h: number }

export interface GarbageDef {
  key: string;
  name: string;
  mat: MatKind;
  mass: number;
  val: number;
  exp: number;
  mag: boolean;
  r: number;
  shape: string;
}

export interface Garbage {
  key: string;
  def: GarbageDef;
  x: number; y: number;
  vx: number; vy: number;
  r: number;
  state: 'idle' | 'in';
  settled: boolean;
  t: number;
  rot: number;
  spin: number;
}

export interface Enemy {
  x: number; y: number;
  hp: number; maxHp: number;
  speed: number; dmg: number;
  angle: number;
}

export interface Projectile {
  x: number; y: number;
  vx: number; vy: number;
  r: number; t: number;
  reflect: boolean;
}

export interface GateCfg {
  id: string;
  type: 'iron' | 'glass' | 'boss';
  rect: Rect;
  hp?: number;
  requires?: ModKey;
  altRequires?: ModKey;
  unlockBy?: string;
}

export interface Gate extends GateCfg {
  hp: number;
  hpMax: number;
  open: boolean;
}

export interface ZoneCfg {
  id: string;
  name: string;
  rect: Rect;
  spawn?: Array<[string, number]>;
  teaches?: string[];
}

export interface BossPhaseCfg {
  phase: number;
  name: string;
  hpUntil: number;
  slam?: { cooldown: number; telegraph: number; radius: number; damage: number };
  spit?: { cooldown: number; count: number; spread: number; speed: number; damage: number };
  damageRule?: {
    onlyModule?: ModKey; ramDamage?: number; otherDamage?: number;
    reflectDamage?: number; dashDamage?: number; prismDamage?: number;
  };
  hint?: string;
}

export interface LevelCfg {
  levelId: string;
  name: string;
  targetDuration: number;
  world: { width: number; height: number };
  camera: { zoom: number; smoothK: number; bossFramingWeight: number };
  zones: ZoneCfg[];
  walls: Rect[];
  gates: GateCfg[];
  station: { rect: Rect; unloadRadius: number };
  hazards: Array<{ id: string; type: string; rect: Rect; moveSpeedMul: number; turnRateMul: number; negatedBy?: ModKey }>;
  props: Array<{ x: number; y: number; r: number }>;
  boss: {
    id: string; name: string;
    position: { x: number; y: number };
    radius: number; hp: number;
    arenaSpawn?: { rect: Rect; interval: number; pool: string[] };
    phases: BossPhaseCfg[];
  };
}

export interface PlayerCfg {
  hp: number; moveSpeed: number; turnRate: number; swallowRadius: number;
  loadCapacity: number; energy: number; energyRegen: number; invulnTime: number;
}

export interface LoadStateCfg {
  name: string; min: number; max: number;
  moveSpeedMul: number; turnRateMul: number; swallowMul: number;
  rejectMassAbove?: number;
}

export interface ModuleCfg {
  key: ModKey; name: string; material: MatKind;
  effects: Record<string, number | boolean>;
  unlocks?: string;
}

export interface GameConfig {
  player: PlayerCfg;
  loadStates: LoadStateCfg[];
  skills: {
    magnet: { radius: number; duration: number; cooldown: number; energyCost: number; accel: number };
    dash: { speed: number; duration: number; cooldown: number; energyCost: number; damage: number };
  };
  unload: { duration: number; scorePerLoad: number; baseBonus: number };
  growth: { levels: Array<{ level: number; name: string; scale: number; swallowBonus: number; unloadsRequired: number }> };
  printCost: number;
  swapCost: number;
  swapCastTime: number;
  /** 四格料仓各自容量（garbage.json 的 materials.capacity） */
  matCapacity: Record<MatKind, number>;
  modules: ModuleCfg[];
  garbage: GarbageDef[];
  level: LevelCfg;
}

export const MAT_COLOR: Record<MatKind, string> = {
  metal: '#8FA6B8',
  plastic: '#F08A3C',
  paper: '#E8D9B5',
  glass: '#7FD8C4',
};

export const MAT_NAME: Record<MatKind, string> = {
  metal: '金属',
  plastic: '塑料',
  paper: '纸',
  glass: '玻璃',
};
