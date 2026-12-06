/**
 * Renderer3D：城市开放大地图的 2.5D 写实场景层。
 * 正交斜相机 + 方向光 + PBR（builtin-standard + ambientCG 贴图）+ 程序化城市体块。
 * 逻辑层仍是 core/v8/World 的 2D(x,y)；这里把 (x,y) 映射到地面 (x*S, 0, y*S)。
 * HUD 仍由 RendererV8(hudOnly) 以 2D Canvas 叠在最上层。
 */
import {
  assetManager, Camera, Color, DirectionalLight, ImageAsset, Layers, Material, MeshRenderer,
  Node, primitives, Texture2D, utils, Vec3, Vec4, Quat, EffectAsset, resources,
} from 'cc';
import { World } from '../core/v8/World';
import { MATS, Mat } from '../core/v8/Types';

const S = 0.01;                 // 1 世界px = 0.01 3D单位
const DW = 1334, DH = 750;

const col = (r: number, g: number, b: number, a = 255) => new Color(r, g, b, a);
const MAT_C: Record<Mat, Color> = {
  metal: col(150, 165, 175),
  plastic: col(252, 104, 61),
  paper: col(239, 198, 100),
  glass: col(98, 217, 207),
};

export class Renderer3D {
  node: Node;
  private cam: Camera;
  private camNode: Node;
  private mats: Record<string, Material> = {};
  private tex: Record<string, Texture2D> = {};
  private playerNd!: Node;
  private bossNd!: Node;
  private gateNd!: Node;
  private plateNd!: Node;
  private itemNds: Node[] = [];
  private brickNds: Node[] = [];
  private minionNds: Node[] = [];
  private time = 0;

  constructor(parent: Node, private w: World) {
    const scene = parent.scene;
    this.node = new Node('World3D');
    this.node.layer = Layers.Enum.DEFAULT;
    scene.addChild(this.node);

    // 2D HUD 相机改为只清深度、优先级更高，叠在 3D 之上
    const cam2d = scene.getComponentInChildren(Camera);
    if (cam2d) {
      cam2d.clearFlags = Camera.ClearFlag.DEPTH_ONLY;
      cam2d.priority = 10;
      cam2d.visibility = Layers.Enum.UI_2D;
    }

    // 3D 正交斜相机
    this.camNode = new Node('Cam3D');
    this.camNode.layer = Layers.Enum.DEFAULT;
    this.node.addChild(this.camNode);
    this.cam = this.camNode.addComponent(Camera);
    this.cam.projection = Camera.ProjectionType.ORTHO;
    this.cam.orthoHeight = 3.2;
    this.cam.near = 0.1;
    this.cam.far = 300;
    this.cam.clearFlags = Camera.ClearFlag.SOLID_COLOR;
    this.cam.clearColor = col(16, 19, 24);
    this.cam.visibility = Layers.Enum.DEFAULT;
    this.cam.priority = 0;
    this.camNode.setRotationFromEuler(-55, 0, 0);

    // 光：主光（暖）+ 补光（冷），主光投影
    const key = new Node('KeyLight');
    key.layer = Layers.Enum.DEFAULT;
    this.node.addChild(key);
    key.setRotationFromEuler(-52, -35, 0);
    const kl = key.addComponent(DirectionalLight);
    kl.color = col(255, 244, 224);
    kl.illuminanceHDR = 90000;
    kl.shadowEnabled = false;
    const fill = new Node('FillLight');
    fill.layer = Layers.Enum.DEFAULT;
    this.node.addChild(fill);
    fill.setRotationFromEuler(-40, 140, 0);
    const fl = fill.addComponent(DirectionalLight);
    fl.color = col(150, 175, 210);
    fl.illuminanceHDR = 26000;
    fl.shadowEnabled = false;
    (globalThis as any).__r3d = this;
  }

  /** 延迟到首帧再建：builtin effect 未打包进 build，改用自带 .effect（resources 加载） */
  private built = false;
  private building = false;
  private litEffect: EffectAsset | null = null;
  private unlitEffect: EffectAsset | null = null;
  private buildAll() {
    if (this.building || this.built) return;
    this.building = true;
    resources.load('effects/gc-lit', EffectAsset, (e1, lit) => {
      resources.load('effects/gc-unlit', EffectAsset, (e2, unl) => {
        if (e1 || e2 || !lit || !unl) {
          (globalThis as any).__err3d = 'effect load fail: ' + (e1 || e2);
          this.building = false;
          return;
        }
        this.litEffect = lit;
        this.unlitEffect = unl;
        try {
          this.buildMats();
          this.loadTex();
          this.buildCity();
          this.playerNd = this.proxy('player', 0.5);
          this.bossNd = this.proxy('boss', 1.6);
          const bmr = this.bossNd.getComponent(MeshRenderer);
          if (bmr) bmr.material = this.mat('boss');
          this.gateNd = this.box('gate', 1, 1, 1, this.mat('gate'));
          this.plateNd = this.box('plate', 1, 0.1, 1, this.mat('plate'));
          for (let i = 0; i < 160; i++) this.itemNds.push(this.proxy('item' + i, 0.22));
          for (let i = 0; i < 40; i++) this.brickNds.push(this.proxy('brick' + i, 0.3));
          for (let i = 0; i < 12; i++) this.minionNds.push(this.proxy('minion' + i, 0.3));
          this.built = true;
        } catch (e: any) {
          (globalThis as any).__err3d = 'buildAll: ' + (e && e.message || e);
          this.building = false;
        }
      });
    });
  }

