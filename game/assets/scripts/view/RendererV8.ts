/**
 * V8 渲染层：全部 Graphics 图元 + 一个 Label 池，不依赖美术资源。
 * 世界 2400×760，视口 1334×750，镜头横向跟随玩家（纵向不滚）。
 *
 * 坐标约定：逻辑层世界坐标 y 向下；这里统一换算成屏幕坐标（y 向上，画布中心为原点）。
 * 所有图元必须走 sx()/sy()，不要再手写 40、700 这种"屏幕字数"——闸门悬空就是这么来的。
 *
 * ── 性能结构（2026-12-01 重构，解决卡顿）──
 * Graphics 每次 fill()/stroke() 都要重新三角化 + 重算顶点，一帧几百次调用就掉帧。
 * 所以拆成三个绘制层，按"变化频率"分层：
 *   gStatic : 地面/网格/天花板/危险条纹/掩体柱 —— 只在启动时画一次，永不重画
 *   gState  : 压板/闸门/落门 —— 状态签名变了才重画（开合、层数、锁场）
 *   gDyn    : 砖/料/小怪/玩家/Boss/动效 —— 每帧重画，但同色图元合并成一次 fill
 * 镜头位移不再烘焙进坐标，改为整体平移 worldRoot，静态层才能复用。
 */
import { Color, Graphics, Label, Layers, Node, sys, UITransform } from 'cc';
import { World } from '../core/v8/World';
import {
  Boss, Brick, CFG, Flying, GameEvent, Item, LEVELS, MATS, MAT_NAME, Mat, Minion, Player,
} from '../core/v8/Types';

const nowMs = () => { const pf = (globalThis as any).performance; return pf && pf.now ? pf.now() : Date.now(); };

const DW = 1334;
const DH = 750;

