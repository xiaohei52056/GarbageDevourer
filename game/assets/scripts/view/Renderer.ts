/**
 * 渲染层：全部用 Graphics 图元画，不依赖任何美术资源，保证能跑起来先看手感。
 *
 * 世界层用 scale(1,-1) 把「y 向下」的世界坐标翻成 Cocos 的「y 向上」，
 * 于是 core 里那套坐标可以和原型 / 关卡的 JSON 一一对上。
 * 文字不能跟着翻，所以所有 Label 挂在 Canvas 下，自己换算屏幕坐标。
 */
import {
  Color, Graphics, Label, Layers, Node, UITransform, Vec3, view, Widget,
} from 'cc';
import { Game } from '../core/Game';
import { MAT_COLOR, MAT_NAME, MatKind, ModKey } from '../core/Types';

const C = {
  bg: new Color(16, 20, 24, 255),
  floorA: new Color(34, 41, 47, 255),
  floorB: new Color(38, 46, 52, 255),
  wall: new Color(58, 68, 76, 255),
  wallTop: new Color(78, 90, 100, 255),
  metal: new Color(143, 166, 184, 255),
  plastic: new Color(240, 138, 60, 255),
  paper: new Color(232, 217, 181, 255),
  glass: new Color(127, 216, 196, 255),
  ink: new Color(12, 15, 18, 255),
  white: new Color(236, 242, 246, 255),
  dim: new Color(150, 165, 175, 255),
  accent: new Color(53, 214, 232, 255),
  warn: new Color(255, 106, 61, 255),
  gold: new Color(255, 197, 61, 255),
  green: new Color(123, 224, 74, 255),
};

const MAT_KEYS: MatKind[] = ['metal', 'plastic', 'paper', 'glass'];

/** '#RRGGBB' + alpha → Color */
const hexA = (hex: string, a: number): Color => {
  const c = new Color();
  c.fromHEX(hex);
  c.a = a;
  return c;
};
const hex = (h: string): Color => hexA(h, 255);const MOD_ORDER: ModKey[] = ['ram', 'shield', 'wing', 'prism'];
const MOD_LABEL: Record<ModKey, string> = { ram: '撞角', shield: '弹盾', wing: '纸翼', prism: '棱镜' };
const MOD_MAT: Record<ModKey, MatKind> = { ram: 'metal', shield: 'plastic', wing: 'paper', prism: 'glass' };

export class Renderer {
  game: Game;
  node: Node;
  worldRoot: Node;
  gWorld: Graphics;
  gHud: Graphics;
  labels: Label[] = [];
  private pool = 0;
  private w = 1334;
  private h = 750;
  private t = 0;

  constructor(parent: Node, game: Game) {
    this.game = game;
    this.node = new Node('GameView');
    this.node.layer = Layers.Enum.UI_2D;
    parent.addChild(this.node);
    const ut = this.node.addComponent(UITransform);

    const wr = new Node('World');
    wr.layer = Layers.Enum.UI_2D;
    this.node.addChild(wr);
    this.worldRoot = wr;
    this.gWorld = wr.addComponent(Graphics);

    const hud = new Node('Hud');
    hud.layer = Layers.Enum.UI_2D;
    this.node.addChild(hud);
    this.gHud = hud.addComponent(Graphics);
    const hudUt = hud.addComponent(UITransform);
    void hudUt;

    this.makeLabels(64);
    this.layout();
  }

  // ------------------------------------------------------------ 屏幕适配

  layout() {
    const vs = view.getVisibleSize();
    this.w = vs.width;
    this.h = vs.height;
    this.game.viewSize.w = this.w;
    this.game.viewSize.h = this.h;
    const world = this.game.cfg.level.world;
    this.worldRoot.setPosition(new Vec3(0, 0, 0));
    void world;
  }

  private makeLabels(n: number) {
    for (let i = 0; i < n; i++) {
      const nd = new Node('L' + i);
      nd.layer = Layers.Enum.UI_2D;
      this.node.addChild(nd);
      const lb = nd.addComponent(Label);
      lb.string = '';
      lb.fontSize = 16;
      lb.lineHeight = 18;
      lb.color = C.white;
      lb.horizontalAlign = Label.HorizontalAlign.CENTER;
      lb.verticalAlign = Label.VerticalAlign.CENTER;
      lb.overflow = Label.Overflow.NONE;
      nd.active = false;
      this.labels.push(lb);
    }
  }