  // ------------------------------------------------------------ 材质 / 贴图
  private mat(name: string): Material {
    if (this.mats[name]) return this.mats[name];
    const m = new Material();
    m.initialize({ effectAsset: this.litEffect! });
    this.mats[name] = m;
    return m;
  }
  private setP(m: Material, k: string, v: any) { try { m.setProperty(k, v); } catch (e) { /* 属性不存在忽略 */ } }
  private unlit(name: string, r: number, g: number, b: number): Material {
    if (this.mats[name]) return this.mats[name];
    const m = new Material();
    m.initialize({ effectAsset: this.unlitEffect! });
    this.setP(m, 'mainColor', col(r, g, b));
    this.mats[name] = m;
    return m;
  }
  private buildMats() {
    const g = this.mat('ground'); this.setP(g, 'mainColor', col(120, 124, 130)); this.setP(g, 'roughness', 0.95); this.setP(g, 'metallic', 0);
    const road = this.mat('road'); this.setP(road, 'mainColor', col(52, 55, 60)); this.setP(road, 'roughness', 0.9);
    const walk = this.mat('walk'); this.setP(walk, 'mainColor', col(140, 142, 146)); this.setP(walk, 'roughness', 0.9);
    const bld = this.mat('bld'); this.setP(bld, 'mainColor', col(150, 148, 142)); this.setP(bld, 'roughness', 0.8);
    const bld2 = this.mat('bld2'); this.setP(bld2, 'mainColor', col(110, 116, 126)); this.setP(bld2, 'roughness', 0.7); this.setP(bld2, 'metallic', 0.2);
    const wall = this.mat('wall'); this.setP(wall, 'mainColor', col(96, 92, 86)); this.setP(wall, 'roughness', 0.9);
    const gate = this.mat('gate'); this.setP(gate, 'mainColor', col(70, 76, 84)); this.setP(gate, 'metallic', 0.6); this.setP(gate, 'roughness', 0.4);
    const plate = this.mat('plate'); this.setP(plate, 'mainColor', col(40, 46, 54)); this.setP(plate, 'metallic', 0.4); this.setP(plate, 'roughness', 0.5);
    const line = this.unlit('line', 230, 200, 90);
    const lamp = this.unlit('lamp', 255, 230, 160);
    const car = this.unlit('car', 90, 96, 106);
    const player = this.mat('player'); this.setP(player, 'mainColor', col(34, 39, 46)); this.setP(player, 'roughness', 0.5); this.setP(player, 'metallic', 0.3);
    const core = this.mat('core'); this.setP(core, 'mainColor', col(60, 220, 230)); this.setP(core, 'emissive', col(40, 200, 215)); this.setP(core, 'emissiveScale', 2);
    const boss = this.mat('boss'); this.setP(boss, 'mainColor', col(64, 75, 88)); this.setP(boss, 'metallic', 0.5); this.setP(boss, 'roughness', 0.45);
    const minion = this.unlit('minion', 150, 60, 50);
    for (const m of MATS) {
      const c = MAT_C[m as Mat];
      this.unlit('item_' + m, c.r, c.g, c.b);
    }
  }
  private loadTex() {
    const put = (key: string, url: string, apply: (t: Texture2D) => void) => {
      assetManager.loadRemote<ImageAsset>(url, { ext: '.jpg' }, (err, img) => {
        if (err || !img) return;
        const t = new Texture2D();
        t.image = img;
        this.tex[key] = t;
        apply(t);
      });
    };
    put('ground', 'tex3d/concrete_color.jpg', t => {
      this.setP(this.mat('ground'), 'mainTexture', t);
      this.setP(this.mat('ground'), 'tilingOffset', new Vec4(24, 16, 0, 0));
    });
    put('bld', 'tex3d/concrete_color.jpg', t => {
      this.setP(this.mat('bld'), 'mainTexture', t);
      this.setP(this.mat('bld'), 'tilingOffset', new Vec4(2, 2, 0, 0));
    });
    put('wall', 'tex3d/concrete_color.jpg', t => {
      this.setP(this.mat('wall'), 'mainTexture', t);
      this.setP(this.mat('wall'), 'tilingOffset', new Vec4(4, 1, 0, 0));
    });
  }

