/**
 * V8 内核：类型与数值表（纯逻辑，禁止 import 'cc'）
 * 数值来源：原型/v8-level-space.html，一一对应，便于对照调试。
 */

export type Mat = 'metal' | 'plastic' | 'paper' | 'glass';
export const MATS: Mat[] = ['metal', 'plastic', 'paper', 'glass'];

export const MAT_NAME: Record<Mat, string> = {
  metal: '金属', plastic: '塑料', paper: '纸', glass: '玻璃',
};
export const MAT_COLOR: Record<Mat, string> = {
  metal: '#8FA6B8', plastic: '#F08A3C', paper: '#E8D9B5', glass: '#7FD8C4',
};

export const WORLD = { w: 2400, h: 760 };

export const CFG = {
  player: {
    r: 24, speed: 258, accel: 13, faceLerp: 18,
    swallowR: 70, pressNeed: 3, pressTime: 0.6, pressSlow: 0.45,
    rack: 4, hp: 100, invuln: 0.6,
  },
  // 抛砖：俯视地图没有"地面"，所以砖不下坠 —— 直线飞，撞到东西或飞满射程就停在原地
  spit: { speed: 620, range: 520, cd: 0.22, r: 22 },
  skills: {
    dash: { cd: 3.2, dur: 0.18, speed: 980, dmg: 18, invuln: 0.22 },
    magnet: { cd: 7.0, dur: 2.0, radius: 268, swallowMul: 1.35 },
    guard: { cd: 6.0, dur: 1.2, reduce: 0.3, reflect: 20, knock: 60 },
  },
  boss: {
    r: 96, hp: 760, mouthOpen: 1.6, mouthClose: 2.6,
    speed: 118, chaseMul: 1.35, aggro: 620,
    chargeSpeed: 620, chargeTelegraph: 0.75, chargeDur: 0.55, chargeDmg: 22,
    slamRadius: 150, slamDmg: 20, slamTelegraph: 0.9,
    spawnEvery: 7.5, spawnCount: 2, minionCap: 4,
    feedDmg: 190, feedStun: 1.4, wrongHeal: 40, wrongDmg: 10, brickDmg: 28,
    phaseStun: 1.6, phaseMinions: 3,
  },
  minion: { hp: 30, speed: 96, dmg: 8, r: 20 },
  gate: { x: 880, w: 34, hp: 3 },
  // 压板：砖飞进这个矩形就停住压上（俯视图，没有地面一说）
  plate: { x: 560, y: 350, w: 220, h: 160 },
  hall: { doorX: 1522, doorW: 34, line: 1560 },
  cols: [
    { x: 1780, y: 220, r: 44 },
    { x: 1780, y: 560, r: 44 },
    { x: 2150, y: 170, r: 44 },
    { x: 2150, y: 610, r: 44 },
  ],
  bricksMax: 48,
};

export interface Vec { x: number; y: number }

export interface Player {
  x: number; y: number; vx: number; vy: number; r: number; facing: number;
  belly: Record<Mat, number>;
  rack: Mat[];
  press: { mat: Mat | null; t: number };
  hp: number; maxHp: number;
  invuln: number; dashT: number; magnetT: number; guardT: number;
  sk: { dash: number; magnet: number; guard: number };
  cd: number; buffer: number; dashHit: boolean;
  pressLock: number;
  alive: boolean;
}

export interface Item { x: number; y: number; mat: Mat; r: number; rot: number; }
export interface Brick { x: number; y: number; mat: Mat; r: number; }
export interface Flying { x: number; y: number; vx: number; vy: number; mat: Mat; r: number; t: number; dist: number; }
export interface Minion { x: number; y: number; hp: number; maxHp: number; r: number; face: number; hurt: number; }

export type BossMode = 'patrol' | 'chase' | 'windupCharge' | 'charge' | 'windupSlam' | 'recover' | 'stun';

export interface Boss {
  x: number; y: number; r: number; hp: number; maxHp: number;
  mode: BossMode; modeT: number; open: boolean; mouthT: number; anim: number;
  hurt: number; phase: number; stun: number; spawnT: number;
  tx: number; ty: number; chargeDir: number;
  tele: { x: number; y: number; r: number; t: number } | null;
}

export interface LevelState {
  phase: number; time: number; lock: boolean; done: boolean; grade: string;
  banner: string; bannerT: number;
}

export interface Stats {
  feed: number; wrong: number; kills: number; bricks: number; hurt: number;
}

/** core → view 的事件（表现层据此做顿帧/震屏/飘字，逻辑层不碰渲染） */
export interface GameEvent {
  type: string;
  t?: number;
  x?: number;
  y?: number;
  v?: number;
  dx?: number;
  dy?: number;
  text?: string;
  color?: string;
  size?: number;
  n?: number;
  spd?: number;
  life?: number;
  name?: string;
}


