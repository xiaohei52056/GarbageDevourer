/**
 * 玩法内核（纯逻辑，零引擎依赖）。
 *
 * 约定：
 *  - 坐标 y 向下（与设计文档、原型一致），渲染层负责翻 Y。
 *  - 所有数值来自 GameConfig（resources/config/*.json），这里不写死平衡性数值。
 *  - 这个文件必须能在 Node 里直接 import 跑单测（见 tools/core-test.js）。
 */
import {
  GameConfig, GameState, Garbage, GarbageDef, Enemy, Projectile, Gate,
  MatKind, ModKey, Rect, LoadStateCfg, BossPhaseCfg, MAT_NAME,
} from './Types';

export interface BossRuntime {
  x: number; y: number; r: number;
  hp: number; maxHp: number;
  phase: number;
  slamT: number;
  spitT: number;
  telegraph: { x: number; y: number; r: number; t: number; max: number } | null;
  angle: number;
}

export interface FloatText { x: number; y: number; txt: string; c: string; t: number; life: number }
export interface Particle { x: number; y: number; vx: number; vy: number; life: number; max: number; r: number; c: string }
export interface Toast { txt: string; t: number; life: number }

const TAU = Math.PI * 2;
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export class Game {
  cfg: GameConfig;

  state: GameState = 'title';
  time = 0;
  t = 0;
  paused = false;

  player = {
    x: 400, y: 1150, vx: 0, vy: 0, angle: 0,
    hp: 100, energy: 100, load: 0,
    slots: [null, null] as Array<ModKey | null>,
    scale: 1, growScale: 1,
    dashT: 0, dashCD: 0, magnetT: 0, magnetCD: 0, invuln: 0,
  };

  garbage: Garbage[] = [];
  enemies: Enemy[] = [];
  projs: Projectile[] = [];
  gates: Gate[] = [];
  props: Array<{ x: number; y: number; r: number }> = [];

  materials: Record<MatKind, number> = { metal: 0, plastic: 0, paper: 0, glass: 0 };
  purity = { mat: null as MatKind | null, count: 0, mult: 1 };

  boss: BossRuntime | null = null;
  bossActive = false;
  stationOn = false;

  score = 0; eaten = 0; kills = 0; shake = 0; won = false;
  unloadT = 0; unloads = 0; growthLevel = 1;
  cam = { x: 0, y: 0 };

  texts: FloatText[] = [];
  parts: Particle[] = [];
  toasts: Toast[] = [];
  hint = '';

  /** 由输入层每帧写入：{-1..1, -1..1} */
  axis = { x: 0, y: 0 };
  /** 由渲染层写入的可见区域尺寸（已扣除安全区），相机边界用它算 */
  viewSize = { w: 1334, h: 750 };

  private spawnAcc = 0;
  private defByKey: Record<string, GarbageDef> = {};

  constructor(cfg: GameConfig) {
    this.cfg = cfg;
    for (const d of cfg.garbage) this.defByKey[d.key] = d;
    this.reset();
  }

  // ---------------------------------------------------------------- 生命周期

  reset() {
    const lv = this.cfg.level;
    const pc = this.cfg.player;
    this.state = 'title';
    this.time = lv.targetDuration;
    this.t = 0;
    this.paused = false;

    this.player = {
      x: 400, y: 1150, vx: 0, vy: 0, angle: 0,
      hp: pc.hp, energy: pc.energy, load: 0,
      slots: [null, null],
      scale: 1, growScale: 1,
      dashT: 0, dashCD: 0, magnetT: 0, magnetCD: 0, invuln: 0,
    };
    this.materials = { metal: 0, plastic: 0, paper: 0, glass: 0 };
    this.purity = { mat: null, count: 0, mult: 1 };
    this.gates = lv.gates.map((g) => ({
      ...g,
      hp: g.hp || 0,
      hpMax: g.hp || 0,
      open: false,
    }));
    this.props = (lv.props || []).slice();
    this.boss = null;
    this.bossActive = false;
    this.stationOn = false;
    this.score = 0; this.eaten = 0; this.kills = 0; this.shake = 0; this.won = false;
    this.unloadT = 0; this.unloads = 0; this.growthLevel = 1;
    this.garbage.length = 0;
    this.enemies.length = 0;
    this.projs.length = 0;
    this.texts.length = 0;
    this.parts.length = 0;
    this.toasts.length = 0;
    this.hint = '';
    this.spawnAcc = 0;
    this.populate();
    this.spawnEnemies();
    this.cam.x = this.player.x;
    this.cam.y = this.player.y;
  }

  /** 进入正式游玩（标题页点击后调用） */
  start() {
    if (this.state === 'play') return;
    this.state = 'play';
    this.toast('先撞开铁门 —— 记得先打印「撞角」');
  }

  private populate() {
    for (const z of this.cfg.level.zones) {
      if (!z.spawn) continue;
      for (const [key, n] of z.spawn) {
        for (let i = 0; i < n; i++) {
          this.spawnGarbage(
            key,
            z.rect.x + 20 + Math.random() * Math.max(1, z.rect.w - 40),
            z.rect.y + 20 + Math.random() * Math.max(1, z.rect.h - 40),
          );
        }
      }
    }
  }

  private spawnEnemies() {
    const spots = [
      { x: 760, y: 1180 }, { x: 1750, y: 1160 }, { x: 900, y: 430 },
    ];
    for (const s of spots) {
      this.enemies.push({ x: s.x, y: s.y, hp: 40, maxHp: 40, speed: 110, dmg: 8, angle: 0 });
    }
  }

  // ------------------------------------------------------------------ 查询

  has(key: ModKey): boolean { return this.player.slots[0] === key || this.player.slots[1] === key; }

  modValue(effect: string, def: number): number {
    let v = def;
    for (const m of this.cfg.modules) {
      if (!this.has(m.key)) continue;
      const e = m.effects[effect];
      if (typeof e === 'number') v *= e;
    }
    return v;
  }

  modFlag(effect: string): boolean {
    for (const m of this.cfg.modules) {
      if (this.has(m.key) && m.effects[effect] === true) return true;
    }
    return false;
  }

  loadState(): LoadStateCfg {
    const cap = this.cfg.player.loadCapacity;
    const list = this.cfg.loadStates;
    for (const s of list) {
      if (s.name === '满载') continue;
      if (this.player.load >= s.min && this.player.load < s.max) return s;
    }
    return list[list.length - 1];
  }

  get isFull(): boolean { return this.player.load >= this.cfg.player.loadCapacity; }

  swallowRadius(): number {
    const ls = this.loadState();
    const bonus = this.cfg.growth.levels
      .filter((l) => l.level <= this.growthLevel)
      .reduce((a, l) => a + l.swallowBonus, 0);
    return (this.cfg.player.swallowRadius + bonus) * ls.swallowMul
      * this.modValue('swallowRadiusMul', 1) * this.player.scale;
  }

  private inHazard(x: number, y: number, type: string) {
    for (const h of this.cfg.level.hazards) {
      if (h.type !== type) continue;
      const r = h.rect;
      if (x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h) return h;
    }
    return null;
  }

  stateName(): string {
    if (this.bossActive) return '击败废料压缩机';
    if (this.stationOn) return '进入右侧 Boss 区';
    const iron = this.gates.find((g) => g.type === 'iron');
    if (iron && !iron.open) return '撞开铁门（需要「撞角」）';
    return '回分拣中心卸货并启动';
  }

  // ------------------------------------------------------------------ 输入动作

  tryDash(): boolean {
    if (this.state !== 'play') return false;
    const s = this.cfg.skills.dash;
    if (this.player.dashCD > 0 || this.player.energy < s.energyCost) return false;
    this.player.energy -= s.energyCost;
    this.player.dashCD = s.cooldown;
    this.player.dashT = s.duration;
    this.player.vx = Math.cos(this.player.angle) * s.speed;
    this.player.vy = Math.sin(this.player.angle) * s.speed;
    this.shake = 4;
    this.burst(this.player.x, this.player.y, '#35D6E8', 8, 120);
    this.hitGates();
    return true;
  }

  tryMagnet(): boolean {
    if (this.state !== 'play') return false;
    const s = this.cfg.skills.magnet;
    if (this.player.magnetCD > 0 || this.player.energy < s.energyCost) return false;
    this.player.energy -= s.energyCost;
    this.player.magnetCD = s.cooldown;
    this.player.magnetT = s.duration;
    this.burst(this.player.x, this.player.y, '#35D6E8', 14, 220);
    return true;
  }

  /** 打印 / 换装：两槽先到先得，满了顶掉最早的 */
  printModule(key: ModKey): boolean {
    if (this.state !== 'play') return false;
    const mod = this.cfg.modules.find((m) => m.key === key);
    if (!mod) return false;
    if (this.has(key)) { this.toast('已经装上了'); return false; }

    const full = this.player.slots[0] && this.player.slots[1];
    const cost = full ? this.cfg.swapCost : this.cfg.printCost;
    if (this.materials[mod.material] < cost) {
      this.toast(MAT_NAME[mod.material] + '不足（需要 ' + cost + '）');
      return false;
    }
    this.materials[mod.material] -= cost;
    if (!this.player.slots[0]) this.player.slots[0] = key;
    else if (!this.player.slots[1]) this.player.slots[1] = key;
    else { this.player.slots[0] = this.player.slots[1]; this.player.slots[1] = key; }

    this.addText(this.player.x, this.player.y - 50, '『' + mod.name + '』已装载', '#FFC53D');
    this.burst(this.player.x, this.player.y, '#FFC53D', 16, 200);
    this.shake = 2;
    return true;
  }

  // ------------------------------------------------------------------ 主循环

  update(dt: number) {
    if (this.state !== 'play' || this.paused) { this.updateFx(dt); return; }
    this.t += dt;
    this.time -= dt;
    if (this.time <= 0) { this.time = 0; this.endGame(false); }

    this.updatePlayer(dt);
    this.updateGarbage(dt);
    this.updateStation(dt);
    this.updateEnemies(dt);
    this.updateBoss(dt);
    this.updateProjectiles(dt);
    this.updateSpawns(dt);
    this.updateFx(dt);
    this.updateCamera(dt);

    if (this.stationOn && !this.bossActive && this.player.x > 2260) this.spawnBoss();
  }

  private updatePlayer(dt: number) {
    const p = this.player;
    const pc = this.cfg.player;
    const ls = this.loadState();
    const oil = this.inHazard(p.x, p.y, 'oil');

    if (p.dashT > 0) {
      p.dashT -= dt;
      const s = this.cfg.skills.dash;
      p.vx = Math.cos(p.angle) * s.speed;
      p.vy = Math.sin(p.angle) * s.speed;
    } else {
      let sp = pc.moveSpeed * ls.moveSpeedMul * this.modValue('moveSpeedMul', 1);
      if (oil && !this.modFlag('ignoreOilSlow')) sp *= oil.moveSpeedMul;

      let ax = this.axis.x, ay = this.axis.y;
      const len = Math.hypot(ax, ay);
      if (len > 1) { ax /= len; ay /= len; }

      const k = clamp(dt * 11, 0, 1);
      p.vx = lerp(p.vx, ax * sp, k);
      p.vy = lerp(p.vy, ay * sp, k);
      if (len > 0.1) {
        const target = Math.atan2(ay, ax);
        let diff = ((target - p.angle + Math.PI * 3) % TAU) - Math.PI;
        const turn = dt * (pc.turnRate * Math.PI / 180) * ls.turnRateMul;
        p.angle += diff * clamp(turn, 0, 1);
      }
    }

    p.x += p.vx * dt;
    p.y += p.vy * dt;
    this.collide(p, 28);

    p.dashCD = Math.max(0, p.dashCD - dt);
    p.magnetCD = Math.max(0, p.magnetCD - dt);
    p.magnetT = Math.max(0, p.magnetT - dt);
    p.invuln = Math.max(0, p.invuln - dt);
    p.energy = Math.min(pc.energy, p.energy + pc.energyRegen * dt);

    const lv = this.cfg.growth.levels.filter((l) => l.level <= this.growthLevel).pop();
    const target = (lv ? lv.scale : 1) * 1.0;
    p.scale = lerp(p.scale, target, clamp(dt * 3, 0, 1));
  }

  private collide(p: { x: number; y: number }, rad: number) {
    const rr = rad;
    for (const w of this.cfg.level.walls) {
      const nx = clamp(p.x, w.x, w.x + w.w);
      const ny = clamp(p.y, w.y, w.y + w.h);
      const dx = p.x - nx, dy = p.y - ny;
      const d = Math.hypot(dx, dy);
      if (d < rr) {
        if (d < 0.001) { p.y = w.y - rr; continue; }
        p.x = nx + dx / d * rr;
        p.y = ny + dy / d * rr;
      }
    }
    for (const g of this.gates) {
      if (g.open) continue;
      if (g.type === 'glass' && this.has('wing')) continue;
      const nx = clamp(p.x, g.rect.x, g.rect.x + g.rect.w);
      const ny = clamp(p.y, g.rect.y, g.rect.y + g.rect.h);
      const dx = p.x - nx, dy = p.y - ny;
      const d = Math.hypot(dx, dy);
      if (d < rr) {
        if (d < 0.001) { p.y = g.rect.y - rr; continue; }
        p.x = nx + dx / d * rr;
        p.y = ny + dy / d * rr;
      }
    }
    for (const pr of this.props) {
      const d = Math.hypot(p.x - pr.x, p.y - pr.y);
      if (d < pr.r + rr) {
        const ux = (p.x - pr.x) / (d || 1), uy = (p.y - pr.y) / (d || 1);
        p.x = pr.x + ux * (pr.r + rr);
        p.y = pr.y + uy * (pr.r + rr);
      }
    }
    const w = this.cfg.level.world;
    p.x = clamp(p.x, 70, w.width - 70);
    p.y = clamp(p.y, 150, w.height - 70);
  }

  private overlapRect(cx: number, cy: number, cr: number, r: Rect): boolean {
    const nx = clamp(cx, r.x, r.x + r.w);
    const ny = clamp(cy, r.y, r.y + r.h);
    return Math.hypot(cx - nx, cy - ny) < cr;
  }

  private hitGates() {
    const p = this.player;
    for (const g of this.gates) {
      if (g.open) continue;
      if (!this.overlapRect(p.x, p.y, 32, g.rect)) continue;

      if (g.type === 'iron') {
        if (this.has('ram')) {
          g.hp--;
          this.burst(g.rect.x + g.rect.w / 2, g.rect.y + g.rect.h / 2, '#8FA6B8', 16, 240);
          if (g.hp <= 0) { g.open = true; this.toast('铁门被撞开！'); this.shake = 8; }
          else this.toast('铁门开裂（还需 ' + g.hp + ' 次）');
        } else {
          this.toast('装甲太厚：需要先打印「撞角」');
        }
      } else if (g.type === 'glass') {
        if (this.has('prism')) {
          g.hp -= 1;
          this.burst(g.rect.x + g.rect.w / 2, g.rect.y + g.rect.h / 2, '#7FD8C4', 20, 260);
          if (g.hp <= 0) { g.open = true; this.toast('玻璃网被切开！'); }
        } else if (this.has('wing')) {
          this.toast('纸翼从缝隙穿过');
        } else {
          this.toast('玻璃网：需要「棱镜」切割，或用「纸翼」绕行');
        }
      } else if (g.type === 'boss') {
        if (!this.stationOn) this.toast('Boss 区未启动：先回分拣中心卸货');
      }
    }
  }

  // ------------------------------------------------------------------ 吞噬

  private updateGarbage(dt: number) {
    const p = this.player;
    const sr = this.swallowRadius();
    const mouthX = p.x + Math.cos(p.angle) * 16;
    const mouthY = p.y + Math.sin(p.angle) * 16;
    const ls = this.loadState();
    const magnet = this.cfg.skills.magnet;

    for (let i = this.garbage.length - 1; i >= 0; i--) {
      const g = this.garbage[i];
      g.rot += g.spin * dt * 0.6;

      if (g.state === 'idle') {
        const d = Math.hypot(g.x - p.x, g.y - p.y);

        if (p.magnetT > 0 && g.def.mag && d < magnet.radius) {
          const pull = 1 - d / magnet.radius;
          const ux = (p.x - g.x) / (d || 1), uy = (p.y - g.y) / (d || 1);
          g.vx += ux * magnet.accel * pull * dt;
          g.vy += uy * magnet.accel * pull * dt;
        }
        const damp = Math.pow(0.9, dt * 60);
        g.vx *= damp; g.vy *= damp;
        g.x += g.vx * dt; g.y += g.vy * dt;

        // 吞不吞：半径内 + 未超载 + 质量允许（满载拒吞重物）
        const rejectMass = ls.rejectMassAbove;
        const tooHeavy = rejectMass !== undefined && g.def.mass > rejectMass;
        if (d < sr && !tooHeavy) {
          g.state = 'in';
          g.t = 0;
        }
      } else {
        g.t += dt * 3.4;
        g.x = lerp(g.x, mouthX, clamp(dt * 12, 0, 1));
        g.y = lerp(g.y, mouthY, clamp(dt * 12, 0, 1));
        if (g.t >= 1) {
          this.settle(g);
          this.garbage.splice(i, 1);
        }
      }
    }
  }

  /** 单次结算：先占位再改状态，保证同一帧被两次判定也只结一次 */
  private settle(g: Garbage) {
    if (g.settled) return;
    g.settled = true;
    g.state = 'in';

    const y = this.modValue('materialYieldMul', 1);
    if (this.purity.mat === g.def.mat) this.purity.count++;
    else { this.purity.mat = g.def.mat; this.purity.count = 1; }
    this.purity.mult = this.purity.count >= 8 ? 1.8 : this.purity.count >= 5 ? 1.5 : this.purity.count >= 3 ? 1.2 : 1;

    const gain = Math.round(g.def.val * this.purity.mult * y);
    const cap = this.cfg.matCapacity[g.def.mat] ?? 999;
    this.materials[g.def.mat] = Math.min(cap, this.materials[g.def.mat] + gain);
    this.player.load = Math.min(this.cfg.player.loadCapacity, this.player.load + g.def.mass);

    this.eaten++;
    this.score += Math.round(g.def.val * 1.5);
    this.burst(g.x, g.y, '#ffffff', 6, 150);
    this.addText(g.x, g.y - 18, '+' + gain, '#ffffff');
  }

  // ------------------------------------------------------------------ 分拣中心

  private updateStation(dt: number) {
    const st = this.cfg.level.station;
    const cx = st.rect.x + st.rect.w / 2;
    const cy = st.rect.y + st.rect.h / 2;
    const near = Math.hypot(this.player.x - cx, this.player.y - cy) < st.unloadRadius;

    if (near && this.player.load > 0) {
      this.unloadT += dt;
      if (this.unloadT >= this.cfg.unload.duration) {
        this.unloadT = 0;
        const u = this.cfg.unload;
        const gained = Math.round(this.player.load * u.scorePerLoad + u.baseBonus);
        this.score += gained;
        this.player.load = 0;
        this.unloads++;
        this.burst(this.player.x, this.player.y, '#7BE04A', 26, 260);
        this.addText(this.player.x, this.player.y - 70, '卸货 +' + gained, '#7BE04A');

        const levels = this.cfg.growth.levels;
        let lv = levels[0];
        for (const l of levels) if (this.unloads >= l.unloadsRequired) lv = l;
        if (lv.level > this.growthLevel) {
          this.growthLevel = lv.level;
          this.toast('机体 Lv.' + lv.level + '「' + lv.name + '」体型与吞噬范围提升');
        }
        if (!this.stationOn) {
          this.stationOn = true;
          const bossDoor = this.gates.find((g) => g.type === 'boss');
          if (bossDoor) bossDoor.open = true;
          this.toast('分拣中心启动！右侧 Boss 区已开启');
        }
      }
    } else {
      this.unloadT = 0;
    }
  }

  // ------------------------------------------------------------------ 敌人

  private updateEnemies(dt: number) {
    const p = this.player;
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      const d = Math.hypot(e.x - p.x, e.y - p.y);
      if (d < 430) {
        const ux = (p.x - e.x) / (d || 1), uy = (p.y - e.y) / (d || 1);
        e.x += ux * e.speed * dt;
        e.y += uy * e.speed * dt;
        e.angle = Math.atan2(uy, ux);
      } else {
        e.angle += dt * 0.7;
        e.x += Math.cos(e.angle) * e.speed * 0.35 * dt;
        e.y += Math.sin(e.angle) * e.speed * 0.35 * dt;
      }
      this.collide(e, 22);

      if (d < 46 && p.invuln <= 0) this.damagePlayer(e.dmg);

      if (p.dashT > 0 && d < 70) {
        const mul = this.modValue('dashDamageMul', 1);
        e.hp -= 46 * mul;
        this.burst(e.x, e.y, '#FF6A3D', 10, 200);
        if (e.hp <= 0) {
          this.kills++;
          this.score += 60;
          this.burst(e.x, e.y, '#FF6A3D', 22, 300);
          this.addText(e.x, e.y - 30, '+60', '#FFC53D');
          this.enemies.splice(i, 1);
        }
      }
    }
  }

  damagePlayer(dmg: number) {
    const p = this.player;
    if (p.invuln > 0 || this.state !== 'play') return;
    const real = Math.max(1, Math.round(dmg * this.modValue('damageTakenMul', 1)));
    p.hp -= real;
    p.invuln = this.cfg.player.invulnTime;
    this.shake = 7;
    this.burst(p.x, p.y, '#FF6A3D', 12, 180);
    this.addText(p.x, p.y - 50, '-' + real, '#FF6A3D');

    // 棱镜脆性：受击有概率崩角
    if (this.has('prism') && Math.random() < 0.15) {
      this.player.slots = this.player.slots.map((s) => (s === 'prism' ? null : s)) as Array<ModKey | null>;
      this.toast('棱镜崩角了 —— 需要重新打印');
    }
    if (p.hp <= 0) { p.hp = 0; this.endGame(false); }
  }

  // ------------------------------------------------------------------ Boss

  private spawnBoss() {
    const b = this.cfg.level.boss;
    const phase = b.phases[0];
    this.boss = {
      x: b.position.x, y: b.position.y, r: b.radius,
      hp: b.hp, maxHp: b.hp,
      phase: phase.phase,
      slamT: 2.2, spitT: 2.6, telegraph: null,
      angle: Math.PI / 2,
    };
    this.bossActive = true;
    this.toast('废料压缩机启动 —— 装甲合拢');

    // 场地预置一批料，别让 Arena 空着
    if (b.arenaSpawn) {
      const seed: Array<[string, number, number]> = [
        ['iron', 2320, 560], ['iron', 2320, 1210], ['gbot', 3300, 1180],
        ['gbot', 3300, 560], ['bottle', 2600, 1270], ['can', 3060, 400],
      ];
      for (const [k, x, y] of seed) this.spawnGarbage(k, x, y);
    }
  }

  private phaseCfg(): BossPhaseCfg {
    const phases = this.cfg.level.boss.phases;
    const b = this.boss!;
    for (const ph of phases) if (b.hp > ph.hpUntil) return ph;
    return phases[phases.length - 1];
  }

  private updateBoss(dt: number) {
    const b = this.boss;
    if (!b) return;
    const p = this.player;
    const d = Math.hypot(b.x - p.x, b.y - p.y);

    const phases = this.cfg.level.boss.phases;
    for (const ph of phases) {
      if (b.phase < ph.phase && b.hp <= phases[ph.phase - 2].hpUntil) {
        b.phase = ph.phase;
        this.shake = 10;
        this.toast('阶段 ' + ph.phase + '：' + ph.name);
        this.burst(b.x, b.y, '#FF6A3D', 30, 320);
      }
    }
    const cur = this.phaseCfg();

    if (cur.spit) {
      b.spitT -= dt;
      if (b.spitT <= 0) {
        b.spitT = cur.spit.cooldown;
        const base = Math.atan2(p.y - b.y, p.x - b.x);
        for (let i = 0; i < cur.spit.count; i++) {
          const off = (i - (cur.spit.count - 1) / 2) * cur.spit.spread;
          const a = base + off;
          this.projs.push({
            x: b.x + Math.cos(a) * 90, y: b.y + Math.sin(a) * 90,
            vx: Math.cos(a) * cur.spit.speed, vy: Math.sin(a) * cur.spit.speed,
            r: 14, t: 0, reflect: false,
          });
        }
        this.shake = 3;
      }
    }

    if (cur.slam) {
      b.slamT -= dt;
      if (b.slamT <= 0 && !b.telegraph) {
        b.telegraph = { x: p.x, y: p.y, r: cur.slam.radius, t: cur.slam.telegraph, max: cur.slam.telegraph };
        b.slamT = cur.slam.cooldown;
      }
    }

    if (b.telegraph) {
      b.telegraph.t -= dt;
      if (b.telegraph.t <= 0) {
        const tg = b.telegraph;
        this.burst(tg.x, tg.y, '#FF6A3D', 28, 320);
        this.shake = 9;
        if (Math.hypot(p.x - tg.x, p.y - tg.y) < tg.r) this.damagePlayer(cur.slam ? cur.slam.damage : 20);
        b.telegraph = null;
      }
    }

    if (d < b.r + 26 && p.invuln <= 0) this.damagePlayer(10);

    if (p.dashT > 0 && d < b.r + 46) {
      const rule = cur.damageRule || {};
      let dmg = rule.otherDamage || 16;
      if (rule.onlyModule) {
        dmg = this.has(rule.onlyModule) ? (rule.ramDamage || dmg) : (rule.otherDamage || 16);
      } else if (rule.prismDamage) {
        dmg = this.has('prism') ? rule.prismDamage : (rule.otherDamage || 42);
      } else if (rule.dashDamage) {
        dmg = rule.dashDamage * this.modValue('dashDamageMul', 1);
      }
      if (rule.reflectDamage && this.has('shield')) dmg = Math.max(dmg, rule.reflectDamage * 0.5);
      b.hp -= dmg;
      this.shake = 8;
      this.burst(p.x, p.y, '#FFC53D', 14, 240);
      this.addText(b.x, b.y - 150, '-' + Math.round(dmg), '#FFC53D');
      if (b.hp <= 0) { b.hp = 0; this.endGame(true); }
    }
  }

  private updateProjectiles(dt: number) {
    const p = this.player;
    const b = this.boss;
    const w = this.cfg.level.world;

    for (let i = this.projs.length - 1; i >= 0; i--) {
      const pr = this.projs[i];
      pr.x += pr.vx * dt; pr.y += pr.vy * dt; pr.t += dt;

      if (pr.x < 0 || pr.x > w.width || pr.y < 0 || pr.y > w.height || pr.t > 6) {
        this.projs.splice(i, 1); continue;
      }

      if (!pr.reflect && Math.hypot(pr.x - p.x, pr.y - p.y) < 30 + pr.r) {
        if (this.modFlag('reflectProjectile')) {
          const a = Math.atan2(b ? b.y - pr.y : 0, b ? b.x - pr.x : 1);
          pr.vx = Math.cos(a) * 620; pr.vy = Math.sin(a) * 620;
          pr.reflect = true;
          this.burst(pr.x, pr.y, '#F08A3C', 10, 220);
          this.addText(p.x, p.y - 60, '反弹！', '#F08A3C');
        } else {
          this.damagePlayer(12);
          this.projs.splice(i, 1); continue;
        }
      } else if (pr.reflect && b && Math.hypot(pr.x - b.x, pr.y - b.y) < b.r) {
        const dmg = this.cfg.level.boss.phases[1].damageRule?.reflectDamage || 78;
        b.hp -= dmg;
        this.burst(pr.x, pr.y, '#FFC53D', 20, 300);
        this.addText(b.x, b.y - 150, '-' + dmg, '#FFC53D');
        this.shake = 8;
        this.projs.splice(i, 1);
        if (b.hp <= 0) { b.hp = 0; this.endGame(true); }
        continue;
      }
    }
  }

  // ------------------------------------------------------------------ 刷料

  private updateSpawns(dt: number) {
    if (this.garbage.length > 92) return;
    this.spawnAcc += dt;
    if (this.spawnAcc < 1.4) return;
    this.spawnAcc = 0;

    const lv = this.cfg.level;
    if (this.bossActive && lv.boss.arenaSpawn) {
      const a = lv.boss.arenaSpawn;
      const pool = a.pool;
      const k = pool[Math.floor(Math.random() * pool.length)];
      this.spawnGarbage(k, a.rect.x + Math.random() * a.rect.w, a.rect.y + Math.random() * a.rect.h);
      return;
    }
    const zones = lv.zones.filter((z) => z.spawn && z.spawn.length);
    if (!zones.length) return;
    const z = zones[Math.floor(Math.random() * zones.length)];
    const item = z.spawn![Math.floor(Math.random() * z.spawn!.length)];
    this.spawnGarbage(item[0], z.rect.x + 20 + Math.random() * (z.rect.w - 40), z.rect.y + 20 + Math.random() * (z.rect.h - 40));
  }

  spawnGarbage(key: string, x: number, y: number) {
    const def = this.defByKey[key];
    if (!def) return;
    this.garbage.push({
      key, def, x, y, vx: 0, vy: 0, r: def.r,
      state: 'idle', settled: false, t: 0, rot: Math.random() * TAU, spin: Math.random() * 2 - 1,
    });
  }

  // ------------------------------------------------------------------ 相机 / FX

  private updateCamera(dt: number) {
    const lv = this.cfg.level;
    const p = this.player;
    const z = lv.camera.zoom;
    let fx = p.x, fy = p.y;
    if (this.bossActive && this.boss) {
      const w = lv.camera.bossFramingWeight;
      fx = p.x + (this.boss.x - p.x) * w;
      fy = p.y + (this.boss.y - p.y) * w * 0.7;
    }
    const lookX = fx + p.vx * 0.22;
    const lookY = fy + p.vy * 0.22 - 30;

    // 夹到世界边界内，避免相机看到画布外的空白
    const hw = this.viewSize.w / (2 * z);
    const hh = this.viewSize.h / (2 * z);
    const wx = lv.world.width, wy = lv.world.height;
    const tx = wx > hw * 2 ? clamp(lookX, hw, wx - hw) : wx / 2;
    const ty = wy > hh * 2 ? clamp(lookY, hh, wy - hh) : wy / 2;

    const k = clamp(dt * lv.camera.smoothK, 0, 1);
    this.cam.x = lerp(this.cam.x, tx, k);
    this.cam.y = lerp(this.cam.y, ty, k);
  }

  addText(x: number, y: number, txt: string, c: string) {
    if (this.texts.length > 24) this.texts.shift();
    this.texts.push({ x, y, txt, c, t: 0, life: 0.9 });
  }

  toast(txt: string) {
    if (this.toasts.length > 3) this.toasts.shift();
    this.toasts.push({ txt, t: 0, life: 2.4 });
  }

  burst(x: number, y: number, c: string, n = 6, spd = 140) {
    if (this.parts.length > 120) return;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU;
      const s = spd * (0.35 + Math.random() * 0.65);
      this.parts.push({
        x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s,
        life: 0.25 + Math.random() * 0.35, max: 0.6, r: 2 + Math.random() * 3, c,
      });
    }
  }

  private updateFx(dt: number) {
    for (let i = this.parts.length - 1; i >= 0; i--) {
      const p = this.parts[i];
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vx *= Math.pow(0.94, dt * 60);
      p.vy *= Math.pow(0.94, dt * 60);
      p.life -= dt;
      if (p.life <= 0) this.parts.splice(i, 1);
    }
    for (let i = this.texts.length - 1; i >= 0; i--) {
      const t = this.texts[i];
      t.t += dt; t.y -= 34 * dt;
      if (t.t >= t.life) this.texts.splice(i, 1);
    }
    for (let i = this.toasts.length - 1; i >= 0; i--) {
      this.toasts[i].t += dt;
      if (this.toasts[i].t >= this.toasts[i].life) this.toasts.splice(i, 1);
    }
    this.shake = Math.max(0, this.shake - dt * 26);
  }

  endGame(win: boolean) {
    if (this.state === 'over') return;
    this.state = 'over';
    this.won = win;
    this.shake = 14;
  }
}

export { clamp, lerp, TAU };
