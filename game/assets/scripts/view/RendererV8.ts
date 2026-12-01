/**
 * V8 渲染层：全部 Graphics 图元 + 一个 Label 池，不依赖美术资源。
 * 世界 2400×760，视口 1334×750，镜头横向跟随玩家（纵向不滚）。
 *
 * 坐标约定：逻辑层世界坐标 y 向下；这里统一换算成屏幕坐标（y 向上，画布中心为原点）。
 * 所有图元必须走 sx()/sy()，不要再手写 40、700 这种"屏幕字数"——闸门悬空就是这么来的。
 */
import { Color, Graphics, Label, Layers, Node, UITransform, Vec3 } from 'cc';
import { World } from '../core/v8/World';
import {
  Boss, Brick, CFG, Flying, GameEvent, Item, MATS, MAT_NAME, Mat, Minion, Player, WORLD,
} from '../core/v8/Types';

const DW = 1334;
const DH = 750;

const C = (r: number, g: number, b: number, a = 255) => new Color(r, g, b, a);
const MAT_C: Record<Mat, Color> = {
  metal: C(143, 166, 184),
  plastic: C(240, 138, 60),
  paper: C(232, 217, 181),
  glass: C(127, 216, 196),
};

interface Floater { x: number; y: number; text: string; color: Color; size: number; t: number; }
/** 被吸进肚子里的小件/砖：起点固定，终点实时跟着玩家，边飞边缩小 */
interface Absorb { x0: number; y0: number; mat: Mat; size: number; t: number; dur: number; }
interface Ring { x: number; y: number; r: number; t: number; dur: number; }

export class RendererV8 {
  node: Node;
  worldRoot: Node;
  gWorld: Graphics;
  gHud: Graphics;
  private labels: Label[] = [];
  private pool = 0;

  camX = 0;
  private shake = 0;
  private flash = { r: 255, g: 90, b: 60, a: 0 };
  private floaters: Floater[] = [];
  private absorbs: Absorb[] = [];
  private rings: Ring[] = [];
  private toast = { text: '', t: 0 };
  private time = 0;

  constructor(parent: Node, private w: World) {
    this.node = new Node('GameViewV8');
    this.node.layer = Layers.Enum.UI_2D;
    this.node.addComponent(UITransform).setContentSize(DW, DH);
    parent.addChild(this.node);

    const wr = new Node('World');
    wr.layer = Layers.Enum.UI_2D;
    wr.addComponent(UITransform).setContentSize(WORLD.w, WORLD.h);
    this.node.addChild(wr);
    this.worldRoot = wr;
    this.gWorld = wr.addComponent(Graphics);

    const hud = new Node('Hud');
    hud.layer = Layers.Enum.UI_2D;
    hud.addComponent(UITransform).setContentSize(DW, DH);
    this.node.addChild(hud);
    this.gHud = hud.addComponent(Graphics);

    this.makeLabels(56);
  }

  private makeLabels(n: number) {
    for (let i = 0; i < n; i++) {
      const nd = new Node('L' + i);
      nd.layer = Layers.Enum.UI_2D;
      this.node.addChild(nd);
      const lb = nd.addComponent(Label);
      lb.fontSize = 16;
      lb.lineHeight = 20;
      lb.color = C(236, 242, 246);
      lb.horizontalAlign = Label.HorizontalAlign.CENTER;
      lb.verticalAlign = Label.VerticalAlign.CENTER;
      lb.overflow = Label.Overflow.NONE;
      nd.active = false;
      this.labels.push(lb);
    }
  }

  // ------------------------------------------------------------ 坐标
  private sx(wx: number) { return wx - this.camX - DW / 2; }
  private sy(wy: number) { return DH / 2 - wy; }

  /** 世界矩形（x,y 是左上角）→ 屏幕 */
  private rect(x: number, y: number, w: number, h: number, col: Color) {
    const g = this.gWorld;
    g.fillColor = col;
    g.rect(this.sx(x), this.sy(y + h), w, h);
    g.fill();
  }

