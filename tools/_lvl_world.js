const fs = require("fs");
const p = "game/assets/scripts/core/v8/World.ts";
let s = fs.readFileSync(p, "utf8");
const rep = (a, b, expect) => {
  const n = s.split(a).length - 1;
  if (n === 0) throw new Error("miss: " + a);
  if (expect !== undefined && n !== expect) throw new Error("count " + n + " != " + expect + " for " + a);
  s = s.split(a).join(b);
};
const repAll = (a, b) => { s = s.split(a).join(b); };

// import
rep(`import {
  Boss, Brick, CFG, Flying, GameEvent, Item, LevelState, MATS, MAT_NAME, Mat, Minion,
  OBJ, Player, Stats, WORLD,
} from './Types';`,
`import {
  Boss, Brick, CFG, Flying, GameEvent, Item, LevelDef, LEVELS, LevelState, MATS, MAT_NAME,
  Mat, Minion, OBJ, Player, Stats,
} from './Types';`);

// 字段
rep(`  plateOn = false;
  gateHp = CFG.gate.hp;`,
`  /** 当前关卡配置 */
  L: LevelDef = LEVELS[0];
  levelIdx = 0;
  plateOn = false;
  gateHp = LEVELS[0].gate.hp;`);

// 构造 + 切关
rep(`  constructor(seed = 12345) { this.reset(seed); }`,
`  constructor(seed = 12345, levelIdx = 0) {
    this.levelIdx = clamp(levelIdx, 0, LEVELS.length - 1);
    this.L = LEVELS[this.levelIdx];
    this.reset(seed);
  }

  /** 切关：换布局后重开（同一个种子也会得到不同局面，因为布局变了） */
  loadLevel(idx: number, seed = this.seed) {
    this.levelIdx = clamp(idx, 0, LEVELS.length - 1);
    this.L = LEVELS[this.levelIdx];
    this.reset(seed);
  }`);

// reset 内
rep(`    this.gateHp = CFG.gate.hp;`, `    this.gateHp = this.L.gate.hp;`);
rep(`      x: 320, y: 420, vx: 0, vy: 0`, `      x: this.L.start.x, y: this.L.start.y, vx: 0, vy: 0`);
rep(`      x: 2100, y: 400, r: CFG.boss.r, hp: CFG.boss.hp, maxHp: CFG.boss.hp,
      mode: 'patrol', modeT: 0, open: false, mouthT: CFG.boss.mouthOpen, anim: 0,
      hurt: 0, phase: 1, stun: 0, spawnT: CFG.boss.spawnEvery,
      tx: 2100, ty: 400, chargeDir: 0, tele: null,`,
`      x: this.L.boss.x, y: this.L.boss.y, r: CFG.boss.r, hp: this.L.boss.hp, maxHp: this.L.boss.hp,
      mode: 'patrol', modeT: 0, open: false, mouthT: CFG.boss.mouthOpen, anim: 0,
      hurt: 0, phase: 1, stun: 0, spawnT: this.L.boss.spawnEvery,
      tx: this.L.boss.x, ty: this.L.boss.y, chargeDir: 0, tele: null,`);

rep(`    // 废料场散料（只用 A 区，B/C 区缺料时靠小怪掉落补）
    for (let i = 0; i < 34; i++) {
      this.items.push({
        x: this.rng.range(120, 860),
        y: this.rng.range(140, 630),`,
`    // 废料场散料（只铺 A 区，B/C 区缺料时靠小怪掉落补）
    const F = this.L.field;
    for (let i = 0; i < F.count; i++) {
      this.items.push({
        x: this.rng.range(F.x0, F.x1),
        y: this.rng.range(F.y0, F.y1),`);

rep(`    this.emit({ type: 'toast', text: 'WASD 移动　J 吐砖　L 冲刺　K 磁吸　E 护盾' });`,
`    this.level.banner = this.L.name;
    this.level.bannerT = 2.8;
    this.emit({ type: 'toast', text: 'WASD 移动　J 吐砖　L 冲刺　K 磁吸　E 护盾' });`);

// 布局常量全部改读关卡
repAll("CFG.gate", "this.L.gate");
repAll("CFG.plate", "this.L.plate");
repAll("CFG.hall", "this.L.hall");
repAll("CFG.cols", "this.L.cols");
repAll("WORLD.w", "this.L.w");
repAll("WORLD.h", "this.L.h");
repAll("CFG.boss.spawnEvery", "this.L.boss.spawnEvery");
repAll("CFG.boss.minionCap", "this.L.boss.minionCap");
repAll("CFG.boss.feedDmg", "this.L.boss.feedDmg");
rep("clamp(b.x + this.rng.range(-190, 190), 1760, this.L.w - 160)",
    "clamp(b.x + this.rng.range(-190, 190), this.L.boss.aggroLine, this.L.w - 160)");

fs.writeFileSync(p, s, "utf8");
console.log("world patched");