  private beginLabels() { this.pool = 0; }

  /** 粗估文本宽度：中日韩按 1 个字宽，其余按 0.56，够用来做左/右对齐 */
  private measure(str: string, size: number): number {
    let w = 0;
    for (let i = 0; i < str.length; i++) {
      w += str.charCodeAt(i) > 255 ? size : size * 0.56;
    }
    return w;
  }

  /**
   * 画文字。(x,y) 是 UI 坐标；align 决定 (x,y) 落在文本的哪一侧：
   * 'l' 左端、'c' 中心、'r' 右端。Label 默认以中心为锚点，所以这里做一次补偿。
   */
  private text(str: string, x: number, y: number, size = 16, color = C.white, bold = false, align: 'l' | 'c' | 'r' = 'c') {
    if (this.pool >= this.labels.length) return;
    const lb = this.labels[this.pool++];
    lb.node.active = true;
    const half = this.measure(str, size) / 2;
    const dx = align === 'l' ? half : align === 'r' ? -half : 0;
    lb.node.setPosition(new Vec3(x + dx, y, 0));
    if (lb.fontSize !== size) { lb.fontSize = size; lb.lineHeight = Math.round(size * 1.25); }
    lb.isBold = bold;
    lb.color = color;
    if (lb.string !== str) lb.string = str;
  }

  private endLabels() {
    for (let i = this.pool; i < this.labels.length; i++) {
      if (this.labels[i].node.active) this.labels[i].node.active = false;
    }
  }

  /** 世界坐标 → UI 坐标 */
  private toUI(wx: number, wy: number): { x: number; y: number } {
    const z = this.game.cfg.level.camera.zoom;
    const cam = this.game.cam;
    return { x: (wx - cam.x) * z, y: (cam.y - wy) * z };
  }

  // ------------------------------------------------------------ 每帧

  render(dt: number) {
    const g = this.game;
    const z = g.cfg.level.camera.zoom;
    const world = g.cfg.level.world;

    this.t += dt;

    // 世界层跟随相机（scale 里 -z 是为了把 y 翻正）
    this.worldRoot.setScale(new Vec3(z, -z, 1));
    const sh = g.shake;
    this.worldRoot.setPosition(new Vec3(-g.cam.x * z + (Math.random() - 0.5) * sh * 2, g.cam.y * z + (Math.random() - 0.5) * sh * 2, 0));

    this.beginLabels();
    this.drawWorld();
    this.drawActors();
    this.drawHud();
    this.endLabels();
    void world;
  }

  private fillRound(g: Graphics, x: number, y: number, w: number, h: number, r: number, col: Color) {
    g.fillColor = col;
    g.roundRect(x, y, Math.max(w, 0.01), Math.max(h, 0.01), r);
    g.fill();
  }

  // ------------------------------------------------------------ 世界

