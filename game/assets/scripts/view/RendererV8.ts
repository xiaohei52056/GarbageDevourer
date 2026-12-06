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
import {
  assetManager, Color, Graphics, ImageAsset, Label, Layers, Node, Sprite, SpriteFrame, sys, Texture2D, UITransform,
} from 'cc';
import { World } from '../core/v8/World';
import {
  Boss, Brick, CFG, Flying, GameEvent, Item, LEVELS, LevelDef, MATS, MAT_NAME, Mat, Minion, Player,
} from '../core/v8/Types';

const nowMs = () => { const pf = (globalThis as any).performance; return pf && pf.now ? pf.now() : Date.now(); };

const NO_ITEMS: Item[] = [];
const NO_BRICKS: Brick[] = [];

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
  metal: C(142, 154, 166),
  plastic: C(206, 122, 70),
  paper: C(211, 198, 163),
  glass: C(127, 190, 180),
};

/** 统一视觉参数：整屏降饱和，只有点缀色是亮的（照参考图取色） */
const dk = (col: Color, k: number) => C(Math.round(col.r * k), Math.round(col.g * k), Math.round(col.b * k), col.a);

const SK = {
  ink: C(20, 23, 29),
  shadow: C(0, 0, 0, 88),
  grid: C(255, 255, 255, 26),
  ground: [C(97, 80, 58), C(79, 65, 47), C(71, 78, 86)],
  wallTop: C(24, 28, 34),
  steel: C(67, 76, 87),
  steelDark: C(52, 60, 70),
  steelLight: C(96, 108, 122),
  cyan: C(56, 217, 236),
  orange: C(252, 104, 61),
  gold: C(239, 198, 100),
  green: C(121, 225, 74),
  ui: C(25, 28, 34, 236),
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
  gTop: Graphics;
  gDyn: Graphics;
  gHud: Graphics;

  private labels: Label[] = [];
  private pool = 0;

  /** 散料贴图：主流精灵图方案；贴图没加载完时仍用 Graphics 兜底 */
  private itemRoot!: Node;
  private itemSprites: Sprite[] = [];
  private itemFrames: Partial<Record<Mat, SpriteFrame>> = {};
  private itemArtReady = 0;

  /** 2.5D 场景贴图：地面 / 皮带 / 台面。贴图未就绪时仍走 Graphics 平涂 */
  private floorSprites: Sprite[] = [];
  private beltSprites: Sprite[] = [];
  private plateSpr!: Sprite;
  private texFloor: SpriteFrame | null = null;
  private texBelt: SpriteFrame | null = null;
  private texPlate: SpriteFrame | null = null;
  private texReady = false;

  camX = 0;
  camY = 0;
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
  /** 3D 模式下只画 HUD/触摸板/标题，世界交给 Renderer3D */
  hudOnly = false;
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

    // 地面贴图层（最底）：按 336 一块铺满关卡，接缝靠贴图自带的砖缝
    const groundNd = new Node('Ground');
    groundNd.layer = Layers.Enum.UI_2D;
    groundNd.addComponent(UITransform).setContentSize(this.w.L.w, this.w.L.h);
    wr.addChild(groundNd);
    for (let i = 0; i < 48; i++) {
      const nd = new Node('Gd' + i);
      nd.layer = Layers.Enum.UI_2D;
      nd.addComponent(UITransform).setContentSize(336, 336);
      const sp = nd.addComponent(Sprite);
      sp.sizeMode = Sprite.SizeMode.CUSTOM;
      sp.trim = false;
      nd.active = false;
      groundNd.addChild(nd);
      this.floorSprites.push(sp);
    }

    const mk = (name: string) => {
      const nd = new Node(name);
      nd.layer = Layers.Enum.UI_2D;
      nd.addComponent(UITransform).setContentSize(this.w.L.w, this.w.L.h);
      wr.addChild(nd);
      return nd.addComponent(Graphics);
    };
    this.gStatic = mk('Static');

    // 皮带 / 台面贴图：夹在静态层和状态层之间，状态层再画护栏、螺栓、内凹槽
    const mkSpr = (name: string, w: number, h: number) => {
      const nd = new Node(name);
      nd.layer = Layers.Enum.UI_2D;
      nd.addComponent(UITransform).setContentSize(w, h);
      const sp = nd.addComponent(Sprite);
      sp.sizeMode = Sprite.SizeMode.CUSTOM;
      sp.trim = false;
      nd.active = false;
      wr.addChild(nd);
      return sp;
    };
    for (let i = 0; i < 10; i++) this.beltSprites.push(mkSpr('Belt' + i, 192, 56));

    this.gState = mk('State');
    // 台面贴图要压在机壳之上，所以放在状态层后面；压槽/螺栓再用叠加层盖回去
    this.plateSpr = mkSpr('Plate', 64, 64);
    this.gTop = mk('Top');

    // 散料贴图层：主流的精灵图方案，Graphics 只留投影和兜底轮廓
    const its = new Node('Items');
    its.layer = Layers.Enum.UI_2D;
    its.addComponent(UITransform).setContentSize(this.w.L.w, this.w.L.h);
    wr.addChild(its);
    this.itemRoot = its;
    for (let i = 0; i < 64; i++) {
      const nd = new Node('It' + i);
      nd.layer = Layers.Enum.UI_2D;
      nd.addComponent(UITransform).setContentSize(44, 44);
      const sp = nd.addComponent(Sprite);
      sp.sizeMode = Sprite.SizeMode.CUSTOM;
      sp.trim = false;
      nd.active = false;
      its.addChild(nd);
      this.itemSprites.push(sp);
    }
    this.loadItemArt();
    this.loadSceneTex();

    this.gDyn = mk('Dyn');

    const hud = new Node('Hud');
    hud.layer = Layers.Enum.UI_2D;
    hud.addComponent(UITransform).setContentSize(DW, DH);
    this.node.addChild(hud);
    this.gHud = hud.addComponent(Graphics);

    this.makeLabels(96);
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

  /** 运行时拉取散料图集（相对构建根目录 items/xxx.png），不依赖编辑器重新导入 */
  private loadItemArt() {
    const names: Array<Mat | 'brick'> = ['metal', 'plastic', 'paper', 'glass', 'brick'];
    for (const n of names) {
      assetManager.loadRemote<ImageAsset>('items/' + n + '.png', { ext: '.png' }, (err, img) => {
        if (err || !img) { console.warn('[art] item load fail', n, err); return; }
        const tex = new Texture2D();
        tex.image = img;
        const sf = new SpriteFrame();
        sf.texture = tex;
        (this.itemFrames as Record<string, SpriteFrame>)[n] = sf;
        this.itemArtReady++;
      });
    }
  }

  /** 贴图就绪后，Graphics 只负责投影，本体交给精灵层 */
  private get artItems(): Item[] { return this.itemArtReady > 0 ? NO_ITEMS : this.w.items; }
  private get artBricks(): Brick[] { return this.itemArtReady > 0 ? NO_BRICKS : this.w.bricks; }

  // ------------------------------------------------------------ 2.5D 场景贴图
  /** 拉取地面/皮带/台面三张贴图（相对构建根目录 tex/xxx.png） */
  private loadSceneTex() {
    const load = (name: string, cb: (sf: SpriteFrame) => void) => {
      assetManager.loadRemote<ImageAsset>('tex/' + name + '.png', { ext: '.png' }, (err, img) => {
        if (err || !img) { console.warn('[art] tex load fail', name, err); return; }
        const tex = new Texture2D();
        tex.image = img;
        const sf = new SpriteFrame();
        sf.texture = tex;
        cb(sf);
        if (this.texFloor && this.texBelt && this.texPlate) {
          this.texReady = true;
          // 静态层之前是按"平涂兜底"画的，贴图到位后必须整层重画
          this.drawStaticOnce();
          this.stateSig = '';
        }
      });
    };
    // 参考风格重制：地面/压板/皮带全部回到 Graphics 平涂，暖棕贴图停用
    // （load('floor'...) / load('belt'...) / load('plate'...) 保留在 git 历史，阶段2 若需贴图再启用）
    void load;
  }

  /** 每帧把贴图摆到对应世界区域（关卡尺寸是数据驱动的，不能写死） */
  private syncSceneTex() {
    if (!this.texReady) return;
    // 参考风格地面改回深灰蓝平涂，暖棕地砖贴图停用
    for (const sp of this.floorSprites) if (sp.node.active) sp.node.active = false;
    this.syncBeltTex();
    this.syncPlateTex();
  }

  /** 皮带贴图：沿传送带长度横向平铺，节点尺寸固定 192，不做拉伸 */
  private syncBeltTex() {
    const pl = this.w.L.plate;
    const belH = 56;
    const belY = pl.y + pl.h * 0.55;
    const belX1 = pl.x - 30;
    const belX0 = 64;
    const span = belX1 - belX0;
    let i = 0;
    for (let x = 0; x < span; x += 192) {
      if (i >= this.beltSprites.length) break;
      const sp = this.beltSprites[i++];
      const w = Math.min(192, span - x);
      sp.spriteFrame = this.texBelt;
      sp.node.getComponent(UITransform)!.setContentSize(w, belH);
      sp.node.setPosition(this.sx(belX0 + x + w / 2), this.sy(belY), 0);
      sp.node.active = true;
    }
    for (; i < this.beltSprites.length; i++) {
      if (this.beltSprites[i].node.active) this.beltSprites[i].node.active = false;
    }
  }

  /** 台面贴图：整块铺满压块机顶面，圆角与螺栓仍由状态层覆盖 */
  private syncPlateTex() {
    const pl = this.w.L.plate;
    this.plateSpr.spriteFrame = this.texPlate;
    this.plateSpr.node.getComponent(UITransform)!.setContentSize(pl.w, pl.h);
    this.plateSpr.node.setPosition(this.sx(pl.x + pl.w / 2), this.sy(pl.y + pl.h / 2), 0);
    this.plateSpr.node.active = true;
  }

  /** 把散料摆到贴图节点上：位置沿用世界坐标，尺寸按半径放大一点盖住底下的兜底色块 */
  private syncItemSprites() {
    const w = this.w;
    let i = 0;
    const put = (sf: SpriteFrame | undefined, wx: number, wy: number, rr: number, k: number) => {
      if (!sf || i >= this.itemSprites.length) return;
      const sp = this.itemSprites[i++];
      sp.spriteFrame = sf;
      const d = Math.round(rr * k);
      sp.node.getComponent(UITransform)!.setContentSize(d, d);
      sp.node.setPosition(this.sx(wx), this.sy(wy) - rr * 0.28 + d * 0.5, 0);
      sp.node.active = true;
    };
    if (this.itemArtReady > 0) {
      for (const it of w.items) put(this.itemFrames[it.mat], it.x, it.y, it.r, 2.1);
      for (const br of w.bricks) put((this.itemFrames as Record<string, SpriteFrame>).brick, br.x, br.y, br.r, 2.15);
    }
    for (; i < this.itemSprites.length; i++) {
      const sp = this.itemSprites[i];
      if (sp.node.active) sp.node.active = false;
    }
  }

  // ------------------------------------------------------------ 坐标
  /** 世界 x → 屏幕 x（不含镜头位移，镜头靠 worldRoot 平移实现） */
  private sx(wx: number) { return wx - DW / 2; }
  private sy(wy: number) { return DH / 2 - wy; }
  /** 给挂在 view 根节点上的 Label 用：worldRoot 的位置里已经含 -camX，不要再扣一次 */
  private lx(wx: number) { return wx - DW / 2 + this.worldRoot.position.x; }
  private ly(wy: number) { return DH / 2 - wy + this.worldRoot.position.y; }

  /** 稳定噪声：地砖/杂物不再是一整块纯色，靠它做 0..1 的明度抖动 */
  private nz(x: number, y: number) {
    const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
    return s - Math.floor(s);
  }

  /**
   * 2.5D 立方块：占地 w×d（世界单位），向上抬起 hpx。
   * 画出「顶面 + 正面」两块平涂，顶面按左上受光加一道亮边——这是斜俯视里最省成本的体积画法。
   */
  private isoBox(g: Graphics, wx: number, wy: number, w: number, d: number, h: number,
    cTop: Color, cFront: Color, cEdge?: Color) {
    const x0 = this.sx(wx - w / 2);
    const yT = this.sy(wy + d / 2) - h;
    // 正面（近侧立面）
    g.fillColor = cFront;
    g.rect(x0, yT + d, w, h);
    g.fill();
    // 顶面
    g.fillColor = cTop;
    g.rect(x0, yT, w, d);
    g.fill();
    // 顶面受光亮边（左上）
    g.fillColor = cEdge || C(255, 255, 255, 34);
    g.rect(x0, yT, w, 2);
    g.fill();
    // 顶面暗边（右下），把体积扣住
    g.fillColor = C(0, 0, 0, 40);
    g.rect(x0, yT + d - 2, w, 2);
    g.fill();
    // 整体暗描边：和散料贴图的黑描边统一，别让道具像贴纸
    g.strokeColor = C(0, 0, 0, 52);
    g.lineWidth = 1.5;
    g.rect(x0, yT, w, d + h);
    g.stroke();
  }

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

    // 镜头：横向 + 纵向跟随，边界内不越界（大地图纵向也要滚）
    if (!this.hudOnly) {
      const p = w.player;
      const want = Math.max(0, Math.min(this.w.L.w - DW, p.x - DW / 2));
      const wantY = Math.max(0, Math.min(Math.max(0, this.w.L.h - DH), p.y - DH / 2));
      const k = Math.min(1, dt * 7);
      this.camX += (want - this.camX) * k;
      if (Math.abs(want - this.camX) < 0.4) this.camX = want;
      this.camY += (wantY - this.camY) * k;
      if (Math.abs(wantY - this.camY) < 0.4) this.camY = wantY;
      const shx = this.shake > 0 ? (Math.random() - 0.5) * this.shake : 0;
      const shy = this.shake > 0 ? (Math.random() - 0.5) * this.shake : 0;
      this.worldRoot.setPosition(-this.camX + shx, this.camY + shy, 0);
    } else if (this.worldRoot.active) {
      this.worldRoot.active = false;
    }

    this.beginLabels();
    if (!this.hudOnly) {
      this.drawState();
      this.drawDynamic();
    }
    this.drawHud();
    this.endLabels();
    this.msDraw = nowMs() - t0;
  }

  // ------------------------------------------------------------ 一、静态层（只画一次）
  private drawStaticOnce() {
    const g = this.gStatic;
    const L2 = this.w.L;
    g.clear();

    // 地面（参考风格）：深灰蓝大板平涂 + 细网格，分区色直接用关卡数据
    for (const sc of L2.sectors) {
      g.fillColor = C(sc.c[0], sc.c[1], sc.c[2]);
      g.rect(this.sx(sc.x), this.sy(L2.h), sc.w, L2.h);
      g.fill();
    }
    // 大板网格：110px 一格，暗缝 2px，板面极轻微明度差
    const T = 110;
    for (let gx = 0; gx < L2.w; gx += T) {
      for (let gy = 0; gy < L2.h; gy += T) {
        const k = this.nz(gx * 0.07, gy * 0.11);
        if (k > 0.5) {
          g.fillColor = C(255, 255, 255, 4);
          g.rect(this.sx(gx), this.sy(gy + T), T, T);
          g.fill();
        }
      }
    }
    g.fillColor = C(0, 0, 0, 42);
    for (let gx = T; gx < L2.w; gx += T) g.rect(this.sx(gx) - 1, this.sy(L2.h), 2, L2.h);
    for (let gy = T; gy < L2.h; gy += T) g.rect(this.sx(0), this.sy(gy) - 1, L2.w, 2);
    g.fill();

    // 分区交界：一条宽暗带（参考图里两个区之间的深色竖带）
    g.fillColor = C(12, 14, 18, 150);
    for (let i = 1; i < L2.sectors.length; i++) g.rect(this.sx(L2.sectors[i].x) - 22, this.sy(L2.h), 44, L2.h);
    g.fill();

    // 少量暗斑：打断大板的机械感（很低透明度）
    for (let i = 0; i < 16; i++) {
      const px = this.nz(i, 3) * L2.w;
      const py = 70 + this.nz(i, 9) * Math.max(80, L2.h - 140);
      const rx = 40 + this.nz(i, 17) * 70;
      g.fillColor = C(0, 0, 0, 8 + Math.round(this.nz(i, 23) * 8));
      g.ellipse(this.sx(px), this.sy(py), rx, rx * 0.5);
      g.fill();
    }

    // 顶部压暗带 + 墙脚亮线（整块分区，不靠描边）
    g.fillColor = SK.wallTop; g.rect(this.sx(0), this.sy(this.w.L.h), this.w.L.w, 40); g.fill();
    g.fillColor = C(255, 255, 255, 20); g.rect(this.sx(0), this.sy(this.w.L.h - 40), this.w.L.w, 2); g.fill();

    // 大厅门口危险条：金色
    g.fillColor = C(239, 198, 100, 110);
    for (let x = L2.hall.line; x < L2.w; x += 96) g.rect(this.sx(x), this.sy(14), 44, 10);
    g.fill();

    // 掩体柱：硬投影 -> 柱身 -> 暗底 -> 高光斑
    const cols = this.w.L.cols;
    g.fillColor = SK.shadow;
    for (const c of cols) g.ellipse(this.sx(c.x) + 6, this.sy(c.y) - c.r * 0.62, c.r * 1.02, c.r * 0.4);
    g.fill();
    g.fillColor = C(74, 84, 94);
    for (const c of cols) g.circle(this.sx(c.x), this.sy(c.y), c.r);
    g.fill();
    g.fillColor = C(52, 60, 70);
    for (const c of cols) g.circle(this.sx(c.x), this.sy(c.y) + c.r * 0.22, c.r * 0.82);
    g.fill();
    g.fillColor = C(120, 134, 146, 70);
    for (const c of cols) g.circle(this.sx(c.x) - c.r * 0.3, this.sy(c.y) + c.r * 0.34, c.r * 0.34);
    g.fill();

    this.drawDecorStatic(g);
  }

  /** 参考图风格的主题场景装饰：街道 / 楼宇家具 / 车辆坟场+地表。全部低对比平涂，不抢散料 */
  private drawDecorStatic(g: Graphics) {
    const L = this.w.L;
    const W = L.w;
    const th = L.theme || 'street';
    const nz = (x: number, y: number) => this.nz(x, y);

    // ── 边界：顶墙带 / 底沟 / 左台 / 闸门外走廊 ──
    g.fillColor = C(18, 22, 27);
    g.rect(this.sx(0), this.sy(90), W, 90);
    g.fill();
    g.fillColor = C(0, 0, 0, 60);
    g.rect(this.sx(0), this.sy(126), W, 30);
    g.fill();
    g.fillColor = C(16, 19, 24);
    g.rect(this.sx(0), this.sy(L.h), W, 44);
    g.fill();
    g.fillColor = C(20, 24, 30);
    g.rect(this.sx(0), this.sy(L.h), 110, L.h - 90);
    g.fill();
    const ox = L.gate.x + L.gate.w + 22;
    g.fillColor = C(17, 20, 25);
    g.rect(this.sx(ox), this.sy(L.h), W - ox, L.h);
    g.fill();
    g.fillColor = C(0, 0, 0, 90);
    g.rect(this.sx(ox), this.sy(L.h), 10, L.h);
    g.fill();

    // Boss 区红底警戒（参考图右缘红棕区）
    const bs = L.sectors[L.sectors.length - 1];
    g.fillColor = C(122, 42, 34, 42);
    g.rect(this.sx(bs.x), this.sy(L.h), bs.w, L.h);
    g.fill();
    g.fillColor = C(122, 42, 34, 30);
    g.rect(this.sx(bs.x), this.sy(L.h), 60, L.h);
    g.fill();

    // ── 主题装饰 ──
    if (th === 'street') this.decorStreet(g, L, nz);
    else if (th === 'interior') this.decorInterior(g, L, nz);
    else this.decorJunkyard(g, L, nz);

    // ── 送料皮带（暗色，接到压板左侧）──
    const pl = L.plate;
    const bx0 = 64, bx1 = pl.x - 30, by = pl.y + pl.h / 2;
    g.fillColor = C(0, 0, 0, 70);
    g.rect(this.sx(bx0), this.sy(by + 26), bx1 - bx0, 52);
    g.fill();
    g.fillColor = C(44, 50, 58);
    g.rect(this.sx(bx0), this.sy(by + 20), bx1 - bx0, 40);
    g.fill();
    g.fillColor = C(255, 255, 255, 10);
    for (let x = bx0 + 8; x < bx1 - 8; x += 26) g.rect(this.sx(x), this.sy(by + 18), 5, 36);
    g.fill();
    g.fillColor = C(58, 66, 76);
    g.rect(this.sx(bx0), this.sy(by + 24), bx1 - bx0, 6);
    g.rect(this.sx(bx0), this.sy(by - 18), bx1 - bx0, 6);
    g.fill();

    // ── 闸门门框：立柱 + 黄黑警示 ──
    const gx = L.gate.x, gw = L.gate.w;
    for (const px of [gx - 26, gx + gw]) {
      g.fillColor = C(40, 46, 54);
      g.rect(this.sx(px), this.sy(L.h - 60), 26, L.h - 150);
      g.fill();
      for (let y = 120; y < L.h - 80; y += 56) {
        g.fillColor = Math.floor((y - 120) / 56) % 2 === 0 ? C(239, 198, 100, 70) : C(18, 22, 28, 110);
        g.rect(this.sx(px + 4), this.sy(y + 28), 18, 28);
        g.fill();
      }
    }
    g.fillColor = C(40, 46, 54);
    g.rect(this.sx(gx - 26), this.sy(120), gw + 52, 30);
    g.fill();
  }

  /** 街道：柏油路 + 人行道 + 沿街建筑屋顶 + 停车 + 路灯 */
  private decorStreet(g: Graphics, L: LevelDef, _nz: (x: number, y: number) => number) {
    const W = L.w;
    const roadY = L.h * 0.46, roadH = 190;
    // 人行道（路上下两条浅灰带）
    g.fillColor = C(38, 43, 50);
    g.rect(this.sx(0), this.sy(roadY - 46), W, 46);
    g.rect(this.sx(0), this.sy(roadY + roadH + 46), W, 46);
    g.fill();
    g.fillColor = C(0, 0, 0, 40);
    g.rect(this.sx(0), this.sy(roadY), W, 5);
    g.rect(this.sx(0), this.sy(roadY + roadH), W, 5);
    g.fill();
    // 柏油路面
    g.fillColor = C(30, 34, 40);
    g.rect(this.sx(0), this.sy(roadY + roadH), W, roadH);
    g.fill();
    // 中央黄虚线 + 两侧白实线
    g.fillColor = C(239, 198, 100, 90);
    for (let x = 40; x < W; x += 96) g.rect(this.sx(x), this.sy(roadY + roadH / 2 + 3), 52, 6);
    g.fill();
    g.fillColor = C(255, 255, 255, 40);
    g.rect(this.sx(0), this.sy(roadY + 16), W, 4);
    g.rect(this.sx(0), this.sy(roadY + roadH - 12), W, 4);
    g.fill();
    // 斑马线（闸门前）
    g.fillColor = C(255, 255, 255, 52);
    for (let k = 0; k < 7; k++) g.rect(this.sx(L.gate.x - 150), this.sy(roadY + 20 + k * 24), 90, 12);
    g.fill();
    // 沿街建筑屋顶（上排）：平涂块 + 空调机组 + 天窗
    for (let i = 0; i < Math.floor(W / 420); i++) {
      const bx = 140 + i * 420, bw = 300 + (i % 2) * 60, bd = 120;
      g.fillColor = C(0, 0, 0, 60);
      g.rect(this.sx(bx + 8), this.sy(150 + bd), bw, 16);
      g.fill();
      g.fillColor = C(44, 50, 58);
      g.rect(this.sx(bx), this.sy(150 + bd), bw, bd);
      g.fill();
      g.fillColor = C(56, 63, 72);
      g.rect(this.sx(bx), this.sy(150 + bd), bw, 10);
      g.fill();
      g.fillColor = C(30, 35, 42);
      g.roundRect(this.sx(bx + 24), this.sy(190), 46, 34, 4);
      g.roundRect(this.sx(bx + bw - 80), this.sy(210), 56, 40, 4);
      g.fill();
      g.fillColor = C(90, 102, 116, 90);
      g.rect(this.sx(bx + 30), this.sy(186), 34, 4);
      g.fill();
    }
    // 下排停车：车身圆角 + 挡风玻璃 + 轮影
    for (let i = 0; i < Math.floor(W / 360); i++) {
      const cx = 200 + i * 360, cy = roadY + roadH + 120;
      const cc: [number, number, number] = i % 3 === 0 ? [70, 78, 90] : i % 3 === 1 ? [86, 74, 62] : [62, 72, 78];
      g.fillColor = C(0, 0, 0, 66);
      g.roundRect(this.sx(cx + 6), this.sy(cy + 6), 150, 64, 16);
      g.fill();
      g.fillColor = C(cc[0], cc[1], cc[2]);
      g.roundRect(this.sx(cx), this.sy(cy), 150, 64, 16);
      g.fill();
      g.fillColor = C(24, 29, 36);
      g.roundRect(this.sx(cx + 34), this.sy(cy - 8), 82, 40, 10);
      g.fill();
      g.fillColor = C(255, 255, 255, 26);
      g.roundRect(this.sx(cx + 6), this.sy(cy - 4), 20, 52, 8);
      g.fill();
    }
    // 路灯：杆 + 灯头 + 地面光池
    for (let i = 0; i < Math.floor(W / 520); i++) {
      const lx0 = 320 + i * 520, ly0 = roadY - 60;
      g.fillColor = C(255, 236, 196, 10);
      g.ellipse(this.sx(lx0), this.sy(ly0 + 90), 90, 40);
      g.fill();
      g.fillColor = C(52, 59, 68);
      g.rect(this.sx(lx0 - 3), this.sy(ly0), 6, 60);
      g.fill();
      g.fillColor = C(239, 198, 100, 150);
      g.circle(this.sx(lx0), this.sy(ly0 - 4), 7);
      g.fill();
    }
  }

  /** 楼宇室内：地毯分区 + 隔墙门洞 + 桌椅沙发货架绿植 */
  private decorInterior(g: Graphics, L: LevelDef, _nz: (x: number, y: number) => number) {
    const W = L.w;
    // 地毯区（略浅的平涂块）
    g.fillColor = C(255, 255, 255, 6);
    g.roundRect(this.sx(160), this.sy(260), 700, 420, 18);
    g.roundRect(this.sx(1250), this.sy(300), 640, 460, 18);
    g.fill();
    // 隔墙（竖条 + 门洞缺口）
    for (const wx of [1100, 2050]) {
      g.fillColor = C(20, 24, 30);
      g.rect(this.sx(wx), this.sy(L.h - 60), 22, L.h - 160);
      g.fill();
      g.fillColor = C(0, 0, 0, 70);
      g.rect(this.sx(wx + 22), this.sy(L.h - 60), 8, L.h - 160);
      g.fill();
      // 门洞：中段留空（用所在分区底色盖回）
      const sec = L.sectors.find(s => wx >= s.x && wx < s.x + s.w) || L.sectors[0];
      g.fillColor = C(sec.c[0], sec.c[1], sec.c[2]);
      g.rect(this.sx(wx), this.sy(L.h * 0.5 + 70), 22, 140);
      g.fill();
    }
    // 办公桌 + 椅
    for (let i = 0; i < 10; i++) {
      const dx = 200 + (i % 5) * 190, dy = 300 + Math.floor(i / 5) * 320;
      g.fillColor = C(0, 0, 0, 56);
      g.roundRect(this.sx(dx + 5), this.sy(dy + 5), 120, 60, 6);
      g.fill();
      g.fillColor = C(64, 58, 50);
      g.roundRect(this.sx(dx), this.sy(dy), 120, 60, 6);
      g.fill();
      g.fillColor = C(84, 76, 64);
      g.rect(this.sx(dx), this.sy(dy), 120, 8);
      g.fill();
      g.fillColor = C(30, 35, 42);
      g.roundRect(this.sx(dx + 34), this.sy(dy - 12), 52, 30, 4);
      g.fill();
      g.fillColor = C(40, 46, 54);
      g.circle(this.sx(dx + 60), this.sy(dy + 92), 20);
      g.fill();
    }
    // 沙发 + 茶几
    for (const [sx0, sy0] of [[1300, 380], [1560, 700]]) {
      g.fillColor = C(0, 0, 0, 56);
      g.roundRect(this.sx(sx0 + 5), this.sy(sy0 + 5), 180, 70, 14);
      g.fill();
      g.fillColor = C(74, 62, 54);
      g.roundRect(this.sx(sx0), this.sy(sy0), 180, 70, 14);
      g.fill();
      g.fillColor = C(92, 78, 66);
      g.roundRect(this.sx(sx0 + 8), this.sy(sy0 - 6), 78, 50, 10);
      g.roundRect(this.sx(sx0 + 94), this.sy(sy0 - 6), 78, 50, 10);
      g.fill();
      g.fillColor = C(52, 58, 66);
      g.circle(this.sx(sx0 + 90), this.sy(sy0 + 110), 30);
      g.fill();
    }
    // 货架（带格）
    for (let i = 0; i < 6; i++) {
      const hx = 1220 + i * 140, hy = 880 + (i % 2) * 120;
      g.fillColor = C(0, 0, 0, 56);
      g.rect(this.sx(hx + 5), this.sy(hy + 5), 120, 46);
      g.fill();
      g.fillColor = C(48, 54, 62);
      g.rect(this.sx(hx), this.sy(hy), 120, 46);
      g.fill();
      g.fillColor = C(30, 35, 42);
      for (let k = 0; k < 4; k++) g.rect(this.sx(hx + 6 + k * 30), this.sy(hy - 6), 24, 34);
      g.fill();
    }
    // 绿植
    for (const [px, py] of [[180, 900], [1050, 260], [1980, 980], [2020, 300]]) {
      g.fillColor = C(0, 0, 0, 50);
      g.circle(this.sx(px + 4), this.sy(py + 4), 24);
      g.fill();
      g.fillColor = C(46, 62, 50);
      g.circle(this.sx(px), this.sy(py), 24);
      g.fill();
      g.fillColor = C(62, 84, 66);
      g.circle(this.sx(px - 6), this.sy(py - 6), 12);
      g.fill();
    }
    // 顶灯光池
    g.fillColor = C(255, 236, 196, 8);
    for (let i = 0; i < Math.floor(W / 480); i++) g.ellipse(this.sx(300 + i * 480), this.sy(L.h * 0.5), 130, 70);
    g.fill();
  }

  /** 车辆坟场 + 地表：土斑 / 车残骸 / 轮胎堆 / 废料堆 / 水洼 */
  private decorJunkyard(g: Graphics, L: LevelDef, nz: (x: number, y: number) => number) {
    const W = L.w;
    // 地表整体土色罩（区别于街道/楼宇的冷灰）
    g.fillColor = C(62, 55, 46, 30);
    g.rect(this.sx(0), this.sy(L.h), L.sectors[0].w + L.sectors[1].w, L.h);
    g.fill();
    // 地表土斑 / 碎石
    for (let i = 0; i < 40; i++) {
      const x = 140 + nz(i, 3) * (W - 300), y = 160 + nz(i, 9) * (L.h - 320);
      g.fillColor = C(66, 59, 49, 40);
      g.ellipse(this.sx(x), this.sy(y), 60 + nz(i, 5) * 70, 26 + nz(i, 7) * 22);
      g.fill();
    }
    g.fillColor = C(255, 255, 255, 10);
    for (let i = 0; i < 70; i++) {
      const x = 120 + nz(i, 13) * (W - 240), y = 140 + nz(i, 17) * (L.h - 280);
      g.circle(this.sx(x), this.sy(y), 2 + nz(i, 19) * 3);
    }
    g.fill();
    // 车残骸：压扁车身 + 缺轮 + 锈斑
    for (let i = 0; i < Math.floor(W / 300); i++) {
      const cx = 180 + i * 300, cy = 220 + (i % 4) * 260;
      g.fillColor = C(0, 0, 0, 66);
      g.roundRect(this.sx(cx + 6), this.sy(cy + 6), 170, 70, 14);
      g.fill();
      g.fillColor = C(84, 76, 66);
      g.roundRect(this.sx(cx), this.sy(cy), 170, 70, 14);
      g.fill();
      g.fillColor = C(48, 43, 38);
      g.roundRect(this.sx(cx + 40), this.sy(cy - 6), 90, 40, 10);
      g.fill();
      g.fillColor = C(122, 74, 44, 120);
      g.ellipse(this.sx(cx + 30), this.sy(cy + 30), 22, 12);
      g.ellipse(this.sx(cx + 130), this.sy(cy + 44), 18, 10);
      g.fill();
      g.fillColor = C(28, 30, 34);
      g.circle(this.sx(cx + 34), this.sy(cy + 66), 14);
      g.circle(this.sx(cx + 136), this.sy(cy + 66), 14);
      g.fill();
    }
    // 轮胎堆
    for (let i = 0; i < Math.floor(W / 380); i++) {
      const tx = 320 + i * 380, ty = 820 + (i % 3) * 140;
      for (let k = 0; k < 3; k++) {
        g.fillColor = C(0, 0, 0, 60);
        g.circle(this.sx(tx + k * 26 + 4), this.sy(ty + 4), 20);
        g.fill();
        g.fillColor = C(38, 42, 48);
        g.circle(this.sx(tx + k * 26), this.sy(ty), 20);
        g.fill();
        g.fillColor = C(62, 68, 76);
        g.circle(this.sx(tx + k * 26), this.sy(ty), 9);
        g.fill();
      }
    }
    // 废料堆（三角剪影）
    for (let i = 0; i < Math.floor(W / 420); i++) {
      const mx = 420 + i * 420, my = 380 + (i % 3) * 300;
      g.fillColor = C(0, 0, 0, 56);
      g.moveTo(this.sx(mx - 60), this.sy(my + 40));
      g.lineTo(this.sx(mx), this.sy(my - 30));
      g.lineTo(this.sx(mx + 66), this.sy(my + 40));
      g.closePath();
      g.fill();
      g.fillColor = C(68, 74, 82);
      g.moveTo(this.sx(mx - 64), this.sy(my + 36));
      g.lineTo(this.sx(mx - 4), this.sy(my - 34));
      g.lineTo(this.sx(mx + 62), this.sy(my + 36));
      g.closePath();
      g.fill();
      g.fillColor = C(122, 74, 44, 90);
      g.ellipse(this.sx(mx + 20), this.sy(my + 20), 16, 8);
      g.fill();
    }
    // 水洼（低透明冷色反光）
    g.fillColor = C(90, 120, 150, 22);
    for (let i = 0; i < 8; i++) {
      const x = 300 + nz(i, 23) * (W - 600), y = 200 + nz(i, 29) * (L.h - 400);
      g.ellipse(this.sx(x), this.sy(y), 70, 26);
    }
    g.fill();
    // 顶部围栏桩
    g.fillColor = C(40, 45, 52);
    for (let x = 60; x < W; x += 120) g.rect(this.sx(x), this.sy(120), 8, 40);
    g.fill();
    g.fillColor = C(40, 45, 52, 160);
    g.rect(this.sx(0), this.sy(104), W, 5);
    g.rect(this.sx(0), this.sy(88), W, 5);
    g.fill();
  }

  /** 旧工厂装饰（保留备查，不再调用） */
  private drawDecorFactory(g: Graphics) {
    const L = this.w.L;
    const W = L.w;

    // 后墙：96px 车间墙，整面封住顶部
    g.fillColor = C(31, 36, 43);
    g.rect(this.sx(0), this.sy(96), W, 96);
    g.fill();
    g.fillColor = C(40, 46, 54);
    g.rect(this.sx(0), this.sy(96), W, 32);
    g.fill();
    // 墙裙
    g.fillColor = C(46, 53, 61);
    g.rect(this.sx(0), this.sy(96), W, 9);
    g.fill();
    g.fillColor = C(22, 26, 32);
    g.rect(this.sx(0), this.sy(87), W, 3);
    g.fill();
    // 墙脚投影
    g.fillColor = C(0, 0, 0, 66);
    g.rect(this.sx(0), this.sy(126), W, 30);
    g.fill();
    g.fillColor = C(0, 0, 0, 30);
    g.rect(this.sx(0), this.sy(162), W, 36);
    g.fill();

    // 墙前立式储罐：2.5D 圆柱（顶盖 + 筒身 + 落地影），三阶光从左上
    for (const [tx, th] of [[460, 84], [1258, 72]]) {
      const tW = 96, tcx = tx + tW / 2;
      const topY = 96, botY = 96 + th, ry = 12;
      // 落地投影
      g.fillColor = C(0, 0, 0, 62);
      g.ellipse(this.sx(tcx + 8), this.sy(botY + 3), tW * 0.56, ry * 0.8);
      g.fill();
      // 筒身
      g.fillColor = C(78, 90, 105);
      g.rect(this.sx(tx), this.sy(botY), tW, th);
      g.fill();
      // 左侧受光带
      g.fillColor = C(98, 111, 127);
      g.rect(this.sx(tx + 4), this.sy(botY), tW * 0.26, th);
      g.fill();
      // 右侧暗面
      g.fillColor = C(0, 0, 0, 34);
      g.rect(this.sx(tx + tW * 0.80), this.sy(botY), tW * 0.20, th);
      g.fill();
      // 顶盖：外箍 + 内凹 + 左上反光
      g.fillColor = C(96, 108, 122);
      g.ellipse(this.sx(tcx), this.sy(topY), tW / 2, ry);
      g.fill();
      g.fillColor = C(68, 79, 92);
      g.ellipse(this.sx(tcx), this.sy(topY + 1), tW / 2 - 6, ry - 3);
      g.fill();
      g.fillColor = C(120, 134, 148, 120);
      g.ellipse(this.sx(tcx - 8), this.sy(topY + 1), tW * 0.24, ry * 0.36);
      g.fill();
      // 环形箍
      g.fillColor = C(94, 106, 120, 150);
      g.ellipse(this.sx(tcx), this.sy(topY + th * 0.44), tW / 2, 5);
      g.fill();
      g.fillColor = C(60, 71, 83);
      g.ellipse(this.sx(tcx), this.sy(topY + th * 0.44 + 2), tW / 2 - 3, 3.2);
      g.fill();
      // 液位窗 + 金色液面
      g.fillColor = C(24, 29, 36);
      g.roundRect(this.sx(tx + 14), this.sy(botY - 12), 16, th - 24, 6);
      g.fill();
      g.fillColor = C(239, 198, 100, 205);
      g.rect(this.sx(tx + 16), this.sy(botY - 27), 12, 15);
      g.fill();
      // 顶部阀门 + 橙色指示灯
      g.fillColor = C(74, 85, 99);
      g.rect(this.sx(tcx - 7), this.sy(topY), 14, 11);
      g.fill();
      g.fillColor = C(252, 104, 61, 175);
      g.circle(this.sx(tx + tW - 20), this.sy(botY - 20), 5);
      g.fill();
    }
    // 壁挂风机：2.5D 筒形机壳（外箍 + 内凹风道 + 叶片），不是一枚平面圆
    for (const fx of [700, 1650]) {
      // 投在墙上的影
      g.fillColor = C(0, 0, 0, 40);
      g.ellipse(this.sx(fx + 5), this.sy(74), 33, 31);
      g.fill();
      // 外箍
      g.fillColor = C(92, 104, 119);
      g.ellipse(this.sx(fx), this.sy(70), 32, 31);
      g.fill();
      // 内凹风道
      g.fillColor = C(32, 38, 47);
      g.ellipse(this.sx(fx), this.sy(72), 26, 25);
      g.fill();
      // 叶片
      g.fillColor = C(66, 77, 90);
      for (let k = 0; k < 4; k++) {
        const ang = k * 1.5708 + 0.4;
        g.roundRect(this.sx(fx + Math.cos(ang) * 10) - 8, this.sy(70 - Math.sin(ang) * 10) - 6, 16, 11, 4);
      }
      g.fill();
      // 箍顶受光 + 轴心
      g.fillColor = C(112, 126, 140, 150);
      g.ellipse(this.sx(fx - 7), this.sy(60), 12, 4);
      g.fill();
      g.fillColor = C(140, 154, 168, 200);
      g.circle(this.sx(fx), this.sy(70), 5);
      g.fill();
    }

    // 地沟：屏幕底部一条排水格栅，把下方也封住
    g.fillColor = C(20, 24, 30);
    g.rect(this.sx(0), this.sy(L.h - 56), W, 40);
    g.fill();
    g.fillColor = C(30, 35, 42, 150);
    for (let gx = 6; gx < W; gx += 18) g.rect(this.sx(gx), this.sy(L.h - 60), 7, 30);
    g.fill();

    // 左端装卸台：抬高的地台，把画面左侧收边
    g.fillColor = C(0, 0, 0, 74);
    g.rect(this.sx(112), this.sy(L.h), 16, L.h - 96);
    g.fill();
    g.fillColor = C(45, 51, 59);
    g.rect(this.sx(0), this.sy(L.h), 114, L.h - 96);
    g.fill();
    g.fillColor = C(56, 63, 72);
    g.rect(this.sx(0), this.sy(L.h), 114, 18);
    g.fill();
    g.fillColor = C(104, 118, 132, 120);
    g.rect(this.sx(108), this.sy(L.h), 6, L.h - 96);
    g.fill();
    // 台边黄黑警示
    for (let y = 130; y < L.h - 90; y += 52) {
      g.fillColor = Math.floor((y - 130) / 52) % 2 === 0 ? C(239, 198, 100, 62) : C(18, 22, 28, 100);
      g.rect(this.sx(96), this.sy(y + 26), 14, 26);
      g.fill();
    }
    // 台上货：三摞托盘 + 两只油桶
    for (const py of [300, 430, 556]) {
      g.fillColor = C(0, 0, 0, 60);
      g.roundRect(this.sx(20), this.sy(py + 10), 72, 32, 4);
      g.fill();
      g.fillColor = C(99, 80, 55);
      g.roundRect(this.sx(20), this.sy(py + 4), 72, 28, 4);
      g.fill();
      g.fillColor = C(74, 60, 42);
      for (let k = 0; k < 3; k++) g.rect(this.sx(25), this.sy(py - 2 - k * 8), 62, 4);
      g.fill();
    }
    for (const [dx, dy] of [[34, 662], [78, 662]]) {
      g.fillColor = C(0, 0, 0, 70);
      g.circle(this.sx(dx + 4), this.sy(dy + 4), 19);
      g.fill();
      g.fillColor = C(58, 66, 76);
      g.circle(this.sx(dx), this.sy(dy), 19);
      g.fill();
      g.fillColor = C(88, 100, 114);
      g.circle(this.sx(dx), this.sy(dy), 12);
      g.fill();
      g.fillColor = C(252, 104, 61, 150);
      g.circle(this.sx(dx), this.sy(dy), 4);
      g.fill();
    }
    

    // 地面分区：一律硬边平涂色块，不用柔光晕（柔边会糊成脏斑）
    g.fillColor = C(0, 0, 0, 26);
    g.rect(this.sx(0), this.sy(250), W, 88);
    g.fill();
    g.fillColor = C(255, 236, 196, 12);
    g.rect(this.sx(120), this.sy(150), W - 240, 300);
    g.fill();
    g.fillColor = C(0, 0, 0, 16);
    g.rect(this.sx(0), this.sy(L.h - 40), W, 40);
    g.fill();

    // 地面分区：靠外的作业带画淡斜纹，读出"这里不是空地"
    g.strokeColor = C(255, 255, 255, 9);
    g.lineWidth = 6;
    for (let x = -80; x < W + 80; x += 64) {
      g.moveTo(this.sx(x), this.sy(700));
      g.lineTo(this.sx(x + 54), this.sy(626));
    }
    g.stroke();

    // 闸门外侧：深色混凝土走廊，避免右侧是一片空黑
    const ox = L.gate.x + L.gate.w + 22;
    g.fillColor = C(17, 20, 25);
    g.rect(this.sx(ox), this.sy(L.h), W - ox, L.h);
    g.fill();
    g.fillColor = C(28, 33, 40);
    g.rect(this.sx(ox), this.sy(L.h), W - ox, 60);
    g.fill();
    g.fillColor = C(239, 198, 100, 12);
    for (let y = 120; y < L.h - 60; y += 90) g.rect(this.sx(ox + 4), this.sy(y + 10), W - ox - 8, 10);
    g.fill();
    g.fillColor = C(0, 0, 0, 90);
    g.rect(this.sx(ox), this.sy(L.h), 10, L.h);
    g.fill();

    // 地面油渍（低对比，只是让地不是一块纯色）
    g.fillColor = C(0, 0, 0, 16);
    for (let i = 0; i < Math.floor(W / 460); i++) {
      const x = 240 + i * 460 + (i % 3) * 60;
      const y = L.h - 200 - ((i * 97) % 230);
      g.ellipse(this.sx(x), this.sy(y), 48, 22);
    }
    g.fill();
    g.fillColor = C(0, 0, 0, 12);
    for (let i = 0; i < Math.floor(W / 460); i++) {
      const x = 240 + i * 460 + (i % 3) * 60;
      const y = L.h - 200 - ((i * 97) % 230);
      g.ellipse(this.sx(x) + 18, this.sy(y) + 6, 26, 11);
    }
    g.fill();

    // 检修井盖：圆 + 环 + 十字
    for (let x = 420; x < W - 200; x += 760) {
      const y = L.h - 96;
      g.fillColor = C(0, 0, 0, 12);
      g.circle(this.sx(x), this.sy(y) - 3, 23);
      g.fill();
      g.fillColor = C(0, 0, 0, 9);
      g.circle(this.sx(x), this.sy(y), 22);
      g.fill();
      g.strokeColor = C(0, 0, 0, 22);
      g.lineWidth = 2;
      g.circle(this.sx(x), this.sy(y), 15);
      g.moveTo(this.sx(x) - 15, this.sy(y));
      g.lineTo(this.sx(x) + 15, this.sy(y));
      g.moveTo(this.sx(x), this.sy(y) - 15);
      g.lineTo(this.sx(x), this.sy(y) + 15);
      g.stroke();
    }

    // 地面导向虚线：指向闸门方向的浅金短线
    g.fillColor = C(239, 198, 100, 20);
    for (let x = 120; x < W; x += 72) g.rect(this.sx(x), this.sy(L.h - 178), 34, 5);
    g.fill();

    // 墙面主管道：横贯全图，带法兰环、吊架、阀门轮
    const py = 20;
    g.fillColor = C(46, 53, 62);
    g.rect(this.sx(0), this.sy(py + 10), W, 20);
    g.fill();
    g.fillColor = C(88, 100, 112);
    g.rect(this.sx(0), this.sy(py + 10), W, 6);
    g.fill();
    g.fillColor = C(30, 35, 42);
    for (let x = 30; x < W; x += 168) g.rect(this.sx(x), this.sy(py + 14), 12, 28);
    g.fill();
    g.fillColor = C(239, 198, 100, 190);
    for (let x = 174; x < W; x += 504) g.circle(this.sx(x), this.sy(py), 7);
    g.fill();

    // 通风格栅：嵌在墙带里
    for (let x = 300; x < W - 160; x += 520) {
      g.fillColor = C(22, 26, 32);
      g.roundRect(this.sx(x), this.sy(30), 52, 26, 4);
      g.fill();
      g.fillColor = C(96, 108, 122, 120);
      for (let k = 0; k < 4; k++) g.rect(this.sx(x + 5), this.sy(14 + k * 5), 42, 2);
      g.fill();
    }

    // 天窗光斑：从墙带垂到地面的大块斜光，极低透明度
    g.fillColor = C(255, 236, 196, 6);
    for (let x = 200; x < W - 240; x += 640) {
      g.moveTo(this.sx(x), this.sy(70));
      g.lineTo(this.sx(x + 120), this.sy(70));
      g.lineTo(this.sx(x + 210), this.sy(L.h - 40));
      g.lineTo(this.sx(x + 90), this.sy(L.h - 40));
      g.close();
    }
    g.fill();

    // 墙脚警示条：黄黑相间，贴在墙根
    for (let x = 0; x < W; x += 64) {
      g.fillColor = ((x / 64) % 2 === 0) ? C(239, 198, 100, 46) : C(0, 0, 0, 46);
      g.rect(this.sx(x), this.sy(44), 64, 8);
      g.fill();
    }

    // 墙面钢板分缝：让墙读成"一块块拼起来的墙"，不是一条色带
    g.strokeColor = C(0, 0, 0, 55);
    g.lineWidth = 2;
    for (let x = 0; x < W; x += 120) {
      g.moveTo(this.sx(x), this.sy(38));
      g.lineTo(this.sx(x), this.sy(8));
    }
    g.stroke();

    // 高窗：深色内嵌 + 底部进光亮边 + 竖中梃，向下投一块地面光池
    for (let x = 260; x < W - 260; x += 720) {
      g.fillColor = C(26, 31, 38);
      g.roundRect(this.sx(x), this.sy(36), 132, 26, 4);
      g.fill();
      g.fillColor = C(255, 236, 196, 64);
      g.rect(this.sx(x + 4), this.sy(13), 124, 3);
      g.fill();
      g.fillColor = C(40, 47, 56);
      g.rect(this.sx(x + 64), this.sy(36), 4, 24);
      g.fill();
      // 地面光池
      g.fillColor = C(255, 236, 196, 9);
      g.ellipse(this.sx(x + 66), this.sy(120), 120, 40);
      g.fill();
    }
    // ---- 场地规划：压板作业区黄色标线（地面标线，不挡路）
    const pl3 = this.w.L.plate;
    const mx0 = pl3.x - 24, mx1 = pl3.x + pl3.w + 24;
    const my0 = pl3.y + pl3.h + 24, my1 = pl3.y - 24;
    g.strokeColor = C(239, 198, 100, 64);
    g.lineWidth = 3;
    g.moveTo(this.sx(mx0), this.sy(my0));
    g.lineTo(this.sx(mx1), this.sy(my0));
    g.lineTo(this.sx(mx1), this.sy(my1));
    g.lineTo(this.sx(mx0), this.sy(my1));
    g.close();
    g.stroke();
    g.fillColor = C(239, 198, 100, 120);
    const cw = 14;
    g.rect(this.sx(mx0), this.sy(my0), cw, 4); g.rect(this.sx(mx0), this.sy(my0), 4, cw);
    g.rect(this.sx(mx1) - cw, this.sy(my0), cw, 4); g.rect(this.sx(mx1) - 4, this.sy(my0), 4, cw);
    g.rect(this.sx(mx0), this.sy(my1) - 4, cw, 4); g.rect(this.sx(mx0), this.sy(my1) - cw, 4, cw);
    g.rect(this.sx(mx1) - cw, this.sy(my1) - 4, cw, 4); g.rect(this.sx(mx1) - 4, this.sy(my1) - cw, 4, cw);
    g.fill();

    // ---- 进料传送带：2.5D 带面（后暗前亮 + 侧面厚度 + 两侧护栏 + 端部滚筒）
    const belY = pl3.y + pl3.h * 0.55;
    const belH = 56;
    const belX1 = pl3.x - 30;
    const belX0 = 64;
    const belB = belY - belH / 2, belT = belY + belH / 2, belW = belX1 - belX0;
    // 地面硬投影
    g.fillColor = C(0, 0, 0, 62);
    g.rect(this.sx(belX0 - 8), this.sy(belT + 8), belW + 16, belH + 18);
    g.fill();
    // 侧壁/带面/护栏/滚筒：贴图就绪时整段交给 gState 的 overlay 画（要压在贴图之上）
    if (!this.texReady) {
      // 侧壁厚度：让带子是一台架起来的设备（厚度在近侧）
      g.fillColor = C(36, 42, 50);
      g.rect(this.sx(belX0), this.sy(belT + 12), belW, 16);
      g.fill();
      // 带面平涂（参考风格：暗橡胶）
      g.fillColor = C(44, 50, 58);
      g.rect(this.sx(belX0), this.sy(belT), belW, belH);
      g.fill();
      g.fillColor = C(56, 64, 74);
      g.rect(this.sx(belX0), this.sy(belT), belW, belH / 2);
      g.fill();
      // 带面横纹
      g.fillColor = C(255, 255, 255, 12);
      for (let bx = belX0 + 12; bx < belX1 - 12; bx += 26) g.rect(this.sx(bx), this.sy(belT - 5), 4, belH - 10);
      g.fill();
      // 流向箭头
      g.fillColor = C(239, 198, 100, 190);
      for (let bx = belX0 + 26; bx < belX1 - 34; bx += 118) {
        g.moveTo(this.sx(bx), this.sy(belY - 10));
        g.lineTo(this.sx(bx + 24), this.sy(belY + 2));
        g.lineTo(this.sx(bx), this.sy(belY + 14));
        g.close();
      }
      g.fill();
      // 两侧护栏：远端细亮线，近端厚一点
      g.fillColor = C(70, 80, 92);
      g.rect(this.sx(belX0), this.sy(belT + 5), belW, 4);
      g.fill();
      g.fillColor = C(58, 66, 76);
      g.rect(this.sx(belX0), this.sy(belB + 6), belW, 4);
      g.fill();
      g.fillColor = C(28, 33, 40);
      g.rect(this.sx(belX0), this.sy(belB - 2), belW, 5);
      g.fill();
      // 两端滚筒：外箍 + 内芯 + 顶边反光
      g.fillColor = C(64, 74, 86);
      g.ellipse(this.sx(belX0 + 4), this.sy(belY), 12, belH / 2 + 6);
      g.ellipse(this.sx(belX1 - 4), this.sy(belY), 12, belH / 2 + 6);
      g.fill();
      g.fillColor = C(30, 36, 44);
      g.ellipse(this.sx(belX0 + 4), this.sy(belY), 5, belH / 2 - 7);
      g.ellipse(this.sx(belX1 - 4), this.sy(belY), 5, belH / 2 - 7);
      g.fill();
      g.fillColor = C(90, 102, 116, 120);
      g.ellipse(this.sx(belX0 + 4), this.sy(belY + 2), 11, 3);
      g.ellipse(this.sx(belX1 - 4), this.sy(belY + 2), 11, 3);
      g.fill();
    }

    // ---- 闸门门框：两侧立柱 + 上横梁 + 金色安全条
    const bar3 = this.w.L.gate;
    g.fillColor = C(38, 45, 54);
    g.rect(this.sx(bar3.x - 22), this.sy(this.w.L.h), 22, this.w.L.h);
    g.rect(this.sx(bar3.x + bar3.w), this.sy(this.w.L.h), 22, this.w.L.h);
    g.fill();
    g.fillColor = C(102, 114, 128);
    g.rect(this.sx(bar3.x - 22), this.sy(this.w.L.h), 5, this.w.L.h);
    g.rect(this.sx(bar3.x + bar3.w + 17), this.sy(this.w.L.h), 5, this.w.L.h);
    g.fill();
    g.fillColor = C(52, 60, 70);
    g.rect(this.sx(bar3.x - 26), this.sy(104), bar3.w + 52, 34);
    g.fill();
    g.fillColor = C(239, 198, 100, 90);
    g.rect(this.sx(bar3.x - 20), this.sy(72), bar3.w + 40, 6);
    g.fill();

    // ---- 嵌墙设备：压缩机组（一台大件，压住画面尺度）
    for (let mx = 1050; mx < this.w.L.w - 420; mx += 900) {
      // 落地投影
      g.fillColor = C(0, 0, 0, 88);
      g.ellipse(this.sx(mx + 100), this.sy(206), 116, 22);
      g.fill();
      g.fillColor = C(0, 0, 0, 40);
      g.ellipse(this.sx(mx + 100), this.sy(226), 130, 18);
      g.fill();
      // 底座
      g.fillColor = C(34, 40, 47);
      g.roundRect(this.sx(mx + 6), this.sy(206), 188, 16, 5);
      g.fill();
      // 机体
      g.fillColor = C(50, 58, 68);
      g.roundRect(this.sx(mx), this.sy(196), 200, 150, 9);
      g.fill();
      // 顶板：比机体宽 6px 的悬挑顶面 + 前唇，读作立着的柜体
      g.fillColor = C(78, 89, 102);
      g.roundRect(this.sx(mx - 6), this.sy(78), 212, 32, 9);
      g.fill();
      g.fillColor = C(100, 113, 127, 140);
      g.roundRect(this.sx(mx - 2), this.sy(80), 204, 4, 2);
      g.fill();
      g.fillColor = C(48, 56, 66);
      g.roundRect(this.sx(mx - 6), this.sy(50), 212, 5, 2.5);
      g.fill();
      // 侧向暗面
      g.fillColor = C(0, 0, 0, 46);
      g.roundRect(this.sx(mx + 168), this.sy(180), 32, 132, 7);
      g.fill();
      // 检修门
      g.fillColor = C(28, 33, 40);
      g.roundRect(this.sx(mx + 18), this.sy(160), 78, 92, 5);
      g.fill();
      g.fillColor = C(62, 72, 84);
      for (let k = 0; k < 4; k++) g.rect(this.sx(mx + 26), this.sy(148 - k * 16), 62, 7);
      g.fill();
      // 仪表：金盘 + 橙灯
      g.fillColor = C(239, 198, 100, 210);
      g.circle(this.sx(mx + 128), this.sy(158), 11);
      g.fill();
      g.fillColor = C(252, 104, 61, 190);
      g.circle(this.sx(mx + 156), this.sy(158), 7);
      g.fill();
      // 通到墙顶的立管
      g.fillColor = C(64, 73, 84);
      g.rect(this.sx(mx + 150), this.sy(120), 14, 78);
      g.fill();
      g.fillColor = C(96, 108, 122);
      g.rect(this.sx(mx + 146), this.sy(66), 22, 10);
      g.fill();
    }

    // ---- 2.5D 靠墙堆料：木箱 / 铁桶 / 托盘废料，纯装饰，不参与碰撞
    const propY = 205;
    const skipProp = (x: number) => Math.abs(x - 508) < 110 || Math.abs(x - 1306) < 110 || (x > 1000 && x < 1260);
    for (let px = 170; px < this.w.L.w - 170; px += 248) {
      const n = this.nz(px * 0.37, 11);
      if (n < 0.4 || skipProp(px)) continue;
      const hx = px + n * 16;
      const kind = Math.floor(this.nz(px * 0.71, 29) * 3);
      // 落地影
      g.fillColor = C(0, 0, 0, 62);
      g.ellipse(this.sx(hx + 6), this.sy(propY - 6), 30, 10);
      g.fill();
      if (kind === 0) {
        // 双层木箱：正面压暗，顶面提亮，靠明度差立起来
        this.isoBox(g, hx, propY, 46, 32, 30, C(154, 130, 92), C(92, 74, 48));
        this.isoBox(g, hx - 9, propY + 20, 32, 24, 22, C(166, 141, 100), C(100, 80, 52));
      } else if (kind === 1) {
        // 铁桶：正面圆弧 + 顶盖 + 两道箍
        const bw = 32, bh = 46;
        const x0 = this.sx(hx - bw / 2), yTop = this.sy(propY + 10) - bh;
        g.fillColor = C(84, 96, 110);
        g.roundRect(x0, yTop, bw, bh, 7);
        g.fill();
        g.fillColor = C(0, 0, 0, 56);
        g.roundRect(x0 + bw * 0.62, yTop, bw * 0.38, bh, 6);
        g.fill();
        g.fillColor = C(154, 168, 184);
        g.ellipse(this.sx(hx), yTop, bw / 2, 6);
        g.fill();
        g.fillColor = C(58, 68, 80);
        g.ellipse(this.sx(hx), yTop + 1, bw / 2 - 6, 3.4);
        g.fill();
        g.fillColor = C(239, 198, 100, 190);
        g.rect(x0, yTop + bh * 0.42, bw, 4);
        g.fill();
      } else {
        // 托盘 + 废金属堆
        this.isoBox(g, hx, propY, 56, 26, 11, C(132, 110, 76), C(84, 69, 46));
        g.fillColor = C(96, 108, 122);
        g.ellipse(this.sx(hx - 12), this.sy(propY + 22), 12, 6);
        g.ellipse(this.sx(hx + 4), this.sy(propY + 30), 9, 5);
        g.fill();
        g.fillColor = C(70, 82, 96);
        g.ellipse(this.sx(hx - 12), this.sy(propY + 22), 6, 3);
        g.fill();
      }
    }

    // ---- 顶部天窗投下来的斜光束：两块平行四边形，给地面一点"光从上方打下来"的方向感
    for (let lx = 380; lx < this.w.L.w; lx += 760) {
      g.fillColor = C(255, 238, 200, 9);
      g.moveTo(this.sx(lx), this.sy(96));
      g.lineTo(this.sx(lx + 116), this.sy(96));
      g.lineTo(this.sx(lx + 216), this.sy(360));
      g.lineTo(this.sx(lx + 60), this.sy(360));
      g.close();
      g.fill();
      g.fillColor = C(255, 238, 200, 7);
      g.moveTo(this.sx(lx + 20), this.sy(96));
      g.lineTo(this.sx(lx + 84), this.sy(96));
      g.lineTo(this.sx(lx + 156), this.sy(300));
      g.lineTo(this.sx(lx + 74), this.sy(300));
      g.close();
      g.fill();
    }

  }
  private drawDecorDyn(g: Graphics) {
    const L = this.w.L;
    const t = this.time;
    // 白汽：每个格栅三个粒子，向上飘散淡出
    for (let x = 300; x < L.w - 160; x += 520) {
      for (let k = 0; k < 3; k++) {
        const p = ((t * 0.42 + k * 0.33 + x * 0.001) % 1);
        const wy = 26 - p * 62;
        g.fillColor = C(230, 238, 246, Math.round((1 - p) * 46));
        g.circle(this.sx(x + 26 + Math.sin(p * 6 + k) * 10), this.sy(wy), 3 + p * 7);
        g.fill();
      }
    }
    // 闸门侧警示灯：呼吸
    const bar = L.gate;
    const k2 = 0.5 + 0.5 * Math.sin(t * 3.2);
    g.fillColor = C(252, 104, 61, Math.round(60 + 120 * k2));
    g.circle(this.sx(bar.x - 14), this.sy(60), 5 + k2 * 2.4);
    g.fill();
  }

  /** 换关后重建静态层（地面/网格/柱子都是按关卡画的） */
  rebuildStatic() {
    this.stateSig = '';
    this.drawStaticOnce();
  }

  /** 传送带压在贴图之上的结构件：侧壁厚度、流向箭头、护栏、端部滚筒 */
  private drawBeltOverlay(g: Graphics) {
    const pl4 = this.w.L.plate;
    const belY = pl4.y + pl4.h * 0.55;
    const belH = 56;
    const belX1 = pl4.x - 30;
    const belX0 = 64;
    const belB = belY - belH / 2, belT = belY + belH / 2, belW = belX1 - belX0;
    // 侧壁厚度（近侧，落在带面下沿）
    g.fillColor = C(48, 56, 67);
    g.rect(this.sx(belX0), this.sy(belB), belW, 14);
    g.fill();
    g.fillColor = C(28, 34, 42);
    g.rect(this.sx(belX0), this.sy(belB - 4), belW, 4);
    g.fill();
    // 流向箭头
    g.fillColor = C(239, 198, 100, 190);
    for (let bx = belX0 + 26; bx < belX1 - 34; bx += 118) {
      g.moveTo(this.sx(bx), this.sy(belY - 10));
      g.lineTo(this.sx(bx + 24), this.sy(belY + 2));
      g.lineTo(this.sx(bx), this.sy(belY + 14));
      g.close();
    }
    g.fill();
    // 两侧护栏
    g.fillColor = C(138, 152, 168);
    g.rect(this.sx(belX0), this.sy(belT + 5), belW, 3);
    g.fill();
    g.fillColor = C(112, 124, 140);
    g.rect(this.sx(belX0), this.sy(belB + 22), belW, 4);
    g.fill();
    // 端部滚筒
    g.fillColor = C(112, 125, 141);
    g.ellipse(this.sx(belX0 + 4), this.sy(belY), 12, belH / 2 + 6);
    g.ellipse(this.sx(belX1 - 4), this.sy(belY), 12, belH / 2 + 6);
    g.fill();
    g.fillColor = C(44, 51, 62);
    g.ellipse(this.sx(belX0 + 4), this.sy(belY), 5, belH / 2 - 7);
    g.ellipse(this.sx(belX1 - 4), this.sy(belY), 5, belH / 2 - 7);
    g.fill();
    g.fillColor = C(150, 164, 180, 150);
    g.ellipse(this.sx(belX0 + 4), this.sy(belY + 2), 11, 3);
    g.ellipse(this.sx(belX1 - 4), this.sy(belY + 2), 11, 3);
    g.fill();
  }

  /** 台面叠加层：贴图在上，压槽/加强筋/描边/螺栓必须再盖回来 */
  private drawPlateTop() {
    const g = this.gTop;
    g.clear();
    if (!this.texReady) return;
    const w = this.w;
    const pl = w.L.plate;
    const PT = pl.y + pl.h, PB = pl.y;
    // 压槽、加强筋、四角护板都烘在贴图里，这里只补：状态绿罩、上沿受光、荧光描边、螺栓
    // 已压住：整面叠绿，状态一眼可读
    if (w.plateOn) {
      g.fillColor = C(86, 132, 80, 88);
      g.roundRect(this.sx(pl.x), this.sy(PT), pl.w, pl.h, 14);
      g.fill();
    }
    // 上沿受光：强化"台面比地面高"
    g.fillColor = w.plateOn ? C(160, 210, 140, 80) : C(200, 214, 230, 60);
    g.roundRect(this.sx(pl.x + 6), this.sy(PT - 3), pl.w - 12, 5, 2);
    g.fill();
    // 荧光描边 + 四角螺栓
    g.strokeColor = w.plateOn ? SK.green : C(150, 168, 186);
    g.lineWidth = 3;
    g.roundRect(this.sx(pl.x), this.sy(PT), pl.w, pl.h, 14);
    g.stroke();
    g.fillColor = C(170, 185, 202);
    for (const [bx, by] of [[pl.x + 11, PT - 11], [pl.x + pl.w - 11, PT - 11], [pl.x + 11, PB + 14], [pl.x + pl.w - 11, PB + 14]]) {
      g.circle(this.sx(bx), this.sy(by), 4);
    }
    g.fill();
  }

  // ------------------------------------------------------------ 二、状态层（签名变了才画）
  private drawState() {
    const w = this.w;
    const sig = w.gateHp + '|' + (w.plateOn ? 1 : 0) + '|' + (w.level.lock ? 1 : 0) + '|' + (this.texReady ? 1 : 0);
    if (sig === this.stateSig) return;
    this.stateSig = sig;

    const g = this.gState;
    g.clear();
    if (this.texReady) this.drawBeltOverlay(g);

    // 压板（参考图"分拣中心"式）：暗色圆角面板 + 四个进料槽 + 荧光描边，纯俯视
    const pl = this.w.L.plate;
    const PT = pl.y + pl.h;
    // 外发光：两层低透明圆角（平涂风格里唯一允许的软过渡）
    g.fillColor = w.plateOn ? C(121, 225, 74, 14) : C(255, 255, 255, 8);
    g.roundRect(this.sx(pl.x - 18), this.sy(PT + 18), pl.w + 36, pl.h + 36, 24);
    g.fill();
    g.fillColor = w.plateOn ? C(121, 225, 74, 16) : C(255, 255, 255, 10);
    g.roundRect(this.sx(pl.x - 9), this.sy(PT + 9), pl.w + 18, pl.h + 18, 20);
    g.fill();
    // 硬投影
    g.fillColor = C(0, 0, 0, 70);
    g.roundRect(this.sx(pl.x - 4), this.sy(PT + 10), pl.w + 8, pl.h + 16, 18);
    g.fill();
    // 面板主体
    g.fillColor = w.plateOn ? C(38, 52, 40) : C(30, 34, 40);
    g.roundRect(this.sx(pl.x), this.sy(PT), pl.w, pl.h, 16);
    g.fill();
    g.strokeColor = w.plateOn ? SK.green : C(84, 94, 106);
    g.lineWidth = 3;
    g.roundRect(this.sx(pl.x), this.sy(PT), pl.w, pl.h, 16);
    g.stroke();
    // 顶部一排四个进料槽（世界 y 向下：屏幕顶部 = pl.y 一侧）
    const sw = (pl.w - 5 * 12) / 4;
    g.fillColor = w.plateOn ? C(56, 76, 58) : C(48, 54, 62);
    for (let i = 0; i < 4; i++) g.roundRect(this.sx(pl.x + 12 + i * (sw + 12)), this.sy(pl.y + 48), sw, 34, 8);
    g.fill();
    // 下方大内凹区
    g.fillColor = w.plateOn ? C(30, 42, 32) : C(24, 28, 33);
    g.roundRect(this.sx(pl.x + 12), this.sy(PT - 12), pl.w - 24, pl.h - 70, 10);
    g.fill();

    // 闸门：钢门按层留缺口，破掉的层露出暗洞
    const bar = this.w.L.gate;
    const closed = w.gateClosed();
    const top = this.w.L.h - 40, bot = 40;
    const segH = (this.w.L.h - 80) / this.w.L.gate.hp;
    const layerOf = (y: number) => Math.min(this.w.L.gate.hp - 1, Math.floor((y - 40) / segH));
    if (closed) {
      g.fillColor = SK.steel;
      for (let y = bot; y < top; y += 40) if (layerOf(y) < w.gateHp) g.rect(this.sx(bar.x), this.sy(y + 40), bar.w, 40);
      g.fill();
      g.fillColor = C(0, 0, 0, 85);
      for (let y = bot; y < top; y += 40) if (layerOf(y) >= w.gateHp) g.rect(this.sx(bar.x), this.sy(y + 40), bar.w, 40);
      g.fill();
      g.strokeColor = SK.steelLight;
      g.lineWidth = 2;
      for (let y = bot; y < top; y += 40) {
        if (layerOf(y) >= w.gateHp) continue;
        g.moveTo(this.sx(bar.x + 4), this.sy(y + 38));
        g.lineTo(this.sx(bar.x + bar.w - 4), this.sy(y + 38));
      }
      g.stroke();
    } else {
      g.fillColor = C(239, 198, 100, 28);
      for (let y = bot; y < top; y += 46) g.rect(this.sx(bar.x), this.sy(y + 34), bar.w, 34);
      g.fill();
    }

    // 大厅落门：金色警示片
    if (w.level.lock) {
      g.fillColor = C(239, 198, 100, 210);
      for (let y = 30; y < this.w.L.h - 30; y += 34) g.rect(this.sx(this.w.L.hall.doorX), this.sy(y + 26), this.w.L.hall.doorW, 26);
      g.fill();
    }
  }

  // ------------------------------------------------------------ 三、动态层（每帧）
  private drawDynamic() {
    const w = this.w;
    const g = this.gDyn;
    g.clear();
    this.drawDecorDyn(g);
    this.syncItemSprites();
    this.syncSceneTex();

    // 分区大区标：参考图那种大号半透明字，压在场景中部
    const snames = this.w.L.sectorNames;
    if (snames) {
      for (let i = 0; i < snames.length && i < this.w.L.sectors.length; i++) {
        const s = this.w.L.sectors[i];
        this.label(this.lx(s.x + s.w / 2), this.ly(this.w.L.h * 0.46), snames[i], 46, C(255, 255, 255, 26));
      }
    }
    // Boss 区右缘竖排字
    const vtxt = 'Boss区';
    for (let i = 0; i < vtxt.length; i++) {
      this.label(this.lx(this.w.L.w - 46), this.ly(220 + i * 62), vtxt[i], 30, C(255, 120, 100, 120));
    }

    const pl = this.w.L.plate;
    this.label(this.lx(pl.x + pl.w / 2), this.ly(pl.y - 26),
      w.plateOn ? '压板 · 已压住' : '压板 · 需压砖', 14, w.plateOn ? C(190, 240, 200) : C(150, 165, 175));
    const bar = this.w.L.gate;
    const closed = w.gateClosed();
    this.label(this.lx(bar.x + bar.w / 2), this.ly(this.w.L.h - 70),
      closed ? '闸门 ' + w.gateHp + '/' + this.w.L.gate.hp : '闸门 · 开', 14, closed ? C(255, 190, 130) : C(123, 224, 74, 220));
    if (w.level.lock) this.label(this.lx(this.w.L.hall.doorX + this.w.L.hall.doorW / 2), this.ly(64), '已封锁', 14, C(255, 150, 120));

    const mins = w.minions;

    // ---- 硬投影：全部砖/料/小怪一次填充
    g.fillColor = SK.shadow;
    for (const br of w.bricks) g.roundRect(this.sx(br.x) - br.r + 5, this.sy(br.y) - br.r * 0.72 - 8, br.r * 2, br.r * 1.44, 7);
    for (const m of mins) g.ellipse(this.sx(m.x) + 3, this.sy(m.y) - m.r * 0.6, m.r * 0.98, m.r * 0.55);
    g.fill();
    // 散料的接触阴影烘进贴图里，Graphics 不再重复画

    // 底厚：砖/料往下压 4px 的暗面，制造"有厚度"的错觉
    g.fillColor = C(0, 0, 0, 92);
    for (const br of this.artBricks) g.roundRect(this.sx(br.x) - br.r, this.sy(br.y) - br.r * 0.72 + 4, br.r * 2, br.r * 1.44, 7);
    for (const it of this.artItems) {
      const x = this.sx(it.x), y = this.sy(it.y) + 4, r = it.r;
      if (it.mat === 'metal') g.roundRect(x - r, y - r, r * 2, r * 2, 4);
      else if (it.mat === 'plastic') g.circle(x, y, r);
      else if (it.mat === 'paper') g.roundRect(x - r, y - r * 0.62, r * 2, r * 1.24, 3);
      else { g.moveTo(x, y + r); g.lineTo(x + r, y - r * 0.78); g.lineTo(x - r, y - r * 0.78); g.close(); }
    }
    g.fill();

    // ---- 砖：平涂圆角块 + 底沿厚度线
    if (this.artBricks.length) {
      for (const mat of MATS) {
        let any = false;
        for (const br of this.artBricks) {
          if (br.mat !== mat) continue;
          any = true;
          g.roundRect(this.sx(br.x) - br.r, this.sy(br.y) - br.r * 0.72, br.r * 2, br.r * 1.44, 7);
        }
        if (any) { g.fillColor = MAT_C[mat]; g.fill(); }
      }
      g.strokeColor = C(0, 0, 0, 55);
      g.lineWidth = 3;
      for (const br of this.artBricks) {
        const x = this.sx(br.x), y = this.sy(br.y);
        g.moveTo(x - br.r + 5, y + br.r * 0.6);
        g.lineTo(x + br.r - 5, y + br.r * 0.6);
      }
      g.stroke();

      // 压好砖的压纹：顶面亮带 + 三道竖向压痕，和散料区分开
      g.fillColor = C(255, 255, 255, 30);
      for (const br of this.artBricks) g.roundRect(this.sx(br.x) - br.r + 4, this.sy(br.y) - br.r * 0.72 + 4, br.r * 2 - 8, br.r * 0.46, 4);
      g.fill();
      g.fillColor = C(0, 0, 0, 34);
      for (const br of this.artBricks) {
        const x = this.sx(br.x), y = this.sy(br.y);
        for (const dx of [-0.45, 0, 0.45]) g.rect(x + br.r * dx - 1.2, y - br.r * 0.06, 2.4, br.r * 0.72);
      }
      g.fill();
    }

    // ---- 散料：按材质分开画，每类补"材质特征"，不再是纯色块
    // 1) 金属：钢锭 -> 主体 + 顶面亮带 + 侧面暗带 + 两枚铆钉
    g.fillColor = MAT_C.metal;
    for (const it of this.artItems) if (it.mat === 'metal') g.roundRect(this.sx(it.x) - it.r, this.sy(it.y) - it.r, it.r * 2, it.r * 2, 5);
    g.fill();
    g.fillColor = C(255, 255, 255, 30);
    for (const it of this.artItems) if (it.mat === 'metal') g.roundRect(this.sx(it.x) - it.r + 3, this.sy(it.y) - it.r + 3, it.r * 2 - 6, it.r * 0.62, 4);
    g.fill();
    g.fillColor = C(0, 0, 0, 50);
    for (const it of this.artItems) if (it.mat === 'metal') g.roundRect(this.sx(it.x) - it.r + 3, this.sy(it.y) + it.r * 0.44, it.r * 2 - 6, it.r * 0.44, 3);
    g.fill();
    g.fillColor = C(0, 0, 0, 80);
    for (const it of this.artItems) if (it.mat === 'metal') {
      g.circle(this.sx(it.x) - it.r * 0.52, this.sy(it.y) + it.r * 0.6, it.r * 0.085);
      g.circle(this.sx(it.x) + it.r * 0.52, this.sy(it.y) + it.r * 0.6, it.r * 0.085);
    }
    g.fill();

    // 2) 塑料：瓶盖 -> 主体 + 一圈凹槽 + 中心凸起
    g.fillColor = MAT_C.plastic;
    for (const it of this.artItems) if (it.mat === 'plastic') g.circle(this.sx(it.x), this.sy(it.y), it.r);
    g.fill();
    g.fillColor = C(0, 0, 0, 26);
    for (const it of this.artItems) if (it.mat === 'plastic') g.circle(this.sx(it.x), this.sy(it.y), it.r * 0.64);
    g.fill();
    g.fillColor = C(255, 255, 255, 70);
    for (const it of this.artItems) if (it.mat === 'plastic') {
      const x = this.sx(it.x), y = this.sy(it.y);
      g.rect(x - it.r * 0.3, y - 1.6, it.r * 0.6, 3.2);
      g.rect(x - 1.6, y - it.r * 0.3, 3.2, it.r * 0.6);
    }
    g.fill();
    g.fillColor = C(0, 0, 0, 55);
    for (const it of this.artItems) if (it.mat === 'plastic') {
      const x = this.sx(it.x), y = this.sy(it.y);
      for (const a of [-0.6, 0.6, 2.5, 3.7]) g.circle(x + Math.cos(a) * it.r * 0.86, y - Math.sin(a) * it.r * 0.86, it.r * 0.09);
    }
    g.fill();

    // 3) 纸：传单 -> 主体 + 两道印刷线 + 右下折角
    g.fillColor = MAT_C.paper;
    for (const it of this.artItems) if (it.mat === 'paper') g.roundRect(this.sx(it.x) - it.r, this.sy(it.y) - it.r * 0.62, it.r * 2, it.r * 1.24, 3);
    g.fill();
    g.fillColor = C(0, 0, 0, 42);
    for (const it of this.artItems) if (it.mat === 'paper') {
      const x = this.sx(it.x), y = this.sy(it.y);
      g.rect(x - it.r * 0.62, y - it.r * 0.3, it.r * 1.24, 2.6);
      g.rect(x - it.r * 0.62, y + it.r * 0.06, it.r * 0.86, 2.6);
    }
    g.fill();
    g.fillColor = C(0, 0, 0, 34);
    for (const it of this.artItems) if (it.mat === 'paper') {
      const x = this.sx(it.x), y = this.sy(it.y);
      g.moveTo(x + it.r - it.r * 0.45, y + it.r * 0.62);
      g.lineTo(x + it.r, y + it.r * 0.62);
      g.lineTo(x + it.r, y + it.r * 0.62 - it.r * 0.45);
      g.close();
    }
    g.fill();

    // 4) 玻璃：碎三角 -> 主体 + 内侧亮面 + 一条暗缝
    g.fillColor = MAT_C.glass;
    for (const it of this.artItems) if (it.mat === 'glass') {
      const x = this.sx(it.x), y = this.sy(it.y), r = it.r;
      g.moveTo(x, y + r); g.lineTo(x + r, y - r * 0.78); g.lineTo(x - r, y - r * 0.78); g.close();
    }
    g.fill();
    g.fillColor = C(255, 255, 255, 70);
    for (const it of this.artItems) if (it.mat === 'glass') {
      const x = this.sx(it.x), y = this.sy(it.y), r = it.r * 0.52;
      g.moveTo(x, y + r * 0.9); g.lineTo(x + r, y - r * 0.5); g.lineTo(x - r, y - r * 0.5); g.close();
    }
    g.fill();
    g.fillColor = C(0, 0, 0, 45);
    for (const it of this.artItems) if (it.mat === 'glass') {
      const x = this.sx(it.x), y = this.sy(it.y), r = it.r;
      g.rect(x - 1, y - r * 0.5, 2, r * 1.1);
    }
    g.fill();

    // ---- 小怪：2.5D 清扫小车（侧面 + 顶面 + 凹槽 + 橙眼），和道具同一套扁平原画
    if (mins.length) {
      // 车体侧面
      for (const hv of [false, true]) {
        g.fillColor = hv ? C(255, 240, 240) : C(44, 52, 62);
        for (const m of mins) {
          if ((m.hurt > 0) !== hv) continue;
          const x = this.sx(m.x), y = this.sy(m.y);
          g.roundRect(x - m.r, y - m.r * 0.22, m.r * 2, m.r * 1.52, 8);
        }
        g.fill();
      }
      // 顶面
      g.fillColor = C(84, 97, 112);
      for (const m of mins) {
        const x = this.sx(m.x), y = this.sy(m.y);
        g.roundRect(x - m.r, y - m.r * 0.52, m.r * 2, m.r * 1.32, 8);
      }
      g.fill();
      // 顶面凹槽
      g.fillColor = C(38, 45, 54, 170);
      for (const m of mins) {
        const x = this.sx(m.x), y = this.sy(m.y);
        g.roundRect(x - m.r * 0.62, y - m.r * 0.34, m.r * 1.24, m.r * 0.9, 6);
      }
      g.fill();
      // 橙色感应眼（朝向前）
      g.fillColor = SK.orange;
      for (const m of mins) g.circle(this.sx(m.x) + Math.cos(m.face) * 8, this.sy(m.y) - Math.sin(m.face) * 8, 5);
      g.fill();
    }

    // ---- 飞行砖
    if (w.flying.length) {
      for (const mat of MATS) {
        let any = false;
        for (const f of w.flying) {
          if (f.mat !== mat) continue;
          any = true;
          const x = this.sx(f.x), y = this.sy(f.y);
          g.roundRect(x - f.r, y - f.r * 0.7, f.r * 2, f.r * 1.4, 6);
        }
        if (any) { g.fillColor = MAT_C[mat]; g.fill(); }
      }
      // 尾迹：速度反方向两颗淡点
      g.fillColor = C(255, 255, 255, 55);
      for (const f of w.flying) {
        const x = this.sx(f.x), y = this.sy(f.y);
        g.circle(x - f.vx * 0.05, y + f.vy * 0.05, f.r * 0.5);
        g.circle(x - f.vx * 0.1, y + f.vy * 0.1, f.r * 0.26);
      }
      g.fill();

      g.strokeColor = C(255, 255, 255, 120);
      g.lineWidth = 2;
      for (const f of w.flying) {
        const x = this.sx(f.x), y = this.sy(f.y);
        g.roundRect(x - f.r, y - f.r * 0.7, f.r * 2, f.r * 1.4, 6);
      }
      g.stroke();
    }

    // Boss 战警戒圈：玩家周围红橙径向（参考图3）
    if (w.level.lock && w.boss.hp > 0) {
      const px = this.sx(w.player.x), py = this.sy(w.player.y);
      g.fillColor = C(252, 104, 61, 10);
      g.circle(px, py, 150);
      g.fill();
      g.fillColor = C(252, 104, 61, 12);
      g.circle(px, py, 104);
      g.fill();
      g.strokeColor = C(252, 104, 61, 60);
      g.lineWidth = 2;
      g.circle(px, py, 78);
      g.stroke();
    }
    this.drawPlayer(w.player);
    this.drawBoss(w.boss);
    // Boss 头顶状态金字（参考图3「装甲未破」）
    if (w.boss.hp > 0) {
      const tag = w.boss.phase === 1 ? '装甲未破' : (w.boss.mode === 'stun' ? '进料口敞开' : '张嘴喂食');
      const tc = w.boss.phase === 1 ? C(239, 198, 100, 230)
        : (w.boss.mode === 'stun' ? C(123, 224, 74, 230) : C(252, 150, 90, 220));
      this.label(this.lx(w.boss.x), this.ly(w.boss.y - w.boss.r - 34), tag, 20, tc);
    }
    this.drawAbsorbs();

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

    // 参考风格：纯俯视黑色圆盘（青核心 + 方向楔），无厚度
    const pr = p.r;
    const K = 1, H = 0;
    const flashing = p.invuln > 0 && Math.floor(this.time * 20) % 2 === 0;
    const fx = Math.cos(p.facing), fy = -Math.sin(p.facing);
    const qx = -Math.sin(p.facing), qy = -Math.cos(p.facing);

    // 吞噬范围：细白圈，磁吸时亮青
    const sr = CFG.player.swallowR * (p.magnetT > 0 ? CFG.skills.magnet.swallowMul : 1);
    g.strokeColor = p.magnetT > 0 ? C(127, 216, 196, 150) : C(255, 255, 255, 26);
    g.lineWidth = 2;
    g.circle(x, y, sr);
    g.stroke();

    // 硬投影：右下偏移
    g.fillColor = C(0, 0, 0, 84);
    g.ellipse(x + 5, y - 7, pr * 1.04, pr * 0.82);
    g.fill();

    // 侧舱：垂直朝向的两枚深色小圆
    g.fillColor = flashing ? C(230, 230, 230) : C(24, 28, 34);
    for (let si = -1; si <= 1; si += 2) g.circle(x + qx * si * pr * 0.92, y + qy * si * pr * 0.92, pr * 0.30);
    g.fill();

    // 本体：近黑圆盘 + 暗描边
    g.fillColor = flashing ? C(245, 245, 245) : C(34, 39, 46);
    g.circle(x, y, pr);
    g.fill();
    g.strokeColor = C(16, 19, 24);
    g.lineWidth = 3;
    g.circle(x, y, pr);
    g.stroke();
    // 左上受光内盘
    g.fillColor = flashing ? C(255, 255, 255) : C(48, 54, 62);
    g.circle(x - pr * 0.10, y + pr * 0.10, pr * 0.80);
    g.fill();

    // 前缘青色弧光：朝向指示
    const fa = -p.facing;
    g.strokeColor = SK.cyan;
    g.lineWidth = 4;
    g.arc(x, y, pr * 0.86, fa - 0.55, fa + 0.55, true);
    g.stroke();

    // 青色核心
    g.fillColor = SK.cyan;
    g.circle(x + fx * pr * 0.28, y + fy * pr * 0.28, pr * 0.16);
    g.fill();

    // 方向楔：浅灰三角，尖端伸出盘外
    g.fillColor = flashing ? C(255, 255, 255) : C(206, 214, 222);
    g.moveTo(x + fx * pr * 1.62, y + fy * pr * 1.62);
    g.lineTo(x + fx * pr * 0.80 + qx * pr * 0.44, y + fy * pr * 0.80 + qy * pr * 0.44);
    g.lineTo(x + fx * pr * 0.80 - qx * pr * 0.44, y + fy * pr * 0.80 - qy * pr * 0.44);
    g.close();
    g.fill();

          // 胃袋进度环：绕柱体腰部的椭环
          var need = CFG.player.pressNeed;
          var rr = pr + 3.5;
          var rc = y + H * 0.5;
          g.fillColor = C(0, 0, 0, 78);
          for (var bi = 0; bi < 72; bi++) {
            var ba = (bi / 72) * Math.PI * 2;
            g.circle(x + Math.cos(ba) * rr, rc + Math.sin(ba) * rr * K, 1.2);
          }
          g.fill();
          var fillK = 0;
          for (var fi = 0; fi < MATS.length; fi++) {
            fillK += Math.min(1, p.belly[MATS[fi]] / need);
          }
          fillK /= MATS.length;
          if (fillK > 0.001) {
            g.fillColor = fillK >= 0.999 ? C(255, 214, 120, 245) : C(239, 198, 100, 200);
            var start = -Math.PI / 2;
            var span = Math.PI * 2 * fillK;
            var n = Math.max(3, Math.round(span / 0.034));
            for (var j = 0; j <= n; j++) {
              var pa = start - (span * j) / n;
              g.circle(x + Math.cos(pa) * rr, rc + Math.sin(pa) * rr * K, 2.0);
            }
            g.fill();
          }

          // 护盾
    if (p.guardT > 0) {
      g.strokeColor = C(127, 216, 196, 230);
      g.lineWidth = 3;
      g.ellipse(x, y + H * 0.5, p.r + 16, (p.r + 16) * K);
      g.stroke();
    }
    // 压实进度
    if (p.press.mat) {
      const k = Math.min(1, p.press.t / CFG.player.pressTime);
      g.fillColor = C(0, 0, 0, 170);
      g.roundRect(x - 26, y + H + p.r * K + 14, 52, 8, 4);
      g.fill();
      g.fillColor = MAT_C[p.press.mat];
      g.roundRect(x - 26, y + H + p.r * K + 14, 52 * k, 8, 4);
      g.fill();
      this.label(this.lx(p.x), this.ly(p.y) - p.r * K - H - 22, MAT_NAME[p.press.mat] + '砖 压实中', 13, MAT_C[p.press.mat]);
    }
  }

  private drawBoss(b: Boss) {
    if (b.hp <= 0) return;
    const g = this.gDyn;
    const x = this.sx(b.x), y = this.sy(b.y);
    const r = b.r;
    const hurt = b.hurt > 0;
    const stunned = b.mode === 'stun';

    // 光晕：三层同色叠加，模拟径向（平涂风格里唯一允许的软过渡）
    if (!stunned) {
      g.fillColor = C(252, 104, 61, 12);
      g.circle(x, y, r * 2.3);
      g.fill();
      g.fillColor = C(252, 104, 61, 14);
      g.circle(x, y, r * 1.65);
      g.fill();
    }

    // 硬投影
    g.fillColor = C(0, 0, 0, 84);
    g.ellipse(x + 8, y - r * 0.9, r * 1.04, r * 0.3);
    g.fill();

    // 机身 + 顶盖
    g.fillColor = hurt ? C(255, 240, 240) : (stunned ? C(96, 104, 96) : C(64, 75, 88));
    g.roundRect(x - r, y - r * 0.92, r * 2, r * 1.86, 22);
    g.fill();
    if (!hurt) {
      g.fillColor = stunned ? C(112, 120, 110) : C(92, 106, 122);
      g.roundRect(x - r, y - r * 0.92, r * 2, r * 0.3, 20);
      g.fill();
    }

    // 三道压缩板
    g.fillColor = stunned ? C(104, 112, 102) : C(84, 97, 112);
    for (let i = 0; i < 3; i++) g.roundRect(x - r * 0.86, y - r * 0.56 + i * r * 0.34, r * 1.72, r * 0.23, 9);
    g.fill();
    g.fillColor = C(104, 118, 134, 150);
    for (let i = 0; i < 3; i++) g.roundRect(x - r * 0.86, y - r * 0.56 + i * r * 0.34 + r * 0.03, r * 1.72, r * 0.05, 3);
    g.fill();

    // 底部危险条
    g.fillColor = SK.gold;
    for (let i = 0; i < 7; i++) {
      const sx0 = x - r * 0.78 + i * (r * 1.56 / 7);
      g.moveTo(sx0, y + r * 0.84);
      g.lineTo(sx0 + r * 0.1, y + r * 0.84);
      g.lineTo(sx0 + r * 0.02, y + r * 0.97);
      g.lineTo(sx0 - r * 0.08, y + r * 0.97);
      g.close();
    }
    g.fill();

    // 进料口：朝左（玩家来的方向）
    const open = b.anim;
    const mh = 14 + open * 54;
    g.fillColor = C(14, 17, 21);
    g.roundRect(x - r - 4, y - mh / 2, 26 + open * 22, mh, 7);
    g.fill();
    if (open > 0.3) {
      g.fillColor = SK.orange;
      g.circle(x - r + 8, y, 7);
      g.fill();
    }

    // 状态灯：主灯 + 两侧呼吸小灯
    const pulse = 0.55 + 0.45 * Math.sin(this.time * 3.4);
    const lamp = stunned ? SK.green : SK.orange;
    g.fillColor = C(lamp.r, lamp.g, lamp.b, (160 * pulse) | 0);
    g.circle(x - 30, y - r * 0.78, 5);
    g.circle(x + 30, y - r * 0.78, 5);
    g.fill();
    g.fillColor = lamp;
    g.circle(x, y - r * 0.78, 12);
    g.fill();
    g.fillColor = C(255, 205, 175);
    g.circle(x - 3, y - r * 0.79, 4);
    g.fill();

    // 张嘴时露出内部喉道（两层同心，不用渐变）
    if (open > 0.25) {
      const hx0 = x - r + 10 + open * 12;
      g.fillColor = C(120, 34, 24, 220);
      g.ellipse(hx0, y, 16 + open * 12, 10 + open * 20);
      g.fill();
      g.fillColor = C(196, 62, 40, 230);
      g.ellipse(hx0 + 4, y, 8 + open * 6, 4 + open * 10);
      g.fill();
    }

    // 预警
    if (b.tele) {
      const tx = this.sx(b.tele.x), ty = this.sy(b.tele.y);
      const k = 1 - b.tele.t / CFG.boss.slamTelegraph;
      g.strokeColor = C(252, 104, 61, 220);
      g.lineWidth = 3;
      g.circle(tx, ty, b.tele.r);
      g.stroke();
      g.fillColor = C(252, 104, 61, 55);
      g.circle(tx, ty, b.tele.r * Math.max(0.1, k));
      g.fill();
      this.label(this.lx(b.tele.x), this.ly(b.tele.y) - b.tele.r - 14, '砸地预警', 14, C(255, 150, 120));
    }
    if (b.mode === 'windupCharge') this.label(this.lx(b.x), this.ly(b.y) - r - 26, '蓄力冲撞', 16, SK.gold);
    if (stunned) this.label(this.lx(b.x), this.ly(b.y) - r - 26, '硬直', 16, C(123, 224, 74));
  }

  // ------------------------------------------------------------ HUD
  /** 屏幕边缘压暗（阶梯色带模拟渐变），让视线集中到中间，参考 Overcooked / Cult of the Lamb 的舞台感 */
  private drawVignette(g: Graphics) {
    const x0 = -DW / 2, y0 = -DH / 2;
    for (let i = 0; i < 5; i++) {
      const t = 24 + i * 26;
      g.fillColor = C(0, 0, 0, 20 - i * 3);
      g.rect(x0, y0, DW, t);
      g.rect(x0, y0 + DH - t, DW, t);
      g.rect(x0, y0, t, DH);
      g.rect(x0 + DW - t, y0, t, DH);
      g.fill();
    }
  }

  private drawHud() {
    const g = this.gHud;
    const w = this.w;
    const p = w.player;
    g.clear();

    if (this.titleMode) { this.drawTitle(); return; }
    this.drawVignette(g);

    // ── 左上：状态面板（HP 绿条 + 胃袋青条 + 圆点资源计数），照参考图 ──
    const hx = -DW / 2 + 22, htop = DH / 2 - 20;
    g.fillColor = C(16, 18, 22, 235);
    g.roundRect(hx, htop - 96, 300, 96, 14);
    g.fill();
    // HP
    g.fillColor = C(40, 46, 52);
    g.roundRect(hx + 14, htop - 30, 272, 16, 8);
    g.fill();
    const hk = Math.max(0, p.hp / p.maxHp);
    g.fillColor = hk > 0.5 ? C(123, 224, 74) : hk > 0.25 ? C(255, 197, 61) : C(255, 106, 61);
    g.roundRect(hx + 14, htop - 30, 272 * hk, 16, 8);
    g.fill();
    // 胃袋总量条（参考图的载荷条位置）
    let bellySum = 0;
    for (const k of MATS) bellySum += p.belly[k];
    const bellyMax = MATS.length * CFG.player.pressNeed;
    g.fillColor = C(40, 46, 52);
    g.roundRect(hx + 14, htop - 52, 272, 10, 5);
    g.fill();
    g.fillColor = SK.cyan;
    g.roundRect(hx + 14, htop - 52, 272 * Math.min(1, bellySum / bellyMax), 10, 5);
    g.fill();
    this.label(hx + 14, htop - 74, '胃袋 ' + bellySum + ' / ' + bellyMax + '　HP ' + Math.ceil(p.hp), 13, C(226, 232, 238), 'l');
    // 圆点资源计数：面板下方一排小胶囊
    let bx = hx;
    const cy0 = htop - 96 - 34;
    for (const k of MATS) {
      const n = p.belly[k];
      g.fillColor = C(16, 18, 22, 225);
      g.roundRect(bx, cy0, 62, 26, 13);
      g.fill();
      g.fillColor = MAT_C[k];
      g.circle(bx + 15, cy0 + 13, 6);
      g.fill();
      this.label(bx + 40, cy0 + 13, '' + n, 14, n >= CFG.player.pressNeed ? MAT_C[k] : C(226, 232, 238));
      bx += 68;
    }

    // ── 顶中：任务条（参考图的黄色任务胶囊）──
    const L = w.level;
    const step = Math.min(L.phase, 3);
    const obj = w.objText(step);
    g.fillColor = C(16, 18, 22, 235);
    g.roundRect(-310, htop - 36, 620, 36, 18);
    g.fill();
    this.label(0, htop - 18, '任务：' + obj, 16, C(255, 197, 61));
    const pr = w.objProgress();
    const ok = pr[1] ? Math.min(1, pr[0] / pr[1]) : 0;
    g.fillColor = C(16, 18, 22, 200);
    g.roundRect(-150, htop - 52, 300, 8, 4);
    g.fill();
    g.fillColor = SK.cyan;
    g.roundRect(-150, htop - 52, 300 * ok, 8, 4);
    g.fill();
    this.label(160, htop - 48, pr[0] + '/' + pr[1], 12, C(150, 165, 175), 'l');
    const tip = w.level.lock ? '张嘴喂金属砖 · K 吸回落地砖 · 冲撞躲柱子' : '为它打开大厅门之前，它不会追你';
    this.label(0, htop - 68, tip, 12, C(120, 136, 146));

    // ── 右上：计时 + 得分 + 砖架槽 ──
    g.fillColor = C(16, 18, 22, 235);
    g.roundRect(DW / 2 - 150, htop - 52, 128, 52, 12);
    g.fill();
    const tm = Math.floor(L.time);
    this.label(DW / 2 - 86, htop - 26, Math.floor(tm / 60) + ':' + ('0' + (tm % 60)).slice(-2), 24, C(240, 242, 246));
    const st = w.stats;
    this.label(DW / 2 - 24, htop - 70, '砖 ' + st.bricks + ' · 击杀 ' + st.kills, 12, C(150, 165, 175), 'r');
    for (let i = 0; i < CFG.player.rack; i++) {
      const rx0 = DW / 2 - 150 + i * 66;
      g.fillColor = C(16, 18, 22, 225);
      g.roundRect(rx0, htop - 104, 62, 28, 8);
      g.fill();
      const mat = p.rack[i];
      if (mat) {
        g.fillColor = MAT_C[mat];
        g.circle(rx0 + 14, htop - 90, 6);
        g.fill();
        this.label(rx0 + 40, htop - 90, MAT_NAME[mat], 12, C(226, 232, 238));
      } else {
        this.label(rx0 + 31, htop - 90, '空槽', 12, C(110, 122, 132));
      }
    }

    // 底部：提示
    if (this.toast.t > 0 && this.toast.text) {
      const alpha = Math.min(1, this.toast.t * 2);
      this.label(0, -DH / 2 + 116, this.toast.text, 17, C(236, 242, 246, (255 * alpha) | 0));
    }
    this.label(-DW / 2 + 26, -DH / 2 + 24,
      'WASD 移动　J 吐砖　L 冲刺　K 磁吸　E 护盾　R 重开', 13, C(130, 146, 156), 'l');

    // ── 右下：大圆技能按钮（冲撞大黄圈 / 磁吸青圈 / 护盾绿圈），照参考图 ──
    const bigBtns: Array<[string, string, number, number, number, number, number, Color, boolean]> = [
      ['冲撞', 'L', p.sk.dash, CFG.skills.dash.cd, DW / 2 - 96, -DH / 2 + 120, 56, C(255, 197, 61), p.dashT > 0],
      ['磁吸', 'K', p.sk.magnet, CFG.skills.magnet.cd, DW / 2 - 224, -DH / 2 + 76, 44, SK.cyan, p.magnetT > 0],
      ['护盾', 'E', p.sk.guard, CFG.skills.guard.cd, DW / 2 - 326, -DH / 2 + 56, 36, SK.green, p.guardT > 0],
    ];
    for (const [name, key, cd, , cx, cy, r, col, active] of bigBtns) {
      g.fillColor = C(0, 0, 0, 90);
      g.circle(cx + 3, cy - 6, r);
      g.fill();
      g.fillColor = active ? C(28, 40, 46, 240) : C(14, 16, 20, 238);
      g.circle(cx, cy, r);
      g.fill();
      g.strokeColor = active ? C(230, 250, 255) : col;
      g.lineWidth = 4;
      g.circle(cx, cy, r);
      g.stroke();
      if (cd > 0) {
        g.fillColor = C(8, 10, 14, 150);
        g.circle(cx, cy, r - 2);
        g.fill();
      }
      this.label(cx, cy + 7, name, r > 50 ? 18 : r > 40 ? 15 : 13, cd > 0 ? C(140, 150, 158) : C(240, 240, 238));
      this.label(cx, cy - (r > 50 ? 16 : 13), cd > 0 ? cd.toFixed(1) : key + ' 键', r > 50 ? 12 : 11, cd > 0 ? C(150, 165, 175) : col);
    }

    // ── 底中：四格技能槽（吐砖/冲刺/磁吸/护盾），照参考图 ──
    const hot: Array<[string, string, Color]> = [
      ['吐砖', 'J', SK.gold], ['冲刺', 'L', C(255, 197, 61)], ['磁吸', 'K', SK.cyan], ['护盾', 'E', SK.green],
    ];
    for (let i = 0; i < hot.length; i++) {
      const [name, key, col] = hot[i];
      const cx = -96 + i * 64, cy = -DH / 2 + 40;
      g.fillColor = C(14, 16, 20, 230);
      g.circle(cx, cy, 24);
      g.fill();
      g.strokeColor = col;
      g.lineWidth = 2.5;
      g.circle(cx, cy, 24);
      g.stroke();
      this.label(cx, cy + 6, name, 11, C(236, 238, 240));
      this.label(cx, cy - 10, key, 11, col);
    }

    // 顶中：Boss 血条（锁场后才亮，挂在任务条下方），照参考图
    if (w.level.lock && w.boss.hp > 0) {
      const bw = 520, bx2 = -bw / 2, by2 = DH / 2 - 124;
      g.fillColor = C(16, 18, 22, 238);
      g.roundRect(bx2 - 6, by2 - 6, bw + 12, 30, 15);
      g.fill();
      g.fillColor = C(40, 46, 52);
      g.roundRect(bx2, by2, bw, 18, 9);
      g.fill();
      g.fillColor = C(252, 104, 61);
      g.roundRect(bx2, by2, bw * (w.boss.hp / w.boss.maxHp), 18, 9);
      g.fill();
      this.label(0, by2 + 9, '废料压缩机 · 阶段 ' + w.boss.phase + '　' + Math.ceil(w.boss.hp) + '/' + w.boss.maxHp, 13, C(255, 255, 255));
    }

    // 横幅
    if (w.level.bannerT > 0 && w.level.banner) {
      const a = Math.min(1, w.level.bannerT * 1.6);
      g.fillColor = C(12, 18, 22, (200 * a) | 0);
      g.roundRect(-300, 118, 600, 44, 8);
      g.fill();
      this.label(0, 140, w.level.banner, 20, C(239, 198, 100, (255 * a) | 0));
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
  /** 触屏：左下摇杆 + 右下四键，坐标与 Boot 的命中区一致（只换视觉，不动热区） */
  private drawTouchPad() {
    const g = this.gHud;
    // 摇杆：外圈 + 中心圆钮（参考图样式）
    const jx = -DW / 2 + 110, jy = -DH / 2 + 110;
    g.strokeColor = C(255, 255, 255, 60);
    g.lineWidth = 3;
    g.circle(jx, jy, 62);
    g.stroke();
    g.fillColor = C(255, 255, 255, 26);
    g.circle(jx, jy, 30);
    g.fill();

    const bx = DW / 2 - 100, by = -DH / 2 + 100;
    const btns: Array<[number, number, number, string, Color]> = [
      [bx, by, 62, '吐砖', SK.gold],
      [bx - 150, by, 56, '冲撞', C(255, 197, 61)],
      [bx - 150, by + 130, 48, '磁吸', SK.cyan],
      [bx - 40, by + 150, 48, '护盾', SK.green],
    ];
    for (const [x, y, r, t, col] of btns) {
      g.fillColor = C(0, 0, 0, 80);
      g.circle(x + 2, y - 5, r);
      g.fill();
      g.fillColor = C(14, 16, 20, 232);
      g.circle(x, y, r);
      g.fill();
      g.strokeColor = col;
      g.lineWidth = 4;
      g.circle(x, y, r);
      g.stroke();
      this.label(x, y, t, Math.round(r * 0.42), C(240, 238, 232));
    }
  }

  /** 开始界面 */
  private drawTitle() {
    const g = this.gHud;
    g.fillColor = C(16, 19, 24, 240);
    g.rect(-DW / 2, -DH / 2, DW, DH);
    g.fill();

    this.label(0, 196, '垃圾吞噬者', 54, SK.gold);
    this.label(0, 142, '单人 Demo　3 关：街区（教学）→ 楼宇 → 车辆坟场', 20, C(150, 165, 175));

    const lines = [
      'WASD / 方向键 移动，走过废料就吞进肚子',
      '同材质攒满 3 件自动压实成砖（压实期间移速变慢）',
      'J 吐砖：砖直线飞出去，停下就变成永久地形',
      '把砖吐到压板上 → 闸门开 3 层 → 穿过去进压缩机大厅',
      'L 冲刺撞开　K 磁吸把落地砖吸回肚子　E 护盾反弹',
      'Boss 张嘴时喂金属砖，喂错料它会回血',
    ];
    for (let i = 0; i < lines.length; i++) this.label(0, 74 - i * 30, lines[i], 17, C(226, 220, 206));

    if (Math.sin(this.time * 4) > -0.35) this.label(0, -146, '按 空格 / 点击屏幕 开始', 24, SK.gold);
    this.label(0, -192, 'M 静音　　F1 帧耗时', 13, C(110, 126, 136));
  }
}