  private label(x: number, y: number, txt: string, size = 16, col?: Color, align: 'l' | 'c' | 'r' = 'c') {
    if (this.pool >= this.labels.length) return;
    const lb = this.labels[this.pool++];
    let wsum = 0;
    for (let i = 0; i < txt.length; i++) wsum += txt.charCodeAt(i) > 127 ? size : size * 0.56;
    const ox = align === 'l' ? wsum / 2 : align === 'r' ? -wsum / 2 : 0;
    lb.node.active = true;
    lb.node.setPosition(new Vec3(x + ox, y, 0));
    lb.string = txt;
    if (lb.fontSize !== size) { lb.fontSize = size; lb.lineHeight = Math.round(size * 1.25); }
    lb.color = col || C(236, 242, 246);
    lb.horizontalAlign = align === 'l' ? Label.HorizontalAlign.LEFT
      : align === 'r' ? Label.HorizontalAlign.RIGHT : Label.HorizontalAlign.CENTER;
  }

  private beginLabels() { this.pool = 0; }
  private endLabels() {
    for (let i = this.pool; i < this.labels.length; i++) {
      if (this.labels[i].node.active) this.labels[i].node.active = false;
    }
  }

  // ------------------------------------------------------------ 事件（表现）
  onEvent(e: GameEvent) {
    if (e.type === 'shake') this.shake = Math.max(this.shake, e.v || 6);
    else if (e.type === 'flash') {
      const p = (e.color || '255,106,61').split(',').map(Number);
      this.flash = { r: p[0], g: p[1], b: p[2], a: 0.5 };
    } else if (e.type === 'pop') {
      const mat = (e.color && (MATS as string[]).includes(e.color)) ? e.color as Mat : null;
      this.floaters.push({
        x: e.x || 0, y: e.y || 0, text: e.text || '',
        color: mat ? MAT_C[mat] : C(236, 242, 246),
        size: e.size || 16, t: 0.9,
      });
    } else if (e.type === 'absorb') {
      const mat = (e.color && (MATS as string[]).includes(e.color)) ? e.color as Mat : 'metal';
      this.absorbs.push({ x0: e.x || 0, y0: e.y || 0, mat, size: e.v || 14, t: 0, dur: e.v && e.v > 18 ? 0.26 : 0.18 });
    } else if (e.type === 'magnetRing') {
      this.rings.push({ x: e.x || 0, y: e.y || 0, r: e.v || 268, t: 0, dur: 0.45 });
    } else if (e.type === 'toast') {
      this.toast.text = e.text || '';
      this.toast.t = 2.4;
    }
  }

  // ------------------------------------------------------------ 主渲染
  render(dt: number) {
    const w = this.w;
    this.time += dt;
    this.shake = Math.max(0, this.shake - dt * 26);
    if (this.flash.a > 0) this.flash.a = Math.max(0, this.flash.a - dt * 2.2);
    if (this.toast.t > 0) this.toast.t -= dt;
    for (let i = this.floaters.length - 1; i >= 0; i--) {
      const f = this.floaters[i];
      f.t -= dt; f.y -= dt * 46;
      if (f.t <= 0) this.floaters.splice(i, 1);
    }
    for (let i = this.absorbs.length - 1; i >= 0; i--) {
      const a = this.absorbs[i];
      a.t += dt;
      if (a.t >= a.dur) this.absorbs.splice(i, 1);
    }
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.t += dt;
      if (r.t >= r.dur) this.rings.splice(i, 1);
    }

    // 镜头：横向跟随，边界内不越界
    const p = w.player;
    const want = Math.max(0, Math.min(WORLD.w - DW, p.x - DW / 2));
    this.camX += (want - this.camX) * Math.min(1, dt * 7);
    const shx = (Math.random() - 0.5) * this.shake;
    const shy = (Math.random() - 0.5) * this.shake;
    this.worldRoot.setPosition(new Vec3(shx, shy, 0));