  private drawWorld() {
    const g = this.gWorld;
    const gs = this.game;
    const lv = gs.cfg.level;
    g.clear();

    // 地面
    g.fillColor = C.floorA;
    g.rect(0, 0, lv.world.width, lv.world.height);
    g.fill();

    // 分区地面
    for (const z of lv.zones) {
      const r = z.rect;
      g.fillColor = C.floorB;
      g.rect(r.x, r.y, r.w, r.h);
      g.fill();
      g.strokeColor = new Color(70, 84, 94, 255);
      g.lineWidth = 2;
      g.rect(r.x, r.y, r.w, r.h);
      g.stroke();
      const p = this.toUI(r.x + r.w / 2, r.y + 18);
      // 别让区域名压到 HUD 上（上下留 120，左右留 90）
      if (Math.abs(p.y) < this.h / 2 - 120 && Math.abs(p.x) < this.w / 2 - 90) {
        this.text(z.name, p.x, p.y, 15, C.dim);
      }
    }

    // 分拣中心
    const st = lv.station.rect;
    g.fillColor = new Color(38, 62, 58, 255);
    g.roundRect(st.x, st.y, st.w, st.h, 16);
    g.fill();
    g.strokeColor = gs.stationOn ? C.green : C.accent;
    g.lineWidth = 4;
    g.roundRect(st.x, st.y, st.w, st.h, 16);
    g.stroke();
    // 中心图标
    g.strokeColor = C.accent;
    g.lineWidth = 3;
    for (let i = 0; i < 3; i++) {
      g.circle(st.x + st.w / 2, st.y + st.h / 2 - 18, 18 + i * 16);
      g.stroke();
    }

    // 油污
    for (const hz of lv.hazards) {
      const r = hz.rect;
      g.fillColor = new Color(28, 26, 34, 200);
      g.ellipse(r.x + r.w / 2, r.y + r.h / 2, r.w / 2, r.h / 2);
      g.fill();
      g.strokeColor = new Color(70, 60, 92, 255);
      g.lineWidth = 2;
      g.ellipse(r.x + r.w / 2, r.y + r.h / 2, r.w / 2, r.h / 2);
      g.stroke();
      const p = this.toUI(r.x + r.w / 2, r.y + r.h / 2);
      this.text('油污', p.x, p.y, 14, new Color(120, 110, 150, 255));
    }

    // 墙
    for (const w of lv.walls) {
      g.fillColor = C.wall;
      g.rect(w.x, w.y, w.w, w.h);
      g.fill();
      g.fillColor = C.wallTop;
      g.rect(w.x, w.y, w.w, Math.min(6, w.h));
      g.fill();
    }

    // 门
    for (const gate of gs.gates) {
      const r = gate.rect;
      if (gate.open) {
        g.strokeColor = new Color(90, 110, 120, 120);
        g.lineWidth = 2;
        g.rect(r.x, r.y, r.w, r.h);
        g.stroke();
        continue;
      }
      if (gate.type === 'iron') {
        g.fillColor = new Color(98, 112, 124, 255);
        g.rect(r.x, r.y, r.w, r.h);
        g.fill();
        g.fillColor = new Color(70, 82, 92, 255);
        for (let i = 0; i < 4; i++) g.rect(r.x + 6, r.y + 14 + i * (r.h / 4), r.w - 12, 8), g.fill();
        g.fillColor = C.warn;
        g.circle(r.x + r.w / 2, r.y + r.h / 2, 16);
        g.fill();
        const p = this.toUI(r.x + r.w / 2, r.y + r.h / 2);
        this.text(gate.hp + '', p.x, p.y + 1, 18, C.ink, true);
      } else if (gate.type === 'glass') {
        g.fillColor = new Color(127, 216, 196, 70);
        g.rect(r.x, r.y, r.w, r.h);
        g.fill();
        g.strokeColor = new Color(127, 216, 196, 200);
        g.lineWidth = 2;
        for (let y = r.y; y < r.y + r.h; y += 22) {
          g.moveTo(r.x, y); g.lineTo(r.x + r.w, y + 22); g.stroke();
        }
        g.rect(r.x, r.y, r.w, r.h); g.stroke();
      } else {
        g.fillColor = new Color(255, 106, 61, 60);
        g.rect(r.x, r.y, r.w, r.h);
        g.fill();
        g.strokeColor = C.warn;
        g.lineWidth = 3;
        g.rect(r.x, r.y, r.w, r.h);
        g.stroke();
      }
    }

    // 场景道具（压缩机、料斗等）
    for (const pr of gs.props) {
      g.fillColor = new Color(50, 58, 66, 255);
      g.circle(pr.x, pr.y, pr.r);
      g.fill();
      g.strokeColor = new Color(86, 100, 110, 255);
      g.lineWidth = 3;
      g.circle(pr.x, pr.y, pr.r);
      g.stroke();
    }

    // 料（垃圾）
    for (const it of gs.garbage) {
      const col = hex(MAT_COLOR[it.def.mat]);
      g.fillColor = col;
      const s = it.r * (it.state === 'in' ? 1 - Math.min(it.t, 1) * 0.7 : 1);
      this.shape(g, it.def.shape, it.x, it.y, s, it.rot);
      g.fill();
      g.strokeColor = new Color(0, 0, 0, 90);
      g.lineWidth = 1.5;
      this.shape(g, it.def.shape, it.x, it.y, s, it.rot);
      g.stroke();
    }

    // 传送带 / 危险区提示略（首关没有实体传送带）
  }