  // ------------------------------------------------------------ 几何助手
  private box(name: string, w: number, h: number, d: number, m: Material): Node {
    const nd = new Node(name);
    nd.layer = Layers.Enum.DEFAULT;
    this.node.addChild(nd);
    const mr = nd.addComponent(MeshRenderer);
    mr.mesh = utils.createMesh(primitives.box({ width: w, height: h, length: d }));
    mr.material = m;
    return nd;
  }
  private plane(name: string, w: number, d: number, m: Material, y: number): Node {
    const nd = new Node(name);
    nd.layer = Layers.Enum.DEFAULT;
    this.node.addChild(nd);
    const mr = nd.addComponent(MeshRenderer);
    mr.mesh = utils.createMesh(primitives.plane({ width: w, length: d }));
    mr.material = m;
    nd.setPosition(0, y, 0);
    return nd;
  }
  private proxy(name: string, r: number): Node {
    const nd = new Node(name);
    nd.layer = Layers.Enum.DEFAULT;
    this.node.addChild(nd);
    const mr = nd.addComponent(MeshRenderer);
    // 注意：本工程裁剪后的 primitive 模块 sphere 网格不渲染，统一用 box 代理（P2 换 glb）
    mr.mesh = utils.createMesh(primitives.box({ width: r * 2, height: r * 2, length: r * 2 }));
    mr.material = this.mat('player');
    nd.active = false;
    return nd;
  }