/** 颜色缓存：每帧会用到上百个颜色，逐个 new Color 会制造 GC 抖动 */
const CMAP = new Map<number, Color>();
const C = (r: number, g: number, b: number, a = 255) => {
  const k = ((r << 24) | (g << 16) | (b << 8) | a) >>> 0;
  let c = CMAP.get(k);
  if (!c) { c = new Color(r, g, b, a); CMAP.set(k, c); }
  return c;
};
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
  gStatic: Graphics;
  gState: Graphics;
  gDyn: Graphics;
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

  /** 状态层签名：变了才重画压板/闸门/落门 */
  private stateSig = '';

  /** 开始界面：逻辑不跑，只出标题 + 规则 */
  titleMode = true;
  /** 静音状态（Boot 同步过来，只用于角标） */
  mutedUi = false;

  /** 最近一帧的绘制耗时（ms），HUD 可按需显示 */
  msDraw = 0;
  perfOn = false;

  constructor(parent: Node, private w: World) {
    this.node = new Node('GameViewV8');
    this.node.layer = Layers.Enum.UI_2D;
    this.node.addComponent(UITransform).setContentSize(DW, DH);
    parent.addChild(this.node);

    const wr = new Node('World');
    wr.layer = Layers.Enum.UI_2D;
    wr.addComponent(UITransform).setContentSize(this.w.L.w, this.w.L.h);
    this.node.addChild(wr);
    this.worldRoot = wr;

    const mk = (name: string, i: number) => {
      const nd = new Node(name);
      nd.layer = Layers.Enum.UI_2D;
      nd.addComponent(UITransform).setContentSize(this.w.L.w, this.w.L.h);
      wr.addChild(nd);
      nd.setSiblingIndex(i);
      return nd.addComponent(Graphics);
    };
    this.gStatic = mk('Static', 0);
    this.gState = mk('State', 1);
    this.gDyn = mk('Dyn', 2);

    const hud = new Node('Hud');
    hud.layer = Layers.Enum.UI_2D;
    hud.addComponent(UITransform).setContentSize(DW, DH);
    this.node.addChild(hud);
    this.gHud = hud.addComponent(Graphics);

    this.makeLabels(56);
    this.drawStaticOnce();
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
  /** 世界 x → 屏幕 x（不含镜头位移，镜头靠 worldRoot 平移实现） */
  private sx(wx: number) { return wx - DW / 2; }
  private sy(wy: number) { return DH / 2 - wy; }
  /** 给挂在 view 根节点上的 Label 用：worldRoot 的位置里已经含 -camX，不要再扣一次 */
  private lx(wx: number) { return wx - DW / 2 + this.worldRoot.position.x; }
  private ly(wy: number) { return DH / 2 - wy + this.worldRoot.position.y; }

  private label(x: number, y: number, txt: string, size = 16, col?: Color, align: 'l' | 'c' | 'r' = 'c') {
    if (this.pool >= this.labels.length) return;
    const lb = this.labels[this.pool++];
    const node = lb.node;
    if (!node.active) node.active = true;
    const wsum = this.textW(txt, size);
    const ox = align === 'l' ? wsum / 2 : align === 'r' ? -wsum / 2 : 0;
    node.setPosition(x + ox, y, 0);
    if (lb.string !== txt) lb.string = txt;
    if (lb.fontSize !== size) { lb.fontSize = size; lb.lineHeight = Math.round(size * 1.25); }
    const cc = col || C(236, 242, 246);
    if ((lb as any)._lc !== cc) { lb.color = cc; (lb as any)._lc = cc; }
    const ha = align === 'l' ? Label.HorizontalAlign.LEFT
      : align === 'r' ? Label.HorizontalAlign.RIGHT : Label.HorizontalAlign.CENTER;
    if (lb.horizontalAlign !== ha) lb.horizontalAlign = ha;
  }

  /** 文本宽估算（半角 0.56em），带一层小缓存，避免每帧逐字遍历 */
  private wcache = new Map<string, number>();
  private textW(txt: string, size: number) {
    const key = size + '|' + txt;
    let v = this.wcache.get(key);
    if (v !== undefined) return v;
    let wsum = 0;
    for (let i = 0; i < txt.length; i++) wsum += txt.charCodeAt(i) > 127 ? size : size * 0.56;
    if (this.wcache.size > 400) this.wcache.clear();
    this.wcache.set(key, wsum);
    return wsum;
  }

  private beginLabels() { this.pool = 0; }
  private endLabels() {
    for (let i = this.pool; i < this.labels.length; i++) {
      const n = this.labels[i].node;
      if (n.active) n.active = false;
    }
  }

  showToast(text: string) { this.toast.text = text; this.toast.t = 2.4; }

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
    const t0 = nowMs();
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
    const want = Math.max(0, Math.min(this.w.L.w - DW, p.x - DW / 2));
    const k = Math.min(1, dt * 7);
    this.camX += (want - this.camX) * k;
    if (Math.abs(want - this.camX) < 0.4) this.camX = want;
    const shx = this.shake > 0 ? (Math.random() - 0.5) * this.shake : 0;
    const shy = this.shake > 0 ? (Math.random() - 0.5) * this.shake : 0;
    this.worldRoot.setPosition(-this.camX + shx, shy, 0);

    this.beginLabels();
    this.drawState();
    this.drawDynamic();
    this.drawHud();
    this.endLabels();
    this.msDraw = nowMs() - t0;
  }

  // ------------------------------------------------------------ 一、静态层（只画一次）
  private drawStaticOnce() {
    const g = this.gStatic;
    const L2 = this.w.L;
    g.clear();
    g.fillColor = C(20, 24, 28); g.rect(this.sx(0), this.sy(L2.h), L2.w, L2.h); g.fill();
    for (const sc of L2.sectors) {
      g.fillColor = C(sc.c[0], sc.c[1], sc.c[2]);
      g.rect(this.sx(sc.x), this.sy(L2.h), sc.w, L2.h);
      g.fill();
    }

    // 网格：一次 stroke 画完全部线
    g.strokeColor = C(255, 255, 255, 12);
    g.lineWidth = 1;
    for (let x = 0; x <= this.w.L.w; x += 120) { g.moveTo(this.sx(x), this.sy(this.w.L.h)); g.lineTo(this.sx(x), this.sy(0)); }
    for (let y = 0; y <= this.w.L.h; y += 120) { g.moveTo(this.sx(0), this.sy(y)); g.lineTo(this.sx(this.w.L.w), this.sy(y)); }
    g.stroke();

    // 天花板 + 地脚线
    g.fillColor = C(14, 17, 20); g.rect(this.sx(0), this.sy(this.w.L.h), this.w.L.w, 34); g.fill();
    g.fillColor = C(52, 62, 70); g.rect(this.sx(0), this.sy(this.w.L.h - 31), this.w.L.w, 3); g.fill();

    // 大厅危险条纹：同色合并成一次填充
    g.fillColor = C(255, 106, 61, 90);
    for (let x = L2.hall.line; x < L2.w; x += 96) g.rect(this.sx(x), this.sy(10), 44, 10);
    g.fill();

    // 掩体柱：按颜色分组，5 次填充 + 1 次描边
    const cols = this.w.L.cols;
    g.fillColor = C(14, 17, 20, 200);
    for (const c of cols) g.circle(this.sx(c.x), this.sy(c.y) + 6, c.r);
    g.fill();
    g.fillColor = C(66, 78, 88);
    for (const c of cols) g.circle(this.sx(c.x), this.sy(c.y), c.r);
    g.fill();
    g.fillColor = C(48, 58, 66);
    for (const c of cols) g.circle(this.sx(c.x), this.sy(c.y), c.r * 0.6);
    g.fill();
    g.fillColor = C(110, 124, 134);
    for (const c of cols) g.circle(this.sx(c.x) - c.r * 0.32, this.sy(c.y) + c.r * 0.32, c.r * 0.18);
    g.fill();
    g.strokeColor = C(96, 110, 120);
    g.lineWidth = 3;
    for (const c of cols) g.circle(this.sx(c.x), this.sy(c.y), c.r);
    g.stroke();
  }

  /** 换关后重建静态层（地面/网格/柱子都是按关卡画的） */
  rebuildStatic() {
    this.stateSig = '';
    this.drawStaticOnce();
  }

  // ------------------------------------------------------------ 二、状态层（签名变了才画）
  private drawState() {
    const w = this.w;
    const sig = w.gateHp + '|' + (w.plateOn ? 1 : 0) + '|' + (w.level.lock ? 1 : 0);
    if (sig === this.stateSig) return;
    this.stateSig = sig;

    const g = this.gState;
    g.clear();

    // 压板
    const pl = this.w.L.plate;
    g.fillColor = w.plateOn ? C(40, 92, 58, 220) : C(34, 42, 49, 220);
    g.rect(this.sx(pl.x), this.sy(pl.y + pl.h), pl.w, pl.h);
    g.fill();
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

    // 闸门：关着=橙色实心栏（按层数留缺口），开着=只剩淡轨道
    const bar = this.w.L.gate;
    const closed = w.gateClosed();
    const segH = (this.w.L.h - 80) / this.w.L.gate.hp;
    const intact = C(255, 150, 70, 225);
    const broken = C(70, 78, 86, 80);
    const openCol = C(255, 150, 70, 34);
    if (closed) {
      // 完好层一次填充 / 已破层一次填充
      g.fillColor = intact;
      for (let y = 40; y < this.w.L.h - 40; y += 46) {
        const layer = Math.min(this.w.L.gate.hp - 1, Math.floor((y - 40) / segH));
        if (layer < w.gateHp) g.rect(this.sx(bar.x), this.sy(y + 34), bar.w, 34);
      }
      g.fill();
      g.fillColor = broken;
      for (let y = 40; y < this.w.L.h - 40; y += 46) {
        const layer = Math.min(this.w.L.gate.hp - 1, Math.floor((y - 40) / segH));
        if (layer >= w.gateHp) g.rect(this.sx(bar.x), this.sy(y + 34), bar.w, 34);
      }
      g.fill();
    } else {
      g.fillColor = openCol;
      for (let y = 40; y < this.w.L.h - 40; y += 46) g.rect(this.sx(bar.x), this.sy(y + 34), bar.w, 34);
      g.fill();
    }
    g.strokeColor = C(255, 170, 90, closed ? 200 : 80);
    g.lineWidth = 2;
    g.moveTo(this.sx(bar.x), this.sy(this.w.L.h - 40)); g.lineTo(this.sx(bar.x), this.sy(40));
    g.moveTo(this.sx(bar.x + bar.w), this.sy(this.w.L.h - 40)); g.lineTo(this.sx(bar.x + bar.w), this.sy(40));
    g.stroke();

    // 大厅落门
    if (w.level.lock) {
      g.fillColor = C(255, 106, 61, 235);
      for (let y = 30; y < this.w.L.h - 30; y += 34) g.rect(this.sx(this.w.L.hall.doorX), this.sy(y + 26), this.w.L.hall.doorW, 26);
      g.fill();
    }
  }

  // ------------------------------------------------------------ 三、动态层（每帧）
  private drawDynamic() {
    const w = this.w;
    const g = this.gDyn;
    g.clear();

    // 压板/闸门/落门的文字（位置动态，文字本身不贵）
    const pl = this.w.L.plate;
    this.label(this.lx(pl.x + pl.w / 2), this.ly(pl.y + pl.h / 2),
      w.plateOn ? '压板 · 已压住' : '压板 · 需压砖', 14, w.plateOn ? C(190, 240, 200) : C(150, 165, 175));
    const bar = this.w.L.gate;
    const closed = w.gateClosed();
    this.label(this.lx(bar.x + bar.w / 2), this.ly(this.w.L.h - 70),
      closed ? '闸门 ' + w.gateHp + '/' + this.w.L.gate.hp : '闸门 · 开', 14, closed ? C(255, 190, 130) : C(123, 224, 74, 220));
    if (w.level.lock) this.label(this.lx(this.w.L.hall.doorX + this.w.L.hall.doorW / 2), this.ly(64), '已封锁', 14, C(255, 150, 120));

    // ---- 砖：按材质合并填充（最多 4 次），描边/中线各合并成 1 次
    const bricks = w.bricks;
    if (bricks.length) {
      for (const mat of MATS) {
        let any = false;
        for (const br of bricks) {
          if (br.mat !== mat) continue;
          any = true;
          g.roundRect(this.sx(br.x) - br.r, this.sy(br.y) - br.r * 0.72, br.r * 2, br.r * 1.44, 5);
        }
        if (any) { g.fillColor = MAT_C[mat]; g.fill(); }
      }
      g.strokeColor = C(14, 17, 20);
      g.lineWidth = 3;
      for (const br of bricks) {
        g.roundRect(this.sx(br.x) - br.r, this.sy(br.y) - br.r * 0.72, br.r * 2, br.r * 1.44, 5);
      }
      g.stroke();
      g.strokeColor = C(14, 17, 20, 90);
      g.lineWidth = 2;
      for (const br of bricks) {
        const x = this.sx(br.x) - br.r, y = this.sy(br.y) - br.r * 0.72;
        g.moveTo(x + br.r, y); g.lineTo(x + br.r, y + br.r * 1.44);
      }
      g.stroke();
    }

    // ---- 散料：按材质合并（4 次填充搞定全部料）
    for (const mat of MATS) {
      let any = false;
      for (const it of w.items) {
        if (it.mat !== mat) continue;
        any = true;
        const x = this.sx(it.x), y = this.sy(it.y);
        if (mat === 'metal') g.rect(x - 9, y - 9, 18, 18);
        else if (mat === 'plastic') g.circle(x, y, 10);
        else if (mat === 'paper') g.roundRect(x - 11, y - 7, 22, 14, 2);
        else { g.moveTo(x, y - 11); g.lineTo(x + 11, y + 8); g.lineTo(x - 11, y + 8); g.close(); }
      }
      if (any) { g.fillColor = MAT_C[mat]; g.fill(); }
    }

    // ---- 小怪：身体（正常/受击两组）+ 触足 + 眼
    const mins = w.minions;
    if (mins.length) {
      g.fillColor = C(196, 108, 52);
      for (const m of mins) if (m.hurt <= 0) g.circle(this.sx(m.x), this.sy(m.y), m.r);
      g.fill();
      let hurtAny = false;
      for (const m of mins) if (m.hurt > 0) { if (!hurtAny) { g.fillColor = C(255, 230, 230); hurtAny = true; } g.circle(this.sx(m.x), this.sy(m.y), m.r); }
      if (hurtAny) g.fill();
      g.fillColor = C(150, 78, 36);
      for (const m of mins) {
        const x = this.sx(m.x), y = this.sy(m.y);
        for (const s of [-0.7, 0.7]) g.circle(x + Math.cos(m.face + s) * (m.r + 6), y - Math.sin(m.face + s) * (m.r + 6), 7);
      }
      g.fill();
      g.fillColor = C(20, 22, 26);
      for (const m of mins) {
        g.circle(this.sx(m.x) + Math.cos(m.face) * 8, this.sy(m.y) - Math.sin(m.face) * 8, 4);
      }
      g.fill();
    }

    // ---- 飞行砖：同材质合并
    if (w.flying.length) {
      for (const mat of MATS) {
        let any = false;
        for (const f of w.flying) {
          if (f.mat !== mat) continue;
          any = true;
          const x = this.sx(f.x), y = this.sy(f.y);
          g.roundRect(x - f.r, y - f.r * 0.7, f.r * 2, f.r * 1.4, 5);
        }
        if (any) { g.fillColor = MAT_C[mat]; g.fill(); }
      }
      g.strokeColor = C(255, 255, 255, 140);
      g.lineWidth = 2;
      for (const f of w.flying) {
        const x = this.sx(f.x), y = this.sy(f.y);
        g.roundRect(x - f.r, y - f.r * 0.7, f.r * 2, f.r * 1.4, 5);
      }
      g.stroke();
    }

    this.drawPlayer(w.player);
    this.drawBoss(w.boss);
    this.drawAbsorbs();

    // ---- 飘字
    for (const f of this.floaters) this.label(this.lx(f.x), this.ly(f.y), f.text, f.size, f.color);
  }

  /** 磁吸扩散圈 + 被吸进去的料/砖（起点固定，终点追玩家，边飞边缩） */
  private drawAbsorbs() {
    const g = this.gDyn;
    const p = this.w.player;
    const px = this.sx(p.x), py = this.sy(p.y);

    for (const r of this.rings) {
      const k = r.t / r.dur;
      g.strokeColor = C(127, 216, 196, Math.max(0, 170 * (1 - k)) | 0);
      g.lineWidth = 3;
      g.circle(this.sx(r.x), this.sy(r.y), r.r * (0.25 + 0.75 * k));
      g.stroke();
    }

    for (const a of this.absorbs) {
      const k = Math.min(1, a.t / a.dur);
      const e = k * k;                       // 越吸越快
      const x0 = this.sx(a.x0), y0 = this.sy(a.y0);
      const x = x0 + (px - x0) * e;
      const y = y0 + (py - y0) * e;
      const r = a.size * (1 - 0.65 * k);
      const mc = MAT_C[a.mat];

      // 拖尾
      g.strokeColor = C(mc.r, mc.g, mc.b, Math.max(0, 120 * (1 - k)) | 0);
      g.lineWidth = Math.max(1, r * 0.5);
      const te = Math.max(0, e - 0.22);
      g.moveTo(x0 + (px - x0) * te, y0 + (py - y0) * te);
      g.lineTo(x, y);
      g.stroke();

      // 料/砖本体
      g.fillColor = mc;
      g.circle(x, y, r);
      g.fill();
      g.strokeColor = C(255, 255, 255, 120);
      g.lineWidth = 2;
      g.circle(x, y, r);
      g.stroke();
    }

    // 吸到嘴边闪一下
    let flashAny = false;
    for (const a of this.absorbs) {
      if (a.t / a.dur > 0.85) { if (!flashAny) { g.fillColor = C(255, 197, 61, 90); flashAny = true; } g.circle(px, py, 26); }
    }
    if (flashAny) g.fill();
  }

  private drawPlayer(p: Player) {
    if (!p.alive) return;
    const g = this.gDyn;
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
    const flashing = p.invuln > 0 && Math.floor(this.time * 20) % 2 === 0;
    g.fillColor = flashing ? C(255, 240, 240) : C(64, 146, 168);
    g.circle(x, y, p.r);
    g.fill();
    g.fillColor = C(30, 62, 74);
    g.circle(x, y, p.r * 0.62);
    g.fill();
    // 朝向吞口
    g.fillColor = C(255, 197, 61);
    g.circle(x + Math.cos(p.facing) * (p.r + 6), y - Math.sin(p.facing) * (p.r + 6), 9);
    g.fill();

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
      this.label(this.lx(p.x), this.ly(p.y) + p.r + 34, MAT_NAME[p.press.mat] + '砖 压实中', 13, MAT_C[p.press.mat]);
    }
  }

  private drawBoss(b: Boss) {
    if (b.hp <= 0) return;
    const g = this.gDyn;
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
    // 齿轮：8 个方块合并成一次填充
    g.fillColor = C(150, 162, 172);
    const spin = this.time * (b.mode === 'charge' ? 6 : 1.2);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + spin;
      g.roundRect(x + Math.cos(a) * b.r * 0.9 - 7, y - Math.sin(a) * b.r * 0.75 - 7, 14, 14, 3);
    }
    g.fill();
    // 进料口
    const open = b.anim;
    const mh = 10 + open * 46;
    g.fillColor = C(18, 20, 24);
    g.roundRect(x - b.r + 6, y - mh / 2, 30 + open * 26, mh, 6);
    g.fill();
    if (open > 0.3) { g.fillColor = C(255, 106, 61); g.circle(x - b.r + 16, y, 6); g.fill(); }
    // 眼睛
    g.fillColor = C(255, 197, 61);
    g.circle(x + b.r * 0.32, y - b.r * 0.25, 11);
    g.fill();
    g.fillColor = C(20, 22, 26);
    g.circle(x + b.r * 0.32, y - b.r * 0.25, 4.5);
    g.fill();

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
      this.label(this.lx(b.tele.x), this.ly(b.tele.y) - b.tele.r - 14, '砸地预警', 14, C(255, 150, 120));
    }
    if (b.mode === 'windupCharge') this.label(this.lx(b.x), this.ly(b.y) - b.r - 26, '蓄力冲撞', 16, C(255, 197, 61));
    if (b.mode === 'stun') this.label(this.lx(b.x), this.ly(b.y) - b.r - 26, '硬直', 16, C(123, 224, 74));
  }

  // ------------------------------------------------------------ HUD
  private drawHud() {
    const g = this.gHud;
    const w = this.w;
    const p = w.player;
    g.clear();

    if (this.titleMode) { this.drawTitle(); return; }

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
    g.strokeColor = C(90, 104, 114);
    g.lineWidth = 2;
    for (let i = 0; i < CFG.player.rack; i++) g.roundRect(hx + i * 58, ry, 50, 30, 5);
    g.stroke();
    for (const mat of MATS) {
      let any = false;
      for (let i = 0; i < p.rack.length; i++) {
        if (p.rack[i] !== mat) continue;
        any = true;
        g.roundRect(hx + i * 58 + 3, ry + 3, 44, 24, 4);
      }
      if (any) { g.fillColor = MAT_C[mat]; g.fill(); }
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
    this.label(ox + 14, oy - 18, '第 ' + (this.w.levelIdx + 1) + ' 关　目标 ' + (step + 1) + '/4', 15, C(53, 214, 232), 'l');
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
      this.label(0, -DH / 2 + 116, this.toast.text, 17, C(236, 242, 246, (255 * alpha) | 0));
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
        g.fillColor = C(0, 0, 0, 150);
        g.rect(sxp, -DH / 2 + 54, 68, 56 * (cd / maxCd));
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
      g.fillColor = C(255, 106, 61);
      g.roundRect(bx2, by2, bw * (w.boss.hp / w.boss.maxHp), 18, 4);
      g.fill();
      this.label(0, by2 + 9, '压缩机 ' + Math.ceil(w.boss.hp) + ' / ' + w.boss.maxHp, 13, C(255, 255, 255));
    }

    // 横幅
    if (w.level.bannerT > 0 && w.level.banner) {
      const a = Math.min(1, w.level.bannerT * 1.6);
      g.fillColor = C(12, 18, 22, (200 * a) | 0);
      g.roundRect(-300, 118, 600, 44, 8);
      g.fill();
      this.label(0, 140, w.level.banner, 20, C(123, 224, 74, (255 * a) | 0));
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
      const hasNext = this.w.levelIdx + 1 < LEVELS.length;
      this.label(0, -DH / 2 + 110, win && hasNext ? '按 空格 进入下一关　R 重开　T 回标题'
        : '按 R 重开　按 T 回标题', 20, C(53, 214, 232));
    }

    // 闪屏
    if (this.flash.a > 0) {
      g.fillColor = C(this.flash.r, this.flash.g, this.flash.b, (255 * this.flash.a * 0.35) | 0);
      g.rect(-DW / 2, -DH / 2, DW, DH);
      g.fill();
    }

    // 手机：把触屏热区画出来（未画之前只能凭感觉点）
    if (sys.isMobile) this.drawTouchPad();

    // 静音角标
    if (this.mutedUi) this.label(DW / 2 - 20, -DH / 2 + 24, '静音 M', 12, C(200, 120, 110), 'r');

    // 帧耗时（#perf 才显示）
    if (this.perfOn) {
      this.label(DW / 2 - 20, DH / 2 - 18, 'draw ' + this.msDraw.toFixed(1) + 'ms', 12, C(180, 200, 210), 'r');
    }
  }
  /** 触屏：左下摇杆 + 右下四键，坐标与 Boot 的命中区一致 */
  private drawTouchPad() {
    const g = this.gHud;
    // 摇杆区
    g.fillColor = C(255, 255, 255, 18);
    g.circle(-DW / 2 + 110, -DH / 2 + 110, 62);
    g.fill();
    g.strokeColor = C(255, 255, 255, 40);
    g.lineWidth = 2;
    g.circle(-DW / 2 + 110, -DH / 2 + 110, 62);
    g.stroke();

    const bx = DW / 2 - 100, by = -DH / 2 + 100;
    const btns: Array<[number, number, number, string]> = [
      [bx, by, 62, '吐'],
      [bx - 150, by, 56, '冲'],
      [bx - 150, by + 130, 48, '吸'],
      [bx - 40, by + 150, 48, '盾'],
    ];
    for (const [x, y, r, t] of btns) {
      g.fillColor = C(18, 26, 32, 150);
      g.circle(x, y, r);
      g.fill();
      g.strokeColor = C(53, 214, 232, 120);
      g.lineWidth = 2;
      g.circle(x, y, r);
      g.stroke();
      this.label(x, y, t, Math.round(r * 0.62), C(226, 240, 246));
    }
  }

  /** 开始界面 */
  private drawTitle() {
    const g = this.gHud;
    g.fillColor = C(6, 10, 14, 232);
    g.rect(-DW / 2, -DH / 2, DW, DH);
    g.fill();

    this.label(0, 196, '垃圾吞噬者', 54, C(123, 224, 74));
    this.label(0, 142, '单人 Demo　2 关：分拣场（教程）+ 二号压缩机', 20, C(140, 170, 186));

    const lines = [
      'WASD / 方向键 移动，走过废料就吞进肚子',
      '同材质攒满 3 件自动压实成砖（压实期间移速变慢）',
      'J 吐砖：砖直线飞出去，停下就变成永久地形',
      '把砖吐到压板上 → 闸门开 3 层 → 穿过去进压缩机大厅',
      'L 冲刺撞开　K 磁吸把落地砖吸回肚子　E 护盾反弹',
      'Boss 张嘴时喂金属砖，喂错料它会回血',
    ];
    for (let i = 0; i < lines.length; i++) this.label(0, 74 - i * 30, lines[i], 17, C(206, 218, 228));

    if (Math.sin(this.time * 4) > -0.35) this.label(0, -146, '按 空格 / 点击屏幕 开始', 24, C(255, 197, 61));
    this.label(0, -192, 'M 静音　　F1 帧耗时', 13, C(110, 126, 136));
  }
}