/** 一关的布局与调参。逻辑层/渲染层都只读这里，不再直接吃 CFG 里的坐标 */
export interface LevelDef {
  id: number;
  name: string;
  sub: string;
  w: number;
  h: number;
  start: { x: number; y: number };
  /** 初始散料区 */
  field: { x0: number; x1: number; y0: number; y1: number; count: number };
  plate: { x: number; y: number; w: number; h: number };
  gate: { x: number; w: number; hp: number };
  hall: { doorX: number; doorW: number; line: number };
  cols: Array<{ x: number; y: number; r: number }>;
  boss: { x: number; y: number; hp: number; feedDmg: number; spawnEvery: number; minionCap: number; aggroLine: number };
  /** 地面分区底色（x 起、宽、rgb） */
  sectors: Array<{ x: number; w: number; c: [number, number, number] }>;
  /** 第 1 步要压出几块砖（默认 2） */
  objBricks?: number;
  /** 本关 4 步目标文案（不给就用全局 OBJ） */
  objectives?: string[];
}

export const LEVELS: LevelDef[] = [
  {
    id: 1,
    name: '第 1 关 · 前厅（教学）',
    sub: '只走一遍主线：吞 → 压砖 → 压板开门 → 喂它一块金属砖',
    w: 2000,
    h: 760,
    start: { x: 300, y: 400 },
    field: { x0: 140, x1: 820, y0: 160, y1: 620, count: 40 },   // 金属够做 3 块砖：1 块压板 + 2 块喂食，留容错
    plate: { x: 600, y: 340, w: 220, h: 170 },
    gate: { x: 900, w: 34, hp: 1 },
    hall: { doorX: 1480, doorW: 34, line: 1520 },
    cols: [
      { x: 1600, y: 220, r: 44 },
      { x: 1600, y: 560, r: 44 },
    ],
    boss: { x: 1830, y: 400, hp: 190, feedDmg: 190, spawnEvery: 999, minionCap: 0, aggroLine: 1560 },
    sectors: [
      { x: 0, w: 900, c: [22, 27, 31] },
      { x: 900, w: 580, c: [26, 32, 37] },
      { x: 1480, w: 520, c: [31, 27, 24] },
    ],
    objBricks: 1,
    objectives: [
      '吞废料，压出 1 块砖',
      '把砖吐到压板上，闸门就开',
      '穿过闸门走到它面前',
      '张嘴时喂它一块金属砖',
    ],
  },
  {
    id: 2,
    name: '第 2 关 · 分拣场',
    sub: '三段空间，先把吞 → 压实 → 吐砖 → 喂食走一遍',
    w: 2400,
    h: 760,
    start: { x: 320, y: 420 },
    field: { x0: 120, x1: 860, y0: 140, y1: 630, count: 34 },
    plate: { x: 560, y: 350, w: 220, h: 160 },
    gate: { x: 880, w: 34, hp: 3 },
    hall: { doorX: 1522, doorW: 34, line: 1560 },
    cols: [
      { x: 1780, y: 220, r: 44 },
      { x: 1780, y: 560, r: 44 },
      { x: 2150, y: 170, r: 44 },
      { x: 2150, y: 610, r: 44 },
    ],
    boss: { x: 2100, y: 400, hp: 760, feedDmg: 190, spawnEvery: 7.5, minionCap: 4, aggroLine: 1760 },
    sectors: [
      { x: 0, w: 880, c: [21, 25, 29] },
      { x: 880, w: 642, c: [25, 31, 36] },
      { x: 1522, w: 878, c: [30, 26, 23] },
    ],
  },
  {
    id: 3,
    name: '第 3 关 · 二号压缩机',
    sub: '更长的车间、四层闸门、更凶的压缩机',
    w: 3000,
    h: 760,
    start: { x: 300, y: 400 },
    field: { x0: 120, x1: 1000, y0: 140, y1: 630, count: 40 },
    plate: { x: 620, y: 320, w: 260, h: 200 },
    gate: { x: 1120, w: 36, hp: 4 },
    hall: { doorX: 2060, doorW: 36, line: 2100 },
    cols: [
      { x: 2400, y: 180, r: 44 },
      { x: 2400, y: 600, r: 44 },
      { x: 2680, y: 300, r: 44 },
      { x: 2680, y: 500, r: 44 },
      { x: 2520, y: 390, r: 40 },
    ],
    boss: { x: 2820, y: 400, hp: 950, feedDmg: 190, spawnEvery: 6, minionCap: 6, aggroLine: 2320 },
    sectors: [
      { x: 0, w: 1120, c: [22, 26, 30] },
      { x: 1120, w: 940, c: [26, 32, 37] },
      { x: 2060, w: 940, c: [32, 27, 23] },
    ],
  },
];

export const OBJ = [
  { txt: '压出 2 块砖', tip: '废料场里同材质吞满 3 件会自动压实' },
  { txt: '用砖压住压板，打开闸门', tip: '把砖吐到压板上，闸门就常开' },
  { txt: '穿过闸门，进入压缩机大厅', tip: '进去后闸门会落下，退不回来' },
  { txt: '打爆压缩机', tip: '等它张嘴喂金属砖；冲撞时躲到掩体柱后' },
];