  private shape(g: Graphics, kind: string, x: number, y: number, s: number, rot: number) {
    if (s < 1) s = 1;
    switch (kind) {
      case 'plate':
      case 'sheet':
        g.rect(x - s, y - s * 0.6, s * 2, s * 1.2);
        break;
      case 'round':
      case 'can':
        g.circle(x, y, s);
        break;
      case 'box':
        g.rect(x - s, y - s, s * 2, s * 2);
        break;
      case 'bag':
        g.ellipse(x, y, s, s * 1.2);
        break;
      case 'shard':
      case 'net':
        g.moveTo(x + Math.cos(rot) * s, y + Math.sin(rot) * s);
        g.lineTo(x + Math.cos(rot + 2.4) * s, y + Math.sin(rot + 2.4) * s);
        g.lineTo(x + Math.cos(rot + 4.2) * s, y + Math.sin(rot + 4.2) * s);
        g.close();
        break;
      case 'screw':
        g.circle(x, y, s * 0.8);
        g.rect(x - s * 0.2, y - s, s * 0.4, s * 2);
        break;
      case 'motor':
        g.roundRect(x - s, y - s * 0.8, s * 2, s * 1.6, 4);
        break;
      default:
        g.circle(x, y, s);
    }
  }

  // ------------------------------------------------------------ 角色 / 敌人 / Boss

  private drawActors() {
    const g = this.gWorld;
    const gs = this.game;
    const p = gs.player;

    // Boss 预警圈
    if (gs.boss && gs.boss.telegraph) {
      const tg = gs.boss.telegraph;
      const k = 1 - tg.t / tg.max;
      g.fillColor = new Color(255, 106, 61, 50 + k * 60);
      g.circle(tg.x, tg.y, tg.r * (0.35 + k * 0.65));
      g.fill();
      g.strokeColor = C.warn;
      g.lineWidth = 3;
      g.circle(tg.x, tg.y, tg.r * (0.35 + k * 0.65));
      g.stroke();
    }

    // Boss
    if (gs.boss) {
      const b = gs.boss;
      // 底座
      g.fillColor = new Color(44, 48, 54, 255);
      g.ellipse(b.x, b.y + b.r * 0.75, b.r * 1.25, b.r * 0.42);
      g.fill();
      // 主体
      g.fillColor = new Color(74, 82, 92, 255);
      g.roundRect(b.x - b.r, b.y - b.r, b.r * 2, b.r * 2, 12);
      g.fill();
      // 顶部料斗
      g.fillColor = new Color(58, 66, 74, 255);
      g.moveTo(b.x - b.r * 0.7, b.y - b.r);
      g.lineTo(b.x + b.r * 0.7, b.y - b.r);
      g.lineTo(b.x + b.r * 0.45, b.y - b.r * 1.55);
      g.lineTo(b.x - b.r * 0.45, b.y - b.r * 1.55);
      g.close();
      g.fill();
      // 装甲板（阶段 1/2 显示）
      const ph = gs.boss.phase;
      g.fillColor = ph === 1 ? C.metal : ph === 2 ? new Color(150, 160, 170, 255) : new Color(90, 96, 104, 255);
      g.rect(b.x - b.r * 0.85, b.y - b.r * 0.55, b.r * 1.7, b.r * 0.5);
      g.fill();
      g.strokeColor = new Color(40, 46, 52, 255);
      g.lineWidth = 2;
      for (let i = 0; i < 5; i++) {
        const rx = b.x - b.r * 0.8 + i * (b.r * 1.6 / 4);
        g.circle(rx, b.y - b.r * 0.3, 3);
        g.stroke();
      }
      // 危险条纹底座
      g.fillColor = C.warn;
      g.rect(b.x - b.r, b.y + b.r * 0.62, b.r * 2, 10);
      g.fill();
      // 眼睛
      g.fillColor = ph === 3 ? C.warn : C.accent;
      g.circle(b.x - 22, b.y - b.r * 0.05, 9);
      g.fill();
      g.circle(b.x + 22, b.y - b.r * 0.05, 9);
      g.fill();

      const hpP = b.hp / b.maxHp;
      const sp = this.toUI(b.x, b.y - b.r * 1.75);
      this.text('装甲 ' + Math.round(hpP * 100) + '%', sp.x, sp.y, 15, C.warn, true);
    }

    // 敌人
    for (const e of gs.enemies) {
      g.fillColor = C.warn;
      g.circle(e.x, e.y, 20);
      g.fill();
      g.fillColor = new Color(30, 20, 18, 255);
      g.circle(e.x + Math.cos(e.angle) * 9, e.y + Math.sin(e.angle) * 9, 7);
      g.fill();
    }

    // 弹幕
    for (const pr of gs.projs) {
      g.fillColor = pr.reflect ? C.gold : C.warn;
      g.circle(pr.x, pr.y, pr.r);
      g.fill();
    }

    // 玩家
    const r = 28 * p.scale;
    if (p.invuln > 0 && Math.floor(this.t * 20) % 2 === 0) {
      g.fillColor = new Color(53, 214, 232, 120);
      g.circle(p.x, p.y, r * 1.35);
      g.fill();
    }
    // 吞噬范围
    g.strokeColor = new Color(53, 214, 232, 70);
    g.lineWidth = 2;
    g.circle(p.x, p.y, gs.swallowRadius());
    g.stroke();

    g.fillColor = new Color(46, 54, 62, 255);
    g.circle(p.x, p.y, r);
    g.fill();
    g.strokeColor = C.accent;
    g.lineWidth = 3;
    g.circle(p.x, p.y, r);
    g.stroke();
    // 独轮
    g.strokeColor = new Color(30, 36, 42, 255);
    g.lineWidth = 4;
    g.circle(p.x, p.y + r * 0.55, r * 0.45);
    g.stroke();
    // 朝向嘴
    const mx = p.x + Math.cos(p.angle) * (r + 6);
    const my = p.y + Math.sin(p.angle) * (r + 6);
    g.fillColor = p.dashT > 0 ? C.gold : C.accent;
    g.circle(mx, my, 10);
    g.fill();

    // 已装模块（画在机体后侧）
    p.slots.forEach((key, i) => {
      if (!key) return;
      const a = p.angle + Math.PI + (i === 0 ? 0.6 : -0.6);
      const bx = p.x + Math.cos(a) * (r + 8);
      const by = p.y + Math.sin(a) * (r + 8);
      const col = hex(MAT_COLOR[MOD_MAT[key]]);
      g.fillColor = col;
      g.circle(bx, by, 9);
      g.fill();
    });

    // 粒子
    for (const pt of gs.parts) {
      const al = Math.max(0, pt.life / pt.max);
      g.fillColor = hexA(pt.c, Math.floor(al * 255));
      g.circle(pt.x, pt.y, pt.r * (0.5 + al * 0.6));
      g.fill();
    }

    // 浮动数字
    for (const t of gs.texts) {
      const al = 1 - t.t / t.life;
      const sp = this.toUI(t.x, t.y);
      this.text(t.txt, sp.x, sp.y, 18, hexA(t.c, Math.floor(Math.max(0, al) * 255)), true);
    }
  }