  // ------------------------------------------------------------ 城市
  private buildCity() {
    const L = this.w.L;
    const W = L.w * S, H = L.h * S;
    // 地面
    const g = this.plane('ground', W, H, this.mat('ground'), 0);
    g.setPosition(W / 2, 0, H / 2);
    // 道路网格：横竖主干道
    const roadW = 2.2;
    for (const ry of [0.25, 0.5, 0.75]) {
      const r = this.plane('roadH', W, roadW, this.mat('road'), 0.02);
      r.setPosition(W / 2, 0.02, H * ry);
      for (let x = 0.5; x < W; x += 3.2) {
        const d = this.box('dash', 0.7, 0.02, 0.12, this.mat('line'));
        d.setPosition(x, 0.04, H * ry);
      }
    }
    for (const rx of [0.2, 0.45, 0.7]) {
      const r = this.plane('roadV', roadW, H, this.mat('road'), 0.02);
      r.setPosition(W * rx, 0.02, H / 2);
    }
    // 人行道（路两侧浅带）
    for (const ry of [0.25, 0.5, 0.75]) {
      for (const off of [-roadW / 2 - 0.5, roadW / 2 + 0.5]) {
        const s = this.plane('walk', W, 1.0, this.mat('walk'), 0.03);
        s.setPosition(W / 2, 0.03, H * ry + off);
      }
    }
    // 周边建筑体块（写实 PBR 混凝土/金属）
    const rng = (i: number, k: number) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };
    let bi = 0;
    const placeBld = (x: number, z: number, w: number, d: number, h: number) => {
      const m = bi % 2 === 0 ? this.mat('bld') : this.mat('bld2');
      const b = this.box('bld' + bi, w, h, d, m);
      b.setPosition(x, h / 2, z);
      bi++;
    };
    for (let x = 2; x < W - 2; x += 6) {
      placeBld(x, 1.6, 3.4, 2.6, 3 + rng(bi, 1) * 5);
      placeBld(x, H - 1.6, 3.4, 2.6, 3 + rng(bi, 2) * 5);
    }
    for (let z = 4; z < H - 4; z += 6) {
      placeBld(1.6, z, 2.6, 3.4, 3 + rng(bi, 3) * 5);
      placeBld(W - 1.6, z, 2.6, 3.4, 3 + rng(bi, 4) * 5);
    }
    // 路灯
    for (let x = 3; x < W - 3; x += 9) {
      for (const ry of [0.25, 0.75]) {
        const pole = this.box('pole', 0.12, 2.4, 0.12, this.mat('bld2'));
        pole.setPosition(x, 1.2, H * ry + roadW / 2 + 0.6);
        const head = this.box('lamp', 0.5, 0.12, 0.24, this.mat('lamp'));
        head.setPosition(x, 2.4, H * ry + roadW / 2 + 0.6);
      }
    }
    // 路边停车
    for (let i = 0; i < 8; i++) {
      const x = 3 + rng(i, 5) * (W - 6);
      const z = H * (i % 2 === 0 ? 0.25 : 0.75) + (i % 4 < 2 ? -1 : 1) * (roadW / 2 + 0.9);
      const body = this.box('car' + i, 1.5, 0.5, 0.7, this.mat('car'));
      body.setPosition(x, 0.3, z);
      const cab = this.box('cab' + i, 0.8, 0.35, 0.6, this.mat('bld2'));
      cab.setPosition(x, 0.7, z);
    }
    // Boss 大院实体墙
    if (L.walls) for (const wl of L.walls) {
      const b = this.box('wall', wl.w * S, 2.2, wl.h * S, this.mat('wall'));
      b.setPosition((wl.x + wl.w / 2) * S, 1.1, (wl.y + wl.h / 2) * S);
    }
    // 中央广场压板底座
    const P = L.plate;
    const plaza = this.plane('plaza', (P.w + 160) * S, (P.h + 160) * S, this.mat('walk'), 0.035);
    plaza.setPosition((P.x + P.w / 2) * S, 0.035, (P.y + P.h / 2) * S);
  }

  // ------------------------------------------------------------ 每帧同步
  private frames = 0;
  render(dt: number) {
    this.frames++;
    // 等几帧让引擎就绪，再异步加载自带 effect 并建城
    if (!this.built) {
      if (this.frames >= 6) this.buildAll();
      return;
    }
    this.time += dt;
    const w = this.w;
    const L = w.L;
    const p = w.player;
    // 相机跟随：固定俯角欧拉，位置在玩家南侧上方，朝 -Z 俯视（屏幕上方=世界 y 减小）
    const tx = p.x * S, tz = p.y * S;
    this.camNode.setPosition(tx, 26, tz + 18);
    // 玩家
    this.playerNd.active = true;
    this.playerNd.setPosition(p.x * S, 0.5, p.y * S);
    this.playerNd.setScale(1, 0.8, 1);
    // Boss
    const b = w.boss;
    this.bossNd.active = b.hp > 0;
    if (b.hp > 0) { this.bossNd.setPosition(b.x * S, 1.2, b.y * S); this.bossNd.setScale(1.6, 1.4, 1.6); }
    // 闸门（关=立墙，开=落下）
    const gy0 = (L.gate.y0 ?? 0) * S, gy1 = (L.gate.y1 ?? L.h) * S;
    const closed = w.gateClosed();
    this.gateNd.active = true;
    this.gateNd.setPosition((L.gate.x + L.gate.w / 2) * S, closed ? 1.1 : 0.1, (gy0 + gy1) / 2);
    this.gateNd.setScale(L.gate.w * S, closed ? 2.2 : 0.2, (gy1 - gy0));
    // 压板
    const P = L.plate;
    this.plateNd.setPosition((P.x + P.w / 2) * S, 0.12, (P.y + P.h / 2) * S);
    this.plateNd.setScale(P.w * S, 1, P.h * S);
    if ((this as any)._plateOn !== w.plateOn) {
      (this as any)._plateOn = w.plateOn;
      this.setP(this.mat('plate'), 'emissive', w.plateOn ? col(40, 160, 90) : col(0, 0, 0));
    }
    // 散料
    for (let i = 0; i < this.itemNds.length; i++) {
      const nd = this.itemNds[i];
      const it = w.items[i];
      if (!it) { nd.active = false; continue; }
      nd.active = true;
      nd.setPosition(it.x * S, 0.22, it.y * S);
      const want = this.mat('item_' + it.mat);
      if ((nd as any)._m !== want) { (nd as any)._m = want; const mr = nd.getComponent(MeshRenderer); if (mr) mr.material = want; }
    }
    // 砖
    for (let i = 0; i < this.brickNds.length; i++) {
      const nd = this.brickNds[i];
      const br = w.bricks[i];
      if (!br) { nd.active = false; continue; }
      nd.active = true;
      nd.setPosition(br.x * S, 0.3, br.y * S);
      nd.setScale(1.3, 0.8, 1.3);
      const want = this.mat('item_' + br.mat);
      if ((nd as any)._m !== want) { (nd as any)._m = want; const mr = nd.getComponent(MeshRenderer); if (mr) mr.material = want; }
    }
    // 小怪
    for (let i = 0; i < this.minionNds.length; i++) {
      const nd = this.minionNds[i];
      const mn = w.minions[i];
      if (!mn) { nd.active = false; continue; }
      nd.active = true;
      nd.setPosition(mn.x * S, 0.3, mn.y * S);
      const want = this.mat('minion');
      if ((nd as any)._m !== want) { (nd as any)._m = want; const mr = nd.getComponent(MeshRenderer); if (mr) mr.material = want; }
    }
  }
}