    this.beginLabels();
    this.drawWorld();
    this.drawHud();
    this.endLabels();
  }

  // ------------------------------------------------------------ 世界
  private rr(x: number, y: number, w: number, h: number, r: number, col: Color) {
    const g = this.gWorld;
    g.fillColor = col;
    g.roundRect(x, y, w, h, r);
    g.fill();
  }

  private circ(x: number, y: number, r: number, col: Color) {
    const g = this.gWorld;
    g.fillColor = col; g.circle(x, y, r); g.fill();
  }

  private drawWorld() {
    const w = this.w;
    const g = this.gWorld;
    g.clear();

    // ---------- 地面与分区
    this.rect(0, 0, WORLD.w, WORLD.h, C(20, 24, 28));
    this.rect(0, 0, 880, WORLD.h, C(21, 25, 29));
    this.rect(880, 0, 642, WORLD.h, C(25, 31, 36));
    this.rect(1522, 0, WORLD.w - 1522, WORLD.h, C(30, 26, 23));

    // 网格：能看出在移动
    g.strokeColor = C(255, 255, 255, 12);
    g.lineWidth = 1;
    for (let x = 0; x <= WORLD.w; x += 120) {
      if (this.sx(x) < -DW / 2 - 60 || this.sx(x) > DW / 2 + 60) continue;
      g.moveTo(this.sx(x), this.sy(WORLD.h)); g.lineTo(this.sx(x), this.sy(0));
    }
    for (let y = 0; y <= WORLD.h; y += 120) {
      g.moveTo(this.sx(0), this.sy(y)); g.lineTo(this.sx(WORLD.w), this.sy(y));
    }
    g.stroke();

    // 地脚线 / 天花板
    this.rect(0, WORLD.h - 34, WORLD.w, 34, C(14, 17, 20));
    this.rect(0, WORLD.h - 34, WORLD.w, 3, C(52, 62, 70));
    // 大厅危险条纹（贴顶）
    for (let x = 1560; x < WORLD.w; x += 96) this.rect(x, 0, 44, 10, C(255, 106, 61, 90));

    // ---------- 压板
    const pl = CFG.plate;
    this.rect(pl.x, pl.y, pl.w, pl.h, w.plateOn ? C(40, 92, 58, 220) : C(34, 42, 49, 220));
    g.strokeColor = w.plateOn ? C(123, 224, 74) : C(96, 112, 124);
    g.lineWidth = 3;
    g.rect(this.sx(pl.x), this.sy(pl.y + pl.h), pl.w, pl.h);
    g.stroke();
    g.strokeColor = w.plateOn ? C(123, 224, 74, 70) : C(255, 255, 255, 18);
    g.lineWidth = 6;
    for (let i = 0; i < 6; i++) {
      const bx = pl.x + 12 + i * 24;
      g.moveTo(this.sx(bx), this.sy(pl.y + pl.h - 6));
      g.lineTo(this.sx(bx + 16), this.sy(pl.y + 6));
    }
    g.stroke();
    this.label(this.sx(pl.x + pl.w / 2) + this.worldRoot.position.x,
      this.sy(pl.y + pl.h / 2) + this.worldRoot.position.y,
      w.plateOn ? '压板 · 已压住' : '压板 · 需压砖', 14, w.plateOn ? C(190, 240, 200) : C(150, 165, 175));

    // ---------- 闸门：关着=整面橙色栏（按层数留缺口），开着=只剩轨道
    const bar = CFG.gate;
    const closed = w.gateClosed();
    const segH = (WORLD.h - 80) / CFG.gate.hp;
    for (let y = 40; y < WORLD.h - 40; y += 46) {
      if (closed) {
        const layer = Math.min(CFG.gate.hp - 1, Math.floor((y - 40) / segH));
        const broken = layer >= w.gateHp;
        this.rect(bar.x, y, bar.w, 34, broken ? C(70, 78, 86, 80) : C(255, 150, 70, 225));
      } else {
        this.rect(bar.x, y, bar.w, 34, C(255, 150, 70, 34));
      }
    }
    g.strokeColor = C(255, 170, 90, closed ? 200 : 80);
    g.lineWidth = 2;
    g.moveTo(this.sx(bar.x), this.sy(WORLD.h - 40)); g.lineTo(this.sx(bar.x), this.sy(40));
    g.moveTo(this.sx(bar.x + bar.w), this.sy(WORLD.h - 40)); g.lineTo(this.sx(bar.x + bar.w), this.sy(40));
    g.stroke();
    this.label(this.sx(bar.x + bar.w / 2) + this.worldRoot.position.x,
      this.sy(WORLD.h - 70) + this.worldRoot.position.y,
      closed ? '闸门 ' + w.gateHp + '/3' : '闸门 · 开', 14, closed ? C(255, 190, 130) : C(123, 224, 74, 220));

    // ---------- 大厅落门
    if (w.level.lock) {
      for (let y = 30; y < WORLD.h - 30; y += 34) {
        this.rect(CFG.hall.doorX, y, CFG.hall.doorW, 26, C(255, 106, 61, 235));
      }
      this.label(this.sx(CFG.hall.doorX + CFG.hall.doorW / 2) + this.worldRoot.position.x,
        this.sy(64) + this.worldRoot.position.y, '已封锁', 14, C(255, 150, 120));
    }

    // ---------- 掩体柱
    for (const c of CFG.cols) {
      const cx = this.sx(c.x), cy = this.sy(c.y);
      this.circ(cx, cy + 6, c.r, C(14, 17, 20, 200));
      this.circ(cx, cy, c.r, C(66, 78, 88));
      g.strokeColor = C(96, 110, 120);
      g.lineWidth = 3;
      g.circle(cx, cy, c.r);
      g.stroke();
      this.circ(cx, cy, c.r * 0.6, C(48, 58, 66));
      this.circ(cx - c.r * 0.32, cy + c.r * 0.32, c.r * 0.18, C(110, 124, 134));
    }

    // ---------- 实体
    for (const br of w.bricks) this.drawBrick(br);
    for (const it of w.items) this.drawItem(it);
    for (const m of w.minions) this.drawMinion(m);
    for (const f of w.flying) this.drawFlying(f);
    this.drawPlayer(w.player);
    this.drawBoss(w.boss);

    // 磁吸圈 + 吸入动效
    this.drawAbsorbs();

    // 飘字
    const shx = this.worldRoot.position.x, shy = this.worldRoot.position.y;
    for (const f of this.floaters) this.label(this.sx(f.x) + shx, this.sy(f.y) + shy, f.text, f.size, f.color);
  }

  /** 磁吸扩散圈 + 被吸进去的料/砖（起点固定，终点追玩家，边飞边缩） */
  private drawAbsorbs() {
    const g = this.gWorld;
    const p = this.w.player;
    const px = this.sx(p.x), py = this.sy(p.y);

    for (const r of this.rings) {
      const k = r.t / r.dur;
      const rr = r.r * (0.25 + 0.75 * k);
      g.strokeColor = C(127, 216, 196, Math.max(0, 170 * (1 - k)));
      g.lineWidth = 3;
      g.circle(this.sx(r.x), this.sy(r.y), rr);
      g.stroke();
    }

    for (const a of this.absorbs) {
      const k = Math.min(1, a.t / a.dur);
      const e = k * k;                       // 越吸越快
      const x0 = this.sx(a.x0), y0 = this.sy(a.y0);
      const x = x0 + (px - x0) * e;
      const y = y0 + (py - y0) * e;
      const r = a.size * (1 - 0.65 * k);

      // 拖尾
      g.strokeColor = new Color(MAT_C[a.mat].r, MAT_C[a.mat].g, MAT_C[a.mat].b, Math.max(0, 120 * (1 - k)));
      g.lineWidth = Math.max(1, r * 0.5);
      g.moveTo(x0 + (px - x0) * Math.max(0, e - 0.22), y0 + (py - y0) * Math.max(0, e - 0.22));
      g.lineTo(x, y);
      g.stroke();

      // 料/砖本体
      g.fillColor = MAT_C[a.mat];
      g.circle(x, y, r);
      g.fill();
      g.strokeColor = C(255, 255, 255, 120);
      g.lineWidth = 2;
      g.circle(x, y, r);
      g.stroke();
    }

    // 吸到嘴边闪一下
    for (const a of this.absorbs) {
      if (a.t / a.dur > 0.85) {
        g.fillColor = C(255, 197, 61, 90);
        g.circle(px, py, 26);
        g.fill();
      }
    }
  }

  private drawBrick(br: Brick) {
    const g = this.gWorld;
    const x = this.sx(br.x) - br.r, y = this.sy(br.y) - br.r * 0.72;
    this.rr(x, y, br.r * 2, br.r * 1.44, 5, MAT_C[br.mat]);
    g.strokeColor = C(14, 17, 20);
    g.lineWidth = 3;
    g.roundRect(x, y, br.r * 2, br.r * 1.44, 5);
    g.stroke();
    g.strokeColor = C(14, 17, 20, 90);
    g.lineWidth = 2;
    g.moveTo(x + br.r, y);
    g.lineTo(x + br.r, y + br.r * 1.44);
    g.stroke();
  }

  private drawItem(it: Item) {
    const g = this.gWorld;
    const x = this.sx(it.x), y = this.sy(it.y);
    g.fillColor = MAT_C[it.mat];
    if (it.mat === 'metal') {
      g.rect(x - 9, y - 9, 18, 18);
    } else if (it.mat === 'plastic') {
      g.circle(x, y, 10);
    } else if (it.mat === 'paper') {
      g.roundRect(x - 11, y - 7, 22, 14, 2);
    } else {
      g.moveTo(x, y - 11); g.lineTo(x + 11, y + 8); g.lineTo(x - 11, y + 8); g.close();
    }
    g.fill();
  }

  private drawFlying(f: Flying) {
    const x = this.sx(f.x), y = this.sy(f.y);
    this.rr(x - f.r, y - f.r * 0.7, f.r * 2, f.r * 1.4, 5, MAT_C[f.mat]);
    const g = this.gWorld;
    g.strokeColor = C(255, 255, 255, 140);
    g.lineWidth = 2;
    g.roundRect(x - f.r, y - f.r * 0.7, f.r * 2, f.r * 1.4, 5);
    g.stroke();
  }

  private drawMinion(m: Minion) {
    const x = this.sx(m.x), y = this.sy(m.y);
    const col = m.hurt > 0 ? C(255, 230, 230) : C(196, 108, 52);
    this.circ(x, y, m.r, col);
    for (const s of [-0.7, 0.7]) {
      const cx = x + Math.cos(m.face + s) * (m.r + 6), cy = y - Math.sin(m.face + s) * (m.r + 6);
      this.circ(cx, cy, 7, C(150, 78, 36));
    }
    this.circ(x + Math.cos(m.face) * 8, y - Math.sin(m.face) * 8, 4, C(20, 22, 26));
  }

  private drawPlayer(p: Player) {
    if (!p.alive) return;
    const g = this.gWorld;
    const x = this.sx(p.x), y = this.sy(p.y);

    // 吞噬范围
    const sr = CFG.player.swallowR * (p.magnetT > 0 ? CFG.skills.magnet.swallowMul : 1);
    g.strokeColor = p.magnetT > 0 ? C(127, 216, 196, 150) : C(53, 214, 232, 55);
    g.lineWidth = 2;
    g.circle(x, y, sr);
    g.stroke();

    // 影子 + 身体
    g.fillColor = C(0, 0, 0, 90);
    g.ellipse(x, y + p.r * 0.7, p.r * 1.1, p.r * 0.42);
    g.fill();
    const flash = p.invuln > 0 && Math.floor(this.time * 20) % 2 === 0;
    this.circ(x, y, p.r, flash ? C(255, 240, 240) : C(64, 146, 168));
    this.circ(x, y, p.r * 0.62, C(30, 62, 74));
    // 朝向吞口
    this.circ(x + Math.cos(p.facing) * (p.r + 6), y - Math.sin(p.facing) * (p.r + 6), 9, C(255, 197, 61));

    // 护盾
    if (p.guardT > 0) {
      g.strokeColor = C(127, 216, 196, 230);
      g.lineWidth = 3;
      g.circle(x, y, p.r + 10);
      g.stroke();
    }
    // 压实进度
    if (p.press.mat) {
      const k = Math.min(1, p.press.t / CFG.player.pressTime);
      g.fillColor = C(0, 0, 0, 170);
      g.rect(x - 26, y - p.r - 24, 52, 8);
      g.fill();
      g.fillColor = MAT_C[p.press.mat];
      g.rect(x - 26, y - p.r - 24, 52 * k, 8);
      g.fill();
      this.label(x, y + p.r + 34, MAT_NAME[p.press.mat] + '砖 压实中', 13, MAT_C[p.press.mat]);
    }
  }

  private drawBoss(b: Boss) {
    if (b.hp <= 0) return;
    const g = this.gWorld;
    const x = this.sx(b.x), y = this.sy(b.y);
    const hurt = b.hurt > 0;
    const body = hurt ? C(255, 240, 240) : (b.mode === 'stun' ? C(120, 132, 108) : C(94, 106, 116));

    g.fillColor = C(0, 0, 0, 100);
    g.ellipse(x, y + b.r * 0.8, b.r * 1.05, b.r * 0.4);
    g.fill();
    g.fillColor = body;
    g.roundRect(x - b.r, y - b.r * 0.85, b.r * 2, b.r * 1.7, 26);
    g.fill();
    g.strokeColor = C(40, 46, 52);
    g.lineWidth = 4;
    g.roundRect(x - b.r, y - b.r * 0.85, b.r * 2, b.r * 1.7, 26);
    g.stroke();
    // 齿轮
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + this.time * (b.mode === 'charge' ? 6 : 1.2);
      this.rr(x + Math.cos(a) * b.r * 0.9 - 7, y - Math.sin(a) * b.r * 0.75 - 7, 14, 14, 3, C(150, 162, 172));
    }
    // 进料口
    const open = b.anim;
    const mh = 10 + open * 46;
    g.fillColor = C(18, 20, 24);
    g.roundRect(x - b.r + 6, y - mh / 2, 30 + open * 26, mh, 6);
    g.fill();
    if (open > 0.3) this.circ(x - b.r + 16, y, 6, C(255, 106, 61));
    // 眼睛
    this.circ(x + b.r * 0.32, y - b.r * 0.25, 11, C(255, 197, 61));
    this.circ(x + b.r * 0.32, y - b.r * 0.25, 4.5, C(20, 22, 26));

    // 预警
    if (b.tele) {
      const tx = this.sx(b.tele.x), ty = this.sy(b.tele.y);
      const k = 1 - b.tele.t / CFG.boss.slamTelegraph;
      g.strokeColor = C(255, 106, 61, 210);
      g.lineWidth = 3;
      g.circle(tx, ty, b.tele.r);
      g.stroke();
      g.fillColor = C(255, 106, 61, 60);
      g.circle(tx, ty, b.tele.r * Math.max(0.1, k));
      g.fill();
      this.label(tx, ty - b.tele.r - 14, '砸地预警', 14, C(255, 150, 120));
    }
    if (b.mode === 'windupCharge') this.label(x, y - b.r - 26, '蓄力冲撞', 16, C(255, 197, 61));
    if (b.mode === 'stun') this.label(x, y - b.r - 26, '硬直', 16, C(123, 224, 74));
  }

  // ------------------------------------------------------------ HUD
  private drawHud() {
    const g = this.gHud;
    const w = this.w;
    const p = w.player;
    g.clear();

    // 左：血条
    const hx = -DW / 2 + 26, hy = DH / 2 - 54;
    g.fillColor = C(0, 0, 0, 160);
    g.roundRect(hx, hy, 260, 22, 6);
    g.fill();
    const hk = Math.max(0, p.hp / p.maxHp);
    g.fillColor = hk > 0.5 ? C(123, 224, 74) : hk > 0.25 ? C(255, 197, 61) : C(255, 106, 61);
    g.roundRect(hx + 2, hy + 2, 256 * hk, 18, 5);
    g.fill();
    this.label(hx + 130, hy + 11, 'HP ' + Math.ceil(p.hp) + ' / ' + p.maxHp, 14, C(12, 16, 20));

    // 左：砖架
    const ry = hy - 46;
    for (let i = 0; i < CFG.player.rack; i++) {
      const x = hx + i * 58;
      g.strokeColor = C(90, 104, 114);
      g.lineWidth = 2;
      g.roundRect(x, ry, 50, 30, 5);
      g.stroke();
      const mat = p.rack[i];
      if (mat) {
        g.fillColor = MAT_C[mat];
        g.roundRect(x + 3, ry + 3, 44, 24, 4);
        g.fill();
      }
    }
    this.label(hx + 100, ry + 42, '砖架 ' + p.rack.length + '/' + CFG.player.rack, 13, C(170, 185, 195));

    // 左：胃袋
    const by = ry - 26;
    let bx = hx;
    for (const k of MATS) {
      const n = p.belly[k];
      g.fillColor = C(0, 0, 0, 140);
      g.roundRect(bx, by, 56, 22, 4);
      g.fill();
      this.label(bx + 28, by + 11, MAT_NAME[k] + ' ' + n, 12, n >= CFG.player.pressNeed ? MAT_C[k] : C(150, 165, 175));
      bx += 60;
    }

    // 右：目标面板
    const ox = DW / 2 - 306, oy = DH / 2 - 40;
    g.fillColor = C(10, 14, 18, 200);
    g.roundRect(ox, oy - 132, 288, 132, 10);
    g.fill();
    g.strokeColor = C(58, 74, 84);
    g.lineWidth = 2;
    g.roundRect(ox, oy - 132, 288, 132, 10);
    g.stroke();

    const L = w.level;
    const step = Math.min(L.phase, 3);
    this.label(ox + 14, oy - 18, '目标 ' + (step + 1) + '/4', 15, C(53, 214, 232), 'l');
    this.label(ox + 288 - 14, oy - 18, Math.floor(L.time) + 's', 15, C(150, 165, 175), 'r');
    const obj = ['压出 2 块砖', '用砖压住压板，打开闸门', '穿过闸门，进入压缩机大厅', '打爆压缩机'][step];
    this.label(ox + 14, oy - 44, obj, 16, C(236, 242, 246), 'l');
    const pr = w.objProgress();
    const k = pr[1] ? Math.min(1, pr[0] / pr[1]) : 0;
    g.fillColor = C(30, 36, 42);
    g.roundRect(ox + 14, oy - 66, 260, 10, 5);
    g.fill();
    g.fillColor = C(53, 214, 232);
    g.roundRect(ox + 14, oy - 66, 260 * k, 10, 5);
    g.fill();
    this.label(ox + 14, oy - 90, pr[0] + ' / ' + pr[1], 13, C(150, 165, 175), 'l');
    const tip = w.level.lock ? '张嘴喂金属砖 · K 把落地砖吸回肚子 · 冲撞躲柱子' : '为它打开大厅门之前，它不会追你';
    this.label(ox + 14, oy - 112, tip, 12, C(120, 136, 146), 'l');

    // 底部：提示
    if (this.toast.t > 0 && this.toast.text) {
      const alpha = Math.min(1, this.toast.t * 2);
      this.label(0, -DH / 2 + 116, this.toast.text, 17, C(236, 242, 246, 255 * alpha));
    }
    this.label(-DW / 2 + 26, -DH / 2 + 24,
      'WASD 移动　J 吐砖　L 冲刺　K 磁吸　E 护盾　R 重开', 13, C(130, 146, 156), 'l');

    // 右下：技能
    const skills: Array<[string, number, number]> = [
      ['冲刺', p.sk.dash, CFG.skills.dash.cd],
      ['磁吸', p.sk.magnet, CFG.skills.magnet.cd],
      ['护盾', p.sk.guard, CFG.skills.guard.cd],
    ];
    let sxp = DW / 2 - 26 - 3 * 76;
    for (let i = 0; i < skills.length; i++) {
      const [name, cd, maxCd] = skills[i];
      const active = i === 0 ? p.dashT > 0 : i === 1 ? p.magnetT > 0 : p.guardT > 0;
      g.fillColor = active ? C(53, 214, 232, 220) : C(18, 24, 30, 210);
      g.roundRect(sxp, -DH / 2 + 54, 68, 56, 8);
      g.fill();
      g.strokeColor = active ? C(53, 214, 232) : C(70, 84, 94);
      g.lineWidth = 2;
      g.roundRect(sxp, -DH / 2 + 54, 68, 56, 8);
      g.stroke();
      if (cd > 0) {
        const k2 = cd / maxCd;
        g.fillColor = C(0, 0, 0, 150);
        g.rect(sxp, -DH / 2 + 54, 68, 56 * k2);
        g.fill();
      }
      this.label(sxp + 34, -DH / 2 + 88, name, 15, cd > 0 ? C(140, 150, 158) : C(236, 242, 246));
      this.label(sxp + 34, -DH / 2 + 66, cd > 0 ? cd.toFixed(1) : ['L', 'K', 'E'][i], 12, C(150, 165, 175));
      sxp += 76;
    }

    // 顶中：Boss 血条（锁场后才亮）
    if (w.level.lock && w.boss.hp > 0) {
      const bw = 520, bx2 = -bw / 2, by2 = DH / 2 - 34;
      g.fillColor = C(0, 0, 0, 170);
      g.roundRect(bx2 - 4, by2 - 4, bw + 8, 26, 6);
      g.fill();
      const bk = w.boss.hp / w.boss.maxHp;
      g.fillColor = C(255, 106, 61);
      g.roundRect(bx2, by2, bw * bk, 18, 4);
      g.fill();
      this.label(0, by2 + 9, '压缩机 ' + Math.ceil(w.boss.hp) + ' / ' + w.boss.maxHp, 13, C(255, 255, 255));
    }

    // 横幅
    if (w.level.bannerT > 0 && w.level.banner) {
      const a = Math.min(1, w.level.bannerT * 1.6);
      g.fillColor = C(12, 18, 22, 200 * a);
      g.roundRect(-300, 118, 600, 44, 8);
      g.fill();
      this.label(0, 140, w.level.banner, 20, C(123, 224, 74, 255 * a));
    }

    // 结算
    if (w.over) {
      g.fillColor = C(6, 9, 12, 220);
      g.rect(-DW / 2, -DH / 2, DW, DH);
      g.fill();
      const win = w.win;
      this.label(0, 210, win ? '清场完成' : '被压成饼了', 42, win ? C(123, 224, 74) : C(255, 106, 61));
      this.label(0, 158, '评级 ' + w.level.grade, 30, C(255, 197, 61));
      const st = w.stats;
      const lines = [
        '用时 ' + w.level.time.toFixed(1) + 's',
        '压砖 ' + st.bricks + ' 块　击杀 ' + st.kills,
        '喂对 ' + st.feed + ' 次　喂错 ' + st.wrong + ' 次',
        '受伤 ' + st.hurt + ' 次',
      ];
      for (let i = 0; i < lines.length; i++) this.label(0, 96 - i * 34, lines[i], i === 0 ? 20 : 18, C(210, 220, 228));
      this.label(0, -DH / 2 + 110, '按 R 重开', 20, C(53, 214, 232));
    }

    // 闪屏
    if (this.flash.a > 0) {
      g.fillColor = C(this.flash.r, this.flash.g, this.flash.b, 255 * this.flash.a * 0.35);
      g.rect(-DW / 2, -DH / 2, DW, DH);
      g.fill();
    }
  }
}