  // ------------------------------------------------------------ HUD

  private drawHud() {
    const g = this.gHud;
    const gs = this.game;
    const W = this.w, H = this.h;
    const halfW = W / 2, halfH = H / 2;
    g.clear();

    // 标题页不画 HUD，只留压暗的关卡底图 + 标题
    if (gs.state === 'title') { this.drawTitle(); return; }

    const barW = 236;
    const leftX = -halfW + 24;
    const topY = halfH - 24;

    // 生命
    this.fillRound(g, leftX, topY - 18, barW, 18, 9, new Color(0, 0, 0, 120));
    const hpP = Math.max(0, gs.player.hp / gs.cfg.player.hp);
    this.fillRound(g, leftX, topY - 18, barW * hpP, 18, 9, hpP > 0.35 ? C.green : C.warn);
    this.text('机体 ' + Math.ceil(gs.player.hp), leftX + 10, topY - 9, 14, C.ink, true, 'l');

    // 载荷
    const loadY = topY - 46;
    this.fillRound(g, leftX, loadY, barW, 12, 6, new Color(0, 0, 0, 120));
    const lp = gs.player.load / gs.cfg.player.loadCapacity;
    this.fillRound(g, leftX, loadY, barW * lp, 12, 6, lp > 0.95 ? C.warn : C.gold);
    this.text('载荷 ' + Math.round(gs.player.load) + '/' + gs.cfg.player.loadCapacity, leftX + 10, loadY + 6, 12, C.dim, false, 'l');

    // 四种材料
    let mx = leftX;
    const my = loadY - 26;
    for (const k of MAT_KEYS) {
      const col = hex(MAT_COLOR[k]);
      this.fillRound(g, mx, my - 10, 58, 22, 8, new Color(0, 0, 0, 130));
      g.fillColor = col;
      g.circle(mx + 12, my + 1, 6);
      g.fill();
      this.text(String(gs.materials[k]), mx + 34, my + 1, 13, C.white, true);
      mx += 62;
    }

    // 纯度
    const py = my - 26;
    if (gs.purity.count >= 3) {
      this.text('纯度 ×' + gs.purity.mult.toFixed(1) + '  ' + MAT_NAME[gs.purity.mat as MatKind] + '×' + gs.purity.count, leftX + 2, py, 14, C.gold, true, 'l');
    } else {
      this.text('纯度 未成型', leftX + 2, py, 14, C.dim, false, 'l');
    }

    // 顶中：任务胶囊
    const capW = 320, capH = 34;
    this.fillRound(g, -capW / 2, halfH - 26 - capH, capW, capH, 17, new Color(0, 0, 0, 150));
    this.text(gs.stateName(), 0, halfH - 26 - capH / 2, 15, C.white);

    // Boss 血条（顶中，任务胶囊下方）
    if (gs.boss) {
      const bw = 420, bh = 10;
      const bx = -bw / 2, by = halfH - 78;
      this.fillRound(g, bx, by, bw, bh, 5, new Color(0, 0, 0, 160));
      const bp = Math.max(0, gs.boss.hp / gs.boss.maxHp);
      this.fillRound(g, bx, by, bw * bp, bh, 5, C.warn);
      g.strokeColor = new Color(16, 20, 24, 200);
      g.lineWidth = 2;
      for (const t of [1 / 3, 2 / 3]) {
        g.moveTo(bx + bw * t, by);
        g.lineTo(bx + bw * t, by + bh);
        g.stroke();
      }
      this.text('废料压缩机 · 阶段 ' + gs.boss.phase, 0, by - 16, 13, C.dim);
    }

    // 顶右：计时 + 得分
    const rightX = halfW - 24;
    const tm = Math.max(0, gs.time);
    const mm = Math.floor(tm / 60), ss = Math.floor(tm % 60);
    this.text(mm + ':' + (ss < 10 ? '0' : '') + ss, rightX - 50, topY - 14, 24, tm < 30 ? C.warn : C.white, true);
    this.text(String(gs.score), rightX - 50, topY - 44, 18, C.gold, true);

    // 模块槽
    for (let i = 0; i < 2; i++) {
      const key = gs.player.slots[i];
      const bx = rightX - 110 + i * 58;
      this.fillRound(g, bx, topY - 100, 52, 26, 8, key ? new Color(0, 0, 0, 170) : new Color(0, 0, 0, 90));
      if (key) {
        const col = hex(MAT_COLOR[MOD_MAT[key]]);
        g.strokeColor = col;
        g.lineWidth = 2;
        g.roundRect(bx, topY - 100, 52, 26, 8);
        g.stroke();
        this.text(MOD_LABEL[key], bx + 26, topY - 87, 14, col, true);
      } else {
        this.text('空', bx + 26, topY - 87, 13, new Color(120, 130, 140, 255));
      }
    }

    // 左下摇杆
    const jx = -halfW + 110, jy = -halfH + 110;
    g.fillColor = new Color(255, 255, 255, 26);
    g.circle(jx, jy, 72);
    g.fill();
    g.strokeColor = new Color(255, 255, 255, 60);
    g.lineWidth = 3;
    g.circle(jx, jy, 72);
    g.stroke();
    const ax = gs.axis.x, ay = gs.axis.y;
    g.fillColor = new Color(53, 214, 232, 150);
    g.circle(jx + ax * 50, jy - ay * 50, 32);
    g.fill();

    // 右下：冲撞 + 磁吸
    const dx = halfW - 118, dy = -halfH + 124;
    this.btn(g, dx, dy, 74, gs.player.dashCD <= 0 && gs.player.energy >= gs.cfg.skills.dash.energyCost, '冲撞', gs.player.dashCD > 0 ? gs.player.dashCD.toFixed(1) : '');
    this.btn(g, dx - 152, dy - 26, 48, gs.player.magnetCD <= 0 && gs.player.energy >= gs.cfg.skills.magnet.energyCost, '磁吸', gs.player.magnetCD > 0 ? gs.player.magnetCD.toFixed(1) : '');

    // 底部中间：四个打印键
    const pw = 62;
    const baseX = -pw * 2 - 8;
    for (let i = 0; i < MOD_ORDER.length; i++) {
      const key = MOD_ORDER[i];
      const x = baseX + i * (pw + 16);
      const col = hex(MAT_COLOR[MOD_MAT[key]]);
      const equipped = gs.has(key);
      const afford = gs.materials[MOD_MAT[key]] >= (gs.player.slots[0] && gs.player.slots[1] ? gs.cfg.swapCost : gs.cfg.printCost);
      this.fillRound(g, x, -halfH + 30, pw, pw, 14, new Color(0, 0, 0, equipped ? 190 : 120));
      g.strokeColor = afford ? col : new Color(90, 96, 104, 255);
      g.lineWidth = equipped ? 4 : 2;
      g.roundRect(x, -halfH + 30, pw, pw, 14);
      g.stroke();
      this.text(MOD_LABEL[key], x + pw / 2, -halfH + 30 + pw - 16, 14, afford ? col : C.dim, true);
      this.text(String(gs.cfg.printCost), x + pw / 2, -halfH + 30 + 16, 12, C.dim);
    }

    // 卸货进度环
    if (gs.unloadT > 0) {
      const st = gs.cfg.level.station.rect;
      const cx = (st.x + st.w / 2 - gs.cam.x) * gs.cfg.level.camera.zoom;
      const cy = (gs.cam.y - (st.y + st.h / 2)) * gs.cfg.level.camera.zoom;
      const p = Math.min(1, gs.unloadT / gs.cfg.unload.duration);
      g.strokeColor = new Color(123, 224, 74, 220);
      g.lineWidth = 8;
      g.arc(cx, cy, 64, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p, false);
      g.stroke();
      this.text('卸货中…', cx, cy, 16, C.green, true);
    }

    // Toast
    if (gs.toasts.length) {
      const last = gs.toasts[gs.toasts.length - 1];
      const al = Math.min(1, (last.life - last.t) / 0.4);
      this.fillRound(g, -320, -halfH + 150, 640, 34, 17, new Color(0, 0, 0, Math.floor(150 * al)));
      const col = new Color(236, 242, 246, Math.floor(255 * al));
      this.text(last.txt, 0, -halfH + 167, 16, col, true);
    }

    // 结束页
    if (gs.state === 'over') this.drawOver();
  }

