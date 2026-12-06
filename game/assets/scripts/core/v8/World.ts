/**
 * V8 内核：世界状态与固定步长逻辑（纯 TS，不 import 'cc'）
 * 端口来源：原型/v8-level-space.html —— 数值、判定顺序、状态机全部对齐。
 *
 * 设计约定：
 * 1) 逻辑层不碰渲染，只把"表现需求"塞进 events，由 view 消费（顿帧/震屏/飘字/音效）。
 * 2) 所有随机走种子 RNG，保证同种子可复现（联机与回归测试都靠这个）。
 * 3) 双人/联机预留 player 数组，当前只有 1 名玩家。
 */

import {
  Boss, Brick, CFG, Flying, GameEvent, Item, LevelDef, LEVELS, LevelState, MATS, MAT_NAME,
  Mat, Minion, OBJ, Player, Stats,
} from './Types';

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const dist = (ax: number, ay: number, bx: number, by: number) => Math.hypot(ax - bx, ay - by);

/** 线性同余，够用且可复现 */
class Rng {
  private s: number;
  constructor(seed: number) { this.s = seed >>> 0 || 1; }
  next(): number {
    this.s = (this.s * 1664525 + 1013904223) >>> 0;
    return this.s / 4294967296;
  }
  range(a: number, b: number) { return a + this.next() * (b - a); }
  int(n: number) { return Math.floor(this.next() * n); }
}

export class World {
  players: Player[] = [];
  items: Item[] = [];
  bricks: Brick[] = [];
  flying: Flying[] = [];
  minions: Minion[] = [];
  boss!: Boss;
  /** 当前关卡配置 */
  L: LevelDef = LEVELS[0];
  levelIdx = 0;
  plateOn = false;
  gateHp = LEVELS[0].gate.hp;
  level!: LevelState;
  stats!: Stats;
  t = 0;
  over = false;
  win = false;
  events: GameEvent[] = [];

  private rng: Rng = new Rng(1);
  private seed = 1;
  private input = { mx: 0, my: 0 };
  private queue: string[] = [];

  constructor(seed = 12345, levelIdx = 0) {
    this.levelIdx = clamp(levelIdx, 0, LEVELS.length - 1);
    this.L = LEVELS[this.levelIdx];
    this.reset(seed);
  }

  /** 切关：换布局后重开（同一个种子也会得到不同局面，因为布局变了） */
  loadLevel(idx: number, seed = this.seed) {
    this.levelIdx = clamp(idx, 0, LEVELS.length - 1);
    this.L = LEVELS[this.levelIdx];
    this.reset(seed);
  }

  // ---------------------------------------------------------------- 生命周期
  reset(seed = this.seed) {
    this.seed = seed;
    this.rng = new Rng(seed);
    this.t = 0;
    this.over = false;
    this.win = false;
    this.events.length = 0;
    this.items.length = 0;
    this.bricks.length = 0;
    this.flying.length = 0;
    this.minions.length = 0;
    this.plateOn = false;
    this.gateHp = this.L.gate.hp;
    this.stats = { feed: 0, wrong: 0, kills: 0, bricks: 0, hurt: 0 };
    this.level = { phase: 0, time: 0, lock: false, done: false, grade: '', banner: '', bannerT: 0 };

    const p: Player = {
      x: this.L.start.x, y: this.L.start.y, vx: 0, vy: 0, r: CFG.player.r, facing: 0,
      belly: { metal: 0, plastic: 0, paper: 0, glass: 0 },
      rack: [],
      press: { mat: null, t: 0 },
      hp: CFG.player.hp, maxHp: CFG.player.hp,
      invuln: 0, dashT: 0, magnetT: 0, guardT: 0,
      sk: { dash: 0, magnet: 0, guard: 0 },
      cd: 0, buffer: 0, dashHit: false, pressLock: 0, alive: true,
    };
    this.players = [p];

    this.boss = {
      x: this.L.boss.x, y: this.L.boss.y, r: CFG.boss.r, hp: this.L.boss.hp, maxHp: this.L.boss.hp,
      mode: 'patrol', modeT: 0, open: false, mouthT: CFG.boss.mouthOpen, anim: 0,
      hurt: 0, phase: 1, stun: 0, spawnT: this.L.boss.spawnEvery,
      tx: this.L.boss.x, ty: this.L.boss.y, chargeDir: 0, tele: null,
    };

    // 废料场散料（只铺 A 区，B/C 区缺料时靠小怪掉落补）
    const F = this.L.field;
    for (let i = 0; i < F.count; i++) {
      this.items.push({
        x: this.rng.range(F.x0, F.x1),
        y: this.rng.range(F.y0, F.y1),
        mat: MATS[i % 4],
        r: 14,
        rot: this.rng.range(0, Math.PI * 2),
      });
    }
    this.level.banner = this.L.name;
    this.level.bannerT = 2.8;
    this.emit({ type: 'toast', text: 'WASD 移动　J 吐砖　L 冲刺　K 磁吸　E 护盾' });
  }

  // ---------------------------------------------------------------- 输入
  setMove(mx: number, my: number) { this.input.mx = mx; this.input.my = my; }
  request(action: 'spit' | 'dash' | 'magnet' | 'guard') { this.queue.push(action); }

