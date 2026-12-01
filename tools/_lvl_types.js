const fs = require("fs");
const p = "game/assets/scripts/core/v8/Types.ts";
let s = fs.readFileSync(p, "utf8");

const add = `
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
}

export const LEVELS: LevelDef[] = [
  {
    id: 1,
    name: '第 1 关 · 分拣场（教程）',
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
    id: 2,
    name: '第 2 关 · 二号压缩机',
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
`;

s = s.replace("export const OBJ = [", add + "\nexport const OBJ = [");
fs.writeFileSync(p, s, "utf8");
console.log("types ok");
