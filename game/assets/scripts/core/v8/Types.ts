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
  /** 闸门：开放地图里只锁 Boss 大院入口那一段（y0..y1），其余全图自由 */
  gate: { x: number; w: number; hp: number; y0?: number; y1?: number };
  hall: { doorX: number; doorW: number; line: number; y0?: number; y1?: number };
  cols: Array<{ x: number; y: number; r: number }>;
  boss: { x: number; y: number; hp: number; feedDmg: number; spawnEvery: number; minionCap: number; aggroLine: number };
  /** 地面分区底色（x 起、宽、rgb） */
  sectors: Array<{ x: number; w: number; c: [number, number, number] }>;
  /** 分区名（参考图的大号半透明区标），可选 */
  sectorNames?: string[];
  /** 场景主题：街道 / 建筑室内+家具 / 车辆坟场+地表 */
  theme?: 'street' | 'interior' | 'junkyard';
  /** 开放地图的实体墙（AABB），只挡玩家；Boss 大院除闸门段外由此封死 */
  walls?: Array<{ x: number; y: number; w: number; h: number }>;
  /** 第 1 步要压出几块砖（默认 2） */
  objBricks?: number;
  /** 本关 4 步目标文案（不给就用全局 OBJ） */
  objectives?: string[];
}

/** 开放城市单图：全图自由多路径，闸门只锁 Boss 回收大院入口那一段 */
export const LEVELS: LevelDef[] = [
  {
    id: 1,
    name: '城市街区 · 开放回收场',
    sub: '全图自由吞料压砖；压板开闸后进入回收大院打爆压缩机',
    theme: 'street',
    w: 3600,
    h: 2400,
    start: { x: 600, y: 1200 },
    field: { x0: 200, x1: 3400, y0: 200, y1: 2200, count: 150 },
    plate: { x: 1500, y: 1120, w: 240, h: 180 },
    gate: { x: 2600, w: 36, hp: 3, y0: 900, y1: 1500 },
    hall: { doorX: 2600, doorW: 36, line: 2660, y0: 900, y1: 1500 },
    walls: [
      { x: 2600, y: 880, w: 980, h: 20 },
      { x: 2600, y: 1500, w: 980, h: 20 },
      { x: 3560, y: 880, w: 20, h: 640 },
    ],
    cols: [
      { x: 900, y: 600, r: 50 },
      { x: 900, y: 1800, r: 50 },
      { x: 1800, y: 500, r: 50 },
      { x: 1800, y: 1900, r: 50 },
      { x: 2300, y: 1200, r: 46 },
      { x: 3000, y: 600, r: 46 },
      { x: 3000, y: 1800, r: 46 },
      { x: 2900, y: 1000, r: 40 },
      { x: 2900, y: 1400, r: 40 },
    ],
    boss: { x: 3150, y: 1200, hp: 760, feedDmg: 190, spawnEvery: 7.5, minionCap: 4, aggroLine: 2700 },
    sectors: [
      { x: 0, w: 1400, c: [26, 29, 33] },
      { x: 1400, w: 1200, c: [28, 31, 36] },
      { x: 2600, w: 1000, c: [33, 29, 26] },
    ],
    sectorNames: ['A · 老城街区', 'B · 中央广场', 'C · 回收大院'],
    objBricks: 2,
    objectives: [
      '在街区吞废料，压出 2 块砖',
      '把砖吐到中央广场压板上，开闸',
      '从大院入口闸门进去（其余墙翻不过）',
      '张嘴时喂它金属砖，打爆压缩机',
    ],
  },
];