  // ---------------------------------------------------------------- 查询
  get player(): Player { return this.players[0]; }
  gateClosed(): boolean { return !this.plateOn && this.gateHp > 0; }
  objProgress(): [number, number] {
    const L = this.level, b = this.boss;
    switch (L.phase) {
      case 0: { const need = this.L.objBricks ?? 2; return [Math.min(this.stats.bricks, need), need]; }
      case 1: return [this.plateOn || this.gateHp <= 0 ? 1 : 0, 1];
      case 2: return [L.lock ? 1 : 0, 1];
      case 3: return [Math.round(b.maxHp - b.hp), b.maxHp];
      default: return [1, 1];
    }
  }
  /** 本关第 i 步的目标文案（关卡没写就用全局 OBJ） */
  objText(i: number): string {
    const o = this.L.objectives;
    if (o && o[i]) return o[i];
    const k = Math.max(0, Math.min(OBJ.length - 1, i));
    return OBJ[k].txt;
  }

  objDone(): boolean {
    const L = this.level;
    if (L.phase === 0) return this.stats.bricks >= (this.L.objBricks ?? 2);
    if (L.phase === 1) return this.plateOn || this.gateHp <= 0;
    if (L.phase === 2) return L.lock;
    return this.over && this.win;
  }

  // ---------------------------------------------------------------- 主循环
  step(dt: number) {
    dt = Math.min(Math.max(dt, 0), 1 / 20);
    if (this.over) { this.stepLevel(dt); return; }
    this.t += dt;

    this.stepBoss(dt);
    this.stepPlayer(dt);
    this.stepFlying(dt);
    this.stepMinions(dt);
    this.stepPlate();
    this.stepLevel(dt);
    this.queue.length = 0;
  }

  /** 测试/回放用：跑固定秒数 */
  stepFor(sec: number, dt = 1 / 60) {
    const n = Math.round(sec / dt);
    for (let i = 0; i < n; i++) this.step(dt);
  }

