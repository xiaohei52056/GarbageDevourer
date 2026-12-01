const fs = require("fs");
const p = "game/assets/scripts/core/v8/Types.ts";
let s = fs.readFileSync(p, "utf8");
const rep = (a, b) => { if (!s.includes(a)) throw new Error("miss: " + a.slice(0, 60)); s = s.replace(a, b); };

// 1) LevelDef 增加可选字段
rep(`  /** 地面分区底色（x 起、宽、rgb） */
  sectors: Array<{ x: number; w: number; c: [number, number, number] }>;`,
`  /** 地面分区底色（x 起、宽、rgb） */
  sectors: Array<{ x: number; w: number; c: [number, number, number] }>;
  /** 第 1 步要压出几块砖（默认 2） */
  objBricks?: number;
  /** 本关 4 步目标文案（不给就用全局 OBJ） */
  objectives?: string[];`);

// 2) 关卡表前面插入教学关，原来的改名为 2、3 关
rep(`export const LEVELS: LevelDef[] = [
  {
    id: 1,
    name: '第 1 关 · 分拣场（教程）',`,
`export const LEVELS: LevelDef[] = [
  {
    id: 1,
    name: '第 1 关 · 前厅（教学）',
    sub: '只走一遍主线：吞 → 压砖 → 压板开门 → 喂它一块金属砖',
    w: 2000,
    h: 760,
    start: { x: 300, y: 400 },
    field: { x0: 140, x1: 820, y0: 160, y1: 620, count: 32 },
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
    name: '第 2 关 · 分拣场',`);

rep(`    id: 2,
    name: '第 3 关 · 二号压缩机',`, `    id: 3,
    name: '第 3 关 · 二号压缩机',`);
fs.writeFileSync(p, s, "utf8");
console.log("types ok");