/** 旧三关线性布局（备查/回退，不再使用） */
export const LEVELS_LEGACY: LevelDef[] = [
  {
    id: 1,
    name: '第 1 关 · 街区（教学）',
    sub: '只走一遍主线：吞 → 压砖 → 压板开门 → 喂它一块金属砖',
    theme: 'street',
    w: 2800,
    h: 1100,
    start: { x: 300, y: 550 },
    field: { x0: 140, x1: 1000, y0: 200, y1: 900, count: 46 },
    plate: { x: 760, y: 480, w: 220, h: 170 },
    gate: { x: 1150, w: 34, hp: 1 },
    hall: { doorX: 2050, doorW: 34, line: 2100 },
    cols: [
      { x: 2250, y: 300, r: 44 },
      { x: 2250, y: 800, r: 44 },
      { x: 2500, y: 550, r: 40 },
    ],
    boss: { x: 2600, y: 550, hp: 190, feedDmg: 190, spawnEvery: 999, minionCap: 0, aggroLine: 2200 },
    sectors: [
      { x: 0, w: 1150, c: [24, 28, 33] },
      { x: 1150, w: 900, c: [28, 33, 39] },
      { x: 2050, w: 750, c: [33, 28, 26] },
    ],
    sectorNames: ['A · 街区', 'B · 中转站', 'C · 压缩大厅'],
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
    name: '第 2 关 · 楼宇',
    sub: '办公区到家具仓，先把吞 → 压实 → 吐砖 → 喂食走一遍',
    theme: 'interior',
    w: 3200,
    h: 1200,
    start: { x: 320, y: 600 },
    field: { x0: 120, x1: 1050, y0: 200, y1: 1000, count: 40 },
    plate: { x: 720, y: 520, w: 220, h: 160 },
    gate: { x: 1150, w: 34, hp: 3 },
    hall: { doorX: 2100, doorW: 34, line: 2150 },
    cols: [
      { x: 2350, y: 300, r: 44 },
      { x: 2350, y: 900, r: 44 },
      { x: 2700, y: 250, r: 44 },
      { x: 2700, y: 950, r: 44 },
      { x: 2550, y: 600, r: 40 },
    ],
    boss: { x: 2850, y: 600, hp: 760, feedDmg: 190, spawnEvery: 7.5, minionCap: 4, aggroLine: 2400 },
    sectors: [
      { x: 0, w: 1150, c: [26, 29, 34] },
      { x: 1150, w: 950, c: [30, 34, 40] },
      { x: 2100, w: 1100, c: [34, 29, 26] },
    ],
    sectorNames: ['A · 办公区', 'B · 家具仓', 'C · 压缩大厅'],
  },
  {
    id: 3,
    name: '第 3 关 · 车辆坟场',
    sub: '更长的荒地、四层闸门、更凶的压缩机',
    theme: 'junkyard',
    w: 3800,
    h: 1300,
    start: { x: 300, y: 650 },
    field: { x0: 120, x1: 1200, y0: 220, y1: 1080, count: 46 },
    plate: { x: 800, y: 560, w: 260, h: 200 },
    gate: { x: 1400, w: 36, hp: 4 },
    hall: { doorX: 2600, doorW: 36, line: 2650 },
    cols: [
      { x: 2900, y: 300, r: 44 },
      { x: 2900, y: 1000, r: 44 },
      { x: 3200, y: 450, r: 44 },
      { x: 3200, y: 850, r: 44 },
      { x: 3050, y: 650, r: 40 },
    ],
    boss: { x: 3500, y: 650, hp: 950, feedDmg: 190, spawnEvery: 6, minionCap: 6, aggroLine: 3000 },
    sectors: [
      { x: 0, w: 1400, c: [25, 28, 32] },
      { x: 1400, w: 1200, c: [29, 33, 38] },
      { x: 2600, w: 1200, c: [35, 29, 25] },
    ],
    sectorNames: ['A · 车辆坟场', 'B · 地表荒地', 'C · 压缩大厅'],
  },
];

export const OBJ = [
  { txt: '压出 2 块砖', tip: '废料场里同材质吞满 3 件会自动压实' },
  { txt: '用砖压住压板，打开闸门', tip: '把砖吐到压板上，闸门就常开' },
  { txt: '穿过闸门，进入压缩机大厅', tip: '进去后闸门会落下，退不回来' },
  { txt: '打爆压缩机', tip: '等它张嘴喂金属砖；冲撞时躲到掩体柱后' },
];