  // ---------------------------------------------------------------- 玩家
  private stepPlayer(dt: number) {
    const p = this.player;
    if (!p.alive) return;

    this.stepPress(dt);
    p.cd = Math.max(0, p.cd - dt);
    p.pressLock = Math.max(0, p.pressLock - dt);
    p.invuln = Math.max(0, p.invuln - dt);
    p.dashT = Math.max(0, p.dashT - dt);
    p.magnetT = Math.max(0, p.magnetT - dt);
    p.guardT = Math.max(0, p.guardT - dt);
    p.sk.dash = Math.max(0, p.sk.dash - dt);
    p.sk.magnet = Math.max(0, p.sk.magnet - dt);
    p.sk.guard = Math.max(0, p.sk.guard - dt);

    // 输入队列
    for (const a of this.queue) {
      if (a === 'spit') p.buffer = 0.12;
      else this.useSkill(a as 'dash' | 'magnet' | 'guard');
    }

    let ax = this.input.mx, ay = this.input.my;
    const len = Math.hypot(ax, ay);
    if (len > 1) { ax /= len; ay /= len; }

    if (p.dashT <= 0) {
      const spd = CFG.player.speed * (p.press.mat ? CFG.player.pressSlow : 1) * (p.guardT > 0 ? 0.55 : 1);
      const k = Math.min(1, dt * CFG.player.accel);
      p.vx = lerp(p.vx, ax * spd, k);
      p.vy = lerp(p.vy, ay * spd, k);
      if (len > 0.1) {
        const target = Math.atan2(ay, ax);
        const diff = ((target - p.facing + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
        p.facing += diff * Math.min(1, dt * CFG.player.faceLerp);
      }
    }

    p.x = clamp(p.x + p.vx * dt, 40, this.L.w - 40);
    this.resolveCols(p);
    this.resolveWalls(p);
    const hy0 = this.L.hall.y0 ?? 0, hy1 = this.L.hall.y1 ?? this.L.h;
    const inHallBand = p.y > hy0 && p.y < hy1;
    if (this.level.lock && inHallBand && p.x < this.L.hall.line - p.r) { p.x = this.L.hall.line - p.r; p.vx = Math.max(0, p.vx); }
    if (!this.level.lock && inHallBand && p.x > this.L.hall.line) {
      this.level.lock = true;
      this.level.bannerT = 2.2;
      this.level.banner = '大厅封锁 —— 打爆压缩机';
      this.emit({ type: 'shake', v: 12 });
      this.emit({ type: 'flash', color: '255,106,61' });
      this.emit({ type: 'toast', text: '身后闸门落下了，只能往前打' });
    }
    p.y = clamp(p.y + p.vy * dt, 110, this.L.h - 40);

    // 冲刺撞 Boss
    if (p.dashT > 0 && !p.dashHit) {
      const b = this.boss;
      if (b.hp > 0 && dist(p.x, p.y, b.x, b.y) < b.r + p.r + 14) {
        p.dashHit = true;
        this.damageBoss(CFG.skills.dash.dmg, p.x, p.y, '冲撞');
      }
    }

    // 闸门（关着时是墙）：开放地图里只挡 Boss 大院入口那一段
    if (this.gateClosed()) {
      const bar = this.L.gate;
      const gy0 = bar.y0 ?? 0, gy1 = bar.y1 ?? this.L.h;
      if (p.y > gy0 && p.y < gy1 && p.x + p.r > bar.x && p.x - p.r < bar.x + bar.w) {
        p.x = p.x < bar.x ? bar.x - p.r : bar.x + bar.w + p.r;
      }
    }
    // 砖是实体
    for (const br of this.bricks) {
      const d = dist(p.x, p.y, br.x, br.y), minD = br.r + p.r;
      if (d < minD && d > 0.001) {
        const ux = (p.x - br.x) / d, uy = (p.y - br.y) / d;
        p.x = br.x + ux * minD; p.y = br.y + uy * minD;
      }
    }

    // 吐砖（带输入缓冲）
    if (p.buffer > 0) {
      p.buffer -= dt;
      if (this.spit()) p.buffer = 0;
    }

    // 吞噬 / 磁吸
    const sr = CFG.player.swallowR * (p.magnetT > 0 ? CFG.skills.magnet.swallowMul : 1);
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      const d = dist(it.x, it.y, p.x, p.y);
      if (p.magnetT > 0 && d < CFG.skills.magnet.radius) {
        const pull = 1 - d / CFG.skills.magnet.radius;
        it.x += (p.x - it.x) * Math.min(1, dt * 6 * pull);
        it.y += (p.y - it.y) * Math.min(1, dt * 6 * pull);
      }
      if (d < sr) {
        if (p.belly[it.mat] < 9) p.belly[it.mat] += 1;
        if (p.belly[it.mat] === CFG.player.pressNeed && p.rack.length >= CFG.player.rack) {
          this.emit({ type: 'toast', text: '砖架满了 —— 按 J 把砖吐出去' });
        }
        this.items.splice(i, 1);
        this.emit({ type: 'absorb', x: it.x, y: it.y, color: it.mat, v: 14 });
        this.emit({ type: 'burst', x: it.x, y: it.y, color: it.mat, n: 5, spd: 130, life: 0.3 });
        this.emit({ type: 'pop', x: it.x, y: it.y - 14, text: '+1', color: it.mat, size: 13 });
      }
    }

    // 磁吸：把落在附近的砖吸回砖架（砖是工具不是消耗品，Boss 战不会断料）
    if (p.magnetT > 0) this.recallBricks(dt);
  }

  /** 磁吸回收：压板上的砖钉住不动，其余砖拉到身边进砖架 */
  private recallBricks(dt: number) {
    const p = this.player;
    const P = this.L.plate;
    for (let i = this.bricks.length - 1; i >= 0; i--) {
      const br = this.bricks[i];
      const onPlate = br.x > P.x && br.x < P.x + P.w && br.y > P.y && br.y < P.y + P.h;
      if (onPlate) continue;
      const d = dist(br.x, br.y, p.x, p.y);
      if (d > CFG.skills.magnet.radius) continue;
      if (d > 1) {
        const pull = 1 - d / CFG.skills.magnet.radius;
        br.x += ((p.x - br.x) / d) * Math.min(1, dt * 9 * (0.35 + pull));
        br.y += ((p.y - br.y) / d) * Math.min(1, dt * 9 * (0.35 + pull));
      }
      // 吸进肚子：1 块砖还原成 3 份料，胃袋满 3 份又会自动压成砖（1:1 循环，不掉料）
      if (d < p.r + br.r + 10 && p.belly[br.mat] + CFG.player.pressNeed <= 9) {
        p.belly[br.mat] += CFG.player.pressNeed;
        p.pressLock = 0.9;
        this.emit({ type: 'absorb', x: br.x, y: br.y, color: br.mat, v: br.r, big: true } as any);
        this.bricks.splice(i, 1);
        this.emit({ type: 'pop', x: p.x, y: p.y - 46, text: MAT_NAME[br.mat] + ' +3', color: br.mat, size: 16 });
        this.emit({ type: 'burst', x: p.x, y: p.y, color: br.mat, n: 8, spd: 160, life: 0.3 });
        this.emit({ type: 'sfx', name: 'recall' });
      }
    }
  }

  private stepPress(dt: number) {
    const p = this.player;
    if (p.press.mat) {
      p.press.t += dt;
      if (p.press.t >= CFG.player.pressTime) {
        const mat = p.press.mat;
        p.press.mat = null; p.press.t = 0;
        if (p.rack.length < CFG.player.rack) {
          p.rack.push(mat);
          this.stats.bricks += 1;
          this.emit({ type: 'hitstop', t: 0.045 });
          this.emit({ type: 'burst', x: p.x, y: p.y, color: mat, n: 12, spd: 200, life: 0.35 });
          this.emit({ type: 'pop', x: p.x, y: p.y - 48, text: '压实 ' + mat + '砖', color: mat });
          this.emit({ type: 'sfx', name: 'press' });
        } else {
          p.belly[mat] += CFG.player.pressNeed;
          this.emit({ type: 'toast', text: '砖架满了 —— 先吐出去' });
        }
      }
      return;
    }
    // 砖架没空位就别开始压 —— 压完没地方放会回填胃袋，形成死循环
    if (p.rack.length >= CFG.player.rack) return;
    // 刚被磁吸吸回来的砖先安静一会儿，别"吸进来又立刻压回去"抖个不停
    if (p.pressLock > 0) return;
    for (const k of MATS) {
      if (p.belly[k] >= CFG.player.pressNeed) {
        p.belly[k] -= CFG.player.pressNeed;
        p.press.mat = k;
        p.press.t = 0;
        break;
      }
    }
  }

  private useSkill(k: 'dash' | 'magnet' | 'guard'): boolean {
    const p = this.player;
    if (this.over || !p.alive) return false;
    if (p.sk[k] > 0) return false;
    const S = CFG.skills;
    if (k === 'dash') {
      p.dashT = S.dash.dur; p.invuln = S.dash.invuln; p.sk.dash = S.dash.cd; p.dashHit = false;
      p.vx = Math.cos(p.facing) * S.dash.speed;
      p.vy = Math.sin(p.facing) * S.dash.speed;
      this.emit({ type: 'shake', v: 5 });
      this.emit({ type: 'burst', x: p.x, y: p.y, color: 'metal', n: 12, spd: 220, life: 0.3 });
      this.emit({ type: 'sfx', name: 'dash' });
    } else if (k === 'magnet') {
      p.magnetT = S.magnet.dur; p.sk.magnet = S.magnet.cd;
      this.emit({ type: 'magnetRing', x: p.x, y: p.y, v: S.magnet.radius });
      this.emit({ type: 'burst', x: p.x, y: p.y, color: 'glass', n: 16, spd: 260, life: 0.45 });
      this.emit({ type: 'sfx', name: 'magnet' });
    } else {
      p.guardT = S.guard.dur; p.sk.guard = S.guard.cd;
      this.emit({ type: 'shake', v: 3 });
      this.emit({ type: 'sfx', name: 'guard' });
    }
    return true;
  }

  spit(): boolean {
    const p = this.player;
    if (!p.rack.length || p.cd > 0 || this.over) return false;
    const mat = p.rack.pop() as Mat;
    p.cd = CFG.spit.cd;
    const a = p.facing;
    this.flying.push({
      x: p.x + Math.cos(a) * 36, y: p.y + Math.sin(a) * 36,
      vx: Math.cos(a) * CFG.spit.speed, vy: Math.sin(a) * CFG.spit.speed,
      mat, r: 22, t: 0, dist: 0,
    });
    this.emit({ type: 'burst', x: p.x + Math.cos(a) * 34, y: p.y + Math.sin(a) * 34, color: mat, n: 7, spd: 150, life: 0.3 });
    this.emit({ type: 'sfx', name: 'spit' });
    return true;
  }

  // ---------------------------------------------------------------- 飞行砖（直线，不下坠）
  private stepFlying(dt: number) {
    for (let i = this.flying.length - 1; i >= 0; i--) {
      const f = this.flying[i];
      f.t += dt;
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.dist += CFG.spit.speed * dt;

      // 压板：飞进去就停住 = 压上
      const P = this.L.plate;
      if (f.x > P.x && f.x < P.x + P.w && f.y > P.y && f.y < P.y + P.h) { this.land(f); continue; }

      // 关着的闸门：撞上就停（只挡大院入口那一段）
      if (this.gateClosed() && f.y > (this.L.gate.y0 ?? 0) && f.y < (this.L.gate.y1 ?? this.L.h)
        && f.x + f.r > this.L.gate.x && f.x - f.r < this.L.gate.x + this.L.gate.w) {
        f.x = f.vx > 0 ? this.L.gate.x - f.r : this.L.gate.x + this.L.gate.w + f.r;
        this.land(f); continue;
      }
      // 锁场后的大厅门
      if (this.level.lock && f.y > (this.L.hall.y0 ?? 0) && f.y < (this.L.hall.y1 ?? this.L.h)
        && f.x + f.r > this.L.hall.doorX && f.x - f.r < this.L.hall.doorX + this.L.hall.doorW) {
        f.x = f.vx > 0 ? this.L.hall.doorX - f.r : this.L.hall.doorX + this.L.hall.doorW + f.r;
        this.land(f); continue;
      }
      // 掩体柱
      let hitCol = false;
      for (const c of this.L.cols) {
        const d = dist(f.x, f.y, c.x, c.y), min = c.r + f.r;
        if (d < min) {
          if (d > 0.001) { f.x = c.x + ((f.x - c.x) / d) * min; f.y = c.y + ((f.y - c.y) / d) * min; }
          this.land(f); hitCol = true; break;
        }
      }
      if (hitCol) continue;

      // 砸小怪
      let hitM = false;
      for (let j = this.minions.length - 1; j >= 0; j--) {
        const m = this.minions[j];
        if (dist(f.x, f.y, m.x, m.y) < m.r + f.r) {
          m.hp -= 30; m.hurt = 0.2;
          this.emit({ type: 'burst', x: f.x, y: f.y, color: f.mat, n: 10, spd: 200, life: 0.3 });
          if (m.hp <= 0) this.killMinion(j);
          this.land(f);
          hitM = true;
          break;
        }
      }
      if (hitM) continue;

      // Boss：对嘴 = 喂食，否则砸身上
      const b = this.boss;
      if (b.hp > 0 && dist(f.x, f.y, b.x, b.y) < b.r + f.r) {
        const ang = Math.atan2(f.y - b.y, f.x - b.x);
        const facingMouth = Math.cos(ang - Math.PI) > 0.42;
        this.flying.splice(i, 1);
        if (b.open && facingMouth) this.feedBoss(f);
        else { this.damageBoss(CFG.boss.brickDmg, f.x, f.y, ''); this.land(f); }
        continue;
      }

      // 世界边界 / 射程
      if (f.x < 24 || f.x > this.L.w - 24 || f.y < 40 || f.y > this.L.h - 24) {
        f.x = clamp(f.x, 24, this.L.w - 24);
        f.y = clamp(f.y, 40, this.L.h - 24);
        this.land(f); continue;
      }
      if (f.dist >= CFG.spit.range) { this.land(f); continue; }
    }
  }

  private land(f: Flying) {
    this.bricks.push({ x: f.x, y: f.y, mat: f.mat, r: f.r });
    // 兜底：地面砖只留最新的 48 块（一次裁到位，别指望每次 shift 一块）
    while (this.bricks.length > CFG.bricksMax) this.bricks.shift();
    // 关键：用引用判断移除，避免 index 0 被 falsy 跳过（V6 卡死 bug）
    const idx = this.flying.indexOf(f as any);
    if (idx >= 0) this.flying.splice(idx, 1);
    this.emit({ type: 'shake', v: 3 });
    this.emit({ type: 'hitstop', t: 0.02 });
    this.emit({ type: 'sfx', name: 'land' });
  }

  private feedBoss(f: Flying) {
    const b = this.boss;
    if (f.mat === 'metal') {
      this.stats.feed += 1;
      this.damageBoss(this.L.boss.feedDmg, f.x, f.y, '卡齿轮', true);
      b.stun = CFG.boss.feedStun;
      b.mode = 'stun'; b.tele = null; b.modeT = CFG.boss.feedStun;
      this.emit({ type: 'toast', text: '金属砖卡进齿轮 —— 它僵直了' });
      this.emit({ type: 'sfx', name: 'feed' });
    } else {
      this.stats.wrong += 1;
      b.hp = Math.min(b.maxHp, b.hp + CFG.boss.wrongHeal);
      this.emit({ type: 'shake', v: 10 });
      this.emit({ type: 'hitstop', t: 0.08 });
      this.emit({ type: 'pop', x: f.x, y: f.y - 60, text: '喂错 +40 血', color: 'metal', size: 20 });
      this.emit({ type: 'toast', text: '材质不对：它把料吐了回来，还回了点血' });
      for (const p of this.players) {
        if (dist(p.x, p.y, b.x, b.y) < 320) this.hurtPlayer(p, CFG.boss.wrongDmg, b.x, b.y);
      }
      this.emit({ type: 'sfx', name: 'wrong' });
    }
  }

  // ---------------------------------------------------------------- 伤害
  hurtPlayer(p: Player, dmg: number, fromX = p.x, fromY = p.y) {
    if (p.invuln > 0 || this.over || !p.alive) return;
    let real = dmg;
    if (p.guardT > 0) real = Math.max(1, Math.round(dmg * CFG.skills.guard.reduce));
    p.hp -= real;
    p.invuln = CFG.player.invuln;
    this.stats.hurt += 1;
    this.emit({ type: 'flash', color: '255,106,61' });
    this.emit({ type: 'shake', v: 9 });
    this.emit({ type: 'pop', x: p.x, y: p.y - 46, text: '-' + real, color: 'metal', size: 18 });
    this.emit({ type: 'sfx', name: 'hurt' });
    if (p.hp <= 0) {
      p.hp = 0; p.alive = false;
      if (this.players.every((q) => !q.alive)) { this.over = true; this.win = false; }
    }
  }

  damageBoss(dmg: number, x: number, y: number, label = '', big = false) {
    const b = this.boss;
    if (b.hp <= 0) return;
    b.hp = Math.max(0, b.hp - dmg);
    b.hurt = 0.25;
    this.emit({ type: 'pop', x, y, text: '-' + Math.round(dmg) + (label ? ' ' + label : ''), color: 'metal', size: big ? 26 : 18 });
    this.emit({ type: 'burst', x, y, color: 'metal', n: big ? 24 : 12, spd: big ? 300 : 200, life: 0.4 });
    if (big) {
      this.emit({ type: 'hitstop', t: 0.16 });
      this.emit({ type: 'slowmo', t: 0.22 });
      this.emit({ type: 'shake', v: 20 });
    }
    const ratio = b.hp / b.maxHp;
    const want = ratio > 0.66 ? 1 : ratio > 0.33 ? 2 : 3;
    if (want > b.phase) {
      b.phase = want;
      b.stun = CFG.boss.phaseStun;
      b.mode = 'stun'; b.modeT = CFG.boss.phaseStun; b.tele = null;
      this.emit({ type: 'flash', color: '255,197,61' });
      this.emit({ type: 'shake', v: 20 });
      this.emit({ type: 'toast', text: '阶段 ' + b.phase + '：外壳崩裂，它开始吐小怪了' });
      for (let i = 0; i < CFG.boss.phaseMinions; i++) this.spawnMinion();
    }
    if (b.hp <= 0) {
      this.over = true; this.win = true;
      this.emit({ type: 'hitstop', t: 0.2 });
      this.emit({ type: 'slowmo', t: 0.35 });
      this.emit({ type: 'shake', v: 26 });
      this.emit({ type: 'toast', text: '压缩机报废 —— 清场！' });
    }
  }

  // ---------------------------------------------------------------- 小怪
  spawnMinion(x?: number, y?: number) {
    if (this.minions.length >= this.L.boss.minionCap + 2) return;
    const b = this.boss;
    const a = this.rng.range(0, Math.PI * 2);
    const mx = x !== undefined ? x : b.x + Math.cos(a) * (b.r + 40);
    const my = y !== undefined ? y : b.y + Math.sin(a) * (b.r + 40);
    this.minions.push({ x: mx, y: my, hp: CFG.minion.hp, maxHp: CFG.minion.hp, r: CFG.minion.r, face: 0, hurt: 0 });
    this.emit({ type: 'burst', x: mx, y: my, color: 'plastic', n: 10, spd: 180, life: 0.35 });
  }

  private killMinion(i: number) {
    const m = this.minions[i];
    this.minions.splice(i, 1);
    this.stats.kills += 1;
    this.emit({ type: 'pop', x: m.x, y: m.y - 24, text: '+击杀', color: 'metal', size: 15 });
    this.emit({ type: 'shake', v: 8 });
    this.emit({ type: 'hitstop', t: 0.1 });
    this.emit({ type: 'sfx', name: 'kill' });
    if (this.items.length < 80) {
      // 击杀奖励：一件保底金属（保证砖料循环），一件随机
      this.items.push({ x: m.x + this.rng.range(-10, 10), y: m.y + this.rng.range(-10, 10), mat: 'metal', r: 14, rot: this.rng.range(0, 6.28) });
      this.items.push({ x: m.x + this.rng.range(-26, 26), y: m.y + this.rng.range(-26, 26), mat: MATS[this.rng.int(4)], r: 14, rot: this.rng.range(0, 6.28) });
    }
  }

  private stepMinions(dt: number) {
    for (let i = this.minions.length - 1; i >= 0; i--) {
      const m = this.minions[i];
      m.hurt = Math.max(0, m.hurt - dt);
      let best: Player | null = null, bd = 1e9;
      for (const p of this.players) {
        if (!p.alive) continue;
        const d = dist(p.x, p.y, m.x, m.y);
        if (d < bd) { bd = d; best = p; }
      }
      if (best) {
        const ux = (best.x - m.x) / (bd || 1), uy = (best.y - m.y) / (bd || 1);
        const spd = CFG.minion.speed * (m.hurt > 0 ? 0.4 : 1);
        m.x += ux * spd * dt; m.y += uy * spd * dt;
        m.face = Math.atan2(uy, ux);

        if (bd < m.r + best.r) {
          if (best.guardT > 0) {
            m.hp -= CFG.skills.guard.reflect;
            this.emit({ type: 'burst', x: m.x, y: m.y, color: 'glass', n: 12, spd: 220, life: 0.3 });
            m.x += ux * CFG.skills.guard.knock; m.y += uy * CFG.skills.guard.knock;
            if (m.hp <= 0) { this.killMinion(i); continue; }
          } else {
            this.hurtPlayer(best, CFG.minion.dmg, m.x, m.y);
          }
        }
      }
      // 冲刺撞死
      const p = this.player;
      if (p.dashT > 0 && p.alive && dist(p.x, p.y, m.x, m.y) < p.r + m.r + 8) {
        m.hp -= 40; m.hurt = 0.25;
        this.emit({ type: 'burst', x: m.x, y: m.y, color: 'metal', n: 12, spd: 240, life: 0.3 });
        if (m.hp <= 0) this.killMinion(i);
      }
    }
  }

  // ---------------------------------------------------------------- Boss
  private stepBoss(dt: number) {
    const b = this.boss;
    // 未锁场：只在右半场巡逻，不追人
    if (!this.level.lock && b.mode !== 'patrol') { b.mode = 'patrol'; b.modeT = 1.2; b.tele = null; }

    b.mouthT -= dt;
    if (b.mouthT <= 0) { b.open = !b.open; b.mouthT = b.open ? CFG.boss.mouthOpen : CFG.boss.mouthClose; }
    b.anim = lerp(b.anim, b.open ? 1 : 0, Math.min(1, dt * 9));
    b.hurt = Math.max(0, b.hurt - dt);
    b.stun = Math.max(0, b.stun - dt);

    // 砸地预警结算
    if (b.tele) {
      b.tele.t -= dt;
      if (b.tele.t <= 0) {
        const t = b.tele; b.tele = null;
        this.emit({ type: 'burst', x: t.x, y: t.y, color: 'plastic', n: 30, spd: 320, life: 0.5 });
        this.emit({ type: 'shake', v: 16 });
        this.emit({ type: 'sfx', name: 'slam' });
        for (const p of this.players) {
          if (p.alive && dist(p.x, p.y, t.x, t.y) < t.r) this.hurtPlayer(p, CFG.boss.slamDmg, b.x, b.y);
        }
        for (let i = this.bricks.length - 1; i >= 0; i--) {
          if (dist(this.bricks[i].x, this.bricks[i].y, t.x, t.y) < t.r) this.bricks.splice(i, 1);
        }
        b.mode = 'recover'; b.modeT = 0.7;
      }
      return;
    }
    if (b.stun > 0) { b.mode = 'stun'; this.applyBossPhysics(); return; }

    b.modeT -= dt;
    const alive = this.players.filter((p) => p.alive);
    const target = this.nearest(b, alive) || this.player;
    const d = dist(target.x, target.y, b.x, b.y);

    if (b.mode === 'patrol') {
      const dx = b.tx - b.x, dy = b.ty - b.y;
      const dd = Math.hypot(dx, dy);
      if (dd < 24) {
        b.tx = clamp(b.x + this.rng.range(-190, 190), this.L.boss.aggroLine, this.L.w - 160);
        b.ty = clamp(b.y + this.rng.range(-150, 150), 180, this.L.h - 180);
      } else {
        b.x += (dx / dd) * CFG.boss.speed * dt;
        b.y += (dy / dd) * CFG.boss.speed * dt;
      }
      if (this.level.lock && d < CFG.boss.aggro && b.modeT <= 0) { b.mode = 'chase'; b.modeT = 2.2; }
    } else if (b.mode === 'chase') {
      const ux = (target.x - b.x) / (d || 1), uy = (target.y - b.y) / (d || 1);
      b.x += ux * CFG.boss.speed * CFG.boss.chaseMul * dt;
      b.y += uy * CFG.boss.speed * CFG.boss.chaseMul * dt;
      if (d < 230 || b.modeT <= 0) {
        if (this.rng.next() < 0.5) {
          b.mode = 'windupSlam'; b.modeT = CFG.boss.slamTelegraph;
          b.tele = { x: target.x, y: target.y, r: CFG.boss.slamRadius, t: CFG.boss.slamTelegraph };
        } else {
          b.mode = 'windupCharge'; b.modeT = CFG.boss.chargeTelegraph;
          b.chargeDir = Math.atan2(target.y - b.y, target.x - b.x);
        }
      }
    } else if (b.mode === 'windupCharge') {
      if (b.modeT <= 0) {
        b.mode = 'charge'; b.modeT = CFG.boss.chargeDur;
        this.emit({ type: 'shake', v: 8 });
        this.emit({ type: 'sfx', name: 'charge' });
      }
    } else if (b.mode === 'charge') {
      b.x += Math.cos(b.chargeDir) * CFG.boss.chargeSpeed * dt;
      b.y += Math.sin(b.chargeDir) * CFG.boss.chargeSpeed * dt;
      for (const p of this.players) {
        if (p.alive && dist(p.x, p.y, b.x, b.y) < b.r + p.r) this.hurtPlayer(p, CFG.boss.chargeDmg, b.x, b.y);
      }
      if (b.modeT <= 0) { b.mode = 'recover'; b.modeT = 0.8; }
    } else if (b.mode === 'recover') {
      if (b.modeT <= 0) { b.mode = 'patrol'; b.modeT = 1.6; }
    } else if (b.mode === 'stun') {
      if (b.stun <= 0) { b.mode = 'chase'; b.modeT = 2; }
    }

    // 吐小怪
    b.spawnT -= dt;
    if (b.spawnT <= 0 && this.minions.length < this.L.boss.minionCap && this.level.lock) {
      b.spawnT = this.L.boss.spawnEvery;
      for (let i = 0; i < CFG.boss.spawnCount; i++) this.spawnMinion();
      this.emit({ type: 'pop', x: b.x, y: b.y - b.r - 30, text: '吐小怪！', color: 'plastic', size: 16 });
      this.emit({ type: 'sfx', name: 'spawn' });
    }

    this.applyBossPhysics();
  }

  /** 世界边界 + 闸门 + 掩体柱（Boss 不许穿墙） */
  private applyBossPhysics() {
    const b = this.boss;
    b.x = clamp(b.x, b.r + 16, this.L.w - b.r - 16);
    b.y = clamp(b.y, b.r + 16, this.L.h - b.r - 16);

    // 闸门
    if (this.gateClosed()) {
      const bar = this.L.gate;
      if (b.y > (bar.y0 ?? 0) && b.y < (bar.y1 ?? this.L.h) && b.x + b.r > bar.x && b.x - b.r < bar.x + bar.w) {
        const penL = (b.x + b.r) - bar.x;
        const penR = (bar.x + bar.w) - (b.x - b.r);
        b.x = penL < penR ? bar.x - b.r : bar.x + bar.w + b.r;
        if (b.mode === 'charge') {
          this.gateHp -= 1;
          this.emit({ type: 'shake', v: 16 });
          this.emit({ type: 'hitstop', t: 0.08 });
          this.emit({ type: 'toast', text: this.gateHp > 0 ? '闸门被撞裂（剩 ' + this.gateHp + ' 层）' : '闸门被撞塌了 —— 它冲过来了' });
          b.mode = 'stun'; b.stun = 1.1; b.modeT = 1.1;
        }
      }
    }
    // 大厅门（锁场后是墙，Boss 也过不去）
    if (this.level.lock) {
      const dr = this.L.hall;
      if (b.x + b.r > dr.doorX && b.x - b.r < dr.doorX + dr.doorW) {
        b.x = b.x < dr.doorX + dr.doorW / 2 ? dr.doorX - b.r : dr.doorX + dr.doorW + b.r;
      }
    }
    // 掩体柱
    for (const c of this.L.cols) {
      const d = dist(b.x, b.y, c.x, c.y), min = c.r + b.r;
      if (d < min) {
        if (d <= 0.001) b.x = c.x + min;          // 正中重合：默认往右推
        else { b.x = c.x + ((b.x - c.x) / d) * min; b.y = c.y + ((b.y - c.y) / d) * min; }
        if (b.mode === 'charge') {
          b.mode = 'stun'; b.stun = 1.3; b.modeT = 1.3;
          this.emit({ type: 'shake', v: 20 });
          this.emit({ type: 'hitstop', t: 0.09 });
          this.emit({ type: 'pop', x: c.x, y: c.y - 60, text: '撞柱！', color: 'metal', size: 20 });
          this.emit({ type: 'toast', text: '它撞在柱子上 —— 硬直 1.3 秒' });
          this.emit({ type: 'sfx', name: 'column' });
        }
      }
    }
  }

  private nearest(from: { x: number; y: number }, list: Player[]): Player | null {
    let best: Player | null = null, bd = 1e9;
    for (const p of list) {
      const d = dist(p.x, p.y, from.x, from.y);
      if (d < bd) { bd = d; best = p; }
    }
    return best;
  }

  private resolveCols(ent: { x: number; y: number; r: number }) {
    for (const c of this.L.cols) {
      const d = dist(ent.x, ent.y, c.x, c.y), min = c.r + ent.r;
      if (d < min) {
        if (d <= 0.001) ent.x = c.x + min;
        else {
          ent.x = c.x + ((ent.x - c.x) / d) * min;
          ent.y = c.y + ((ent.y - c.y) / d) * min;
        }
      }
    }
  }

  /** 开放地图实体墙（AABB）：把玩家推出墙外，只挡玩家不挡投掷砖 */
  private resolveWalls(ent: { x: number; y: number; r: number }) {
    const walls = this.L.walls;
    if (!walls) return;
    for (const w of walls) {
      const cx = clamp(ent.x, w.x, w.x + w.w);
      const cy = clamp(ent.y, w.y, w.y + w.h);
      const dx = ent.x - cx, dy = ent.y - cy;
      const d = Math.hypot(dx, dy);
      if (d < ent.r) {
        if (d <= 0.001) {
          // 中心在墙内：沿最短轴推出
          const left = ent.x - w.x, right = w.x + w.w - ent.x;
          const top = ent.y - w.y, bot = w.y + w.h - ent.y;
          const m = Math.min(left, right, top, bot);
          if (m === left) ent.x = w.x - ent.r;
          else if (m === right) ent.x = w.x + w.w + ent.r;
          else if (m === top) ent.y = w.y - ent.r;
          else ent.y = w.y + w.h + ent.r;
        } else {
          ent.x = cx + (dx / d) * ent.r;
          ent.y = cy + (dy / d) * ent.r;
        }
      }
    }
  }

  // ---------------------------------------------------------------- 压板 / 关卡
  private stepPlate() {
    const P = this.L.plate;
    let on = false;
    for (const p of this.players) {
      if (p.alive && p.x > P.x && p.x < P.x + P.w && p.y > P.y && p.y < P.y + P.h) on = true;
    }
    for (const br of this.bricks) {
      if (br.x > P.x && br.x < P.x + P.w && br.y > P.y && br.y < P.y + P.h) on = true;
    }
    if (on && !this.plateOn) {
      this.emit({ type: 'shake', v: 3 });
      this.emit({ type: 'toast', text: '闸门开了 —— 砖压着就是常开' });
      this.emit({ type: 'sfx', name: 'plate' });
    }
    this.plateOn = on;
  }

  private stepLevel(dt: number) {
    const L = this.level;
    if (this.over) {
      if (!L.done) { L.done = true; L.grade = this.grade(); }
      return;
    }
    L.time += dt;
    if (L.bannerT > 0) L.bannerT -= dt;
    if (L.phase < OBJ.length - 1 && this.objDone()) {
      L.phase += 1;
      L.bannerT = 2.2;
      L.banner = '✓ ' + this.objText(L.phase - 1) + '　完成';
      this.emit({ type: 'toast', text: '下一个目标：' + this.objText(L.phase) });
      this.emit({ type: 'flash', color: '123,224,74' });
      this.emit({ type: 'shake', v: 5 });
      this.emit({ type: 'hitstop', t: 0.06 });
      this.emit({ type: 'sfx', name: 'objective' });
    }
  }

  grade(): string {
    if (!this.win) return 'F';
    const score = 100 - Math.max(0, this.level.time - 120) * 0.25 - this.stats.hurt * 3;
    if (score >= 88) return 'S';
    if (score >= 74) return 'A';
    if (score >= 58) return 'B';
    return 'C';
  }

  // ---------------------------------------------------------------- 事件
  emit(e: GameEvent) {
    if (this.events.length > 400) this.events.shift();
    this.events.push(e);
  }
  drainEvents(): GameEvent[] {
    const out = this.events.slice();
    this.events.length = 0;
    return out;
  }
}