  private btn(g: Graphics, x: number, y: number, r: number, ready: boolean, label: string, cd: string) {
    g.fillColor = ready ? new Color(53, 214, 232, 60) : new Color(255, 255, 255, 18);
    g.circle(x, y, r);
    g.fill();
    g.strokeColor = ready ? C.accent : new Color(110, 120, 130, 255);
    g.lineWidth = 3;
    g.circle(x, y, r);
    g.stroke();
    this.text(label, x, y + (cd ? 10 : 0), 18, ready ? C.white : C.dim, true);
    if (cd) this.text(cd, x, y - 16, 14, C.warn);
  }

  private drawTitle() {
    const g = this.gHud;
    const gs = this.game;
    const H = this.h;
    g.fillColor = new Color(8, 10, 12, 215);
    g.rect(-this.w / 2, -H / 2, this.w, H);
    g.fill();
    this.text('垃 圾 吞 噬 者', 0, H * 0.22, 54, C.accent, true);
    this.text('JUNK EATER  ·  吞噬即抽卡', 0, H * 0.22 - 46, 17, C.dim);
    this.text('两槽四模块  ·  载荷双刃  ·  卸货升级', 0, H * 0.22 - 78, 16, new Color(180, 195, 205, 255));
    const blink = Math.floor(this.t * 2) % 2 === 0;
    if (blink) this.text('点击 / 空格 开始', 0, -H * 0.12, 22, C.gold, true);
    this.text('移动：WASD / 摇杆　　冲撞：J / 右键　　磁吸：K　　打印：1-4', 0, -H * 0.30, 14, C.dim);
    void gs;
  }

  private drawOver() {
    const g = this.gHud;
    const gs = this.game;
    const H = this.h;
    g.fillColor = new Color(8, 10, 12, 200);
    g.rect(-this.w / 2, -H / 2, this.w, H);
    g.fill();
    this.text(gs.won ? '清 场 完 成' : '机 体 报 废', 0, H * 0.18, 46, gs.won ? C.green : C.warn, true);
    this.text('得分 ' + gs.score, 0, H * 0.18 - 52, 26, C.gold, true);
    this.text('吞噬 ' + gs.eaten + ' 件  ·  击破 ' + gs.kills + ' 台  ·  卸货 ' + gs.unloads + ' 次  ·  机体 Lv.' + gs.growthLevel, 0, H * 0.18 - 92, 16, C.dim);
    this.text('点击 / 空格 再来一局', 0, -H * 0.10, 20, C.white, true);
  }
}
